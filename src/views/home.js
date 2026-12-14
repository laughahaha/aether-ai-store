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
  const prices = categoryProducts.map((p) => p.price_cny);
  const minPrice = prices.length ? Math.min(...prices) : 0;
  const cheapest = categoryProducts.find((p) => p.price_cny === minPrice) || categoryProducts[0];
  const origPrice = cheapest ? cheapest.original_price_cny : 0;
  const totalStock = categoryProducts.reduce((sum, p) => sum + Number(p.stock || 0), 0);
  const hasDirect = categoryProducts.some((p) => p.delivery_type === 'direct_recharge');
  const hasAuto = categoryProducts.some((p) => p.delivery_type === 'auto_card');
  const modeLabel = hasDirect && hasAuto ? '直充 / 现货' : hasDirect ? '官方直充' : '自动发卡';
  const statusLabel = hasDirect ? '实时受理' : `现货 ${totalStock}`;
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
        <span class="status-pill-inline"><span class="dot-emerald"></span>${statusLabel}</span>
        <span class="spec-count-meta">${categoryProducts.length} 规格</span>
      </div>

      <div class="series-preview-pills">
        ${categoryProducts
          .slice(0, 4)
          .map((p) => `<span class="preview-chip">${escapeHtml(p.short_spec_label || p.title)}</span>`)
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
  const deliveryLabel = isDirect ? '官方直充 / 邀组' : '自动发卡 · 秒到';
  const deliveryClass = isDirect ? 'tag-direct' : 'tag-auto';
  const discount =
    product.original_price_cny > product.price_cny
      ? Math.round(((product.original_price_cny - product.price_cny) / product.original_price_cny) * 100)
      : 0;

  return `
  <article class="product-card glass-card" style="--card-accent:${escapeHtml(product.category_accent || '#60a5fa')}">
    <div class="product-card-top">
      <div class="product-brand-chip">
        <span class="chip-icon">${getCategoryIconSvg(product.category_slug)}</span>
        <span>${escapeHtml(product.category_name)}系列</span>
      </div>
      ${product.badge ? `<span class="product-badge">${escapeHtml(product.badge)}</span>` : ''}
    </div>

    <div class="product-card-body">
      <div class="delivery-row">
        <span class="delivery-tag ${deliveryClass}">${deliveryLabel}</span>
        ${discount > 0 ? `<span class="discount-pill">省 ${discount}%</span>` : ''}
      </div>
      <h3 class="product-title">
        <a href="/item/${escapeHtml(product.category_slug)}?sku=${escapeHtml(product.slug)}">${escapeHtml(product.title)}</a>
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
        <span class="stock-meta">库存 ${product.stock} · 已售 ${product.sold_count}+</span>
      </div>
      <div class="card-actions">
        <a href="/item/${escapeHtml(product.category_slug)}?sku=${escapeHtml(product.slug)}" class="btn-ghost btn-sm">详情</a>
        <button type="button" class="btn-primary btn-sm buy-now-btn" data-product-id="${product.id}">购买</button>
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
        <h1 class="hero-title">精选自动化数字交付与 AI 账号直充</h1>
        <p class="hero-subtitle">
          首页展开即览 5 大核心在售服务系列（Gemini、GPT、Claude、谷歌、Muse），点击任意系列即可切换勾选不同规格并查看详细权益说明。
        </p>

        <div class="hero-cta-group">
          <a href="#catalog" class="btn-primary">探索在售服务 →</a>
          <a href="/orders" class="btn-ghost">查询已有订单</a>
        </div>

        <div class="hero-highlights">
          <span>自动交付</span>
          <span class="dot-sep"></span>
          <span>凭据加密</span>
          <span class="dot-sep"></span>
          <span>独立单号实时追踪</span>
          <span class="dot-sep"></span>
          <span>支持 50 份批量下单</span>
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
  </section>

  <section class="value-section">
    <div class="container">
      <div class="section-head">
        <span class="section-eyebrow">DELIVERY ARCHITECTURE</span>
        <h2>从下单到交付，每一步都清晰可控</h2>
      </div>
      <div class="value-grid value-grid-4">
        <div class="value-card glass-card">
          <div class="value-icon">01</div>
          <h3>全自动即时履约</h3>
          <p>成品卡密、谷歌邮箱、多邻国与 Muse Token 付款秒发，账号直充后台实时受理调度。</p>
        </div>
        <div class="value-card glass-card">
          <div class="value-icon">02</div>
          <h3>凭据与隐私保护</h3>
          <p>采用 HMAC 签名会话与独立查单安全码，直充目标账号专单专用，避免隐私泄露。</p>
        </div>
        <div class="value-card glass-card">
          <div class="value-icon">03</div>
          <h3>独立单号实时追踪</h3>
          <p>每笔订单生成独立订单号与安全查询码，支持注册账号同步与免登录随时提取历史记录。</p>
        </div>
        <div class="value-card glass-card">
          <div class="value-icon">04</div>
          <h3>批量与多规格切换</h3>
          <p>单笔最高支持 50 份批量采购，系列页内可一键切换对比各规格价格、时效与账号要求。</p>
        </div>
      </div>
    </div>
  </section>

  <section class="faq-section">
    <div class="container">
      <div class="section-head">
        <span class="section-eyebrow">FAQ &amp; GUIDE</span>
        <h2>下单前必读与常见问题</h2>
      </div>
      <div class="faq-grid">
        <details class="faq-item glass-card" open>
          <summary>如何在页面中切换和勾选具体产品？</summary>
          <p>在首页「在售服务」点击任意系列卡片（如 <strong>Gemini系列</strong> 或 <strong>GPT系列</strong>）进入后，右侧提供全部规格的勾选切换列表，选中不同规格时左侧会自动同步该产品的专属权益、账号要求与质保说明。</p>
        </details>
        <details class="faq-item glass-card">
          <summary>成品号、活动号与官方直充有什么区别？</summary>
          <p><strong>成品号 / 活动号</strong>付款后自动发卡密（含账号密码），即登即用；<strong>官方直充 / 家庭组</strong>则是开通到您本人提供的邮箱账号上，100% 保留原有历史对话与云盘文件。</p>
        </details>
        <details class="faq-item glass-card">
          <summary>不注册登录可以购买和查询订单吗？</summary>
          <p>可以。未登录也可以直接下单并获得订单号与 6 位查询码，随时在「订单查询」页面凭订单号 + 邮箱提取卡密；注册登录后更可自动同步名下全部历史订单。</p>
        </details>
        <details class="faq-item glass-card">
          <summary>Google 邮箱与 Muse Token 登录后需要注意什么？</summary>
          <p>Google 邮箱建议首登后先使用常用节点设备养号 7 天再修改全部安全信息；Muse Token 建议配合干净海外节点与浏览器无痕模式激活使用。</p>
        </details>
      </div>
    </div>
  </section>`;
}
