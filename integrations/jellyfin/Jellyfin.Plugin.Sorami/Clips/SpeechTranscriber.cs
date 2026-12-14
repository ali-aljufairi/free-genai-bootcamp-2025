using System.Diagnostics;
using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Serialization;
using Jellyfin.Plugin.Sorami.Configuration;

namespace Jellyfin.Plugin.Sorami.Clips;

public sealed record SpeechSettings(Uri Endpoint, string Token, bool Cloud, bool PreferSpeech)
{
    internal static SpeechSettings? From(PluginConfiguration config, Uri syncUrl, string linkToken)
    {
        var key = config.PrivateTranscriptionToken?.Trim() ?? string.Empty;
        return config.TranscriptionMode switch
        {
            "Off" or "" or null => null,
            "Private" when key.Length == 64 && key.All(char.IsAsciiHexDigitLower) =>
                new(new Uri("http://127.0.0.1:8765/transcribe"), key, false, config.PreferSpeech),
            "Private" => throw new InvalidOperationException("Enter the 64-character lowercase hex key for the private speech service."),
            "Cloud" when syncUrl.Scheme == Uri.UriSchemeHttps =>
                new(new Uri(syncUrl, "transcribe"), linkToken, true, config.PreferSpeech),
            _ => throw new InvalidOperationException("Choose Off, Private, or Sorami Cloud with an HTTPS Sorami address."),
        };
    }

    public override string ToString() => Cloud ? "Sorami Cloud" : "Private";
}

public interface ITranscriber
{
    Task<IReadOnlyList<Cue>> TranscribeAsync(MediaEntry item, SpeechSettings settings, int count, CancellationToken cancellationToken);
}

/// <summary>Only audio from bounded windows leaves ffmpeg. Neither destination receives media paths or titles.</summary>
public sealed class SpeechTranscriber(IHttpClientFactory clients, Func<string> ffmpeg) : ITranscriber
{
    public const string ClientName = "SoramiSpeech";
    private const int WindowMs = 30_000;
    private const int BytesPerMs = 32; // 16 kHz, mono, signed 16-bit PCM.

    private sealed record Segment(
        [property: JsonPropertyName("start_ms")] int StartMs,
        [property: JsonPropertyName("end_ms")] int EndMs,
        [property: JsonPropertyName("text")] string? Text);

    private sealed record Transcript(IReadOnlyList<Segment>? Segments);

    internal static IEnumerable<int> Windows(long? runtimeMs, int count)
    {
        var duration = (int)Math.Clamp(runtimeMs ?? WindowMs, 1, int.MaxValue - WindowMs);
        var windows = Math.Clamp(duration / WindowMs, 1, count);
        for (var i = 0; i < windows; i++)
        {
            // Centre one disjoint sample in each section, avoiding the opening and credits.
            yield return Math.Max(0, (int)(((i + 0.5) * duration) / windows) - (WindowMs / 2));
        }
    }

    public async Task<IReadOnlyList<Cue>> TranscribeAsync(MediaEntry item, SpeechSettings settings, int count, CancellationToken cancellationToken)
    {
        if (item.Audio is not int index)
        {
            return [];
        }

        using var client = clients.CreateClient(ClientName);
        var cues = new List<Cue>();
        foreach (var start in Windows(item.RuntimeMs, count))
        {
            cancellationToken.ThrowIfCancellationRequested();
            var audio = await ExtractAsync(item.Path, index, start, cancellationToken).ConfigureAwait(false);
            if (audio.Length < 1000 * BytesPerMs)
            {
                continue;
            }

            cues.AddRange(await RequestAsync(client, settings, audio, start, item.RuntimeMs, cancellationToken).ConfigureAwait(false));
        }

        return cues.OrderBy(c => c.StartMs).ToList();
    }

    internal static async Task<List<Cue>> RequestAsync(HttpClient client, SpeechSettings settings, byte[] audio, int start, long? runtimeMs, CancellationToken cancellationToken)
    {
        var cues = new List<Cue>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", settings.Token);
        if (settings.Cloud)
        {
            // Fail closed on disabled consent, expired access or an old Sorami deployment.
            using var check = new HttpRequestMessage(HttpMethod.Head, settings.Endpoint);
            using var consent = await client.SendAsync(check, cancellationToken).ConfigureAwait(false);
            if (consent.StatusCode != HttpStatusCode.NoContent)
            {
                throw new HttpRequestException("Sorami Cloud access was not granted.", null, consent.StatusCode);
            }
        }

        using var body = new ByteArrayContent(audio);
        body.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
        using var response = await client.PostAsync(settings.Endpoint, body, cancellationToken).ConfigureAwait(false);
        response.EnsureSuccessStatusCode();
        var result = await response.Content.ReadFromJsonAsync<Transcript>(cancellationToken).ConfigureAwait(false);
        if (result?.Segments is not { Count: <= 128 } segments)
        {
            throw new InvalidDataException("Invalid transcription response.");
        }

        foreach (var line in segments)
        {
            if (line.StartMs < 0 || line.EndMs <= line.StartMs || line.EndMs > audio.Length / BytesPerMs
                || start + line.EndMs > runtimeMs || string.IsNullOrWhiteSpace(line.Text))
            {
                continue;
            }

            cues.Add(new Cue(start + line.StartMs, start + line.EndMs, line.Text));
        }

        return cues;
    }

    internal static string[] Arguments(string path, int index, int startMs) =>
    [
        "-nostdin", "-hide_banner", "-loglevel", "error",
        "-ss", (startMs / 1000.0).ToString("0.000", CultureInfo.InvariantCulture),
        "-i", path, "-t", "30", "-map", "0:" + index.ToString(CultureInfo.InvariantCulture),
        "-vn", "-sn", "-dn", "-map_metadata", "-1", "-map_chapters", "-1",
        "-ac", "1", "-ar", "16000",
        // A time-based cut can round up when resampling. Bound the final PCM by sample count.
        "-af", "aresample=16000,atrim=end_sample=480000",
        "-c:a", "pcm_s16le", "-f", "s16le", "pipe:1",
    ];

    private async Task<byte[]> ExtractAsync(string path, int index, int startMs, CancellationToken cancellationToken)
    {
        var info = new ProcessStartInfo(ffmpeg())
        {
            UseShellExecute = false,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            CreateNoWindow = true,
        };
        foreach (var argument in Arguments(path, index, startMs))
        {
            info.ArgumentList.Add(argument);
        }

        using var process = Process.Start(info) ?? throw new InvalidOperationException("Could not start ffmpeg.");
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeout.CancelAfter(TimeSpan.FromMinutes(2));
        try
        {
            var errors = process.StandardError.BaseStream.CopyToAsync(Stream.Null, timeout.Token);
            var pcm = new byte[(WindowMs * BytesPerMs) + 1];
            var size = await process.StandardOutput.BaseStream.ReadAtLeastAsync(pcm, pcm.Length, false, timeout.Token).ConfigureAwait(false);
            if (size == pcm.Length || size % 2 != 0)
            {
                throw new InvalidDataException("Unexpected audio length.");
            }

            await process.WaitForExitAsync(timeout.Token).ConfigureAwait(false);
            await errors.ConfigureAwait(false);
            if (process.ExitCode != 0)
            {
                throw new InvalidOperationException("Could not extract Japanese audio.");
            }

            return pcm[..size];
        }
        finally
        {
            if (!process.HasExited)
            {
                process.Kill(true);
            }
        }
    }
}
