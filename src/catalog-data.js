import { sourceCopy } from './catalog-copy.js';

// Public catalogue, 2026-12-18 CST. Group and item IDs are source IDs only.
// Unit amounts are per-option priceCents. Never import a reference price or stock.
export const edition = '20261218-1755';

const ultra = (id, code, spec, fen, scope) => ({
  id, code, title:'Google AI Ultra 5x 代充', spec, fen,
  summary:'通过 iOS 渠道为个人 Google 账号开通 Google AI Ultra 5x 月卡。',
  details:[scope,'只适用于当前没有订阅的个人账号。已有订阅时无法办理。'],
  note:'请区分到账与订阅期两个规格。账号自身的风控、封禁均不属于订阅范围。如需授权或兑换，请本人在官方页面完成。',
});

const gpt = (id, code, tier, fen) => ({
  id, code, title:'GPT 官方直充', spec:tier+'月卡', fen,
  summary:'为已有的个人 ChatGPT 账号开通 '+tier+' 套餐，订阅期为 1 个月。',
  details:['同一账号每月仅能开通一次。Plus 或 Pro 尚未到期，或有其他冲突订阅时不能办理。',
    '升级或特价方案另有资格要求。此档按单月套餐区分，不含账号或团队席位。'],
  note:'请先核对账号资格和到期日。订阅状态与账号封禁是不同问题，网络环境和使用行为可能影响访问。如需授权或兑换，请本人在官方页面完成。',
});

const muse = (id, code, spec, fen) => ({
  id, code, title:'Muse 成品号', spec, fen,
  summary:'使用 Gmail 或 Outlook 注册的 Muse 成品账号，附带 '+spec+' 额度。',
  details:['额度按单个账号计算。视频生成能力不在本规格范围内。',
    '登录时请保持网络与常用设备稳定，频繁变更地区、设备或网络可能引发验证。'],
  note:'请核对额度档位，下单后 24 小时内及时检查首次登录和可用额度。建议稳定使用 7 天后再调整安全设置。',
});

export const groups = [
  { id:1, slug:'gemini', name:'Gemini', accent:'#60a5fa', items:[
    { id:1, code:'sub3', title:'Pro 小米渠道', spec:'直充3月', fen:2800,
      summary:'个人 Google AI Pro 三个月直充，包含 Gemini Advanced 和 Google One 会员权益，非学生方案。',
      details:['仅限符合条件的个人 Gmail 账号。不能有生效的 Google One 或 AI Pro 订阅，也不能处于家庭组中。',
        '学校或企业托管账号不适用。新注册和批量注册的账号可能不符合要求。',
        '模型及 Antigravity 权限还受地区、账号、网络及平台政策影响，开通订阅不保证这些功能持续可用。'],
      note:'请先确认订阅、地区和家庭组状态。高峰期可能需等待超过 12 小时，不适合急用。如需授权或兑换，请本人在官方页面完成。',
    },
    { id:21, code:'sku-8fd42348', title:'Pro 小米渠道', spec:'3月成品·二验', fen:11770,
      summary:sourceCopy['sku-8fd42348'].description,
      details:[],note:sourceCopy['sku-8fd42348'].preOrderNotice,
    },
    { id:29, code:'sku-a5fb65b5', title:'Pro 小米渠道', spec:'3月成品·一验', fen:10000,
      summary:sourceCopy['sku-a5fb65b5'].description,
      details:[],note:sourceCopy['sku-a5fb65b5'].preOrderNotice,
    },
  ]},
  { id:8, slug:'gemini-ultra', name:'Gemini Ultra', accent:'#a78bfa', items:[
    ultra(27,'sku-e0ce651c','质保订阅30天',66800,'此档按 30 天的订阅状态区分。'),
    ultra(28,'sku-b58eb7d7','只质保到账',52300,'此档只核对开通到账，不包括后续订阅状态。'),
  ]},
  { id:2, slug:'gpt', name:'GPT', accent:'#34d399', items:[
    gpt(19,'sku-b99a21fd','Plus',11800),
    gpt(20,'sku-9cc07df6','Pro 5x',62700),
    gpt(22,'sku-91b292ba','Pro 20x',104400),
    { id:24, code:'sku-c62c6e1b', title:'ChatGPT Team 1X车位', spec:'Team 标准席位', fen:5200,
      summary:'ChatGPT Team 标准席位成品号，单人独享账号额度，使用期 25–30 天。',
      details:['单人使用团队工作空间，非共享账号。个人 Plus 订阅不包含在内。',
        '续用时工作空间可能更换，空间失效会影响访问。'],
      note:'请核对席位类型、使用起止日和续用安排。模型负载、限速、回答表现和账号封禁均可能影响使用。',
    },
    { id:23, code:'sku-e25196a9', title:'ChatGPT Plus 成品号', spec:'未接码成品号', fen:4500,
      summary:'手工制作的未接码 Plus 账号，一号一绑，剩余订阅期 27–30 天。',
      details:['网页端支持图片生成。每个账号的额度和稳定性有差异，不保证具体用量或持续可用时长。',
        '一次性注册邮箱不能再次使用，后续验证和安全设置变更受限。修改绑定信息可能触发风控。',
        '请在收到后 30 分钟内核对登录与订阅状态，并检查其他已登录设备。'],
      note:'请尽快使用，避免囤货或转发调用。平台算力不足、额度变化和模型表现不属于账号本身故障。',
    },
    { id:26, code:'sku-91cfea9e', title:'ChatGPT Plus 成品号', spec:'双质保30天', fen:6400,
      summary:'ChatGPT Plus 成品账号，规格区分 30 天内的订阅失效及账号封禁两种情形。',
      details:['请在收到后 1 小时内首次登录并核对订阅。延迟验号会影响登录问题的核查。',
        '请勿自行取消订阅或改动账号安全信息。主动取消导致的订阅失效不属于该规格范围。'],
      note:'请核对与未接码档的区别。规格名称仅用于识别版本，本站不额外承诺补发次数或退款方案。',
    },
  ]},
  { id:3, slug:'muse', name:'Muse', accent:'#c084fc', items:[
    muse(5,'sku-aabe9c45','10亿token',200),
    muse(6,'sku-6132bd44','310亿token',1800),
  ]},
  { id:5, slug:'claude', name:'Claude', accent:'#f59e0b', items:[
    { id:16, code:'sku-32f2390e', title:'Claude 免k pro成品号', spec:'Claude 免k pro成品号', fen:32200,
      summary:'Claude Pro 成品账号，注册邮箱不属于 Outlook 或 Gmail。',
      details:['账号地区有美国、新加坡和瑞典。美国地区供应有限，请先确认当前可选地区。可配置 Claude Cage。'],
      note:'请核对首次登录和 30 天订阅状态，确认账号地区与使用环境相符。平台风控可能影响后续登录。',
    },
  ]},
  { id:6, slug:'group-1ca3b3ea', name:'账号', accent:'#38bdf8', items:[
    { id:13, code:'sku-232c2c54', title:'Google邮箱账户', spec:'随机地区 · 15天以上 · 带2FA', fen:1400,
      summary:'个人 Gmail 账号，注册已满 15 天，地区随机，带双重验证。此规格不能发送邮件。',
      details:['不支持指定地区。恢复电话支持中国大陆号码。首次登录后 7–15 天内请保持安全设置不变，过早更改可能触发额外验证。'],
      note:'需要发信或指定地区时请勿选择。请在下单后 12 小时内核对首次登录。请自行保管账号安全信息。',
    },
    { id:14, code:'sku-1e9b4dba', title:'多邻国Super会员', spec:'多邻国Super会员个人版月卡', fen:300,
      summary:'多邻国 Super 个人版月卡，有效会员期从兑换日开始计算。',
      details:['适用于普通账号或原会员已到期的账号。当前已有 Super 或 Max 会员时无法叠加。',
        '兑换码本身不设到期日。请在浏览器中查看兑换说明，可选择手机号或账号登录并自行完成兑换。'],
      note:'兑换前请确认当前会员状态、到期日和登录方式。请核对个人版与家庭版的区别。',
    },
    { id:15, code:'sku-a5eb36eb', title:'X账号', spec:'X账号', fen:900,
      summary:'X 平台账号。关联邮箱不可用，不含独立邮箱服务。',
      details:['使用前需具备正常访问 X 的条件。请在购买后 30 分钟内检查首次登录，不宜长期搁置。',
        '登录环境与安全设置变化可能引发额外验证。仅通过官方渠道自行登录。'],
      note:'网络无法访问 X 时请勿选择。首次登录与后续调整资料是两个不同步骤，请勿延迟验收。',
    },
  ]},
];
