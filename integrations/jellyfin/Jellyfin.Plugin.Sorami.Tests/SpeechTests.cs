using System.Net;
using System.Net.Http.Json;
using Jellyfin.Plugin.Sorami.Clips;
using Jellyfin.Plugin.Sorami.Library;
using MediaBrowser.Model.Entities;
using Xunit;

namespace Jellyfin.Plugin.Sorami.Tests;

public sealed class SpeechTests
{
    [Fact]
    public void RequiresAnExplicitDestinationAndSeparateCredentials()
    {
        var config = ClipSettingsTests.Config();
        Assert.Null(ClipSettings.From(config).Speech);
        config.TranscriptionMode = "Private";
        Assert.Throws<InvalidOperationException>(() => ClipSettings.From(config));
        config.PrivateTranscriptionToken = new string('a', 64);
        var local = ClipSettings.From(config).Speech!;
        Assert.Equal("http://127.0.0.1:8765/transcribe", local.Endpoint.AbsoluteUri);
        Assert.False(local.Cloud);
        Assert.Equal(config.PrivateTranscriptionToken, local.Token);
        config.TranscriptionMode = "Cloud";
        config.SoramiUrl = "https://study.example.org/base/";
        var cloud = ClipSettings.From(config).Speech!;
        Assert.True(cloud.Cloud);
        Assert.Equal("https://study.example.org/base/api/media-clips/transcribe", cloud.Endpoint.AbsoluteUri);
        Assert.Equal(config.LinkToken, cloud.Token);
        config.SoramiUrl = "http://localhost:3000";
        Assert.Throws<InvalidOperationException>(() => ClipSettings.From(config));
        config.TranscriptionMode = "Unknown";
        Assert.Throws<InvalidOperationException>(() => ClipSettings.From(config));
    }

    [Fact]
    public void IncludesAudioOnlyWhenEnabledAndJapanese()
    {
        MediaStream[] streams = [
            new() { Type = MediaStreamType.Audio, Language = "eng", Index = 1 },
            new() { Type = MediaStreamType.Audio, Language = "jpn", Index = 2 },
            new() { Type = MediaStreamType.Subtitle, Language = "ja", Index = 3, Codec = "pgssub" },
            new() { Type = MediaStreamType.Subtitle, Language = "eng", Index = 4, Codec = "subrip" },
        ];
        Assert.Null(JellyfinLibrary.Tracks(streams));
        Assert.Equal(((int?, int?, int?)?)(null, 4, 2), JellyfinLibrary.Tracks(streams, true));
        Assert.Null(JellyfinLibrary.Tracks([streams[0]], true));
        Assert.Equal(((int?, int?, int?)?)(null, null, 2), JellyfinLibrary.Tracks([streams[1]], true));
    }

    [Fact]
    public void ChoosesBoundedWindowsAndExtractsOnlyTheRequestedAudio()
    {
        Assert.Equal([0], SpeechTranscriber.Windows(null, 6));
        Assert.Equal([0], SpeechTranscriber.Windows(5000, 6));
        Assert.Equal([15000, 75000], SpeechTranscriber.Windows(120000, 2));
        Assert.Equal(6, SpeechTranscriber.Windows(1500000, 6).Count());
        var args = SpeechTranscriber.Arguments("episode.mkv", 3, 2500);
        Assert.Equal("2.500", args[Array.IndexOf(args, "-ss") + 1]);
        Assert.Equal("0:3", args[Array.IndexOf(args, "-map") + 1]);
        Assert.Equal("aresample=16000,atrim=end_sample=480000", args[Array.IndexOf(args, "-af") + 1]);
        Assert.Contains("-vn", args);
        Assert.Contains("-sn", args);
        Assert.Equal("pipe:1", args[^1]);
    }

    private sealed class Transport(bool allow) : HttpMessageHandler
    {
        public List<HttpMethod> Calls { get; } = [];

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Calls.Add(request.Method);
            var local = request.RequestUri!.IsLoopback;
            Assert.Equal(local ? new string('a', 64) : ClipSettingsTests.Token, request.Headers.Authorization!.Parameter);
            if (request.Method == HttpMethod.Head)
            {
                Assert.Null(request.Content);
                return Task.FromResult(new HttpResponseMessage(allow ? HttpStatusCode.NoContent : HttpStatusCode.Forbidden));
            }

            Assert.Equal("application/octet-stream", request.Content!.Headers.ContentType!.MediaType);
            Assert.Equal(64000L, request.Content.Headers.ContentLength);
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = JsonContent.Create(new { segments = new[]
                {
                    new { start_ms = 200, end_ms = 1500, text = "今日は晴れです" },
                    new { start_ms = -1, end_ms = 900, text = "bad" },
                    new { start_ms = 501, end_ms = 2500, text = "overrun" },
                } }),
            });
        }
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task PrivateAudioIsNeverSentToCloudAndTimingsAreAbsolute(bool cloud)
    {
        var config = ClipSettingsTests.Config();
        config.TranscriptionMode = cloud ? "Cloud" : "Private";
        config.PrivateTranscriptionToken = new string('a', 64);
        var settings = ClipSettings.From(config).Speech!;
        using var transport = new Transport(true);
        using var client = new HttpClient(transport);
        var result = await SpeechTranscriber.RequestAsync(client, settings, new byte[64000], 30000, 90000, CancellationToken.None);
        Assert.Equal(new Cue(30200, 31500, "今日は晴れです"), Assert.Single(result));
        Assert.Equal(cloud ? [HttpMethod.Head, HttpMethod.Post] : new[] { HttpMethod.Post }, transport.Calls);
    }

    [Fact]
    public async Task DeniedCloudPreflightSendsNoAudio()
    {
        var config = ClipSettingsTests.Config();
        config.TranscriptionMode = "Cloud";
        using var transport = new Transport(false);
        using var client = new HttpClient(transport);
        await Assert.ThrowsAsync<HttpRequestException>(() => SpeechTranscriber.RequestAsync(
            client, ClipSettings.From(config).Speech!, new byte[64000], 0, null, CancellationToken.None));
        Assert.Equal(HttpMethod.Head, Assert.Single(transport.Calls));
    }
}
