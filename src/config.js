import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');

function loadEnvFile() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let val = trimmed.slice(eqIndex + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadEnvFile();

const fallbackSecret = crypto.createHash('sha256').update(`aether-dev-${ROOT_DIR}`).digest('hex');

export const ASSET_VERSION = Date.now().toString(36);

export const config = {
  port: Number.parseInt(process.env.PORT || '3000', 10),
  host: process.env.HOST || '0.0.0.0',
  siteUrl: (process.env.SITE_URL || `http://localhost:${process.env.PORT || '3000'}`).replace(/\/+$/, ''),
  siteName: process.env.SITE_NAME || 'AetherAI 智算严选',
  siteTagline: '全球顶尖 AI 会员与算力 Token 一站式数字商店',
  dbPath: path.resolve(ROOT_DIR, process.env.DB_PATH || './data/store.db'),
  tursoUrl: process.env.TURSO_DATABASE_URL || '',
  tursoToken: process.env.TURSO_AUTH_TOKEN || '',
  sessionSecret: process.env.SESSION_SECRET || fallbackSecret,
  adminEmail: process.env.ADMIN_EMAIL || 'admin@aetherai.store',
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin@2026!',
  adminEmails: Array.from(
    new Set([
      (process.env.ADMIN_EMAIL || 'admin@aetherai.store').trim().toLowerCase(),
      '310356645@qq.com',
      ...String(process.env.ADMIN_EMAILS || '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    ])
  ),
  afterSalesQQ: process.env.AFTER_SALES_QQ || '1625823652',
  wechatQrImage: `/images/wechat-pay-qr.jpg?v=${ASSET_VERSION}`,
  alipayQrImage: `/images/alipay-qr.jpg?v=${ASSET_VERSION}`,
  qrListenerSecret: process.env.QR_LISTENER_SECRET || '',
  cronSecret: process.env.CRON_SECRET || '',
  xihuSyncEnabled: process.env.XIHU_SYNC_ENABLED !== 'false',
  payment: {
    defaultProvider: process.env.PAYMENT_DEFAULT_PROVIDER || 'wechat_qr',
    enableMock: process.env.ENABLE_MOCK_PAYMENT === 'true',
    alipay: {
      appId: process.env.ALIPAY_APP_ID || '',
      privateKey: process.env.ALIPAY_PRIVATE_KEY || '',
      publicKey: process.env.ALIPAY_PUBLIC_KEY || '',
      notifyUrl: process.env.ALIPAY_NOTIFY_URL || '',
    },
    wechat: {
      mchId: process.env.WECHAT_MCH_ID || '',
      appId: process.env.WECHAT_APP_ID || '',
      apiV3Key: process.env.WECHAT_API_V3_KEY || '',
      notifyUrl: process.env.WECHAT_NOTIFY_URL || '',
    },
    epay: {
      apiUrl: process.env.EPAY_API_URL || '',
      pid: process.env.EPAY_PID || '',
      key: process.env.EPAY_KEY || '',
      notifyUrl: process.env.EPAY_NOTIFY_URL || '',
    },
  },
};
