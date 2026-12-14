using System.Globalization;
using Jellyfin.Data.Enums;
using Jellyfin.Plugin.Sorami.Clips;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.MediaEncoding;
using MediaBrowser.Model.Entities;

namespace Jellyfin.Plugin.Sorami.Library;

/// <summary>Reads this server's library through Jellyfin's own services.</summary>
public sealed class JellyfinLibrary(ILibraryManager library, ISubtitleEncoder subtitles) : IMediaLibrary
{
    private static readonly string[] JapaneseCodes = ["jpn", "ja", "jp", "jap"];
    private static readonly string[] EnglishCodes = ["eng", "en"];

    /// <summary>Whether a stream is marked as the given language by its code or its title.</summary>
    internal static bool Speaks(string? language, string? title, string[] codes, string[] names)
    {
        if (language is not null && codes.Contains(language.Trim().ToLowerInvariant()))
        {
            return true;
        }

        return title is not null && names.Any(name => title.Contains(name, StringComparison.OrdinalIgnoreCase));
    }

    internal static bool IsJapanese(MediaStream stream) =>
        Speaks(stream.Language, stream.Title, JapaneseCodes, ["Japanese", "日本語"]);

    internal static bool IsEnglish(MediaStream stream) => Speaks(stream.Language, stream.Title, EnglishCodes, ["English"]);

    /// <summary>A full text track is best; forced tracks only carry signs and songs.</summary>
    internal static MediaStream? BestText(IEnumerable<MediaStream> streams, Func<MediaStream, bool> language) =>
        streams
            .Where(s => s.Type == MediaStreamType.Subtitle && s.IsTextSubtitleStream && !s.IsForced && language(s))
            .OrderBy(s => s.IsHearingImpaired)
            .ThenBy(s => s.IsExternal)
            .ThenBy(s => s.Index)
            .FirstOrDefault();

    /// <summary>Only a known Japanese audio stream is eligible for speech recognition.</summary>
    internal static (int? Japanese, int? English, int? Audio)? Tracks(IReadOnlyCollection<MediaStream> streams, bool speech = false)
    {
        var japanese = BestText(streams, IsJapanese);
        var english = BestText(streams, IsEnglish);
        var audio = streams
            .Where(s => s.Type == MediaStreamType.Audio && !s.IsExternal && IsJapanese(s))
            .OrderBy(s => s.Index)
            .FirstOrDefault();
        if (japanese is null && (!speech || audio is null))
        {
            return null;
        }

        return (japanese?.Index, english?.Index, audio?.Index);
    }

    internal static string SubtitleVersion(MediaStream stream)
    {
        if (!stream.IsExternal || string.IsNullOrEmpty(stream.Path) || !Path.IsPathFullyQualified(stream.Path))
        {
            return string.Empty;
        }

        var file = new FileInfo(stream.Path);
        return file.Exists ? FormattableString.Invariant($"{file.LastWriteTimeUtc.Ticks}-{file.Length}") : string.Empty;
    }

    internal static bool IsAnime(IEnumerable<string> tags, IEnumerable<string> genres) =>
        tags.Concat(genres).Any(value => value.Trim() is "アニメ" || value.Trim().Equals("anime", StringComparison.OrdinalIgnoreCase));

    public IReadOnlyList<MediaEntry> Items(IReadOnlyList<Guid> libraries, bool movies, bool speech, bool animeOnly)
    {
        if (libraries.Count == 0)
        {
            return [];
        }

        var query = new InternalItemsQuery
        {
            IncludeItemTypes = movies && !animeOnly ? [BaseItemKind.Episode, BaseItemKind.Movie] : [BaseItemKind.Episode],
            Recursive = true,
            IsVirtualItem = false,
            AncestorIds = libraries.ToArray(),
        };

        var entries = new List<(DateTime Modified, MediaEntry Entry)>();
        var approved = new Dictionary<Guid, bool>();
        foreach (var item in library.GetItemList(query))
        {
            if (animeOnly)
            {
                if (item is not Episode candidate || candidate.SeriesId == Guid.Empty)
                {
                    continue;
                }

                if (!approved.TryGetValue(candidate.SeriesId, out var anime))
                {
                    anime = candidate.Series is { } show && IsAnime(show.Tags, show.Genres);
                    approved[candidate.SeriesId] = anime;
                }

                if (!anime)
                {
                    continue;
                }
            }

            if (string.IsNullOrEmpty(item.Path) || !File.Exists(item.Path))
            {
                continue;
            }

            var streams = item.GetMediaStreams().ToList();
            if (Tracks(streams, speech) is not { } tracks || (animeOnly && !tracks.Audio.HasValue))
            {
                continue;
            }

            var series = item is Episode episode && !string.IsNullOrWhiteSpace(episode.SeriesName) ? episode.SeriesName : item.Name;
            var version = string.Join(
                ':',
                item.DateModified.Ticks.ToString(CultureInfo.InvariantCulture),
                streams.Count.ToString(CultureInfo.InvariantCulture),
                string.Join(',', streams.Where(s => s.Index == tracks.Japanese || s.Index == tracks.English).Select(SubtitleVersion)));
            entries.Add((item.DateModified, new MediaEntry(
                item.Id.ToString("N", CultureInfo.InvariantCulture),
                item.Path,
                series ?? string.Empty,
                item.Name ?? string.Empty,
                item is Episode ? item.ParentIndexNumber : null,
                item is Episode ? item.IndexNumber : null,
                tracks.Japanese,
                tracks.English,
                tracks.Audio,
                version,
                item.RunTimeTicks / TimeSpan.TicksPerMillisecond)));
        }

        // Newest first, so a capped run spends its clips on what the learner is watching now.
        return entries
            .OrderByDescending(e => e.Modified)
            .ThenBy(e => e.Entry.ItemId, StringComparer.Ordinal)
            .Select(e => e.Entry)
            .ToList();
    }

    public async Task<string> SubtitlesAsync(MediaEntry item, int stream, CancellationToken cancellationToken)
    {
        var entry = library.GetItemById(Guid.ParseExact(item.ItemId, "N"))
            ?? throw new InvalidOperationException("The item is no longer in the library.");
        await using var text = await subtitles
            .GetSubtitles(entry, item.ItemId, stream, "srt", 0, 0, true, cancellationToken)
            .ConfigureAwait(false);
        using var reader = new StreamReader(text);
        return await reader.ReadToEndAsync(cancellationToken).ConfigureAwait(false);
    }
}
