import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-store-test-'));
const dbPath = path.join(tempDir, 'test.db');
const port = 3456;
const baseUrl = `http://127.0.0.1:${port}`;

const serverProc = spawn('node', ['server.js'], {
  cwd: path.resolve('d:/AAA/algorithm/1/ai-store'),
  env: {
    ...process.env,
    PORT: String(port),
    HOST: '127.0.0.1',
    SITE_URL: baseUrl,
    DB_PATH: dbPath,
    ADMIN_EMAIL: 'admin@test.local',
    ADMIN_PASSWORD: 'TestAdminPassword123',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

async function waitForHealth() {
  for (let i = 0; i < 30; i += 1) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Server did not become healthy in time');
}

function extractCookie(res) {
  const raw = res.headers.get('set-cookie');
  if (!raw) return '';
  return raw.split(';')[0];
}

async function runTests() {
  await waitForHealth();

  // 1. Verify SSR Homepage (5 Series Cards + all 13 products in JSON-LD/boot + SEO artifacts)
  const homeRes = await fetch(`${baseUrl}/`);
  assert.equal(homeRes.status, 200);
  const homeHtml = await homeRes.text();
  for (const seriesTitle of ['Gemini系列', 'GPT系列', 'Claude系列', '谷歌系列', 'Muse系列']) {
    assert.ok(homeHtml.includes(seriesTitle), `Missing series card on homepage: ${seriesTitle}`);
  }
  const expectedProducts = [
    '【活动号】Gemini Pro 3个月',
    '【成品号】Gemini Pro 3个月',
    '【官方直充】Gemini Pro 1个月',
    '【家庭组】Gemini Pro 1个月',
    '【官方直充】GPT Go 1个月',
    '【官方直充】GPT Plus 1个月',
    '【成品号】GPT Plus 1个月',
    '【官方直充】GPT Pro 100 1个月',
    '【成品号】Claude pro 1个月',
    'Google 邮箱账户随机地区',
    '多邻国Super会员月卡',
    '10亿Token',
    '310亿Token',
  ];
  for (const title of expectedProducts) {
    assert.ok(homeHtml.includes(title), `Missing product in homepage SEO/boot: ${title}`);
  }
  assert.ok(homeHtml.includes('application/ld+json'), 'Missing JSON-LD structured data');

  // Verify interactive Series Spec-Switcher Pages (/item/:slug)
  const geminiPage = await (await fetch(`${baseUrl}/item/gemini`)).text();
  assert.ok(geminiPage.includes('选择商品规格'));
  assert.ok(geminiPage.includes('【家庭组】Gemini Pro 1个月'));
  assert.ok(geminiPage.includes('商品详情与说明'));

  const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
  assert.equal(sitemapRes.status, 200);
  const sitemapXml = await sitemapRes.text();
  assert.ok(sitemapXml.includes('/product/muse-token-31b'));

  const robotsRes = await fetch(`${baseUrl}/robots.txt`);
  assert.equal(robotsRes.status, 200);
  assert.ok((await robotsRes.text()).includes('Sitemap:'));

  // 2. Register user & check session
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'Tester', email: 'buyer@test.local', password: 'Password123' }),
  });
  assert.equal(regRes.status, 201);
  const userCookie = extractCookie(regRes);
  assert.ok(userCookie.includes('aether_sid='), 'Expected session cookie');

  // 3. Create auto-delivery order (Muse 310亿Token, ￥18) & mock pay
  const productsRes = await fetch(`${baseUrl}/api/products`);
  const { products } = await productsRes.json();
  assert.equal(products.length, 13);
  const muse31b = products.find((p) => p.slug === 'muse-token-31b');
  const gptPlusDirect = products.find((p) => p.slug === 'gpt-plus-1m-direct');

  const order1Res = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: userCookie },
    body: JSON.stringify({
      items: [{ productId: muse31b.id, quantity: 2 }],
      contactEmail: 'buyer@test.local',
      lookupPin: '668899',
      paymentProvider: 'mock',
    }),
  });
  assert.equal(order1Res.status, 201);
  const order1Data = await order1Res.json();
  assert.equal(order1Data.order.total_cny, 36);

  const pay1Res = await fetch(`${baseUrl}/api/orders/${order1Data.order.order_no}/mock-pay`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: userCookie },
    body: JSON.stringify({}),
  });
  assert.equal(pay1Res.status, 200);
  const pay1Data = await pay1Res.json();
  assert.equal(pay1Data.order.status, 'delivered');
  assert.ok(pay1Data.order.delivery_content.includes('MUSE-'));

  // 4. Guest lookup by orderNo + lookupPin
  const lookupRes = await fetch(`${baseUrl}/api/orders/lookup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderNo: order1Data.order.order_no, credential: '668899' }),
  });
  assert.equal(lookupRes.status, 200);
  const lookupData = await lookupRes.json();
  assert.equal(lookupData.order.order_no, order1Data.order.order_no);

  // 5. Direct recharge order requires targetAccount -> paid -> admin fulfill
  const badDirectRes = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [{ productId: gptPlusDirect.id, quantity: 1 }],
      contactEmail: 'guest@test.local',
      paymentProvider: 'mock',
    }),
  });
  assert.equal(badDirectRes.status, 400);

  const directOrderRes = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [{ productId: gptPlusDirect.id, quantity: 1 }],
      contactEmail: 'guest@test.local',
      targetAccount: 'myopenai@gmail.com',
      lookupPin: '123456',
      paymentProvider: 'mock',
    }),
  });
  assert.equal(directOrderRes.status, 201);
  const directOrder = (await directOrderRes.json()).order;

  const payDirectRes = await fetch(`${baseUrl}/api/orders/${directOrder.order_no}/mock-pay`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lookupPin: '123456' }),
  });
  assert.equal(payDirectRes.status, 200);
  assert.equal((await payDirectRes.json()).order.status, 'paid');

  // 6. Admin login & fulfill
  const adminLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@test.local', password: 'TestAdminPassword123' }),
  });
  assert.equal(adminLoginRes.status, 200);
  const adminCookie = extractCookie(adminLoginRes);

  const fulfillRes = await fetch(`${baseUrl}/api/admin/orders/${directOrder.order_no}/fulfill`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ status: 'delivered', deliveryContent: '已为 myopenai@gmail.com 完成直充' }),
  });
  assert.equal(fulfillRes.status, 200);
  const fulfilled = (await fulfillRes.json()).order;
  assert.equal(fulfilled.status, 'delivered');
  assert.ok(fulfilled.delivery_content.includes('myopenai@gmail.com'));

  console.log('ALL SMOKE TESTS PASSED (13 SKUs, SEO, Auth, Auto-delivery, Guest Lookup, Direct Recharge, Admin Fulfillment)');
}

try {
  await runTests();
} finally {
  if (serverProc.exitCode === null) {
    const exitPromise = new Promise((resolve) => serverProc.once('exit', resolve));
    serverProc.kill();
    await Promise.race([exitPromise, new Promise((r) => setTimeout(r, 2000))]);
  }
  try {
    fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  } catch {
    // ignore Windows temp lock on exit
  }
}
