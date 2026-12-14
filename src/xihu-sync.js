import { config } from './config.js';

export const XIHU_SERIES_PATHS = [
  '/item/gemini',
  '/item/gpt',
  '/item/claude',
  '/item/group-1ca3b3ea',
  '/item/muse',
];

// Mapping from xihu.chat SKU code -> local product slug
export const XIHU_SKU_TO_SLUG = {
  sub3: 'gemini-pro-3m-promo',
  'sku-bc90fa7e': 'gemini-pro-3m-account',
  'sku-9ce8b89e': 'gemini-pro-1m-direct',
  'sku-19129fd9': 'gemini-pro-1m-family',
  'sku-35cfda9f': 'gemini-ultra-5x-family',
  'sku-598535d0': 'gpt-go-1m-direct',
  'sku-3d18334d': 'gpt-plus-1m-direct',
  'sku-83dc55b2': 'gpt-plus-1m-account',
  'sku-45fc283d': 'gpt-pro-100-1m-direct',
  'sku-32f2390e': 'claude-pro-1m-account',
  'sku-232c2c54': 'google-gmail-random-region',
  'sku-1e9b4dba': 'duolingo-super-1m-card',
  'sku-a5eb36eb': 'x-account',
  'sku-aabe9c45': 'muse-token-1b',
  'sku-6132bd44': 'muse-token-31b',
};

export function parseXihuPageProducts(html) {
  const chunks = [];
  const regex = /self\.__next_f\.push\(\[1,"(.*?)"\]\)/gs;
  let match;
  while ((match = regex.exec(html)) !== null) {
    try {
      chunks.push(JSON.parse(`"${match[1]}"`));
    } catch {
      chunks.push(match[1]);
    }
  }
  const full = chunks.join('\n');
  const groupMatch = full.match(/"group":(\{.*?"products":\[.*?\]),"initialProductId"/s);
  if (!groupMatch) return [];

  const rawJson = `{${groupMatch[0].slice(0, groupMatch[0].lastIndexOf(',"initialProductId"'))}}`;
  const parsed = JSON.parse(rawJson);
  const list = Array.isArray(parsed.products) ? parsed.products : [];
  return list.map((p) => {
    const isSoldOut =
      Boolean(p.manualSoldOut) ||
      (p.deliveryMode === 'instant_inventory' && Number(p.availableStock ?? 0) <= 0);
    return {
      code: p.code,
      name: p.name,
      deliveryMode: p.deliveryMode,
      availableStock: p.availableStock,
      manualSoldOut: Boolean(p.manualSoldOut),
      isSoldOut,
    };
  });
}

async function defaultFetchText(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AetherAI-StockSync/1.0)' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return res.text();
}

export async function getSetting(db, key) {
  const row = await db.get('SELECT value FROM app_settings WHERE key = ?', [key]);
  return row ? row.value : null;
}

export async function setSetting(db, key, value) {
  await db.run(
    `INSERT INTO app_settings (key, value, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
    [key, String(value)]
  );
}

export async function getXihuSyncStatus(db) {
  const raw = await getSetting(db, 'xihu_last_sync_status');
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function syncXihuInventory(db, { fetchText = defaultFetchText, slot = null } = {}) {
  const startedAt = new Date().toISOString();
  const observed = [];
  const errors = [];

  for (const path of XIHU_SERIES_PATHS) {
    const url = `https://xihu.chat${path}`;
    try {
      const html = await fetchText(url);
      const products = parseXihuPageProducts(html);
      observed.push(...products);
    } catch (err) {
      errors.push(`${path}: ${err.message}`);
    }
  }

  let markedSoldOut = [];
  let updatedCount = 0;

  for (const item of observed) {
    const localSlug = XIHU_SKU_TO_SLUG[item.code];
    if (!localSlug) continue;
    const local = await db.get('SELECT id, title, stock FROM products WHERE slug = ?', [localSlug]);
    if (!local) continue;

    if (item.isSoldOut) {
      if (Number(local.stock) !== 0) {
        await db.run('UPDATE products SET stock = 0 WHERE id = ?', [local.id]);
        updatedCount += 1;
      }
      markedSoldOut.push({ slug: localSlug, title: local.title, xihuCode: item.code });
    } else if (Number(local.stock) === 0) {
      // XIHU restocked this SKU -> restore stock cleanly
      const nextStock =
        item.deliveryMode === 'instant_inventory' && Number(item.availableStock) > 0
          ? Number(item.availableStock)
          : 100;
      await db.run('UPDATE products SET stock = ? WHERE id = ?', [nextStock, local.id]);
      updatedCount += 1;
    }
  }

  const summary = {
    lastRunAt: startedAt,
    slot: slot || getCurrentShanghaiSlot().slotKey,
    checkedCount: observed.length,
    updatedCount,
    soldOutSlugs: markedSoldOut.map((s) => s.slug),
    soldOutCount: markedSoldOut.length,
    errors,
  };

  await setSetting(db, 'xihu_last_sync_status', JSON.stringify(summary));
  if (slot) {
    await setSetting(db, 'xihu_last_sync_slot', slot);
  }
  return summary;
}

export function getCurrentShanghaiSlot(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const hourNum = Number.parseInt(map.hour, 10) % 24;
  const slotHour = hourNum >= 12 ? '12' : '00';
  const dateStr = `${map.year}-${map.month}-${map.day}`;
  return {
    dateStr,
    hourNum,
    minuteNum: Number.parseInt(map.minute, 10),
    slotKey: `${dateStr}-${slotHour}`,
  };
}

export function startXihuSyncScheduler(db) {
  if (!config.xihuSyncEnabled) return null;

  let running = false;

  async function checkAndRun() {
    if (running) return;
    running = true;
    try {
      const { slotKey } = getCurrentShanghaiSlot();
      const lastSlot = await getSetting(db, 'xihu_last_sync_slot');
      if (lastSlot !== slotKey) {
        const result = await syncXihuInventory(db, { slot: slotKey });
        console.log(
          `[XIHU Sync] Slot ${slotKey} completed: checked=${result.checkedCount}, updated=${result.updatedCount}, soldOut=${result.soldOutCount}`
        );
      }
    } catch (err) {
      console.error('[XIHU Sync Error]', err.message);
    } finally {
      running = false;
    }
  }

  // Catch up immediately 5s after boot if the latest 00:00 or 12:00 slot hasn't synced yet, then check every 60s
  const bootTimer = setTimeout(checkAndRun, 5000);
  bootTimer.unref?.();
  const intervalTimer = setInterval(checkAndRun, 60 * 1000);
  intervalTimer.unref?.();
  return () => {
    clearTimeout(bootTimer);
    clearInterval(intervalTimer);
  };
}
