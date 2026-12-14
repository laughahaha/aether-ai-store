import { config } from '../config.js';
import { escapeHtml, formatCny, formatDateTime, getStatusMeta } from '../utils.js';

export function renderOrderCardHtml(order) {
  const statusMeta = getStatusMeta(order.status);
  const itemsText = (order.items || [])
    .map((item) => `<span class="order-item-chip">${escapeHtml(item.product_title)} × ${item.quantity} (${formatCny(item.subtotal_cny)})</span>`)
    .join('');

  return `
  <article class="order-card glass-card">
    <div class="order-card-head">
      <div>
        <div class="order-no-row">
          <strong class="mono">${escapeHtml(order.order_no)}</strong>
          <span class="status-badge status-${escapeHtml(statusMeta.tone)}">${escapeHtml(statusMeta.label)}</span>
        </div>
        <div class="order-meta-line">
          <span>下单时间：${escapeHtml(formatDateTime(order.created_at))}</span>
          <span>邮箱：${escapeHtml(order.contact_email)}</span>
          ${order.lookup_pin ? `<span>查询码：<code class="inline-code">${escapeHtml(order.lookup_pin)}</code></span>` : ''}
        </div>
      </div>
      <div class="order-total-box">
        <small>订单总额</small>
        <strong>${formatCny(order.total_cny)}</strong>
      </div>
    </div>

    <div class="order-items-row">${itemsText}</div>

    ${
      order.target_account
        ? `<div class="order-target-line">直充目标账号：<code class="inline-code">${escapeHtml(order.target_account)}</code></div>`
        : ''
    }

    ${
      order.status === 'pending'
        ? (() => {
            const isAlipay = order.payment_provider === 'alipay_qr';
            const qrSrc = isAlipay ? config.alipayQrImage : config.wechatQrImage;
            const channelName = isAlipay ? '支付宝' : '微信';
            return `<div class="order-qr-pay-box">
            <img src="${escapeHtml(qrSrc)}" alt="${channelName}收款码" class="order-qr-thumb" />
            <div class="order-qr-info">
              <strong>${channelName}收款码 · ${formatCny(order.total_cny)}</strong>
              <div class="order-qr-form-row" style="margin-top:10px;">
                <input type="text" class="inline-pay-ref-input" placeholder="选填：付款昵称 / 转账单号后4位" />
                <button type="button" class="btn-primary btn-sm order-submit-pay-btn" data-order-no="${escapeHtml(order.order_no)}" data-contact-email="${escapeHtml(order.contact_email)}" data-lookup-pin="${escapeHtml(order.lookup_pin || '')}">已完成付款</button>
              </div>
            </div>
          </div>`;
          })()
        : ''
    }

    ${
      order.status === 'verifying'
        ? !config.qrListenerSecret
          ? `<div class="order-info-banner">
              <div>
                <strong>已提交付款信息（${escapeHtml(order.payment_trade_no || '扫码付款')}）</strong>
                <div class="cell-sub">请添加售后客服 <strong>QQ：${escapeHtml(config.afterSalesQQ)}</strong> 并发送订单号 <code class="inline-code">${escapeHtml(order.order_no)}</code> 核对到账后安排发货。</div>
              </div>
              <button type="button" class="btn-primary btn-sm copy-qq-btn" data-qq="${escapeHtml(config.afterSalesQQ)}">复制 QQ：${escapeHtml(config.afterSalesQQ)}</button>
            </div>`
          : `<div class="order-info-banner">
              <div>
                <strong>正在核查转账是否成功（${escapeHtml(order.payment_trade_no || '等待核账')}）</strong>
                <div class="cell-sub">核查到账后此处将自动显示售后 QQ 与发货凭证。</div>
              </div>
              <button type="button" class="btn-ghost btn-sm order-refresh-status-btn" data-order-no="${escapeHtml(order.order_no)}" data-contact-email="${escapeHtml(order.contact_email)}" data-lookup-pin="${escapeHtml(order.lookup_pin || '')}">刷新核查状态</button>
            </div>`
        : ''
    }

    ${
      order.status === 'paid'
        ? `<div class="order-info-banner">
            <div>
              <strong>转账核查成功！收款已确认</strong>
              <div class="cell-sub">请添加售后客服 <strong>QQ：${escapeHtml(config.afterSalesQQ)}</strong> 并发送订单号 <code class="inline-code">${escapeHtml(order.order_no)}</code> 获取发货。</div>
            </div>
            <button type="button" class="btn-primary btn-sm copy-qq-btn" data-qq="${escapeHtml(config.afterSalesQQ)}">复制 QQ：${escapeHtml(config.afterSalesQQ)}</button>
          </div>`
        : ''
    }

    ${
      order.delivery_content
        ? `<div class="delivery-box">
            <div class="delivery-box-head">
              <strong>交付内容 / 卡密凭证</strong>
              <button type="button" class="btn-ghost btn-xs copy-delivery-btn" data-copy-text="${escapeHtml(order.delivery_content)}">一键复制</button>
            </div>
            <pre class="delivery-pre">${escapeHtml(order.delivery_content)}</pre>
          </div>`
        : ''
    }
  </article>`;
}

export function renderOrdersPage({ user, myOrders = [], initialOrderNo = '' }) {
  return `
  <section class="orders-section">
    <div class="container">
      <div class="page-head">
        <span class="section-eyebrow">ORDER CENTER</span>
        <h1>订单查询与交付中心</h1>
        <p>支持已登录账户自动同步历史订单，亦支持使用订单号 + 下单邮箱免登录极速提取卡密。</p>
      </div>

      <div class="lookup-card glass-card">
        <h2>免登录订单查询</h2>
        <form id="orderLookupForm" class="lookup-form">
          <div class="form-field">
            <label for="lookupOrderNo">订单号</label>
            <input id="lookupOrderNo" name="orderNo" type="text" required value="${escapeHtml(initialOrderNo)}" placeholder="例如：AE20261213ABCDEF" />
          </div>
          <div class="form-field">
            <label for="lookupCredential">下单邮箱 或 6 位查询码</label>
            <input id="lookupCredential" name="credential" type="text" required placeholder="输入下单填写的邮箱或查询码" />
          </div>
          <div class="lookup-btn-wrap">
            <button type="submit" class="btn-primary">查询订单</button>
          </div>
        </form>
        <div class="form-alert" id="lookupAlert" hidden></div>
        <div id="lookupResultContainer" class="lookup-result"></div>
      </div>

      <div class="my-orders-block">
        <div class="block-head">
          <h2>我的历史订单</h2>
          ${
            user
              ? `<span class="user-hint">当前账户：${escapeHtml(user.username)} (${escapeHtml(user.email)})</span>`
              : `<button type="button" class="btn-ghost btn-sm" id="ordersOpenAuthBtn">登录查看全部历史订单</button>`
          }
        </div>
        <div id="myOrdersList" class="orders-list">
          ${
            !user
              ? `<div class="empty-state glass-card"><p>登录后可自动同步您账号下的所有购买记录与卡密凭证。</p></div>`
              : myOrders.length === 0
                ? `<div class="empty-state glass-card"><p>您还没有下单记录，快去挑选心仪的 AI 产品吧。</p><a href="/" class="btn-primary btn-sm">前往选购</a></div>`
                : myOrders.map(renderOrderCardHtml).join('')
          }
        </div>
      </div>
    </div>
  </section>`;
}
