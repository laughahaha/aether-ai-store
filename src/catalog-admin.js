import { randomUUID } from 'node:crypto';
import { catalogFor, fingerprint, revision, categories, reservedSlug, editableSections } from './catalog.js';
import { manualEta, manualDelivery, validStock, needsReview } from './fulfillment.js';
import { listProducts } from './db.js';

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

const lines = s => s.split(/\r?\n/).map(t=>t.trim()).filter(Boolean);
function cleanText(value,max=4000,verbatim=false,previous='') {
  // An unchanged reviewed line (e.g. a password safety warning) must not
  // prevent edits to another paragraph. Never exempt newly added lines.
  const existing = new Set(previous.split('\n'));
  if (typeof value !== 'string' || value.length>max ||
      /https?:|www\.|[<>]|自动.{0,4}(?:发|交付)|秒发|秒到|密码|密钥|验证码|令牌|cookie|session|access[ _-]*token|库存|售罄/iu.test(
        value.split('\n').filter(line=>!existing.delete(line)).join('\n').normalize('NFKC'))) {
    fail('请核对字段长度，仅填写本站人工交付说明，勿包含链接或登录资料。');
  }
  // HTML parsing and textarea.value would silently replace CR or NUL.
  if (verbatim && /[\r\0]/u.test(value)) fail('文本无法原样回显，请核对换行及控制字符。');
  return verbatim ? value : value.trim();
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
    if (source && (['summary','purchase_note','detailText'].includes(field) && input===current[field] ||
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
    } else if (['title','short_spec_label','badge','purchase_note','summary'].includes(field)) {
      const text = cleanText(input,['title','short_spec_label','badge'].includes(field) ? 120 : 4000,
        source && (field==='summary' || field==='purchase_note'),source ? current[field] : undefined);
      if (!text.trim() && ['title','summary','short_spec_label'].includes(field)) fail('名称、规格和简介不能为空。');
      patch[field]=text;
    } else if (field==='price_cny' || field==='original_price_cny') {
      patch[field]=amount(input,field==='original_price_cny');
    } else if (field==='featuresText' || field==='features' && Array.isArray(input)) {
      const text=cleanText(Array.isArray(input) ? input.join('\n') : input,4000,source);
      if (source && Array.isArray(input) && input.some(x=>typeof x!=='string' || !x.trim() || x.includes('\n'))) {
        fail('每个权益标签需独占一行。');
      }
      patch.features=source && text ? text.split('\n') : lines(text);
      if (source && patch.features.some(x=>!x.trim())) fail('权益标签不可为空。');
    } else if (field==='detailText') {
      const text=cleanText(input,12000,source,source ? current.detailText : undefined);
      const items=source ? [text] : lines(text);
      if (items.join('\n')!==current.detailText) {
        if (source && !text.trim()) fail('请保留商品说明。');
        patch.detail_sections=items.length ? [{title:'商品详情与说明',items}] : [];
      }
    } else if (field==='detail_sections' && Array.isArray(input)) {
      if (JSON.stringify(input)===JSON.stringify(current.detail_sections)) continue;
      if (!input.length || input.some(sec=>!sec || !Array.isArray(sec.items) || !sec.items.length)) fail('商品说明格式错误。');
      patch.detail_sections=input.map(sec=>({title:cleanText(sec.title,120,source),items:sec.items.map(t=>cleanText(t,4000,source))}));
    } else fail('不支持修改该字段，请刷新商品页。');
  }
  return Object.fromEntries(Object.entries(patch).filter(([k,v])=>JSON.stringify(v)!==JSON.stringify(current[k])));
}

// Read, compare, snapshot and write under the same BEGIN IMMEDIATE as checkout.
// Only current IDs are resolvable. Physical IDs of source or retired rows never are.
export async function saveProduct(tx,id,body,withdraw=false) {
  const record = catalogFor(await listProducts(tx,{includeInactive:true})).records.get(id);
  if (!record) fail('该商品不在当前目录。',404);
  const {admin,row,entry,key} = record;
  if (!admin.editable || !body || body.editVersion!==admin.editVersion) stale();
  const patch = changesFor(withdraw ? {is_active:0} : body,admin,!!entry);
  if (!Object.keys(patch).length) return {product:admin,changed:false};
  if ('category_slug' in patch && !(await tx.get('SELECT 1 FROM categories WHERE slug=?',[patch.category_slug]))) fail('系列无效。');
  const next = row ? {...row} : {
    ...key,eta_text:manualEta,is_active:admin.is_active,stock:0,summary:admin.summary,badge:'',
    features_json:'[]',detail_sections_json:'[]',original_price_cny:0,purchase_note:'',
  };
  for (const [field,value] of Object.entries(patch)) {
    if (field==='features' || field==='detail_sections') next[field+'_json']=JSON.stringify(value);
    else next[field]=value;
  }
  const auditKey = 'catalog-edit:'+randomUUID();
  const fields = [...new Set([...admin.lockedFields,...Object.keys(patch)])];
  if (entry) {
    next.seo_keywords=JSON.stringify({mode:'admin-demand',version:revision,key:key.slug,
      digest:fingerprint(next,fields,revision),fields,auditKey});
  } else if (needsReview(next)) fail('商品说明需安全复核。');
  await tx.run('INSERT INTO app_settings (key,value) VALUES (?,?)',
    [auditKey,JSON.stringify({version:revision,slug:next.slug,before:row || null,effective:admin,patch})]);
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
  const product = catalogFor(await listProducts(tx,{includeInactive:true})).records.get(id)?.admin;
  if (!product?.editable || Object.keys(patch).some(k=>{
    const value = k==='detail_sections' ? editableSections(product) : product[k];
    return JSON.stringify(value)!==JSON.stringify(patch[k]);
  })) stale();
  return {product,changed:true};
}

export async function createProduct(tx,body) {
  if (!body || typeof body!=='object') fail('无效商品。');
  const {slug:customSlug,...data}=body;
  const slug=customSlug || 'sku-'+randomUUID();
  if (typeof slug!=='string' || !/^[a-z0-9_-]{1,100}$/.test(slug) || reservedSlug(slug)) fail('商品标识不可用。');
  const p=changesFor(data,{},false);
  if (!p.title || !p.price_cny || !validStock(p.stock) || p.is_active===0 ||
      !p.category_slug || !(await tx.get('SELECT 1 FROM categories WHERE slug=?',[p.category_slug]))) fail('请填写完整的商品信息。');
  const result=await tx.run(`INSERT INTO products
    (slug,category_slug,title,short_spec_label,badge,delivery_type,eta_text,price_cny,
    original_price_cny,stock,summary,features_json,detail_sections_json,purchase_note,sort_order)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,(SELECT COALESCE(MAX(sort_order),0)+1 FROM products))
    ON CONFLICT(slug) DO NOTHING`,
    [slug,p.category_slug,p.title,p.short_spec_label || p.title,p.badge || '',manualDelivery,manualEta,
      p.price_cny,p.original_price_cny || 0,p.stock,p.summary || p.title,JSON.stringify(p.features || []),
      JSON.stringify(p.detail_sections || []),p.purchase_note || '']);
  if (result.changes!==1) stale();
  const product=catalogFor(await listProducts(tx,{includeInactive:true})).records.get(result.lastInsertRowid)?.admin;
  if (!product?.editable) stale();
  await tx.run('INSERT INTO app_settings (key,value) VALUES (?,?)',
    ['catalog-edit:'+randomUUID(),JSON.stringify({version:revision,slug,before:null,patch:p})]);
  return {product};
}
