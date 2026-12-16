// Reviewed, product-only operation. No connection discovery, startup job or public HTTP route.
// The caller supplies a dedicated BEGIN IMMEDIATE transaction and a trusted store inventory reader.
import { createHash } from 'node:crypto';
import { validStock } from '../src/fulfillment.js';

const site = 'https://aether-ai-store.onrender.com/';
export const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const version = row => digest(Object.keys(row).sort().map(k => [k,row[k]]));
const requireThat = (ok, code) => { if (!ok) throw Error(code); };
const positive = n => Number.isSafeInteger(n) && n > 0;
const getLog = (tx, batch, stage) => tx.get(
  'SELECT payload,checksum FROM product_release_log WHERE batch=? AND stage=?', [batch,stage]);

function target(env) {
  const { batch, revision, databaseId, backupId, expectedListed, limit } = env;
  requireThat(env.site === site && [batch,revision,databaseId,backupId].every(
    s => typeof s === 'string' && /^[\w.-]{1,96}$/.test(s)) &&
    env.channelVerified === true && env.restoreVerified === true && env.syncDisabled === true &&
    env.manualReady === true && typeof env.readLive === 'function', 'ENVIRONMENT');
  requireThat(positive(expectedListed) && positive(limit) && limit < expectedListed, 'COUNT');
  return { site, batch:'retire-'+batch, revision, databaseId, backupId, expectedListed, limit };
}

// Never infer availability from a listing, a public projection, an upstream flag or a stock hold.
// Sources must attest the complete current set, including the target rows during verification.
async function inspect(tx, env, binding, hidden) {
  const start = Date.now();
  const parameters = hidden.map(c => c.id);
  const include = hidden.length ? ' OR id IN ('+parameters.map(() => '?').join(',')+')' : '';
  const rows = await tx.all('SELECT * FROM products WHERE is_active=1'+include+' ORDER BY id', parameters);
  requireThat(rows.length === binding.expectedListed &&
    rows.filter(p => p.is_active === 1).length === rows.length - hidden.length &&
    new Set(rows.map(p => p.id)).size === rows.length &&
    new Set(rows.map(p => p.slug)).size === rows.length, 'COUNT');
  const report = await env.readLive(tx, rows.map(p => p.id));
  requireThat(report?.source === 'store-live' && report.databaseId === binding.databaseId &&
    Number.isSafeInteger(report.asOf) && report.asOf >= start && report.asOf <= Date.now() &&
    Date.now() - start <= 60000 && Array.isArray(report.items) && report.items.length === rows.length, 'INVENTORY');
  const items = new Map(report.items.map(item => [item.id,item]));
  const changes = [];
  const hiddenIds = new Set(parameters);
  for (const row of rows) {
    const item = items.get(row.id);
    requireThat(positive(row.id) && row.slug && row.category_slug &&
      row.is_active === (hiddenIds.has(row.id) ? 0 : 1) && validStock(row.stock) && validStock(row.sold_count) &&
      item?.slug === row.slug && item.category === row.category_slug && item.version === version(row) &&
      item.stockOrigin === 'store' && item.available === row.stock && validStock(item.reserved) &&
      ['managed','self','unmanaged'].includes(item.owner) &&
      [item.locked,item.edited,item.hasSales].every(v => typeof v === 'boolean'), 'INVENTORY');
    if (row.stock !== 0 || row.sold_count || item.hasSales || item.reserved ||
        item.owner !== 'managed' || item.locked || item.edited) continue;
    changes.push({ id:row.id, slug:row.slug, category:row.category_slug, stock:0,
      before:{is_active:1}, after:{is_active:0},
      beforeVersion:version({...row,is_active:1}), afterVersion:version({...row,is_active:0}) });
  }
  requireThat(changes.length > 0 && changes.length <= binding.limit, 'COUNT');
  return { ...binding, listedKeys:digest(rows.map(p => [p.id,p.slug,p.category_slug])), changes };
}

async function writeLog(tx, batch, stage, payload, checksum) {
  const result = await tx.run('INSERT INTO product_release_log (batch,stage,payload,checksum) VALUES (?,?,?,?)',
    [batch,stage,payload,checksum]);
  const saved = await getLog(tx,batch,stage);
  requireThat(result.changes === 1 && saved?.checksum === checksum && saved.payload === payload, 'SNAPSHOT');
}

// Plan contains no product text, credentials, order data or customer identifiers.
// Apply, verify and restore require the independently approved plan digest, never a client-supplied flag.
export async function retireSoldOut(db, env, operation = 'plan', review = null) {
  requireThat(['plan','apply','verify','restore'].includes(operation), 'OPERATION');
  const binding = target(env);
  const {batch} = binding;
  const planning = operation === 'plan';
  if (!planning) {
    requireThat(Array.isArray(review?.changes) && review.changes.length > 0 &&
      review.changes.length <= binding.limit && digest(review) === env.digest, 'APPROVAL');
  }
  return db.transaction(async tx => {
    const applied = await getLog(tx,batch,'apply');
    const restored = await getLog(tx,batch,'restore');
    if (planning) {
      requireThat(!applied && !restored, 'BATCH_USED');
      return inspect(tx,env,binding,[]);
    }
    const payload = JSON.stringify(review);
    const checksum = digest([batch,env.digest,payload]);
    requireThat(applied || (operation === 'apply' && !restored), 'NO_SNAPSHOT');
    for (const log of [applied,restored]) {
      if (log) requireThat(log.checksum === checksum && log.payload === payload, 'SNAPSHOT');
    }
    const restore = operation === 'restore';
    requireThat(!restored || operation !== 'apply', 'ALREADY_RESTORED');
    if (restore) requireThat(env.restoreAuthorized === true && env.restoreChecksum === checksum, 'RESTORE_DENIED');
    const hidden = applied && !restored ? review.changes : [];
    const current = await inspect(tx,env,binding,hidden);
    requireThat(digest(current) === env.digest, 'CONFLICT');
    if (operation === 'verify' || (restore ? restored : applied)) {
      return {batch,checksum,written:0,stage:restored ? 'restore' : 'apply'};
    }
    if (!restore) await writeLog(tx,batch,'apply',payload,checksum);
    for (const c of current.changes) {
      const result = await tx.run(`UPDATE products SET is_active=?
        WHERE id=? AND slug=? AND category_slug=? AND is_active=? AND stock=0 AND sold_count=0`,
        [restore ? 1 : 0,c.id,c.slug,c.category,restore ? 0 : 1]);
      requireThat(result.changes === 1, 'CONFLICT');
    }
    if (restore) await writeLog(tx,batch,'restore',payload,checksum);
    const result = await inspect(tx,env,binding,restore ? [] : current.changes);
    requireThat(digest(result) === env.digest, 'READBACK');
    return {batch,checksum,written:current.changes.length,stage:operation};
  });
}
