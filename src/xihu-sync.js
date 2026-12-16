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

// Historical parser and code map are retained for offline comparison only.
export async function syncXihuInventory() {
  return {disabled:true,checkedCount:0,updatedCount:0,soldOutCount:0};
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

export function startXihuSyncScheduler() {
  return null;
}
