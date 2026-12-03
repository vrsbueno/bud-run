import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import handler from './api/data.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;

const envLocalPath = path.join(__dirname, '.env.local');
if (fs.existsSync(envLocalPath)) {
    for (const line of fs.readFileSync(envLocalPath, 'utf8').split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx > 0) {
            const k = trimmed.slice(0, eqIdx).trim();
            const v = trimmed.slice(eqIdx + 1).trim();
            process.env[k] ??= v;
        }
    }
}

const server = http.createServer(async (req, res) => {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  const pathname = new URL(req.url, 'http://localhost').pathname;

  // 1. API Route: /api/data
  if (pathname === '/api/data') {
    // Adapter for Vercel handler (status and json helpers)
    const vercelRes = {
      statusCode: 200,
      headers: {},
      setHeader(key, value) {
        this.headers[key] = value;
        res.setHeader(key, value);
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(data) {
        res.writeHead(this.statusCode, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(data));
      }
    };

    try {
      await handler(req, vercelRes);
    } catch (err) {
      console.error('Server error on /api/data:', err);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  // 2. PWA static assets (/manifest.json & /icon.svg)
  if (pathname === '/manifest.json' || pathname === '/icon.svg') {
    const assetPath = path.join(__dirname, pathname.slice(1));
    const mimeType = pathname === '/manifest.json' ? 'application/manifest+json; charset=utf-8' : 'image/svg+xml';
    fs.readFile(assetPath, 'utf-8', (err, content) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Arquivo não encontrado: ' + pathname);
        return;
      }
      res.writeHead(200, { 'Content-Type': mimeType });
      res.end(content);
    });
    return;
  }

  // 3. Static index.html
  const indexPath = path.join(__dirname, 'index.html');
  fs.readFile(indexPath, 'utf-8', (err, content) => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Erro ao carregar index.html: ' + err.message);
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(content);
  });
});

server.listen(PORT, () => {
  console.log(`Bud-Run local server running at http://localhost:${PORT}`);
});

