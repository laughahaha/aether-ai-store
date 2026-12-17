import crypto from 'node:crypto';
import {
  clearSessionCookieHeader,
  createSessionCookieHeader,
  createUserSession,
  destroyUserSession,
  getCurrentUser,
  hashPassword,
  verifyPassword,
} from '../auth.js';
import { config } from '../config.js';
import { getOrderWithItems, listProducts } from '../db.js';
import {
  buildDemoDeliveryContent,
  createPaymentIntent,
  getCheckoutProviders,
  PAYMENT_PROVIDERS,
  verifyQrListenerRequest,
  verifyWebhookSignature,
} from '../payment.js';
import { manualDelivery, manualEta, validStock } from '../fulfillment.js';
import { catalogFor, categories } from '../catalog.js';
import { isValidEmail, readJsonBody, sendJson } from '../utils.js';

async function requireAuth(db, req, res) {
  const user = await getCurrentUser(db, req);
  if (!user) {
    sendJson(res, 401, { ok: false, error: '请先登录您的账户' });
    return null;
  }
  return user;
}

async function requireAdmin(db, req, res) {
  const user = await requireAuth(db, req, res);
  if (!user) return null;
  if (user.role !== 'admin') {
    sendJson(res, 403, { ok: false, error: '需要管理员权限才能执行此操作' });
    return null;
  }
  return user;
}

async function completeOrderPayment(db, order, tradeNo) {
  if (order.status !== 'pending') {
    return getOrderWithItems(db, order);
  }
  const items = await db.all('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC', [order.id]);
  const allAuto = items.length > 0 && items.every((item) => item.delivery_type === 'auto_card');

  for (const item of items) {
    await db.run('UPDATE products SET sold_count = sold_count + ? WHERE id = ?', [item.quantity, item.product_id]);
  }

  if (allAuto) {
    const deliveredText = buildDemoDeliveryContent(order, items);
    await db.run(
      `UPDATE orders
       SET status = 'delivered',
           payment_trade_no = ?,
           delivery_content = ?,
           paid_at = datetime('now'),
           delivered_at = datetime('now')
       WHERE id = ?`,
      [tradeNo, deliveredText, order.id]
    );
  } else {
    await db.run(
      `UPDATE orders
       SET status = 'paid',
           payment_trade_no = ?,
           paid_at = datetime('now')
       WHERE id = ?`,
      [tradeNo, order.id]
    );
  }

  const updated = await db.get('SELECT * FROM orders WHERE id = ?', [order.id]);
  return getOrderWithItems(db, updated);
}

function attachAfterSalesIfPaid(order) {
  if (!order) return null;
  const allowVerifyingQq = !config.qrListenerSecret;
  const eligible = allowVerifyingQq ? ['verifying', 'paid', 'delivered'] : ['paid', 'delivered'];
  if (eligible.includes(order.status)) {
    return { ...order, after_sales_qq: config.afterSalesQQ };
  }
  return order;
}

function normalizeQrChannel(raw) {
  const val = String(raw || '').trim().toLowerCase();
  if (val === '2' || val.includes('alipay') || val.includes('zfb') || val.includes('支付宝')) return 'alipay_qr';
  if (val === '1' || val.includes('wechat') || val.includes('wx') || val.includes('微信')) return 'wechat_qr';
  return '';
}

async function markOrderVerifiedPaid(db, order, tradeNo, channelOverride = '') {
  if (!order) return null;
  if (['paid', 'delivered'].includes(order.status)) {
    return getOrderWithItems(db, order);
  }
  if (['pending', 'verifying'].includes(order.status)) {
    const items = await db.all('SELECT * FROM order_items WHERE order_id = ?', [order.id]);
    for (const item of items) {
      await db.run('UPDATE products SET sold_count = sold_count + ? WHERE id = ?', [item.quantity, item.product_id]);
    }
  }
  const nextProvider = channelOverride || order.payment_provider;
  await db.run(
    `UPDATE orders
     SET status = 'paid',
         payment_provider = ?,
         payment_trade_no = ?,
         paid_at = COALESCE(paid_at, datetime('now'))
     WHERE id = ?`,
    [nextProvider, tradeNo || order.payment_trade_no, order.id]
  );
  const updated = await db.get('SELECT * FROM orders WHERE id = ?', [order.id]);
  return attachAfterSalesIfPaid(await getOrderWithItems(db, updated));
}

export async function handleApiRoute(req, res, url, db) {
  const { pathname } = url;
  const method = req.method || 'GET';

  try {
    if (method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, {
        ok: true,
        status: 'healthy',
        storage: db.kind,
        timestamp: new Date().toISOString(),
      });
    }

    if (method === 'GET' && pathname === '/api/me') {
      const user = await getCurrentUser(db, req);
      return sendJson(res, 200, { ok: true, user });
    }

    if (method === 'POST' && pathname === '/api/auth/register') {
      const body = await readJsonBody(req);
      const username = String(body.username || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      if (username.length < 2 || username.length > 32) {
        return sendJson(res, 400, { ok: false, error: '昵称长度需在 2 到 32 个字符之间' });
      }
      if (!isValidEmail(email)) {
        return sendJson(res, 400, { ok: false, error: '请输入有效的邮箱地址' });
      }
      if (password.length < 6 || password.length > 72) {
        return sendJson(res, 400, { ok: false, error: '密码长度需在 6 到 72 位之间' });
      }

      const existing = await db.get('SELECT id FROM users WHERE email = ?', [email]);
      if (existing) {
        return sendJson(res, 409, { ok: false, error: '该邮箱已注册，请直接登录' });
      }

      const role = config.adminEmails.includes(email) ? 'admin' : 'user';
      const result = await db.run('INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)', [
        username,
        email,
        hashPassword(password),
        role,
      ]);
      const userId = Number(result.lastInsertRowid);
      const user = await db.get('SELECT id, username, email, role, created_at FROM users WHERE id = ?', [userId]);
      const signedToken = await createUserSession(db, userId);

      return sendJson(
        res,
        201,
        { ok: true, user },
        { 'Set-Cookie': createSessionCookieHeader(signedToken) }
      );
    }

    if (method === 'POST' && pathname === '/api/auth/login') {
      const body = await readJsonBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      if (!isValidEmail(email) || !password) {
        return sendJson(res, 400, { ok: false, error: '请输入邮箱和密码' });
      }

      const userRow = await db.get('SELECT * FROM users WHERE email = ?', [email]);
      if (!userRow || !verifyPassword(password, userRow.password_hash)) {
        return sendJson(res, 401, { ok: false, error: '邮箱或密码错误' });
      }

      const signedToken = await createUserSession(db, userRow.id);
      const user = {
        id: userRow.id,
        username: userRow.username,
        email: userRow.email,
        role: userRow.role,
        created_at: userRow.created_at,
      };
      return sendJson(
        res,
        200,
        { ok: true, user },
        { 'Set-Cookie': createSessionCookieHeader(signedToken) }
      );
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      await destroyUserSession(db, req);
      return sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearSessionCookieHeader() });
    }

    if (method === 'GET' && pathname === '/api/products') {
      const categorySlug = url.searchParams.get('category') || 'all';
      const query = url.searchParams.get('q') || '';
      const term = query.trim().toLowerCase().replaceAll('cluade','claude');
      const products = catalogFor(await listProducts(db,{includeInactive:true})).products.filter(p =>
        (categorySlug === 'all' || categorySlug === p.category_slug) &&
        [p.title,p.short_spec_label,p.category_name,p.summary,p.seo_keywords].join(' ').toLowerCase().includes(term));
      return sendJson(res, 200, { ok: true, categories, products });
    }

    if (method === 'POST' && pathname === '/api/orders') {
      const user = await getCurrentUser(db, req);
      const body = await readJsonBody(req);
      // Only accept the checkout schema. No account fields, free text or buyer-selected PIN.
      const allowed = ['requestId','items','contactEmail','paymentProvider'];
      if (!body || Object.keys(body).some(k=>!allowed.includes(k)) ||
          typeof body.requestId !== 'string' ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(body.requestId) ||
          (body.contactEmail !== undefined && typeof body.contactEmail !== 'string') ||
          (body.paymentProvider !== undefined && typeof body.paymentProvider !== 'string')) {
        return sendJson(res,400,{ok:false,error:'请刷新页面重新选择商品，仅填写查单邮箱'});
      }
      const rawItems = Array.isArray(body.items) ? body.items : [];
      const contactEmail = String(body.contactEmail || user?.email || '').trim().toLowerCase();
      const paymentProvider = body.paymentProvider || config.payment.defaultProvider;
      const lookupPin = String(crypto.randomInt(100000, 999999));
      const orderNo = 'AE' + crypto.createHash('sha256').update(body.requestId).digest('hex').slice(0,24).toUpperCase();

      if (rawItems.length === 0 || rawItems.length > 20) {
        return sendJson(res, 400, { ok: false, error: '请选择至少 1 件商品' });
      }
      if (contactEmail.length > 254 || !isValidEmail(contactEmail)) {
        return sendJson(res, 400, { ok: false, error: '请填写有效的接收通知邮箱' });
      }
      if (!getCheckoutProviders().some((p) => p.id === paymentProvider)) {
        return sendJson(res, 400, { ok: false, error: '所选支付方式暂不可用' });
      }

      const normalizedItems = [];
      for (const entry of rawItems) {
        const {productId,quantity,quote} = entry || {};
        if (!entry || Object.keys(entry).some(k=>!['productId','quantity','quote'].includes(k)) ||
            typeof quote !== 'string' || !Number.isSafeInteger(productId) || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 50 ||
            normalizedItems.some(item => item.productId === productId)) {
          return sendJson(res, 400, { ok: false, error: '商品数量无效（单品限购 1-50 件）' });
        }
        normalizedItems.push({ productId, quantity, quote });
      }

      const { createdOrder, paymentIntent } = await db.transaction(async (tx) => {
        if (await tx.get('SELECT 1 FROM orders WHERE order_no = ?', [orderNo])) {
          throw Object.assign(new Error('该请求已处理，请先核对已有订单'), {status:409});
        }
        const {resolve} = catalogFor(await listProducts(tx,{includeInactive:true}));
        const resolvedItems = [];
        let totalCny = 0;
        for (const reqItem of normalizedItems) {
          const product = await resolve(tx,reqItem.productId,reqItem.quote);
          if (!product) {
            throw Object.assign(new Error('商品暂不可购或报价已更新，请刷新页面核对规格和价格'), { status: 409 });
          }
          if (!product.onDemand && product.stock < reqItem.quantity) {
            throw Object.assign(new Error(`「${product.title}」暂不支持该购买数量`), { status: 409 });
          }
          const subtotal = Number((product.price_cny * reqItem.quantity).toFixed(2));
          totalCny = Number((totalCny + subtotal).toFixed(2));
          resolvedItems.push({ product, quantity: reqItem.quantity, subtotal });
        }

        for (const item of resolvedItems) {
          if (item.product.onDemand) continue;
          const result = await tx.run(
            'UPDATE products SET stock = stock - ? WHERE id = ? AND slug = ? AND is_active = 1 AND stock = ? AND stock >= ?',
            [item.quantity,item.product.id,item.product.stockSlug,item.product.stock,item.quantity]);
          if (result.changes !== 1) {
            throw Object.assign(new Error('商品状态已变化，请刷新页面'), {status:409});
          }
        }

        const orderRes = await tx.run(
          `INSERT INTO orders (
            order_no, user_id, contact_email, lookup_pin, target_account,
            payment_provider, total_cny, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
          [orderNo, user ? user.id : null, contactEmail, lookupPin, '', paymentProvider, totalCny]
        );
        const orderId = Number(orderRes.lastInsertRowid);

        for (const item of resolvedItems) {
          await tx.run(
            `INSERT INTO order_items (
              order_id, product_id, product_title, category_slug,
              delivery_type, unit_price_cny, quantity, subtotal_cny
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              orderId,
              item.product.id,
              item.product.title,
              item.product.category_slug,
              manualDelivery,
              item.product.price_cny,
              item.quantity,
              item.subtotal,
            ]
          );
        }

        const orderRow = await tx.get('SELECT * FROM orders WHERE id = ?', [orderId]);
        const intent = createPaymentIntent(orderRow, paymentProvider);
        await tx.run('UPDATE orders SET payment_trade_no = ? WHERE id = ?', [intent.tradeNo, orderId]);
        const finalOrderRow = await tx.get('SELECT * FROM orders WHERE id = ?', [orderId]);
        const items = await tx.all('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC', [orderId]);
        return { createdOrder: { ...finalOrderRow, items }, paymentIntent: intent };
      });

      return sendJson(res, 201, {
        ok: true,
        order: createdOrder,
        payment: paymentIntent,
      });
    }

    const switchChannelMatch = pathname.match(/^\/api\/orders\/([A-Za-z0-9_-]+)\/switch-channel$/);
    if (method === 'POST' && switchChannelMatch) {
      const orderNo = switchChannelMatch[1];
      const body = await readJsonBody(req);
      const user = await getCurrentUser(db, req);
      const order = await db.get('SELECT * FROM orders WHERE order_no = ?', [orderNo]);
      if (!order) return sendJson(res, 404, { ok: false, error: '未找到该订单' });

      const isOwner = user && order.user_id === user.id;
      const pinMatches = body.lookupPin && String(body.lookupPin) === order.lookup_pin;
      const emailMatches = body.contactEmail && String(body.contactEmail).trim().toLowerCase() === order.contact_email;
      if (!isOwner && !pinMatches && !emailMatches) {
        return sendJson(res, 403, { ok: false, error: '无权修改该订单支付方式' });
      }
      if (order.status !== 'pending') {
        return sendJson(res, 409, { ok: false, error: '当前订单状态不可切换收款通道' });
      }
      const nextProvider = String(body.paymentProvider || '').trim();
      if (!['wechat_qr', 'alipay_qr'].includes(nextProvider)) {
        return sendJson(res, 400, { ok: false, error: '无效的扫码渠道' });
      }
      await db.run('UPDATE orders SET payment_provider = ? WHERE id = ?', [nextProvider, order.id]);
      const updated = await getOrderWithItems(db, await db.get('SELECT * FROM orders WHERE id = ?', [order.id]));
      const paymentIntent = createPaymentIntent(updated, nextProvider);
      return sendJson(res, 200, { ok: true, order: updated, payment: paymentIntent });
    }

    const statusMatch = pathname.match(/^\/api\/orders\/([A-Za-z0-9_-]+)\/status$/);
    if (method === 'GET' && statusMatch) {
      const orderNo = statusMatch[1];
      const user = await getCurrentUser(db, req);
      const order = await db.get('SELECT * FROM orders WHERE order_no = ?', [orderNo]);
      if (!order) return sendJson(res, 404, { ok: false, error: '未找到该订单' });

      const qPin = url.searchParams.get('pin') || '';
      const qEmail = (url.searchParams.get('email') || '').trim().toLowerCase();
      const isOwner = user && order.user_id === user.id;
      const pinMatches = qPin && qPin === order.lookup_pin;
      const emailMatches = qEmail && qEmail === order.contact_email;
      if (!isOwner && !pinMatches && !emailMatches) {
        return sendJson(res, 403, { ok: false, error: '无权查询该订单状态' });
      }

      const full = attachAfterSalesIfPaid(await getOrderWithItems(db, order));
      const allowVerifyingQq = !config.qrListenerSecret;
      const isVerified = (allowVerifyingQq ? ['verifying', 'paid', 'delivered'] : ['paid', 'delivered']).includes(
        order.status
      );
      return sendJson(res, 200, {
        ok: true,
        order: full,
        afterSales: isVerified ? { qq: config.afterSalesQQ } : null,
        qrListenerEnabled: Boolean(config.qrListenerSecret),
      });
    }

    const submitPayMatch = pathname.match(/^\/api\/orders\/([A-Za-z0-9_-]+)\/submit-payment$/);
    if (method === 'POST' && submitPayMatch) {
      const orderNo = submitPayMatch[1];
      const body = await readJsonBody(req);
      const user = await getCurrentUser(db, req);
      const order = await db.get('SELECT * FROM orders WHERE order_no = ?', [orderNo]);
      if (!order) {
        return sendJson(res, 404, { ok: false, error: '未找到该订单' });
      }
      const isOwner = user && order.user_id === user.id;
      const pinMatches = body.lookupPin && String(body.lookupPin) === order.lookup_pin;
      const emailMatches = body.contactEmail && String(body.contactEmail).trim().toLowerCase() === order.contact_email;
      if (!isOwner && !pinMatches && !emailMatches) {
        return sendJson(res, 403, { ok: false, error: '无权操作该订单，请提供正确的下单邮箱或查询码' });
      }

      if (order.status === 'pending') {
        const payerNote = String(body.paymentRef || '').trim().slice(0, 80);
        const channelLabel = order.payment_provider === 'alipay_qr' ? '支付宝扫码' : '微信扫码';
        const tradeSummary = payerNote
          ? `${channelLabel} | ${payerNote}`
          : order.payment_trade_no || `${channelLabel} | 待核账`;
        await db.run(
          `UPDATE orders
           SET status = 'verifying',
               payment_trade_no = ?,
               paid_at = COALESCE(paid_at, datetime('now'))
           WHERE id = ?`,
          [tradeSummary, order.id]
        );
      }

      const updated = attachAfterSalesIfPaid(await getOrderWithItems(db, await db.get('SELECT * FROM orders WHERE id = ?', [order.id])));
      const allowVerifyingQq = !config.qrListenerSecret;
      const isVerified = (allowVerifyingQq ? ['verifying', 'paid', 'delivered'] : ['paid', 'delivered']).includes(
        updated.status
      );
      return sendJson(res, 200, {
        ok: true,
        order: updated,
        afterSales: isVerified ? { qq: config.afterSalesQQ } : null,
        qrListenerEnabled: Boolean(config.qrListenerSecret),
      });
    }

    const mockPayMatch = pathname.match(/^\/api\/orders\/([A-Za-z0-9_-]+)\/mock-pay$/);
    if (method === 'POST' && mockPayMatch) {
      if (!config.payment.enableMock) {
        return sendJson(res, 403, { ok: false, error: '已切换为真实微信扫码下单，请扫码后提交付款确认' });
      }
      const orderNo = mockPayMatch[1];
      const body = await readJsonBody(req);
      const user = await getCurrentUser(db, req);
      const order = await db.get('SELECT * FROM orders WHERE order_no = ?', [orderNo]);
      if (!order) {
        return sendJson(res, 404, { ok: false, error: '未找到该订单' });
      }
      const isOwner = user && order.user_id === user.id;
      const pinMatches = body.lookupPin && String(body.lookupPin) === order.lookup_pin;
      const emailMatches = body.contactEmail && String(body.contactEmail).trim().toLowerCase() === order.contact_email;
      if (!isOwner && !pinMatches && !emailMatches) {
        return sendJson(res, 403, { ok: false, error: '无权操作该订单，请提供正确的下单邮箱或查询码' });
      }

      const tradeNo = order.payment_trade_no || `MOCK${Date.now().toString(36).toUpperCase()}`;
      const updatedOrder = await completeOrderPayment(db, order, tradeNo);
      return sendJson(res, 200, { ok: true, order: updatedOrder });
    }

    if (method === 'GET' && pathname === '/api/orders/my') {
      const user = await requireAuth(db, req, res);
      if (!user) return;
      const rows = await db.all('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC, id DESC', [user.id]);
      const orders = (await Promise.all(rows.map((row) => getOrderWithItems(db, row)))).map(attachAfterSalesIfPaid);
      return sendJson(res, 200, { ok: true, orders });
    }

    if (method === 'POST' && pathname === '/api/orders/lookup') {
      const body = await readJsonBody(req);
      const orderNo = String(body.orderNo || '').trim().toUpperCase();
      const credential = String(body.credential || body.contactEmail || '').trim().toLowerCase();

      if (!orderNo || !credential) {
        return sendJson(res, 400, { ok: false, error: '请输入订单号以及下单邮箱（或 6 位查询码）' });
      }

      const order = await db.get('SELECT * FROM orders WHERE order_no = ?', [orderNo]);
      if (!order) {
        return sendJson(res, 404, { ok: false, error: '未查询到该订单号，请核对后重试' });
      }
      if (order.contact_email !== credential && order.lookup_pin.toLowerCase() !== credential) {
        return sendJson(res, 403, { ok: false, error: '下单邮箱或查询码与订单不匹配' });
      }

      return sendJson(res, 200, { ok: true, order: attachAfterSalesIfPaid(await getOrderWithItems(db, order)) });
    }

    if (method === 'POST' && pathname === '/api/payments/notify/qr-listener') {
      const body = await readJsonBody(req);
      const auth = verifyQrListenerRequest(body, req.headers);
      if (!auth.ok) {
        return sendJson(res, auth.status || 401, { ok: false, error: auth.reason });
      }

      const amount = Number(body.amount ?? body.price ?? 0);
      const channel = normalizeQrChannel(body.channel ?? body.type);
      const remark = String(body.remark ?? body.param ?? '').trim();
      let orderNo = String(body.orderNo || body.payId || '').trim().toUpperCase();
      if (!orderNo && remark) {
        const m = remark.match(/AE[A-Z0-9]{8,}/i);
        if (m) orderNo = m[0].toUpperCase();
      }

      if (!Number.isFinite(amount) || amount <= 0) {
        return sendJson(res, 400, { ok: false, error: '收款金额无效' });
      }

      let matchedOrder = null;
      if (orderNo) {
        const candidate = await db.get("SELECT * FROM orders WHERE order_no = ? AND status IN ('pending', 'verifying')", [
          orderNo,
        ]);
        if (candidate && Math.abs(Number(candidate.total_cny) - amount) < 0.01) {
          matchedOrder = candidate;
        }
      } else {
        const candidates = await db.all(
          `SELECT * FROM orders
           WHERE status IN ('pending', 'verifying')
             AND ABS(total_cny - ?) < 0.01
             AND created_at >= datetime('now', '-30 minutes')
           ORDER BY created_at DESC
           LIMIT 2`,
          [amount]
        );
        if (candidates.length === 1) {
          matchedOrder = candidates[0];
        } else if (candidates.length > 1) {
          return sendJson(res, 409, { ok: false, error: '存在多笔同金额待核账订单，请在收款备注中携带订单号' });
        }
      }

      if (!matchedOrder) {
        return sendJson(res, 404, { ok: false, error: '未匹配到待支付的对应金额订单' });
      }

      const tradeNo = String(body.tradeNo || `AUTO-${channel || 'QR'}-${Date.now().toString(36).toUpperCase()}`);
      const updated = await markOrderVerifiedPaid(db, matchedOrder, tradeNo, channel);
      return sendJson(res, 200, { ok: true, matched: true, order: updated });
    }

    const notifyMatch = pathname.match(/^\/api\/payments\/notify\/([a-z0-9_-]+)$/);
    if (method === 'POST' && notifyMatch) {
      const providerId = notifyMatch[1];
      const body = await readJsonBody(req);
      const verification = verifyWebhookSignature(providerId, body, req.headers);
      if (!verification.ok) {
        return sendJson(res, 400, { ok: false, error: verification.reason });
      }
      const order = await db.get('SELECT * FROM orders WHERE order_no = ?', [verification.orderNo]);
      if (!order) {
        return sendJson(res, 404, { ok: false, error: '订单不存在' });
      }
      const updated = await completeOrderPayment(db, order, verification.tradeNo);
      return sendJson(res, 200, { ok: true, order: updated });
    }

    if (method === 'GET' && pathname === '/api/admin/overview') {
      const admin = await requireAdmin(db, req, res);
      if (!admin) return;
      const revRow = await db.get("SELECT COALESCE(SUM(total_cny), 0) AS total FROM orders WHERE status IN ('paid', 'delivered')");
      const cntRow = await db.get('SELECT COUNT(*) AS cnt FROM orders');
      const pendRow = await db.get("SELECT COUNT(*) AS cnt FROM orders WHERE status IN ('verifying', 'paid')");
      const usersRow = await db.get('SELECT COUNT(*) AS cnt FROM users');
      const stats = {
        totalRevenue: Number(revRow?.total || 0),
        totalOrders: Number(cntRow?.cnt || 0),
        pendingFulfillment: Number(pendRow?.cnt || 0),
        totalUsers: Number(usersRow?.cnt || 0),
      };
      const orderRows = await db.all('SELECT * FROM orders ORDER BY created_at DESC, id DESC LIMIT 100');
      const orders = await Promise.all(orderRows.map((row) => getOrderWithItems(db, row)));
      const products = await listProducts(db);
      const syncStatus = null;
      return sendJson(res, 200, {
        ok: true,
        stats,
        orders,
        products,
        providers: PAYMENT_PROVIDERS,
        syncStatus,
      });
    }

    const confirmPaidMatch = pathname.match(/^\/api\/admin\/orders\/([A-Za-z0-9_-]+)\/confirm-paid$/);
    if (method === 'POST' && confirmPaidMatch) {
      const admin = await requireAdmin(db, req, res);
      if (!admin) return;
      const orderNo = confirmPaidMatch[1];
      const order = await db.get('SELECT * FROM orders WHERE order_no = ?', [orderNo]);
      if (!order) return sendJson(res, 404, { ok: false, error: '订单不存在' });
      const updated = await markOrderVerifiedPaid(db, order, order.payment_trade_no || `ADMIN-PAID-${Date.now()}`);
      return sendJson(res, 200, { ok: true, order: updated });
    }

    const fulfillMatch = pathname.match(/^\/api\/admin\/orders\/([A-Za-z0-9_-]+)\/fulfill$/);
    if (method === 'POST' && fulfillMatch) {
      const admin = await requireAdmin(db, req, res);
      if (!admin) return;
      const orderNo = fulfillMatch[1];
      const body = await readJsonBody(req);
      const targetStatus = String(body.status || 'delivered');
      if (!['pending', 'verifying', 'paid', 'delivered', 'refunded'].includes(targetStatus)) {
        return sendJson(res, 400, { ok: false, error: '无效的订单状态' });
      }

      const order = await db.get('SELECT * FROM orders WHERE order_no = ?', [orderNo]);
      if (!order) {
        return sendJson(res, 404, { ok: false, error: '订单不存在' });
      }

      let deliveryContent = String(body.deliveryContent ?? order.delivery_content ?? '').trim();
      const adminNote = String(body.adminNote ?? order.admin_note ?? '').trim();

      if (targetStatus === 'delivered' && !deliveryContent) {
        const items = await db.all('SELECT * FROM order_items WHERE order_id = ?', [order.id]);
        const targetInfo = order.target_account ? `\n充值目标账号: ${order.target_account}` : '';
        deliveryContent =
          `【官方确认发货回执】\n订单号: ${order.order_no}${targetInfo}\n` +
          `已交付商品: ${items.map((i) => `${i.product_title} ×${i.quantity}`).join('、')}\n` +
          `状态说明: 已核实收款并完成发货，如有疑问请联系售后 QQ：${config.afterSalesQQ}。`;
      }

      if (['pending', 'verifying'].includes(order.status) && ['paid', 'delivered'].includes(targetStatus)) {
        const items = await db.all('SELECT * FROM order_items WHERE order_id = ?', [order.id]);
        for (const item of items) {
          await db.run('UPDATE products SET sold_count = sold_count + ? WHERE id = ?', [item.quantity, item.product_id]);
        }
      }

      await db.run(
        `UPDATE orders
         SET status = ?,
             delivery_content = ?,
             admin_note = ?,
             paid_at = COALESCE(paid_at, CASE WHEN ? IN ('paid','delivered') THEN datetime('now') ELSE NULL END),
             delivered_at = CASE WHEN ? = 'delivered' THEN COALESCE(delivered_at, datetime('now')) ELSE delivered_at END
         WHERE id = ?`,
        [targetStatus, deliveryContent, adminNote, targetStatus, targetStatus, order.id]
      );

      const updated = await getOrderWithItems(db, await db.get('SELECT * FROM orders WHERE id = ?', [order.id]));
      return sendJson(res, 200, { ok: true, order: updated });
    }

    const deleteOrderMatch = pathname.match(/^\/api\/admin\/orders\/([A-Za-z0-9_-]+)$/);
    if (method === 'DELETE' && deleteOrderMatch) {
      const admin = await requireAdmin(db, req, res);
      if (!admin) return;
      const orderNo = deleteOrderMatch[1];
      const existing = await db.get('SELECT id FROM orders WHERE order_no = ?', [orderNo]);
      if (!existing) {
        return sendJson(res, 404, { ok: false, error: '订单不存在' });
      }
      await db.run('DELETE FROM orders WHERE order_no = ?', [orderNo]);
      return sendJson(res, 200, { ok: true, orderNo });
    }

    if (method === 'POST' && pathname === '/api/admin/products') {
      const admin = await requireAdmin(db, req, res);
      if (!admin) return;
      const body = await readJsonBody(req);
      const title = String(body.title || '').trim();
      const categorySlug = String(body.category_slug || '').trim();
      const priceCny = Number(body.price_cny);
      const originalPriceCny = body.original_price_cny !== undefined && body.original_price_cny !== '' ? Number(body.original_price_cny) : 0;
      const stock = body.stock;
      const deliveryType = manualDelivery;
      const shortSpecLabel = String(body.short_spec_label || title).trim();
      const badge = String(body.badge || '').trim();
      const etaText = manualEta;
      const summary = String(body.summary || title).trim();

      if (title.length < 1 || title.length > 120) {
        return sendJson(res, 400, { ok: false, error: '商品名称需在 1 到 120 个字符之间' });
      }
      const cat = await db.get('SELECT slug FROM categories WHERE slug = ?', [categorySlug]);
      if (!cat) {
        return sendJson(res, 400, { ok: false, error: '请选择有效的产品系列' });
      }
      if (!Number.isFinite(priceCny) || priceCny <= 0 || !Number.isFinite(originalPriceCny) || originalPriceCny < 0) {
        return sendJson(res, 400, { ok: false, error: '商品价格必须大于 0' });
      }
      if (!validStock(stock)) {
        return sendJson(res, 400, { ok: false, error: '库存必须为大于等于 0 的整数' });
      }

      const features = Array.isArray(body.features)
        ? body.features.map((f) => String(f).trim()).filter(Boolean)
        : String(body.featuresText || '')
            .split(/\r?\n/)
            .map((s) => s.trim())
            .filter(Boolean);

      const detailItems = String(body.detailText || '')
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      const detailSections = Array.isArray(body.detail_sections)
        ? body.detail_sections
        : detailItems.length
          ? [{ title: '商品详情与说明', items: detailItems }]
          : [{ title: '商品详情与说明', items: [summary] }];

      const rawSlug = String(body.slug || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
      const slug = rawSlug || `sku-${crypto.randomBytes(4).toString('hex')}`;
      const maxOrderRow = await db.get('SELECT COALESCE(MAX(sort_order), 0) AS m FROM products');
      const sortOrder = Number(maxOrderRow?.m || 0) + 1;

      const ins = await db.run(
        `INSERT INTO products (
          slug, category_slug, title, short_spec_label, badge, delivery_type, eta_text,
          price_cny, original_price_cny, stock, sold_count,
          summary, features_json, detail_sections_json, purchase_note, seo_keywords, sort_order, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, '', ?, ?, 1)`,
        [
          slug,
          categorySlug,
          title,
          shortSpecLabel,
          badge,
          deliveryType,
          etaText,
          priceCny,
          originalPriceCny,
          stock,
          summary,
          JSON.stringify(features),
          JSON.stringify(detailSections),
          `${title},${categorySlug}`,
          sortOrder,
        ]
      );
      const created = await db.get('SELECT * FROM products WHERE id = ?', [Number(ins.lastInsertRowid)]);
      return sendJson(res, 201, { ok: true, product: created });
    }

    const adminProductMatch = pathname.match(/^\/api\/admin\/products\/(\d+)$/);
    if (method === 'PATCH' && adminProductMatch) {
      const admin = await requireAdmin(db, req, res);
      if (!admin) return;
      const productId = Number.parseInt(adminProductMatch[1], 10);
      const body = await readJsonBody(req);
      const product = await db.get('SELECT * FROM products WHERE id = ?', [productId]);
      if (!product) {
        return sendJson(res, 404, { ok: false, error: '商品不存在' });
      }
      const categorySlug = body.category_slug !== undefined ? String(body.category_slug).trim() : product.category_slug;
      const title = body.title !== undefined ? String(body.title).trim() : product.title;
      const shortSpecLabel = body.short_spec_label !== undefined ? String(body.short_spec_label).trim() : product.short_spec_label;
      const deliveryType = body.delivery_type === manualDelivery ? manualDelivery : product.delivery_type;
      const etaText = body.delivery_type === manualDelivery ? manualEta : product.eta_text;
      const priceCny = body.price_cny !== undefined ? Number(body.price_cny) : product.price_cny;
      const originalPriceCny =
        body.original_price_cny !== undefined && body.original_price_cny !== ''
          ? Number(body.original_price_cny)
          : product.original_price_cny;
      if (product.is_active !== 1 || (body.is_active !== undefined && Number(body.is_active) !== 1) ||
          (body.expectedStock !== undefined && body.expectedStock !== product.stock)) {
        return sendJson(res, 409, { ok: false, error: '商品状态或库存已变化，请刷新后核对' });
      }
      const stock = body.stock !== undefined ? body.stock : product.stock;
      const badge = body.badge !== undefined ? String(body.badge).trim() : product.badge;
      const summary = body.summary !== undefined ? String(body.summary).trim() : product.summary;

      if (!title || title.length > 120) {
        return sendJson(res, 400, { ok: false, error: '商品名称不合法' });
      }
      if (!Number.isFinite(priceCny) || priceCny <= 0 || !validStock(stock)) {
        return sendJson(res, 400, { ok: false, error: '价格或库存数值不合法' });
      }

      let featuresJson = product.features_json;
      if (body.features !== undefined) {
        featuresJson = JSON.stringify(body.features.map((f) => String(f).trim()).filter(Boolean));
      } else if (body.featuresText !== undefined) {
        featuresJson = JSON.stringify(
          String(body.featuresText)
            .split(/\r?\n/)
            .map((s) => s.trim())
            .filter(Boolean)
        );
      }

      let detailSectionsJson = product.detail_sections_json;
      if (body.detail_sections !== undefined) {
        detailSectionsJson = JSON.stringify(body.detail_sections);
      } else if (body.detailText !== undefined) {
        const lines = String(body.detailText)
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean);
        detailSectionsJson = JSON.stringify(lines.length ? [{ title: '商品详情与说明', items: lines }] : []);
      }

      const updated = await db.run(
        `UPDATE products
         SET category_slug = ?, title = ?, short_spec_label = ?, badge = ?, delivery_type = ?,
             eta_text = ?, price_cny = ?, original_price_cny = ?, stock = ?,
             summary = ?, features_json = ?, detail_sections_json = ?
         WHERE id = ? AND slug = ? AND is_active = 1 AND stock = ?`,
        [
          categorySlug,
          title,
          shortSpecLabel,
          badge,
          deliveryType,
          etaText,
          priceCny,
          originalPriceCny,
          stock,
          summary,
          featuresJson,
          detailSectionsJson,
          productId,
          product.slug,
          product.stock,
        ]
      );
      if (updated.changes !== 1) return sendJson(res, 409, { ok:false, error:'商品已变化，请刷新后核对' });
      return sendJson(res, 200, { ok: true });
    }

    if (method === 'DELETE' && adminProductMatch) {
      const admin = await requireAdmin(db, req, res);
      if (!admin) return;
      const productId = Number.parseInt(adminProductMatch[1], 10);
      const product = await db.get('SELECT * FROM products WHERE id = ?', [productId]);
      if (!product) {
        return sendJson(res, 404, { ok: false, error: '商品不存在' });
      }
      // Manual withdrawal keeps the stable key and all history. Bulk retirement uses its own reviewed channel.
      const hidden = await db.run('UPDATE products SET is_active = 0 WHERE id = ? AND slug = ? AND is_active = 1 AND stock = ?',
        [productId, product.slug, product.stock]);
      if (hidden.changes !== 1) return sendJson(res, 409, { ok:false, error:'商品已变化，请刷新后核对' });
      return sendJson(res, 200, { ok: true });
    }

    return sendJson(res, 404, { ok: false, error: `未知接口: ${pathname}` });
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) console.error('[API Error]', err);
    return sendJson(res, status, { ok: false, error: err.message || '服务器内部错误' });
  }
}
