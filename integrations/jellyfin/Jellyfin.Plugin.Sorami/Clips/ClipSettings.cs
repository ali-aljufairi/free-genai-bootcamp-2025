using System.Text.RegularExpressions;
using Jellyfin.Plugin.Sorami.Configuration;

namespace Jellyfin.Plugin.Sorami.Clips;

/// <summary>Checked settings for one sync pass.</summary>
public sealed partial record ClipSettings(
    Uri SyncUrl,
    string Token,
    string PublicBase,
    string MediaOrigin,
    int PerItem,
    int MaxNew,
    int MaxTotal,
    IReadOnlyList<Guid> Libraries,
    bool Movies,
    string Salt)
{
    /// <summary>The most clips Sorami keeps for one media server.</summary>
    public const int SoramiLimit = 3000;

    [GeneratedRegex("^smc_[A-Za-z0-9_-]{43}$")]
    private static partial Regex TokenShape();

    private static bool Local(Uri uri) => uri.IsLoopback;

    /// <summary>Reads the plugin configuration, or explains what to fix.</summary>
    public static ClipSettings From(PluginConfiguration config)
    {
        if (!Uri.TryCreate(config.SoramiUrl.Trim(), UriKind.Absolute, out var sorami)
            || (sorami.Scheme != Uri.UriSchemeHttps && !(sorami.Scheme == Uri.UriSchemeHttp && Local(sorami)))
            || !string.IsNullOrEmpty(sorami.UserInfo) || !string.IsNullOrEmpty(sorami.Query))
        {
            throw new InvalidOperationException("Set the Sorami address to an https address such as https://sorami.aljufairi.org.");
        }

        var token = config.LinkToken.Trim();
        if (!TokenShape().IsMatch(token))
        {
            throw new InvalidOperationException("Paste the link token from Sorami's Clips page. It starts with smc_.");
        }

        if (!Uri.TryCreate(config.PublicServerUrl.Trim(), UriKind.Absolute, out var server)
            || server.Scheme != Uri.UriSchemeHttps || !string.IsNullOrEmpty(server.UserInfo)
            || !string.IsNullOrEmpty(server.Query) || !string.IsNullOrEmpty(server.Fragment))
        {
            throw new InvalidOperationException(
                "Set the public server address to the https address you use to open Jellyfin, such as https://jellyfin.example.net.");
        }

        var syncUrl = new Uri(sorami.GetLeftPart(UriPartial.Path).TrimEnd('/') + "/api/media-clips/sync");
        var publicBase = server.GetLeftPart(UriPartial.Path).TrimEnd('/') + "/Sorami/Clips";
        var origin = "https://" + server.Authority.ToLowerInvariant();
        return new ClipSettings(
            syncUrl,
            token,
            publicBase,
            origin,
            Math.Clamp(config.ClipsPerItem, 1, 20),
            Math.Clamp(config.MaxNewClipsPerRun, 1, 1000),
            Math.Clamp(config.MaxClips, 1, SoramiLimit),
            config.LibraryIds
                .Select(id => Guid.TryParse(id, out var guid) ? guid : Guid.Empty)
                .Where(guid => guid != Guid.Empty)
                .ToList(),
            config.IncludeMovies,
            config.InstallSalt);
    }
}
