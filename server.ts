import express from 'express';
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/download-html', (_req, res) => {
    const candidates = [
      path.resolve(process.cwd(), 'public', 'Street_Blaze_HTML5.html'),
      path.resolve(process.cwd(), 'dist', 'Street_Blaze_HTML5.html'),
    ];
    const filePath = candidates.find((p) => fs.existsSync(p));
    if (!filePath) {
      res.status(404).json({ error: 'Standalone HTML build not found' });
      return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="Street_Blaze_HTML5.html"');
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(filePath);
  });

  app.get('/api/download-zip', (_req, res) => {
    const candidates = [
      path.resolve(process.cwd(), 'public', 'Street_Blaze_GitHub.zip'),
      path.resolve(process.cwd(), 'dist', 'Street_Blaze_GitHub.zip'),
    ];
    const filePath = candidates.find((p) => fs.existsSync(p));
    if (!filePath) {
      res.status(404).json({ error: 'Project ZIP bundle not found' });
      return;
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="Street_Blaze_GitHub.zip"');
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(filePath);
  });

  if (!IS_PROD) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Street Blaze server listening on http://0.0.0.0:${PORT} (${IS_PROD ? 'prod' : 'dev'})`);
  });
}

startServer();
