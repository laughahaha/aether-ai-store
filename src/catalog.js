import { createHash } from 'node:crypto';
import { edition, groups } from './catalog-data.js';
import { manualDelivery, manualEta, needsReview, storefrontProduct, validStock } from './fulfillment.js';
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

function matches(entry, row) {
  const {group,item,price} = entry;
  const old = bindings.get(item.code);
  if (old) {
    const [id,category,title,spec,previousPrice] = old;
    return row.id === id && row.category_slug === category && row.title === title &&
      row.short_spec_label === spec && [previousPrice,price].includes(row.price_cny);
  }
  // A new item needs its own exact manual listing, never a similar old row.
  return row.category_slug === group.slug && row.title === item.title &&
    row.short_spec_label === item.spec && row.price_cny === price && row.delivery_type === manualDelivery;
}

function project(entry, row, collision) {
  const {group,item,slug,price} = entry;
  const held = Boolean(item.hold || (row && needsReview(row)));
  const unavailable = held ? '交付受限' : collision ? '规格冲突' : !row ? '本站尚未备货'
    : !matches(entry,row) ? '规格待核' : !validStock(row.stock) ? '库存待核'
    : row.stock === 0 ? '暂无库存' : '';
  const status = held ? '本站暂不支持该交付方式，不接受新订单。请勿向任何人发送个人登录信息。'
    : unavailable ? unavailable + '，暂不可下单。'
    : '下单后可查看售后 QQ。请在本站付款，核实到账后由售后人工发货。';
  return {
    // Negative public IDs cannot be mistaken for a pre-release database ID.
    id:-item.id, slug, category_slug:group.slug, category_name:group.name, category_accent:group.accent,
    title:item.title, short_spec_label:item.spec, badge:'', price_cny:price, original_price_cny:0,
    stock:unavailable ? (unavailable === '暂无库存' ? 0 : null) : row.stock,
    review_hold:held, unavailable, delivery_type:manualDelivery, eta_text:unavailable ? '暂不接单' : manualEta,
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
  const bySlug = new Map(active.map(r => [r.slug,r]));
  const reserved = new Set();
  const orders = new Map();
  const aliases = new Map();
  function bind(product,row) {
    if (row && product.stock > 0) {
      product.quote = digest([revision,product.id,product.slug,product.title,product.short_spec_label,
        product.price_cny,row.id,row.slug,row.price_cny]);
      orders.set(product.id,{product,row});
    }
    return product;
  }
  const products = entries.map(entry => {
    reserved.add(entry.localSlug);
    reserved.add(entry.slug);
    const row = bySlug.get(entry.localSlug);
    const collision = entry.slug !== entry.localSlug && bySlug.has(entry.slug);
    const product = bind(project(entry,row,collision),row);
    if (row && !collision && row.slug !== entry.slug && matches(entry,row)) aliases.set(row.slug,product);
    return product;
  });
  const other = active.filter(row => !reserved.has(row.slug) && !row.slug.startsWith('xh-'))
    .map(row => bind(storefrontProduct(row),row));
  function resolve(id,quote) {
    const match = orders.get(id);
    if (!match || !quote || match.product.quote !== quote) return null;
    const {product,row} = match;
    return {
      ...product, id:row.id, stockSlug:row.slug,
      title:product.id < 0 && product.title !== product.short_spec_label
        ? product.title + ' · ' + product.short_spec_label : product.title,
    };
  }
  return { products, other, aliases, resolve };
}
