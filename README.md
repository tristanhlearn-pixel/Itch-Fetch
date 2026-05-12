# itchfetch

A tiny web frontend for [itchio-downloader](https://github.com/Wal33D/itchio-downloader). Paste an itch.io URL, get a zip in your browser. No account, no Butler, no desktop app.

```
┌─────────────────────────────────────────────────────────┐
│  browser  ──URL──▶  Node/Express  ──▶  itch.io          │
│  browser  ◀──zip stream──  Node/Express  (temp file)    │
└─────────────────────────────────────────────────────────┘
```

## Why a server?

The `itchio-downloader` package only works server-side — it scrapes itch.io pages and follows the CSRF+download-URL flow, both of which a browser can't do directly because of CORS. This project is the thinnest possible wrapper: an Express server that runs the library and pipes the resulting zip back through the response.

## Run locally

```bash
npm install
npm start
# → http://localhost:3000
```

That's it. Paste a URL like `https://baraklava.itch.io/manic-miners` and click Fetch.

## Deploy

You picked a cloud host — here's how to ship to each. The Dockerfile is the source of truth; every host below just runs that container.

### Railway (easiest)

1. Push this folder to a GitHub repo.
2. Go to [railway.app](https://railway.app), click **New Project → Deploy from GitHub repo**.
3. Pick the repo. Railway auto-detects the Dockerfile and deploys.
4. Click **Settings → Networking → Generate Domain** to get a public URL.

Free tier gives you ~$5/month of credit, plenty for personal use. Filesystem is ephemeral, which is exactly what we want — temp files vanish on restart.

### Render

1. Push to GitHub.
2. Go to [render.com](https://render.com), click **New → Blueprint**, point at your repo.
3. Render reads `render.yaml` and provisions a free web service.
4. First boot takes a couple of minutes; you'll get a `*.onrender.com` URL.

Caveat: the free Render tier spins down after 15 minutes of inactivity. First request after sleep takes ~30 seconds to wake up.

### Fly.io

```bash
# install flyctl: https://fly.io/docs/hands-on/install-flyctl/
fly launch --no-deploy        # edit the generated app name in fly.toml if you like
fly deploy
fly open
```

`auto_stop_machines = "stop"` in `fly.toml` means it scales to zero when idle, which keeps you on the free tier. Cold starts are ~1–2s.

## Configuration

| Env var | Default | What it does |
|---|---|---|
| `PORT` | `3000` | Server port. All three hosts set this automatically. |

## Limits you should know about

- **Big games are slow.** Streaming a 500MB zip through your server doubles the bandwidth bill (in + out). If you plan to host this publicly, watch your egress.
- **Memory.** Default is 512MB on Fly; bump to 1GB if you hit OOMs on large downloads.
- **No HTTPS proxy buffering** required — the server pipes the file stream directly, so memory stays low.
- **Cleanup.** Temp files in `/tmp/itch-*` are deleted when the stream closes. A sweeper also nukes anything older than 30 minutes, in case a connection died mid-download.
- **Security.** The server validates that the submitted URL is on `*.itch.io`. The `/api/download` endpoint confines reads to `os.tmpdir()`. Don't put this behind a public URL without thinking about rate limits — you don't want strangers using your bandwidth to mirror games.

## License

The wrapper code here is yours to do what you want with. `itchio-downloader` is ISC-licensed by Wal33D. Follow itch.io's [Terms of Service](https://itch.io/docs/general/terms) — only free games, no payment bypass.
