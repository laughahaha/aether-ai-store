import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { config, ROOT_DIR } from './src/config.js';
import { getDb, listCategories, listProducts } from './src/db.js';
import { handleApiRoute } from './src/routes/api.js';
import { handlePageRoute } from './src/routes/pages.js';
import { generateRobotsTxt, generateSitemapXml } from './src/seo.js';
import { startXihuSyncScheduler } from './src/xihu-sync.js';

const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
};

function tryServeStatic(res, pathname) {
  if (!pathname || pathname === '/') return false;
  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(PUBLIC_DIR, safePath);
  if (!fullPath.startsWith(PUBLIC_DIR)) return false;
  if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) return false;

  const ext = path.extname(fullPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const cacheControl = 'no-cache, must-revalidate';
  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
  });
  fs.createReadStream(fullPath).pipe(res);
  return true;
}

const db = await getDb();
const stopSyncScheduler = startXihuSyncScheduler(db);

const server = http.createServer(async (req, res) => {
  try {
    const hostHeader = req.headers.host || `localhost:${config.port}`;
    const url = new URL(req.url || '/', `http://${hostHeader}`);
    const { pathname } = url;

    if (pathname === '/robots.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
      res.end(generateRobotsTxt());
      return;
    }

    if (pathname === '/sitemap.xml') {
      const [categories, products] = await Promise.all([listCategories(db), listProducts(db)]);
      res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=1800' });
      res.end(generateSitemapXml(categories, products));
      return;
    }

    if (tryServeStatic(res, pathname)) {
      return;
    }

    if (pathname.startsWith('/api/')) {
      await handleApiRoute(req, res, url, db);
      return;
    }

    await handlePageRoute(req, res, url, db);
  } catch (err) {
    console.error('[Server Error]', err);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    res.end('Internal Server Error');
  }
});

server.listen(config.port, config.host, () => {
  console.log(`[AetherAI Store] Running at ${config.siteUrl} (listening on ${config.host}:${config.port})`);
  console.log(`[AetherAI Store] Storage mode: ${db.kind}${db.kind === 'local-sqlite' ? ` (${config.dbPath})` : ''}`);
});

function shutdown() {
  stopSyncScheduler?.();
  server.close(() => {
    try {
      db.close();
    } catch {
      // ignore close errors
    }
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
