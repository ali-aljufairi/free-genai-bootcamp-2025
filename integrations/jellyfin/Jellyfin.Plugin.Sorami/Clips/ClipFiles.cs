using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Jellyfin.Plugin.Sorami.Clips;

/// <summary>The folder that holds cut clips and the plugin's sync state.</summary>
public sealed partial class ClipFiles
{
    public ClipFiles(string dataFolder)
    {
        Root = dataFolder;
        Folder = Path.Combine(dataFolder, "clips");
        StateFile = Path.Combine(dataFolder, "state.json");
    }

    public string Root { get; }

    public string Folder { get; }

    public string StateFile { get; }

    [GeneratedRegex("^[a-f0-9]{24}\\.(mp4|jpg)$")]
    private static partial Regex ClipName();

    /// <summary>Only names the plugin makes may be served or removed.</summary>
    public static bool IsClipName(string? name) => name is not null && ClipName().IsMatch(name);

    /// <summary>
    /// A clip id mixes in this server's random salt, so nobody can work out a clip's address from a
    /// show they know.
    /// </summary>
    public static string ClipId(string salt, string itemId, ClipLine line)
    {
        var raw = $"{salt}:{itemId}:{line.StartMs}:{line.EndMs}:{line.Japanese}";
        return Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(raw)))[..24];
    }

    public string Video(string id) => Path.Combine(Folder, id + ".mp4");

    public string Poster(string id) => Path.Combine(Folder, id + ".jpg");

    public SyncState LoadState()
    {
        try
        {
            using var stream = File.OpenRead(StateFile);
            return JsonSerializer.Deserialize<SyncState>(stream) ?? new SyncState();
        }
        catch (Exception error) when (error is IOException or JsonException or UnauthorizedAccessException)
        {
            return new SyncState();
        }
    }

    public void SaveState(SyncState state)
    {
        Directory.CreateDirectory(Root);
        var temporary = StateFile + ".part";
        File.WriteAllText(temporary, JsonSerializer.Serialize(state));
        File.Move(temporary, StateFile, true);
    }

    /// <summary>Removes clip files that are no longer kept. Other files are left alone.</summary>
    public int Prune(IReadOnlySet<string> keep)
    {
        if (!Directory.Exists(Folder))
        {
            return 0;
        }

        var removed = 0;
        foreach (var path in Directory.EnumerateFiles(Folder))
        {
            var name = Path.GetFileName(path);
            if (IsClipName(name) && !keep.Contains(name))
            {
                File.Delete(path);
                removed++;
            }
        }

        return removed;
    }
}

/// <summary>Lines chosen for each item, so unchanged items are not read again.</summary>
public sealed class SyncState
{
    public Dictionary<string, ItemState> Items { get; set; } = new(StringComparer.Ordinal);
}

public sealed class ItemState
{
    public string Key { get; set; } = string.Empty;

    public List<ClipLine> Lines { get; set; } = [];
}
