import test from 'node:test';
import assert from 'node:assert/strict';
import { createDbAdapter } from '../src/db-adapter.js';
import { listProducts,prepareStore } from '../src/db.js';
import { catalogFor,roundFen } from '../src/catalog.js';
import { saveProduct,adminView } from '../src/catalog-admin.js';

test('unit prices round up once, in integer fen',()=>{
  for (const [fen,price] of [[1,500],[499,500],[500,500],[501,1000],[4500,4500],[11770,12000]]) {
    assert.equal(roundFen(fen),price);
    assert.equal(roundFen(price),price);
  }
  for (const bad of [0,-1,NaN,Infinity,1.2,null,'500',Number.MAX_SAFE_INTEGER]) assert.throws(()=>roundFen(bad));
});

test('release catalogue works without old products, manual edits precede any order',async t=>{
  const db=createDbAdapter({dbPath:':memory:'});
  t.after(()=>db.close());
  await prepareStore(db);
  const rows=()=>listProducts(db,{includeInactive:true});
  assert.equal(adminView(await rows()).products.length,19);
  await db.run('DELETE FROM products');
  const initial=catalogFor(await rows());
  assert.equal(initial.adminProducts.length,17);
  assert.ok(initial.all.every(p=>p.available && !('stock' in p)));
  const versions=initial.adminProducts.map(p=>p.editVersion);
  assert.equal(new Set(versions).size,17);
  const first=initial.records.get(-21).admin;
  const patch={editVersion:first.editVersion,price_cny:125};
  await assert.rejects(db.transaction(tx=>saveProduct(tx,-1,patch)),{status:409});
  await db.transaction(tx=>saveProduct(tx,first.id,patch));
  const audit=await db.get("SELECT value FROM app_settings WHERE key LIKE 'catalog-edit:%'");
  assert.equal(JSON.parse(audit.value).before,null);
  await assert.rejects(db.transaction(tx=>saveProduct(tx,first.id,patch)),{status:409});
  const updated=catalogFor(await rows());
  assert.equal(await updated.resolve(db,first.id,first.quote),null);
  for (const p of updated.all) {
    const admin=updated.records.get(p.id).admin;
    const order=await db.transaction(tx=>updated.resolve(tx,p.id,p.quote));
    assert.equal(order.price_cny,admin.price_cny);
    if (p.id===first.id) assert.equal(order.price_cny,125);
  }
  assert.equal((await rows()).length,17);
  assert.equal(adminView(await rows()).stats.availableProducts,17);
  await db.run("UPDATE products SET price_cny=1 WHERE slug LIKE 'xh-demand-1-21-%'");
  const conflict=catalogFor(await rows()).records.get(-21);
  assert.ok(!conflict.product.available && !conflict.admin.editable && !conflict.product.quote);
});

test('inactive legacy rows and price conflicts remain protected',()=>{
  const legacy={id:12,is_active:1,slug:'muse-token-1b',category_slug:'muse',
    title:'10亿Token',short_spec_label:'10亿token',price_cny:2,stock:0};
  const view=change=>catalogFor([{...legacy,...change}]);
  assert.equal(view({}).records.get(-5).product.price_cny,5);
  for (const change of [{is_active:0},{price_cny:7},{title:'manual'},{locked:1}]) {
    const blocked=view(change);
    assert.ok(!blocked.records.get(-5).product.available);
    assert.ok(!blocked.records.get(-5).admin.editable);
    assert.ok(!blocked.records.has(12));
  }
});

test('verified old prices reprice in place, but a reused code never inherits the old physical identity',async t=>{
  const db=createDbAdapter({dbPath:':memory:'});
  t.after(()=>db.close());
  await prepareStore(db);
  const blank=catalogFor([]);
  for(const id of [-21,-27]) {
    const {product}=blank.records.get(id);
    await db.transaction(tx=>blank.resolve(tx,id,product.quote));
  }
  const rows=await listProducts(db,{includeInactive:true});
  for(const [id,oldPrice] of [[-21,120],[-27,655]]) {
    const {key,product}=blank.records.get(id);
    const old=rows.find(p=>p.slug===key.slug);
    old.slug=old.slug.replace(/-v2$/,'');
    old.price_cny=oldPrice;
    if(id===-21) {
      old.short_spec_label='3月成品-支持反重力';
      old.summary='三个月 Gemini Pro 成品账号，仅适用于 Antigravity（反重力）。';
    }
    const audit=JSON.parse(old.seo_keywords);
    audit.version='20261218-1515-8a14a6682444b95a9a5122b3';
    Object.assign(audit.key,{slug:old.slug,price_cny:oldPrice,short_spec_label:old.short_spec_label});
    old.seo_keywords=JSON.stringify(audit);
    const current=catalogFor([old]).records.get(id);
    assert.deepEqual(current.product,product);
    assert.equal(current.row?.id,id===-21 ? undefined : old.id);
    for(const changed of [{locked:1},{summary:'人工修改'},{is_active:0},{price_cny:1}]) {
      const record=catalogFor([{...old,...changed}]).records.get(id);
      assert.ok(!record.product.available && !record.product.quote && !record.product.original);
    }
  }
});
