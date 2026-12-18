import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogFor } from '../src/catalog.js';
import { renderDetailSectionsHtml } from '../src/views/series.js';
import { sourceCopy } from '../src/catalog-copy.js';
import { createDbAdapter } from '../src/db-adapter.js';
import { prepareStore, listProducts } from '../src/db.js';
import { saveProduct } from '../src/catalog-admin.js';

test('whole text fields, explicit empties, held defaults and separate store fulfilment', () => {
  const view=catalogFor([]);
  for (const {entry,product,admin} of view.records.values()) {
    const {item}=entry;
    const copy=sourceCopy[item.code] ?? {};
    assert.equal(product.summary,copy.description ?? item.summary);
    assert.deepEqual(product.features,copy.highlights ?? [item.spec]);
    assert.equal(admin.detailText,copy.detailMarkdown ?? item.details.join('\n'));
    assert.equal(admin.extraNote,copy.extraNote ?? '');
    assert.equal(admin.purchase_note,copy.preOrderNotice ?? item.note);
    assert.deepEqual(product.detail_sections,admin.detail_sections);
    assert.equal(product.detailMarkdown,copy.detailMarkdown);
    assert.ok(!('original' in admin) && !('original' in product));
    assert.equal(product.detail_sections.at(-1).title,'本站交付');
    assert.equal(product.delivery_type,'manual_qq');
    assert.equal(product.detail_sections.at(-2).title,'购买须知');
    assert.deepEqual(product.detail_sections.at(-2).items,[copy.preOrderNotice]);
    if (admin.extraNote) assert.equal(product.detail_sections[0].items[0],admin.extraNote);
    const html=renderDetailSectionsHtml(product);
    assert.equal(renderDetailSectionsHtml(admin),html);
    assert.doesNotMatch(html,/本站交付|delivery-scope/);
    assert.equal(html.split('>购买须知<').length,2);
    assert.doesNotMatch(html,/原站商品说明|data-original-|<a\b|<script|<form|<img|<iframe|<input|javascript:/iu);
    assert.doesNotMatch(JSON.stringify(product),/粘贴|复制完整|填.{0,8}密码|输入.{0,8}密钥|备用码|登录教程|导入 RT|2fa[.]|授权地址|自动化工具|api\/auth\/session|<script|javascript:/iu);
  }
});

test('copy survives form echo, local lock, stale edit and unrelated change',async t=>{
  const db=createDbAdapter({dbPath:':memory:'});
  t.after(()=>db.close());
  await prepareStore(db);
  const rows=()=>listProducts(db,{includeInactive:true});
  const admin=async id=>catalogFor(await rows()).records.get(id).admin;
  const update=(p,changes)=>db.transaction(tx=>saveProduct(tx,p.id,{editVersion:p.editVersion,...changes}));
  const before=await rows();
  for(const p of catalogFor(before).adminProducts.filter(p=>p.id<0)){
    assert.equal((await update(p,{summary:p.summary,featuresText:p.features.join('\n'),
      detailText:p.detailText,purchase_note:p.purchase_note})).changed,false);
  }
  assert.deepEqual(await rows(),before);
  const p=await admin(-5);
  const edit={summary:'  甲，乙……  ',featuresText:'  说明一 \n  说明二',detailText:'  第一段！\n\n  第二段。  ',purchase_note:'  须知\n\n结尾  '};
  const {product}=await update(p,edit);
  assert.deepEqual({...edit,featuresText:product.features.join('\n'),summary:product.summary,
    detailText:product.detailText,purchase_note:product.purchase_note},edit);
  assert.equal(product.extraNote,p.extraNote);
  assert.equal('detailMarkdown' in product,false);
  await assert.rejects(update(product,{original:{}}),{status:400});
  assert.deepEqual(product.lockedFields,['summary','features','detail_sections','purchase_note']);
  await assert.rejects(update(p,{summary:'stale'}),{status:409});
  for(const detailText of ['<script>', 'https://example.invalid','交出密码','自动发货','  \n','a\rb','a\0b']){
    await assert.rejects(update(product,{detailText}),{status:400});
  }
  await assert.rejects(update(product,{extraNote:'override'}),{status:400});
  const {product:changed}=await update(product,{badge:'人工'});
  assert.equal(changed.detailText,edit.detailText);
  assert.equal(changed.extraNote,p.extraNote);
  assert.equal(changed.price_cny,p.price_cny);
  const locked=await rows();
  const row=locked.find(x=>x.slug.startsWith('xh-demand-'));
  assert.ok(row);
  row.locked=1;
  assert.equal(catalogFor(locked).records.get(-5).admin.editable,false);
});

test('direct three-month detail includes all delivery and exclusion bullets in order',()=>{
  const {product,admin}=catalogFor([]).records.get(-1);
  const sections=product.detail_sections;
  assert.deepEqual(sections.map(s=>s.title),['重要提示：','服务内容','交付','不保证范围','退款','购买须知','本站交付']);
  assert.deepEqual(sections[2].items,[
    '下单后提交账号，排队处理',
    '请按提示提前准备好提交充值所需要的账号，避免充值失败浪费时间',
    '通常 15~30 分钟完成；高峰期排队处理，可能超过 12 小时，急单慎拍',
  ]);
  assert.deepEqual(sections[3].items,[
    'Antigravity 与 Gemini 模型的使用权限以账号自身状态、网络环境和账号地区为准，不在保证范围内',
    '后续 Google 官方政策变动不在保证范围内',
    '因个人网络环境或违反官方政策导致订阅失效、Antigravity 封禁的，不在质保范围内',
  ]);
  const html=renderDetailSectionsHtml(product);
  assert.doesNotMatch(html,/下文涉及提交账号的步骤/);
  for(const section of sections.slice(1,5)) {
    assert.ok(admin.detailText.includes(['### '+section.title,...section.items.map(s=>'- '+s)].join('\n')));
    for (const line of section.items) assert.ok(html.includes('<li>'+line+'</li>'));
  }
  assert.equal(admin.purchase_note.split('\n').length,5);
});

test('escaped detail and notice, default notices, and withdrawn editor fields',()=>{
  const {product}=catalogFor([]).records.get(-1);
  const raw='  一， 二……  <a href="x"> & </a>';
  const html=renderDetailSectionsHtml({...product,purchase_note:raw,
    detail_sections:[{title:'<img>',items:[raw]},...product.detail_sections.slice(-2)]});
  assert.equal(html.split('  一， 二……  &lt;a href=&quot;x&quot;&gt; &amp; &lt;/a&gt;').length,3);
  assert.doesNotMatch(html,/<(?:a|input|button|form|script|img|iframe)\b/i);
  for (const id of [-14,-15,-16]) {
    const p=catalogFor([]).records.get(id).product;
    assert.equal(p.purchase_note.split('\n').length,3);
    const rendered=renderDetailSectionsHtml(p);
    assert.doesNotMatch(rendered,/下文的自动开通或秒发不适用于本站/);
    for (const line of p.purchase_note.split('\n')) assert.ok(rendered.includes('<li>'+line+'</li>'));
  }
});

test('withdrawn items keep detail in the editor and stay off the storefront',async t=>{
  const db=createDbAdapter({dbPath:':memory:'});
  t.after(()=>db.close());
  await prepareStore(db);
  const view=async()=>catalogFor(await listProducts(db,{includeInactive:true}));
  const p=(await view()).records.get(-20).admin;
  await db.transaction(tx=>saveProduct(tx,p.id,{editVersion:p.editVersion,is_active:0}));
  const updated=await view();
  assert.ok(!updated.all.some(q=>q.id===p.id));
  const q=updated.records.get(p.id).admin;
  assert.equal(q.detailText,p.detailText);
  assert.equal(q.purchase_note,p.purchase_note);
  assert.ok(!q.available && !q.quote);
});
