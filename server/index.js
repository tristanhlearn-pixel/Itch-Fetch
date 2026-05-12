// server/index.js
//
// Tiny Express server that wraps itchio-downloader.
// The browser POSTs a URL, the server downloads the game into a per-request
// temp directory, streams the zip back to the browser, and deletes the temp
// directory afterwards. This keeps the host's disk clean and works on any
// ephemeral-filesystem cloud (Railway/Render/Fly).

const express = require('express');
const path = require('path');
const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');

const { downloadGame } = require('itchio-downloader');

const app = express();
app.use(express.json({ limit: '64kb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

// Basic URL guard — only accept itch.io hosts. The library is happy to follow
// links elsewhere if you point it at a fake URL, so we filter here defensively.
function isValidItchUrl(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    return u.hostname === 'itch.io' || u.hostname.endsWith('.itch.io');
  } catch {
    return false;
  }
}

// Resolve & stream in one shot. The browser POSTs a URL, the server downloads
// the game to a per-request temp directory, and pipes the zip back through the
// HTTP response. Temp dir is deleted when the response closes.
app.post('/api/fetch', async (req, res) => {
  const { url } = req.body || {};
  if (!isValidItchUrl(url)) {
    return res.status(400).json({ error: 'Please provide a valid itch.io URL.' });
  }

  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'itch-dl-'));
  try {
    const result = await downloadGame({
      itchGameUrl: url,
      downloadDirectory: tmpDir,
      writeMetaData: false,
    });

    if (!result.status || !result.filePath) {
      await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
      return res.status(502).json({ error: result.message || 'Download failed.' });
    }

    const fileName = path.basename(result.filePath);
    const stat = await fsp.stat(result.filePath);

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Length', stat.size);
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('X-Game-Title', encodeURIComponent(result.metaData?.title || fileName));

    const stream = fs.createReadStream(result.filePath);
    stream.pipe(res);

    const cleanup = () =>
      fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    stream.on('close', cleanup);
    res.on('close', cleanup);
  } catch (err) {
    await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    if (!res.headersSent) {
      res.status(500).json({ error: err.message || 'Unexpected server error.' });
    }
  }
});

// Periodic sweep: nuke /tmp/itch-* directories older than 30 minutes. Belt and
// suspenders in case a request died without cleanup.
setInterval(async () => {
  try {
    const tmp = os.tmpdir();
    const entries = await fsp.readdir(tmp);
    const now = Date.now();
    for (const name of entries) {
      if (!name.startsWith('itch-')) continue;
      const full = path.join(tmp, name);
      try {
        const stat = await fsp.stat(full);
        if (now - stat.mtimeMs > 30 * 60 * 1000) {
          await fsp.rm(full, { recursive: true, force: true });
        }
      } catch {}
    }
  } catch {}
}, 5 * 60 * 1000).unref();

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`itchio-web listening on http://localhost:${PORT}`);
});
