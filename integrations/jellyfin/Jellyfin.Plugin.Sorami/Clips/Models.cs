using System.Text.Json.Serialization;

namespace Jellyfin.Plugin.Sorami.Clips;

/// <summary>An episode or movie with Japanese text or audio.</summary>
/// <param name="ItemId">Jellyfin item id.</param>
/// <param name="Path">Media file path on this server.</param>
/// <param name="Series">Show name, or the movie title.</param>
/// <param name="Title">Episode or movie title.</param>
/// <param name="Season">Season number, if any.</param>
/// <param name="Episode">Episode number, if any.</param>
/// <param name="Japanese">Index of the Japanese subtitle stream.</param>
/// <param name="English">Index of an English subtitle stream, if any.</param>
/// <param name="Audio">Index of a Japanese audio stream, if any.</param>
/// <param name="Version">Changes when the file or its tracks change.</param>
/// <param name="RuntimeMs">Media duration in milliseconds when known.</param>
public sealed record MediaEntry(
    string ItemId,
    string Path,
    string Series,
    string Title,
    int? Season,
    int? Episode,
    int? Japanese,
    int? English,
    int? Audio,
    string Version,
    long? RuntimeMs = null);

/// <summary>A chosen line, kept in the plugin state so files are not cut twice.</summary>
public sealed record ClipLine(
    [property: JsonPropertyName("start_ms")] int StartMs,
    [property: JsonPropertyName("end_ms")] int EndMs,
    [property: JsonPropertyName("japanese")] string Japanese,
    [property: JsonPropertyName("english")] string? English,
    [property: JsonPropertyName("transcribed")] bool Transcribed = false);

/// <summary>One clip as Sorami's sync API expects it.</summary>
public sealed record SyncClip(
    [property: JsonPropertyName("external_id")] string ExternalId,
    [property: JsonPropertyName("source_item_id")] string SourceItemId,
    [property: JsonPropertyName("series")] string Series,
    [property: JsonPropertyName("title")] string Title,
    [property: JsonPropertyName("season")] int? Season,
    [property: JsonPropertyName("episode")] int? Episode,
    [property: JsonPropertyName("start_ms")] int StartMs,
    [property: JsonPropertyName("end_ms")] int EndMs,
    [property: JsonPropertyName("japanese")] string Japanese,
    [property: JsonPropertyName("english")] string? English,
    [property: JsonPropertyName("media_url")] string MediaUrl,
    [property: JsonPropertyName("poster_url")] string PosterUrl,
    [property: JsonPropertyName("transcribed")] bool Transcribed = false);

/// <summary>The body of one sync request.</summary>
public sealed record SyncRequest(
    [property: JsonPropertyName("source")] string Source,
    [property: JsonPropertyName("complete")] bool Complete,
    [property: JsonPropertyName("media_origin")] string MediaOrigin,
    [property: JsonPropertyName("clips")] IReadOnlyList<SyncClip> Clips);

/// <summary>What Sorami reported after a sync.</summary>
public sealed record SyncResult(
    [property: JsonPropertyName("saved")] int Saved,
    [property: JsonPropertyName("removed")] long Removed);

/// <summary>What one sync pass did.</summary>
public sealed record SyncSummary(int Items, int Clips, int Cut, int Failed, int Removed, SyncResult? Sorami);
