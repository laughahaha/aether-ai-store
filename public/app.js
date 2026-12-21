(() => {
  const boot = window.__APP_BOOT__ || {};
  const products = Array.isArray(boot.products) ? boot.products : [];
  const providers = Array.isArray(boot.providers) ? boot.providers : [];
  const productMap = new Map(products.map((p) => [Number(p.id), p]));

  const els = {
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
  const alipayQrImage = boot.alipayQrImage || '/images/alipay-qr.jpg';
  const qrListenerEnabled = Boolean(boot.qrListenerEnabled);

  let activeOrderDraft = null;
  let selectedProvider = providers[0]?.id || 'wechat_qr';
  let activeCheckoutResult = null;
  let pollTimerId = null;
  const support = document.getElementById('supportDialog');
  let submitting = false;

  function openSupport() {
    if (!support || support.open) return;
    document.getElementById('supportFeedback').textContent = '';
    support.showModal();
  }

  document.addEventListener('click', event => {
    if (event.target.closest('[data-support-open]')) openSupport();
    if (event.target.closest('[data-support-close]')) support?.close();
  });
  document.getElementById('supportCopy')?.addEventListener('click', async () => {
    const number = document.getElementById('supportQQ');
    const feedback = document.getElementById('supportFeedback');
    try {
      await navigator.clipboard.writeText(number.textContent.trim());
      feedback.textContent = '售后 QQ 已复制';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(number);
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
      feedback.textContent = '请长按号码或使用键盘复制';
    }
  });

  let authMode = 'login';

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

  async function apiRequest(url, options = {}, expectedStatus) {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false || (expectedStatus && res.status !== expectedStatus)) {
      throw new Error(data.error || `请求失败 (${res.status})`);
    }
    return data;
  }

  function buyNow(productId, qty = 1) {
    if (submitting) return;
    const pid = Number(productId);
    const product = productMap.get(pid);
    if (!product) return;
    if (!product.available) {
      showToast(`「${product.title}」${product.unavailable || "暂不可购"}，暂不可下单`);
      return;
    }
    activeOrderDraft = { requestId:crypto.randomUUID(), productId: pid, quote:product.quote, quantity: Math.max(1, Math.min(50, qty)) };
    activeCheckoutResult = null;
    openCheckoutDrawer();
  }

  function openCheckoutDrawer() {
    if (!els.cartDrawer || !els.cartBackdrop) return;
    renderCheckoutDrawer();
    els.cartBackdrop.hidden = false;
    els.cartDrawer.hidden = false;
  }

  function stopCheckoutPolling() {
    if (pollTimerId) {
      clearInterval(pollTimerId);
      pollTimerId = null;
    }
  }

  function closeCartDrawer() {
    stopCheckoutPolling();
    if (!els.cartDrawer || !els.cartBackdrop) return;
    els.cartBackdrop.hidden = true;
    els.cartDrawer.hidden = true;
  }

  function renderCheckoutDrawer() {
    if (!els.cartDrawerBody) return;

    if (activeCheckoutResult) {
      renderCheckoutReceipt(activeCheckoutResult);
      return;
    }

    const p = activeOrderDraft ? productMap.get(Number(activeOrderDraft.productId)) : null;
    if (!p) {
      els.cartDrawerBody.innerHTML = `
        <div class="empty-state glass-card">
          <p>请先选择您要购买的商品。</p>
          <button type="button" class="btn-primary btn-sm" id="cartContinueBtn">继续浏览商品</button>
        </div>`;
      document.getElementById('cartContinueBtn')?.addEventListener('click', closeCartDrawer);
      return;
    }

    const total = p.price_cny * activeOrderDraft.quantity;
    const itemsHtml = `
      <div class="cart-item">
        <div class="cart-item-info">
          <strong>${escapeHtml(p.title)}</strong>
          <small>${escapeHtml(p.short_spec_label)}</small>
          <small>${formatCny(p.price_cny)} × ${activeOrderDraft.quantity} = ${formatCny(total)}</small>
        </div>
        <div class="cart-item-controls">
          <button type="button" id="draftQtyDec" aria-label="减少">−</button>
          <span>${activeOrderDraft.quantity}</span>
          <button type="button" id="draftQtyInc" aria-label="增加">+</button>
        </div>
      </div>`;

    const providersHtml = providers
      .map(
        (pv) => `
      <label class="provider-option ${selectedProvider === pv.id ? 'is-selected' : ''}">
        <input type="radio" name="paymentProvider" value="${escapeHtml(pv.id)}" ${selectedProvider === pv.id ? 'checked' : ''} />
        <div>
          <strong>${escapeHtml(pv.name)}</strong>
          ${pv.description ? `<div class="cell-sub">${escapeHtml(pv.description)}</div>` : ''}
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
        <p class="support-safe">联系售后 QQ 只需订单号。请勿向任何人发送登录信息或查单码。</p>
        <div class="form-field">
          <label>选择支付渠道</label>
          <div class="provider-select-list">${providersHtml}</div>
        </div>
        <div class="checkout-summary">
          <span>应付总额</span>
          <strong>${formatCny(total)}</strong>
        </div>
        <div class="form-alert" id="checkoutAlert" hidden></div>
        <button type="submit" class="btn-primary btn-block" id="submitOrderBtn">提交订单并获取收款码</button>
      </form>`;

    document.getElementById('draftQtyDec')?.addEventListener('click', () => {
      if (!activeOrderDraft) return;
      activeOrderDraft.quantity = Math.max(1, activeOrderDraft.quantity - 1);
      renderCheckoutDrawer();
    });

    document.getElementById('draftQtyInc')?.addEventListener('click', () => {
      if (!activeOrderDraft) return;
      activeOrderDraft.quantity = Math.min(50, activeOrderDraft.quantity + 1);
      renderCheckoutDrawer();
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
      if (submitting || !activeOrderDraft) return;
      submitting = true;
      const alertEl = document.getElementById('checkoutAlert');
      const submitBtn = document.getElementById('submitOrderBtn');
      if (alertEl) alertEl.hidden = true;
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = '正在创建订单...';
      }

      try {
        const {requestId,...line} = activeOrderDraft;
        const payload = {
          requestId, items: [line],
          contactEmail: document.getElementById('checkoutEmail')?.value || '',
          paymentProvider: selectedProvider,
        };
        const res = await apiRequest('/api/orders', {
          method: 'POST',
          body: JSON.stringify(payload),
        }, 201);
        if (res.ok !== true || typeof res.order?.order_no !== 'string' ||
            !/^[A-Za-z0-9_-]+$/.test(res.order.order_no) || res.order.status !== 'pending') {
          throw new Error('未能确认订单已创建，请先到订单中心核对。');
        }
        activeOrderDraft = null;
        activeCheckoutResult = res;
        openCheckoutDrawer();
      } catch (err) {
        if (alertEl) {
          alertEl.textContent = err.message;
          alertEl.hidden = false;
        }
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = '提交订单并获取收款码';
        }
      } finally {
        submitting = false;
      }
    });
  }

  async function refreshCheckoutOrderStatus(order) {
    const params = new URLSearchParams();
    if (order.lookup_pin) params.set('pin', order.lookup_pin);
    if (order.contact_email) params.set('email', order.contact_email);
    const res = await apiRequest(`/api/orders/${encodeURIComponent(order.order_no)}/status?${params.toString()}`);
    if (activeCheckoutResult && activeCheckoutResult.order.order_no === res.order.order_no) {
      const prevStatus = activeCheckoutResult.order.status;
      activeCheckoutResult = {
        ...activeCheckoutResult,
        order: res.order,
        afterSales: res.afterSales,
      };
      if (prevStatus !== res.order.status || ['paid', 'delivered'].includes(res.order.status)) {
        renderCheckoutReceipt(activeCheckoutResult);
      }
    }
    return res;
  }

  function startCheckoutPolling(order) {
    stopCheckoutPolling();
    if (!['pending', 'verifying'].includes(order.status)) return;
    pollTimerId = setInterval(async () => {
      if (!els.cartDrawer || els.cartDrawer.hidden || !activeCheckoutResult) {
        stopCheckoutPolling();
        return;
      }
      try {
        const res = await refreshCheckoutOrderStatus(order);
        if (['paid', 'delivered', 'refunded'].includes(res.order.status)) {
          stopCheckoutPolling();
          if (['paid', 'delivered'].includes(res.order.status)) {
            showToast('转账核查成功！已在右侧面板展示售后 QQ');
          }
        }
      } catch {
        // silent retry on transient network error
      }
    }, 3000);
  }

  function renderCheckoutReceipt(result) {
    const { order, payment, afterSales } = result;
    const isDelivered = order.status === 'delivered';
    const isVerifying = order.status === 'verifying';
    const isPaid = order.status === 'paid';
    const isPending = order.status === 'pending';
    const isAlipay = order.payment_provider === 'alipay_qr';
    const qrSrc = (payment && payment.qrImage) || (isAlipay ? alipayQrImage : wechatQrImage);
    const channelLabel = isAlipay ? '支付宝' : '微信支付';
    const qqCode = (afterSales && afterSales.qq) || order.after_sales_qq || '';

    const statusText = isDelivered
      ? '已完成发货'
      : isPaid
        ? '转账核查成功'
        : isVerifying
          ? '正在核查转账'
          : '待扫码支付';
    const statusClass = isDelivered || isPaid ? 'status-success' : isVerifying ? 'status-info' : 'status-warning';

    els.cartDrawerBody.innerHTML = `
      <div class="glass-card" style="padding:18px;">
        <div class="order-no-row">
          <strong class="mono">${escapeHtml(order.order_no)}</strong>
          <span class="status-badge ${statusClass}">${statusText}</span>
        </div>
        <div class="cell-sub" style="margin-bottom:12px;">
          查单邮箱：${escapeHtml(order.contact_email)} · 查询码：<code class="inline-code">${escapeHtml(order.lookup_pin)}</code>
        </div>
        <button type="button" class="btn-ghost btn-block support-entry" data-support-open>查看售后 QQ · 人工发货</button>
        <div class="checkout-summary" style="margin-bottom:14px;">
          <span>应付总额</span>
          <strong>${formatCny(order.total_cny)}</strong>
        </div>

        ${
          isPending
            ? `<div class="qr-checkout-panel">
                <div class="tabs-segmented" id="drawerChannelTabs">
                  <button type="button" class="tab-btn ${!isAlipay ? 'is-active' : ''}" data-switch-provider="wechat_qr">微信支付</button>
                  <button type="button" class="tab-btn ${isAlipay ? 'is-active' : ''}" data-switch-provider="alipay_qr">支付宝</button>
                </div>
                <div class="qr-image-frame">
                  <img src="${escapeHtml(qrSrc)}" alt="智算严选${channelLabel}收款码" />
                </div>
                <div class="form-field" style="margin-bottom:10px;">
                  <label for="drawerPayerRef">付款昵称 / 转账单号后 4 位（选填）</label>
                  <input id="drawerPayerRef" type="text" placeholder="例如：尾号 8291 / 已备注单号" />
                </div>
                <button type="button" class="btn-primary btn-block" id="drawerConfirmPaidBtn">已完成付款</button>
              </div>`
            : ''
        }

        ${
          isPaid || isDelivered || (isVerifying && qqCode)
            ? `<div class="qq-inline-alert">
                <div class="qq-verified-badge">${isPaid || isDelivered ? '✓ 转账核查成功 · 收款已到账' : '✓ 已提交付款信息 · 请联系售后核对发货'}</div>
                <strong>请添加售后客服 QQ：${escapeHtml(qqCode)}</strong>
                <p>请复制下方 QQ 号并发送订单号 <code class="inline-code">${escapeHtml(order.order_no)}</code>，核实到账后由售后安排发货。</p>
                <div class="qq-inline-actions">
                  <button type="button" class="btn-primary btn-sm copy-qq-btn" data-qq="${escapeHtml(qqCode)}">一键复制 QQ：${escapeHtml(qqCode)}</button>
                  <button type="button" class="btn-ghost btn-sm copy-orderno-btn" data-order-no="${escapeHtml(order.order_no)}">复制订单号</button>
                </div>
              </div>`
            : isVerifying
              ? `<div class="verifying-panel">
                  <div class="verifying-head">
                    <span class="spinner-ring" aria-hidden="true"></span>
                    <div>
                      <strong>正在核查转账是否成功…</strong>
                      <div class="cell-sub">核对信息：${escapeHtml(order.payment_trade_no || channelLabel)}</div>
                    </div>
                  </div>
                  <p class="cell-sub" style="margin:8px 0 12px;">
                    等待收款核实，您可以刷新状态或联系售后。
                  </p>
                  <button type="button" class="btn-ghost btn-sm btn-block" id="drawerManualCheckBtn">立即刷新核查状态</button>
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

    if (isPending || isVerifying) {
      startCheckoutPolling(order);
    } else {
      stopCheckoutPolling();
    }

    document.querySelectorAll('[data-switch-provider]').forEach((tab) => {
      tab.addEventListener('click', async () => {
        const nextProvider = tab.dataset.switchProvider;
        if (!nextProvider || nextProvider === order.payment_provider) return;
        try {
          const sw = await apiRequest(`/api/orders/${encodeURIComponent(order.order_no)}/switch-channel`, {
            method: 'POST',
            body: JSON.stringify({
              paymentProvider: nextProvider,
              lookupPin: order.lookup_pin,
              contactEmail: order.contact_email,
            }),
          });
          activeCheckoutResult = { ...activeCheckoutResult, order: sw.order, payment: sw.payment };
          renderCheckoutReceipt(activeCheckoutResult);
        } catch (err) {
          showToast(err.message);
        }
      });
    });

    document.getElementById('drawerConfirmPaidBtn')?.addEventListener('click', async () => {
      const btn = document.getElementById('drawerConfirmPaidBtn');
      const paymentRef = document.getElementById('drawerPayerRef')?.value || '';
      if (btn) {
        btn.disabled = true;
        btn.textContent = '正在提交核查...';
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
      } catch (err) {
        showToast(err.message);
        if (btn) {
          btn.disabled = false;
          btn.textContent = '已完成付款';
        }
      }
    });

    document.getElementById('drawerManualCheckBtn')?.addEventListener('click', async () => {
      try {
        const res = await refreshCheckoutOrderStatus(order);
        if (!['paid', 'delivered'].includes(res.order.status)) {
          showToast('暂未查询到到账确认，系统将继续自动核查');
        }
      } catch (err) {
        showToast(err.message);
      }
    });

    els.cartDrawerBody.querySelectorAll('.copy-qq-btn').forEach((btn) => {
      btn.addEventListener('click', () => copyText(btn.dataset.qq || ''));
    });

    els.cartDrawerBody.querySelectorAll('.copy-orderno-btn').forEach((btn) => {
      btn.addEventListener('click', () => copyText(btn.dataset.orderNo || ''));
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
    document.querySelectorAll('.buy-now-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qtyInput = btn.dataset.qtySource ? document.getElementById(btn.dataset.qtySource) : null;
        const qty = qtyInput ? Math.max(1, Number.parseInt(qtyInput.value || '1', 10)) : 1;
        buyNow(btn.dataset.productId, qty);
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
        document.querySelector('a[href="#otherListings"]')?.removeAttribute('hidden');
        document.getElementById('otherListings')?.removeAttribute('hidden');
        seriesGrid.hidden = false;
        homeSearchResultsGrid.hidden = true;
        homeSearchResultsGrid.innerHTML = '';
        if (clearHomeSearchBtn) clearHomeSearchBtn.hidden = true;
        return;
      }

      if (clearHomeSearchBtn) clearHomeSearchBtn.hidden = false;
      document.querySelector('a[href="#otherListings"]')?.setAttribute('hidden','');
      document.getElementById('otherListings')?.setAttribute('hidden','');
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
          const isSoldOut = !p.available;
          return `
          <article class="product-card glass-card ${isSoldOut ? 'is-soldout' : ''}" style="--card-accent:${escapeHtml(p.category_accent || '#60a5fa')}">
            <div class="product-card-top">
              <div class="product-brand-chip"><span>${escapeHtml(p.category_name)}系列</span></div>
              ${p.unavailable ? '<span class="soldout-pill">' + escapeHtml(p.unavailable) + '</span>' : p.badge ? `<span class="product-badge">${escapeHtml(p.badge)}</span>` : ''}
            </div>
            <div class="product-card-body">
              <div class="delivery-row">
                <span class="delivery-tag tag-direct">售后人工发货</span>
              </div>
              <h3 class="product-title"><a href="/product/${escapeHtml(p.slug)}">${escapeHtml(p.title)}${p.title === p.short_spec_label ? '' : ' · ' + escapeHtml(p.short_spec_label)}</a></h3>
              <p class="product-summary">${escapeHtml(p.summary)}</p>
            </div>
            <div class="product-card-footer">
              <div class="price-block">
                <div class="price-row">
                  <span class="price-current">${formatCny(p.price_cny)}</span>
                  ${p.original_price_cny > p.price_cny ? `<span class="price-original">${formatCny(p.original_price_cny)}</span>` : ''}
                </div>
                <span class="stock-meta">${p.unavailable || '可下单'}</span>
              </div>
              <div class="card-actions">
                <a href="/product/${escapeHtml(p.slug)}" class="btn-ghost btn-sm">规格详情</a>
                ${
                  isSoldOut
                    ? `<button type="button" class="btn-primary btn-sm" disabled>${escapeHtml(p.unavailable)}</button>`
                    : `<button type="button" class="btn-primary btn-sm buy-now-btn" data-product-id="${p.id}">立即购买</button>`
                }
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

    // Re-read the selected URL and all escaped templates together. Never
    // interrupt an open checkout (including the QR receipt) or login form.
    if (window.EventSource) {
      const query = new URLSearchParams({category:wsBoot.categorySlug,since:wsBoot.catalogVersion});
      const updates = new EventSource('/api/products/changes?' + query);
      updates.onmessage = () => {
        updates.close();
        const refresh = () => {
          if (els.cartDrawer.hidden && els.authModal.hidden && !support?.open) window.location.reload();
        };
        const observer = new MutationObserver(refresh);
        for (const el of [els.cartDrawer,els.authModal,support]) {
          if (el) observer.observe(el,{attributeFilter:['hidden','open']});
        }
        refresh();
      };
    }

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
      totalCny: document.getElementById('wsTotalCny'),
      qtyInput: document.getElementById('wsQtyInput'),
      qtyMinus: document.getElementById('wsQtyMinus'),
      qtyPlus: document.getElementById('wsQtyPlus'),
      buyNowBtn: document.getElementById('wsBuyNowBtn'),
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
      // Swap the already escaped server-rendered sections. No second formatter
      // or source HTML parser when switching specifications.
      if (p.id !== selectedProduct.id) {
        const template = document.querySelector(`template[data-detail-id="${p.id}"]`);
        if (!template || !wsEls.editorialBody) return;
        const previous = Array.from(wsEls.editorialBody.childNodes);
        wsEls.editorialBody.replaceChildren(template.content);
        template.content.append(...previous);
        template.dataset.detailId = selectedProduct.id;
        wsEls.editorialBody.parentElement.hidden = !wsEls.editorialBody.childElementCount;
        wsEls.editorialBody.hidden = false;
        wsEls.toggleEditorialBtn.textContent = '收起';
        wsEls.toggleEditorialBtn.setAttribute('aria-expanded','true');
      }
      selectedProduct = p;
      wsEls.editorialBody?.closest('.workspace-main')?.classList.toggle('source-copy',p.id<0);
      const isSoldOut = !p.available;
      const eta = p.eta_text || '核实到账后由售后安排发货';
      const discount =
        p.original_price_cny > p.price_cny
          ? ((p.price_cny / p.original_price_cny) * 10).toFixed(1).replace(/\.0$/, '')
          : '';

      if (wsEls.crumbTitle) wsEls.crumbTitle.textContent = p.title;
      if (wsEls.deliveryPill) {
        wsEls.deliveryPill.textContent = '售后人工发货';
        wsEls.deliveryPill.className = `delivery-tag tag-direct`;
      }
      if (wsEls.etaPill) wsEls.etaPill.textContent = eta;
      if (wsEls.badgePill) {
        wsEls.badgePill.textContent = p.badge || '';
        wsEls.badgePill.hidden = !p.badge;
      }
      if (wsEls.title) wsEls.title.textContent = p.title;
      if (wsEls.summary) {
        wsEls.summary.textContent = p.summary;
        wsEls.summary.parentElement.hidden = !p.summary.trim();
      }
      if (wsEls.featurePills) {
        const features = p.features.filter(f=>f.trim());
        wsEls.featurePills.parentElement.hidden = !features.length;
        wsEls.featurePills.innerHTML = features
          .map((f) => `<span class="ws-feature-chip">${escapeHtml(f)}</span>`)
          .join('');
      }
      if (wsEls.metaDelivery) wsEls.metaDelivery.textContent = '售后人工发货';
      if (wsEls.metaEta) wsEls.metaEta.textContent = eta;
      if (wsEls.metaStatus) {
        wsEls.metaStatus.textContent = p.unavailable || '可下单';
        wsEls.metaStatus.className = isSoldOut ? 'status-text-rose' : 'status-text-emerald';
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
        wsEls.stockBadge.className = isSoldOut ? 'status-pill-soldout' : 'status-pill-inline';
        wsEls.stockBadge.innerHTML = `<span class="${isSoldOut ? 'dot-rose' : 'dot-emerald'}"></span>${p.unavailable || '可下单'}`;
      }
      if (wsEls.sidebarEta) wsEls.sidebarEta.textContent = eta;

      document.querySelectorAll('[data-qty-preset]').forEach(chip => { chip.disabled = isSoldOut; });
      if (wsEls.qtyInput) wsEls.qtyInput.disabled = isSoldOut;
      if (wsEls.qtyMinus) wsEls.qtyMinus.disabled = isSoldOut;
      if (wsEls.qtyPlus) wsEls.qtyPlus.disabled = isSoldOut;
      if (wsEls.buyNowBtn) {
        wsEls.buyNowBtn.dataset.productId = String(p.id);
        wsEls.buyNowBtn.disabled = isSoldOut;
        wsEls.buyNowBtn.textContent = p.unavailable ? p.unavailable + ' · 暂不可下单' : '立即购买';
      }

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
          nextUrl.pathname = '/item/' + p.category_slug;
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
      buyNow(selectedProduct.id, getQty());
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
          verifying: ['核查转账中', 'info'],
          paid: ['转账核查成功 · 待发货', 'success'],
          delivered: ['已完成发货', 'success'],
          refunded: ['已退款', 'muted'],
        };
        const [label, tone] = statusMap[o.status] || [o.status, 'muted'];
        const isAlipayOrder = o.payment_provider === 'alipay_qr';
        const orderQrSrc = isAlipayOrder ? alipayQrImage : wechatQrImage;
        const orderChannelName = isAlipayOrder ? '支付宝' : '微信';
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
            <button type="button" class="btn-ghost btn-sm support-entry" data-support-open>查看售后 QQ</button>
            ${
              o.status === 'pending'
                ? `<div class="order-qr-pay-box">
                    <img src="${escapeHtml(orderQrSrc)}" alt="${orderChannelName}收款码" class="order-qr-thumb" />
                    <div class="order-qr-info">
                      <strong>${orderChannelName}收款码 · ${formatCny(o.total_cny)}</strong>
                      <div class="order-qr-form-row" style="margin-top:10px;">
                        <input type="text" class="inline-pay-ref-input" placeholder="选填：付款昵称 / 转账单号后4位" />
                        <button type="button" class="btn-primary btn-sm order-submit-pay-btn" data-order-no="${escapeHtml(o.order_no)}" data-contact-email="${escapeHtml(o.contact_email)}" data-lookup-pin="${escapeHtml(o.lookup_pin || '')}">已完成付款</button>
                      </div>
                    </div>
                  </div>`
                : ''
            }
            ${
              o.status === 'verifying'
                ? o.after_sales_qq
                  ? `<div class="order-info-banner">
                      <div>
                        <strong>已提交付款信息（${escapeHtml(o.payment_trade_no || '扫码付款')}）</strong>
                        <div class="cell-sub">请添加售后客服 <strong>QQ：${escapeHtml(o.after_sales_qq)}</strong> 并发送订单号 <code class="inline-code">${escapeHtml(o.order_no)}</code> 核对到账后发货。</div>
                      </div>
                      <button type="button" class="btn-primary btn-sm copy-qq-btn" data-qq="${escapeHtml(o.after_sales_qq)}">复制 QQ：${escapeHtml(o.after_sales_qq)}</button>
                    </div>`
                  : `<div class="order-info-banner">
                      <div>
                        <strong>正在核查转账是否成功（${escapeHtml(o.payment_trade_no || '等待核账')}）</strong>
                        <div class="cell-sub">等待到账确认，可联系售后核对。</div>
                      </div>
                      <button type="button" class="btn-ghost btn-sm order-refresh-status-btn" data-order-no="${escapeHtml(o.order_no)}" data-contact-email="${escapeHtml(o.contact_email)}" data-lookup-pin="${escapeHtml(o.lookup_pin || '')}">刷新核查状态</button>
                    </div>`
                : ''
            }
            ${
              o.status === 'paid'
                ? `<div class="order-info-banner">
                    <div>
                      <strong>转账核查成功！收款已确认</strong>
                      <div class="cell-sub">请添加售后客服 <strong>QQ：${escapeHtml(o.after_sales_qq || '')}</strong> 并发送订单号 <code class="inline-code">${escapeHtml(o.order_no)}</code> 获取发货。</div>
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
          await apiRequest(`/api/orders/${encodeURIComponent(btn.dataset.orderNo)}/submit-payment`, {
            method: 'POST',
            body: JSON.stringify({
              contactEmail: btn.dataset.contactEmail,
              lookupPin: btn.dataset.lookupPin,
              paymentRef,
            }),
          });
          showToast('已提交付款信息，正在核查到账状态');
          window.location.reload();
        } catch (err) {
          showToast(err.message);
          btn.disabled = false;
        }
      });
    });
    document.querySelectorAll('.order-refresh-status-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const params = new URLSearchParams();
          if (btn.dataset.lookupPin) params.set('pin', btn.dataset.lookupPin);
          if (btn.dataset.contactEmail) params.set('email', btn.dataset.contactEmail);
          const res = await apiRequest(`/api/orders/${encodeURIComponent(btn.dataset.orderNo)}/status?${params.toString()}`);
          if (['paid', 'delivered'].includes(res.order.status)) {
            window.location.reload();
          } else {
            showToast('暂未查询到到账确认，请稍后再试');
          }
        } catch (err) {
          showToast(err.message);
        }
      });
    });
  }

  // Admin Page Handlers
  const adminTabOrders = document.getElementById('adminTabOrders');
  const adminTabProducts = document.getElementById('adminTabProducts');
  const adminOrderFilter = document.getElementById('adminOrderFilter');

  if (adminTabOrders || adminTabProducts) {
    function switchAdminTab(tab) {
      const showProducts = tab === 'products';
      if (adminTabOrders) adminTabOrders.hidden = showProducts;
      if (adminTabProducts) adminTabProducts.hidden = !showProducts;
      document.querySelectorAll('[data-admin-tab]').forEach((el) => {
        el.classList.toggle('is-active', el.dataset.adminTab === tab);
      });
      try {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set('tab', tab);
        window.history.replaceState({}, '', nextUrl.toString());
      } catch {
        // ignore
      }
    }

    document.querySelectorAll('[data-admin-tab]').forEach((tabEl) => {
      tabEl.addEventListener('click', (e) => {
        e.preventDefault();
        switchAdminTab(tabEl.dataset.adminTab);
      });
    });

    adminOrderFilter?.querySelectorAll('[data-status-filter]').forEach((btn) => {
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

    document.querySelectorAll('.confirm-paid-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        try {
          await apiRequest(`/api/admin/orders/${encodeURIComponent(btn.dataset.orderNo)}/confirm-paid`, {
            method: 'POST',
            body: JSON.stringify({}),
          });
          showToast('已确认收款');
          window.location.href = '/admin?tab=orders';
        } catch (err) {
          showToast(err.message);
          btn.disabled = false;
        }
      });
    });

    document.querySelectorAll('.delete-order-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const orderNo = btn.dataset.orderNo;
        if (!window.confirm(`确定要永久删除订单 ${orderNo} 吗？删除后不可恢复。`)) return;
        btn.disabled = true;
        try {
          await apiRequest(`/api/admin/orders/${encodeURIComponent(orderNo)}`, { method: 'DELETE' });
          showToast(`订单 ${orderNo} 已删除`);
          window.location.href = '/admin?tab=orders';
        } catch (err) {
          showToast(err.message);
          btn.disabled = false;
        }
      });
    });

    document.querySelectorAll('.open-fulfill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentOrderNo = btn.dataset.orderNo;
        if (fulfillOrderNoTitle) fulfillOrderNoTitle.textContent = currentOrderNo;
        if (fulfillTargetHint) {
          fulfillTargetHint.textContent = btn.dataset.target
            ? `直充目标账号：${btn.dataset.target}`
            : '售后人工发货';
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
        window.location.href = '/admin?tab=orders';
      } catch (err) {
        if (fulfillAlert) {
          fulfillAlert.textContent = err.message;
          fulfillAlert.hidden = false;
        }
      }
    });

    const adminProducts = Array.isArray(window.__ADMIN_PRODUCTS__) ? window.__ADMIN_PRODUCTS__ : [];
    const adminProductMap = new Map(adminProducts.map((p) => [Number(p.id), p]));
    const filters = ['adminSearch','adminCategory','adminSource','adminStatus'].map(id=>document.getElementById(id));
    function filterProducts() {
      const [query,category,source,status] = filters.map(el=>el.value.trim().toLowerCase());
      let count = 0;
      for (const row of document.querySelectorAll('[data-product-row]')) {
        const p = adminProductMap.get(Number(row.dataset.productRow));
        const state = !p.is_active ? 'hidden' : p.available ? 'available' : 'blocked';
        row.hidden = !!((category && p.category_slug!==category) || (source && p.source!==source) ||
          (status && status!==state) || ![p.title,p.short_spec_label,p.code,p.category_name,p.summary]
            .join(' ').toLowerCase().includes(query));
        if (!row.hidden) count++;
      }
      document.getElementById('adminResult').textContent = `共 ${count} 项`;
    }
    filters.forEach(el=>el?.addEventListener('input',filterProducts));

    const productModal = document.getElementById('productModal');
    const productForm = document.getElementById('productForm');
    const productSubmit = document.getElementById('productSubmitBtn');
    let savingProduct = false;
    let initialValues;

    async function updateProduct(product,patch,method='PATCH') {
      if (savingProduct) return;
      savingProduct = true;
      productForm.inert = true;
      productSubmit.textContent = '正在保存…';
      try {
        const result = product
          ? await apiRequest(`/api/admin/products/${product.id}`,{
              method,body:JSON.stringify({...patch,editVersion:product.editVersion}),
            },200)
          : await apiRequest('/api/admin/products',{method:'POST',body:JSON.stringify(patch)},201);
        const valid = method==='DELETE' ? result.deletedId===product.id
          : result.product?.editVersion && (!product || result.product.id===product.id);
        if (!result.ok || !valid) {
          throw new Error('未收到有效的保存结果，请核对商品后重试。');
        }
        window.removeEventListener('beforeunload',protectDraft);
        window.location.href = '/admin?tab=products';
      } catch (error) {
        savingProduct = false;
        productForm.inert = false;
        productSubmit.textContent = '保存商品';
        throw error;
      }
    }
    for (const row of document.querySelectorAll('[data-product-row]')) {
      const p = adminProductMap.get(Number(row.dataset.productRow));
      const price = row.querySelector('.price-input');
      const stock = row.querySelector('.stock-input');
      row.querySelector('.save-product-btn').addEventListener('click',async()=>{
        if (!price.value || !price.reportValidity() || (stock && (!stock.value || !stock.reportValidity()))) {
          return showToast('请核对售价和数量');
        }
        const patch = {};
        if (Number(price.value)!==p.price_cny) patch.price_cny=Number(price.value);
        if (stock && Number(stock.value)!==p.stock) patch.stock=Number(stock.value);
        try { await updateProduct(p,patch); } catch (err) { showToast(err.message); }
      });
      row.querySelector('.toggle-soldout-btn')?.addEventListener('click',async()=>{
        if (!p.stock) {
          stock.select();
          return showToast('请填写可售数量后保存');
        }
        try { await updateProduct(p,{stock:0}); } catch (err) { showToast(err.message); }
      });
      const listing = row.querySelector('.toggle-listing-btn');
      listing.addEventListener('click',async e=>{
        const action = p.is_active ? '下架' : '上架';
        if (!window.confirm(`确定${action}「${e.currentTarget.dataset.productTitle}」吗？历史订单保持不变。`)) return;
        try { await updateProduct(p,{is_active:p.is_active ? 0 : 1}); }
        catch (err) { showToast(err.message); }
      });
      row.querySelector('.delete-product-btn').addEventListener('click',async()=>{
        if (!window.confirm(`确定删除「${listing.dataset.productTitle}」吗？\n商品将从后台和前台移除，无法重新上架。历史订单会保留。`)) return;
        try { await updateProduct(p,{confirmDelete:true},'DELETE'); }
        catch (err) { showToast(err.message); }
      });
    }

    const productModalTitle = document.getElementById('productModalTitle');
    const productModalAlert = document.getElementById('productModalAlert');
    const pmFields = {
      id: document.getElementById('pmProductId'),
      category: document.getElementById('pmCategory'),
      deliveryType: document.getElementById('pmDeliveryType'),
      title: document.getElementById('pmTitle'),
      shortLabel: document.getElementById('pmShortLabel'),
      badge: document.getElementById('pmBadge'),
      price: document.getElementById('pmPrice'),
      origPrice: document.getElementById('pmOrigPrice'),
      stock: document.getElementById('pmStock'),
      summary: document.getElementById('pmSummary'),
      features: document.getElementById('pmFeatures'),
      detail: document.getElementById('pmDetail'),
      extraNote: document.getElementById('pmExtraNote'),
    };

    const seriesOptions = pmFields.category?.innerHTML;
    const values = () => JSON.stringify(Object.values(pmFields).map(field=>field.value));
    function protectDraft(event) {
      if (values()===initialValues) return;
      event.preventDefault();
      event.returnValue = true;
    }
    function closeEditor() {
      if (savingProduct || (values()!==initialValues && !window.confirm('放弃未保存的商品修改？'))) return;
      window.removeEventListener('beforeunload',protectDraft);
      productModal.close();
    }
    function openProductModal(product = null) {
      if (!productModal || productModal.open || savingProduct) return;
      if (productModalAlert) productModalAlert.hidden = true;
      const demand = product?.source==='xihu';
      pmFields.category.innerHTML=seriesOptions;
      pmFields.category.disabled=demand;
      const category = product?.category_slug || document.getElementById('adminCategory').value;
      pmFields.category.value = category;
      // Keep an existing legacy category selectable only for its own product.
      if (product && !pmFields.category.value) {
        pmFields.category.add(new Option(product.category_name+'系列',category,false,true));
      }
      pmFields.stock.disabled=demand;
      pmFields.stock.closest('.form-field').hidden=demand;
      pmFields.extraNote.value=product?.extraNote ?? '';
      document.getElementById('pmHint').hidden=!demand;
      if (product) {
        if (productModalTitle) productModalTitle.textContent = `编辑商品：${product.title}`;
        pmFields.id.value = String(product.id);
        pmFields.deliveryType.value = 'manual_qq';
        pmFields.title.value = product.title;
        pmFields.shortLabel.value = product.short_spec_label || '';
        pmFields.badge.value = product.badge || '';
        pmFields.price.value = String(product.price_cny);
        pmFields.origPrice.value = String(product.original_price_cny || 0);
        pmFields.stock.value = demand ? '' : String(product.stock);
        pmFields.summary.value = product.summary || '';
        pmFields.features.value = (product.features || []).join('\n');
        pmFields.detail.value = product.detailText;
      } else {
        if (productModalTitle) productModalTitle.textContent = '新增商品';
        pmFields.id.value = '';
        pmFields.deliveryType.value = 'manual_qq';
        pmFields.title.value = '';
        pmFields.shortLabel.value = '';
        pmFields.badge.value = '';
        pmFields.price.value = '';
        pmFields.origPrice.value = '0';
        pmFields.stock.value = '';
        pmFields.summary.value = '';
        pmFields.features.value = '';
        pmFields.detail.value = '';
      }
      initialValues = values();
      productModal.showModal();
      productModal.scrollTop=0;
      window.addEventListener('beforeunload',protectDraft);
    }

    document.getElementById('openAddProductBtn')?.addEventListener('click', () => openProductModal(null));
    document.querySelectorAll('.edit-product-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = adminProductMap.get(Number(btn.dataset.productId));
        if (p) openProductModal(p);
      });
    });
    document.getElementById('closeProductModalBtn')?.addEventListener('click',closeEditor);
    productModal?.addEventListener('cancel', (e) => {
      e.preventDefault();
      closeEditor();
    });

    // Only the save button commits changes. Leave Enter to IMEs and multiline fields.
    productForm?.addEventListener('submit',e=>e.preventDefault());
    productSubmit?.addEventListener('click', async () => {
      if (savingProduct || !productForm.reportValidity()) return;
      if (productModalAlert) productModalAlert.hidden = true;
      const pid = pmFields.id.value.trim();
      const payload = {
        category_slug: pmFields.category.value,
        title: pmFields.title.value,
        short_spec_label: pmFields.shortLabel.value,
        badge: pmFields.badge.value,
        price_cny: Number(pmFields.price.value),
        original_price_cny: Number(pmFields.origPrice.value || 0),
        stock: pmFields.stock.value === '' ? null : Number(pmFields.stock.value),
        extraNote: pmFields.extraNote.value,
        summary: pmFields.summary.value,
        featuresText: pmFields.features.value,
        detailText: pmFields.detail.value,
      };
      try {
        if (pid) {
          const p = adminProductMap.get(Number(pid));
          const initial = {...p,featuresText:p.features.join('\n')};
          if (p.source==='xihu') delete payload.stock;
          for (const k of Object.keys(payload)) if (payload[k]===initial[k]) delete payload[k];
          await updateProduct(p,payload);
        } else {
          await updateProduct(null,payload);
        }
      } catch (err) {
        if (productModalAlert) {
          productModalAlert.textContent = err.message;
          productModalAlert.hidden = false;
        }
      }
    });
  }

  bindProductButtons();
  bindOrderCardActions();
})();
