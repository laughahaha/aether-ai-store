import { config } from '../config.js';
import { escapeHtml, formatCny, formatDateTime, getStatusMeta } from '../utils.js';

export function renderAdminPage({ user, stats, orders, products, providers, syncStatus = null }) {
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
                : '请先登录管理员账号以管理订单发货、商品库存与支付通道状态。'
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

  return `
  <section class="admin-section">
    <div class="container">
      <div class="page-head">
        <span class="section-eyebrow">ADMINISTRATION</span>
        <h1>订单发货与商品运营后台</h1>
        <p>实时处理「官方直充 / 家庭组」待发货订单、管理 ${products.length} 款 SKU 库存价格，以及查看支付网关适配器接入状态。</p>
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
          <small>注册用户数</small>
          <strong>${stats.totalUsers}</strong>
        </div>
      </div>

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
                <th>商品与目标账号</th>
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
                        <tr data-order-status="${escapeHtml(o.status)}">
                          <td>
                            <div class="mono"><strong>${escapeHtml(o.order_no)}</strong></div>
                            <div class="cell-sub">${escapeHtml(formatDateTime(o.created_at))}</div>
                          </td>
                          <td>
                            <div>${escapeHtml(itemSummary)}</div>
                            ${o.target_account ? `<div class="cell-sub">直充账号: <code>${escapeHtml(o.target_account)}</code></div>` : ''}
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
          <h2>商品价格与库存管理</h2>
          <span class="cell-sub">修改后即时同步前台页面与搜索引擎结构化报价</span>
        </div>
        <div class="table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>分类</th>
                <th>商品名称</th>
                <th>交付模式</th>
                <th>售价 (￥)</th>
                <th>库存</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${products
                .map(
                  (p) => `
              <tr data-product-row="${p.id}">
                <td>${escapeHtml(p.category_name)}</td>
                <td><strong>${escapeHtml(p.title)}</strong></td>
                <td>${p.delivery_type === 'direct_recharge' ? '官方直充/家庭组' : '自动发卡'}</td>
                <td><input type="number" step="0.01" min="0.01" class="inline-input price-input" value="${p.price_cny}" /></td>
                <td><input type="number" step="1" min="0" class="inline-input stock-input" value="${p.stock}" /></td>
                <td><button type="button" class="btn-ghost btn-xs save-product-btn" data-product-id="${p.id}">保存</button></td>
              </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="admin-panel glass-card">
        <div class="admin-panel-head">
          <div>
            <h2>XIHU 每日 00:00 / 12:00 自动库存核对</h2>
            <span class="cell-sub">自动抓取 https://xihu.chat/ 实时库存，缺货商品自动标注「售罄」并拦截下单</span>
          </div>
          <button type="button" class="btn-primary btn-sm" id="adminSyncXihuBtn">立即核对 XIHU 库存</button>
        </div>
        <div class="order-info-banner" style="margin-top:0;">
          <div>
            ${
              syncStatus
                ? `<strong>上次核对时段：${escapeHtml(syncStatus.slot || '-')}（${escapeHtml(formatDateTime(syncStatus.lastRunAt))}）</strong>
                   <div class="cell-sub">核查规格：${syncStatus.checkedCount || 0} 个 · 本次变更：${syncStatus.updatedCount || 0} 个 · 当前售罄 SKU：${escapeHtml((syncStatus.soldOutSlugs || []).join('、') || '无')}</div>`
                : '<strong>尚未执行过自动核对（将在 00:00 / 12:00 北京时间自动运行，或点击右侧按钮立即核对）</strong>'
            }
          </div>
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
            <div class="cell-sub">手机端收款监控软件（如 VMQ / Tasker / 通知监听）将收款金额与备注 POST 至 <code class="inline-code">${escapeHtml(config.siteUrl)}/api/payments/notify/qr-listener</code>（携带请求头 <code class="inline-code">x-listener-secret</code>），系统即可自动核查到账并在买家右侧面板弹出售后 QQ。</div>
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
            <p>${escapeHtml(pv.description)}</p>
          </div>`
            )
            .join('')}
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
            <textarea id="fulfillDeliveryText" rows="5" placeholder="输入账号密码、兑换卡密或直充完成说明..."></textarea>
          </div>
          <div class="form-field">
            <label for="fulfillAdminNote">内部备注（仅后台可见）</label>
            <input id="fulfillAdminNote" type="text" placeholder="例如：已通过美区卡完成代充" />
          </div>
          <div class="form-alert" id="fulfillAlert" hidden></div>
          <button type="submit" class="btn-primary btn-block">保存并更新订单</button>
        </form>
      </div>
    </div>
  </section>`;
}
