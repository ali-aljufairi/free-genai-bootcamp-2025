using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Sorami.Clips;

/// <summary>Lists items with Japanese subtitles and reads their subtitle tracks.</summary>
public interface IMediaLibrary
{
    IReadOnlyList<MediaEntry> Items(IReadOnlyList<Guid> libraries, bool movies);

    Task<string> SubtitlesAsync(MediaEntry item, int stream, CancellationToken cancellationToken);
}

/// <summary>One sync pass: read the library, cut missing clips, prune old ones and tell Sorami.</summary>
public sealed class ClipSync(IMediaLibrary library, IClipCutter cutter, ISoramiClient sorami, ClipFiles files, ILogger<ClipSync> logger)
{
    private async Task<List<ClipLine>> ChooseAsync(MediaEntry item, int count, CancellationToken cancellationToken)
    {
        var japanese = Subtitles.ParseSrt(await library.SubtitlesAsync(item, item.Japanese, cancellationToken).ConfigureAwait(false));
        if (item.RuntimeMs is > 0 and long runtime)
        {
            // An omnibus subtitle file can span several episodes of a single-episode release.
            if (japanese.Any(cue => cue.EndMs > runtime + 30_000))
            {
                logger.LogWarning("Skipping a Japanese subtitle track that extends far beyond the video");
                return [];
            }

            japanese = japanese.Where(cue => cue.EndMs <= runtime).ToList();
        }

        IReadOnlyList<Cue> english = item.English is int index
            ? Subtitles.ParseSrt(await library.SubtitlesAsync(item, index, cancellationToken).ConfigureAwait(false))
            : [];
        return Subtitles.Pick(japanese, count)
            .Select(cue => new ClipLine(cue.StartMs, cue.EndMs, cue.Text, Subtitles.Translation(cue, english)))
            .ToList();
    }

    public async Task<SyncSummary> RunAsync(ClipSettings settings, IProgress<double>? progress, CancellationToken cancellationToken)
    {
        var state = files.LoadState();
        var items = library.Items(settings.Libraries, settings.Movies);
        if (items.Count == 0 && state.Items.Count > 0)
        {
            // Never empty Sorami because the library answered with nothing; wait for a later pass.
            logger.LogWarning("Sorami found no items with Japanese text subtitles; leaving clips as they are");
            return new SyncSummary(0, 0, 0, 0, 0, null);
        }

        var next = new SyncState();
        var clips = new List<SyncClip>();
        var keep = new HashSet<string>(StringComparer.Ordinal);
        int made = 0, failed = 0, done = 0;
        foreach (var item in items)
        {
            cancellationToken.ThrowIfCancellationRequested();
            progress?.Report(90.0 * done++ / items.Count);
            if (clips.Count >= settings.MaxTotal)
            {
                break;
            }

            var key = $"{item.Version}|{item.RuntimeMs}|{item.Japanese}|{item.English}|{settings.PerItem}";
            state.Items.TryGetValue(item.ItemId, out var cached);
            List<ClipLine> lines;
            if (cached is not null && cached.Key == key)
            {
                lines = cached.Lines;
            }
            else
            {
                try
                {
                    lines = await ChooseAsync(item, settings.PerItem, cancellationToken).ConfigureAwait(false);
                }
                catch (Exception error) when (!cancellationToken.IsCancellationRequested)
                {
                    // One unreadable track must not stop the pass.
                    logger.LogWarning("Skipping unreadable subtitles ({Error})", error.GetType().Name);
                    if (cached is null)
                    {
                        continue;
                    }

                    lines = cached.Lines;
                    key = cached.Key;
                }
            }

            next.Items[item.ItemId] = new ItemState { Key = key, Lines = lines };
            foreach (var line in lines)
            {
                if (clips.Count >= settings.MaxTotal)
                {
                    break;
                }

                var id = ClipFiles.ClipId(settings.Salt, item.ItemId, line);
                string video = files.Video(id), poster = files.Poster(id);
                if (!File.Exists(video) || !File.Exists(poster))
                {
                    if (made >= settings.MaxNew)
                    {
                        continue;
                    }

                    try
                    {
                        await cutter.CutAsync(item, line, video, poster, cancellationToken).ConfigureAwait(false);
                        made++;
                    }
                    catch (Exception error) when (!cancellationToken.IsCancellationRequested)
                    {
                        failed++;
                        logger.LogWarning("Could not cut a clip ({Error})", error.GetType().Name);
                        continue;
                    }
                }

                keep.Add(Path.GetFileName(video));
                keep.Add(Path.GetFileName(poster));
                clips.Add(new SyncClip(
                    id,
                    Limit(item.ItemId, 64, "unknown"),
                    Limit(item.Series, 200, "Untitled"),
                    Limit(item.Title, 200, "Untitled"),
                    item.Season,
                    item.Episode,
                    line.StartMs,
                    line.EndMs,
                    line.Japanese,
                    line.English,
                    $"{settings.PublicBase}/{id}.mp4",
                    $"{settings.PublicBase}/{id}.jpg"));
            }
        }

        progress?.Report(95);
        var result = await sorami.SendAsync(
            settings.SyncUrl,
            settings.Token,
            new SyncRequest("jellyfin", true, settings.MediaOrigin, clips),
            cancellationToken).ConfigureAwait(false);
        files.SaveState(next);
        var removed = files.Prune(keep);
        progress?.Report(100);
        logger.LogInformation(
            "Sorami sync sent {Clips} clips from {Items} items: cut {Cut}, failed {Failed}, removed {Removed} files",
            clips.Count,
            items.Count,
            made,
            failed,
            removed);
        return new SyncSummary(items.Count, clips.Count, made, failed, removed, result);
    }

    /// <summary>Sorami takes plain text of a limited length and refuses empty names.</summary>
    internal static string Limit(string value, int length, string fallback)
    {
        value = value.Replace("<", string.Empty, StringComparison.Ordinal).Replace(">", string.Empty, StringComparison.Ordinal).Trim();
        value = value.Length <= length ? value : value[..length].Trim();
        return value.Length > 0 ? value : fallback;
    }
}
