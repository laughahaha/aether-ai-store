import { randomUUID } from 'node:crypto';
import { catalogFor, fingerprint, revision, categories, reservedSlug, editableSections, deletedStatus } from './catalog.js';
import { manualEta, manualDelivery, validStock } from './fulfillment.js';
import { encodeDetails, listProducts } from './db.js';

const fail = (message,status=400) => { throw Object.assign(new Error(message),{status}); };
const stale = () => fail('商品已变更或处于保护状态，请刷新并核对。',409);
const columns = ['category_slug','title','short_spec_label','badge','price_cny','original_price_cny',
  'stock','summary','features_json','detail_sections_json','purchase_note','is_active'];

export function adminView(rows) {
  const products = catalogFor(rows).adminProducts;
  const listed = products.filter(p=>p.is_active);
  const stats = {
    totalProducts:products.length,listedProducts:listed.length,
    availableProducts:listed.filter(p=>p.available).length,
    sourceProducts:listed.filter(p=>p.source==='xihu').length,
    localProducts:listed.filter(p=>p.source==='local').length,
  };
  return {products,stats,categories,revision};
}

function cleanText(value,max=30000) {
  if (typeof value !== 'string') fail('商品文案必须是文本。');
  const text=value.replaceAll('\r\n','\n');
  if (/[\r\0]/u.test(text)) fail('文本无法原样回显，请核对换行及控制字符。');
  if (text.length>max) fail(`单个字段不能超过 ${max} 个字符。`);
  return text;
}
function amount(value,allowZero) {
  if (!Number.isFinite(value) || value < (allowZero ? 0 : 0.01) ||
      !Number.isSafeInteger(Math.round(value*100)*1000) || Number(value.toFixed(2))!==value) {
    fail('请输入有效人民币金额，最多两位小数。');
  }
  return value;
}

function changesFor(body,current,source) {
  const patch = {};
  for (const [field,input] of Object.entries(body)) {
    if (field==='editVersion') continue;
    // A full form echo of previously reviewed text is not a manual edit.
    if (source && (['summary','purchase_note','detailText','extraNote'].includes(field) && input===current[field] ||
        field==='featuresText' && input===current.features.join('\n') ||
        field==='features' && JSON.stringify(input)===JSON.stringify(current.features))) continue;
    if (field==='expectedStock' && !source) {
      if (input!==current.stock) stale();
      continue;
    }
    if ((field==='delivery_type' && input===manualDelivery) || (field==='eta_text' && input===manualEta)) continue;
    if (field==='category_slug' && input===current.category_slug) continue;
    if (field==='category_slug' && !source && typeof input==='string') {
      patch.category_slug=input;
    } else if (field==='stock' && !source && validStock(input)) {
      patch.stock=input;
    } else if (field==='is_active' && [0,1].includes(input)) {
      patch.is_active=input;
    } else if (['title','short_spec_label','badge','purchase_note','summary','extraNote'].includes(field)) {
      const text = ['title','short_spec_label','badge'].includes(field) ? cleanText(input,120).trim() : cleanText(input);
      if (!text.trim() && ['title','summary','short_spec_label'].includes(field)) fail('名称、规格和简介不能为空。');
      patch[field]=field==='extraNote' && !text.trim() ? '' : text;
    } else if (field==='price_cny' || field==='original_price_cny') {
      patch[field]=amount(input,field==='original_price_cny');
    } else if (field==='featuresText' || field==='features' && Array.isArray(input)) {
      if (Array.isArray(input) && input.some(x=>typeof x!=='string' || !x.trim() || x.includes('\n'))) {
        fail('请将每项发货内容单独写在一行。');
      }
      const text=cleanText(Array.isArray(input) ? input.join('\n') : input);
      patch.features=text.split('\n').filter(t=>t.trim());
    } else if (field==='detailText') {
      const text=cleanText(input,100000);
      if (text!==current.detailText) {
        if (source && !text.trim()) fail('请保留商品说明。');
        patch.detail_sections=text.trim() ? [{title:'商品详情与说明',items:[text]}] : [];
      }
    } else if (field==='detail_sections' && Array.isArray(input)) {
      if (JSON.stringify(input)===JSON.stringify(current.detail_sections)) continue;
      if (!input.length || input.some(sec=>!sec || !Array.isArray(sec.items) || !sec.items.length)) fail('商品说明格式错误。');
      patch.detail_sections=input.map(sec=>({title:cleanText(sec.title,120),items:sec.items.map(t=>cleanText(t,100000))}));
    } else fail('不支持修改该字段，请刷新商品页。');
  }
  return Object.fromEntries(Object.entries(patch).filter(([k,v])=>JSON.stringify(v)!==JSON.stringify(current[k])));
}

// Only explicitly edited local copy bypasses the legacy import filters.
// Source products already track their overrides in lockedFields.
const localCopyFields = ['title','short_spec_label','badge','summary','features','detail_sections','purchase_note'];
function storedDetails(row,patch,source) {
  const edits=source ? [] : localCopyFields.filter(k=>k in patch);
  if (row && !edits.length && !('extraNote' in patch) && !('detail_sections' in patch)) return row.detail_sections_json;
  const fields=[...new Set([...(row?.merchantFields ?? []),...edits])];
  return encodeDetails(patch.detail_sections ?? row?.detail_sections ?? [], patch.extraNote ?? row?.extraNote, fields);
}

// Older databases lack some storefront series. Add only the selected key
// inside the merchant's write transaction, never during startup or reads.
async function ensureSeries(tx,slug) {
  const series = categories.find(c=>c.slug===slug);
  if (!series) fail('请选择有效的所属系列。');
  if (await tx.get('SELECT 1 FROM categories WHERE slug=?',[slug])) return;
  await tx.run('INSERT INTO categories (slug,name,subtitle,accent,sort_order) VALUES (?,?,?,?,?)',
    [slug,series.name,'',series.accent,categories.indexOf(series)+1]);
}

// Read, compare, snapshot and write under the same BEGIN IMMEDIATE as checkout.
// Only current IDs are resolvable. Physical IDs of source or retired rows never are.
export async function saveProduct(tx,id,body,remove=false) {
  const record = catalogFor(await listProducts(tx,{includeInactive:true})).records.get(id);
  if (!record) fail('该商品不在当前目录。',404);
  const {admin,row,entry,key} = record;
  if (!admin.editable || !body || body.editVersion!==admin.editVersion) stale();
  const patch = remove ? {is_active:deletedStatus} : changesFor(body,admin,!!entry);
  if (!Object.keys(patch).length) return {product:admin,changed:false};
  if ('category_slug' in patch) await ensureSeries(tx,patch.category_slug);
  const next = row ? {...row} : {
    ...key,eta_text:manualEta,is_active:admin.is_active,stock:0,summary:admin.summary,badge:'',
    features_json:'[]',detail_sections_json:'[]',original_price_cny:0,purchase_note:'',
  };
  for (const [field,value] of Object.entries(patch)) {
    if (field==='detail_sections' || field==='extraNote') continue;
    if (field==='features') next.features_json=JSON.stringify(value);
    else next[field]=value;
  }
  next.detail_sections_json=storedDetails(row,patch,!!entry);
  const auditKey = 'catalog-edit:'+randomUUID();
  const fields = [...new Set([...admin.lockedFields,...Object.keys(patch)])];
  if (entry) {
    next.seo_keywords=JSON.stringify({mode:'admin-demand',version:revision,key:key.slug,
      digest:fingerprint(next,fields,revision),fields,auditKey});
  }
  await tx.run('INSERT INTO app_settings (key,value) VALUES (?,?)',
    [auditKey,JSON.stringify({version:revision,slug:next.slug,before:row || null,effective:admin,patch})]);
  if (remove && !entry) {
    // Only unreferenced manual listings can disappear physically. Checkout
    // and deletion both hold the writer lock through the reference check.
    const deleted = await tx.run(`DELETE FROM products WHERE id=? AND slug=?
      AND NOT EXISTS (SELECT 1 FROM order_items WHERE product_id=?)`,[row.id,row.slug,row.id]);
    if (deleted.changes===1) return {deletedId:id,previousCategory:admin.category_slug};
  }
  const write = row ? columns.filter(k=>next[k]!==row[k]) : [...columns];
  if (entry) write.push('seo_keywords');
  const values = write.map(k=>next[k]);
  const result = row
    ? await tx.run(`UPDATE products SET ${write.map(k=>k+'=?').join(',')} WHERE id=? AND slug=? AND is_active=? AND stock=?`,
        [...values,row.id,row.slug,row.is_active,row.stock])
    : await tx.run(`INSERT INTO products (slug,delivery_type,eta_text,${write.join(',')})
        VALUES (?,?,?,${write.map(()=>'?').join(',')}) ON CONFLICT(slug) DO NOTHING`,
        [next.slug,manualDelivery,manualEta,...values]);
  if (result.changes!==1) stale();
  if (remove) return {deletedId:id,previousCategory:admin.category_slug};
  const product = catalogFor(await listProducts(tx,{includeInactive:true})).records.get(id)?.admin;
  if (!product?.editable || Object.keys(patch).some(k=>{
    const value = k==='detail_sections' ? editableSections(product) : product[k];
    return JSON.stringify(value)!==JSON.stringify(patch[k]);
  })) stale();
  return {product,changed:true,previousCategory:admin.category_slug};
}

export async function createProduct(tx,body) {
  if (!body || typeof body!=='object') fail('无效商品。');
  const {slug:customSlug,...data}=body;
  const slug=customSlug || 'sku-'+randomUUID();
  if (typeof slug!=='string' || !/^[a-z0-9_-]{1,100}$/.test(slug) || reservedSlug(slug)) fail('商品标识不可用。');
  const p=changesFor(data,{},false);
  if (!p.title || !p.price_cny || !validStock(p.stock) || p.is_active===0) fail('请填写完整的商品信息。');
  await ensureSeries(tx,p.category_slug);
  p.short_spec_label ??= p.title;
  p.summary ??= p.title;
  const result=await tx.run(`INSERT INTO products
    (slug,category_slug,title,short_spec_label,badge,delivery_type,eta_text,price_cny,
    original_price_cny,stock,summary,features_json,detail_sections_json,purchase_note,sort_order)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,(SELECT COALESCE(MAX(sort_order),0)+1 FROM products))
    ON CONFLICT(slug) DO NOTHING`,
    [slug,p.category_slug,p.title,p.short_spec_label,p.badge || '',manualDelivery,manualEta,
      p.price_cny,p.original_price_cny || 0,p.stock,p.summary,JSON.stringify(p.features || []),
      storedDetails(null,p,false),p.purchase_note || '']);
  if (result.changes!==1) stale();
  const product=catalogFor(await listProducts(tx,{includeInactive:true})).records.get(result.lastInsertRowid)?.admin;
  if (!product?.editable) stale();
  await tx.run('INSERT INTO app_settings (key,value) VALUES (?,?)',
    ['catalog-edit:'+randomUUID(),JSON.stringify({version:revision,slug,before:null,patch:p})]);
  return {product};
}
