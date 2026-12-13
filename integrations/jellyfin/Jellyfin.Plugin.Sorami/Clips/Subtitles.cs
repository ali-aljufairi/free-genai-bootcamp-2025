using System.Globalization;
using System.Text.RegularExpressions;

namespace Jellyfin.Plugin.Sorami.Clips;

/// <summary>One subtitle cue, times in milliseconds.</summary>
public sealed record Cue(int StartMs, int EndMs, string Text)
{
    public int DurationMs => EndMs - StartMs;
}

/// <summary>Reads subtitles and chooses lines that make good listening clips.</summary>
public static partial class Subtitles
{
    [GeneratedRegex(@"(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})")]
    private static partial Regex Timestamp();

    [GeneratedRegex(@"</?[A-Za-z][^>]*>|\{\\[^}]*\}")]
    private static partial Regex Tag();

    // Sound effects, speaker names and readings that hearing-impaired subtitles add.
    [GeneratedRegex(@"（[^）]*）|\([^)]*\)|\[[^\]]*\]|【[^】]*】|〔[^〕]*〕|［[^］]*］")]
    private static partial Regex Noise();

    [GeneratedRegex("[♪♫➡→⇒～〜]+")]
    private static partial Regex Marks();

    [GeneratedRegex(@"[぀-ヿ㐀-䶿一-鿿]")]
    private static partial Regex KanaKanji();

    [GeneratedRegex(@"[㐀-䶿一-鿿々]{2,}|[ァ-ヺー]{2,}")]
    private static partial Regex Target();

    [GeneratedRegex("[A-Za-z]")]
    private static partial Regex Latin();

    [GeneratedRegex(@"\[[^\]]*\]|\([^)]*\)|♪")]
    private static partial Regex EnglishNoise();

    [GeneratedRegex(@"^\s*-\s*", RegexOptions.Multiline)]
    private static partial Regex Dash();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Space();

    [GeneratedRegex(@"\n\s*\n")]
    private static partial Regex Blank();

    private static int Ms(Match match, int first)
    {
        int Part(int index) => int.Parse(match.Groups[index].Value, CultureInfo.InvariantCulture);
        var fraction = int.Parse(match.Groups[first + 3].Value.PadRight(3, '0'), CultureInfo.InvariantCulture);
        return (((Part(first) * 60) + Part(first + 1)) * 60 + Part(first + 2)) * 1000 + fraction;
    }

    /// <summary>Returns SubRip cues in time order. Lines inside a cue keep their breaks.</summary>
    public static IReadOnlyList<Cue> ParseSrt(string text)
    {
        var cues = new List<Cue>();
        text = text.TrimStart('﻿').Replace("\r\n", "\n", StringComparison.Ordinal).Replace('\r', '\n');
        foreach (var block in Blank().Split(text))
        {
            var lines = block.Trim('\n').Split('\n');
            for (var position = 0; position < lines.Length; position++)
            {
                var match = Timestamp().Match(lines[position]);
                if (!match.Success)
                {
                    continue;
                }

                var start = Ms(match, 1);
                var end = Ms(match, 5);
                var body = string.Join('\n', lines.Skip(position + 1)).Trim();
                if (body.Length > 0 && end > start)
                {
                    cues.Add(new Cue(start, end, body));
                }

                break;
            }
        }

        return cues.OrderBy(cue => cue.StartMs).ThenBy(cue => cue.EndMs).ToList();
    }

    /// <summary>Drops tags, sound notes and speaker names, and joins the lines of one cue.</summary>
    public static string CleanJapanese(string text)
    {
        text = Tag().Replace(text, string.Empty);
        text = Noise().Replace(text, string.Empty);
        text = Marks().Replace(text, string.Empty);
        text = text.Replace("<", string.Empty, StringComparison.Ordinal).Replace(">", string.Empty, StringComparison.Ordinal);
        var lines = text.Split('\n').Select(line => line.Trim().Trim('　')).Where(line => line.Length > 0);
        return string.Concat(lines).Trim();
    }

    public static string CleanEnglish(string text)
    {
        text = Tag().Replace(text, string.Empty);
        text = EnglishNoise().Replace(text, string.Empty);
        text = Dash().Replace(text, string.Empty);
        text = text.Replace("<", string.Empty, StringComparison.Ordinal).Replace(">", string.Empty, StringComparison.Ordinal);
        return Space().Replace(text, " ").Trim();
    }

    /// <summary>
    /// A clip line is mostly Japanese, short enough to hear in one go and long enough to matter.
    /// </summary>
    public static bool Usable(string text, int durationMs, int minChars = 5, int maxChars = 40)
    {
        if (text.Length < minChars || text.Length > maxChars || durationMs < 1000 || durationMs > 8000)
        {
            return false;
        }

        if (Latin().IsMatch(text))
        {
            return false;
        }

        return KanaKanji().Matches(text).Count >= Math.Max(4, (int)(text.Length * 0.6));
    }

    /// <summary>Prefers lines with a word to blank out and a length near fifteen characters.</summary>
    public static int Score(string text) => (Target().IsMatch(text) ? 10 : 0) - (Math.Abs(text.Length - 15) / 3);

    /// <summary>Chooses up to count lines spread across the episode, the best line in each stretch.</summary>
    public static IReadOnlyList<Cue> Pick(IReadOnlyList<Cue> cues, int count, int minGapMs = 20000)
    {
        if (count <= 0)
        {
            return [];
        }

        var seen = new HashSet<string>(StringComparer.Ordinal);
        var unique = new List<Cue>();
        foreach (var cue in cues)
        {
            var clean = cue with { Text = CleanJapanese(cue.Text) };
            if (Usable(clean.Text, clean.DurationMs) && seen.Add(clean.Text))
            {
                unique.Add(clean);
            }
        }

        if (unique.Count == 0)
        {
            return [];
        }

        var first = unique[0].StartMs;
        var last = unique[^1].EndMs;
        var width = Math.Max(1, ((last - first) / count) + 1);
        var chosen = new List<Cue>();
        for (var bucket = 0; bucket < count; bucket++)
        {
            long low = first + ((long)bucket * width);
            long high = first + ((long)(bucket + 1) * width);
            var best = unique
                .Where(cue => cue.StartMs >= low && cue.StartMs < high)
                .OrderByDescending(cue => Score(cue.Text))
                .ThenBy(cue => cue.StartMs)
                .FirstOrDefault(cue => chosen.All(other => Math.Abs(cue.StartMs - other.StartMs) >= minGapMs));
            if (best is not null)
            {
                chosen.Add(best);
            }
        }

        return chosen.OrderBy(cue => cue.StartMs).ToList();
    }

    /// <summary>English text whose timing covers at least half of the Japanese line.</summary>
    public static string? Translation(Cue cue, IReadOnlyList<Cue> english)
    {
        var parts = new List<string>();
        foreach (var other in english)
        {
            var overlap = Math.Min(cue.EndMs, other.EndMs) - Math.Max(cue.StartMs, other.StartMs);
            if (overlap > 0 && overlap * 2 >= Math.Min(cue.DurationMs, other.DurationMs))
            {
                var text = CleanEnglish(other.Text);
                if (text.Length > 0)
                {
                    parts.Add(text);
                }
            }
        }

        var joined = string.Join(' ', parts).Trim();
        if (joined.Length > 500)
        {
            joined = joined[..500].Trim();
        }

        return joined.Length > 0 ? joined : null;
    }
}
