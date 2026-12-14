using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Sorami.Clips;

/// <summary>Lists eligible items and reads their text tracks.</summary>
public interface IMediaLibrary
{
    IReadOnlyList<MediaEntry> Items(IReadOnlyList<Guid> libraries, bool movies, bool speech, bool animeOnly);

    Task<string> SubtitlesAsync(MediaEntry item, int stream, CancellationToken cancellationToken);
}

/// <summary>One sync pass: read the library, cut missing clips, prune old ones and tell Sorami.</summary>
public sealed class ClipSync(IMediaLibrary library, IClipCutter cutter, ISoramiClient sorami, ClipFiles files, ILogger<ClipSync> logger, ITranscriber transcriber)
{
    // Bound work on large libraries. Cached items do not spend this budget.
    internal const int SpeechItemsPerRun = 3;

    private async Task<IReadOnlyList<Cue>> TrackAsync(MediaEntry item, int? stream, CancellationToken cancellationToken)
    {
        if (stream is not int index)
        {
            return [];
        }

        var cues = Subtitles.ParseSrt(await library.SubtitlesAsync(item, index, cancellationToken).ConfigureAwait(false));
        if (item.RuntimeMs is not > 0)
        {
            return cues;
        }

        // An omnibus subtitle file may cover several episodes of a shorter release.
        if (cues.Any(cue => cue.EndMs > item.RuntimeMs + 30_000))
        {
            logger.LogWarning("Skipping a subtitle track that extends far beyond the video");
            return [];
        }

        return cues.Where(cue => cue.EndMs <= item.RuntimeMs).ToList();
    }

    private async Task<IReadOnlyList<Cue>> JapaneseAsync(MediaEntry item, ClipSettings settings, CancellationToken cancellationToken)
    {
        var speechAvailable = item.Audio.HasValue && settings.Speech is not null;
        if (speechAvailable && settings.Speech!.PreferSpeech)
        {
            return [];
        }

        try
        {
            var cues = await TrackAsync(item, item.Japanese, cancellationToken).ConfigureAwait(false);
            return Subtitles.Pick(cues, settings.PerItem);
        }
        catch (Exception error) when (speechAvailable && !cancellationToken.IsCancellationRequested)
        {
            logger.LogWarning("Falling back to speech for an unreadable track ({Error})", error.GetType().Name);
            return [];
        }
    }

    private async Task<List<ClipLine>> LinesAsync(MediaEntry item, IReadOnlyList<Cue> chosen, bool transcribed, CancellationToken cancellationToken)
    {
        IReadOnlyList<Cue> english = [];
        if (chosen.Count > 0 && item.English.HasValue)
        {
            try
            {
                english = await TrackAsync(item, item.English, cancellationToken).ConfigureAwait(false);
            }
            catch (Exception error) when (!cancellationToken.IsCancellationRequested)
            {
                logger.LogWarning("Ignoring unavailable English subtitles ({Error})", error.GetType().Name);
            }
        }

        return chosen.Select(cue => new ClipLine(cue.StartMs, cue.EndMs, cue.Text, Subtitles.Translation(cue, english), transcribed)).ToList();
    }

    public async Task<SyncSummary> RunAsync(ClipSettings settings, IProgress<double>? progress, CancellationToken cancellationToken)
    {
        var state = files.LoadState();
        var items = library.Items(settings.Libraries, settings.Movies, settings.Speech is not null, settings.AnimeOnly);
        if (items.Count == 0 && state.Items.Count > 0)
        {
            // Never empty Sorami because the library answered with nothing; wait for a later pass.
            logger.LogWarning("Sorami found no eligible items; leaving clips as they are");
            return new SyncSummary(0, 0, 0, 0, 0, null);
        }

        var next = new SyncState();
        var clips = new List<SyncClip>();
        var keep = new HashSet<string>(StringComparer.Ordinal);
        int made = 0, failed = 0, done = 0;
        int speechBudget = SpeechItemsPerRun;
        foreach (var item in items)
        {
            cancellationToken.ThrowIfCancellationRequested();
            progress?.Report(90.0 * done++ / items.Count);
            if (clips.Count >= settings.MaxTotal)
            {
                break;
            }

            var key = $"{item.Version}|{item.RuntimeMs}|{item.Japanese}|{item.English}|{item.Audio}|{settings.PerItem}|{settings.Speech?.PreferSpeech}";
            state.Items.TryGetValue(item.ItemId, out var cached);
            if (cached is null && made >= settings.MaxNew)
            {
                continue;
            }

            List<ClipLine> lines;
            if (cached is not null && cached.Key == key)
            {
                lines = cached.Lines;
            }
            else
            {
                try
                {
                    var chosen = await JapaneseAsync(item, settings, cancellationToken).ConfigureAwait(false);
                    bool fromSpeech = chosen.Count == 0 && item.Audio.HasValue && settings.Speech is not null;
                    if (fromSpeech)
                    {
                        if (speechBudget == 0 || made >= settings.MaxNew)
                        {
                            // Leave new items uncached so the next pass can pick them up.
                            if (cached is null)
                            {
                                continue;
                            }

                            lines = cached.Lines;
                            key = cached.Key;
                        }
                        else
                        {
                            speechBudget--;
                            var speech = await transcriber.TranscribeAsync(item, settings.Speech!, settings.PerItem, cancellationToken).ConfigureAwait(false);
                            chosen = Subtitles.Pick(speech, settings.PerItem);
                            lines = await LinesAsync(item, chosen, true, cancellationToken).ConfigureAwait(false);
                        }
                    }
                    else
                    {
                        lines = await LinesAsync(item, chosen, false, cancellationToken).ConfigureAwait(false);
                    }
                }
                catch (Exception error) when (!cancellationToken.IsCancellationRequested)
                {
                    // A service outage must not remove published clips or redirect private audio.
                    failed++;
                    if (error is HttpRequestException or TaskCanceledException)
                    {
                        speechBudget = 0;
                    }

                    logger.LogWarning("Could not prepare clip lines ({Error}). Check subtitles, speech service and permissions.", error.GetType().Name);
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
                    $"{settings.PublicBase}/{id}.jpg",
                    line.Transcribed));
            }
        }

        progress?.Report(95);
        SyncResult? result = null;
        if (settings.Token.Length > 0)
        {
            result = await sorami.SendAsync(
                settings.SyncUrl,
                settings.Token,
                new SyncRequest("jellyfin", true, settings.MediaOrigin, clips),
                cancellationToken).ConfigureAwait(false);
        }
        files.SaveState(next);
        var removed = files.Prune(keep);
        progress?.Report(100);
        logger.LogInformation(
            "Sorami prepared {Clips} clips from {Items} items: cut {Cut}, failed {Failed}, removed {Removed} files, synced {Synced}",
            clips.Count,
            items.Count,
            made,
            failed,
            removed,
            result is not null);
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
