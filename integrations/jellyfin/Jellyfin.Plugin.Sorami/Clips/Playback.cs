using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace Jellyfin.Plugin.Sorami.Clips;

/// <summary>Checks the short-lived, file-specific links issued by Sorami.</summary>
internal static class Playback
{
    internal static bool Allows(string? token, string name, long expires, string? signature, long now)
    {
        token = token?.Trim();
        if (token is null || !ClipSettings.IsLinkToken(token) || !ClipFiles.IsClipName(name)
            || expires <= now || expires > now + 330 || signature is not { Length: 64 })
        {
            return false;
        }

        Span<byte> supplied = stackalloc byte[32];
        if (Convert.FromHexString(signature, supplied, out _, out _) != System.Buffers.OperationStatus.Done)
        {
            return false;
        }

        var key = SHA256.HashData(Encoding.UTF8.GetBytes(token));
        var input = "sorami-playback-v1\n" + name + "\n" + expires.ToString(CultureInfo.InvariantCulture);
        var expected = HMACSHA256.HashData(key, Encoding.UTF8.GetBytes(input));
        return CryptographicOperations.FixedTimeEquals(supplied, expected);
    }
}
