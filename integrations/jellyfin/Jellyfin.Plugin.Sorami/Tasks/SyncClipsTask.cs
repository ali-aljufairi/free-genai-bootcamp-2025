using System.Security.Cryptography;
using Jellyfin.Plugin.Sorami.Clips;
using MediaBrowser.Model.Tasks;

namespace Jellyfin.Plugin.Sorami.Tasks;

/// <summary>Shows up under Dashboard, Scheduled Tasks, and runs once a day by default.</summary>
public sealed class SyncClipsTask(ClipSync sync) : IScheduledTask
{
    public string Name => "Sync Sorami clips";

    public string Key => "SoramiClipSync";

    public string Description =>
        "Uses Japanese subtitles or optional speech transcription to make listening clips for Sorami.";

    public string Category => "Sorami";

    public async Task ExecuteAsync(IProgress<double> progress, CancellationToken cancellationToken)
    {
        var plugin = Plugin.Instance ?? throw new InvalidOperationException("The Sorami plugin is not loaded.");
        var config = plugin.Configuration;
        if (config.LibraryIds.Length == 0 || (!config.PrepareBeforeLinking && string.IsNullOrWhiteSpace(config.LinkToken)))
        {
            return;
        }

        if (string.IsNullOrEmpty(config.InstallSalt))
        {
            config.InstallSalt = Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(32));
            plugin.SaveConfiguration();
        }

        var result = await sync.RunAsync(ClipSettings.From(config), progress, cancellationToken).ConfigureAwait(false);
        if (result.Failed > 0 && result.Clips == 0)
        {
            throw new InvalidOperationException(
                "No clips were created. Check Japanese tracks, ffmpeg and the selected transcription service. For cloud, check access in Study → Clips.");
        }
    }

    public IEnumerable<TaskTriggerInfo> GetDefaultTriggers()
    {
        if (Plugin.Instance?.Configuration is { PrepareBeforeLinking: true, TranscriptionMode: not "Cloud" })
        {
            yield return new TaskTriggerInfo { Type = TaskTriggerInfoType.StartupTrigger };
        }

        yield return new TaskTriggerInfo
        {
            Type = TaskTriggerInfoType.IntervalTrigger,
            IntervalTicks = TimeSpan.FromHours(24).Ticks,
        };
    }
}
