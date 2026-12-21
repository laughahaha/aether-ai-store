import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { assets, assetVersion } from './src/assets.js';
import { config, ROOT_DIR } from './src/config.js';
import { getDb, listProducts } from './src/db.js';
import { categories, catalogFor } from './src/catalog.js';
import { closeSeriesStreams, watchSeries } from './src/catalog-updates.js';
import { handleApiRoute } from './src/routes/api.js';
import { handlePageRoute } from './src/routes/pages.js';
import { generateRobotsTxt, generateSitemapXml } from './src/seo.js';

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

const compressed = new Map();
function tryServeStatic(req, res, url) {
  const {pathname} = url;
  if (assets.has(pathname) && url.searchParams.get('v') === assetVersion) {
    const type = MIME_TYPES[path.extname(pathname)];
    const gzip = /(?:^|,)\s*gzip\s*(?:,|$)/i.test(req.headers['accept-encoding'] || '');
    const key = pathname + (gzip ? ':gzip' : '');
    if (!compressed.has(key)) {
      const bytes = assets.get(pathname);
      compressed.set(key, gzip ? gzipSync(bytes) : bytes);
    }
    res.writeHead(200, {'Content-Type':type, 'Cache-Control':'public, max-age=31536000, immutable',
      'Vary':'Accept-Encoding', ...(gzip ? {'Content-Encoding':'gzip'} : {})});
    res.end(compressed.get(key));
    return true;
  }
  if (!pathname || pathname === '/') return false;
  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(PUBLIC_DIR, safePath);
  if (!fullPath.startsWith(PUBLIC_DIR)) return false;
  if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) return false;

  const ext = path.extname(fullPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const cacheControl = pathname.startsWith('/images/') ? 'private, no-store' : 'no-cache, must-revalidate';
  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
  });
  fs.createReadStream(fullPath).pipe(res);
  return true;
}

let db;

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

    if (tryServeStatic(req, res, url)) return;

    res.setHeader('Cache-Control', 'private, no-store');
    if (req.method === 'GET' && pathname === '/api/products/changes') {
      return watchSeries(res,url.searchParams.get('category'),Number(url.searchParams.get('since')));
    }
    if (pathname === '/api/cron/sync-xihu' || pathname === '/api/admin/sync-xihu') {
      res.writeHead(410, {'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify({ok:false,error:'外部库存同步已停用'}));
      return;
    }
    if (pathname === '/auth' && !req.headers.cookie) {
      await handlePageRoute(req, res, url, null);
      return;
    }
    db = await getDb();
    if (pathname === '/sitemap.xml') {
      const {all} = catalogFor(await listProducts(db,{includeInactive:true}));
      res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(generateSitemapXml(categories.filter(c=>all.some(p=>p.category_slug===c.slug)), all));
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
});

function shutdown() {
  closeSeriesStreams();
  server.close(() => {
    try {
      db?.close();
    } catch {
      // ignore close errors
    }
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
