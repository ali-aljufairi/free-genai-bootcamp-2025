using System.Diagnostics;
using System.Globalization;

namespace Jellyfin.Plugin.Sorami.Clips;

/// <summary>Cuts one clip and its poster frame.</summary>
public interface IClipCutter
{
    Task CutAsync(MediaEntry item, ClipLine line, string video, string poster, CancellationToken cancellationToken);
}

/// <summary>Uses the ffmpeg that Jellyfin itself runs.</summary>
public sealed class FfmpegClipCutter(Func<string> ffmpeg) : IClipCutter
{
    public const int PadMs = 250;
    public const int Height = 480;

    private static string Seconds(int ms) => (Math.Max(0, ms) / 1000.0).ToString("0.000", CultureInfo.InvariantCulture);

    private static readonly string Scale = $"scale=-2:'min({Height},ih)'";

    public static IReadOnlyList<string> ClipArguments(MediaEntry item, ClipLine line, string target)
    {
        var start = Math.Max(0, line.StartMs - PadMs);
        var duration = line.EndMs + PadMs - start;
        var audio = item.Audio is int index ? "0:" + index.ToString(CultureInfo.InvariantCulture) : "0:a:0?";
        return
        [
            "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
            "-ss", Seconds(start), "-i", item.Path, "-t", Seconds(duration),
            "-map", "0:v:0", "-map", audio,
            "-vf", Scale,
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "28", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "96k", "-ac", "2",
            "-sn", "-dn", "-map_metadata", "-1", "-map_chapters", "-1",
            "-movflags", "+faststart", "-f", "mp4", target,
        ];
    }

    public static IReadOnlyList<string> PosterArguments(MediaEntry item, ClipLine line, string target) =>
    [
        "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
        "-ss", Seconds((line.StartMs + line.EndMs) / 2), "-i", item.Path, "-frames:v", "1",
        "-vf", Scale, "-q:v", "5", "-f", "image2", target,
    ];

    public async Task CutAsync(MediaEntry item, ClipLine line, string video, string poster, CancellationToken cancellationToken)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(video)!);
        if (!File.Exists(video))
        {
            await RunAsync(target => ClipArguments(item, line, target), video, cancellationToken).ConfigureAwait(false);
        }

        if (!File.Exists(poster))
        {
            await RunAsync(target => PosterArguments(item, line, target), poster, cancellationToken).ConfigureAwait(false);
        }
    }

    private async Task RunAsync(Func<string, IReadOnlyList<string>> arguments, string target, CancellationToken cancellationToken)
    {
        var temporary = target + ".part";
        var start = new ProcessStartInfo(ffmpeg())
        {
            RedirectStandardError = true,
            RedirectStandardOutput = true,
            UseShellExecute = false,
            CreateNoWindow = true,
        };
        foreach (var argument in arguments(temporary))
        {
            start.ArgumentList.Add(argument);
        }

        try
        {
            using var process = Process.Start(start) ?? throw new InvalidOperationException("ffmpeg did not start");
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeout.CancelAfter(TimeSpan.FromMinutes(5));
            var errors = process.StandardError.ReadToEndAsync(timeout.Token);
            _ = process.StandardOutput.ReadToEndAsync(timeout.Token);
            try
            {
                await process.WaitForExitAsync(timeout.Token).ConfigureAwait(false);
            }
            catch (OperationCanceledException)
            {
                process.Kill(true);
                throw;
            }

            await errors.ConfigureAwait(false);
            if (process.ExitCode != 0 || !File.Exists(temporary) || new FileInfo(temporary).Length == 0)
            {
                throw new InvalidOperationException("ffmpeg could not cut " + Path.GetFileName(target));
            }

            File.Move(temporary, target, true);
        }
        finally
        {
            if (File.Exists(temporary))
            {
                File.Delete(temporary);
            }
        }
    }
}
