// One Render process. Notify open series pages only after a merchant write
// commits. No product data on the stream and no periodic database reads.
const started = Date.now();
export let catalogVersion = started;
const changed = new Map();
const viewers = new Map();

export function watchSeries(res, slug, since) {
  if (!slug || !/^[a-z0-9_-]+$/.test(slug) || !Number.isSafeInteger(since) || since<=0) {
    res.writeHead(400);
    return res.end();
  }
  res.writeHead(200, {'Content-Type':'text/event-stream', 'Cache-Control':'no-store, no-transform'});
  // Covers writes between the page read and subscription, or a reconnect.
  if (since < (changed.get(slug) ?? started)) return res.end('data: changed\n\n');
  res.write(': ready\n\n');
  viewers.set(res,slug);
  res.on('close',()=>viewers.delete(res));
}

export function notifySeries(...slugs) {
  catalogVersion = Math.max(catalogVersion+1,Date.now());
  for (const slug of slugs) if (slug) changed.set(slug,catalogVersion);
  for (const [res,slug] of viewers) {
    if (!res.writableEnded && slugs.includes(slug)) res.end('data: changed\n\n');
  }
}

setInterval(()=>{
  for (const res of viewers.keys()) if (!res.writableEnded) res.write(': ping\n\n');
},25000).unref();

export function closeSeriesStreams() {
  for (const res of viewers.keys()) res.end();
}
