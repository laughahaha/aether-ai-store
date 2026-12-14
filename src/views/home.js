import { config } from '../config.js';
import { escapeHtml, formatCny } from '../utils.js';
import { getCategoryIconSvg } from './layout.js';

function getSeriesCoverArt(cat) {
  const configs = {
    gemini: {
      code: '01',
      tag: 'GOOGLE AI',
      headline: 'Gemini Pro / Ultra',
      sub: '活动号 · 成品号 · 直充 · 美区家庭组',
      grad: 'linear-gradient(135deg, rgba(59,130,246,0.28) 0%, rgba(139,92,246,0.22) 60%, rgba(15,23,42,0.92) 100%)',
    },
    gpt: {
      code: '02',
      tag: 'OPENAI',
      headline: 'ChatGPT Series',
      sub: 'Go · Plus · Pro 100 官方直充 / 成品',
      grad: 'linear-gradient(135deg, rgba(16,185,129,0.28) 0%, rgba(6,182,212,0.18) 60%, rgba(15,23,42,0.92) 100%)',
    },
    claude: {
      code: '03',
      tag: 'ANTHROPIC',
      headline: 'Claude Pro',
      sub: '免卡独享成品号 · 代码架构首选',
      grad: 'linear-gradient(135deg, rgba(245,158,11,0.28) 0%, rgba(249,115,22,0.18) 60%, rgba(15,23,42,0.92) 100%)',
    },
    google: {
      code: '04',
      tag: 'ACCOUNTS & PASS',
      headline: 'Google · 多邻国 · X',
      sub: '随机地区 Gmail · Super 月卡 · X 账号',
      grad: 'linear-gradient(135deg, rgba(56,189,248,0.28) 0%, rgba(99,102,241,0.2) 60%, rgba(15,23,42,0.92) 100%)',
    },
    muse: {
      code: '05',
      tag: 'COMPUTE TOKEN',
      headline: 'Muse Token',
      sub: '10亿 Token · 310亿海量算力包',
      grad: 'linear-gradient(135deg, rgba(192,132,252,0.28) 0%, rgba(236,72,153,0.18) 60%, rgba(15,23,42,0.92) 100%)',
    },
  };
  const cfg = configs[cat.slug] || configs.gemini;
  return `
  <div class="series-cover" style="background:${cfg.grad}">
    <div class="series-cover-grid"></div>
    <div class="series-cover-top">
      <span class="series-cover-tag">${escapeHtml(cfg.tag)}</span>
      <span class="series-cover-index">${escapeHtml(cfg.code)}</span>
    </div>
    <div class="series-cover-bottom">
      <div class="series-cover-title">${escapeHtml(cfg.headline)}</div>
      <div class="series-cover-sub">${escapeHtml(cfg.sub)}</div>
    </div>
  </div>`;
}

export function renderSeriesCard(category, categoryProducts) {
  const inStockProducts = categoryProducts.filter((p) => Number(p.stock) > 0);
  const priceSource = inStockProducts.length ? inStockProducts : categoryProducts;
  const prices = priceSource.map((p) => p.price_cny);
  const minPrice = prices.length ? Math.min(...prices) : 0;
  const cheapest = priceSource.find((p) => p.price_cny === minPrice) || priceSource[0];
  const origPrice = cheapest ? cheapest.original_price_cny : 0;
  const totalStock = categoryProducts.reduce((sum, p) => sum + Number(p.stock || 0), 0);
  const allSoldOut = inStockProducts.length === 0;
  const hasDirect = categoryProducts.some((p) => p.delivery_type === 'direct_recharge');
  const hasAuto = categoryProducts.some((p) => p.delivery_type === 'auto_card');
  const modeLabel = hasDirect && hasAuto ? '直充 / 现货' : hasDirect ? '官方直充' : '自动发卡';
  const statusLabel = allSoldOut ? '已售罄' : hasDirect ? '实时受理' : `现货 ${totalStock}`;
  const discountRate =
    origPrice > minPrice ? ((minPrice / origPrice) * 10).toFixed(1).replace(/\.0$/, '') : '';
  const isSingle = categoryProducts.length === 1;

  return `
  <a href="/item/${escapeHtml(category.slug)}" class="series-card glass-card" style="--card-accent:${escapeHtml(category.accent || '#60a5fa')}">
    ${getSeriesCoverArt(category)}
    <div class="series-card-body">
      <div class="series-title-row">
        <span class="chip-icon">${getCategoryIconSvg(category.slug)}</span>
        <h3 class="series-title">${escapeHtml(category.name)}系列</h3>
      </div>
      <p class="series-subtitle">${escapeHtml(category.subtitle)}</p>

      <div class="series-tags-row">
        <span class="delivery-tag ${hasDirect ? 'tag-direct' : 'tag-auto'}">${modeLabel}</span>
        <span class="${allSoldOut ? 'status-pill-soldout' : 'status-pill-inline'}"><span class="${allSoldOut ? 'dot-rose' : 'dot-emerald'}"></span>${statusLabel}</span>
        <span class="spec-count-meta">${categoryProducts.length} 规格</span>
      </div>

      <div class="series-preview-pills">
        ${categoryProducts
          .slice(0, 5)
          .map((p) => {
            const soldOut = Number(p.stock) <= 0;
            return `<span class="preview-chip ${soldOut ? 'is-soldout' : ''}">${escapeHtml(p.short_spec_label || p.title)}${soldOut ? ' · 售罄' : ''}</span>`;
          })
          .join('')}
      </div>

      <div class="series-card-footer">
        <div class="series-price-wrap">
          <span class="price-current">${formatCny(minPrice)}</span>
          ${origPrice > minPrice ? `<span class="price-original">${formatCny(origPrice)}</span>` : ''}
          <span class="price-unit">${isSingle ? '/ 份' : '起'}</span>
          ${discountRate ? `<span class="discount-pill">${discountRate}折</span>` : ''}
        </div>
        <span class="series-arrow" aria-hidden="true">→</span>
      </div>
    </div>
  </a>`;
}

export function renderProductCard(product) {
  const isDirect = product.delivery_type === 'direct_recharge';
  const isSoldOut = Number(product.stock) <= 0;
  const deliveryLabel = isDirect ? '官方直充 / 邀组' : '自动发卡 · 秒到';
  const deliveryClass = isDirect ? 'tag-direct' : 'tag-auto';
  const discount =
    product.original_price_cny > product.price_cny
      ? Math.round(((product.original_price_cny - product.price_cny) / product.original_price_cny) * 100)
      : 0;

  return `
  <article class="product-card glass-card ${isSoldOut ? 'is-soldout' : ''}" style="--card-accent:${escapeHtml(product.category_accent || '#60a5fa')}">
    <div class="product-card-top">
      <div class="product-brand-chip">
        <span class="chip-icon">${getCategoryIconSvg(product.category_slug)}</span>
        <span>${escapeHtml(product.category_name)}系列</span>
      </div>
      ${isSoldOut ? '<span class="soldout-pill">售罄</span>' : product.badge ? `<span class="product-badge">${escapeHtml(product.badge)}</span>` : ''}
    </div>

    <div class="product-card-body">
      <div class="delivery-row">
        <span class="delivery-tag ${deliveryClass}">${deliveryLabel}</span>
        ${discount > 0 ? `<span class="discount-pill">省 ${discount}%</span>` : ''}
      </div>
      <h3 class="product-title">
        <a href="/item/${escapeHtml(product.category_slug)}?sku=${escapeHtml(product.slug)}">${escapeHtml(product.title)}${isSoldOut ? '（售罄）' : ''}</a>
      </h3>
      <p class="product-summary">${escapeHtml(product.summary)}</p>
      <ul class="product-features">
        ${product.features.slice(0, 3).map((f) => `<li>${escapeHtml(f)}</li>`).join('')}
      </ul>
    </div>

    <div class="product-card-footer">
      <div class="price-block">
        <div class="price-row">
          <span class="price-current">${formatCny(product.price_cny)}</span>
          ${product.original_price_cny > product.price_cny ? `<span class="price-original">${formatCny(product.original_price_cny)}</span>` : ''}
        </div>
        <span class="stock-meta">${isSoldOut ? '已售罄' : `库存 ${product.stock} · 已售 ${product.sold_count}+`}</span>
      </div>
      <div class="card-actions">
        <a href="/item/${escapeHtml(product.category_slug)}?sku=${escapeHtml(product.slug)}" class="btn-ghost btn-sm">详情</a>
        ${
          isSoldOut
            ? '<button type="button" class="btn-primary btn-sm" disabled>已售罄</button>'
            : `<button type="button" class="btn-primary btn-sm buy-now-btn" data-product-id="${product.id}">购买</button>`
        }
      </div>
    </div>
  </article>`;
}

export function renderHomePage({ categories, products, initialQuery = '' }) {
  const seriesCardsHtml = categories
    .map((cat) => {
      const catProducts = products.filter((p) => p.category_slug === cat.slug);
      return renderSeriesCard(cat, catProducts);
    })
    .join('');

  return `
  <section class="hero-section">
    <div class="container">
      <div class="hero-shell">
        <div class="hero-badge">
          <span class="pulse-dot"></span>
          <span>DIGITAL STORE · AI 订阅个人账号直充与数字成品即时交付</span>
        </div>
        <h1 class="hero-title">智算严选</h1>

        <div class="hero-cta-group">
          <a href="#catalog" class="btn-primary">探索在售服务 →</a>
          <a href="/orders" class="btn-ghost">查询已有订单</a>
          <button type="button" class="btn-ghost copy-qq-btn" data-qq="${escapeHtml(config.afterSalesQQ)}">售后 QQ：${escapeHtml(config.afterSalesQQ)}（点击复制）</button>
        </div>

        <div class="hero-highlights">
          <span>自动 / 人工快速交付</span>
          <span class="dot-sep"></span>
          <span>独立单号实时追踪</span>
          <span class="dot-sep"></span>
          <span>售后客服 QQ：${escapeHtml(config.afterSalesQQ)}</span>
        </div>
      </div>
    </div>
  </section>

  <section class="catalog-section" id="catalog">
    <div class="container">
      <div class="catalog-head-row">
        <div>
          <h2 class="catalog-heading">在售服务</h2>
          <p class="catalog-subheading">共 ${categories.length} 个服务系列 · ${products.length} 项规格实时可购，点击卡片进入切换勾选具体产品</p>
        </div>
        <div class="catalog-meta-right">
          <span class="mono series-counter">${categories.length} SERIES · ${products.length} SKUS</span>
        </div>
      </div>

      <div class="hero-search-bar glass-card home-search-bar">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" width="18" height="18" aria-hidden="true">
          <circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5" stroke-linecap="round"/>
        </svg>
        <input
          type="search"
          id="homeQuickSearchInput"
          value="${escapeHtml(initialQuery)}"
          placeholder="快速检索具体产品：如 Gemini 活动号、GPT Pro 100、Claude、多邻国、310亿Token..."
          aria-label="检索具体产品"
        />
        <button type="button" class="btn-ghost btn-sm" id="clearHomeSearchBtn" hidden>返回 5 大系列</button>
      </div>

      <!-- Default 5 Series Cards View -->
      <div class="series-grid" id="seriesGrid">
        ${seriesCardsHtml}
      </div>

      <!-- Filtered Direct SKU Search Results (Shown only when typing search query) -->
      <div class="product-grid" id="homeSearchResultsGrid" hidden></div>
    </div>
  </section>`;
}
