import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogFor } from '../src/catalog.js';
import { renderDetailSectionsHtml } from '../src/views/series.js';
import { sourceCopy } from '../src/catalog-copy.js';
import { createDbAdapter } from '../src/db-adapter.js';
import { prepareStore, listProducts } from '../src/db.js';
import { createProduct, saveProduct } from '../src/catalog-admin.js';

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
      detailText:p.detailText,extraNote:p.extraNote,purchase_note:p.purchase_note})).changed,false);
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
  for(const detailText of [null,'  \n','a\rb','a\0b','详'.repeat(100001)]){
    await assert.rejects(update(product,{detailText}),{status:400});
  }
  await assert.rejects(update(product,{extraNote:'提'.repeat(30001)}),{status:400});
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

test('all reviewed delivery terms, cautions and warranty exclusions appear in order',()=>{
  for (const {product,admin} of catalogFor([]).records.values()) {
    const copy=sourceCopy[admin.code];
    const sections=product.detail_sections.filter(s=>!s.sourceExtra).slice(0,-2);
    assert.deepEqual(sections.map(s=>s.title),['规格','服务内容','交付方式','注意事项','售后政策']);
    const text=sections.flatMap(s=>['## '+s.title,...s.items.map(line=>s.sourceList ? '- '+line : line)]);
    assert.deepEqual(text,copy.detailMarkdown.split('\n').filter(Boolean));
    const html=renderDetailSectionsHtml(product);
    let offset=0;
    for(const section of sections) {
      for (const value of [section.title,...section.items]) {
        const pos=html.indexOf(value,offset);
        assert.ok(pos>=offset,admin.code+' '+value);
        offset=pos+value.length;
      }
    }
    for(const line of copy.preOrderNotice.split('\n')) {
      const pos=html.indexOf('<li>'+line+'</li>',offset);
      assert.ok(pos>=offset,admin.code);
      offset=pos+line.length;
    }
    assert.doesNotMatch(JSON.stringify(product),/提交账号、密码|提交 Session JSON|输入二级密码|输入 2FA|填写 Google 账号/iu);
  }
});

test('editing one field preserves other reviewed text, including unchanged safety warnings',async t=>{
  const db=createDbAdapter({dbPath:':memory:'});
  t.after(()=>db.close());
  await prepareStore(db);
  const view=async()=>catalogFor(await listProducts(db,{includeInactive:true}));
  const p=(await view()).records.get(-32).admin;
  const revised=p.detailText.replace('订阅时长：','可用时长：');
  assert.notEqual(revised,p.detailText);
  const update=(a,patch)=>db.transaction(tx=>saveProduct(tx,a.id,{...patch,editVersion:a.editVersion}));
  const q=(await update(p,{title:'新名称',detailText:revised})).product;
  assert.equal(q.detailText,revised);
  assert.ok(renderDetailSectionsHtml(q).includes('<h2>交付方式</h2>'));
  assert.equal(q.purchase_note,p.purchase_note);
  assert.equal(q.summary,p.summary);
  const detailText=revised+'\n切勿提交密码或验证码，查询库存请见 https://example.invalid。';
  assert.equal((await update(q,{detailText})).product.detailText,detailText);
});

test('tips are independent of details, including explicit clears and subsequent edits',async t=>{
  const db=createDbAdapter({dbPath:':memory:'});
  t.after(()=>db.close());
  await prepareStore(db);
  const view=async()=>catalogFor(await listProducts(db,{includeInactive:true}));
  const save=(p,patch)=>db.transaction(tx=>saveProduct(tx,p.id,{editVersion:p.editVersion,...patch}));
  const local=await db.transaction(tx=>createProduct(tx,{
    title:'自营商品',category_slug:'gemini',stock:2,price_cny:55,
    extraNote:'自营提示',detailText:'原说明',purchase_note:'不要发送验证码。',
  }));
  assert.equal(local.product.extraNote,'自营提示');
  assert.equal(local.product.purchase_note,'不要发送验证码。');
  for (const id of [-5,-31,local.product.id]) {
    const before=(await view()).records.get(id).admin;
    assert.equal(!!before.extraNote,id!==-31);
    const extraNote='重要：勿提供密码或验证码。\nhttps://example.invalid/?a=1&b=2 <img src=x>';
    const {product:edited}=await save(before,{extraNote});
    assert.equal(edited.extraNote,extraNote);
    assert.equal(edited.detailText,before.detailText);
    assert.equal(edited.detailMarkdown,before.detailMarkdown);
    assert.equal(edited.purchase_note,before.purchase_note);
    assert.notEqual(edited.quote,before.quote);
    await assert.rejects(save(before,{extraNote:''}),{status:409});
    const detailText='第一段\n\n自动发货、秒到、库存、售罄、会话、Cookie、Access Token。\n</script><script>坏</script>';
    const purchase_note='勿发送密码。\nwww.example.invalid\n<i>说明</i>';
    const {product:updated}=await save(edited,{detailText,purchase_note});
    const {product}=(await view()).records.get(id);
    assert.equal(product.detail_sections[0].items[0],extraNote);
    assert.equal(updated.detailText,detailText);
    assert.equal(updated.purchase_note,purchase_note);
    assert.equal(updated.extraNote,extraNote);
    assert.equal(product.available,true);
    const html=renderDetailSectionsHtml(product);
    assert.equal(html.split('>质保说明<').length,2);
    assert.doesNotMatch(html,/重要提示：|本站交付|>售后发货</);
    assert.doesNotMatch(html,/<(?:a|img|i|script)\b/);
    assert.match(html,/&lt;script&gt;坏&lt;\/script&gt;/);
    assert.match(html,/&lt;img src=x&gt;/);
    assert.match(html,/&lt;i&gt;说明&lt;\/i&gt;/);
    const {product:cleared}=await save(updated,{extraNote:''});
    assert.equal(cleared.extraNote,'');
    assert.equal(cleared.detailText,detailText);
    await save(cleared,{detailText:'重新修改\r\n第二段',purchase_note:''});
    const reread=(await view()).records.get(id);
    assert.equal(reread.admin.detailText,'重新修改\n第二段');
    assert.equal(reread.admin.extraNote,'');
    assert.equal(reread.admin.purchase_note,'');
    assert.doesNotMatch(renderDetailSectionsHtml(reread.product),/质保说明|购买须知/);
    assert.equal(reread.product.price_cny,before.price_cny);
    assert.equal(reread.admin.stock,before.stock);
  }
});

test('long merchant copy keeps paragraph breaks without exposing unrelated legacy text', async t=>{
  const db=createDbAdapter({dbPath:':memory:'});
  t.after(()=>db.close());
  await prepareStore(db);
  const view=async()=>catalogFor(await listProducts(db,{includeInactive:true}));
  const save=(p,patch)=>db.transaction(tx=>saveProduct(tx,p.id,{editVersion:p.editVersion,...patch}));
  const local=(await view()).products.find(p=>p.id>0);
  await db.run('UPDATE products SET purchase_note=? WHERE id=?',['旧版未审核 https://example.invalid',local.id]);
  const original=(await view()).records.get(local.id).admin;
  assert.equal(original.purchase_note,'');
  const text='请勿发送验证码或会话，查询库存请见 https://example.invalid\n\n'.repeat(180);
  const {product}=await save(original,{extraNote:text});
  assert.equal(product.purchase_note,'');
  assert.equal(product.detailText,original.detailText);
  const {product:updated}=await save(product,{summary:text,featuresText:'安全说明\n勿提供密码',purchase_note:text});
  assert.equal(updated.extraNote,text);
  assert.equal(updated.purchase_note,text);
  assert.equal(updated.summary,text);
  assert.deepEqual(updated.features,['安全说明','勿提供密码']);
  assert.equal(updated.available,original.available);
  assert.equal((await view()).records.get(local.id).row.merchantFields.includes('detail_sections'),false);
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
