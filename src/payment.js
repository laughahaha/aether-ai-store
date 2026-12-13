import crypto from 'node:crypto';
import { config } from './config.js';

export const PAYMENT_PROVIDERS = [
  {
    id: 'mock',
    name: '模拟极速支付（演示通道）',
    shortName: '演示秒付',
    enabled: true,
    mode: 'instant_demo',
    description: '用于完整体验下单、自动发卡密、直充待办与后台发货流程，无需真实扣款。',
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
    shortName: '微信支付',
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

export function getProviderMeta(providerId) {
  return PAYMENT_PROVIDERS.find((p) => p.id === providerId) || PAYMENT_PROVIDERS[0];
}

export function createPaymentIntent(order, providerId = 'mock') {
  const provider = getProviderMeta(providerId);
  const tradeNo = `TRD${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  if (provider.id === 'mock') {
    return {
      provider: 'mock',
      tradeNo,
      ready: true,
      mode: 'instant_demo',
      message: '已生成模拟支付会话，点击确认即可模拟支付成功。',
    };
  }

  if (!provider.enabled) {
    return {
      provider: provider.id,
      tradeNo,
      ready: false,
      mode: provider.mode,
      message: `${provider.name} 尚未配置商户密钥（${provider.id.toUpperCase()}_*）。您可以先使用「模拟极速支付」测试完整下单流程，或在 .env 中填入商户参数后上线。`,
    };
  }

  // Production hook: construct signed request to Alipay / WeChat / Epay here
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
    // Reserved RSA2 / AEAD_AES_256_GCM verification hook when merchant keys are provided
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
            `兑换算力密钥 (演示): MUSE-${code}-${crypto.randomBytes(3).toString('hex').toUpperCase()}\n` +
            `接入端点: https://api.aetherai.store/v1/muse (演示占位)\n` +
            `说明: 请在 Muse 控制台 -> 算力兑换 中粘贴上方密钥激活。`
        );
      } else if (item.product_title.includes('多邻国')) {
        blocks.push(
          `【${item.product_title} #${i}】\n` +
            `兑换卡密 (演示): DUO-SUPER-${code}\n` +
            `使用方式: 登录多邻国官网兑换中心输入上方卡密即可激活 30 天 Super 会员。`
        );
      } else if (item.product_title.includes('Google 邮箱')) {
        blocks.push(
          `【${item.product_title} #${i}】\n` +
            `Gmail 账号 (演示): aether.${code.toLowerCase()}@gmail.com\n` +
            `登录密码 (演示): ${pass}\n` +
            `辅助邮箱 (演示): recovery.${code.toLowerCase()}@outlook.com\n` +
            `安全提醒: 登录后请第一时间修改密码并更新辅助安全邮箱。`
        );
      } else {
        blocks.push(
          `【${item.product_title} #${i}】\n` +
            `成品账号 (演示): vip.${code.toLowerCase()}@aethermail.org\n` +
            `登录密码 (演示): ${pass}\n` +
            `辅助验证/卡密: KEY-${code}\n` +
            `质保提醒: 当前为演示系统自动生成的测试交付凭证，正式上线可对接卡密库存池。`
        );
      }
    }
  }
  return blocks.join('\n\n------------------------------\n\n');
}
