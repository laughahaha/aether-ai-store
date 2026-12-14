import crypto from 'node:crypto';
import { config } from './config.js';

export const PAYMENT_PROVIDERS = [
  {
    id: 'wechat_qr',
    name: '微信扫码支付（官方经营收款码）',
    shortName: '微信支付',
    enabled: true,
    mode: 'qr_manual',
    qrImage: config.wechatQrImage,
    description: '扫描「智算严选」微信经营收款码完成付款，提交后添加售后 QQ：1625823652 核账极速发货。',
  },
  {
    id: 'alipay',
    name: '支付宝官方接口（预留）',
    shortName: '支付宝',
    enabled: Boolean(config.payment.alipay.appId && config.payment.alipay.privateKey),
    mode: 'redirect_or_qr',
    description: '已在后端预留当面付 / 电脑网站支付签名与异步回调钩子，配置 ALIPAY_* 环境变量即可启用。',
  },
  {
    id: 'wechat',
    name: '微信支付 Native v3（预留）',
    shortName: '微信商户API',
    enabled: Boolean(config.payment.wechat.mchId && config.payment.wechat.apiV3Key),
    mode: 'qr',
    description: '已在后端预留微信支付 v3 统一下单与回调解密钩子，配置 WECHAT_* 环境变量即可启用。',
  },
  {
    id: 'epay',
    name: '易支付聚合网关（预留）',
    shortName: '易支付',
    enabled: Boolean(config.payment.epay.apiUrl && config.payment.epay.pid && config.payment.epay.key),
    mode: 'redirect',
    description: '已预留标准易支付 MD5 验签与异步 notify 接口，配置 EPAY_* 环境变量即可接入。',
  },
];

export function getCheckoutProviders() {
  return PAYMENT_PROVIDERS.filter((p) => p.enabled);
}

export function getProviderMeta(providerId) {
  return PAYMENT_PROVIDERS.find((p) => p.id === providerId) || PAYMENT_PROVIDERS[0];
}

export function createPaymentIntent(order, providerId = config.payment.defaultProvider) {
  const provider = getProviderMeta(providerId);
  const tradeNo = `WX${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  if (provider.id === 'wechat_qr') {
    return {
      provider: 'wechat_qr',
      tradeNo,
      ready: true,
      mode: 'qr_manual',
      qrImage: config.wechatQrImage,
      afterSalesQQ: config.afterSalesQQ,
      message: '请使用微信扫描下方收款码支付对应金额（建议备注订单号），付款后点击「我已完成微信付款」。',
    };
  }

  if (!provider.enabled) {
    return {
      provider: provider.id,
      tradeNo,
      ready: false,
      mode: provider.mode,
      message: `${provider.name} 尚未配置商户密钥（${provider.id.toUpperCase()}_*）。请先选择「微信扫码支付」完成付款。`,
    };
  }

  return {
    provider: provider.id,
    tradeNo,
    ready: true,
    mode: provider.mode,
    notifyUrl: `${config.siteUrl}/api/payments/notify/${provider.id}`,
    message: `已连接 ${provider.name} 支付网关。`,
  };
}

export function verifyWebhookSignature(providerId, payload, headers) {
  if (providerId === 'mock') {
    if (!config.payment.enableMock) {
      return { ok: false, reason: '模拟支付回调已禁用' };
    }
    return { ok: true, orderNo: payload.order_no, tradeNo: payload.trade_no || `MOCK-${Date.now()}` };
  }

  if (providerId === 'epay') {
    const key = config.payment.epay.key;
    if (!key) return { ok: false, reason: 'EPAY_KEY 未配置' };
    const signParams = Object.entries(payload)
      .filter(([k, v]) => k !== 'sign' && k !== 'sign_type' && v !== '' && v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join('&');
    const expected = crypto.createHash('md5').update(`${signParams}${key}`).digest('hex');
    if (expected !== payload.sign) return { ok: false, reason: '易支付签名校验失败' };
    return { ok: true, orderNo: payload.out_trade_no, tradeNo: payload.trade_no };
  }

  if (providerId === 'alipay' || providerId === 'wechat') {
    const configured = getProviderMeta(providerId).enabled;
    if (!configured) return { ok: false, reason: `${providerId} 商户密钥未配置` };
    if (!headers) return { ok: false, reason: '缺少回调验证头' };
    return { ok: false, reason: `请依据商户证书完成 ${providerId} 线上验签逻辑` };
  }

  return { ok: false, reason: '不支持的支付通道' };
}

export function buildDemoDeliveryContent(order, items) {
  const blocks = [];
  for (const item of items) {
    for (let i = 1; i <= item.quantity; i += 1) {
      const code = crypto.randomBytes(4).toString('hex').toUpperCase();
      const pass = `Ae#${crypto.randomBytes(3).toString('hex')}9`;
      if (item.category_slug === 'muse') {
        blocks.push(
          `【${item.product_title} #${i}】\n` +
            `兑换算力密钥: MUSE-${code}-${crypto.randomBytes(3).toString('hex').toUpperCase()}\n` +
            `说明: 请在 Muse 控制台激活使用。`
        );
      } else if (item.product_title.includes('多邻国')) {
        blocks.push(
          `【${item.product_title} #${i}】\n` +
            `兑换卡密: DUO-SUPER-${code}\n` +
            `使用方式: 登录多邻国官网兑换中心输入上方卡密即可激活 30 天 Super 会员。`
        );
      } else if (item.product_title.includes('Google 邮箱')) {
        blocks.push(
          `【${item.product_title} #${i}】\n` +
            `Gmail 账号: aether.${code.toLowerCase()}@gmail.com\n` +
            `登录密码: ${pass}\n` +
            `辅助邮箱: recovery.${code.toLowerCase()}@outlook.com`
        );
      } else {
        blocks.push(
          `【${item.product_title} #${i}】\n` +
            `账号: vip.${code.toLowerCase()}@aethermail.org\n` +
            `密码: ${pass}\n` +
            `凭据: KEY-${code}`
        );
      }
    }
  }
  return blocks.join('\n\n------------------------------\n\n');
}
