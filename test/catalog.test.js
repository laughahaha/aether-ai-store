import test from 'node:test';
import assert from 'node:assert/strict';
import { createDbAdapter } from '../src/db-adapter.js';
import { listProducts,prepareStore } from '../src/db.js';
import { catalogFor,categories,roundFen } from '../src/catalog.js';
import { createProduct,saveProduct,adminView } from '../src/catalog-admin.js';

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
  assert.equal(adminView(await rows()).products.length,22);
  await db.run('DELETE FROM products');
  const initial=catalogFor(await rows());
  assert.equal(initial.adminProducts.length,20);
  assert.ok(initial.all.every(p=>p.available && !('stock' in p)));
  const versions=initial.adminProducts.map(p=>p.editVersion);
  assert.equal(new Set(versions).size,20);
  const first=initial.records.get(-31).admin;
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
  assert.equal((await rows()).length,15);
  assert.equal(adminView(await rows()).stats.availableProducts,15);
  await db.run("UPDATE products SET price_cny=1 WHERE slug LIKE 'xh-demand-1-31-%'");
  const conflict=catalogFor(await rows()).records.get(-31);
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

test('source prices, availability and archived offers are independent of local products',async t=>{
  const db=createDbAdapter({dbPath:':memory:'});
  t.after(()=>db.close());
  await prepareStore(db);
  const rows=()=>listProducts(db,{includeInactive:true});
  const initial=catalogFor(await rows());
  const expected=new Map([[-31,90],[-32,50],[-27,670],[-28,525],[-19,120],[-20,635],[-24,55],
    [-23,45],[-5,5],[-6,20],[-30,5],[-16,325],[-13,15],[-14,5],[-15,10]]);
  assert.deepEqual(new Map(initial.products.filter(p=>p.id<0).map(p=>[p.id,p.price_cny])),expected);
  for(const id of [-1,-21,-29,-22,-26]) {
    const {admin,product}=initial.records.get(id);
    assert.equal(admin.is_active,0);
    assert.ok(!product.available && !product.quote && !initial.products.includes(product));
    assert.equal(await initial.resolve(db,id,admin.quote),null);
    const saved=await db.transaction(tx=>saveProduct(tx,id,{editVersion:admin.editVersion,badge:'下架备注'}));
    assert.equal(saved.product.is_active,0);
    assert.equal(saved.product.detailText,admin.detailText);
  }
  // Earlier editions can contain rebranded products or unpublished tiers.
  const old=[
    {id:300,slug:'xh-demand-1-29-sku-a5fb65b5',title:'手工改名',is_active:1,price_cny:135},
    {id:301,slug:'xh-demand-2-20-sku-9cc07df6',is_active:0,price_cny:630},
    {id:302,slug:'xh-demand-2-23-sku-e25196a9',is_active:1,price_cny:50},
  ];
  const before=await rows();
  const next=catalogFor([...before,...old]);
  assert.deepEqual(next.products,initial.products);
  assert.deepEqual(next.other,initial.other);
  assert.equal(next.products.filter(p=>p.id>0).length,2);
  assert.equal(next.other.length,0);
  for (const id of [-20,-23]) {
    const p=next.records.get(id).product;
    const saved=await db.transaction(tx=>next.resolve(tx,id,p.quote));
    assert.ok(saved.id<300);
    assert.equal(saved.price_cny,expected.get(id));
  }
  const after=await rows();
  assert.deepEqual(after.filter(row=>before.some(p=>p.id===row.id)),before);
  assert.deepEqual(catalogFor(after).other,initial.other);
  assert.deepEqual(catalogFor(after).products,initial.products);
});

test('manual listings use the six storefront series without changing existing rows',async t=>{
  const db=createDbAdapter({dbPath:':memory:'});
  t.after(()=>db.close());
  await prepareStore(db);
  const rows=()=>listProducts(db,{includeInactive:true});
  const before=await rows();
  const create=category_slug=>db.transaction(tx=>createProduct(tx,{
    category_slug,title:'系列商品',price_cny:19.5,stock:3,featuresText:'兑换码\n使用说明',extraNote:'质保 7 天',
  }));
  assert.equal(categories.length,6);
  for (const slug of ['', 'unknown', 'google']) await assert.rejects(create(slug),/所属系列/);
  for (const c of categories) {
    const {product:p}=await create(c.slug);
    const listing=catalogFor(await rows());
    assert.equal(p.category_name,c.name);
    assert.equal(p.category_slug,c.slug);
    assert.ok(p.is_active && p.available && p.quote);
    assert.equal(listing.products.filter(x=>x.id===p.id && x.category_slug===c.slug).length,1);
    assert.ok(!listing.other.some(x=>x.id===p.id));
    assert.equal((await listing.resolve(db,p.id,p.quote)).stock,3);
    assert.deepEqual(listing.records.get(p.id).admin,p);
  }
  assert.deepEqual((await rows()).filter(r=>before.some(b=>b.id===r.id)),before);
});

test('moving and relisting an existing product preserves omitted ETA and purchase notice',async t=>{
  const db=createDbAdapter({dbPath:':memory:'});
  t.after(()=>db.close());
  await prepareStore(db);
  const view=async()=>catalogFor(await listProducts(db,{includeInactive:true}));
  const initial=await view();
  const old=initial.records.get(initial.products.find(p=>p.id>0).id);
  assert.ok(old.row.eta_text && old.row.purchase_note);
  const save=(p,patch)=>db.transaction(tx=>saveProduct(tx,p.id,{editVersion:p.editVersion,...patch}));
  await assert.rejects(save(old.admin,{features:['a\nb']}),/发货内容/);
  await assert.rejects(save(old.admin,{category_slug:'unknown'}),/所属系列/);
  const {product:moved}=await save(old.admin,{category_slug:'gemini-ultra',extraNote:'新质保说明',featuresText:'兑换码'});
  assert.equal(moved.category_slug,'gemini-ultra');
  const {product:hidden}=await save(moved,{is_active:0});
  assert.ok(!(await view()).all.some(p=>p.id===hidden.id));
  await save(hidden,{is_active:1});
  const listing=await view();
  const {row,product}=listing.records.get(moved.id);
  assert.equal(row.eta_text,old.row.eta_text);
  assert.equal(row.purchase_note,old.row.purchase_note);
  assert.ok(listing.products.includes(product));
  assert.equal(product.category_slug,'gemini-ultra');
});

test('delete suppresses built-in defaults, aliases and stale relisting even for withdrawn products',async t=>{
  const db=createDbAdapter({dbPath:':memory:'});
  t.after(()=>db.close());
  await prepareStore(db);
  const view=async()=>catalogFor(await listProducts(db,{includeInactive:true}));
  const initial=await view();
  assert.equal(initial.aliases.get('muse-token-31b').id,-6);
  for(const id of [-6,-1]) {
    const {admin,key}=initial.records.get(id);
    const save=(patch,remove)=>db.transaction(tx=>saveProduct(tx,id,{editVersion:admin.editVersion,...patch},remove));
    await assert.rejects(save({is_active:-1}),{status:400});
    await assert.rejects(save({editVersion:'old'},true),{status:409});
    assert.equal((await save({},true)).deletedId,id);
    const result=await view();
    assert.ok(!result.records.has(id) && !result.adminProducts.some(p=>p.id===id));
    assert.ok(!result.aliases.has('muse-token-31b'));
    assert.equal(await result.resolve(db,id,admin.quote),null);
    assert.equal((await db.get('SELECT is_active FROM products WHERE slug=?',[key.slug])).is_active,-1);
    await assert.rejects(save({is_active:1}),{status:404});
  }
});
