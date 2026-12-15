import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createDbAdapter } from '../src/db-adapter.js';
import { getCurrentShanghaiSlot, parseXihuPageProducts, syncXihuInventory } from '../src/xihu-sync.js';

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
    QR_LISTENER_SECRET: 'test-listener-secret-2026',
    XIHU_SYNC_ENABLED: 'false',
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
  assert.ok(homeHtml.includes('智算严选'));
  assert.ok(homeHtml.includes('1625823652'), 'Homepage should display after-sales QQ');
  assert.ok(!homeHtml.includes('精选自动化数字交付与 AI 账号直充'));
  assert.ok(!homeHtml.includes('首页展开即览 5 大核心在售服务系列'));
  assert.ok(!homeHtml.includes('从下单到交付，每一步都清晰可控'));
  assert.ok(!homeHtml.includes('下单前必读与常见问题'));
  assert.ok(!homeHtml.includes('openCartBtn'), 'Shopping cart button should be removed');
  assert.ok(!homeHtml.includes('加入购物袋'), 'Add to cart button should be removed');
  for (const seriesTitle of ['Gemini系列', 'GPT系列', 'Claude系列', '谷歌系列', 'Muse系列']) {
    assert.ok(homeHtml.includes(seriesTitle), `Missing series card on homepage: ${seriesTitle}`);
  }
  const expectedProducts = [
    '【活动号】Gemini Pro 3个月',
    '【成品号】Gemini Pro 3个月',
    '【官方直充】Gemini Pro 1个月',
    '【家庭组】Gemini Pro 1个月',
    'Ultra 5x 美区家庭组',
    '【官方直充】GPT Go 1个月',
    '【官方直充】GPT Plus 1个月',
    '【成品号】GPT Plus 1个月',
    '【官方直充】GPT Pro 100 1个月',
    '【成品号】Claude pro 1个月',
    'Google 邮箱账户随机地区',
    '多邻国Super会员月卡',
    'X账号',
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
  assert.ok(!geminiPage.includes('购买说明'), 'Duplicate purchase note box should be removed');
  assert.ok(!geminiPage.includes('加入购物袋'), 'Add to cart button should be removed');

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

  // Verify WeChat & Alipay QR images are served and popup modal is removed
  const qrImgRes = await fetch(`${baseUrl}/images/wechat-pay-qr.jpg`);
  assert.equal(qrImgRes.status, 200);
  const aliImgRes = await fetch(`${baseUrl}/images/alipay-qr.jpg`);
  assert.equal(aliImgRes.status, 200);
  assert.ok(!homeHtml.includes('afterSalesModal'), 'Centered popup modal should be removed');
  const appJsText = await (await fetch(`${baseUrl}/app.js`)).text();
  assert.ok(!appJsText.includes('1625823652'), 'After-sales QQ must NOT be hardcoded in public app.js');
  assert.ok(!appJsText.includes('checkoutTarget'), 'Target recharge account field should be removed');

  // 3. Create real WeChat QR order -> switch to Alipay QR -> submit-payment (still no QQ) -> auto QR listener verifies -> status returns QQ
  const productsRes = await fetch(`${baseUrl}/api/products`);
  const { products } = await productsRes.json();
  assert.equal(products.length, 15);
  const muse31b = products.find((p) => p.slug === 'muse-token-31b');
  const gptPlusDirect = products.find((p) => p.slug === 'gpt-plus-1m-direct');
  const ultra5x = products.find((p) => p.slug === 'gemini-ultra-5x-family');
  const xAccount = products.find((p) => p.slug === 'x-account');
  assert.equal(ultra5x.price_cny, 191);
  assert.equal(xAccount.price_cny, 9);

  // Verify Gemini 活动号 and GPT Plus 成品号 are marked sold out and cannot be ordered
  const geminiPromo = products.find((p) => p.slug === 'gemini-pro-3m-promo');
  const gptPlusAcc = products.find((p) => p.slug === 'gpt-plus-1m-account');
  assert.equal(geminiPromo.stock, 0);
  assert.equal(gptPlusAcc.stock, 0);
  const geminiSoldPage = await (await fetch(`${baseUrl}/item/gemini?sku=gemini-pro-3m-promo`)).text();
  assert.ok(geminiSoldPage.includes('售罄'));
  assert.ok(geminiSoldPage.includes('已售罄 · 暂不可下单'));
  const soldOutOrderRes = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: userCookie },
    body: JSON.stringify({
      items: [{ productId: geminiPromo.id, quantity: 1 }],
      contactEmail: 'buyer@test.local',
      paymentProvider: 'wechat_qr',
    }),
  });
  assert.equal(soldOutOrderRes.status, 409);
  const soldOutOrderRes2 = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: userCookie },
    body: JSON.stringify({
      items: [{ productId: gptPlusAcc.id, quantity: 1 }],
      contactEmail: 'buyer@test.local',
      paymentProvider: 'wechat_qr',
    }),
  });
  assert.equal(soldOutOrderRes2.status, 409);

  const order1Res = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: userCookie },
    body: JSON.stringify({
      items: [{ productId: muse31b.id, quantity: 2 }],
      contactEmail: 'buyer@test.local',
      lookupPin: '668899',
      paymentProvider: 'wechat_qr',
    }),
  });
  assert.equal(order1Res.status, 201);
  const order1Data = await order1Res.json();
  assert.equal(order1Data.order.total_cny, 36);
  assert.equal(order1Data.order.status, 'pending');
  assert.ok(order1Data.payment.qrImage.startsWith('/images/wechat-pay-qr.jpg'));
  assert.ok(!JSON.stringify(order1Data).includes('1625823652'), 'Pending order response must NOT disclose QQ');

  // Switch channel to Alipay QR
  const swRes = await fetch(`${baseUrl}/api/orders/${order1Data.order.order_no}/switch-channel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: userCookie },
    body: JSON.stringify({ paymentProvider: 'alipay_qr' }),
  });
  assert.equal(swRes.status, 200);
  const swData = await swRes.json();
  assert.ok(swData.payment.qrImage.startsWith('/images/alipay-qr.jpg'));

  const submitPayRes = await fetch(`${baseUrl}/api/orders/${order1Data.order.order_no}/submit-payment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: userCookie },
    body: JSON.stringify({ paymentRef: '支付宝尾号1234' }),
  });
  assert.equal(submitPayRes.status, 200);
  const submitPayData = await submitPayRes.json();
  assert.equal(submitPayData.order.status, 'verifying');
  assert.equal(submitPayData.afterSales, null, 'QQ must remain hidden while verifying');
  assert.ok(!JSON.stringify(submitPayData).includes('1625823652'));

  // Status poll before verification -> still no QQ
  const preStatusRes = await fetch(`${baseUrl}/api/orders/${order1Data.order.order_no}/status`, {
    headers: { Cookie: userCookie },
  });
  assert.equal(preStatusRes.status, 200);
  const preStatusData = await preStatusRes.json();
  assert.equal(preStatusData.afterSales, null);

  // Automated QR listener webhook confirms transfer of ￥36 via Alipay
  const badListenerRes = await fetch(`${baseUrl}/api/payments/notify/qr-listener`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-listener-secret': 'wrong-secret' },
    body: JSON.stringify({ amount: 36, channel: 'alipay', remark: order1Data.order.order_no }),
  });
  assert.equal(badListenerRes.status, 401);

  const listenerRes = await fetch(`${baseUrl}/api/payments/notify/qr-listener`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-listener-secret': 'test-listener-secret-2026' },
    body: JSON.stringify({ amount: 36, channel: 'alipay', remark: `付款 ${order1Data.order.order_no}` }),
  });
  assert.equal(listenerRes.status, 200);
  const listenerData = await listenerRes.json();
  assert.equal(listenerData.matched, true);
  assert.equal(listenerData.order.status, 'paid');

  // Status poll after verification -> NOW reveals afterSales.qq === '1625823652'
  const postStatusRes = await fetch(`${baseUrl}/api/orders/${order1Data.order.order_no}/status`, {
    headers: { Cookie: userCookie },
  });
  assert.equal(postStatusRes.status, 200);
  const postStatusData = await postStatusRes.json();
  assert.equal(postStatusData.order.status, 'paid');
  assert.equal(postStatusData.afterSales.qq, '1625823652');

  // Ensure disabled mock-pay returns 403 in production mode
  const blockedMockRes = await fetch(`${baseUrl}/api/orders/${order1Data.order.order_no}/mock-pay`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: userCookie },
    body: JSON.stringify({}),
  });
  assert.equal(blockedMockRes.status, 403);

  // 4. Guest lookup by orderNo + lookupPin
  const lookupRes = await fetch(`${baseUrl}/api/orders/lookup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderNo: order1Data.order.order_no, credential: '668899' }),
  });
  assert.equal(lookupRes.status, 200);
  const lookupData = await lookupRes.json();
  assert.equal(lookupData.order.order_no, order1Data.order.order_no);

  // 5. Direct recharge order works WITHOUT targetAccount -> submit-payment -> verifying -> admin fulfill
  const directOrderRes = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [{ productId: gptPlusDirect.id, quantity: 1 }],
      contactEmail: 'guest@test.local',
      lookupPin: '123456',
      paymentProvider: 'wechat_qr',
    }),
  });
  assert.equal(directOrderRes.status, 201);
  const directOrder = (await directOrderRes.json()).order;

  const submitDirectRes = await fetch(`${baseUrl}/api/orders/${directOrder.order_no}/submit-payment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lookupPin: '123456', paymentRef: '已微信扫码' }),
  });
  assert.equal(submitDirectRes.status, 200);
  assert.equal((await submitDirectRes.json()).order.status, 'verifying');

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
    body: JSON.stringify({ status: 'delivered', deliveryContent: '已为您的账号完成直充' }),
  });
  assert.equal(fulfillRes.status, 200);
  const fulfilled = (await fulfillRes.json()).order;
  assert.equal(fulfilled.status, 'delivered');
  assert.ok(fulfilled.delivery_content.includes('完成直充'));

  // 7. Verify designated merchant email 310356645@qq.com automatically gets admin role
  const merchantRegRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'Merchant', email: '310356645@qq.com', password: 'MerchantPass123' }),
  });
  assert.equal(merchantRegRes.status, 201);
  const merchantRegData = await merchantRegRes.json();
  assert.equal(merchantRegData.user.role, 'admin');
  const merchantCookie = extractCookie(merchantRegRes);
  const merchantOverviewRes = await fetch(`${baseUrl}/api/admin/overview`, {
    headers: { Cookie: merchantCookie },
  });
  assert.equal(merchantOverviewRes.status, 200);

  // Verify Admin Navigation Tabs & Order Delete + Product CRUD (Add / Edit / Sold-Out / Delete)
  const adminPageHtml = await (await fetch(`${baseUrl}/admin?tab=products`, { headers: { Cookie: adminCookie } })).text();
  assert.ok(adminPageHtml.includes('订单管理'));
  assert.ok(adminPageHtml.includes('商品管理'));
  assert.ok(adminPageHtml.includes('openAddProductBtn'));

  // Create new product
  const addProdRes = await fetch(`${baseUrl}/api/admin/products`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      category_slug: 'muse',
      title: '测试新品 50亿Token',
      price_cny: 8,
      stock: 20,
      delivery_type: 'auto_card',
      summary: '后台新增测试商品',
      detailText: '第一条说明\n第二条说明',
    }),
  });
  assert.equal(addProdRes.status, 201);
  const newProd = (await addProdRes.json()).product;
  assert.equal(newProd.title, '测试新品 50亿Token');

  // Edit & mark sold out
  const patchProdRes = await fetch(`${baseUrl}/api/admin/products/${newProd.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ title: '测试新品-已改名', price_cny: 9.5, stock: 0 }),
  });
  assert.equal(patchProdRes.status, 200);
  const afterPatchProds = (await (await fetch(`${baseUrl}/api/products`)).json()).products;
  const editedProd = afterPatchProds.find((p) => p.id === newProd.id);
  assert.equal(editedProd.title, '测试新品-已改名');
  assert.equal(editedProd.stock, 0);

  // Delete newly added product (no orders)
  const delNewProdRes = await fetch(`${baseUrl}/api/admin/products/${newProd.id}`, {
    method: 'DELETE',
    headers: { Cookie: adminCookie },
  });
  assert.equal(delNewProdRes.status, 200);
  const afterDelProds = (await (await fetch(`${baseUrl}/api/products`)).json()).products;
  assert.ok(!afterDelProds.some((p) => p.id === newProd.id));

  // Delete product that HAS historical orders (muse-token-31b) -> safely archived without breaking orders
  const delOrderedProdRes = await fetch(`${baseUrl}/api/admin/products/${muse31b.id}`, {
    method: 'DELETE',
    headers: { Cookie: adminCookie },
  });
  assert.equal(delOrderedProdRes.status, 200);
  const afterArchiveProds = (await (await fetch(`${baseUrl}/api/products`)).json()).products;
  assert.ok(!afterArchiveProds.some((p) => p.id === muse31b.id));

  // Delete an order via Admin API -> lookup returns 404
  const delOrderRes = await fetch(`${baseUrl}/api/admin/orders/${directOrder.order_no}`, {
    method: 'DELETE',
    headers: { Cookie: adminCookie },
  });
  assert.equal(delOrderRes.status, 200);
  const afterDelOrderLookup = await fetch(`${baseUrl}/api/orders/lookup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderNo: directOrder.order_no, credential: '123456' }),
  });
  assert.equal(afterDelOrderLookup.status, 404);

  // 8. Verify default personal-QR mode (when QR_LISTENER_SECRET is unset): pending hides QQ, submit-payment reveals QQ in right drawer immediately
  const port2 = 3457;
  const baseUrl2 = `http://127.0.0.1:${port2}`;
  const dbPath2 = path.join(tempDir, 'test-personal-qr.db');
  const srv2 = spawn('node', ['server.js'], {
    cwd: path.resolve('d:/AAA/algorithm/1/ai-store'),
    env: { ...process.env, PORT: String(port2), HOST: '127.0.0.1', SITE_URL: baseUrl2, DB_PATH: dbPath2, QR_LISTENER_SECRET: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    for (let i = 0; i < 30; i += 1) {
      try {
        if ((await fetch(`${baseUrl2}/api/health`)).ok) break;
      } catch {
        // retry
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    const oRes = await fetch(`${baseUrl2}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [{ productId: muse31b.id, quantity: 1 }],
        contactEmail: 'pqr@test.local',
        lookupPin: '112233',
        paymentProvider: 'alipay_qr',
      }),
    });
    assert.equal(oRes.status, 201);
    const oData = await oRes.json();
    assert.ok(!JSON.stringify(oData).includes('1625823652'));
    const pRes = await fetch(`${baseUrl2}/api/orders/${oData.order.order_no}/submit-payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lookupPin: '112233' }),
    });
    assert.equal(pRes.status, 200);
    const pData = await pRes.json();
    assert.equal(pData.order.status, 'verifying');
    assert.equal(pData.order.delivery_content, '');
    assert.equal(pData.afterSales.qq, '1625823652');
  } finally {
    if (srv2.exitCode === null) {
      const p = new Promise((r) => srv2.once('exit', r));
      srv2.kill();
      await Promise.race([p, new Promise((r) => setTimeout(r, 2000))]);
    }
  }

  console.log('ALL SMOKE TESTS PASSED (15 SKUs, SEO, Auth, QR Switch, Auto-Verify Listener, Guest Lookup, Direct Recharge, Admin Fulfillment)');

  // 7. Verify TursoHttpAdapter Hrana v2/pipeline protocol against a mock HTTP/SQLite endpoint
  const memDb = new DatabaseSync(':memory:');
  const mockTursoServer = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const results = [];
    for (const op of body.requests || []) {
      if (op.type === 'execute') {
        const sql = op.stmt.sql;
        const args = (op.stmt.args || []).map((a) =>
          a.type === 'null' ? null : a.type === 'integer' || a.type === 'float' ? Number(a.value) : a.value
        );
        const isQuery = /^\s*(SELECT|PRAGMA)/i.test(sql);
        if (isQuery) {
          const stmt = memDb.prepare(sql);
          const rowsRaw = stmt.all(...args);
          const cols = rowsRaw.length ? Object.keys(rowsRaw[0]).map((name) => ({ name })) : [];
          const rows = rowsRaw.map((r) =>
            cols.map((c) => {
              const v = r[c.name];
              if (v === null || v === undefined) return { type: 'null' };
              if (typeof v === 'number') return { type: Number.isInteger(v) ? 'integer' : 'float', value: String(v) };
              return { type: 'text', value: String(v) };
            })
          );
          results.push({ type: 'ok', response: { type: 'execute', result: { cols, rows, affected_row_count: 0, last_insert_rowid: null } } });
        } else {
          const info = memDb.prepare(sql).run(...args);
          results.push({
            type: 'ok',
            response: {
              type: 'execute',
              result: { cols: [], rows: [], affected_row_count: Number(info.changes || 0), last_insert_rowid: Number(info.lastInsertRowid || 0) },
            },
          });
        }
      } else if (op.type === 'close') {
        results.push({ type: 'ok', response: { type: 'close' } });
      }
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ baton: body.baton || 'baton-1', base_url: null, results }));
  });
  await new Promise((r) => mockTursoServer.listen(0, '127.0.0.1', r));
  const tursoPort = mockTursoServer.address().port;
  try {
    const tursoDb = createDbAdapter({
      dbPath: '',
      tursoUrl: `libsql://127.0.0.1:${tursoPort}`.replace('libsql://', 'http://'),
      tursoToken: 'mock-token',
    });
    await tursoDb.exec('CREATE TABLE items (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, price REAL);');
    await tursoDb.transaction(async (tx) => {
      const r = await tx.run('INSERT INTO items (name, price) VALUES (?, ?)', ['Muse Token', 18]);
      assert.equal(r.lastInsertRowid, 1);
    });
    const row = await tursoDb.get('SELECT * FROM items WHERE id = ?', [1]);
    assert.equal(row.name, 'Muse Token');
    assert.equal(row.price, 18);
    console.log('TURSO HTTP ADAPTER TESTS PASSED');
  } finally {
    mockTursoServer.close();
    memDb.close();
  }

  // 10. Verify XIHU parser, Shanghai 00:00/12:00 slot calculator, and auto-sync sold-out marking
  assert.equal(getCurrentShanghaiSlot(new Date('2026-12-14T16:00:00Z')).slotKey, '2026-12-15-00');
  assert.equal(getCurrentShanghaiSlot(new Date('2026-12-14T04:00:00Z')).slotKey, '2026-12-14-12');
  const mockXihuPayload = JSON.stringify({
    group: { id: 1, slug: 'muse', name: 'Muse系列' },
    products: [
      { code: 'sku-aabe9c45', name: 'Muse 成品号', deliveryMode: 'instant_inventory', availableStock: 0, manualSoldOut: false },
      { code: 'sku-6132bd44', name: 'Muse 成品号', deliveryMode: 'instant_inventory', availableStock: 3, manualSoldOut: true },
    ],
    initialProductId: null,
  });
  const escaped = JSON.stringify(mockXihuPayload);
  const mockHtml = `<script>self.__next_f.push([1,${escaped}])</script>`;
  const parsedXihu = parseXihuPageProducts(mockHtml);
  assert.equal(parsedXihu.length, 2);
  assert.equal(parsedXihu[0].isSoldOut, true);
  assert.equal(parsedXihu[1].isSoldOut, true);

  const syncAdapter = createDbAdapter({ dbPath: path.join(tempDir, 'sync-test.db') });
  await syncAdapter.exec('CREATE TABLE products (id INTEGER PRIMARY KEY, slug TEXT UNIQUE, title TEXT, stock INTEGER);');
  await syncAdapter.exec('CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT);');
  await syncAdapter.run("INSERT INTO products (id, slug, title, stock) VALUES (1, 'muse-token-1b', '10亿Token', 99)");
  const syncRes = await syncXihuInventory(syncAdapter, {
    slot: '2026-12-14-12',
    fetchText: async (u) => (u.endsWith('/item/muse') ? mockHtml : ''),
  });
  assert.equal(syncRes.updatedCount, 1);
  const syncedProd = await syncAdapter.get("SELECT stock FROM products WHERE slug = 'muse-token-1b'");
  assert.equal(syncedProd.stock, 0);
  syncAdapter.close();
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
