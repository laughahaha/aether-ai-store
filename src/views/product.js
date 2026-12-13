import { escapeHtml, formatCny } from '../utils.js';
import { renderProductCard } from './home.js';
import { getCategoryIconSvg } from './layout.js';

export function renderProductDetailPage({ product, relatedProducts }) {
  const isDirect = product.delivery_type === 'direct_recharge';
  const deliveryBadge = isDirect ? '官方直充 / 家庭组邀约' : '自动发卡 · 支付秒提';

  return `
  <section class="product-detail-section">
    <div class="container">
      <nav class="breadcrumbs" aria-label="面包屑导航">
        <a href="/">首页</a>
        <span>/</span>
        <a href="/category/${escapeHtml(product.category_slug)}">${escapeHtml(product.category_name)} 系列</a>
        <span>/</span>
        <span aria-current="page">${escapeHtml(product.title)}</span>
      </nav>

      <div class="detail-grid">
        <div class="detail-visual glass-card" style="--card-accent:${escapeHtml(product.category_accent || '#60a5fa')}">
          <div class="detail-glow"></div>
          <div class="detail-brand-hero">
            <div class="detail-icon-box">${getCategoryIconSvg(product.category_slug)}</div>
            <span class="detail-cat-label">${escapeHtml(product.category_name)} OFFICIAL SERIES</span>
            ${product.badge ? `<span class="product-badge">${escapeHtml(product.badge)}</span>` : ''}
          </div>
          <div class="detail-specs-mini">
            <div>
              <small>交付模式</small>
              <strong>${deliveryBadge}</strong>
            </div>
            <div>
              <small>当前库存</small>
              <strong>${product.stock} 份现货</strong>
            </div>
            <div>
              <small>累计成交</small>
              <strong>${product.sold_count}+ 笔</strong>
            </div>
          </div>
        </div>

        <div class="detail-info glass-card">
          <div class="delivery-row">
            <span class="delivery-tag ${isDirect ? 'tag-direct' : 'tag-auto'}">${deliveryBadge}</span>
            <span class="sku-tag">SKU: ${escapeHtml(product.slug.toUpperCase())}</span>
          </div>

          <h1 class="detail-title">${escapeHtml(product.title)}</h1>
          <p class="detail-summary">${escapeHtml(product.summary)}</p>

          <div class="detail-price-box">
            <span class="detail-price">${formatCny(product.price_cny)}</span>
            ${product.original_price_cny > product.price_cny ? `<span class="price-original">${formatCny(product.original_price_cny)}</span>` : ''}
            <span class="price-note">人民币标价 · 无隐藏手续费</span>
          </div>

          <div class="detail-features">
            <h3>权益与交付说明</h3>
            <ul>
              ${product.features.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}
            </ul>
          </div>

          <div class="detail-purchase-box">
            <div class="qty-control">
              <label for="detailQtyInput">购买数量</label>
              <div class="qty-stepper">
                <button type="button" id="detailQtyMinus" aria-label="减少数量">−</button>
                <input type="number" id="detailQtyInput" value="1" min="1" max="${Math.max(1, Math.min(50, product.stock))}" />
                <button type="button" id="detailQtyPlus" aria-label="增加数量">+</button>
              </div>
            </div>
            <div class="detail-cta-row">
              <button type="button" class="btn-ghost add-to-cart-btn" data-product-id="${product.id}" data-qty-source="detailQtyInput">加入购物车</button>
              <button type="button" class="btn-primary buy-now-btn" data-product-id="${product.id}" data-qty-source="detailQtyInput">立即下单购买</button>
            </div>
          </div>
        </div>
      </div>

      ${
        relatedProducts.length > 0
          ? `
      <div class="related-section">
        <h2>同系列与热门推荐</h2>
        <div class="product-grid">
          ${relatedProducts.map(renderProductCard).join('')}
        </div>
      </div>`
          : ''
      }
    </div>
  </section>`;
}
