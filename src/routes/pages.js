import { getCurrentUser } from '../auth.js';
import { config } from '../config.js';
import { getOrderWithItems, listCategories, listProducts } from '../db.js';
import { getCheckoutProviders, PAYMENT_PROVIDERS } from '../payment.js';
import { buildMetaTags, buildProductJsonLd, buildStoreJsonLd } from '../seo.js';
import { sendHtml } from '../utils.js';
import { renderAdminPage } from '../views/admin.js';
import { renderAuthPage } from '../views/auth.js';
import { renderHomePage } from '../views/home.js';
import { renderLayout } from '../views/layout.js';
import { renderOrdersPage } from '../views/orders.js';
import { renderSeriesPage } from '../views/series.js';
import { adminView } from '../catalog-admin.js';
import { catalogFor, categories as releaseCategories } from '../catalog.js';
import { catalogVersion as currentVersion } from '../catalog-updates.js';

// List and session lookups do not depend on each other. Never cache either result.
function forSearch({id, slug, title, category_slug, category_name, category_accent, summary,
  seo_keywords, short_spec_label, available, price_cny, original_price_cny, badge, review_hold, unavailable, quote}) {
  return {id, slug, title, category_slug, category_name, category_accent, summary,
    seo_keywords, short_spec_label, available, price_cny, original_price_cny, badge, review_hold, unavailable, quote};
}

export async function handlePageRoute(req, res, url, db) {
  const { pathname } = url;
  const catalogVersion = currentVersion;
  const catalogPage = pathname === '/' || /^\/(item|category|product)\/[a-z0-9_-]+$/.test(pathname);
  const [user, listing] = await Promise.all([
    getCurrentUser(db, req),
    catalogPage ? listProducts(db,{includeInactive:true}).then(catalogFor) : null,
  ]);
  const publicProducts = listing?.products || [];
  const categories = listing ? releaseCategories.filter(c=>publicProducts.some(p=>p.category_slug===c.slug)) : releaseCategories;

  if (pathname === '/') {
    const query = url.searchParams.get('q') || '';
    const metaTags = buildMetaTags({
      title: 'AetherAI 智算严选 - AI 订阅与数字商品',
      description:
        '查看 AI 订阅与算力服务的商品规格和当前可购状态，支持售后 QQ 人工发货及独立订单追踪。',
      keywords: categories.map(c => c.name).join(','),
      canonicalPath: '/',
    });
    const html = renderLayout({
      metaTags,
      jsonLd: buildStoreJsonLd(listing.all),
      user,
      activeNav: 'home',
      categories,
      bootData: {
        products: listing.all.map(forSearch),
        providers: getCheckoutProviders(),
        wechatQrImage: config.wechatQrImage,
        alipayQrImage: config.alipayQrImage,
        qrListenerEnabled: Boolean(config.qrListenerSecret),
      },
      content: renderHomePage({ categories, products: publicProducts, other:listing.other, initialQuery: query }),
    });
    return sendHtml(res, 200, html);
  }

  const seriesMatch = pathname.match(/^\/(?:item|category)\/([a-z0-9_-]+)$/);
  if (seriesMatch) {
    const catSlug = seriesMatch[1];
    const requestedSku = url.searchParams.get('sku');
    const prior = listing.aliases.get(requestedSku) || listing.other.find(p => p.slug === requestedSku);
    if (prior && (prior.category_slug === catSlug || (catSlug === 'google' && prior.category_slug === 'group-1ca3b3ea'))) {
      res.writeHead(302, {Location:'/product/' + encodeURIComponent(prior.slug), 'Cache-Control':'no-store'});
      return res.end();
    }
    const cat = categories.find((c) => c.slug === catSlug);
    if (!cat) {
      return sendNotFound(res, user, categories);
    }
    const seriesProducts = publicProducts.filter((p) => p.category_slug === catSlug);
    if (!seriesProducts.length) return sendNotFound(res, user, categories);
    const selectedProduct = requestedSku !== null
      ? seriesProducts.find(p => p.slug === requestedSku)
      : seriesProducts[0];
    if (!selectedProduct) return sendNotFound(res, user, categories);

    const metaTags = buildMetaTags({
      title: `${cat.name}系列 - ${selectedProduct ? selectedProduct.title : '在线选购'}`,
      description: `${cat.name}系列共 ${seriesProducts.length} 项规格，可查看购买条件、价格与当前可购状态。`,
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
        products: seriesProducts.map(forSearch),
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
        catalogVersion,
      }),
    });
    return sendHtml(res, 200, html);
  }

  const productMatch = pathname.match(/^\/product\/([a-z0-9_-]+)$/);
  if (productMatch) {
    const slug = productMatch[1];
    const product = publicProducts.find(row => row.slug === slug) || listing.aliases.get(slug)
      || listing.other.find(row => row.slug === slug);
    if (!product) {
      return sendNotFound(res, user, categories);
    }
    const separate = listing.other.includes(product);
    const cat = separate
      ? {name:product.category_name,slug:product.category_slug,accent:product.category_accent}
      : categories.find((c) => c.slug === product.category_slug);
    const seriesProducts = separate ? [product] : publicProducts.filter((p) => p.category_slug === product.category_slug);

    const metaTags = buildMetaTags({
      title: `${product.title} · ${product.short_spec_label} - ￥${product.price_cny}`,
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
        products: seriesProducts.map(forSearch),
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
        catalogVersion,
      }),
    });
    return sendHtml(res, 200, html);
  }

  if (pathname === '/orders') {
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
        products: publicProducts.map(forSearch),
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
    const redirect = url.searchParams.get('redirect') || '/';
    const redirectTo = /^\/(?![\/\\])[^\\\s]*$/.test(redirect) ? redirect : '/';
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
      content: renderAuthPage({ user, redirectTo }),
    });
    return sendHtml(res, 200, html);
  }

  if (pathname === '/admin') {
    let allProducts = [], localCategories = [];
    const activeTab = url.searchParams.get('tab') === 'products' ? 'products' : 'orders';
    let stats = { totalRevenue: 0, totalOrders: 0, pendingFulfillment: 0, totalUsers: 0 };
    let orders = [];
    if (user && user.role === 'admin') {
      const [catalog, local, totals, rows] = await Promise.all([
        listProducts(db,{includeInactive:true}).then(adminView),listCategories(db),
        db.get(`SELECT COALESCE(SUM(CASE WHEN status IN ('paid','delivered') THEN total_cny ELSE 0 END),0) AS totalRevenue,
          COUNT(*) AS totalOrders, COUNT(CASE WHEN status IN ('verifying','paid') THEN 1 END) AS pendingFulfillment,
          (SELECT COUNT(*) FROM users) AS totalUsers FROM orders`),
        db.all('SELECT * FROM orders ORDER BY created_at DESC, id DESC LIMIT 100')
      ]);
      stats = {...totals,...catalog.stats};
      allProducts = catalog.products;
      localCategories = local;
      const items = rows.length ? await db.all(
        'SELECT * FROM order_items WHERE order_id IN (' + rows.map(() => '?').join(',') + ') ORDER BY id',
        rows.map(row=>row.id)) : [];
      orders = rows.map(row=>({...row,items:items.filter(i=>i.order_id===row.id)}));
    }
    const metaTags = buildMetaTags({
      title: '商家管理后台',
      description: '订单发货、商品管理与支付通道配置后台。',
      canonicalPath: '/admin',
      noindex: true,
    });
    const html = renderLayout({
      metaTags,
      user,
      activeNav: 'admin',
      categories,
      bootData: {
        products: publicProducts.map(forSearch),
        providers: getCheckoutProviders(),
        wechatQrImage: config.wechatQrImage,
        alipayQrImage: config.alipayQrImage,
        qrListenerEnabled: Boolean(config.qrListenerSecret),
      },
      content: renderAdminPage({ user, stats, orders, products: allProducts, categories, localCategories, providers: PAYMENT_PROVIDERS, activeTab }),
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
