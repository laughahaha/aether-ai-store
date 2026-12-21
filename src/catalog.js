import { createHash } from 'node:crypto';
import { edition, groups } from './catalog-data.js';
import { sourceCopy } from './catalog-copy.js';
import { manualDelivery, manualEta, storefrontProduct } from './fulfillment.js';
import { XIHU_SKU_TO_SLUG } from './xihu-sync.js';

// Verified historical codes only. Check the local identity and spec again on
// every read. No shared inventory for lookalikes, changed codes or changed tiers.
const bindings = new Map([
  ['sku-aabe9c45', [12,'muse','10亿Token','10亿token',2]],
  ['sku-6132bd44', [13,'muse','310亿Token','310亿token',18]],
  ['sku-32f2390e', [9,'claude','【成品号】Claude pro 1个月','Claude 免k pro成品号',330]],
  ['sku-232c2c54', [10,'google','Google 邮箱账户随机地区','Google邮箱账户随机地区',15]],
  ['sku-1e9b4dba', [11,'google','多邻国Super会员月卡','多邻国Super会员个人版月卡',3]],
  ['sku-a5eb36eb', [15,'google','X账号','X账号',9]],
]);

const digest = data => createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0,24);
// A copy release must not change physical identities, archived machine rows
// or self-managed quotes. A stale admin edit still sees a new version.
const storageRevision = '20261218-1515-8a14a6682444b95a9a5122b3';
export const revision = edition + '-' + digest([groups,[...bindings],sourceCopy]);
export const categories = groups.map(({id,slug,name,accent}) => ({id,slug,name,accent}));
// 0 is reversible withdrawal. Deleted rows retain order FKs and suppress
// built-in offers that would otherwise reappear with no physical row.
export const deletedStatus = -1;
export function roundFen(fen) {
  if (!Number.isSafeInteger(fen) || fen < 1 || !Number.isSafeInteger(fen + 499)) {
    throw new Error('Invalid catalogue amount');
  }
  return Math.floor((fen + 499) / 500) * 500;
}

const entries = groups.flatMap(group => group.items.map(item => ({
  group, item, slug:'xh-' + item.code, price:roundFen(item.fen) / 100,
  localSlug:bindings.has(item.code) ? XIHU_SKU_TO_SLUG[item.code] : 'xh-' + item.code,
})));
function unique(keys) {
  if (!keys.length || keys.some(k => !k) || new Set(keys).size !== keys.length) {
    throw new Error('Missing or duplicate catalogue key');
  }
}
unique(groups.map(g => g.id));
unique(groups.map(g => g.slug));
unique(entries.map(e => e.item.id));
unique(entries.map(e => e.item.code));
unique(entries.map(e => e.localSlug));
if (entries.some(({item})=>!sourceCopy[item.code]?.detailMarkdown || !sourceCopy[item.code].preOrderNotice)) {
  throw new Error('Incomplete source copy');
}
for (const [code,copy] of Object.entries(sourceCopy)) {
  const entry = entries.find(e => e.item.code === code);
  if (!entry || entry.group.id !== copy.groupId || entry.item.id !== copy.id) {
    throw new Error('Source copy identity mismatch');
  }
}

// Each source edition has its own physical order rows. An older, repurposed
// offer and its manual overrides remain intact for history and rollback.
function identity({group,item,price}) {
  return {
    slug:'xh-demand-' + group.id + '-' + item.id + '-' + item.code + '-' + edition,
    category_slug:({'gemini-ultra':'gemini','group-1ca3b3ea':'google'})[group.slug] || group.slug,
    title:item.title,short_spec_label:item.spec,price_cny:price,delivery_type:manualDelivery,
  };
}

const independent = new Set(['gemini-pro-1m-direct','gemini-ultra-5x-family']);
const historical = new Set(Object.values(XIHU_SKU_TO_SLUG).filter(s=>!independent.has(s)));
export function reservedSlug(slug) {
  return slug.startsWith('xh-') || historical.has(slug);
}

export function fingerprint(row,fields,version) {
  return digest([fields,version,row.slug,row.category_slug,row.title,row.short_spec_label,row.badge,
    row.delivery_type,row.eta_text,row.price_cny,row.original_price_cny,
    row.summary,row.features_json,row.detail_sections_json,row.purchase_note,row.is_active]);
}

function demandFields(entry,row) {
  if (!row) return [];
  try {
    const audit = JSON.parse(row.seo_keywords);
    const key = identity(entry);
    if (audit.locked || audit.manual || row.locked) return null;
    if (audit.mode === 'admin-demand' && audit.key === key.slug &&
        audit.digest === fingerprint(row,audit.fields,audit.version) && Array.isArray(audit.fields) &&
        row.category_slug === key.category_slug && row.delivery_type === manualDelivery) {
      return audit.fields;
    }
    if (audit.version !== edition) return null;
    if (audit.mode !== 'on-demand' || audit.before !== null ||
        JSON.stringify(audit.key) !== JSON.stringify(key) ||
        Object.keys(key).some(k=>row[k] !== key[k]) || row.summary !== entry.item.summary ||
        row.badge !== '按需人工接单' || row.eta_text !== manualEta || row.original_price_cny !== 0 ||
        row.features_json !== '[]' || row.detail_sections_json !== '[]' || row.purchase_note !== '') return null;
    return [];
  } catch { return null; }
}

function legacyConflict(entry,previous,native) {
  const old = bindings.get(entry.item.code);
  if ([previous,native].some(r=>r?.locked)) return '历史商品已锁定';
  if ([previous,native].some(r=>r && r.is_active !== 1)) return '历史商品已下架';
  if (previous && old) {
    const [,category,title,spec,price] = old;
    if (previous.category_slug !== category || previous.title !== title || previous.short_spec_label !== spec ||
        ![price,entry.price].includes(previous.price_cny)) return '历史商品信息变更';
  }
  const key = identity(entry);
  if (native && (old || native.title !== key.title || native.short_spec_label !== key.short_spec_label ||
    native.price_cny !== key.price_cny || native.category_slug !== key.category_slug ||
    native.delivery_type !== manualDelivery)) return '商品信息变更';
  return '';
}

function marker(entry) {
  return JSON.stringify({mode:'on-demand',version:edition,before:null,key:identity(entry)});
}

export function editableSections(product) {
  const sections = product.detail_sections.slice(0,product.purchase_note ? -2 : -1);
  return sections.filter(s=>!s.sourceExtra);
}

// The reviewed source format consists of titled paragraphs and bullet lists.
// The full Markdown remains the editor value, with HTML escaping only at render.
export function sourceSections(markdown) {
  return markdown.split(/\n(?=#{2,3} )/u).map(block=>{
    const [line,...body] = block.split('\n');
    const heading = /^(#{2,3}) (.+)$/u.exec(line);
    const lines = body.filter(Boolean);
    if (!heading || !lines.length || (lines.some(s=>s.startsWith('- ')) && !lines.every(s=>s.startsWith('- ')))) {
      return {title:'',paragraphs:true,items:[block]};
    }
    const section = {title:heading[2],level:heading[1].length};
    if (lines.every(s=>s.startsWith('- '))) {
      return {...section,sourceList:true,items:lines.map(s=>s.slice(2))};
    }
    return {...section,paragraphs:true,items:lines};
  });
}

function project(entry,row,fields,unavailable) {
  const {group,item,slug,price} = entry;
  const copy = sourceCopy[item.code];
  const status = unavailable ? '该规格暂不接受订单。'
    : '下单后在本站付款，售后核实到账后按需人工发货。联系售后 QQ 只需订单号，切勿发送登录资料或查单码。需要授权或兑换时请本人在官方页面完成。';
  const value = (field,fallback) => fields.includes(field) ? row[field] : fallback;
  const title = value('title',item.title);
  const spec = value('short_spec_label',item.spec);
  // Only fields explicitly saved against this edition override the snapshot.
  const note = value('purchase_note',copy.preOrderNotice);
  const extraNote = value('extraNote',copy.extraNote);
  const markdown = fields.includes('detail_sections') ? undefined : copy.detailMarkdown;
  return {
    id:-item.id,slug,category_slug:group.slug,category_name:group.name,category_accent:group.accent,
    title,short_spec_label:spec,badge:value('badge',''),price_cny:value('price_cny',price),
    original_price_cny:value('original_price_cny',0),
    available:!unavailable,review_hold:false,unavailable,delivery_type:manualDelivery,eta_text:unavailable || manualEta,
    summary:value('summary',copy.description),
    features:value('features',copy.highlights),purchase_note:note,
    seo_keywords:[group.name,title,spec].join(','),
    ...(markdown !== undefined ? {detailMarkdown:markdown} : {}),
    detail_sections:[
      ...(extraNote ? [{title:'重要提示：',items:[extraNote],sourceExtra:true}] : []),
      ...(markdown !== undefined ? sourceSections(markdown) : row.detail_sections),
      ...(note ? [{title:'购买须知',items:[note]}] : []),
      {title:'本站交付',items:[status]},
    ],
  };
}

// A single view for SSR, search, administration and the order transaction.
// Only the public projection leaves the server on unauthenticated routes.
export function catalogFor(rows) {
  const bySlug = new Map(rows.map(r => [r.slug,r]));
  if (bySlug.size !== rows.length) throw new Error('商品标识冲突');
  const records = new Map();
  const aliases = new Map();
  const products = [], other = [];
  function bind(product,row,entry,conflict,fields,dependencies=[]) {
    const listed = (row ? row.is_active===1 : !entry.item.soldOut) &&
      dependencies.every(r=>!r || r.is_active===1);
    if (listed && product.available) {
      product.quote = digest([storageRevision,product,entry ? identity(entry).slug : row.id]);
    }
    const admin = {
      ...product, source:entry ? 'xihu' : 'local', code:entry?.item.code || product.slug,
      is_active:listed ? 1 : 0,editable:!conflict,lockedFields:fields,
      editVersion:digest([entry ? revision : storageRevision,product.id,product.slug,row,dependencies]),
      detailText:product.detailMarkdown ?? editableSections(product).flatMap(s=>s.items).join('\n'),
      extraNote:product.detail_sections.find(s=>s.sourceExtra)?.items[0] ?? '',
      ...(!entry ? {stock:row.stock} : {}),
    };
    records.set(product.id,{product,admin,row,entry,key:entry && identity(entry)});
    // Series membership depends on the storefront category, not the stock source.
    if (listed) (categories.some(c=>c.slug===product.category_slug) ? products : other).push(product);
  }
  for (const entry of entries) {
    const row = bySlug.get(identity(entry).slug);
    if (row?.is_active === deletedStatus) continue;
    const previous = bySlug.get(entry.localSlug);
    const native = bySlug.get(entry.slug);
    const fields = demandFields(entry,row);
    const conflict = legacyConflict(entry,previous,native) || (fields ? '' : '商品信息变更');
    const hidden = row ? row.is_active!==1 : entry.item.soldOut;
    const product = project(entry,row,fields || [],conflict || (hidden ? '已下架' : ''));
    bind(product,row,entry,conflict,fields || [],[previous,native]);
    if (entry.localSlug !== entry.slug && previous && records.get(product.id).admin.is_active) aliases.set(entry.localSlug,product);
  }
  for (const row of rows) {
    if (row.is_active === deletedStatus || reservedSlug(row.slug) || !Number.isSafeInteger(row.id) || row.id <= 0) continue;
    const {stock,...p} = storefrontProduct(row);
    const unavailable = row.is_active !== 1 ? '已下架' : p.review_hold ? '交付受限' : stock>0 ? '' : '暂不可购';
    bind({...p,available:!unavailable,unavailable},row,null,p.review_hold || row.locked,[]);
  }

  async function resolve(tx,id,quote) {
    const match = records.get(id);
    if (!match?.product.quote || quote !== match.product.quote) return null;
    const {product,row,entry} = match;
    if (!entry) return {...product,stock:row.stock,stockSlug:row.slug};
    let localId = row?.id;
    if (!row) {
      // BEGIN IMMEDIATE holds the writer lock. The unique slug has no prior row.
      // Required legacy stock column is inert. Never reserve or replenish it.
      const key = identity(entry);
      const result = await tx.run(
        `INSERT INTO products (slug,category_slug,title,short_spec_label,price_cny,
          delivery_type,eta_text,stock,summary,seo_keywords,badge)
         VALUES (?,?,?,?,?,?,?,0,?,?,?) ON CONFLICT(slug) DO NOTHING`,
        [key.slug,key.category_slug,key.title,key.short_spec_label,key.price_cny,
          manualDelivery,manualEta,entry.item.summary,marker(entry),'按需人工接单']);
      if (result.changes !== 1) return null;
      localId = Number(result.lastInsertRowid);
    }
    if (!Number.isSafeInteger(localId) || localId < 1) return null;
    return {...product,id:localId,onDemand:true,
      title:product.title === product.short_spec_label ? product.title : product.title+' · '+product.short_spec_label};
  }
  const adminProducts = Array.from(records.values(),r=>r.admin);
  return { products, other, all:[...products,...other], aliases, resolve, records, adminProducts };
}
