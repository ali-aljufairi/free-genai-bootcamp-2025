using Jellyfin.Plugin.Sorami.Clips;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Jellyfin.Plugin.Sorami.Api;

/// <summary>
/// Serves cut clips so Sorami can play them. Clip names are random per server, and nothing else in
/// Jellyfin is reachable through this route.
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
    public IActionResult Get([FromRoute] string name)
    {
        if (!ClipFiles.IsClipName(name))
        {
            return NotFound();
        }

        var path = Path.Combine(files.Folder, name);
        if (!System.IO.File.Exists(path))
        {
            return NotFound();
        }

        var headers = Response.Headers;
        headers.CacheControl = "public, max-age=604800, immutable";
        headers["Cross-Origin-Resource-Policy"] = "cross-origin";
        headers.XContentTypeOptions = "nosniff";
        var type = name.EndsWith(".mp4", StringComparison.Ordinal) ? "video/mp4" : "image/jpeg";
        return PhysicalFile(path, type, enableRangeProcessing: true);
    }
}
