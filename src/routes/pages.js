import { getCurrentUser } from '../auth.js';
import { config } from '../config.js';
import { getProductBySlug, getOrderWithItems, listCategories, listProducts } from '../db.js';
import { getCheckoutProviders, PAYMENT_PROVIDERS } from '../payment.js';
import { buildMetaTags, buildProductJsonLd, buildStoreJsonLd } from '../seo.js';
import { sendHtml } from '../utils.js';
import { renderAdminPage } from '../views/admin.js';
import { renderAuthPage } from '../views/auth.js';
import { renderHomePage } from '../views/home.js';
import { renderLayout } from '../views/layout.js';
import { renderOrdersPage } from '../views/orders.js';
import { renderSeriesPage } from '../views/series.js';
import { getXihuSyncStatus } from '../xihu-sync.js';

export async function handlePageRoute(req, res, url, db) {
  const { pathname } = url;
  const user = await getCurrentUser(db, req);
  const categories = await listCategories(db);

  if (pathname === '/') {
    const query = url.searchParams.get('q') || '';
    const allProducts = await listProducts(db);
    const metaTags = buildMetaTags({
      title: 'AetherAI 智算严选 - GPT / Gemini / Claude / 谷歌 / Muse 在售服务商店',
      description:
        `精选 Gemini系列、GPT系列、Claude系列、谷歌系列与 Muse系列 ${allProducts.length} 款 AI 订阅与算力 Token 服务。支持规格切换对比、自动发卡秒到、官方直充及独立订单追踪。`,
      keywords:
        'Gemini Pro 购买,ChatGPT Plus 官方直充,GPT Pro 100,Claude Pro 成品号,Google 邮箱购买,多邻国Super月卡,Muse Token,AI 会员代充',
      canonicalPath: '/',
    });
    const html = renderLayout({
      metaTags,
      jsonLd: buildStoreJsonLd(allProducts),
      user,
      activeNav: 'home',
      categories,
      bootData: {
        products: allProducts,
        providers: getCheckoutProviders(),
        wechatQrImage: config.wechatQrImage,
        alipayQrImage: config.alipayQrImage,
        qrListenerEnabled: Boolean(config.qrListenerSecret),
      },
      content: renderHomePage({ categories, products: allProducts, initialQuery: query }),
    });
    return sendHtml(res, 200, html);
  }

  const seriesMatch = pathname.match(/^\/(?:item|category)\/([a-z0-9_-]+)$/);
  if (seriesMatch) {
    const catSlug = seriesMatch[1];
    const cat = categories.find((c) => c.slug === catSlug);
    if (!cat) {
      return sendNotFound(res, user, categories);
    }
    const allProducts = await listProducts(db);
    const seriesProducts = allProducts.filter((p) => p.category_slug === catSlug);
    const requestedSku = url.searchParams.get('sku');
    const selectedProduct =
      (requestedSku && seriesProducts.find((p) => p.slug === requestedSku)) ||
      seriesProducts.find((p) => Number(p.stock) > 0) ||
      seriesProducts[0];

    const metaTags = buildMetaTags({
      title: `${cat.name}系列 - ${selectedProduct ? selectedProduct.title : '在线选购'}`,
      description: `${cat.subtitle}。共 ${seriesProducts.length} 款规格可切换勾选，查看详细权益、交付方式与实时报价。`,
      keywords: `${cat.name}系列,${seriesProducts.map((p) => p.title).join(',')}`,
      canonicalPath: `/item/${cat.slug}`,
    });
    const html = renderLayout({
      metaTags,
      jsonLd: buildStoreJsonLd(seriesProducts),
      user,
      activeNav: cat.slug,
      categories,
      bootData: {
        products: allProducts,
        providers: getCheckoutProviders(),
        activeCategory: cat.slug,
        wechatQrImage: config.wechatQrImage,
        alipayQrImage: config.alipayQrImage,
        qrListenerEnabled: Boolean(config.qrListenerSecret),
      },
      content: renderSeriesPage({
        category: cat,
        seriesProducts,
        selectedProduct,
        allCategories: categories,
      }),
    });
    return sendHtml(res, 200, html);
  }

  const productMatch = pathname.match(/^\/product\/([a-z0-9_-]+)$/);
  if (productMatch) {
    const slug = productMatch[1];
    const product = await getProductBySlug(db, slug);
    if (!product) {
      return sendNotFound(res, user, categories);
    }
    const cat = categories.find((c) => c.slug === product.category_slug);
    const allProducts = await listProducts(db);
    const seriesProducts = allProducts.filter((p) => p.category_slug === product.category_slug);

    const metaTags = buildMetaTags({
      title: `${product.title} - ￥${product.price_cny}`,
      description: product.summary,
      keywords: product.seo_keywords,
      canonicalPath: `/product/${product.slug}`,
      ogType: 'product',
    });
    const html = renderLayout({
      metaTags,
      jsonLd: buildProductJsonLd(product),
      user,
      activeNav: product.category_slug,
      categories,
      bootData: {
        products: allProducts,
        providers: getCheckoutProviders(),
        activeCategory: product.category_slug,
        wechatQrImage: config.wechatQrImage,
        alipayQrImage: config.alipayQrImage,
        qrListenerEnabled: Boolean(config.qrListenerSecret),
      },
      content: renderSeriesPage({
        category: cat,
        seriesProducts,
        selectedProduct: product,
        allCategories: categories,
      }),
    });
    return sendHtml(res, 200, html);
  }

  if (pathname === '/orders') {
    const allProducts = await listProducts(db);
    const initialOrderNo = url.searchParams.get('orderNo') || '';
    let myOrders = [];
    if (user) {
      const rows = await db.all('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC, id DESC', [user.id]);
      myOrders = await Promise.all(rows.map((o) => getOrderWithItems(db, o)));
    }
    const metaTags = buildMetaTags({
      title: '订单查询与交付中心',
      description: '输入订单号与下单邮箱即可免登录查询 AI 会员或 Muse Token 订单状态与卡密凭证，已登录用户自动同步历史订单。',
      canonicalPath: '/orders',
    });
    const html = renderLayout({
      metaTags,
      user,
      activeNav: 'orders',
      categories,
      bootData: {
        products: allProducts,
        providers: getCheckoutProviders(),
        wechatQrImage: config.wechatQrImage,
        alipayQrImage: config.alipayQrImage,
        qrListenerEnabled: Boolean(config.qrListenerSecret),
      },
      content: renderOrdersPage({ user, myOrders, initialOrderNo }),
    });
    return sendHtml(res, 200, html);
  }

  if (pathname === '/auth') {
    const redirectTo = url.searchParams.get('redirect') || '/';
    const allProducts = await listProducts(db);
    const metaTags = buildMetaTags({
      title: '用户登录与注册',
      description: '登录或注册 AetherAI 智算严选账户，统一管理您的 Gemini、GPT、Claude、谷歌与 Muse 订单。',
      canonicalPath: '/auth',
      noindex: true,
    });
    const html = renderLayout({
      metaTags,
      user,
      activeNav: 'auth',
      categories,
      bootData: {
        products: allProducts,
        providers: getCheckoutProviders(),
        wechatQrImage: config.wechatQrImage,
        alipayQrImage: config.alipayQrImage,
        qrListenerEnabled: Boolean(config.qrListenerSecret),
      },
      content: renderAuthPage({ user, redirectTo }),
    });
    return sendHtml(res, 200, html);
  }

  if (pathname === '/admin') {
    const allProducts = await listProducts(db);
    const activeTab = url.searchParams.get('tab') === 'products' ? 'products' : 'orders';
    let stats = { totalRevenue: 0, totalOrders: 0, pendingFulfillment: 0, totalUsers: 0 };
    let orders = [];
    if (user && user.role === 'admin') {
      const revRow = await db.get("SELECT COALESCE(SUM(total_cny), 0) AS total FROM orders WHERE status IN ('paid', 'delivered')");
      const cntRow = await db.get('SELECT COUNT(*) AS cnt FROM orders');
      const pendRow = await db.get("SELECT COUNT(*) AS cnt FROM orders WHERE status IN ('verifying', 'paid')");
      const usersRow = await db.get('SELECT COUNT(*) AS cnt FROM users');
      stats = {
        totalRevenue: Number(revRow?.total || 0),
        totalOrders: Number(cntRow?.cnt || 0),
        pendingFulfillment: Number(pendRow?.cnt || 0),
        totalUsers: Number(usersRow?.cnt || 0),
      };
      const orderRows = await db.all('SELECT * FROM orders ORDER BY created_at DESC, id DESC LIMIT 100');
      orders = await Promise.all(orderRows.map((o) => getOrderWithItems(db, o)));
    }
    const syncStatus = user && user.role === 'admin' ? await getXihuSyncStatus(db) : null;
    const metaTags = buildMetaTags({
      title: '商家管理后台',
      description: '订单发货、库存管理与支付通道配置后台。',
      canonicalPath: '/admin',
      noindex: true,
    });
    const html = renderLayout({
      metaTags,
      user,
      activeNav: 'admin',
      categories,
      bootData: {
        products: allProducts,
        providers: getCheckoutProviders(),
        wechatQrImage: config.wechatQrImage,
        alipayQrImage: config.alipayQrImage,
        qrListenerEnabled: Boolean(config.qrListenerSecret),
      },
      content: renderAdminPage({ user, stats, orders, products: allProducts, categories, providers: PAYMENT_PROVIDERS, syncStatus, activeTab }),
    });
    return sendHtml(res, 200, html);
  }

  return sendNotFound(res, user, categories);
}

function sendNotFound(res, user, categories) {
  const metaTags = buildMetaTags({
    title: '页面未找到 (404)',
    description: '您访问的页面不存在，请返回首页选购 AI 产品。',
    canonicalPath: '/404',
    noindex: true,
  });
  const html = renderLayout({
    metaTags,
    user,
    activeNav: '',
    categories,
    content: `
      <section class="auth-page-section">
        <div class="container">
          <div class="auth-card glass-card">
            <span class="section-eyebrow">404 NOT FOUND</span>
            <h1>页面未找到</h1>
            <p class="auth-sub">您请求的商品或页面可能已移动，请返回首页继续浏览。</p>
            <a href="/" class="btn-primary">返回首页</a>
          </div>
        </div>
      </section>`,
  });
  return sendHtml(res, 404, html);
}
