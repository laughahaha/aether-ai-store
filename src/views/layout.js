import { config } from '../config.js';
import { escapeHtml, safeJsonForScript } from '../utils.js';

export function getCategoryIconSvg(slug) {
  const icons = {
    gemini: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 2C12.4 7.4 16.6 11.6 22 12C16.6 12.4 12.4 16.6 12 22C11.6 16.6 7.4 12.4 2 12C7.4 11.6 11.6 7.4 12 2Z" stroke-linejoin="round"/></svg>`,
    gpt: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3v9l7.8 4.5M12 12L4.2 16.5M8.5 5.5l7 13"/></svg>`,
    claude: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 2v4m0 12v4M4.9 4.9l2.8 2.8m8.6 8.6l2.8 2.8M2 12h4m12 0h4M4.9 19.1l2.8-2.8m8.6-8.6l2.8-2.8"/><circle cx="12" cy="12" r="3"/></svg>`,
    google: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M21 12.2c0-.7-.1-1.3-.2-1.9H12v3.7h5.1c-.2 1.2-.9 2.2-1.9 2.9v2.4h3.1c1.8-1.7 2.7-4.1 2.7-7.1z"/><path d="M12 21c2.5 0 4.6-.8 6.2-2.2l-3.1-2.4c-.8.6-1.9.9-3.1.9-2.4 0-4.4-1.6-5.1-3.8H3.7v2.5C5.3 19 8.4 21 12 21z"/><path d="M6.9 13.5c-.2-.6-.3-1.2-.3-1.8s.1-1.2.3-1.8V7.4H3.7C3.1 8.7 2.8 10.1 2.8 11.7s.3 3 .9 4.3l3.2-2.5z"/><path d="M12 6.4c1.4 0 2.6.5 3.6 1.4l2.7-2.7C16.6 3.5 14.5 2.7 12 2.7 8.4 2.7 5.3 4.7 3.7 7.4l3.2 2.5c.7-2.2 2.7-3.5 5.1-3.5z"/></svg>`,
    muse: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 14v-4m4 7V7m4 13V4m4 13V7m4 7v-4" stroke-linecap="round"/></svg>`,
  };
  return icons[slug] || icons.gemini;
}

export function renderLayout({
  metaTags,
  jsonLd = '',
  user = null,
  activeNav = 'home',
  categories = [],
  content = '',
  bootData = {},
}) {
  const initialState = {
    user: user ? { id: user.id, username: user.username, email: user.email, role: user.role } : null,
    ...bootData,
  };

  const navCatLinks = categories
    .map(
      (c) =>
        `<a href="/item/${escapeHtml(c.slug)}" class="nav-link ${activeNav === c.slug ? 'is-active' : ''}">${escapeHtml(c.name)}系列</a>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="zh-CN" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  ${metaTags}
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="stylesheet" href="/styles.css" />
  ${jsonLd}
</head>
<body>
  <div class="aurora-bg" aria-hidden="true">
    <div class="aurora-orb aurora-orb-1"></div>
    <div class="aurora-orb aurora-orb-2"></div>
    <div class="aurora-orb aurora-orb-3"></div>
    <div class="grid-overlay"></div>
  </div>

  <header class="site-header">
    <div class="container header-inner">
      <a href="/" class="brand" aria-label="${escapeHtml(config.siteName)} 首页">
        <span class="brand-mark">
          <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <defs>
              <linearGradient id="logoGrad" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#60a5fa"/>
                <stop offset="50%" stop-color="#a855f7"/>
                <stop offset="100%" stop-color="#10b981"/>
              </linearGradient>
            </defs>
            <rect x="2" y="2" width="28" height="28" rx="8" fill="url(#logoGrad)" fill-opacity="0.16" stroke="url(#logoGrad)" stroke-width="1.5"/>
            <path d="M16 7L23 23H19.4L18 19.6H14L12.6 23H9L16 7ZM16 12.2L14.7 16.8H17.3L16 12.2Z" fill="url(#logoGrad)"/>
          </svg>
        </span>
        <span class="brand-text">
          <strong>AetherAI</strong>
          <small>智算严选</small>
        </span>
      </a>

      <nav class="main-nav" aria-label="主导航">
        <a href="/" class="nav-link ${activeNav === 'home' ? 'is-active' : ''}">全部产品</a>
        ${navCatLinks}
        <a href="/orders" class="nav-link ${activeNav === 'orders' ? 'is-active' : ''}">订单查询</a>
        ${user && user.role === 'admin' ? `<a href="/admin" class="nav-link nav-admin ${activeNav === 'admin' ? 'is-active' : ''}">管理后台</a>` : ''}
      </nav>

      <div class="header-actions">
        <button type="button" class="btn-icon-pill" id="openCartBtn" aria-label="打开购物车">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" width="18" height="18" aria-hidden="true">
            <path d="M6 6h15l-1.5 9h-12z"/><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M6 6L5 3H2"/>
          </svg>
          <span class="hide-sm">购物车</span>
          <span class="cart-badge" id="cartCountBadge">0</span>
        </button>

        ${
          user
            ? `<div class="user-pill-wrap">
                <a href="/orders" class="btn-ghost btn-sm user-pill" title="${escapeHtml(user.email)}">
                  <span class="avatar-dot">${escapeHtml(user.username.slice(0, 1).toUpperCase())}</span>
                  <span>${escapeHtml(user.username)}</span>
                </a>
                <button type="button" class="btn-ghost btn-sm" id="logoutBtn">退出</button>
              </div>`
            : `<button type="button" class="btn-primary btn-sm" id="openAuthBtn">登录 / 注册</button>`
        }

        <button type="button" class="mobile-menu-btn" id="mobileMenuBtn" aria-label="展开菜单">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20">
            <path d="M4 7h16M4 12h16M4 17h16" stroke-linecap="round"/>
          </svg>
        </button>
      </div>
    </div>

    <div class="mobile-drawer" id="mobileDrawer" hidden>
      <a href="/" class="mobile-nav-link">全部产品</a>
      ${categories.map((c) => `<a href="/item/${escapeHtml(c.slug)}" class="mobile-nav-link">${escapeHtml(c.name)} 系列</a>`).join('')}
      <a href="/orders" class="mobile-nav-link">订单查询</a>
      <a href="/auth" class="mobile-nav-link">账号登录 / 注册</a>
      ${user && user.role === 'admin' ? '<a href="/admin" class="mobile-nav-link">管理后台</a>' : ''}
    </div>
  </header>

  <main class="main-content">
    ${content}
  </main>

  <footer class="site-footer">
    <div class="container footer-grid">
      <div class="footer-brand">
        <div class="brand">
          <span class="brand-text"><strong>AetherAI 智算严选</strong></span>
        </div>
        <p class="footer-desc">
          专注提供全球主流人工智能平台订阅（Gemini Pro、ChatGPT Plus/Pro、Claude Pro）、海外谷歌生态账号与大容量 Muse 算力 Token 服务，支持自动化交付与实时订单追踪。
        </p>
      </div>
      <div>
        <h4>产品系列</h4>
        <ul>
          ${categories.map((c) => `<li><a href="/item/${escapeHtml(c.slug)}">${escapeHtml(c.name)} 系列</a></li>`).join('')}
        </ul>
      </div>
      <div>
        <h4>服务中心</h4>
        <ul>
          <li><a href="/orders">订单查询与交付中心</a></li>
          <li><a href="/auth">用户登录 / 注册</a></li>
          <li><a href="/admin">商家管理后台</a></li>
          <li><a href="/sitemap.xml">站点地图 Sitemap</a></li>
        </ul>
      </div>
      <div>
        <h4>安全与售后保障</h4>
        <ul class="footer-badges">
          <li>官方微信经营收款码直付</li>
          <li>售后客服 QQ：${escapeHtml(config.afterSalesQQ)}</li>
          <li>独立订单号与安全码追踪</li>
          <li>已接入 Turso 云端永久存储</li>
        </ul>
      </div>
    </div>
    <div class="container footer-bottom">
      <span>© ${new Date().getFullYear()} ${escapeHtml(config.siteName)}. All rights reserved.</span>
      <span>支持搜索引擎收录 · SSR 服务端直出 · SQLite 持久化</span>
    </div>
  </footer>

  <!-- Cart & Checkout Slide-over Drawer -->
  <div class="drawer-backdrop" id="cartBackdrop" hidden></div>
  <aside class="drawer-panel" id="cartDrawer" aria-label="购物车与结算" hidden>
    <div class="drawer-header">
      <h3>购物车与极速结算</h3>
      <button type="button" class="icon-close" id="closeCartBtn" aria-label="关闭">✕</button>
    </div>
    <div class="drawer-body" id="cartDrawerBody"></div>
  </aside>

  <!-- Auth Modal -->
  <div class="modal-backdrop" id="authModal" hidden>
    <div class="modal-card glass-card" role="dialog" aria-modal="true" aria-labelledby="authModalTitle">
      <div class="modal-header">
        <h3 id="authModalTitle">欢迎来到 AetherAI</h3>
        <button type="button" class="icon-close" id="closeAuthBtn" aria-label="关闭">✕</button>
      </div>
      <div class="tabs-segmented" id="authModalTabs">
        <button type="button" class="tab-btn is-active" data-auth-tab="login">登录账号</button>
        <button type="button" class="tab-btn" data-auth-tab="register">注册新用户</button>
      </div>
      <form id="authModalForm" class="stack-form">
        <div class="form-field" id="authUsernameGroup" hidden>
          <label for="authUsername">用户昵称</label>
          <input id="authUsername" name="username" type="text" placeholder="例如：Alex" autocomplete="nickname" />
        </div>
        <div class="form-field">
          <label for="authEmail">邮箱地址</label>
          <input id="authEmail" name="email" type="email" required placeholder="name@example.com" autocomplete="email" />
        </div>
        <div class="form-field">
          <label for="authPassword">登录密码</label>
          <input id="authPassword" name="password" type="password" required minlength="6" placeholder="至少 6 位字符" autocomplete="current-password" />
        </div>
        <div class="form-alert" id="authModalAlert" hidden></div>
        <button type="submit" class="btn-primary btn-block" id="authSubmitBtn">立即登录</button>
      </form>
    </div>
  </div>

  <!-- After-Sales QQ Popup Modal -->
  <div class="modal-backdrop" id="afterSalesModal" hidden>
    <div class="modal-card glass-card after-sales-modal" role="dialog" aria-modal="true" aria-labelledby="afterSalesTitle">
      <div class="modal-header">
        <div class="after-sales-title-wrap">
          <span class="after-sales-check" aria-hidden="true">✓</span>
          <h3 id="afterSalesTitle">付款信息已提交 · 请添加售后发货</h3>
        </div>
        <button type="button" class="icon-close" id="closeAfterSalesBtn" aria-label="关闭">✕</button>
      </div>
      <p class="after-sales-desc">
        感谢购买！为确保第一时间为您核实收款并完成发卡 / 官方直充，请立即添加下方售后客服 QQ，并发送您的订单号：
      </p>
      <div class="qq-highlight-box">
        <span class="qq-label">售后客服 QQ</span>
        <strong class="qq-number mono" id="afterSalesQqNumber">${escapeHtml(config.afterSalesQQ)}</strong>
        <button type="button" class="btn-primary btn-sm" id="copyAfterSalesQqBtn" data-qq="${escapeHtml(config.afterSalesQQ)}">一键复制 QQ 号</button>
      </div>
      <div class="after-sales-order-meta" id="afterSalesOrderMeta"></div>
      <div class="after-sales-actions">
        <button type="button" class="btn-ghost btn-sm" id="copyAfterSalesOrderBtn">复制订单号</button>
        <a href="/orders" class="btn-ghost btn-sm" id="afterSalesGoOrdersLink">前往订单中心查看</a>
      </div>
    </div>
  </div>

  <!-- Toast Notification -->
  <div class="toast-container" id="toastContainer" aria-live="polite"></div>

  <script>window.__APP_BOOT__ = ${safeJsonForScript(initialState)};</script>
  <script src="/app.js" defer></script>
</body>
</html>`;
}
