using MediaBrowser.Model.Plugins;

namespace Jellyfin.Plugin.Sorami.Configuration;

/// <summary>Settings an administrator fills in on the plugin page.</summary>
public sealed class PluginConfiguration : BasePluginConfiguration
{
    /// <summary>Gets or sets the Sorami address the clips are sent to.</summary>
    public string SoramiUrl { get; set; } = "https://sorami.aljufairi.org";

    /// <summary>Gets or sets the link token the learner made on Sorami's Clips page.</summary>
    public string LinkToken { get; set; } = string.Empty;

    /// <summary>Gets or sets the https address the learner uses to open this Jellyfin server.</summary>
    public string PublicServerUrl { get; set; } = string.Empty;

    /// <summary>Off, Private or Cloud. A single destination is used for the entire run.</summary>
    public string TranscriptionMode { get; set; } = "Off";

    /// <summary>Shared only with the local speech service.</summary>
    public string PrivateTranscriptionToken { get; set; } = string.Empty;

    /// <summary>Use speech even if a mismatched Japanese text track looks valid.</summary>
    public bool PreferSpeech { get; set; }

    /// <summary>Gets or sets how many clips to cut from each episode or movie.</summary>
    public int ClipsPerItem { get; set; } = 6;

    /// <summary>Gets or sets how many new clips one run may cut.</summary>
    public int MaxNewClipsPerRun { get; set; } = 150;

    /// <summary>Gets or sets the most clips to keep and send.</summary>
    public int MaxClips { get; set; } = 2000;

    /// <summary>Gets or sets the libraries selected for this Sorami account.</summary>
    public string[] LibraryIds { get; set; } = [];

    /// <summary>Gets or sets a value indicating whether movies are included as well as episodes.</summary>
    public bool IncludeMovies { get; set; } = true;

    /// <summary>Restrict a mixed library to anime series with a Japanese audio track.</summary>
    public bool AnimeOnly { get; set; }

    /// <summary>Allow local clip preparation before the first account link.</summary>
    public bool PrepareBeforeLinking { get; set; }

    /// <summary>Gets or sets a random value that makes clip addresses impossible to guess.</summary>
    public string InstallSalt { get; set; } = string.Empty;
}
