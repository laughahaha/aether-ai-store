(() => {
  const boot = window.__APP_BOOT__ || {};
  const products = Array.isArray(boot.products) ? boot.products : [];
  const providers = Array.isArray(boot.providers) ? boot.providers : [];
  const productMap = new Map(products.map((p) => [Number(p.id), p]));

  const CART_KEY = 'aether_ai_cart_v1';

  const els = {
    cartCountBadge: document.getElementById('cartCountBadge'),
    openCartBtn: document.getElementById('openCartBtn'),
    closeCartBtn: document.getElementById('closeCartBtn'),
    cartBackdrop: document.getElementById('cartBackdrop'),
    cartDrawer: document.getElementById('cartDrawer'),
    cartDrawerBody: document.getElementById('cartDrawerBody'),
    openAuthBtn: document.getElementById('openAuthBtn'),
    closeAuthBtn: document.getElementById('closeAuthBtn'),
    authModal: document.getElementById('authModal'),
    authModalForm: document.getElementById('authModalForm'),
    authModalTabs: document.getElementById('authModalTabs'),
    authUsernameGroup: document.getElementById('authUsernameGroup'),
    authSubmitBtn: document.getElementById('authSubmitBtn'),
    authModalAlert: document.getElementById('authModalAlert'),
    logoutBtn: document.getElementById('logoutBtn'),
    mobileMenuBtn: document.getElementById('mobileMenuBtn'),
    mobileDrawer: document.getElementById('mobileDrawer'),
    toastContainer: document.getElementById('toastContainer'),
  };

  const wechatQrImage = boot.wechatQrImage || '/images/wechat-pay-qr.jpg';

  let cart = loadCart();
  let selectedProvider = providers[0]?.id || 'wechat_qr';
  let activeCheckoutResult = null;
  let authMode = 'login';

  function loadCart() {
    try {
      const parsed = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((item) => productMap.has(Number(item.productId)) && Number(item.quantity) > 0);
    } catch {
      return [];
    }
  }

  function saveCart() {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    updateCartBadge();
  }

  function updateCartBadge() {
    if (!els.cartCountBadge) return;
    const totalQty = cart.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
    els.cartCountBadge.textContent = String(totalQty);
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatCny(n) {
    const val = Number(n || 0);
    return Number.isInteger(val) ? `¥${val}` : `¥${val.toFixed(2)}`;
  }

  function showToast(message) {
    if (!els.toastContainer) return;
    const node = document.createElement('div');
    node.className = 'toast';
    node.textContent = message;
    els.toastContainer.appendChild(node);
    setTimeout(() => node.remove(), 3200);
  }

  async function apiRequest(url, options = {}) {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) {
      throw new Error(data.error || `请求失败 (${res.status})`);
    }
    return data;
  }

  function addToCart(productId, qty = 1, openAfter = false) {
    const pid = Number(productId);
    const product = productMap.get(pid);
    if (!product) return;
    const existing = cart.find((i) => Number(i.productId) === pid);
    if (existing) {
      existing.quantity = Math.min(50, existing.quantity + qty);
    } else {
      cart.push({ productId: pid, quantity: Math.max(1, Math.min(50, qty)) });
    }
    activeCheckoutResult = null;
    saveCart();
    if (openAfter) {
      openCartDrawer();
    } else {
      showToast(`已将「${product.title}」加入购物袋`);
    }
  }

  function openCartDrawer() {
    if (!els.cartDrawer || !els.cartBackdrop) return;
    renderCartDrawer();
    els.cartBackdrop.hidden = false;
    els.cartDrawer.hidden = false;
  }

  function closeCartDrawer() {
    if (!els.cartDrawer || !els.cartBackdrop) return;
    els.cartBackdrop.hidden = true;
    els.cartDrawer.hidden = true;
  }

  function renderCartDrawer() {
    if (!els.cartDrawerBody) return;

    if (activeCheckoutResult) {
      renderCheckoutReceipt(activeCheckoutResult);
      return;
    }

    if (cart.length === 0) {
      els.cartDrawerBody.innerHTML = `
        <div class="empty-state glass-card">
          <p>购物袋还是空的，挑选您需要的 AI 会员或算力 Token 吧。</p>
          <button type="button" class="btn-primary btn-sm" id="cartContinueBtn">继续浏览商品</button>
        </div>`;
      document.getElementById('cartContinueBtn')?.addEventListener('click', closeCartDrawer);
      return;
    }

    let total = 0;
    let hasDirectRecharge = false;
    const itemsHtml = cart
      .map((item) => {
        const p = productMap.get(Number(item.productId));
        if (!p) return '';
        const sub = p.price_cny * item.quantity;
        total += sub;
        if (p.delivery_type === 'direct_recharge') hasDirectRecharge = true;
        return `
        <div class="cart-item">
          <div class="cart-item-info">
            <strong>${escapeHtml(p.title)}</strong>
            <small>${formatCny(p.price_cny)} × ${item.quantity} = ${formatCny(sub)}</small>
          </div>
          <div class="cart-item-controls">
            <button type="button" data-cart-dec="${p.id}" aria-label="减少">−</button>
            <span>${item.quantity}</span>
            <button type="button" data-cart-inc="${p.id}" aria-label="增加">+</button>
            <button type="button" data-cart-del="${p.id}" aria-label="删除">✕</button>
          </div>
        </div>`;
      })
      .join('');

    const providersHtml = providers
      .map(
        (pv) => `
      <label class="provider-option ${selectedProvider === pv.id ? 'is-selected' : ''}">
        <input type="radio" name="paymentProvider" value="${escapeHtml(pv.id)}" ${selectedProvider === pv.id ? 'checked' : ''} />
        <div>
          <strong>${escapeHtml(pv.name)}</strong>
          <div class="cell-sub">${escapeHtml(pv.description)}</div>
        </div>
      </label>`
      )
      .join('');

    const defaultEmail = boot.user ? boot.user.email : '';

    els.cartDrawerBody.innerHTML = `
      <div class="cart-list">${itemsHtml}</div>
      <form id="checkoutForm" class="stack-form">
        <div class="form-field">
          <label for="checkoutEmail">接收通知与查单邮箱 *</label>
          <input id="checkoutEmail" type="email" required value="${escapeHtml(defaultEmail)}" placeholder="name@example.com" />
        </div>
        ${
          hasDirectRecharge
            ? `<div class="form-field">
                <label for="checkoutTarget">目标充值账号 / Gmail / OpenAI 邮箱 *</label>
                <input id="checkoutTarget" type="text" required placeholder="请填写需要官方直充或加入家庭组的账号邮箱" />
              </div>`
            : ''
        }
        <div class="form-field">
          <label for="checkoutPin">自定义 6 位查单安全码（可选，留空自动生成）</label>
          <input id="checkoutPin" type="text" maxlength="12" placeholder="例如：886622" />
        </div>
        <div class="form-field">
          <label>选择支付渠道</label>
          <div class="provider-select-list">${providersHtml}</div>
        </div>
        <div class="checkout-summary">
          <span>应付总额</span>
          <strong>${formatCny(total)}</strong>
        </div>
        <div class="form-alert" id="checkoutAlert" hidden></div>
        <button type="submit" class="btn-primary btn-block" id="submitOrderBtn">提交订单并获取微信收款码</button>
      </form>`;

    els.cartDrawerBody.querySelectorAll('[data-cart-dec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = Number(btn.dataset.cartDec);
        const entry = cart.find((i) => Number(i.productId) === pid);
        if (!entry) return;
        if (entry.quantity <= 1) cart = cart.filter((i) => Number(i.productId) !== pid);
        else entry.quantity -= 1;
        saveCart();
        renderCartDrawer();
      });
    });

    els.cartDrawerBody.querySelectorAll('[data-cart-inc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = Number(btn.dataset.cartInc);
        const entry = cart.find((i) => Number(i.productId) === pid);
        if (!entry) return;
        entry.quantity = Math.min(50, entry.quantity + 1);
        saveCart();
        renderCartDrawer();
      });
    });

    els.cartDrawerBody.querySelectorAll('[data-cart-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = Number(btn.dataset.cartDel);
        cart = cart.filter((i) => Number(i.productId) !== pid);
        saveCart();
        renderCartDrawer();
      });
    });

    els.cartDrawerBody.querySelectorAll('input[name="paymentProvider"]').forEach((radio) => {
      radio.addEventListener('change', (e) => {
        selectedProvider = e.target.value;
        els.cartDrawerBody.querySelectorAll('.provider-option').forEach((el) => el.classList.remove('is-selected'));
        radio.closest('.provider-option')?.classList.add('is-selected');
      });
    });

    document.getElementById('checkoutForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const alertEl = document.getElementById('checkoutAlert');
      const submitBtn = document.getElementById('submitOrderBtn');
      if (alertEl) alertEl.hidden = true;
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = '正在创建订单...';
      }

      try {
        const payload = {
          items: cart.map((i) => ({ productId: i.productId, quantity: i.quantity })),
          contactEmail: document.getElementById('checkoutEmail')?.value || '',
          targetAccount: document.getElementById('checkoutTarget')?.value || '',
          lookupPin: document.getElementById('checkoutPin')?.value || '',
          paymentProvider: selectedProvider,
        };
        const res = await apiRequest('/api/orders', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        cart = [];
        saveCart();
        activeCheckoutResult = res;
        renderCheckoutReceipt(res);
      } catch (err) {
        if (alertEl) {
          alertEl.textContent = err.message;
          alertEl.hidden = false;
        }
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = '提交订单并获取微信收款码';
        }
      }
    });
  }

  function openAfterSalesModal(order, qqNumber) {
    const modal = document.getElementById('afterSalesModal');
    const qqEl = document.getElementById('afterSalesQqNumber');
    const metaEl = document.getElementById('afterSalesOrderMeta');
    const copyQqBtn = document.getElementById('copyAfterSalesQqBtn');
    const copyOrderBtn = document.getElementById('copyAfterSalesOrderBtn');
    const goOrdersLink = document.getElementById('afterSalesGoOrdersLink');
    const resolvedQq = qqNumber || order?.after_sales_qq || '';

    if (qqEl) qqEl.textContent = resolvedQq;
    if (copyQqBtn) copyQqBtn.dataset.qq = resolvedQq;
    if (metaEl && order) {
      metaEl.innerHTML = `
        <div><span>订单号：</span><strong class="mono">${escapeHtml(order.order_no)}</strong></div>
        <div><span>应付金额：</span><strong>${formatCny(order.total_cny)}</strong></div>
        <div><span>查单安全码：</span><code class="inline-code">${escapeHtml(order.lookup_pin || '')}</code></div>
      `;
    }
    if (copyOrderBtn && order) {
      copyOrderBtn.onclick = () => copyText(order.order_no);
    }
    if (goOrdersLink && order) {
      goOrdersLink.href = `/orders?orderNo=${encodeURIComponent(order.order_no)}`;
    }
    if (modal) modal.hidden = false;
  }

  function renderCheckoutReceipt(result) {
    const { order, payment, afterSales } = result;
    const isDelivered = order.status === 'delivered';
    const isVerifying = order.status === 'verifying';
    const isPaid = order.status === 'paid';
    const isPending = order.status === 'pending';
    const qrSrc = (payment && payment.qrImage) || wechatQrImage;
    const qqCode = (afterSales && afterSales.qq) || order.after_sales_qq || '';

    const statusText = isDelivered
      ? '已完成发货'
      : isPaid
        ? '已核实收款 · 发货中'
        : isVerifying
          ? '已提交付款 · 待核账'
          : '待扫码支付';
    const statusClass = isDelivered
      ? 'status-success'
      : isPaid || isVerifying
        ? 'status-info'
        : 'status-warning';

    els.cartDrawerBody.innerHTML = `
      <div class="glass-card" style="padding:18px;">
        <div class="order-no-row">
          <strong class="mono">${escapeHtml(order.order_no)}</strong>
          <span class="status-badge ${statusClass}">${statusText}</span>
        </div>
        <div class="cell-sub" style="margin-bottom:12px;">
          查单邮箱：${escapeHtml(order.contact_email)} · 查询码：<code class="inline-code">${escapeHtml(order.lookup_pin)}</code>
        </div>
        <div class="checkout-summary" style="margin-bottom:14px;">
          <span>应付总额</span>
          <strong>${formatCny(order.total_cny)}</strong>
        </div>

        ${
          isPending
            ? `<div class="qr-checkout-panel">
                <div class="qr-image-frame">
                  <img src="${escapeHtml(qrSrc)}" alt="智算严选微信支付收款码" />
                </div>
                <p class="qr-hint-text">
                  请打开手机微信扫描上方收款码支付 <strong>${formatCny(order.total_cny)}</strong>，付款时建议备注订单号 <code class="inline-code">${escapeHtml(order.order_no)}</code>。
                </p>
                <div class="form-field" style="margin-bottom:10px;">
                  <label for="drawerPayerRef">付款微信昵称 / 转账备注（选填，便于快速核账）</label>
                  <input id="drawerPayerRef" type="text" placeholder="例如：微信昵称 Alex / 已备注单号" />
                </div>
                <button type="button" class="btn-primary btn-block" id="drawerConfirmPaidBtn">我已完成微信付款 · 联系售后发货</button>
              </div>`
            : ''
        }

        ${
          isVerifying
            ? `<div class="qq-inline-alert">
                <strong>已提交付款确认！请添加售后 QQ：${escapeHtml(qqCode)}</strong>
                <p>请将订单号 <code class="inline-code">${escapeHtml(order.order_no)}</code> 发送给售后 QQ，核实收款后立即为您发放卡密或完成直充。</p>
                <button type="button" class="btn-primary btn-sm copy-qq-btn" data-qq="${escapeHtml(qqCode)}">复制售后 QQ：${escapeHtml(qqCode)}</button>
              </div>`
            : ''
        }

        ${
          isPaid
            ? `<div class="order-info-banner" style="margin-bottom:12px;">
                收款已核实，正在加急处理您的订单。如有疑问请联系售后 QQ：${escapeHtml(qqCode)}。
              </div>`
            : ''
        }

        ${
          order.delivery_content
            ? `<div class="delivery-box">
                <div class="delivery-box-head">
                  <strong>交付内容 / 卡密凭证</strong>
                  <button type="button" class="btn-ghost btn-xs" id="drawerCopyBtn">一键复制</button>
                </div>
                <pre class="delivery-pre">${escapeHtml(order.delivery_content)}</pre>
              </div>`
            : ''
        }

        <div style="display:flex;gap:8px;margin-top:16px;">
          <a href="/orders?orderNo=${encodeURIComponent(order.order_no)}" class="btn-ghost btn-sm" style="flex:1;text-align:center;">前往订单中心</a>
          <button type="button" class="btn-ghost btn-sm" id="drawerDoneBtn" style="flex:1;">完成关闭</button>
        </div>
      </div>`;

    document.getElementById('drawerConfirmPaidBtn')?.addEventListener('click', async () => {
      const btn = document.getElementById('drawerConfirmPaidBtn');
      const paymentRef = document.getElementById('drawerPayerRef')?.value || '';
      if (btn) {
        btn.disabled = true;
        btn.textContent = '正在提交付款信息...';
      }
      try {
        const payRes = await apiRequest(`/api/orders/${encodeURIComponent(order.order_no)}/submit-payment`, {
          method: 'POST',
          body: JSON.stringify({
            lookupPin: order.lookup_pin,
            contactEmail: order.contact_email,
            paymentRef,
          }),
        });
        activeCheckoutResult = { order: payRes.order, payment, afterSales: payRes.afterSales };
        renderCheckoutReceipt(activeCheckoutResult);
        openAfterSalesModal(payRes.order, payRes.afterSales?.qq);
      } catch (err) {
        showToast(err.message);
        if (btn) {
          btn.disabled = false;
          btn.textContent = '我已完成微信付款 · 联系售后发货';
        }
      }
    });

    els.cartDrawerBody.querySelectorAll('.copy-qq-btn').forEach((btn) => {
      btn.addEventListener('click', () => copyText(btn.dataset.qq || ''));
    });

    document.getElementById('drawerCopyBtn')?.addEventListener('click', async () => {
      await copyText(order.delivery_content);
    });

    document.getElementById('drawerDoneBtn')?.addEventListener('click', () => {
      activeCheckoutResult = null;
      closeCartDrawer();
    });
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      showToast('已复制到剪贴板');
    } catch {
      showToast('请手动选中并复制内容');
    }
  }

  // Global Header & Drawer Bindings
  els.openCartBtn?.addEventListener('click', openCartDrawer);
  els.closeCartBtn?.addEventListener('click', closeCartDrawer);
  els.cartBackdrop?.addEventListener('click', closeCartDrawer);
  els.mobileMenuBtn?.addEventListener('click', () => {
    if (els.mobileDrawer) els.mobileDrawer.hidden = !els.mobileDrawer.hidden;
  });

  // Auth Modal
  function openAuthModal() {
    if (els.authModal) els.authModal.hidden = false;
  }
  function closeAuthModal() {
    if (els.authModal) els.authModal.hidden = true;
  }

  els.openAuthBtn?.addEventListener('click', openAuthModal);
  document.getElementById('ordersOpenAuthBtn')?.addEventListener('click', openAuthModal);
  els.closeAuthBtn?.addEventListener('click', closeAuthModal);
  els.authModal?.addEventListener('click', (e) => {
    if (e.target === els.authModal) closeAuthModal();
  });

  els.authModalTabs?.querySelectorAll('[data-auth-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      authMode = btn.dataset.authTab;
      els.authModalTabs.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      const isReg = authMode === 'register';
      if (els.authUsernameGroup) els.authUsernameGroup.hidden = !isReg;
      if (els.authSubmitBtn) els.authSubmitBtn.textContent = isReg ? '注册并登录' : '立即登录';
      if (els.authModalAlert) els.authModalAlert.hidden = true;
    });
  });

  els.authModalForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (els.authModalAlert) els.authModalAlert.hidden = true;
    const form = new FormData(els.authModalForm);
    const endpoint = authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
    try {
      await apiRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          username: form.get('username'),
          email: form.get('email'),
          password: form.get('password'),
        }),
      });
      window.location.reload();
    } catch (err) {
      if (els.authModalAlert) {
        els.authModalAlert.textContent = err.message;
        els.authModalAlert.hidden = false;
      }
    }
  });

  els.logoutBtn?.addEventListener('click', async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' });
    window.location.reload();
  });

  // Dedicated Auth Page (/auth)
  const authPageForm = document.getElementById('authPageForm');
  if (authPageForm) {
    let pageMode = 'login';
    const tabs = document.getElementById('authPageTabs');
    const userGroup = document.getElementById('authPageUsernameGroup');
    const submitBtn = document.getElementById('authPageSubmitBtn');
    const alertEl = document.getElementById('authPageAlert');

    tabs?.querySelectorAll('[data-auth-page-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pageMode = btn.dataset.authPageTab;
        tabs.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        const isReg = pageMode === 'register';
        if (userGroup) userGroup.hidden = !isReg;
        if (submitBtn) submitBtn.textContent = isReg ? '注册并登录' : '立即登录';
        if (alertEl) alertEl.hidden = true;
      });
    });

    authPageForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (alertEl) alertEl.hidden = true;
      const form = new FormData(authPageForm);
      const endpoint = pageMode === 'register' ? '/api/auth/register' : '/api/auth/login';
      try {
        await apiRequest(endpoint, {
          method: 'POST',
          body: JSON.stringify({
            username: form.get('username'),
            email: form.get('email'),
            password: form.get('password'),
          }),
        });
        window.location.href = authPageForm.dataset.redirect || '/';
      } catch (err) {
        if (alertEl) {
          alertEl.textContent = err.message;
          alertEl.hidden = false;
        }
      }
    });
  }

  // Product Cards & Detail CTA bindings
  function bindProductButtons() {
    document.querySelectorAll('.add-to-cart-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qtyInput = btn.dataset.qtySource ? document.getElementById(btn.dataset.qtySource) : null;
        const qty = qtyInput ? Math.max(1, Number.parseInt(qtyInput.value || '1', 10)) : 1;
        addToCart(btn.dataset.productId, qty, false);
      });
    });
    document.querySelectorAll('.buy-now-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qtyInput = btn.dataset.qtySource ? document.getElementById(btn.dataset.qtySource) : null;
        const qty = qtyInput ? Math.max(1, Number.parseInt(qtyInput.value || '1', 10)) : 1;
        addToCart(btn.dataset.productId, qty, true);
      });
    });
  }

  // Detail Quantity Stepper
  const detailQtyInput = document.getElementById('detailQtyInput');
  document.getElementById('detailQtyMinus')?.addEventListener('click', () => {
    if (!detailQtyInput) return;
    detailQtyInput.value = String(Math.max(1, Number(detailQtyInput.value || 1) - 1));
  });
  document.getElementById('detailQtyPlus')?.addEventListener('click', () => {
    if (!detailQtyInput) return;
    const max = Number(detailQtyInput.max || 50);
    detailQtyInput.value = String(Math.min(max, Number(detailQtyInput.value || 1) + 1));
  });

  // Homepage: Quick SKU Search toggling between 5 Series Cards and Direct SKU Search Results
  const homeSearchInput = document.getElementById('homeQuickSearchInput');
  const clearHomeSearchBtn = document.getElementById('clearHomeSearchBtn');
  const seriesGrid = document.getElementById('seriesGrid');
  const homeSearchResultsGrid = document.getElementById('homeSearchResultsGrid');

  if (homeSearchInput && seriesGrid && homeSearchResultsGrid) {
    function renderHomeSearch() {
      const q = homeSearchInput.value.trim().toLowerCase();
      if (!q) {
        seriesGrid.hidden = false;
        homeSearchResultsGrid.hidden = true;
        homeSearchResultsGrid.innerHTML = '';
        if (clearHomeSearchBtn) clearHomeSearchBtn.hidden = true;
        return;
      }

      if (clearHomeSearchBtn) clearHomeSearchBtn.hidden = false;
      seriesGrid.hidden = true;
      homeSearchResultsGrid.hidden = false;

      const normalizedQ = q.includes('cluade') ? 'claude' : q;
      const matches = products.filter((p) => {
        const hay = `${p.title} ${p.summary} ${p.category_name} ${p.seo_keywords} ${p.short_spec_label || ''}`.toLowerCase();
        return hay.includes(q) || hay.includes(normalizedQ);
      });

      if (matches.length === 0) {
        homeSearchResultsGrid.innerHTML = `<div class="empty-state glass-card" style="grid-column:1/-1;"><h3>暂无匹配商品</h3><p>试试搜索 Gemini、GPT、Claude、谷歌邮箱、多邻国 或 Muse Token。</p></div>`;
        return;
      }

      homeSearchResultsGrid.innerHTML = matches
        .map((p) => {
          const isDirect = p.delivery_type === 'direct_recharge';
          return `
          <article class="product-card glass-card" style="--card-accent:${escapeHtml(p.category_accent || '#60a5fa')}">
            <div class="product-card-top">
              <div class="product-brand-chip"><span>${escapeHtml(p.category_name)}系列</span></div>
              ${p.badge ? `<span class="product-badge">${escapeHtml(p.badge)}</span>` : ''}
            </div>
            <div class="product-card-body">
              <div class="delivery-row">
                <span class="delivery-tag ${isDirect ? 'tag-direct' : 'tag-auto'}">${isDirect ? '官方直充 / 邀组' : '自动发卡 · 秒到'}</span>
              </div>
              <h3 class="product-title"><a href="/item/${escapeHtml(p.category_slug)}?sku=${escapeHtml(p.slug)}">${escapeHtml(p.title)}</a></h3>
              <p class="product-summary">${escapeHtml(p.summary)}</p>
            </div>
            <div class="product-card-footer">
              <div class="price-block">
                <div class="price-row">
                  <span class="price-current">${formatCny(p.price_cny)}</span>
                  ${p.original_price_cny > p.price_cny ? `<span class="price-original">${formatCny(p.original_price_cny)}</span>` : ''}
                </div>
                <span class="stock-meta">${isDirect ? '实时受理' : `现货 ${p.stock}`}</span>
              </div>
              <div class="card-actions">
                <a href="/item/${escapeHtml(p.category_slug)}?sku=${escapeHtml(p.slug)}" class="btn-ghost btn-sm">规格详情</a>
                <button type="button" class="btn-primary btn-sm buy-now-btn" data-product-id="${p.id}">立即购买</button>
              </div>
            </div>
          </article>`;
        })
        .join('');
      bindProductButtons();
    }

    homeSearchInput.addEventListener('input', renderHomeSearch);
    clearHomeSearchBtn?.addEventListener('click', () => {
      homeSearchInput.value = '';
      renderHomeSearch();
    });
    if (homeSearchInput.value.trim()) renderHomeSearch();
  }

  // Series Interactive Spec-Switcher Workspace (/item/:slug, /category/:slug, /product/:slug)
  const wsBoot = window.__SERIES_WORKSPACE__;
  if (wsBoot && Array.isArray(wsBoot.products) && wsBoot.products.length > 0) {
    const wsMap = new Map(wsBoot.products.map((p) => [Number(p.id), p]));
    let selectedProduct = wsMap.get(Number(wsBoot.selectedProductId)) || wsBoot.products[0];

    const wsEls = {
      crumbTitle: document.getElementById('crumbProductTitle'),
      deliveryPill: document.getElementById('wsDeliveryPill'),
      etaPill: document.getElementById('wsEtaPill'),
      badgePill: document.getElementById('wsBadgePill'),
      title: document.getElementById('wsProductTitle'),
      summary: document.getElementById('wsProductSummary'),
      featurePills: document.getElementById('wsFeaturePills'),
      metaDelivery: document.getElementById('wsMetaDelivery'),
      metaEta: document.getElementById('wsMetaEta'),
      metaStatus: document.getElementById('wsMetaStatus'),
      editorialBody: document.getElementById('wsEditorialBody'),
      toggleEditorialBtn: document.getElementById('toggleEditorialBtn'),
      discountPill: document.getElementById('wsDiscountPill'),
      priceCurrent: document.getElementById('wsPriceCurrent'),
      priceOriginal: document.getElementById('wsPriceOriginal'),
      stockBadge: document.getElementById('wsStockBadge'),
      sidebarEta: document.getElementById('wsSidebarEta'),
      purchaseNote: document.getElementById('wsPurchaseNote'),
      totalCny: document.getElementById('wsTotalCny'),
      qtyInput: document.getElementById('wsQtyInput'),
      qtyMinus: document.getElementById('wsQtyMinus'),
      qtyPlus: document.getElementById('wsQtyPlus'),
      buyNowBtn: document.getElementById('wsBuyNowBtn'),
      addToCartBtn: document.getElementById('wsAddToCartBtn'),
      specOptionList: document.getElementById('specOptionList'),
    };

    function getQty() {
      const val = Number.parseInt(wsEls.qtyInput?.value || '1', 10);
      return Number.isFinite(val) ? Math.max(1, Math.min(50, val)) : 1;
    }

    function updateTotalDisplay() {
      if (!wsEls.totalCny || !selectedProduct) return;
      const total = selectedProduct.price_cny * getQty();
      wsEls.totalCny.textContent = formatCny(total);
    }

    function renderWorkspaceProduct(p) {
      selectedProduct = p;
      const isDirect = p.delivery_type === 'direct_recharge';
      const eta = p.eta_text || '付款后自动发货';
      const discount =
        p.original_price_cny > p.price_cny
          ? ((p.price_cny / p.original_price_cny) * 10).toFixed(1).replace(/\.0$/, '')
          : '';

      if (wsEls.crumbTitle) wsEls.crumbTitle.textContent = p.title;
      if (wsEls.deliveryPill) {
        wsEls.deliveryPill.textContent = isDirect ? '直充代办' : '库存自动秒发';
        wsEls.deliveryPill.className = `delivery-tag ${isDirect ? 'tag-direct' : 'tag-auto'}`;
      }
      if (wsEls.etaPill) wsEls.etaPill.textContent = eta;
      if (wsEls.badgePill) {
        wsEls.badgePill.textContent = p.badge || '';
        wsEls.badgePill.hidden = !p.badge;
      }
      if (wsEls.title) wsEls.title.textContent = p.title;
      if (wsEls.summary) wsEls.summary.textContent = p.summary;
      if (wsEls.featurePills) {
        wsEls.featurePills.innerHTML = (p.features || [])
          .map((f) => `<span class="ws-feature-chip">✓ ${escapeHtml(f)}</span>`)
          .join('');
      }
      if (wsEls.metaDelivery) wsEls.metaDelivery.textContent = isDirect ? '账号直充 / 邀组' : '自动发卡';
      if (wsEls.metaEta) wsEls.metaEta.textContent = eta;
      if (wsEls.metaStatus) wsEls.metaStatus.textContent = isDirect ? '正常接单' : `现货 ${p.stock} 份`;

      if (wsEls.editorialBody) {
        const sections =
          Array.isArray(p.detail_sections) && p.detail_sections.length
            ? p.detail_sections
            : [{ title: '权益说明', items: p.features || [] }];
        wsEls.editorialBody.innerHTML = sections
          .map(
            (sec) => `
          <div class="editorial-section">
            <h3>${escapeHtml(sec.title)}</h3>
            <ul>${(sec.items || []).map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
          </div>`
          )
          .join('');
      }

      if (wsEls.discountPill) {
        wsEls.discountPill.textContent = discount ? `${discount}折` : '';
        wsEls.discountPill.hidden = !discount;
      }
      if (wsEls.priceCurrent) wsEls.priceCurrent.textContent = formatCny(p.price_cny);
      if (wsEls.priceOriginal) {
        wsEls.priceOriginal.textContent = formatCny(p.original_price_cny);
        wsEls.priceOriginal.hidden = !(p.original_price_cny > p.price_cny);
      }
      if (wsEls.stockBadge) {
        wsEls.stockBadge.innerHTML = `<span class="dot-emerald"></span>${isDirect ? '实时受理中' : `现货 ${p.stock} 件`}`;
      }
      if (wsEls.sidebarEta) wsEls.sidebarEta.textContent = eta;
      if (wsEls.purchaseNote) wsEls.purchaseNote.textContent = p.purchase_note || p.summary;

      wsEls.specOptionList?.querySelectorAll('[data-spec-product-id]').forEach((card) => {
        const isCurrent = Number(card.dataset.specProductId) === Number(p.id);
        card.classList.toggle('is-checked', isCurrent);
        card.setAttribute('aria-checked', isCurrent ? 'true' : 'false');
        const circle = card.querySelector('.spec-check-circle');
        if (circle) circle.textContent = isCurrent ? '✓' : '';
      });

      updateTotalDisplay();
    }

    wsEls.specOptionList?.querySelectorAll('[data-spec-product-id]').forEach((card) => {
      card.addEventListener('click', () => {
        const p = wsMap.get(Number(card.dataset.specProductId));
        if (!p) return;
        renderWorkspaceProduct(p);
        try {
          const nextUrl = new URL(window.location.href);
          nextUrl.searchParams.set('sku', p.slug);
          window.history.replaceState({}, '', nextUrl.toString());
        } catch {
          // ignore
        }
      });
    });

    wsEls.toggleEditorialBtn?.addEventListener('click', () => {
      if (!wsEls.editorialBody || !wsEls.toggleEditorialBtn) return;
      const collapsed = wsEls.editorialBody.hidden;
      wsEls.editorialBody.hidden = !collapsed;
      wsEls.toggleEditorialBtn.textContent = collapsed ? '收起' : '展开';
      wsEls.toggleEditorialBtn.setAttribute('aria-expanded', collapsed ? 'true' : 'false');
    });

    wsEls.qtyMinus?.addEventListener('click', () => {
      if (!wsEls.qtyInput) return;
      wsEls.qtyInput.value = String(Math.max(1, getQty() - 1));
      updateTotalDisplay();
    });
    wsEls.qtyPlus?.addEventListener('click', () => {
      if (!wsEls.qtyInput) return;
      wsEls.qtyInput.value = String(Math.min(50, getQty() + 1));
      updateTotalDisplay();
    });
    wsEls.qtyInput?.addEventListener('input', updateTotalDisplay);

    document.querySelectorAll('[data-qty-preset]').forEach((chip) => {
      chip.addEventListener('click', () => {
        if (!wsEls.qtyInput) return;
        wsEls.qtyInput.value = String(chip.dataset.qtyPreset || '1');
        updateTotalDisplay();
      });
    });

    wsEls.buyNowBtn?.addEventListener('click', () => {
      addToCart(selectedProduct.id, getQty(), true);
    });
    wsEls.addToCartBtn?.addEventListener('click', () => {
      addToCart(selectedProduct.id, getQty(), false);
    });
  }

  // Orders Page: Guest Lookup + Mock Pay + Copy
  const lookupForm = document.getElementById('orderLookupForm');
  if (lookupForm) {
    const lookupAlert = document.getElementById('lookupAlert');
    const lookupContainer = document.getElementById('lookupResultContainer');

    lookupForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (lookupAlert) lookupAlert.hidden = true;
      if (lookupContainer) lookupContainer.innerHTML = '';
      const orderNo = document.getElementById('lookupOrderNo')?.value || '';
      const credential = document.getElementById('lookupCredential')?.value || '';
      try {
        const res = await apiRequest('/api/orders/lookup', {
          method: 'POST',
          body: JSON.stringify({ orderNo, credential }),
        });
        const o = res.order;
        const statusMap = {
          pending: ['待支付', 'warning'],
          verifying: ['已提交付款 · 待核账', 'info'],
          paid: ['已确认收款 · 发货中', 'info'],
          delivered: ['已完成发货', 'success'],
          refunded: ['已退款', 'muted'],
        };
        const [label, tone] = statusMap[o.status] || [o.status, 'muted'];
        if (lookupContainer) {
          lookupContainer.innerHTML = `
          <article class="order-card glass-card">
            <div class="order-card-head">
              <div>
                <div class="order-no-row">
                  <strong class="mono">${escapeHtml(o.order_no)}</strong>
                  <span class="status-badge status-${tone}">${label}</span>
                </div>
                <div class="order-meta-line">
                  <span>联系邮箱：${escapeHtml(o.contact_email)}</span>
                  <span>查询码：<code class="inline-code">${escapeHtml(o.lookup_pin)}</code></span>
                </div>
              </div>
              <div class="order-total-box">
                <small>订单总额</small>
                <strong>${formatCny(o.total_cny)}</strong>
              </div>
            </div>
            <div class="order-items-row">
              ${(o.items || []).map((i) => `<span class="order-item-chip">${escapeHtml(i.product_title)} × ${i.quantity}</span>`).join('')}
            </div>
            ${o.target_account ? `<div class="order-target-line">直充目标账号：<code class="inline-code">${escapeHtml(o.target_account)}</code></div>` : ''}
            ${
              o.status === 'pending'
                ? `<div class="order-qr-pay-box">
                    <img src="${escapeHtml(wechatQrImage)}" alt="微信支付收款码" class="order-qr-thumb" />
                    <div class="order-qr-info">
                      <strong>请使用微信扫码支付 ${formatCny(o.total_cny)}</strong>
                      <p>建议付款备注填写订单号 <code class="inline-code">${escapeHtml(o.order_no)}</code>，完成支付后点击下方按钮即可获取售后发货联系方式。</p>
                      <div class="order-qr-form-row">
                        <input type="text" class="inline-pay-ref-input" placeholder="选填：付款微信昵称或转账备注" />
                        <button type="button" class="btn-primary btn-sm order-submit-pay-btn" data-order-no="${escapeHtml(o.order_no)}" data-contact-email="${escapeHtml(o.contact_email)}" data-lookup-pin="${escapeHtml(o.lookup_pin || '')}">我已完成微信付款</button>
                      </div>
                    </div>
                  </div>`
                : ''
            }
            ${
              o.status === 'verifying'
                ? `<div class="order-info-banner">
                    <div>
                      <strong>已提交付款信息（${escapeHtml(o.payment_trade_no || '微信扫码')}）</strong>
                      <div class="cell-sub">请添加售后客服 <strong>QQ：${escapeHtml(o.after_sales_qq || '')}</strong> 并发送订单号 <code class="inline-code">${escapeHtml(o.order_no)}</code> 核对发货。</div>
                    </div>
                    <button type="button" class="btn-primary btn-sm copy-qq-btn" data-qq="${escapeHtml(o.after_sales_qq || '')}">复制 QQ：${escapeHtml(o.after_sales_qq || '')}</button>
                  </div>`
                : ''
            }
            ${
              o.delivery_content
                ? `<div class="delivery-box">
                    <div class="delivery-box-head">
                      <strong>交付内容 / 卡密凭证</strong>
                      <button type="button" class="btn-ghost btn-xs copy-delivery-btn" data-copy-text="${escapeHtml(o.delivery_content)}">一键复制</button>
                    </div>
                    <pre class="delivery-pre">${escapeHtml(o.delivery_content)}</pre>
                  </div>`
                : ''
            }
          </article>`;
          bindOrderCardActions();
        }
      } catch (err) {
        if (lookupAlert) {
          lookupAlert.textContent = err.message;
          lookupAlert.hidden = false;
        }
      }
    });
  }

  function bindOrderCardActions() {
    document.querySelectorAll('.copy-delivery-btn').forEach((btn) => {
      btn.addEventListener('click', () => copyText(btn.dataset.copyText || ''));
    });
    document.querySelectorAll('.copy-qq-btn').forEach((btn) => {
      btn.addEventListener('click', () => copyText(btn.dataset.qq || ''));
    });
    document.querySelectorAll('.order-submit-pay-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        const container = btn.closest('.order-qr-pay-box');
        const paymentRef = container?.querySelector('.inline-pay-ref-input')?.value || '';
        try {
          const res = await apiRequest(`/api/orders/${encodeURIComponent(btn.dataset.orderNo)}/submit-payment`, {
            method: 'POST',
            body: JSON.stringify({
              contactEmail: btn.dataset.contactEmail,
              lookupPin: btn.dataset.lookupPin,
              paymentRef,
            }),
          });
          openAfterSalesModal(res.order, res.afterSales?.qq);
          showToast('付款确认已提交，请添加售后 QQ：' + (res.afterSales?.qq || ''));
        } catch (err) {
          showToast(err.message);
          btn.disabled = false;
        }
      });
    });
  }

  // After-Sales QQ Modal Bindings
  document.getElementById('closeAfterSalesBtn')?.addEventListener('click', () => {
    const modal = document.getElementById('afterSalesModal');
    if (modal) modal.hidden = true;
  });
  document.getElementById('afterSalesModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) e.currentTarget.hidden = true;
  });
  document.getElementById('copyAfterSalesQqBtn')?.addEventListener('click', (e) => {
    copyText(e.currentTarget.dataset.qq || '');
  });

  // Admin Page Handlers
  const adminOrderFilter = document.getElementById('adminOrderFilter');
  if (adminOrderFilter) {
    adminOrderFilter.querySelectorAll('[data-status-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const status = btn.dataset.statusFilter;
        adminOrderFilter.querySelectorAll('.mini-pill').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        document.querySelectorAll('#adminOrdersTable tbody tr[data-order-status]').forEach((tr) => {
          tr.hidden = status !== 'all' && tr.dataset.orderStatus !== status;
        });
      });
    });

    const fulfillModal = document.getElementById('fulfillModal');
    const fulfillOrderNoTitle = document.getElementById('fulfillOrderNoTitle');
    const fulfillTargetHint = document.getElementById('fulfillTargetHint');
    const fulfillStatusSelect = document.getElementById('fulfillStatusSelect');
    const fulfillDeliveryText = document.getElementById('fulfillDeliveryText');
    const fulfillAdminNote = document.getElementById('fulfillAdminNote');
    const fulfillAlert = document.getElementById('fulfillAlert');
    let currentOrderNo = '';

    document.querySelectorAll('.open-fulfill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentOrderNo = btn.dataset.orderNo;
        if (fulfillOrderNoTitle) fulfillOrderNoTitle.textContent = currentOrderNo;
        if (fulfillTargetHint) {
          fulfillTargetHint.textContent = btn.dataset.target
            ? `直充目标账号：${btn.dataset.target}`
            : '自动发卡或标准交付订单';
        }
        if (fulfillStatusSelect) {
          fulfillStatusSelect.value =
            btn.dataset.status === 'paid' || btn.dataset.status === 'verifying' ? 'delivered' : btn.dataset.status;
        }
        if (fulfillDeliveryText) fulfillDeliveryText.value = btn.dataset.delivery || '';
        if (fulfillAdminNote) fulfillAdminNote.value = btn.dataset.note || '';
        if (fulfillAlert) fulfillAlert.hidden = true;
        if (fulfillModal) fulfillModal.hidden = false;
      });
    });

    document.getElementById('closeFulfillBtn')?.addEventListener('click', () => {
      if (fulfillModal) fulfillModal.hidden = true;
    });

    document.getElementById('fulfillForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (fulfillAlert) fulfillAlert.hidden = true;
      try {
        await apiRequest(`/api/admin/orders/${encodeURIComponent(currentOrderNo)}/fulfill`, {
          method: 'POST',
          body: JSON.stringify({
            status: fulfillStatusSelect?.value,
            deliveryContent: fulfillDeliveryText?.value,
            adminNote: fulfillAdminNote?.value,
          }),
        });
        window.location.reload();
      } catch (err) {
        if (fulfillAlert) {
          fulfillAlert.textContent = err.message;
          fulfillAlert.hidden = false;
        }
      }
    });

    document.querySelectorAll('.save-product-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pid = btn.dataset.productId;
        const row = btn.closest('tr');
        const price = row?.querySelector('.price-input')?.value;
        const stock = row?.querySelector('.stock-input')?.value;
        try {
          await apiRequest(`/api/admin/products/${pid}`, {
            method: 'PATCH',
            body: JSON.stringify({ price_cny: Number(price), stock: Number(stock) }),
          });
          showToast('商品价格与库存已更新');
        } catch (err) {
          showToast(err.message);
        }
      });
    });
  }

  updateCartBadge();
  bindProductButtons();
  bindOrderCardActions();
})();
