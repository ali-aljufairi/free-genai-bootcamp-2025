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
        "Cuts short clips from items with Japanese subtitles and sends their lines to your Sorami account.";

    public string Category => "Sorami";

    public async Task ExecuteAsync(IProgress<double> progress, CancellationToken cancellationToken)
    {
        var plugin = Plugin.Instance ?? throw new InvalidOperationException("The Sorami plugin is not loaded.");
        var config = plugin.Configuration;
        if (string.IsNullOrEmpty(config.InstallSalt))
        {
            config.InstallSalt = Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(32));
            plugin.SaveConfiguration();
        }

        await sync.RunAsync(ClipSettings.From(config), progress, cancellationToken).ConfigureAwait(false);
    }

    public IEnumerable<TaskTriggerInfo> GetDefaultTriggers() =>
    [
        new TaskTriggerInfo
        {
            Type = TaskTriggerInfoType.IntervalTrigger,
            IntervalTicks = TimeSpan.FromHours(24).Ticks,
        },
    ];
}
