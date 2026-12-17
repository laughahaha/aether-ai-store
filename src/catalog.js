import { createHash } from 'node:crypto';
import { edition, groups } from './catalog-data.js';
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
export const revision = edition + '-' + digest([groups, [...bindings]]);
export const categories = groups.map(({id,slug,name,accent}) => ({id,slug,name,accent}));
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

// Each release SKU owns its order identity. Prior rows remain read-only.
function identity({group,item,price}) {
  return {
    slug:'xh-demand-' + group.id + '-' + item.id + '-' + item.code,
    category_slug:({'gemini-ultra':'gemini','group-1ca3b3ea':'google'})[group.slug] || group.slug,
    title:item.title,short_spec_label:item.spec,price_cny:price,delivery_type:manualDelivery,
  };
}

function conflict(entry,rows,key) {
  const old = bindings.get(entry.item.code);
  const previous = rows.get(entry.localSlug);
  const current = rows.get(key.slug);
  if ([previous,current,rows.get(entry.slug)].some(r=>r && r.is_active !== 1)) return '已下架';
  if (current && (Object.keys(key).some(k=>current[k] !== key[k]) ||
      !validMarker(current,key))) return '商品信息变更';
  if (previous && old) {
    const [,category,title,spec,price] = old;
    if (previous.category_slug !== category || previous.title !== title || previous.short_spec_label !== spec ||
        ![price,entry.price].includes(previous.price_cny)) return '商品信息变更';
  }
  const native=rows.get(entry.slug);
  if (native && (old || native.title !== key.title || native.short_spec_label !== key.short_spec_label ||
    native.price_cny !== key.price_cny || native.category_slug !== key.category_slug ||
    native.delivery_type !== manualDelivery)) return '商品信息变更';
  return '';
}

function validMarker(row,key) {
  try {
    const audit = JSON.parse(row.seo_keywords);
    return audit.mode === 'on-demand' && audit.before === null &&
      /^\d{8}-\d{4}-[a-f0-9]{24}$/.test(audit.version) &&
      JSON.stringify(audit.key) === JSON.stringify(key);
  } catch { return false; }
}

function marker(entry) {
  return JSON.stringify({mode:'on-demand',version:revision,before:null,key:identity(entry)});
}

function project(entry,unavailable) {
  const {group,item,slug,price} = entry;
  const status = unavailable ? '该规格暂不接受订单。'
    : '下单后在本站付款，售后核实到账后按需人工发货。联系售后 QQ 只需订单号，切勿发送登录资料或查单码。需要授权或兑换时请本人在官方页面完成。';
  return {
    // Negative public IDs cannot be mistaken for a pre-release database ID.
    id:-item.id, slug, category_slug:group.slug, category_name:group.name, category_accent:group.accent,
    title:item.title, short_spec_label:item.spec, badge:'', price_cny:price, original_price_cny:0,
    available:!unavailable,review_hold:false,unavailable,delivery_type:manualDelivery,eta_text:unavailable || manualEta,
    summary:item.summary, features:[item.spec], purchase_note:item.note,
    seo_keywords:[group.name,item.title,item.spec].join(','),
    detail_sections:[
      {title:'商品说明与限制',items:item.details},
      {title:'购买须知',items:[item.note]},
      {title:'本站交付',items:[status]},
    ],
  };
}

// A per-request view. The checkout transaction rebuilds it from fresh rows.
// Public output contains no raw product data, private stock bindings or upstream fields.
export function catalogFor(rows) {
  const active = rows.filter(r => r.is_active === 1 && Number.isSafeInteger(r.id) && r.id > 0);
  const bySlug = new Map(rows.map(r => [r.slug,r]));
  if (bySlug.size !== rows.length) throw new Error('商品标识冲突');
  const reserved = new Set();
  const orders = new Map();
  const aliases = new Map();
  function bind(product,row,entry) {
    if (product.available) {
      product.quote = digest([revision,product.id,product.slug,product.title,product.short_spec_label,
        product.price_cny,entry ? identity(entry).slug : row.id]);
      orders.set(product.id,{product,row,entry});
    }
    return product;
  }
  const products = entries.map(entry => {
    reserved.add(entry.localSlug);
    const key = identity(entry);
    const product = bind(project(entry,conflict(entry,bySlug,key)),bySlug.get(key.slug),entry);
    if (entry.localSlug !== entry.slug && bySlug.has(entry.localSlug)) aliases.set(entry.localSlug,product);
    return product;
  });
  const other = active.filter(row => !reserved.has(row.slug) && !row.slug.startsWith('xh-'))
    .map(row => {
      const {stock,...p} = storefrontProduct(row);
      return bind({...p,available:stock>0,unavailable:p.review_hold?'交付受限':stock>0?'':'暂不可购'},row);
    });

  async function resolve(tx,id,quote) {
    const match = orders.get(id);
    if (!match || quote !== match.product.quote) return null;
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
          manualDelivery,manualEta,product.summary,marker(entry),'按需人工接单']);
      if (result.changes !== 1) return null;
      localId = Number(result.lastInsertRowid);
    }
    if (!Number.isSafeInteger(localId) || localId < 1) return null;
    return {...product,id:localId,onDemand:true,
      title:product.title === product.short_spec_label ? product.title : product.title+' · '+product.short_spec_label};
  }
  return { products, other, aliases, resolve };
}
