import { config } from './config.js';
import { escapeHtml, safeJsonForScript } from './utils.js';

export function buildMetaTags({
  title,
  description,
  keywords = '',
  canonicalPath = '/',
  ogType = 'website',
  noindex = false,
}) {
  const fullTitle = title.includes(config.siteName) ? title : `${title} | ${config.siteName}`;
  const canonicalUrl = `${config.siteUrl}${canonicalPath}`;
  const robots = noindex ? 'noindex, nofollow' : 'index, follow, max-snippet:-1, max-image-preview:large';

  return `
  <title>${escapeHtml(fullTitle)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  ${keywords ? `<meta name="keywords" content="${escapeHtml(keywords)}" />` : ''}
  <meta name="robots" content="${robots}" />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <meta property="og:site_name" content="${escapeHtml(config.siteName)}" />
  <meta property="og:type" content="${escapeHtml(ogType)}" />
  <meta property="og:title" content="${escapeHtml(fullTitle)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta property="og:locale" content="zh_CN" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(fullTitle)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />`.trim();
}

export function buildStoreJsonLd(products) {
  const storeSchema = {
    '@context': 'https://schema.org',
    '@type': 'Store',
    name: config.siteName,
    description: config.siteTagline,
    url: config.siteUrl,
    currenciesAccepted: 'CNY',
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'AI 会员与算力产品目录',
      itemListElement: products.map((p, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: `${config.siteUrl}/product/${p.slug}`,
        item: {
          '@type': 'Product',
          name: p.title,
          sku:p.slug,
          model:p.short_spec_label,
          description: p.summary,
          category: p.category_name,
          offers: {
            '@type': 'Offer',
            priceCurrency: 'CNY',
            price: String(p.price_cny),
            availability: offerAvailability(p),
            url: `${config.siteUrl}/product/${p.slug}`,
          },
        },
      })),
    },
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: '下单后如何联系售后？',
        acceptedAnswer: {
          '@type': 'Answer',
          text: '订单创建后会弹出售后 QQ，可从订单页再次查看。请在本站付款，售后核实到账后人工发货。',
        },
      },
      {
        '@type': 'Question',
        name: '不注册登录可以查询订单吗？',
        acceptedAnswer: {
          '@type': 'Answer',
          text: '可以。您可以注册登录后在「我的订单」查看全部记录，也可以使用订单号加下单邮箱在「订单查询」页面免登录查看订单状态和交付进度。',
        },
      },
      {
        '@type': 'Question',
        name: '下单后如何发货？',
        acceptedAnswer: {
          '@type': 'Answer',
          text: '请先核对额度。下单后联系售后，核实到账后由人工安排交付。',
        },
      },
    ],
  };

  return `<script type="application/ld+json">${safeJsonForScript([storeSchema, faqSchema])}</script>`;
}

export function buildProductJsonLd(product) {
  const schema = [
    {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.title,
      description: product.summary,
      category: product.category_name,
      sku: product.slug,
      model:product.short_spec_label,
      brand: {
        '@type': 'Brand',
        name: product.category_name,
      },
      offers: {
        '@type': 'Offer',
        priceCurrency: 'CNY',
        price: String(product.price_cny),
        availability: offerAvailability(product),
        url: `${config.siteUrl}/product/${product.slug}`,
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: '首页', item: config.siteUrl },
        {
          '@type': 'ListItem',
          position: 2,
          name: `${product.category_name} 系列`,
          item: `${config.siteUrl}/category/${product.category_slug}`,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: product.title,
          item: `${config.siteUrl}/product/${product.slug}`,
        },
      ],
    },
  ];
  return `<script type="application/ld+json">${safeJsonForScript(schema)}</script>`;
}

function offerAvailability(product) {
  if (product.review_hold || product.stock === null) return 'https://schema.org/OutOfStock';
  return product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock';
}

export function generateSitemapXml(categories, products) {
  categories = categories.filter(c => products.some(p => p.category_slug === c.slug));
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    { loc: `${config.siteUrl}/`, changefreq: 'daily', priority: '1.0' },
    { loc: `${config.siteUrl}/orders`, changefreq: 'weekly', priority: '0.6' },
    ...categories.map((c) => ({
      loc: `${config.siteUrl}/item/${c.slug}`,
      changefreq: 'daily',
      priority: '0.9',
    })),
    ...categories.map((c) => ({
      loc: `${config.siteUrl}/category/${c.slug}`,
      changefreq: 'daily',
      priority: '0.85',
    })),
    ...products.map((p) => ({
      loc: `${config.siteUrl}/product/${p.slug}`,
      changefreq: 'daily',
      priority: '0.85',
    })),
  ];

  const items = urls
    .map(
      (u) => `  <url>
    <loc>${escapeHtml(u.loc)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${items}
</urlset>`;
}

export function generateRobotsTxt() {
  return `User-agent: *
Allow: /
Disallow: /admin
Disallow: /api/

Sitemap: ${config.siteUrl}/sitemap.xml
`;
}
