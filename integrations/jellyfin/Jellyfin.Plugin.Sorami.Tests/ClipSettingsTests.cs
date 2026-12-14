using Jellyfin.Plugin.Sorami.Clips;
using Jellyfin.Plugin.Sorami.Configuration;
using Xunit;

namespace Jellyfin.Plugin.Sorami.Tests;

public sealed class ClipSettingsTests
{
    internal const string Token = "smc_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ";

    internal static PluginConfiguration Config() => new()
    {
        SoramiUrl = "https://sorami.example.org/",
        LinkToken = Token,
        PublicServerUrl = "https://Media.Example.net/jellyfin/",
        InstallSalt = "salt",
        LibraryIds = ["9dfa955e-d87c-4b00-b298-d047f184443d"],
    };

    [Fact]
    public void NeverDefaultsToAllLibraries()
    {
        var config = Config();
        config.LibraryIds = [];
        Assert.Throws<InvalidOperationException>(() => ClipSettings.From(config));
        config.LibraryIds = ["invalid"];
        Assert.Throws<InvalidOperationException>(() => ClipSettings.From(config));
    }

    [Fact]
    public void UnlinkedPreparationMustBeExplicitAndCannotUseCloud()
    {
        var config = Config();
        config.LinkToken = "";
        Assert.Throws<InvalidOperationException>(() => ClipSettings.From(config));
        config.PrepareBeforeLinking = true;
        Assert.Empty(ClipSettings.From(config).Token);
        config.TranscriptionMode = "Cloud";
        Assert.Throws<InvalidOperationException>(() => ClipSettings.From(config));
        config.TranscriptionMode = "Off";
        config.LinkToken = "broken";
        Assert.Throws<InvalidOperationException>(() => ClipSettings.From(config));
    }

    [Fact]
    public void BuildsAddresses()
    {
        var settings = ClipSettings.From(Config());
        Assert.Equal("https://sorami.example.org/api/media-clips/sync", settings.SyncUrl.ToString());
        Assert.Equal("https://media.example.net/jellyfin/Sorami/Clips", settings.PublicBase);
        Assert.Equal("https://media.example.net", settings.MediaOrigin);
        Assert.Equal(6, settings.PerItem);
    }

    [Fact]
    public void AcceptsPrivateHttpsPlayback()
    {
        var config = Config();
        config.PublicServerUrl = "https://jellyfin.tailnet.example/";
        var settings = ClipSettings.From(config);
        Assert.Equal("https://jellyfin.tailnet.example/Sorami/Clips", settings.PublicBase);
    }

    [Fact]
    public void ClampsLimitsAndReadsLibraries()
    {
        var config = Config();
        config.ClipsPerItem = 99;
        config.MaxClips = 10000;
        config.MaxNewClipsPerRun = 0;
        config.LibraryIds = ["not-a-guid", "9dfa955e-d87c-4b00-b298-d047f184443d"];
        var settings = ClipSettings.From(config);
        Assert.Equal(20, settings.PerItem);
        Assert.Equal(ClipSettings.SoramiLimit, settings.MaxTotal);
        Assert.Equal(1, settings.MaxNew);
        Assert.Single(settings.Libraries);
    }

    [Theory]
    [InlineData("http://sorami.example.org", Token, "https://media.example.net")]
    [InlineData("https://user:pw@sorami.example.org", Token, "https://media.example.net")]
    [InlineData("https://sorami.example.org", "smc_short", "https://media.example.net")]
    [InlineData("https://sorami.example.org", Token, "http://media.example.net")]
    [InlineData("https://sorami.example.org", Token, "https://media.example.net/?x=1")]
    [InlineData("https://sorami.example.org", Token, "https://media.example.net/web/")]
    [InlineData("https://sorami.example.org", Token, "https://media.example.net/base/web/index.html")]
    [InlineData("https://sorami.example.org", Token, "")]
    public void RejectsUnsafeSettings(string sorami, string token, string server)
    {
        var config = Config();
        config.SoramiUrl = sorami;
        config.LinkToken = token;
        config.PublicServerUrl = server;
        Assert.Throws<InvalidOperationException>(() => ClipSettings.From(config));
    }

    [Fact]
    public void AllowsPlainHttpOnlyOnThisMachine()
    {
        var config = Config();
        config.SoramiUrl = "http://localhost:3000";
        Assert.Equal("http://localhost:3000/api/media-clips/sync", ClipSettings.From(config).SyncUrl.ToString());
    }
}
