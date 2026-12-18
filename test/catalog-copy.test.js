import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogFor } from '../src/catalog.js';
import { renderOriginalNotes } from '../src/views/original-notes.js';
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
    const body=product.detail_sections.slice(0,-1-Number(!!admin.extraNote)-Number(!!admin.purchase_note));
    const raw=body.map(s=>s.sourceList ? ['### '+s.title,...s.items.map(t=>'- '+t)].join('\n') : s.items.join('\n')).join('\n\n');
    assert.equal(raw,admin.detailText);
    assert.equal(product.detailMarkdown,copy.detailMarkdown);
    assert.deepEqual(product.detail_sections.slice(body.length,-1).flatMap(s=>s.items),
      [admin.extraNote,admin.purchase_note].filter(Boolean));
    assert.equal(product.detail_sections.at(-1).title,'本站交付');
    assert.equal(product.delivery_type,'manual_qq');
    const {original,...store}=product;
    assert.deepEqual(original,admin.original);
    assert.equal(renderOriginalNotes(product),renderOriginalNotes(admin));
    assert.equal(original.id,item.id);
    assert.equal(original.groupId,entry.group.id);
    assert.doesNotMatch(JSON.stringify(original),/提交|粘贴|复制完整|填.{0,8}密码|输入.{0,8}密钥|备用码|登录教程|凭证导入|2fa[.]|授权地址|自动化工具|<script|javascript:/iu);
    assert.doesNotMatch(JSON.stringify(store),/https?:|session|自动开通|输入密钥|密码与 2FA 密钥|<script|javascript:/iu);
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
  for (const k of ['description','highlights','detailMarkdown','preOrderNotice']) assert.ok(!(k in product.original));
  await assert.rejects(update(product,{original:p.original}),{status:400});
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

test('read-only references escape markup and retain punctuation, spaces and raw line breaks',()=>{
  const raw='###  标题  \n\n- 一， 二……  \n- <a href="x"> & </a>';
  const html=renderOriginalNotes({slug:'test',original:{detailMarkdown:raw}},true);
  assert.ok(html.includes('###  标题  \n\n- 一， 二……  \n- &lt;a href=&quot;x&quot;&gt; &amp; &lt;/a&gt;'));
  assert.doesNotMatch(html,/<(?:a|input|button|form|script|img|iframe)\b/i);
  const view=catalogFor([]);
  for (const [id,spec,price] of [[21,'3月成品·二验',120],[29,'3月成品·一验',100],
    [27,'质保订阅30天',670],[28,'只质保到账',525],[22,'Pro 20x月卡',1045]]) {
    const {product,admin}=view.records.get(-id);
    assert.equal(product.short_spec_label,spec);
    assert.equal(product.price_cny,price);
    assert.equal(admin.price_cny,price);
    assert.ok(product.original.detailMarkdown && product.original.preOrderNotice);
  }
  assert.equal(view.records.get(-23).admin.original.highlights.length,3);
  assert.equal(view.records.get(-24).admin.original.extraNote,view.records.get(-24).product.original.extraNote);
});
