using Jellyfin.Plugin.Sorami.Clips;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace Jellyfin.Plugin.Sorami.Tests;

public sealed class ClipSyncTests : IDisposable
{
    private const string Srt = """
        1
        00:00:01,000 --> 00:00:03,000
        今日は学校に行きます

        2
        00:01:00,000 --> 00:01:03,000
        明日、駅で待っています
        """;

    private readonly string _root = Path.Combine(Path.GetTempPath(), "sorami-sync-" + Guid.NewGuid().ToString("N"));

    public void Dispose()
    {
        if (Directory.Exists(_root))
        {
            Directory.Delete(_root, true);
        }
    }

    private static MediaEntry Entry(string id, string version = "1") =>
        new(id, "/media/" + id + ".mkv", "Show <>", "Episode", 1, 2, 3, null, 1, version);

    private sealed class FakeLibrary : IMediaLibrary
    {
        public List<MediaEntry> Entries { get; } = [];

        public int Reads { get; set; }

        public bool Fail { get; set; }

        public IReadOnlyList<MediaEntry> Items(IReadOnlyList<Guid> libraries, bool movies, bool speech, bool animeOnly)
        {
            AnimeOnly = animeOnly;
            return Entries;
        }

        public bool AnimeOnly { get; private set; }

        public Task<string> SubtitlesAsync(MediaEntry item, int stream, CancellationToken cancellationToken)
        {
            Reads++;
            return Fail ? throw new IOException("broken") : Task.FromResult(Srt);
        }
    }

    private sealed class FakeCutter : IClipCutter
    {
        public int Cuts { get; private set; }

        public Task CutAsync(MediaEntry item, ClipLine line, string video, string poster, CancellationToken cancellationToken)
        {
            Cuts++;
            Directory.CreateDirectory(Path.GetDirectoryName(video)!);
            File.WriteAllText(video, "v");
            File.WriteAllText(poster, "p");
            return Task.CompletedTask;
        }
    }

    private readonly FakeSpeech _speech = new();

    private sealed class FakeSpeech : ITranscriber
    {
        public int Calls { get; private set; }

        public bool Fail { get; set; }

        public Task<IReadOnlyList<Cue>> TranscribeAsync(MediaEntry item, SpeechSettings settings, int count, CancellationToken cancellationToken)
        {
            Calls++;
            if (Fail)
            {
                throw new HttpRequestException();
            }

            return Task.FromResult<IReadOnlyList<Cue>>([new Cue(1000, 3000, "朝ご飯を食べました")]);
        }
    }

    private sealed class FakeSorami : ISoramiClient
    {
        public bool Fail { get; set; }

        public List<SyncRequest> Sent { get; } = [];

        public Task<SyncResult> SendAsync(Uri syncUrl, string token, SyncRequest request, CancellationToken cancellationToken)
        {
            Assert.Equal(ClipSettingsTests.Token, token);
            if (Fail)
            {
                throw new HttpRequestException();
            }

            Sent.Add(request);
            return Task.FromResult(new SyncResult(request.Clips.Count, 0));
        }
    }

    private (ClipSync Sync, FakeLibrary Library, FakeCutter Cutter, FakeSorami Sorami, ClipFiles Files) Build()
    {
        var library = new FakeLibrary();
        var cutter = new FakeCutter();
        var sorami = new FakeSorami();
        var files = new ClipFiles(_root);
        return (new ClipSync(library, cutter, sorami, files, NullLogger<ClipSync>.Instance, _speech), library, cutter, sorami, files);
    }

    private static ClipSettings SpeechSettings(bool prefer = false)
    {
        var config = ClipSettingsTests.Config();
        config.TranscriptionMode = "Private";
        config.PrivateTranscriptionToken = new string('b', 64);
        config.PreferSpeech = prefer;
        return ClipSettings.From(config);
    }

    [Fact]
    public async Task PreparesOfflineThenLinksWithoutRecutting()
    {
        var (sync, library, cutter, sorami, _) = Build();
        var config = ClipSettingsTests.Config();
        config.AnimeOnly = true;
        config.PrepareBeforeLinking = true;
        config.LinkToken = "";
        config.TranscriptionMode = "Private";
        config.PrivateTranscriptionToken = new string('a', 64);
        library.Entries.Add(Entry("subtitled"));
        library.Entries.Add(Entry("speech") with { Japanese = null });
        var settings = ClipSettings.From(config);
        Assert.False(settings.Movies);
        var first = await sync.RunAsync(settings, null, CancellationToken.None);
        Assert.True(library.AnimeOnly);
        Assert.Null(first.Sorami);
        Assert.Empty(sorami.Sent);
        Assert.Equal(3, first.Cut);
        config.LinkToken = ClipSettingsTests.Token;
        var linked = await sync.RunAsync(ClipSettings.From(config), null, CancellationToken.None);
        Assert.Equal(0, linked.Cut);
        Assert.Equal(3, cutter.Cuts);
        Assert.Equal(1, _speech.Calls);
        Assert.Equal(3, Assert.Single(sorami.Sent).Clips.Count);
    }

    [Fact]
    public async Task PrefersSubtitlesAndCachesOnlySelectedSpeechLines()
    {
        var (sync, library, cutter, sorami, _) = Build();
        library.Entries.Add(Entry("subtitled"));
        library.Entries.Add(Entry("audio") with { Japanese = null });
        library.Entries.Add(Entry("overlong") with { RuntimeMs = 10000 });
        var settings = SpeechSettings();
        var result = await sync.RunAsync(settings, null, CancellationToken.None);
        Assert.Equal(4, result.Clips);
        Assert.Equal(2, _speech.Calls);
        Assert.Equal(2, sorami.Sent[0].Clips.Count(c => c.Transcribed && c.English is null));
        Assert.All(sorami.Sent[0].Clips.Where(c => c.SourceItemId == "subtitled"), c => Assert.False(c.Transcribed));
        await sync.RunAsync(settings, null, CancellationToken.None);
        Assert.Equal(2, _speech.Calls);
        Assert.Equal(4, cutter.Cuts);
        library.Entries[1] = Entry("audio", "2");
        await sync.RunAsync(settings, null, CancellationToken.None);
        Assert.DoesNotContain(sorami.Sent[2].Clips, c => c.SourceItemId == "audio" && c.Transcribed);
    }

    [Fact]
    public async Task UsesSpeechForUnreadableTracksAndOnlyOverridesUsableTextWhenRequested()
    {
        var (sync, library, _, sorami, _) = Build();
        library.Entries.Add(Entry("a"));
        library.Fail = true;
        await sync.RunAsync(SpeechSettings(), null, CancellationToken.None);
        Assert.True(Assert.Single(sorami.Sent[0].Clips).Transcribed);
        library.Fail = false;
        await sync.RunAsync(SpeechSettings(true), null, CancellationToken.None);
        Assert.True(Assert.Single(sorami.Sent[1].Clips).Transcribed);
        Assert.Equal(1, library.Reads);
    }

    [Fact]
    public async Task DefersExcessWorkAndKeepsClipsWhenTheServiceIsUnavailable()
    {
        var (sync, library, _, sorami, _) = Build();
        for (int i = 0; i <= ClipSync.SpeechItemsPerRun; i++)
        {
            library.Entries.Add(Entry($"a{i}") with { Japanese = null });
        }

        var settings = SpeechSettings();
        await sync.RunAsync(settings, null, CancellationToken.None);
        Assert.Equal(ClipSync.SpeechItemsPerRun, _speech.Calls);
        await sync.RunAsync(settings, null, CancellationToken.None);
        Assert.Equal(library.Entries.Count, _speech.Calls);
        _speech.Fail = true;
        library.Entries[0] = library.Entries[0] with { Version = "changed" };
        var summary = await sync.RunAsync(settings, null, CancellationToken.None);
        Assert.Equal(1, summary.Failed);
        Assert.Equal(sorami.Sent[1].Clips, sorami.Sent[2].Clips);
        _speech.Fail = false;
        await sync.RunAsync(settings, null, CancellationToken.None);
        Assert.Equal(library.Entries.Count + 2, _speech.Calls);
    }

    [Fact]
    public async Task CutsOnceAndSendsTheWholeList()
    {
        var (sync, library, cutter, sorami, _) = Build();
        library.Entries.Add(Entry("a"));
        var settings = ClipSettings.From(ClipSettingsTests.Config());

        var first = await sync.RunAsync(settings, null, CancellationToken.None);
        Assert.Equal(2, first.Clips);
        Assert.Equal(2, cutter.Cuts);
        var request = Assert.Single(sorami.Sent);
        Assert.True(request.Complete);
        Assert.Equal("https://media.example.net", request.MediaOrigin);
        var clip = request.Clips[0];
        Assert.Equal("Show", clip.Series);
        Assert.StartsWith("https://media.example.net/jellyfin/Sorami/Clips/", clip.MediaUrl, StringComparison.Ordinal);
        Assert.EndsWith(".mp4", clip.MediaUrl, StringComparison.Ordinal);

        await sync.RunAsync(settings, null, CancellationToken.None);
        Assert.Equal(2, cutter.Cuts);
        Assert.Equal(1, library.Reads);
        Assert.Equal(request.Clips.Select(c => c.ExternalId), sorami.Sent[1].Clips.Select(c => c.ExternalId));
    }

    [Fact]
    public async Task DefersNewEpisodeReadsWhenThisPassIsFull()
    {
        var (sync, library, _, sorami, _) = Build();
        var config = ClipSettingsTests.Config();
        config.MaxNewClipsPerRun = 2;
        var settings = ClipSettings.From(config);
        library.Entries.Add(Entry("old"));
        await sync.RunAsync(settings, null, CancellationToken.None);
        library.Entries.Insert(0, Entry("new"));
        library.Entries.Insert(1, Entry("deferred"));
        await sync.RunAsync(settings, null, CancellationToken.None);
        Assert.Equal(2, library.Reads);
        Assert.Equal(4, sorami.Sent[1].Clips.Count);
        await sync.RunAsync(settings, null, CancellationToken.None);
        Assert.Equal(3, library.Reads);
        Assert.Equal(6, sorami.Sent[2].Clips.Count);
    }

    [Fact]
    public async Task KeepsWithinLimitsAndRemovesGoneItems()
    {
        var (sync, library, cutter, sorami, files) = Build();
        library.Entries.Add(Entry("a"));
        library.Entries.Add(Entry("b"));
        var config = ClipSettingsTests.Config();
        config.MaxNewClipsPerRun = 3;
        var settings = ClipSettings.From(config);

        await sync.RunAsync(settings, null, CancellationToken.None);
        Assert.Equal(3, cutter.Cuts);
        Assert.Equal(3, sorami.Sent[0].Clips.Count);

        await sync.RunAsync(settings, null, CancellationToken.None);
        Assert.Equal(4, sorami.Sent[1].Clips.Count);

        library.Entries.RemoveAt(1);
        var summary = await sync.RunAsync(settings, null, CancellationToken.None);
        Assert.Equal(2, sorami.Sent[2].Clips.Count);
        Assert.Equal(4, summary.Removed);
        Assert.Equal(4, Directory.GetFiles(files.Folder).Length);
    }

    [Fact]
    public async Task DoesNotEmptySoramiWhenTheLibraryLooksEmpty()
    {
        var (sync, library, _, sorami, _) = Build();
        library.Entries.Add(Entry("a"));
        var settings = ClipSettings.From(ClipSettingsTests.Config());
        await sync.RunAsync(settings, null, CancellationToken.None);

        library.Entries.Clear();
        var summary = await sync.RunAsync(settings, null, CancellationToken.None);
        Assert.Single(sorami.Sent);
        Assert.Null(summary.Sorami);
    }

    [Fact]
    public async Task SkipsMismatchedTracksAndNeverCutsBeyondTheVideo()
    {
        var (sync, library, cutter, sorami, _) = Build();
        var settings = ClipSettings.From(ClipSettingsTests.Config());
        library.Entries.Add(Entry("a") with { RuntimeMs = 10000 });
        await sync.RunAsync(settings, null, CancellationToken.None);
        Assert.Empty(sorami.Sent[0].Clips);
        Assert.Equal(0, cutter.Cuts);

        library.Entries[0] = Entry("a") with { RuntimeMs = 62000 };
        await sync.RunAsync(settings, null, CancellationToken.None);
        Assert.Equal(3000, Assert.Single(sorami.Sent[1].Clips).EndMs);
        Assert.Equal(1, cutter.Cuts);
    }

    [Fact]
    public async Task FailedSyncLeavesPreviouslyPublishedFilesIntact()
    {
        var (sync, library, _, sorami, files) = Build();
        var settings = ClipSettings.From(ClipSettingsTests.Config());
        library.Entries.Add(Entry("a"));
        await sync.RunAsync(settings, null, CancellationToken.None);
        var clip = sorami.Sent[0].Clips[0];
        library.Entries[0] = Entry("b");
        sorami.Fail = true;
        await Assert.ThrowsAsync<HttpRequestException>(() => sync.RunAsync(settings, null, CancellationToken.None));
        Assert.True(File.Exists(files.Video(clip.ExternalId)));
        Assert.True(File.Exists(files.Poster(clip.ExternalId)));
        Assert.True(files.LoadState().Items.ContainsKey("a"));
    }

    [Fact]
    public async Task SkipsUnreadableSubtitles()
    {
        var (sync, library, cutter, sorami, _) = Build();
        library.Entries.Add(Entry("a"));
        library.Fail = true;
        await sync.RunAsync(ClipSettings.From(ClipSettingsTests.Config()), null, CancellationToken.None);
        Assert.Equal(0, cutter.Cuts);
        Assert.Empty(sorami.Sent[0].Clips);
    }

    [Theory]
    [InlineData("Show <b>", "Show b")]
    [InlineData("  ", "Untitled")]
    [InlineData("<>", "Untitled")]
    public void KeepsNamesPlain(string name, string expected) => Assert.Equal(expected, ClipSync.Limit(name, 200, "Untitled"));
}
