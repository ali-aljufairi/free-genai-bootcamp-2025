using Jellyfin.Plugin.Sorami.Clips;
using Xunit;

namespace Jellyfin.Plugin.Sorami.Tests;

public sealed class ClipFilesTests : IDisposable
{
    private readonly string _root = Path.Combine(Path.GetTempPath(), "sorami-tests-" + Guid.NewGuid().ToString("N"));

    public void Dispose()
    {
        if (Directory.Exists(_root))
        {
            Directory.Delete(_root, true);
        }
    }

    [Theory]
    [InlineData("0123456789abcdef01234567.mp4", true)]
    [InlineData("0123456789abcdef01234567.jpg", true)]
    [InlineData("0123456789ABCDEF01234567.mp4", false)]
    [InlineData("../0123456789abcdef0123.mp4", false)]
    [InlineData("0123456789abcdef01234567.mp4.part", false)]
    [InlineData("state.json", false)]
    [InlineData(null, false)]
    public void OnlyClipNamesAreServed(string? name, bool expected) => Assert.Equal(expected, ClipFiles.IsClipName(name));

    [Fact]
    public void ClipIdsDependOnTheSalt()
    {
        var line = new ClipLine(1000, 2000, "今日は", null);
        var one = ClipFiles.ClipId("a", "item", line);
        Assert.Equal(24, one.Length);
        Assert.Equal(one, ClipFiles.ClipId("a", "item", line));
        Assert.NotEqual(one, ClipFiles.ClipId("b", "item", line));
        Assert.True(ClipFiles.IsClipName(one + ".mp4"));
    }

    [Fact]
    public void StateRoundTripsAndPruneKeepsOtherFiles()
    {
        var files = new ClipFiles(_root);
        Assert.Empty(files.LoadState().Items);
        var state = new SyncState();
        state.Items["item"] = new ItemState { Key = "k", Lines = [new ClipLine(1, 2, "あ", "a")] };
        files.SaveState(state);
        Assert.Equal("あ", files.LoadState().Items["item"].Lines[0].Japanese);

        Directory.CreateDirectory(files.Folder);
        var keep = files.Video("0123456789abcdef01234567");
        var drop = files.Poster("fedcba9876543210fedcba98");
        var other = Path.Combine(files.Folder, "notes.txt");
        File.WriteAllText(keep, "x");
        File.WriteAllText(drop, "x");
        File.WriteAllText(other, "x");
        Assert.Equal(1, files.Prune(new HashSet<string> { Path.GetFileName(keep) }));
        Assert.True(File.Exists(keep));
        Assert.False(File.Exists(drop));
        Assert.True(File.Exists(other));
    }
}
