using Jellyfin.Plugin.Sorami.Clips;
using Jellyfin.Plugin.Sorami.Library;
using MediaBrowser.Model.Entities;
using Xunit;

namespace Jellyfin.Plugin.Sorami.Tests;

public sealed class LibraryTests
{
    private static MediaStream Text(int index, string language, bool forced = false, string codec = "subrip") => new()
    {
        Index = index,
        Type = MediaStreamType.Subtitle,
        Language = language,
        Codec = codec,
        IsForced = forced,
    };

    [Fact]
    public void AnimeNeedsAnExplicitSeriesTagOrGenre()
    {
        Assert.False(JellyfinLibrary.IsAnime([], ["Animation"]));
        Assert.False(JellyfinLibrary.IsAnime(["based on anime"], ["Drama"]));
        Assert.True(JellyfinLibrary.IsAnime([" Anime "], ["Animation"]));
        Assert.True(JellyfinLibrary.IsAnime([], ["アニメ"]));
    }

    [Fact]
    public void ChoosesFullJapaneseTextTracks()
    {
        var streams = new List<MediaStream>
        {
            new() { Index = 0, Type = MediaStreamType.Video },
            new() { Index = 1, Type = MediaStreamType.Audio, Language = "eng" },
            new() { Index = 2, Type = MediaStreamType.Audio, Language = "jpn" },
            Text(3, "jpn", forced: true),
            Text(4, "jpn", codec: "PGSSUB"),
            Text(5, "ja"),
            Text(6, "eng"),
        };
        Assert.Equal(((int?, int?, int?)?)(5, 6, 2), JellyfinLibrary.Tracks(streams));
    }

    [Fact]
    public void SkipsItemsWithoutJapaneseText()
    {
        Assert.Null(JellyfinLibrary.Tracks([Text(3, "eng"), Text(4, "jpn", codec: "PGSSUB")]));
    }

    [Fact]
    public void ReplacingExternalSubtitlesChangesTheCacheKey()
    {
        var path = Path.GetTempFileName();
        try
        {
            var stream = Text(1, "ja");
            stream.IsExternal = true;
            stream.Path = path;
            var before = JellyfinLibrary.SubtitleVersion(stream);
            File.WriteAllText(path, "updated");
            Assert.NotEqual(before, JellyfinLibrary.SubtitleVersion(stream));
        }
        finally
        {
            File.Delete(path);
        }
    }

    [Fact]
    public void ReadsTrackTitles()
    {
        var stream = Text(2, "und");
        stream.Title = "日本語 (Full)";
        Assert.Equal(((int?, int?, int?)?)(2, null, null), JellyfinLibrary.Tracks([stream]));
    }

    [Fact]
    public void CutterUsesJapaneseAudioAndPadding()
    {
        var item = new MediaEntry("a", "/media/a.mkv", "S", "T", 1, 1, 5, null, 2, "1");
        var args = FfmpegClipCutter.ClipArguments(item, new ClipLine(10000, 12000, "あ", null), "/tmp/x.mp4");
        Assert.Contains("0:2", args);
        Assert.Equal("9.750", args[args.ToList().IndexOf("-ss") + 1]);
        Assert.Equal("2.500", args[args.ToList().IndexOf("-t") + 1]);
        Assert.Equal("/tmp/x.mp4", args[^1]);
    }
}
