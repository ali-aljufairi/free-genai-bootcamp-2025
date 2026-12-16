# Sorami plugin for Jellyfin

Cuts clips from Japanese subtitles or speech for listening quizzes. Video stays
on Jellyfin. Sorami stores selected lines, titles, timings and playback addresses.

Works with Jellyfin 12.x once the matching Sorami website and plugin release are available.

## Install

1. In Sorami, open **Study → Clips**, choose **Link a server** and copy the token. It is
   shown once.
2. In Jellyfin, open **Dashboard → Plugins → Repositories**, add a repository named
   `Sorami` with this address, then install **Sorami** from the catalogue and restart:

   ```
   https://github.com/ali-aljufairi/sorami/releases/download/jellyfin-plugin-repo/manifest.json
   ```

3. Enter the Sorami address and link token in the plugin settings. Under **Jellyfin
   playback address**, use the HTTPS base URL that works on your study device.
   Include a configured base path and leave off `/web`. Select at least one library.
   Every eligible title in a selected library can be shared with the linked Sorami
   account. This selection is independent of individual Jellyfin user permissions.
4. Run **Sync Sorami clips** under **Scheduled Tasks**, or wait for its daily run.

## Automatic anime clips

Choose **Anime episodes only** for a mixed library. The plugin requires the
series tag or genre **Anime** or **アニメ** and a Japanese audio track. It
checks new episodes on each scheduled run and skips movies. A general
Animation genre or Japanese subtitles alone do not qualify a show.

**Prepare locally before linking** allows preparation without an account token
using subtitles or Private transcription. Clips stay on Jellyfin. Cloud
transcription always requires a token. With local preparation enabled, the
default triggers include server startup and the daily run. Check **Scheduled
Tasks** if you have customized the schedule. After entering a link token,
run **Sync Sorami clips** to send the prepared lines immediately.

## Private servers

Keep Jellyfin private. The plugin makes an outbound HTTPS request to Sorami.
Your browser retrieves video and poster files directly from Jellyfin. If you use
Tailscale, open the private HTTPS address on each study device with Tailscale
connected. Use that same address in the plugin. No inbound access from Sorami,
public tunnel, port forwarding or Jellyfin API key is needed.

If the quiz appears but the clip does not play, check that the same browser can
open Jellyfin, check its local network permission for Sorami and choose **Retry
clip**. This requests fresh links and preserves your quiz. Check both servers'
clocks if playback links expire immediately.

## Episodes without subtitles

**Japanese speech transcription** starts at **Off**. The plugin uses full Japanese
text subtitles first. Missing, unreadable, forced-only, image-only, unusable or
significantly overlong tracks can fall back to speech. Tag the correct audio
track as Japanese in Jellyfin. The plugin skips unlabelled audio.

- **Private** uses the [local service](transcription/README.md) on the same host.
  It never switches to cloud.
- **Sorami Cloud** sends short audio samples to Sorami and Groq. Under **Study →
  Clips**, choose **Review and enable** for this server and confirm. Select
  **Sorami Cloud** in Jellyfin too. Basic or Pro access is required. Turn off
  access in Sorami to stop new requests. Previously synced lines stay available.

For subtitles from a different episode or cut, **Use speech even when Japanese
subtitles are available** overrides the text track across all selected libraries.

A pass transcribes at most three new items, using up to one 30-second sample per
requested clip spread across each video. This generates selected quiz lines.
Silent samples may yield no questions. Automatic transcripts can contain errors.
Check the audio language, service key and permissions if the task fails.

In **Study → Clips → Check transcripts**, play each automatic transcript to
the end. Correct the Japanese and, if needed, edit or clear the English subtitle.
Choose **Confirm for quizzes** only when you’re sure. Unchecked lines stay out
of quizzes and reviews, including wrong-answer choices. Regular syncs preserve
your corrections. A change to the source, timing or synced text requires a new
check.

Without English subtitles, you can still practice listening, missing words,
word meanings in English and kanji readings. Sorami looks for unambiguous
dictionary matches in the Japanese line. **Words I’ve practiced** uses words
you’ve answered correctly in vocabulary practice. **Line meaning in English**
requires a matching English subtitle.

## What it does

- Reads items with a full (not forced) Japanese text subtitle track, picks a few clear
  lines spread through each one, and matches English lines by time when there is an
  English track. When Jellyfin knows the duration, the plugin omits lines that
  end after the video and skips Japanese tracks that overrun it by more than
  30 seconds. Check that the subtitles match the exact episode and cut. After
  replacing a subtitle file, refresh the item in Jellyfin and sync again.
- Cuts each line to a 480p MP4 with a poster, using Jellyfin's own ffmpeg, into
  `<data>/sorami/clips`. Unchanged items are not read or cut again.
- Checks a five-minute signature on every clip and poster request, including
  range requests. The bare file path returns 404. Keep signed addresses private.
  A person who has a valid address and network access can use it until expiry.
  Unlinking stops new signatures. Changing the plugin token invalidates old ones.
- Sends the full clip list to Sorami. Clips that left the library are removed there too.
  If the library suddenly lists nothing, it skips the run rather than emptying Sorami.

## Build

```
dotnet test Jellyfin.Plugin.Sorami.sln
dotnet publish Jellyfin.Plugin.Sorami/Jellyfin.Plugin.Sorami.csproj -c Release -o build
python3 scripts/package.py package --version 0.1.1 --dll build/Jellyfin.Plugin.Sorami.dll --out dist/sorami_0.1.1.zip
```

Releases come from the **Jellyfin plugin release** workflow, run by hand with a version.
It publishes the zip as `jellyfin-plugin-v<version>` and updates `manifest.json` on the
`jellyfin-plugin-repo` release.
