using Jellyfin.Plugin.Sorami.Clips;
using Xunit;

namespace Jellyfin.Plugin.Sorami.Tests;

public sealed class PlaybackTests
{
    // Same synthetic vector as TestPlaybackSignature in the Go API.
    private const string File = "0123456789abcdef01234567.mp4";
    private const string Signature = "4752af8e09672d25411973d88bc946cbf80e63124b59e7a1233d2b871576fa9b";
    private const long Now = 1900000000;
    private const long Expires = Now + 300;

    [Fact]
    public void AcceptsTheSoramiSignatureOnlyForThatFileAndLink()
    {
        const string token = ClipSettingsTests.Token;
        Assert.True(Playback.Allows(token, File, Expires, Signature, Now));
        Assert.False(Playback.Allows(token, File.Replace(".mp4", ".jpg", StringComparison.Ordinal), Expires, Signature, Now));
        Assert.False(Playback.Allows(token, "a" + File[1..], Expires, Signature, Now));
        Assert.False(Playback.Allows(token, File, Expires + 1, Signature, Now));
        Assert.False(Playback.Allows(token, File, Expires, Signature, Expires));
        Assert.False(Playback.Allows(token, File, Expires, Signature, Now - 60));
        Assert.False(Playback.Allows(token[..^1] + "X", File, Expires, Signature, Now));
        Assert.False(Playback.Allows(null, File, Expires, Signature, Now));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("bad")]
    [InlineData("zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz")]
    public void RefusesMissingOrMalformedSignatures(string? value)
        => Assert.False(Playback.Allows(ClipSettingsTests.Token, File, Expires, value, Now));
}
