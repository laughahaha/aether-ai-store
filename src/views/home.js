import { config } from '../config.js';
import { escapeHtml, formatCny } from '../utils.js';
import { getCategoryIconSvg } from './layout.js';

function getSeriesCoverArt(cat, index) {
  const configs = {
    gemini: {
      tag: 'GOOGLE AI',
      headline: 'Gemini',
      grad: 'linear-gradient(135deg, rgba(59,130,246,0.28) 0%, rgba(139,92,246,0.22) 60%, rgba(15,23,42,0.92) 100%)',
    },
    'gemini-ultra': {
      tag:'GOOGLE AI',
      headline:'Gemini Ultra',
      grad:'linear-gradient(135deg, rgba(139,92,246,0.32), rgba(59,130,246,0.14), rgba(15,23,42,0.92))',
    },
    gpt: {
      tag: 'OPENAI',
      headline: 'GPT',
      grad: 'linear-gradient(135deg, rgba(16,185,129,0.28) 0%, rgba(6,182,212,0.18) 60%, rgba(15,23,42,0.92) 100%)',
    },
    claude: {
      tag: 'ANTHROPIC',
      headline: 'Claude',
      grad: 'linear-gradient(135deg, rgba(245,158,11,0.28) 0%, rgba(249,115,22,0.18) 60%, rgba(15,23,42,0.92) 100%)',
    },
    'group-1ca3b3ea': {
      tag: 'ACCOUNTS & PASS',
      headline: '账号',
      grad: 'linear-gradient(135deg, rgba(56,189,248,0.28) 0%, rgba(99,102,241,0.2) 60%, rgba(15,23,42,0.92) 100%)',
    },
    muse: {
      tag: 'COMPUTE TOKEN',
      headline: 'Muse',
      grad: 'linear-gradient(135deg, rgba(192,132,252,0.28) 0%, rgba(236,72,153,0.18) 60%, rgba(15,23,42,0.92) 100%)',
    },
  };
  const cfg = configs[cat.slug] || {tag:'DIGITAL', headline:cat.name, grad:configs.gemini.grad};
  return `
  <div class="series-cover" style="background:${cfg.grad}">
    <div class="series-cover-grid"></div>
    <div class="series-cover-top">
      <span class="series-cover-tag">${escapeHtml(cfg.tag)}</span>
      <span class="series-cover-index">${String(index + 1).padStart(2, '0')}</span>
    </div>
    <div class="series-cover-bottom">
      <div class="series-cover-title">${escapeHtml(cfg.headline)}</div>
    </div>
  </div>`;
}

export function renderSeriesCard(category, categoryProducts, index = 0) {
  const inStockProducts = categoryProducts.filter((p) => Number(p.stock) > 0);
  const priceSource = inStockProducts;
  const prices = priceSource.map((p) => p.price_cny);
  const minPrice = prices.length ? Math.min(...prices) : 0;
  const cheapest = priceSource.find((p) => p.price_cny === minPrice) || priceSource[0];
  const origPrice = cheapest ? cheapest.original_price_cny : 0;
  const allSoldOut = inStockProducts.length === 0;
  const modeLabel = '售后人工发货';
  const statusLabel = allSoldOut ? '暂不可购' : '可下单';
  const discountRate =
    origPrice > minPrice ? ((minPrice / origPrice) * 10).toFixed(1).replace(/\.0$/, '') : '';
  const isSingle = inStockProducts.length === 1;

  return `
  <a href="/item/${escapeHtml(category.slug)}" class="series-card glass-card" style="--card-accent:${escapeHtml(category.accent || '#60a5fa')}">
    ${getSeriesCoverArt(category, index)}
    <div class="series-card-body">
      <div class="series-title-row">
        <span class="chip-icon">${getCategoryIconSvg(category.slug)}</span>
        <h3 class="series-title">${escapeHtml(category.name)}系列</h3>
      </div>

      <div class="series-tags-row">
        <span class="delivery-tag tag-direct">${modeLabel}</span>
        <span class="${allSoldOut ? 'status-pill-soldout' : 'status-pill-inline'}"><span class="${allSoldOut ? 'dot-rose' : 'dot-emerald'}"></span>${statusLabel}</span>
        <span class="spec-count-meta">可购 ${inStockProducts.length} / ${categoryProducts.length} 项</span>
      </div>

      <div class="series-preview-pills">
        ${categoryProducts
          .map((p) => {
            return `<span class="preview-chip">${escapeHtml(p.short_spec_label || p.title)} · ${formatCny(p.price_cny)}</span>`;
          })
          .join('')}
      </div>

      <div class="series-card-footer">
        <div class="series-price-wrap">
          ${allSoldOut ? '<span class="stock-meta">暂无可购规格</span>' : `<span class="price-current">${formatCny(minPrice)}</span>
          ${origPrice > minPrice ? `<span class="price-original">${formatCny(origPrice)}</span>` : ''}
          <span class="price-unit">${isSingle ? '/ 份' : '起'}</span>
          ${discountRate ? `<span class="discount-pill">${discountRate}折</span>` : ''}`}
        </div>
        <span class="series-arrow" aria-hidden="true">→</span>
      </div>
    </div>
  </a>`;
}

export function renderProductCard(product) {
  const isSoldOut = Number(product.stock) <= 0;
  const deliveryLabel = '售后人工发货';
  const deliveryClass = 'tag-direct';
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
        <span class="stock-meta">${escapeHtml(product.unavailable || (isSoldOut ? '暂无库存' : '可下单'))}</span>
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

export function renderHomePage({ categories, products, other = [], initialQuery = '' }) {
  const independent = other.filter(p => p.stock > 0);
  const available = products.filter(p => p.stock > 0).length;
  const seriesCardsHtml = categories
    .map((cat, index) => {
      const catProducts = products.filter((p) => p.category_slug === cat.slug);
      return renderSeriesCard(cat, catProducts, index);
    })
    .join('');

  return `
  <section class="hero-section">
    <div class="container">
      <div class="hero-shell">
        <div class="hero-badge">
          <span class="pulse-dot"></span>
          <span>DIGITAL STORE · AI 订阅与数字商品</span>
        </div>
        <h1 class="hero-title">智算严选</h1>

        <div class="hero-cta-group">
          <a href="#catalog" class="btn-primary">浏览商品 →</a>
          <a href="/orders" class="btn-ghost">查询已有订单</a>
          <button type="button" class="btn-ghost copy-qq-btn" data-qq="${escapeHtml(config.afterSalesQQ)}">售后 QQ：${escapeHtml(config.afterSalesQQ)}（点击复制）</button>
        </div>

        <div class="hero-highlights">
          <span>售后 QQ 人工发货</span>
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
          <h2 class="catalog-heading">商品目录</h2>
          <p class="catalog-subheading">共 ${categories.length} 个服务系列 · ${products.length} 项规格，当前可购 ${available} 项</p>
        </div>
        <div class="catalog-meta-right">
          ${independent.length
            ? `<a href="#otherListings" class="cat-pill">本站其他在售商品 · ${independent.length} 项 ↓</a>`
            : '<span class="mono series-counter">下单前请核对规格</span>'}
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
          placeholder="搜索商品名称或规格"
          aria-label="检索具体产品"
        />
        <button type="button" class="btn-ghost btn-sm" id="clearHomeSearchBtn" hidden>返回全部系列</button>
      </div>

      <div class="series-grid" id="seriesGrid">
        ${seriesCardsHtml || '<p>暂无展示中的商品。</p>'}
      </div>

      <!-- Filtered Direct SKU Search Results (Shown only when typing search query) -->
      <div class="product-grid" id="homeSearchResultsGrid" hidden></div>
      ${independent.length ? `<aside class="other-series-bar" id="otherListings">
        <span class="other-series-label">本站其他在售商品</span>
        <div class="other-series-links">
          ${independent.map(p => `<a class="cat-pill" href="/product/${escapeHtml(p.slug)}">${escapeHtml(p.title)} · ${formatCny(p.price_cny)}</a>`).join('')}
        </div>
      </aside>` : ''}
    </div>
  </section>`;
}
