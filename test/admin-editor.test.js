import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';

async function checkCopy(shop,fields) {
  const main=shop.locator('.workspace-main');
  assert.equal(await main.locator('#wsProductSummary').textContent(),fields.pmSummary);
  assert.deepEqual(await main.locator('.ws-feature-chip').allTextContents(),fields.pmFeatures.split('\n'));
  assert.equal(await main.locator('.detail-copy li').textContent(),fields.pmDetail);
  assert.equal(await main.locator('.detail-tip').textContent(),'质保说明'+fields.pmExtraNote);
  for(const label of ['商品简介','发货内容','商品详情与说明','质保说明']) {
    assert.ok(await main.getByText(label,{exact:true}).isVisible());
  }
  assert.equal(await main.locator('a,img,script').count(),0);
  assert.doesNotMatch(await main.innerText(),/本站交付|重要提示：/);
  assert.equal(await shop.locator('.other-series-bar').count(),0);
  assert.ok(await main.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
}

async function checkSeriesEditor(page,shop,site,width) {
  const [first,second]=width===1440 ? ['gemini-ultra','gpt'] : ['group-1ca3b3ea','muse'];
  const fields={pmTitle:'新增商品 '+width,pmShortLabel:'测试规格 '+width,pmPrice:'39.5',pmStock:'6',
    pmSummary:'系列上架验证',pmFeatures:'兑换码\n使用说明',pmDetail:'两段说明\n\n请勿提供密码或验证码。',pmExtraNote:'质保 7 天'};
  const save=async method=>{
    const [res]=await Promise.all([
      page.waitForResponse(r=>r.request().method()===method && r.url().startsWith(site+'/api/admin/products')),
      page.waitForEvent('load'),page.click('#productSubmitBtn'),
    ]);
    assert.equal(res.status(),method==='POST'?201:200);
    return page.evaluate(title=>window.__ADMIN_PRODUCTS__.find(p=>p.title===title),fields.pmTitle);
  };
  assert.doesNotMatch(await page.locator('.admin-section').innerText(),/自营/);
  assert.equal(await page.innerText('#openAddProductBtn'),'+ 新增商品');
  if (width===390) await page.selectOption('#adminCategory',first);
  await page.click('#openAddProductBtn');
  assert.equal(await page.locator('dialog#productModal[open]').count(),1);
  assert.equal(await page.locator('#pmEta,#pmNote').count(),0);
  assert.equal(await page.locator('#pmCategory option:enabled').count(),6);
  assert.equal(await page.inputValue('#pmCategory'),width===390?first:'');
  if (width===1440) {
    assert.ok(await page.locator('#pmCategory').evaluate(el=>el.validity.valueMissing));
    await page.selectOption('#pmCategory',first);
  }
  for (const [key,value] of Object.entries(fields)) await page.fill('#'+key,value);
  await shop.goto(site+'/item/'+first);
  const {id,slug}=await save('POST');
  const row=page.locator('[data-product-row="'+id+'"]');
  const spec='[data-spec-product-id="'+id+'"]';
  await shop.click(spec); // New SKU arrived in an already-open, separate buyer session.
  await checkCopy(shop,fields);
  await row.locator('.edit-product-btn').click();
  const copy={pmSummary:'新简介 <img src=x> & "正文"\n第二行',pmFeatures:'兑换码 <b>\n使用说明 & 条款',
    pmDetail:'新说明\n\n</script><script>throw Error()</script>',pmExtraNote:'新质保\n<链接> & '+ 'x'.repeat(120)};
  Object.assign(fields,copy);
  for (const [key,value] of Object.entries(copy)) await page.fill('#'+key,value);
  await save('PATCH');
  await shop.waitForFunction(text=>document.querySelector('#wsProductSummary')?.textContent===text,copy.pmSummary);
  await checkCopy(shop,fields);
  await shop.click('#toggleEditorialBtn');
  await shop.locator('[data-spec-product-id]:not('+spec+')').first().click();
  assert.ok(await shop.isVisible('#wsEditorialBody'));
  assert.ok(!(await shop.innerText('.workspace-main')).includes('新质保'));
  await shop.click(spec);
  await checkCopy(shop,fields);
  if (width===390) await shop.click('#mobileMenuBtn');
  await shop.click((width===390?'.mobile-nav-link':'.nav-link')+'[href="/item/'+second+'"]');
  await shop.waitForURL(site+'/item/'+second);
  assert.equal(await shop.locator('.other-series-bar').count(),0);
  for (const category of [first,second]) {
    await page.reload();
    await page.selectOption('#adminCategory',category);
    assert.ok(await row.isVisible());
    assert.match(await row.innerText(),/可下单/);
    await row.locator('.edit-product-btn').click();
    assert.equal(await page.inputValue('#pmCategory'),category);
    for (const [key,value] of Object.entries(fields)) assert.equal(await page.inputValue('#'+key),value);
    await shop.goto(site+'/');
    assert.equal(await shop.locator('.hero-highlights').count(),0);
    const card=shop.locator('.series-card[href="/item/'+category+'"]');
    assert.ok((await card.innerText()).includes(fields.pmShortLabel));
    assert.equal(await shop.locator('#otherListings a[href="/product/'+slug+'"]').count(),0);
    await card.click();
    await shop.click(spec);
    await shop.reload();
    await checkCopy(shop,fields);
    assert.equal(await shop.innerText('#wsProductTitle'),fields.pmTitle);
    assert.equal(await shop.getAttribute('#wsBuyNowBtn','data-product-id'),String(id));
    assert.ok(await shop.isEnabled('#wsBuyNowBtn'));
    assert.ok((await shop.innerText('#wsFeaturePills')).includes(fields.pmFeatures.split('\n')[0]));
    assert.ok((await shop.innerText('#wsEditorialBody')).includes(fields.pmExtraNote));
    assert.equal(await shop.locator('.purchase-panel .copy-qq-btn,.delivery-scope').count(),0);
    if (category===first) {
      await shop.goto(site+'/');
      await page.selectOption('#pmCategory',second);
      fields.pmTitle+=' 已修改';
      fields.pmFeatures='电子凭证\n使用步骤';
      fields.pmExtraNote='质保 30 天';
      for (const key of ['pmTitle','pmFeatures','pmExtraNote']) await page.fill('#'+key,fields[key]);
      assert.equal((await save('PATCH')).id,id);
      await page.selectOption('#adminCategory',first);
      assert.ok(await row.isHidden());
      await shop.goto(site+'/item/'+first);
      assert.equal(await shop.locator(spec).count(),0);
    } else {
      await page.click('#closeProductModalBtn');
      await page.selectOption('#adminCategory','');
      await shop.click('#wsBuyNowBtn');
      await shop.fill('#checkoutEmail','buyer@example.invalid');
      await shop.click('#submitOrderBtn');
      await shop.waitForSelector('.qr-checkout-panel');
      assert.equal(await shop.locator('#cartDrawerBody .copy-qq-btn,#supportDialog[open]').count(),0);
      await page.reload();
      await row.locator('.edit-product-btn').click();
      fields.pmSummary='付款码关闭后更新 '+width;
      await page.fill('#pmSummary',fields.pmSummary);
      await save('PATCH');
      await shop.waitForFunction(()=>window.receivedUpdate);
      assert.ok(await shop.isVisible('.qr-checkout-panel'));
      await shop.click('#closeCartBtn');
      await shop.waitForFunction(text=>document.querySelector('#wsProductSummary')?.textContent===text,fields.pmSummary);
    }
  }
  console.log(width,'live create, four text fields, SKU and top navigation, move and QR checkout',first,second);
  return id;
}

async function checkDeletion(page,shop,site,width,orderedId,dbPath,restart) {
  const api=site+'/api/admin/products';
  const {product:empty}=await (await page.request.post(api,{data:{
    title:'无订单 '+width,category_slug:'gemini',price_cny:1,stock:1,detailText:'  ',featuresText:'',extraNote:'',
  }})).json();
  await shop.goto(site+'/product/'+empty.slug);
  for (const selector of ['.detail-editorial-card','#wsFeaturePills']) assert.ok(await shop.isHidden(selector));
  await shop.click('[data-spec-product-id="-32"]');
  assert.ok(await shop.isVisible('#wsEditorialBody'));
  await shop.click('[data-spec-product-id="'+empty.id+'"]');
  assert.ok(await shop.isHidden('.detail-editorial-card'));
  await shop.goto(site+'/');
  const sourceId=width===1440?-6:-16;
  const source=(await (await shop.request.get(site+'/api/products')).json()).products.find(p=>p.id===sourceId);
  const purchase=await shop.request.post(site+'/api/orders',{data:{requestId:randomUUID(),contactEmail:'buyer@example.invalid',
    items:[{productId:source.id,quantity:1,quote:source.quote}],paymentProvider:'wechat_qr'}});
  assert.equal(purchase.status(),201);
  const sourceRow=(await purchase.json()).order.items[0].product_id;
  assert.ok(sourceRow>0);
  await page.reload(); // Checkout changed the stock and edit version.
  const ids=[empty.id,orderedId,width===1440?-30:-23,sourceId];
  const removed=await page.evaluate(ids=>ids.map(id=>window.__ADMIN_PRODUCTS__.find(p=>p.id===id)),ids);
  function snapshot() {
    const db=new DatabaseSync(dbPath,{readOnly:true});
    try {
      assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
      return {orders:db.prepare('SELECT * FROM orders ORDER BY id').all(),
        items:db.prepare('SELECT * FROM order_items ORDER BY id').all(),
        manual:db.prepare('SELECT id,is_active FROM products WHERE id IN (?,?)').all(empty.id,orderedId)};
    } finally { db.close(); }
  }
  const before=snapshot();
  assert.ok(before.items.some(i=>i.product_id===orderedId));
  assert.ok(before.items.some(i=>i.product_id===sourceRow));
  for (const p of removed) {
    const url=api+'/'+p.id;
    const button=page.locator('[data-product-row="'+p.id+'"] .delete-product-btn');
    assert.equal(await button.textContent(),'删除');
    let prompt;
    page.once('dialog',async d=>{prompt=d.message();await d.dismiss();});
    await button.click();
    assert.ok(prompt.includes(p.title) && prompt.includes('历史订单'));
    assert.equal((await page.request.get(url)).status(),200);
    assert.equal((await page.request.delete(url,{data:{editVersion:p.editVersion}})).status(),400);
    assert.equal((await shop.request.delete(url,{data:{confirmDelete:true,editVersion:p.editVersion}})).status(),401);
    assert.equal((await page.request.delete(url,{data:{confirmDelete:true,editVersion:'stale'}})).status(),409);
    page.once('dialog',d=>d.accept());
    const [res]=await Promise.all([page.waitForResponse(r=>r.url()===url && r.request().method()==='DELETE'),
      page.waitForEvent('load'),button.click()]);
    assert.equal(res.status(),200);
    assert.equal(await button.count(),0);
    assert.equal((await page.request.patch(url,{data:{is_active:1,editVersion:p.editVersion}})).status(),404);
  }
  for (const restarted of [false,true]) {
    if (restarted) await restart();
    await page.reload();
    await shop.reload();
    const apiProducts=(await (await shop.request.get(site+'/api/products')).json()).products;
    const sitemap=await (await shop.request.get(site+'/sitemap.xml')).text();
    const alias=width===1440?'muse-token-31b':'claude-pro-1m-account';
    assert.equal((await shop.request.get(site+'/product/'+alias)).status(),404);
    if (sourceId===-16) {
      assert.ok(!sitemap.includes('/item/claude<'));
      assert.equal((await shop.request.get(site+'/item/claude')).status(),404);
    }
    for (const p of removed) {
      assert.equal(await page.locator('[data-product-row="'+p.id+'"]').count(),0);
      assert.equal((await page.request.get(api+'/'+p.id)).status(),404);
      assert.ok(!apiProducts.some(x=>x.id===p.id));
      assert.ok(!(await shop.content()).includes(p.slug));
      assert.ok(!sitemap.includes('/product/'+p.slug+'<'));
      const series=site+'/item/'+p.category_slug;
      assert.ok(!(await (await shop.request.get(series)).text()).includes(p.slug));
      assert.equal((await shop.request.get(series+'?sku='+p.slug)).status(),404);
      assert.equal((await shop.request.get(site+'/product/'+p.slug)).status(),404);
      assert.equal((await shop.request.post(site+'/api/orders',{data:{requestId:randomUUID(),contactEmail:'buyer@example.invalid',
        items:[{productId:p.id,quantity:1,quote:p.quote}],paymentProvider:'wechat_qr'}})).status(),409);
    }
    const after=snapshot();
    assert.deepEqual(after.orders,before.orders);
    assert.deepEqual(after.items,before.items);
    assert.deepEqual(after.manual.map(p=>p.id),[orderedId]);
    assert.ok(after.manual[0].is_active!==1);
  }
  console.log(width,'delete cancel/confirm, protected orders, unreferenced and built-in SKUs, restart',ids);
}

// PLAYWRIGHT_CORE points to a local playwright-core installation. No production URL or credentials.
test('only explicit saves leave the product editor, including after a server restart', {
  skip: !process.env.PLAYWRIGHT_CORE && 'set PLAYWRIGHT_CORE to run the isolated browser test',
}, async t => {
  const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE);
  const dir=mkdtempSync(path.join(tmpdir(),'store-editor-'));
  const probe=createServer().listen(0,'127.0.0.1');
  await once(probe,'listening');
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const site='http://127.0.0.1:'+port;
  const env={SystemRoot:process.env.SystemRoot,PATH:process.env.PATH,PORT:String(port),HOST:'127.0.0.1',
    SITE_URL:site,DB_PATH:path.join(dir,'isolated.db'),TURSO_DATABASE_URL:'',TURSO_AUTH_TOKEN:'',
    ADMIN_EMAIL:'test@example.invalid',ADMIN_PASSWORD:randomUUID(),SESSION_SECRET:randomUUID()};
  let child;
  async function start() {
    child=spawn(process.execPath,['server.js'],{env,windowsHide:true,stdio:['ignore','pipe','inherit']});
    await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Server stopped');})]);
  }
  async function stop() {
    if (child && child.exitCode===null && child.signalCode===null) {
      const ended=once(child,'exit');
      child.kill();
      await ended;
    }
  }
  t.after(async()=>{await stop();rmSync(dir,{force:true,recursive:true,maxRetries:3});});
  await start();
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
  t.after(()=>browser.close());
  for (const width of [1440,390]) {
    const page=await browser.newPage({viewport:{width,height:844},isMobile:width===390,hasTouch:width===390});
    page.setDefaultTimeout(7000);
    const errors=[],writes=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{
      if (r.method()==='PATCH') writes.push(r.url());
      if (['POST','PATCH'].includes(r.method()) && r.url().startsWith(site+'/api/admin/products')) {
        const body=r.postDataJSON();
        if ('purchase_note' in body || 'eta_text' in body) errors.push('Unexpected legacy field');
      }
    });
    await page.route('**/*',r=>new URL(r.request().url()).origin===site ? r.continue() : r.abort());
    await page.goto(site+'/auth?redirect=/admin?tab=products');
    await page.fill('#authPageEmail',env.ADMIN_EMAIL);
    await page.fill('#authPagePassword',env.ADMIN_PASSWORD);
    await page.click('#authPageSubmitBtn');
    await page.waitForSelector('#adminProductsTable');
    const modal=page.locator('#productModal');
    const edit=id=>page.click('.edit-product-btn[data-product-id="'+id+'"]');
    const sid=async()=>(await page.context().cookies()).find(c=>c.name==='aether_sid')?.value;
    const session=await sid();
    assert.ok(session);
    assert.doesNotMatch(await modal.textContent(),/权益标签|重要提示|购买须知|预计时效|自营/);
    assert.match(await modal.locator('[for=pmFeatures]').textContent(),/发货内容/);
    assert.equal(await modal.locator('[for=pmExtraNote]').textContent(),'质保说明');
    const shop=await browser.newPage({viewport:{width,height:844},isMobile:width===390,hasTouch:width===390});
    await shop.addInitScript(()=>{
      window.EventSource=class extends EventSource {
        constructor(url) {
          super(url);
          this.addEventListener('message',()=>{window.receivedUpdate=true;});
        }
      };
    });
    shop.on('pageerror',e=>errors.push(e.message));
    await shop.route('**/*',r=>new URL(r.request().url()).origin===site ? r.continue() : r.abort());
    shop.setDefaultTimeout(7000);
    const orderedId=await checkSeriesEditor(page,shop,site,width);
    await checkDeletion(page,shop,site,width,orderedId,env.DB_PATH,async()=>{await stop();await start();});
    await shop.close();
    const ids=width===390 ? [-19,-27] : [-5,-31];
    for(const id of ids) {
      const before=(await (await page.request.get(site+'/api/admin/products/'+id)).json()).product;
      await edit(id);
      assert.ok(await page.isDisabled('#pmCategory'));
      assert.equal(await page.inputValue('#pmCategory'),before.category_slug);
      assert.ok(await page.locator('#pmExtraNote').isEditable());
      assert.equal(!!await page.inputValue('#pmExtraNote'),id===-5 || id===-27);
      const initialWrites=writes.length;
      const title='连续修改商品'+id;
      await page.fill('#pmTitle','');
      await page.locator('#pmTitle').pressSequentially('Product ',{delay:20});
      await page.keyboard.insertText(title);
      await page.keyboard.press('Enter');
      if(width===390) await page.touchscreen.tap(5,5);
      else await page.mouse.click(5,5);
      await page.setViewportSize({width,height:520});
      await page.waitForTimeout(150);
      assert.ok(await modal.isVisible());
      assert.equal(writes.length,initialWrites);
      assert.equal(await page.inputValue('#pmTitle'),'Product '+title);
      await page.setViewportSize({width,height:844});
      const fields={pmTitle:'Product '+title,pmShortLabel:'月卡 '+id,pmBadge:'编辑中',pmPrice:'55',
        pmSummary:'中文连续输入商品简介',pmFeatures:'第一项\n第二项',
        pmExtraNote:'最新提示 '+id+'：切勿提供密码或验证码。\nhttps://example.invalid/ <img src=x>',
        pmDetail:'第一段\n\n第二段'};
      for (const [name,value] of Object.entries(fields)) {
        await page.fill('#'+name,'');
        for (const token of value.split(/(\n)/)) {
          if (token==='\n') await page.keyboard.press('Enter');
          else if(token) await page.keyboard.insertText(token);
        }
      }
      fields.pmDetail+='\n\n'+('交付说明：自动发货、秒到、库存和质保范围以此为准，请勿发送密码或会话。\n\n').repeat(700)
        +'https://example.invalid/help </script><script>throw Error()</script>';
      assert.ok(Buffer.byteLength(fields.pmDetail)>64*1024);
      await page.fill('#pmDetail',fields.pmDetail);
      page.once('dialog',dialog=>dialog.dismiss());
      await page.click('#closeProductModalBtn');
      assert.ok(await modal.isVisible());
      if(id===-5) {
        await stop();
        await start();
        await wait(3500);
        for(const [status,body] of [[401,'{}'],[409,'{}'],[200,'<html>Unavailable</html>']]) {
          await page.route('**/api/admin/products/-5',r=>r.fulfill({status,body}),{times:1});
          await page.click('#productSubmitBtn');
          await page.waitForSelector('#productModalAlert');
          assert.ok(await modal.isVisible());
        }
      }
      for (const [name,value] of Object.entries(fields)) assert.equal(await page.inputValue('#'+name),value);
      const n=writes.length;
      await Promise.all([page.waitForEvent('load'),page.click('#productSubmitBtn')]);
      assert.equal(writes.length,n+1);
      if(id===-5) {await stop();await start();}
      await page.reload();
      assert.equal(await sid(),session);
      await edit(id);
      for (const [name,value] of Object.entries(fields)) assert.equal(await page.inputValue('#'+name),value);
      await page.click('#closeProductModalBtn');
      const api=await page.request.get(site+'/api/products');
      const p=(await api.json()).products.find(p=>p.id===id);
      assert.equal(p.title,fields.pmTitle);
      assert.equal(p.purchase_note,before.purchase_note);
      assert.equal(p.eta_text,before.eta_text);
      assert.equal(p.detail_sections.find(s=>s.title==='商品详情与说明').items[0],fields.pmDetail);
      const storefront=await browser.newPage({viewport:{width,height:844}});
      storefront.on('pageerror',e=>errors.push(e.message));
      await storefront.route('**/*',r=>new URL(r.request().url()).origin===site ? r.continue() : r.abort());
      await storefront.goto(site+'/product/'+p.slug);
      await storefront.reload();
      const detail=storefront.locator('#wsEditorialBody');
      assert.equal(await detail.locator('.detail-tip').textContent(),'质保说明'+fields.pmExtraNote);
      assert.equal(await detail.locator('.detail-copy li').textContent(),fields.pmDetail);
      assert.deepEqual(await detail.locator('.purchase-notice li').allTextContents(),before.purchase_note.split('\n'));
      assert.equal(await detail.locator('a,img,script,b').count(),0);
      await edit(id);
      await page.fill('#pmExtraNote','');
      await Promise.all([page.waitForEvent('load'),page.click('#productSubmitBtn')]);
      await page.reload();
      await edit(id);
      assert.ok(await page.locator('#pmExtraNote').isVisible());
      assert.equal(await page.inputValue('#pmExtraNote'),'');
      assert.equal(await page.inputValue('#pmDetail'),fields.pmDetail);
      await page.click('#closeProductModalBtn');
      await storefront.reload();
      assert.equal(await detail.locator('.detail-tip').count(),0);
      assert.equal(await detail.locator('.detail-copy li').textContent(),fields.pmDetail);
      await storefront.close();
      console.log(width,id,'saved',fields.pmDetail.length,'characters, verified refresh and tip clear');
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
});
