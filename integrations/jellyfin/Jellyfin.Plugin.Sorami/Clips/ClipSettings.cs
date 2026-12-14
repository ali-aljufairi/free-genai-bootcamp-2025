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
    bool AnimeOnly,
    string Salt,
    SpeechSettings? Speech)
{
    /// <summary>The most clips Sorami keeps for one media server.</summary>
    public const int SoramiLimit = 3000;

    [GeneratedRegex("^smc_[A-Za-z0-9_-]{43}$")]
    private static partial Regex TokenShape();

    internal static bool IsLinkToken(string token) => TokenShape().IsMatch(token);

    private static bool Local(Uri uri) => uri.IsLoopback;

    /// <summary>Reads the plugin configuration, or explains what to fix.</summary>
    public static ClipSettings From(PluginConfiguration config)
    {
        if (!Uri.TryCreate(config.SoramiUrl.Trim(), UriKind.Absolute, out var sorami)
            || (sorami.Scheme != Uri.UriSchemeHttps && !(sorami.Scheme == Uri.UriSchemeHttp && Local(sorami)))
            || !string.IsNullOrEmpty(sorami.UserInfo) || !string.IsNullOrEmpty(sorami.Query) || !string.IsNullOrEmpty(sorami.Fragment))
        {
            throw new InvalidOperationException("Set the Sorami address to an https address such as https://sorami.aljufairi.org.");
        }

        var token = config.LinkToken.Trim();
        var localOnly = token.Length == 0 && config.PrepareBeforeLinking
            && config.TranscriptionMode is "Off" or "Private";
        if (!localOnly && !IsLinkToken(token))
        {
            throw new InvalidOperationException("Paste the link token from Sorami's Clips page. It starts with smc_.");
        }

        if (!Uri.TryCreate(config.PublicServerUrl.Trim(), UriKind.Absolute, out var server)
            || server.Scheme != Uri.UriSchemeHttps || !string.IsNullOrEmpty(server.UserInfo)
            || !string.IsNullOrEmpty(server.Query) || !string.IsNullOrEmpty(server.Fragment)
            || server.AbsolutePath.TrimEnd('/').EndsWith("/web", StringComparison.OrdinalIgnoreCase)
            || server.AbsolutePath.EndsWith("/web/index.html", StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException(
                "Use the HTTPS base address you open Jellyfin at, including any base path. A private address works.");
        }

        var libraries = config.LibraryIds
            .Select(id => Guid.TryParse(id, out var guid) ? guid : Guid.Empty)
            .Where(guid => guid != Guid.Empty)
            .Distinct()
            .ToList();
        if (libraries.Count == 0)
        {
            throw new InvalidOperationException("Choose at least one library in the Sorami plugin settings.");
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
            libraries,
            config.IncludeMovies && !config.AnimeOnly,
            config.AnimeOnly,
            config.InstallSalt,
            SpeechSettings.From(config, syncUrl, token));
    }
}
