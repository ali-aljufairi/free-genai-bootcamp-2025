# Sorami plugin for Jellyfin

Cuts short clips from episodes and movies that have a Japanese text subtitle track and
sends the lines to a Sorami account, where they become listening quizzes. The clips stay
on the Jellyfin server; Sorami keeps only the lines, timings and links.

Works with Jellyfin 12.x.

## Install

1. In Sorami, open **Study → Clips**, choose **Link a server** and copy the token. It is
   shown once.
2. In Jellyfin, open **Dashboard → Plugins → Repositories**, add a repository named
   `Sorami` with this address, then install **Sorami** from the catalogue and restart:

   ```
   https://github.com/ali-aljufairi/sorami/releases/download/jellyfin-plugin-repo/manifest.json
   ```

3. Open the plugin's settings and fill in the Sorami address, the token and the https
   address you open Jellyfin at. Sorami plays clips from that address, so it has to work
   in the browser you study in.
4. Run **Sync Sorami clips** under **Scheduled Tasks**, or wait for its daily run.

## What it does

- Reads items with a full (not forced) Japanese text subtitle track, picks a few clear
  lines spread through each one, and matches English lines by time when there is an
  English track.
- Cuts each line to a 480p MP4 with a poster, using Jellyfin's own ffmpeg, into
  `<data>/sorami/clips`. Unchanged items are not read or cut again.
- Serves those files, and nothing else, at `/Sorami/Clips/<id>.mp4` without sign-in.
  Clip ids are random per server, so nobody can work out an address from a show.
- Sends the full clip list to Sorami. Clips that left the library are removed there too.
  If the library suddenly lists nothing, it skips the run rather than emptying Sorami.

## Build

```
dotnet test Jellyfin.Plugin.Sorami.sln
dotnet publish Jellyfin.Plugin.Sorami/Jellyfin.Plugin.Sorami.csproj -c Release -o build
python3 scripts/package.py package --version 0.1.0 --dll build/Jellyfin.Plugin.Sorami.dll --out dist/sorami_0.1.0.zip
```

Releases come from the **Jellyfin plugin release** workflow, run by hand with a version.
It publishes the zip as `jellyfin-plugin-v<version>` and updates `manifest.json` on the
`jellyfin-plugin-repo` release.
