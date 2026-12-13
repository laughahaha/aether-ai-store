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
import { getOrderWithItems, listCategories, listProducts } from '../db.js';
import {
  buildDemoDeliveryContent,
  createPaymentIntent,
  PAYMENT_PROVIDERS,
  verifyWebhookSignature,
} from '../payment.js';
import { generateOrderNo, isValidEmail, readJsonBody, sendJson } from '../utils.js';

function requireAuth(db, req, res) {
  const user = getCurrentUser(db, req);
  if (!user) {
    sendJson(res, 401, { ok: false, error: '请先登录您的账户' });
    return null;
  }
  return user;
}

function requireAdmin(db, req, res) {
  const user = requireAuth(db, req, res);
  if (!user) return null;
  if (user.role !== 'admin') {
    sendJson(res, 403, { ok: false, error: '需要管理员权限才能执行此操作' });
    return null;
  }
  return user;
}

function completeOrderPayment(db, order, tradeNo) {
  if (order.status !== 'pending') {
    return getOrderWithItems(db, order);
  }
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC').all(order.id);
  const allAuto = items.length > 0 && items.every((item) => item.delivery_type === 'auto_card');

  const incSold = db.prepare('UPDATE products SET sold_count = sold_count + ? WHERE id = ?');
  for (const item of items) {
    incSold.run(item.quantity, item.product_id);
  }

  if (allAuto) {
    const deliveredText = buildDemoDeliveryContent(order, items);
    db.prepare(
      `UPDATE orders
       SET status = 'delivered',
           payment_trade_no = ?,
           delivery_content = ?,
           paid_at = datetime('now'),
           delivered_at = datetime('now')
       WHERE id = ?`
    ).run(tradeNo, deliveredText, order.id);
  } else {
    db.prepare(
      `UPDATE orders
       SET status = 'paid',
           payment_trade_no = ?,
           paid_at = datetime('now')
       WHERE id = ?`
    ).run(tradeNo, order.id);
  }

  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
  return getOrderWithItems(db, updated);
}

export async function handleApiRoute(req, res, url, db) {
  const { pathname } = url;
  const method = req.method || 'GET';

  try {
    if (method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, status: 'healthy', timestamp: new Date().toISOString() });
    }

    if (method === 'GET' && pathname === '/api/me') {
      const user = getCurrentUser(db, req);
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

      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existing) {
        return sendJson(res, 409, { ok: false, error: '该邮箱已注册，请直接登录' });
      }

      const result = db
        .prepare('INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)')
        .run(username, email, hashPassword(password), 'user');
      const userId = Number(result.lastInsertRowid);
      const user = db.prepare('SELECT id, username, email, role, created_at FROM users WHERE id = ?').get(userId);
      const signedToken = createUserSession(db, userId);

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

      const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
      if (!userRow || !verifyPassword(password, userRow.password_hash)) {
        return sendJson(res, 401, { ok: false, error: '邮箱或密码错误' });
      }

      const signedToken = createUserSession(db, userRow.id);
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
      destroyUserSession(db, req);
      return sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearSessionCookieHeader() });
    }

    if (method === 'GET' && pathname === '/api/products') {
      const categorySlug = url.searchParams.get('category') || 'all';
      const query = url.searchParams.get('q') || '';
      const categories = listCategories(db);
      const products = listProducts(db, { categorySlug, query });
      return sendJson(res, 200, { ok: true, categories, products });
    }

    if (method === 'POST' && pathname === '/api/orders') {
      const user = getCurrentUser(db, req);
      const body = await readJsonBody(req);
      const rawItems = Array.isArray(body.items) ? body.items : [];
      const contactEmail = String(body.contactEmail || (user ? user.email : '')).trim().toLowerCase();
      const targetAccount = String(body.targetAccount || '').trim();
      const paymentProvider = String(body.paymentProvider || 'mock').trim();
      const rawPin = String(body.lookupPin || '').trim();
      const lookupPin = rawPin || String(crypto.randomInt(100000, 999999));

      if (rawItems.length === 0 || rawItems.length > 20) {
        return sendJson(res, 400, { ok: false, error: '请选择至少 1 件商品' });
      }
      if (!isValidEmail(contactEmail)) {
        return sendJson(res, 400, { ok: false, error: '请填写有效的接收通知邮箱' });
      }
      if (!PAYMENT_PROVIDERS.some((p) => p.id === paymentProvider)) {
        return sendJson(res, 400, { ok: false, error: '无效的支付方式' });
      }

      const normalizedItems = [];
      for (const entry of rawItems) {
        const productId = Number.parseInt(entry.productId, 10);
        const quantity = Number.parseInt(entry.quantity, 10);
        if (!Number.isInteger(productId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
          return sendJson(res, 400, { ok: false, error: '商品数量无效（单品限购 1-50 件）' });
        }
        normalizedItems.push({ productId, quantity });
      }

      let createdOrder = null;
      let paymentIntent = null;

      db.exec('BEGIN IMMEDIATE');
      try {
        const selectProduct = db.prepare('SELECT * FROM products WHERE id = ? AND is_active = 1');
        const resolvedItems = [];
        let totalCny = 0;
        let requiresTargetAccount = false;

        for (const reqItem of normalizedItems) {
          const product = selectProduct.get(reqItem.productId);
          if (!product) {
            throw Object.assign(new Error('所选商品不存在或已下架'), { status: 404 });
          }
          if (product.stock < reqItem.quantity) {
            throw Object.assign(new Error(`「${product.title}」库存不足（当前余 ${product.stock}）`), { status: 409 });
          }
          if (product.delivery_type === 'direct_recharge') {
            requiresTargetAccount = true;
          }
          const subtotal = Number((product.price_cny * reqItem.quantity).toFixed(2));
          totalCny = Number((totalCny + subtotal).toFixed(2));
          resolvedItems.push({ product, quantity: reqItem.quantity, subtotal });
        }

        if (requiresTargetAccount && targetAccount.length < 3) {
          throw Object.assign(new Error('订单包含「官方直充 / 家庭组」商品，请填写需要充值的目标账号或邮箱'), {
            status: 400,
          });
        }

        const decStock = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?');
        for (const item of resolvedItems) {
          decStock.run(item.quantity, item.product.id);
        }

        const orderNo = generateOrderNo();
        const insertOrder = db.prepare(`
          INSERT INTO orders (
            order_no, user_id, contact_email, lookup_pin, target_account,
            payment_provider, total_cny, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
        `);
        const orderRes = insertOrder.run(
          orderNo,
          user ? user.id : null,
          contactEmail,
          lookupPin,
          targetAccount,
          paymentProvider,
          totalCny
        );
        const orderId = Number(orderRes.lastInsertRowid);

        const insertItem = db.prepare(`
          INSERT INTO order_items (
            order_id, product_id, product_title, category_slug,
            delivery_type, unit_price_cny, quantity, subtotal_cny
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const item of resolvedItems) {
          insertItem.run(
            orderId,
            item.product.id,
            item.product.title,
            item.product.category_slug,
            item.product.delivery_type,
            item.product.price_cny,
            item.quantity,
            item.subtotal
          );
        }

        const orderRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
        paymentIntent = createPaymentIntent(orderRow, paymentProvider);
        db.prepare('UPDATE orders SET payment_trade_no = ? WHERE id = ?').run(paymentIntent.tradeNo, orderId);
        createdOrder = getOrderWithItems(db, db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId));

        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      return sendJson(res, 201, {
        ok: true,
        order: createdOrder,
        payment: paymentIntent,
      });
    }

    const mockPayMatch = pathname.match(/^\/api\/orders\/([A-Za-z0-9_-]+)\/mock-pay$/);
    if (method === 'POST' && mockPayMatch) {
      const orderNo = mockPayMatch[1];
      const body = await readJsonBody(req);
      const user = getCurrentUser(db, req);
      const order = db.prepare('SELECT * FROM orders WHERE order_no = ?').get(orderNo);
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
      const updatedOrder = completeOrderPayment(db, order, tradeNo);
      return sendJson(res, 200, { ok: true, order: updatedOrder });
    }

    if (method === 'GET' && pathname === '/api/orders/my') {
      const user = requireAuth(db, req, res);
      if (!user) return;
      const rows = db
        .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC, id DESC')
        .all(user.id);
      const orders = rows.map((row) => getOrderWithItems(db, row));
      return sendJson(res, 200, { ok: true, orders });
    }

    if (method === 'POST' && pathname === '/api/orders/lookup') {
      const body = await readJsonBody(req);
      const orderNo = String(body.orderNo || '').trim().toUpperCase();
      const credential = String(body.credential || body.contactEmail || '').trim().toLowerCase();

      if (!orderNo || !credential) {
        return sendJson(res, 400, { ok: false, error: '请输入订单号以及下单邮箱（或 6 位查询码）' });
      }

      const order = db.prepare('SELECT * FROM orders WHERE order_no = ?').get(orderNo);
      if (!order) {
        return sendJson(res, 404, { ok: false, error: '未查询到该订单号，请核对后重试' });
      }
      if (order.contact_email !== credential && order.lookup_pin.toLowerCase() !== credential) {
        return sendJson(res, 403, { ok: false, error: '下单邮箱或查询码与订单不匹配' });
      }

      return sendJson(res, 200, { ok: true, order: getOrderWithItems(db, order) });
    }

    const notifyMatch = pathname.match(/^\/api\/payments\/notify\/([a-z0-9_-]+)$/);
    if (method === 'POST' && notifyMatch) {
      const providerId = notifyMatch[1];
      const body = await readJsonBody(req);
      const verification = verifyWebhookSignature(providerId, body, req.headers);
      if (!verification.ok) {
        return sendJson(res, 400, { ok: false, error: verification.reason });
      }
      const order = db.prepare('SELECT * FROM orders WHERE order_no = ?').get(verification.orderNo);
      if (!order) {
        return sendJson(res, 404, { ok: false, error: '订单不存在' });
      }
      const updated = completeOrderPayment(db, order, verification.tradeNo);
      return sendJson(res, 200, { ok: true, order: updated });
    }

    if (method === 'GET' && pathname === '/api/admin/overview') {
      const admin = requireAdmin(db, req, res);
      if (!admin) return;
      const stats = {
        totalRevenue: db
          .prepare("SELECT COALESCE(SUM(total_cny), 0) AS total FROM orders WHERE status IN ('paid', 'delivered')")
          .get().total,
        totalOrders: db.prepare('SELECT COUNT(*) AS cnt FROM orders').get().cnt,
        pendingFulfillment: db.prepare("SELECT COUNT(*) AS cnt FROM orders WHERE status = 'paid'").get().cnt,
        totalUsers: db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt,
      };
      const orderRows = db
        .prepare('SELECT * FROM orders ORDER BY created_at DESC, id DESC LIMIT 100')
        .all();
      const orders = orderRows.map((row) => getOrderWithItems(db, row));
      const products = listProducts(db, { includeInactive: true });
      return sendJson(res, 200, {
        ok: true,
        stats,
        orders,
        products,
        providers: PAYMENT_PROVIDERS,
      });
    }

    const fulfillMatch = pathname.match(/^\/api\/admin\/orders\/([A-Za-z0-9_-]+)\/fulfill$/);
    if (method === 'POST' && fulfillMatch) {
      const admin = requireAdmin(db, req, res);
      if (!admin) return;
      const orderNo = fulfillMatch[1];
      const body = await readJsonBody(req);
      const targetStatus = String(body.status || 'delivered');
      if (!['pending', 'paid', 'delivered', 'refunded'].includes(targetStatus)) {
        return sendJson(res, 400, { ok: false, error: '无效的订单状态' });
      }

      const order = db.prepare('SELECT * FROM orders WHERE order_no = ?').get(orderNo);
      if (!order) {
        return sendJson(res, 404, { ok: false, error: '订单不存在' });
      }

      let deliveryContent = String(body.deliveryContent ?? order.delivery_content ?? '').trim();
      const adminNote = String(body.adminNote ?? order.admin_note ?? '').trim();

      if (targetStatus === 'delivered' && !deliveryContent) {
        const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
        const targetInfo = order.target_account ? `\n充值目标账号: ${order.target_account}` : '';
        deliveryContent =
          `【后台直充 / 交付回执】\n订单号: ${order.order_no}${targetInfo}\n` +
          `已交付商品: ${items.map((i) => `${i.product_title} ×${i.quantity}`).join('、')}\n` +
          `状态说明: 管理员已确认完成充值/发货，请登录目标账号验证权益。`;
      }

      if (order.status === 'pending' && (targetStatus === 'paid' || targetStatus === 'delivered')) {
        const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
        const incSold = db.prepare('UPDATE products SET sold_count = sold_count + ? WHERE id = ?');
        for (const item of items) incSold.run(item.quantity, item.product_id);
      }

      db.prepare(
        `UPDATE orders
         SET status = ?,
             delivery_content = ?,
             admin_note = ?,
             paid_at = COALESCE(paid_at, CASE WHEN ? IN ('paid','delivered') THEN datetime('now') ELSE NULL END),
             delivered_at = CASE WHEN ? = 'delivered' THEN COALESCE(delivered_at, datetime('now')) ELSE delivered_at END
         WHERE id = ?`
      ).run(targetStatus, deliveryContent, adminNote, targetStatus, targetStatus, order.id);

      const updated = getOrderWithItems(db, db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id));
      return sendJson(res, 200, { ok: true, order: updated });
    }

    const adminProductMatch = pathname.match(/^\/api\/admin\/products\/(\d+)$/);
    if (method === 'PATCH' && adminProductMatch) {
      const admin = requireAdmin(db, req, res);
      if (!admin) return;
      const productId = Number.parseInt(adminProductMatch[1], 10);
      const body = await readJsonBody(req);
      const product = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
      if (!product) {
        return sendJson(res, 404, { ok: false, error: '商品不存在' });
      }
      const priceCny = body.price_cny !== undefined ? Number(body.price_cny) : product.price_cny;
      const stock = body.stock !== undefined ? Number.parseInt(body.stock, 10) : product.stock;
      const isActive = body.is_active !== undefined ? (body.is_active ? 1 : 0) : product.is_active;
      const badge = body.badge !== undefined ? String(body.badge).trim() : product.badge;

      if (!Number.isFinite(priceCny) || priceCny <= 0 || !Number.isInteger(stock) || stock < 0) {
        return sendJson(res, 400, { ok: false, error: '价格或库存数值不合法' });
      }

      db.prepare('UPDATE products SET price_cny = ?, stock = ?, is_active = ?, badge = ? WHERE id = ?').run(
        priceCny,
        stock,
        isActive,
        badge,
        productId
      );
      return sendJson(res, 200, { ok: true });
    }

    return sendJson(res, 404, { ok: false, error: `未知接口: ${pathname}` });
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) console.error('[API Error]', err);
    return sendJson(res, status, { ok: false, error: err.message || '服务器内部错误' });
  }
}
