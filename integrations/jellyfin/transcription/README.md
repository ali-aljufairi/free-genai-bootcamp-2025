# Private speech service

This optional CPU service runs in Jellyfin’s network namespace and listens only
on `127.0.0.1:8765`. It accepts one authenticated request at a time. The image
downloads pinned multilingual Whisper base weights at build time. Inference
uses local weights with voice activity detection and no outbound model calls.
No library mounts or published ports are needed.

## Docker setup

From this directory build the image and create a unique key file in a private
location. Keep that file and the Jellyfin plugin configuration private. Use a
different key from the Sorami server link.

```sh
docker build -t sorami-whisper:local .
install -d -m 700 "$HOME/.config/sorami"
(umask 077; set -C; printf 'SORAMI_WHISPER_TOKEN=%s\n' "$(openssl rand -hex 32)" > "$HOME/.config/sorami/whisper.env")
docker run --detach --name sorami-whisper --restart unless-stopped \
  --network container:jellyfin --read-only --tmpfs /tmp:rw,nosuid,nodev,size=64m \
  --cap-drop ALL --security-opt no-new-privileges --cpus 2 --memory 2g \
  --env-file "$HOME/.config/sorami/whisper.env" sorami-whisper:local
```

Replace `jellyfin` with the actual container name. In Compose use
`network_mode: service:jellyfin` and start the worker after Jellyfin. Recreate the
worker if the Jellyfin container is replaced. For a host installation, run the
worker on the same host and bind only to loopback.

Open the [plugin settings](../README.md), choose **Private**, and copy only the
64-character value into **Private speech service key**. Save and run **Sync
Sorami clips**. Audio stays on the host. Titles, selected lines, timings and
playback addresses still sync to the linked Sorami account. Automatic transcripts
may contain errors. No public Sorami release is required for a private install.

## Offline tests

Use Python 3.12 and run `uv sync --frozen` followed by
`uv run --frozen python -m unittest -v`. Tests simulate the speech engine with
synthetic samples. They need no weights, account or provider key.
