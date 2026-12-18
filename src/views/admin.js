import { renderOriginalNotes } from './original-notes.js';
import { config } from '../config.js';
import { escapeHtml, formatCny, formatDateTime, getStatusMeta, safeJsonForScript } from '../utils.js';

export function renderAdminPage({
  user,
  stats,
  orders,
  products,
  categories = [],
  localCategories = [],
  providers,
  activeTab = 'orders',
}) {
  if (!user || user.role !== 'admin') {
    return `
    <section class="admin-section">
      <div class="container">
        <div class="auth-card glass-card">
          <span class="section-eyebrow">ADMIN CONSOLE</span>
          <h1>商家管理后台</h1>
          <p class="auth-sub">
            ${
              user
                ? `当前登录账号（${escapeHtml(user.email)}）不是管理员，请退出后使用管理员账号登录。`
                : '请先登录管理员账号以管理订单发货、商品目录与支付通道状态。'
            }
          </p>
          <div class="auth-logged-actions">
            ${
              user
                ? '<a href="/" class="btn-ghost">返回首页</a>'
                : '<a href="/auth?redirect=/admin" class="btn-primary">前往管理员登录</a>'
            }
          </div>
        </div>
      </div>
    </section>`;
  }

  const isProductsTab = activeTab === 'products';
  const filterCategories = [...categories,...localCategories.filter(c=>products.some(p=>p.category_slug===c.slug) &&
    !categories.some(g=>g.slug===c.slug))];

  return `
  <section class="admin-section">
    <div class="container">
      <div class="page-head">
        <span class="section-eyebrow">ADMINISTRATION</span>
        <h1>商家管理后台</h1>
        <p>在售目录包含 ${stats.sourceProducts} 项西湖规格和 ${stats.localProducts} 项自营商品。</p>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card glass-card">
          <small>有效成交总额</small>
          <strong>${formatCny(stats.totalRevenue)}</strong>
        </div>
        <div class="kpi-card glass-card">
          <small>累计订单数</small>
          <strong>${stats.totalOrders}</strong>
        </div>
        <div class="kpi-card glass-card">
          <small>待核账 / 待发货</small>
          <strong class="kpi-highlight">${stats.pendingFulfillment}</strong>
        </div>
        <div class="kpi-card glass-card">
          <small>可下单 / 已展示</small>
          <strong>${stats.availableProducts} / ${stats.listedProducts}</strong>
        </div>
      </div>

      <!-- Admin Navigation Bar -->
      <nav class="admin-nav-tabs glass-card" aria-label="后台功能导航">
        <a
          href="/admin?tab=orders"
          class="admin-nav-btn ${!isProductsTab ? 'is-active' : ''}"
          data-admin-tab="orders"
        >
          <span>订单管理</span>
          <span class="pill-count">${orders.length}</span>
        </a>
        <a
          href="/admin?tab=products"
          class="admin-nav-btn ${isProductsTab ? 'is-active' : ''}"
          data-admin-tab="products"
        >
          <span>商品管理</span>
          <span class="pill-count">${products.length}</span>
        </a>
      </nav>

      <!-- Tab 1: Orders Management -->
      <div id="adminTabOrders" ${isProductsTab ? 'hidden' : ''}>
        <div class="admin-panel glass-card">
          <div class="admin-panel-head">
            <h2>订单管理与发货处理</h2>
            <div class="filter-pills-mini" id="adminOrderFilter">
              <button type="button" class="mini-pill is-active" data-status-filter="all">全部订单</button>
              <button type="button" class="mini-pill" data-status-filter="verifying">待核账发货</button>
              <button type="button" class="mini-pill" data-status-filter="paid">已核实待发货</button>
              <button type="button" class="mini-pill" data-status-filter="pending">待支付</button>
              <button type="button" class="mini-pill" data-status-filter="delivered">已完成</button>
            </div>
          </div>

          <div class="table-wrap">
            <table class="admin-table" id="adminOrdersTable">
              <thead>
                <tr>
                  <th>订单号 / 时间</th>
                  <th>商品详情</th>
                  <th>金额 / 联系邮箱</th>
                  <th>状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                ${
                  orders.length === 0
                    ? '<tr><td colspan="5" class="table-empty">暂无订单记录</td></tr>'
                    : orders
                        .map((o) => {
                          const sm = getStatusMeta(o.status);
                          const itemSummary = (o.items || []).map((i) => `${i.product_title} ×${i.quantity}`).join('；');
                          return `
                          <tr data-order-status="${escapeHtml(o.status)}" data-order-row="${escapeHtml(o.order_no)}">
                            <td>
                              <div class="mono"><strong>${escapeHtml(o.order_no)}</strong></div>
                              <div class="cell-sub">${escapeHtml(formatDateTime(o.created_at))}</div>
                            </td>
                            <td>
                              <div>${escapeHtml(itemSummary)}</div>
                              ${o.target_account ? `<div class="cell-sub">备注账号: <code>${escapeHtml(o.target_account)}</code></div>` : ''}
                            </td>
                            <td>
                              <div><strong>${formatCny(o.total_cny)}</strong></div>
                              <div class="cell-sub">${escapeHtml(o.contact_email)}</div>
                              ${o.payment_trade_no ? `<div class="cell-sub">付款备注: ${escapeHtml(o.payment_trade_no)}</div>` : ''}
                            </td>
                            <td>
                              <span class="status-badge status-${escapeHtml(sm.tone)}">${escapeHtml(sm.label)}</span>
                            </td>
                            <td>
                              <div class="table-actions">
                                ${
                                  o.status === 'pending' || o.status === 'verifying'
                                    ? `<button type="button" class="btn-ghost btn-xs confirm-paid-btn" data-order-no="${escapeHtml(o.order_no)}">确认收款</button>`
                                    : ''
                                }
                                <button
                                  type="button"
                                  class="btn-primary btn-xs open-fulfill-btn"
                                  data-order-no="${escapeHtml(o.order_no)}"
                                  data-status="${escapeHtml(o.status)}"
                                  data-delivery="${escapeHtml(o.delivery_content || '')}"
                                  data-note="${escapeHtml(o.admin_note || '')}"
                                  data-target="${escapeHtml(o.target_account || '')}"
                                >处理 / 发货</button>
                                <button
                                  type="button"
                                  class="btn-danger btn-xs delete-order-btn"
                                  data-order-no="${escapeHtml(o.order_no)}"
                                >删除</button>
                              </div>
                            </td>
                          </tr>`;
                        })
                        .join('')
                }
              </tbody>
            </table>
          </div>
        </div>

        <div class="admin-panel glass-card">
          <div class="admin-panel-head">
            <h2>自动核账监听 &amp; 支付网关状态</h2>
            <span class="cell-sub">监听接口：/api/payments/notify/qr-listener</span>
          </div>
          <div class="order-info-banner" style="margin-top:0;margin-bottom:14px;">
            <div>
              <strong>个人收款码自动核查状态：${config.qrListenerSecret ? '已开启自动监听验签' : '未配置 QR_LISTENER_SECRET（当前由后台手动点击「确认收款」）'}</strong>
              <div class="cell-sub">手机端收款监控软件将收款金额与备注 POST 至 <code class="inline-code">${escapeHtml(config.siteUrl)}/api/payments/notify/qr-listener</code>（携带请求头 <code class="inline-code">x-listener-secret</code>），即可自动核查到账。</div>
            </div>
          </div>
          <div class="provider-grid">
            ${providers
              .map(
                (pv) => `
            <div class="provider-card">
              <div class="provider-top">
                <strong>${escapeHtml(pv.name)}</strong>
                <span class="status-badge ${pv.enabled ? 'status-success' : 'status-muted'}">${pv.enabled ? '已启用' : '待配置密钥'}</span>
              </div>
              <p>${escapeHtml(pv.description || '已启用扫码收款通道')}</p>
            </div>`
              )
              .join('')}
          </div>
        </div>
      </div>

      <!-- Tab 2: Products Management -->
      <div id="adminTabProducts" ${!isProductsTab ? 'hidden' : ''}>
        <div class="admin-panel glass-card">
          <div class="admin-panel-head">
            <div>
              <h2>商品管理</h2>
              <span class="cell-sub">按需规格由售后人工发货。保存后同步网页与新订单，历史订单不变。</span>
            </div>
            <button type="button" class="btn-primary btn-sm" id="openAddProductBtn">+ 新增自营商品</button>
          </div>

          <div class="catalog-filters">
            <input id="adminSearch" type="search" placeholder="搜索名称、规格或编码" aria-label="搜索商品" />
            <select id="adminCategory" aria-label="筛选系列">
              <option value="">全部系列</option>
              ${filterCategories.map(c=>`<option value="${escapeHtml(c.slug)}">${escapeHtml(c.name)}</option>`).join('')}
            </select>
            <select id="adminSource" aria-label="筛选来源">
              <option value="">全部来源</option><option value="xihu">西湖</option><option value="local">自营</option>
            </select>
            <select id="adminStatus" aria-label="筛选状态">
              <option value="">全部状态</option><option value="available">可下单</option>
              <option value="blocked">暂停接单</option><option value="hidden">已下架</option>
            </select>
            <span class="cell-sub" id="adminResult" aria-live="polite">共 ${products.length} 项</span>
          </div>
          <div class="table-wrap">
            <table class="admin-table" id="adminProductsTable">
              <thead>
                <tr><th>系列 / 来源</th><th>商品与规格</th><th>售价（元）</th><th>接单方式</th><th>状态</th><th>操作</th></tr>
              </thead>
              <tbody>
                ${products.map(p=>{
                  const demand=p.source==='xihu';
                  const disabled=p.editable?'':'disabled';
                  const title=p.title===p.short_spec_label?p.title:p.title+' · '+p.short_spec_label;
                  return `
                <tr data-product-row="${p.id}">
                  <td>${escapeHtml(p.category_name)}<div class="cell-sub">${demand?'西湖':'自营'}</div></td>
                  <td>
                    <strong>${escapeHtml(p.title)}</strong>
                    <div>${escapeHtml(p.short_spec_label)}</div>
                    <div class="cell-sub">${escapeHtml(p.code)}${p.lockedFields.length?' · 人工维护':''}</div>
                  </td>
                  <td><input aria-label="售价" type="number" step="0.01" min="0.01" class="inline-input price-input" value="${p.price_cny}" ${disabled} /></td>
                  <td>${demand?'按需接单':`自营 <input aria-label="自营可售数量" type="number" step="1" min="0" class="inline-input stock-input" value="${p.stock}" ${disabled} />`}</td>
                  <td><span class="status-badge ${p.available?'status-success':'status-danger'}">${escapeHtml(p.unavailable || '可下单')}</span></td>
                  <td>
                    <div class="table-actions">
                      ${p.is_active?`<a class="btn-ghost btn-xs" href="/product/${escapeHtml(p.slug)}" target="_blank" rel="noopener">详情</a>`:''}
                      <button type="button" class="btn-ghost btn-xs save-product-btn" data-product-id="${p.id}" ${disabled}>保存</button>
                      <button type="button" class="btn-primary btn-xs edit-product-btn" data-product-id="${p.id}" ${disabled}>编辑</button>
                      ${!demand && p.is_active?`<button type="button" class="btn-ghost btn-xs toggle-soldout-btn" data-product-id="${p.id}" data-is-soldout="${p.stock===0?'1':'0'}" ${disabled}>${p.stock===0?'填写数量':'暂停接单'}</button>`:''}
                      <button type="button" class="btn-danger btn-xs delete-product-btn" data-product-id="${p.id}" data-product-title="${escapeHtml(title)}" ${disabled}>${p.is_active?'下架':'上架'}</button>
                    </div>
                  </td>
                </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <!-- Admin Fulfillment Modal -->
    <div class="modal-backdrop" id="fulfillModal" hidden>
      <div class="modal-card glass-card" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3>处理订单：<span id="fulfillOrderNoTitle" class="mono"></span></h3>
          <button type="button" class="icon-close" id="closeFulfillBtn">✕</button>
        </div>
        <form id="fulfillForm" class="stack-form">
          <div class="cell-sub" id="fulfillTargetHint"></div>
          <div class="form-field">
            <label for="fulfillStatusSelect">更新订单状态</label>
            <select id="fulfillStatusSelect" name="status">
              <option value="delivered">确认已收款并完成发货 (delivered)</option>
              <option value="paid">已核实收款 · 处理中 (paid)</option>
              <option value="verifying">已提交付款待核账 (verifying)</option>
              <option value="pending">待支付 (pending)</option>
              <option value="refunded">已退款关闭 (refunded)</option>
            </select>
          </div>
          <div class="form-field">
            <label for="fulfillDeliveryText">交付内容 / 卡密 / 直充完成回执（留空则自动生成标准回执）</label>
            <textarea id="fulfillDeliveryText" rows="5" placeholder="填写非敏感交付回执，请勿录入登录凭据"></textarea>
          </div>
          <div class="form-field">
            <label for="fulfillAdminNote">内部备注（仅后台可见）</label>
            <input id="fulfillAdminNote" type="text" placeholder="例如：已通过微信核对到账并直充" />
          </div>
          <div class="form-alert" id="fulfillAlert" hidden></div>
          <button type="submit" class="btn-primary btn-block">保存并更新订单</button>
        </form>
      </div>
    </div>

    <!-- Admin Add / Edit Product Modal -->
    <div class="modal-backdrop" id="productModal" hidden>
      <div class="modal-card glass-card product-modal" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3 id="productModalTitle">新增商品</h3>
          <button type="button" class="icon-close" id="closeProductModalBtn">✕</button>
        </div>
        <form id="productForm" class="stack-form">
          <input type="hidden" id="pmProductId" value="" />
          <div class="modal-grid-2">
            <div class="form-field">
              <label for="pmCategory">所属系列 *</label>
              <select id="pmCategory" required>
                ${localCategories.map((c) => `<option value="${escapeHtml(c.slug)}">${escapeHtml(c.name)}系列</option>`).join('')}
              </select>
            </div>
            <div class="form-field">
              <label for="pmDeliveryType">交付模式 *</label>
              <select id="pmDeliveryType" disabled>
                <option value="manual_qq">售后 QQ 人工发货</option>
              </select>
            </div>
          </div>
          <div class="form-field">
            <label for="pmTitle">商品名称 *</label>
            <input id="pmTitle" type="text" required maxlength="120" placeholder="例如：【成品号】Claude Pro 1个月" />
          </div>
          <div class="modal-grid-2">
            <div class="form-field">
              <label for="pmShortLabel">规格短标签 *</label>
              <input id="pmShortLabel" required type="text" placeholder="例如：Pro 1个月" />
            </div>
            <div class="form-field">
              <label for="pmBadge">角标（可选）</label>
              <input id="pmBadge" type="text" placeholder="例如：限时特惠 / 热销" />
            </div>
          </div>
          <div class="modal-grid-3">
            <div class="form-field">
              <label for="pmPrice">售价 (￥) *</label>
              <input id="pmPrice" type="number" step="0.01" min="0.01" required />
            </div>
            <div class="form-field">
              <label for="pmOrigPrice">原价划线价 (￥，0 为不显示)</label>
              <input id="pmOrigPrice" type="number" step="0.01" min="0" value="0" />
            </div>
            <div class="form-field">
              <label for="pmStock">自营可售数量 *</label>
              <input id="pmStock" type="number" step="1" min="0" required />
            </div>
          </div>
          <div class="form-field">
            <label for="pmEta">预计时效</label>
            <input id="pmEta" type="text" readonly placeholder="核实到账后由售后安排发货" />
          </div>
          <div class="form-field">
            <label for="pmSummary">商品简介 *</label>
            <textarea id="pmSummary" rows="2" required placeholder="简短描述产品权益与适用范围..."></textarea>
          </div>
          <div class="form-field">
            <label for="pmFeatures">权益标签（每行一条，最多建议 3 条）</label>
            <textarea id="pmFeatures" rows="2" placeholder="独享账号&#10;质保 30 天"></textarea>
          </div>
          <div class="form-field">
            <label for="pmDetail">商品详情与说明</label>
            <textarea id="pmDetail" rows="4" placeholder="填写发货格式、登录要求、质保范围等详细说明..."></textarea>
          </div>
          <div class="form-field" hidden>
            <label for="pmExtraNote">补充说明（来源原文）</label>
            <textarea id="pmExtraNote" rows="3" readonly></textarea>
          </div>
          <div class="form-field">
            <label for="pmNote">购买须知</label>
            <textarea id="pmNote" rows="3"></textarea>
          </div>
          ${products.map(p=>renderOriginalNotes(p)).join('')}
          <div class="cell-sub" id="pmHint">仅保存修改的字段。西湖规格的人工修改将保留，系列和交付方式固定。</div>
          <div class="form-alert" id="productModalAlert" hidden></div>
          <button type="submit" class="btn-primary btn-block" id="productSubmitBtn">保存商品</button>
        </form>
      </div>
    </div>
  </section>
  <script>window.__ADMIN_PRODUCTS__ = ${safeJsonForScript(products)};</script>`;
}
