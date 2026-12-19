// Applies only to new purchases. Historical order items retain their original mode.
export const manualDelivery = 'manual_qq';
export const manualEta = '核实到账后由售后安排发货';
const heldSlugs = new Set([
  'gemini-pro-3m-promo', 'gpt-go-1m-direct', 'gpt-plus-1m-direct', 'gpt-pro-100-1m-direct',
]);
export const validStock = stock => Number.isSafeInteger(stock) && stock >= 0;
const credentials = /session|cookie|access[\s_-]*token|会话|备用码|备份码|验证器密钥|(?:提交|发送|提供(?!的原始)|上传|索取).{0,12}(?:密码|验证码|密钥|令牌)/iu;
const unsafeCopy = /session|cookie|access[\s_-]*token|会话|密码|密钥|令牌|验证码|备用码|备份码|2fa|自动.{0,4}(?:发|交付)|秒到|秒发|即时交付|即时发货|全局代理|节点|IP 纯净度|https?:/iu;

export function needsReview(p) {
  const edited = p.merchantFields ?? [];
  const legacy = (field,value) => edited.includes(field) ? undefined : value;
  return heldSlugs.has(p.slug) || credentials.test(JSON.stringify([
    ...['title','short_spec_label','summary','badge'].map(k=>legacy(k,p[k])),
    legacy('features',p.features_json),p.merchantFields ? undefined : p.detail_sections_json,
    legacy('features',p.features),legacy('detail_sections',p.detail_sections),
    legacy('purchase_note',p.purchase_note),p.eta_text
  ]).normalize('NFKC'));
}

// A public projection, never saved back as stock or used to edit the source record.
export function storefrontProduct(p) {
  const held = needsReview(p);
  const stock = held ? 0 : validStock(p.stock) ? p.stock : null;
  const unavailable = held ? '交付待核' : stock === null ? '库存待核' : stock === 0 ? '暂无库存' : '';
  const clean = (field, s, fallback = '') => typeof s === 'string' &&
    (p.merchantFields?.includes(field) || !unsafeCopy.test(s.normalize('NFKC'))) ? s : fallback;
  const lines = (field,a) => Array.isArray(a) ? a.map(t => clean(field,t)).filter(Boolean) : [];
  const sections = Array.isArray(p.detail_sections) ? p.detail_sections.map(section => ({
    title:clean('detail_sections',section?.title,'商品说明'),items:lines('detail_sections',section?.items),
  })).filter(section=>section.items.length) : [];
  if (p.extraNote) sections.unshift({title:'重要提示：',items:[p.extraNote],sourceExtra:true});
  const note = clean('purchase_note',p.purchase_note);
  if (note) sections.push({title:'购买须知',items:[note]});
  sections.push({title:held ? '暂不可购买' : '售后发货',items:[
    held ? '交付方式待安全复核，暂不接受新订单。' : '下单后可查看售后 QQ。请在本站付款，核实到账后由售后人工发货。'
  ]});
  return {
    id:p.id,slug:p.slug,category_slug:p.category_slug,category_name:p.category_name,category_accent:p.category_accent,
    title:clean('title',p.title,'商品待复核'),short_spec_label:clean('short_spec_label',p.short_spec_label),badge:held?'安全复核中':clean('badge',p.badge),
    price_cny:p.price_cny,original_price_cny:p.original_price_cny,stock,review_hold:held,unavailable,
    delivery_type:manualDelivery,eta_text:held?'交付待核':manualEta,
    summary:held?'交付方式待安全复核，暂不接受新订单。':clean('summary',p.summary,manualEta),
    features:lines('features',p.features),detail_sections:sections,purchase_note:note,seo_keywords:clean('seo_keywords',p.seo_keywords)
  };
}
