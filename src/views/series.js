import { escapeHtml, formatCny, safeJsonForScript } from '../utils.js';
import { config } from '../config.js';
import { getCategoryIconSvg } from './layout.js';
import { originalNotes } from './original-notes.js';

// Only the reviewed heading/list structure is formatted. No HTML or link parser.
function renderOriginalDetail(text) {
  return text.split('\n\n').map(block => {
    const [title, ...lines] = block.split('\n');
    if (!title.startsWith('### ') || !lines.length || !lines.every(line => line.startsWith('- '))) {
      return `<p>${escapeHtml(block)}</p>`;
    }
    return `<div class="original-block"><h4>${escapeHtml(title.slice(4))}</h4><ul>${
      lines.map(line => `<li>${escapeHtml(line.slice(2))}</li>`).join('')
    }</ul></div>`;
  }).join('');
}

function renderOriginalNotes(product, selected) {
  const note = originalNotes[product.slug];
  if (!note || !product.available || product.id !== note.id || product.category_slug !== note.series ||
      product.title !== note.title || product.short_spec_label !== note.spec) return '';
  const section = (field, title, render = text => `<p>${escapeHtml(text)}</p>`) => note[field]
    ? `<section data-original-field="${field}"><h3>${title}</h3>${render(note[field])}</section>` : '';
  return `
    <details class="original-notes" data-original-sku="${escapeHtml(product.slug)}"${selected ? '' : ' hidden'}>
      <summary>
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
          <path stroke-linejoin="round" d="M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1Zm0 0v14"/>
        </svg>
        <strong>原站商品说明</strong><span>仅供参考</span>
        <svg class="original-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path stroke-linecap="round" stroke-linejoin="round" d="m6 9 6 6 6-6"/>
        </svg>
      </summary>
      <div class="original-content">
        <div class="original-scope">以下为西湖原文，交付和售后条款仅适用于原站。本站由售后人工发货，核对订单只需订单号。请勿提交密码、密钥或会话凭据。</div>
        ${section('description', '商品简介')}
        ${section('highlights', '商品亮点', items => `<ul>${items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`)}
        ${section('detailMarkdown', '商品详情', renderOriginalDetail)}
        ${section('extraNote', '补充说明')}
        ${section('preOrderNotice', '购买须知')}
      </div>
    </details>`;
}

export function renderSeriesPage({ category, seriesProducts, selectedProduct, allCategories }) {
  const current = selectedProduct || seriesProducts[0];
  const isSoldOut = !current.available;
  const discount =
    current.original_price_cny > current.price_cny
      ? ((current.price_cny / current.original_price_cny) * 10).toFixed(1).replace(/\.0$/, '')
      : '';

  const otherCategories = allCategories.filter((c) => c.slug !== category.slug);

  return `
  <section class="series-workspace-section" style="--card-accent:${escapeHtml(category.accent || '#60a5fa')}">
    <div class="container">
      <div class="workspace-topbar">
        <a href="/" class="back-link">← 返回商品目录</a>
        <nav class="breadcrumbs" aria-label="面包屑导航">
          <a href="/">商店</a>
          <span>/</span>
          <a href="/item/${escapeHtml(category.slug)}">${escapeHtml(category.name)}系列</a>
          <span>/</span>
          <span id="crumbProductTitle" aria-current="page">${escapeHtml(current.title)}</span>
        </nav>
      </div>

      <div class="workspace-grid">
        <!-- Left Column: Dynamic Product Detail & Xihu-style Editorial Intro -->
        <div class="workspace-main${current.id < 0 ? ' source-copy' : ''}">
          <div class="detail-hero-card glass-card">
            <div class="detail-status-pills">
              <span class="delivery-tag tag-direct" id="wsDeliveryPill">
                售后人工发货
              </span>
              <span class="eta-pill" id="wsEtaPill">${escapeHtml(current.eta_text || '核实到账后由售后安排发货')}</span>
              ${current.badge ? `<span class="product-badge" id="wsBadgePill">${escapeHtml(current.badge)}</span>` : '<span class="product-badge" id="wsBadgePill" hidden></span>'}
            </div>

            <div class="detail-title-row">
              <span class="detail-series-icon">${getCategoryIconSvg(category.slug)}</span>
              <div>
                <div class="detail-series-kicker">${escapeHtml(category.name)}系列 · 在线选购</div>
                <h1 class="ws-product-title" id="wsProductTitle">${escapeHtml(current.title)}</h1>
              </div>
            </div>

            <p class="ws-product-summary" id="wsProductSummary">${escapeHtml(current.summary)}</p>

            <div class="ws-feature-pills" id="wsFeaturePills">${(current.features || []).map((f) =>
              `<span class="ws-feature-chip">${current.id<0 ? '' : '✓ '}${escapeHtml(f)}</span>`).join('')}</div>

            <div class="ws-meta-grid">
              <div class="ws-meta-item">
                <small>交付方式</small>
                <strong id="wsMetaDelivery">售后人工发货</strong>
              </div>
              <div class="ws-meta-item">
                <small>预计时效</small>
                <strong id="wsMetaEta">${escapeHtml(current.eta_text || '核实到账后由售后安排发货')}</strong>
              </div>
              <div class="ws-meta-item">
                <small>当前状态</small>
                <strong id="wsMetaStatus" class="${isSoldOut ? 'status-text-rose' : 'status-text-emerald'}">${current.unavailable || '可下单'}</strong>
              </div>
            </div>
          </div>

          ${seriesProducts.map(p => renderOriginalNotes(p, p.id === current.id)).join('')}

          <div class="detail-editorial-card glass-card">
            <div class="editorial-head">
              <h2>商品详情与说明</h2>
              <button type="button" class="btn-ghost btn-xs" id="toggleEditorialBtn" aria-expanded="true">收起</button>
            </div>
            <div class="editorial-body" id="wsEditorialBody">
              ${renderDetailSectionsHtml(current)}
            </div>
          </div>
        </div>

        <!-- Right Column: Sticky Spec Switcher (Checkable Products) & Purchase Box -->
        <aside class="workspace-sidebar">
          <div class="purchase-panel glass-card">
            <div class="purchase-price-header">
              <div class="price-label-row">
                <span class="price-kicker">现价</span>
                <span class="discount-pill" id="wsDiscountPill" ${discount ? '' : 'hidden'}>${discount ? `${discount}折` : ''}</span>
              </div>
              <div class="purchase-price-main">
                <strong class="ws-price-current" id="wsPriceCurrent">${formatCny(current.price_cny)}</strong>
                <span class="price-original" id="wsPriceOriginal" ${current.original_price_cny > current.price_cny ? '' : 'hidden'}>${formatCny(current.original_price_cny)}</span>
                <span class="price-unit">/ 份</span>
              </div>
              <div class="purchase-stock-line">
                <span class="${isSoldOut ? 'status-pill-soldout' : 'status-pill-inline'}" id="wsStockBadge">
                  <span class="${isSoldOut ? 'dot-rose' : 'dot-emerald'}"></span>${current.unavailable || '可下单'}
                </span>
                <span class="eta-text-muted" id="wsSidebarEta">${escapeHtml(current.eta_text || '核实到账后由售后安排发货')}</span>
              </div>
            </div>

            <div class="spec-selector-block">
              <div class="spec-selector-head">
                <strong>选择商品规格</strong>
                <span>${seriesProducts.length} 项规格</span>
              </div>
              <div class="spec-option-list" id="specOptionList" role="radiogroup" aria-label="选择${escapeHtml(category.name)}系列产品">
                ${seriesProducts
                  .map((p) => {
                    const active = p.id === current.id;
                    const pSoldOut = !p.available;
                    return `
                    <button
                      type="button"
                      class="spec-option-card ${active ? 'is-checked' : ''} ${pSoldOut ? 'is-soldout' : ''}"
                      data-spec-product-id="${p.id}"
                      data-spec-slug="${escapeHtml(p.slug)}"
                      role="radio"
                      aria-checked="${active ? 'true' : 'false'}"
                    >
                      <span class="spec-check-circle" aria-hidden="true">${active ? '✓' : ''}</span>
                      <span class="spec-option-info">
                        <span class="spec-option-title">
                          <span>${escapeHtml(p.title)}</span>
                          ${p.unavailable ? '<span class="soldout-pill">' + escapeHtml(p.unavailable) + '</span>' : ''}
                        </span>
                        <span class="spec-option-sub">
                          <span>${escapeHtml(p.short_spec_label || p.title)}</span>
                        </span>
                      </span>
                      <span class="spec-option-price">
                        ${p.original_price_cny > p.price_cny ? `<small class="price-original">${formatCny(p.original_price_cny)}</small>` : ''}
                        <strong>${formatCny(p.price_cny)}</strong>
                      </span>
                    </button>`;
                  })
                  .join('')}
              </div>
            </div>

            <div class="qty-block">
              <div class="qty-head">
                <label for="wsQtyInput">购买数量</label>
                <div class="qty-quick-chips">
                  <button type="button" class="qty-chip" ${isSoldOut ? 'disabled' : ''} data-qty-preset="1">× 1</button>
                  <button type="button" class="qty-chip" ${isSoldOut ? 'disabled' : ''} data-qty-preset="3">× 3</button>
                  <button type="button" class="qty-chip" ${isSoldOut ? 'disabled' : ''} data-qty-preset="5">× 5</button>
                  <button type="button" class="qty-chip" ${isSoldOut ? 'disabled' : ''} data-qty-preset="10">× 10</button>
                </div>
              </div>
              <div class="qty-stepper qty-stepper-full">
                <button type="button" id="wsQtyMinus" aria-label="减少数量" ${isSoldOut ? 'disabled' : ''}>−</button>
                <input type="number" id="wsQtyInput" value="1" min="1" max="50" ${isSoldOut ? 'disabled' : ''} />
                <button type="button" id="wsQtyPlus" aria-label="增加数量" ${isSoldOut ? 'disabled' : ''}>+</button>
              </div>
            </div>

            <div class="purchase-total-row">
              <span>应付总额</span>
              <strong id="wsTotalCny">${formatCny(current.price_cny)}</strong>
            </div>

            <div class="purchase-cta-stack">
              <button type="button" class="btn-primary btn-block" id="wsBuyNowBtn" data-product-id="${current.id}" ${isSoldOut ? 'disabled' : ''}>
                ${current.unavailable ? current.unavailable + ' · 暂不可下单' : '立即购买'}
              </button>
              <button type="button" class="btn-ghost copy-qq-btn" data-qq="${escapeHtml(config.afterSalesQQ)}">咨询售后 QQ ${escapeHtml(config.afterSalesQQ)}（复制）</button>
            </div>
          </div>
        </aside>
      </div>

      <div class="other-series-bar">
        <span class="other-series-label">切换其他系列：</span>
        <div class="other-series-links">
          ${otherCategories
            .map((c) => `<a href="/item/${escapeHtml(c.slug)}" class="cat-pill">${escapeHtml(c.name)}系列</a>`)
            .join('')}
        </div>
      </div>
    </div>
  </section>
  <script>window.__SERIES_WORKSPACE__ = ${safeJsonForScript({
    categorySlug: category.slug,
    selectedProductId: current.id,
    products: seriesProducts,
  })};</script>`;
}

export function renderDetailSectionsHtml(product) {
  const sections = Array.isArray(product.detail_sections) && product.detail_sections.length
    ? product.detail_sections
    : [{ title: '权益说明', items: product.features || [] }];

  return sections
    .map(
      (sec) => `
    <div class="editorial-section${sec.sourceList ? ' source-list' : ''}">
      <h3>${escapeHtml(sec.title)}</h3>
      <ul>
        ${(sec.items || []).map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
      </ul>
    </div>`
    )
    .join('');
}
