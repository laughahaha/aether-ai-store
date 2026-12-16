import { escapeHtml } from '../utils.js';

export function renderAuthPage({ user, redirectTo = '/' }) {
  if (user) {
    return `
    <section class="auth-page-section">
      <div class="container">
        <div class="auth-card glass-card">
          <h1>您已登录</h1>
          <p class="auth-sub">当前账户：<strong>${escapeHtml(user.username)}</strong>（${escapeHtml(user.email)}）</p>
          <div class="auth-logged-actions">
            <a href="/orders" class="btn-primary">查看我的订单</a>
            <a href="/" class="btn-ghost">返回商店首页</a>
            ${user.role === 'admin' ? '<a href="/admin" class="btn-ghost">进入管理后台</a>' : ''}
          </div>
        </div>
      </div>
    </section>`;
  }

  return `
  <section class="auth-page-section">
    <div class="container">
      <div class="auth-card glass-card">
        <span class="section-eyebrow">MEMBER ACCESS</span>
        <h1>登录或注册</h1>
        <p class="auth-sub">登录后可查单、联系售后和查看发货进度。</p>

        <div class="tabs-segmented" id="authPageTabs">
          <button type="button" class="tab-btn is-active" data-auth-page-tab="login">登录账号</button>
          <button type="button" class="tab-btn" data-auth-page-tab="register">注册新用户</button>
        </div>

        <form id="authPageForm" class="stack-form" data-redirect="${escapeHtml(redirectTo)}">
          <div class="form-field" id="authPageUsernameGroup" hidden>
            <label for="authPageUsername">用户昵称</label>
            <input id="authPageUsername" name="username" type="text" placeholder="请输入 2-32 位昵称" />
          </div>
          <div class="form-field">
            <label for="authPageEmail">邮箱地址</label>
            <input id="authPageEmail" name="email" type="email" autocomplete="username" required placeholder="name@example.com" />
          </div>
          <div class="form-field">
            <label for="authPagePassword">登录密码</label>
            <input id="authPagePassword" name="password" type="password" autocomplete="current-password" required minlength="6" placeholder="至少 6 位字符" />
          </div>
          <div class="form-alert" id="authPageAlert" hidden></div>
          <button type="submit" class="btn-primary btn-block" id="authPageSubmitBtn">立即登录</button>
        </form>
      </div>
    </div>
  </section>`;
}
