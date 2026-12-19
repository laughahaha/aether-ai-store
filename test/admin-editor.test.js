import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';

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
    page.on('request',r=>{if (r.method()==='PATCH') writes.push(r.url());});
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
    const ids=width===390 ? [-19,-27] : [-5,-31];
    for(const id of ids) {
      await edit(id);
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
        pmDetail:'第一段\n\n第二段',pmNote:'库存与售罄说明\nwww.example.invalid <b>核对登录资料</b>'};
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
      assert.equal(p.purchase_note,fields.pmNote);
      assert.equal(p.detail_sections.find(s=>s.title==='商品详情与说明').items[0],fields.pmDetail);
      const storefront=await browser.newPage({viewport:{width,height:844}});
      storefront.on('pageerror',e=>errors.push(e.message));
      await storefront.route('**/*',r=>new URL(r.request().url()).origin===site ? r.continue() : r.abort());
      await storefront.goto(site+'/product/'+p.slug);
      await storefront.reload();
      const detail=storefront.locator('#wsEditorialBody');
      assert.equal(await detail.locator('.detail-tip').textContent(),'重要提示：'+fields.pmExtraNote);
      assert.equal(await detail.locator('.detail-copy li').textContent(),fields.pmDetail);
      assert.deepEqual(await detail.locator('.purchase-notice li').allTextContents(),fields.pmNote.split('\n'));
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
