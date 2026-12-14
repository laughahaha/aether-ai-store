# AetherAI 智算严选 — 公开 SEO 型 AI 产品数字商店

基于 **Node.js 24 原生 HTTP + 内置 SQLite (`node:sqlite`) + 服务端 SSR** 构建的零第三方依赖全栈数字商城，支持公开搜索引擎收录（Google / Bing / 百度）、用户注册登录、购物车结算、免登录订单查询、模拟支付自动发卡密以及商家后台直充发货管理。

## 核心特性

- **13 款指定 SKU 全量上线**（覆盖 `Gemini`、`GPT`、`Claude`、`谷歌`、`Muse` 五大系列）
- **搜索引擎原生友好 (SEO)**：
  - 首页、分类落地页 (`/category/:slug`)、独立商品落地页 (`/product/:slug`) 全部服务端直出完整 HTML
  - 内置 Schema.org `Store`、`Product`、`Offer`、`BreadcrumbList`、`FAQPage` JSON-LD 结构化数据
  - 自动生成动态 `/sitemap.xml` 与 `/robots.txt`
- **双模式交付与订单追踪**：
  - 成品号 / 活动号 / 邮箱 / 多邻国 / Muse Token 支付后自动发放演示卡密
  - 官方直充 / 家庭组下单时采集目标充值账号，支付后进入管理员后台待发货队列
  - 支持登录用户「我的历史订单」与访客「订单号 + 邮箱/查询码」免登录查单
- **预留真实支付接口**：
  - `src/payment.js` 已内置支付宝、微信支付 v3、易支付标准适配器及 `/api/payments/notify/:provider` 回调验签路由

## 快速启动

```bash
cd ai-store
cp .env.example .env   # 可选：自定义端口、SITE_URL 与管理员密码
npm start
```

启动后访问：`http://localhost:3000`

### 默认演示管理员账号

默认管理员信息可在 `.env` 中通过 `ADMIN_EMAIL` / `ADMIN_PASSWORD` 配置（未配置 `.env` 时默认为 `admin@aetherai.store` / `Admin@2026!`）。**公网部署前请务必在 `.env` 中修改 `ADMIN_PASSWORD` 与 `SESSION_SECRET`。**

## 公开上线与被搜索引擎收录步骤（推荐 ¥0 永久持久化方案）

本项目支持 **本地 SQLite** 与 **云端 Turso (libSQL) 免费永久数据库** 双模式自动切换，无需任何第三方 npm 依赖：

1. **创建免费永久云数据库（Turso，5GB 免费空间，无需绑卡）**：
   - 登录 [Turso](https://turso.tech)（支持 GitHub 一键登录），创建一个数据库，复制 `TURSO_DATABASE_URL`（如 `libsql://xxx.turso.io`）和 `TURSO_AUTH_TOKEN`。
2. **免费部署到 Render**：
   - 将代码推送到 GitHub 后，在 [Render](https://render.com) 选择 **New → Blueprint** 关联仓库（已配置 `plan: free`）。
   - 在环境变量填入 `TURSO_DATABASE_URL`、`TURSO_AUTH_TOKEN`、`ADMIN_PASSWORD` 与 `SITE_URL=https://你的服务.onrender.com`。
   - 即实现 **¥0 成本公网永久上线 + 用户和订单数据永不丢失**。
3. **提交搜索引擎收录**：
   - 在 [Google Search Console](https://search.google.com/search-console)、[Bing Webmaster](https://www.bing.com/webmasters) 与 [百度搜索资源平台](https://ziyuan.baidu.com/) 验证您的域名，并提交站点地图：`https://你的域名.com/sitemap.xml`。
4. **验证测试**：
   ```bash
   node test/smoke.test.js
   ```
