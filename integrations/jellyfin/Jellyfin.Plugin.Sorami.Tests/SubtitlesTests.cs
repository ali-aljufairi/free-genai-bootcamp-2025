using Jellyfin.Plugin.Sorami.Clips;
using Xunit;

namespace Jellyfin.Plugin.Sorami.Tests;

public sealed class SubtitlesTests
{
    private const string Japanese = """
        1
        00:00:01,000 --> 00:00:03,500
        <i>（ナレーター）</i>今日は学校に行きます

        2
        00:00:30,000 --> 00:00:32,000
        ♪～

        3
        00:01:00,000 --> 00:01:03,000
        明日、駅で待っています

        4
        00:01:10,000 --> 00:01:12,000
        OK
        """;

    private const string English = """
        1
        00:00:01,200 --> 00:00:03,400
        - Today I'm going to school.

        2
        00:01:00,100 --> 00:01:02,900
        [door opens] I'll wait at the station tomorrow.
        """;

    [Fact]
    public void ParsesSubRip()
    {
        var cues = Subtitles.ParseSrt(Japanese);
        Assert.Equal(4, cues.Count);
        Assert.Equal(1000, cues[0].StartMs);
        Assert.Equal(3500, cues[0].EndMs);
    }

    [Fact]
    public void CleansSpeakerNamesAndTags()
    {
        Assert.Equal("今日は学校に行きます", Subtitles.CleanJapanese("<i>（ナレーター）</i>今日は学校に行きます"));
        Assert.Equal("I'll wait.", Subtitles.CleanEnglish("[door opens] <b>I'll wait.</b>"));
    }

    [Fact]
    public void PicksSpreadOutJapaneseLines()
    {
        var picked = Subtitles.Pick(Subtitles.ParseSrt(Japanese), 4);
        Assert.Equal(new[] { "今日は学校に行きます", "明日、駅で待っています" }, picked.Select(cue => cue.Text));
    }

    [Fact]
    public void MatchesEnglishByTime()
    {
        var english = Subtitles.ParseSrt(English);
        var line = Subtitles.Pick(Subtitles.ParseSrt(Japanese), 4)[1];
        Assert.Equal("I'll wait at the station tomorrow.", Subtitles.Translation(line, english));
        Assert.Null(Subtitles.Translation(new Cue(500000, 502000, "x"), english));
    }

    [Fact]
    public void RejectsLinesThatAreNotJapanese()
    {
        Assert.False(Subtitles.Usable("OK OK OK", 2000));
        Assert.False(Subtitles.Usable("今日は学校に行きます", 500));
        Assert.True(Subtitles.Usable("今日は学校に行きます", 2000));
    }
}
