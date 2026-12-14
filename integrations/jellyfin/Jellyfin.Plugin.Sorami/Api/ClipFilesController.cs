using Jellyfin.Plugin.Sorami.Clips;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Jellyfin.Plugin.Sorami.Api;

/// <summary>
/// Uses Sorami's file signature in place of a Jellyfin browser session.
/// </summary>
[ApiController]
[AllowAnonymous]
[Route("Sorami/Clips")]
public sealed class ClipFilesController(ClipFiles files) : ControllerBase
{
    [HttpGet("{name}")]
    [HttpHead("{name}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public IActionResult Get([FromRoute] string name, [FromQuery] long expires, [FromQuery] string? signature)
    {
        Response.Headers.CacheControl = "private, no-store";
        if (!Playback.Allows(Plugin.Instance?.Configuration.LinkToken, name, expires, signature, DateTimeOffset.UtcNow.ToUnixTimeSeconds()))
        {
            return NotFound();
        }

        var path = Path.Combine(files.Folder, name);
        if (!System.IO.File.Exists(path))
        {
            return NotFound();
        }

        var headers = Response.Headers;
        headers["Cross-Origin-Resource-Policy"] = "cross-origin";
        headers.XContentTypeOptions = "nosniff";
        var type = name.EndsWith(".mp4", StringComparison.Ordinal) ? "video/mp4" : "image/jpeg";
        return PhysicalFile(path, type, enableRangeProcessing: true);
    }
}
