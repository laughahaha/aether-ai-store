import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogFor } from '../src/catalog.js';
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
    assert.doesNotMatch(JSON.stringify(product),/https?:|session|自动开通|输入密钥|密码与 2FA 密钥|<script|javascript:/iu);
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
