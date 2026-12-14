import { config } from './config.js';
import { createDbAdapter } from './db-adapter.js';
import { hashPassword } from './auth.js';

const INITIAL_CATEGORIES = [
  {
    slug: 'gemini',
    name: 'Gemini',
    subtitle: 'Google AI Pro 个人账号直充、家庭组邀约与即买即用成品号',
    accent: '#60a5fa',
    sort_order: 1,
  },
  {
    slug: 'gpt',
    name: 'GPT',
    subtitle: 'OpenAI ChatGPT Go / Plus / Pro 100 官方直充与独享成品号',
    accent: '#10b981',
    sort_order: 2,
  },
  {
    slug: 'claude',
    name: 'Claude',
    subtitle: 'Anthropic Claude Pro 高稳定免卡独享成品号，代码与长文本优选',
    accent: '#f59e0b',
    sort_order: 3,
  },
  {
    slug: 'google',
    name: '谷歌',
    subtitle: '海外纯净 Google Gmail 邮箱账户与多邻国 Super 会员月卡',
    accent: '#38bdf8',
    sort_order: 4,
  },
  {
    slug: 'muse',
    name: 'Muse',
    subtitle: 'Muse 10亿 / 310亿超大容量算力 Token 成品号与兑换凭证',
    accent: '#c084fc',
    sort_order: 5,
  },
];

const INITIAL_PRODUCTS = [
  // 1. Gemini 系列
  {
    slug: 'gemini-pro-3m-promo',
    category_slug: 'gemini',
    title: '【活动号】Gemini Pro 3个月',
    short_spec_label: '活动号 · 3个月',
    badge: '限时活动',
    delivery_type: 'auto_card',
    eta_text: '付款后自动发货',
    price_cny: 30,
    original_price_cny: 68,
    stock: 120,
    sold_count: 842,
    summary: '高性价比 3 个月活动成品号，包含 Gemini Pro 与 Google One 会员权益，拍下自动发卡密即登即用。',
    features: ['Gemini Advanced 权限', '3 个月活动有效期', '独立账号自动秒发'],
    detail_sections: [
      {
        title: '包含的权益',
        items: [
          '3 个月 Gemini Pro（Gemini Advanced）完整对话、深度代码与多模态能力',
          '包含配套 Google One 云存储与 Deep Research / NotebookLM Plus 体验',
          '独立成品号直接交付，非多人共享合租号',
        ],
      },
      {
        title: '登录与环境要求',
        items: [
          '发货格式为：账号----密码----辅助安全信息 / 登录指南',
          '首次登录建议使用干净海外节点配合浏览器无痕模式，避免频繁切换 IP',
          '刚拿到账号建议稳定使用后再调整安全设置，降低 Google 风控概率',
        ],
      },
      {
        title: '批量与售后说明',
        items: [
          '单笔支持 1 至 50 份批量下单，付款后系统自动秒发并在订单页直接展示',
          '支持注册账户统一管理订单，亦支持使用订单号 + 邮箱免登录提取',
        ],
      },
    ],
    purchase_note: '付款成功后系统自动秒发【活动号】账号凭据与首登指引，并在订单页直接展示。',
    seo_keywords: 'Gemini Pro 3个月,Gemini 活动号,Gemini 会员购买,Google AI 订阅',
    sort_order: 1,
  },
  {
    slug: 'gemini-pro-3m-account',
    category_slug: 'gemini',
    title: '【成品号】Gemini Pro 3个月',
    short_spec_label: '成品号 · 3个月',
    badge: '独享成品',
    delivery_type: 'auto_card',
    eta_text: '付款后自动发货',
    price_cny: 55,
    original_price_cny: 98,
    stock: 85,
    sold_count: 519,
    summary: '稳定独享 3 个月 Google AI Pro 成品账号，支持改密换绑，适合长期科研、写作与工程开发。',
    features: ['Gemini Advanced 权限', 'Google One 2TB 空间', '支持改密换绑独享'],
    detail_sections: [
      {
        title: '包含的权益',
        items: [
          '完整 3 个月 Gemini Pro 订阅权限，解锁长上下文理解与深度推理',
          '含 Google One 2TB 会员空间与 Workspace 联动能力',
          '高权重稳定号源，适合长期科研项目与日常主力使用',
        ],
      },
      {
        title: '账号安全与使用建议',
        items: [
          '支持修改账号密码与绑定个人备用验证方式，建议首登稳定 3~7 天后修改',
          '发货时附带标准登录说明，可在订单详情页一键复制全部凭据',
        ],
      },
      {
        title: '售后保障',
        items: [
          '质保首登可用与 3 个月核心订阅周期，异常问题可通过订单号快速核验处理',
        ],
      },
    ],
    purchase_note: '付款成功后系统自动秒发【成品号】账号与密码，支持修改密码及辅助安全信息。',
    seo_keywords: 'Gemini Pro 成品号,Gemini 3个月独享号,Gemini Pro 购买',
    sort_order: 2,
  },
  {
    slug: 'gemini-pro-1m-direct',
    category_slug: 'gemini',
    title: '【官方直充】Gemini Pro 1个月',
    short_spec_label: '官方直充 · 1个月',
    badge: '官方直充',
    delivery_type: 'direct_recharge',
    eta_text: '15~30 分钟',
    price_cny: 110,
    original_price_cny: 145,
    stock: 60,
    sold_count: 306,
    summary: '正规渠道为您个人 Google 账号直充开通 1 个月 Gemini Pro（Google AI Pro），保留全部历史对话与个人资产。',
    features: ['个人账号官方直充', '保留全部历史数据', '1 个月正规订阅账单'],
    detail_sections: [
      {
        title: '包含的权益',
        items: [
          '直接充值到您本人现有的 Google 账号，开通 1 个月 Gemini Pro 与 Google One 权益',
          '100% 保留原有历史聊天记录、Gems 与 Google Drive 云端文件',
        ],
      },
      {
        title: '下单与账号要求',
        items: [
          '仅支持普通个人 @gmail.com 账号，不支持企业或学校托管域邮箱',
          '账号当前无生效中的 Google One / AI Pro 订阅，且未加入其他 Google 家庭组',
          '建议使用稳定外区个人账号提交，下单时填写目标 Gmail 邮箱即可',
        ],
      },
      {
        title: '隐私与进度追踪',
        items: [
          '直充任务由后台实时调度处理，完成状态可通过订单中心随时查看并接收回执',
        ],
      },
    ],
    purchase_note: '仅保证本次 1 个月订阅开通成功。下单请填写本人普通个人 @gmail.com 邮箱。',
    seo_keywords: 'Gemini Pro 官方直充,Gemini 1个月代充,Google One AI Premium',
    sort_order: 3,
  },
  {
    slug: 'gemini-pro-1m-family',
    category_slug: 'gemini',
    title: '【家庭组】Gemini Pro 1个月',
    short_spec_label: '家庭组 · 1个月',
    badge: '超值拼车',
    delivery_type: 'direct_recharge',
    eta_text: '10~20 分钟',
    price_cny: 35,
    original_price_cny: 65,
    stock: 96,
    sold_count: 678,
    summary: '加入高稳定 Google 家庭组，使用您自己的谷歌邮箱享受 1 个月 Gemini Pro 核心能力，对话数据完全隔离。',
    features: ['本人 Gmail 邀约入组', '对话隐私完全独立', '质保 30 天按月续费'],
    detail_sections: [
      {
        title: '包含的权益',
        items: [
          '通过官方家庭组共享获得 1 个月 Gemini Pro 与 Google One 会员权益',
          '各成员对话历史、云盘文件与个人隐私完全隔离，互不可见',
        ],
      },
      {
        title: '入组前提要求',
        items: [
          '请提供未被其他家庭组占用的普通个人 @gmail.com 邮箱',
          '需确保账号近 12 个月内未频繁退出或切换过 Google 家庭组',
        ],
      },
      {
        title: '售后说明',
        items: [
          '质保 30 天正常在组使用，下单填写目标 Gmail 后即可发送家庭组邀请',
        ],
      },
    ],
    purchase_note: '下单请填写需要接收家庭组邀请的 Gmail 邮箱，确认邮件邀请后即刻生效。',
    seo_keywords: 'Gemini Pro 家庭组,Gemini 拼车,Gemini 1个月家庭版',
    sort_order: 4,
  },

  // 2. GPT 系列
  {
    slug: 'gpt-go-1m-direct',
    category_slug: 'gpt',
    title: '【官方直充】GPT Go 1个月',
    short_spec_label: 'Go 1个月 · 官方直充',
    badge: '轻量首选',
    delivery_type: 'direct_recharge',
    eta_text: '通常 5~15 分钟完成',
    price_cny: 35,
    original_price_cny: 58,
    stock: 150,
    sold_count: 420,
    summary: '为 ChatGPT 个人账号开通 Go 月度套餐，官方正规渠道直充，面向日常高频问答与文件解析的轻量高性价比选择。',
    features: ['ChatGPT Go 月度套餐', '官方直充本人账号', '保留全部历史记录'],
    detail_sections: [
      {
        title: '套餐与权益说明',
        items: [
          '为个人 OpenAI / ChatGPT 账号官方直充 Go 月度套餐，提升消息额度与文件图片解析配额',
          '响应迅捷，适合日常办公辅助、资料翻译与学习问答',
        ],
      },
      {
        title: '下单与直充方式',
        items: [
          '下单请填写需要充值的 ChatGPT 注册邮箱，原账号对话记录与个性记忆完整保留',
          '如通道需要，可在订单跟进时配合提供临时 Session 会话用于极速直充',
        ],
      },
    ],
    purchase_note: '单笔最多购买 50 份，下单填写目标 OpenAI 邮箱即可排队极速直充。',
    seo_keywords: 'GPT Go 官方直充,ChatGPT Go 1个月,OpenAI 会员充值',
    sort_order: 5,
  },
  {
    slug: 'gpt-plus-1m-direct',
    category_slug: 'gpt',
    title: '【官方直充】GPT Plus 1个月',
    short_spec_label: 'Plus 1个月 · 官方直充',
    badge: '热销旗舰',
    delivery_type: 'direct_recharge',
    eta_text: '通常 5~15 分钟完成',
    price_cny: 120,
    original_price_cny: 150,
    stock: 110,
    sold_count: 1420,
    summary: 'OpenAI 正规代充 ChatGPT Plus 1个月，充值至您本人账号，畅享最新旗舰推理模型、高级语音与图像创作。',
    features: ['个人老号官方直充', '全模态推理与语音', '正规账单质保 30 天'],
    detail_sections: [
      {
        title: '包含的权益',
        items: [
          '完整开通 ChatGPT Plus 1个月会员权限，畅享最新旗舰多模态推理模型',
          '支持实时高级语音模式、Deep Research、图像生成、自定义 GPTs 与高级数据分析',
        ],
      },
      {
        title: '账号要求与安全保障',
        items: [
          '支持个人普通 ChatGPT 老号直充续费，当前账号需无生效中的 Plus/Pro 订阅',
          '正规海外卡结算直充，非黑卡不封号，完整保留所有历史对话与工作区设置',
        ],
      },
    ],
    purchase_note: '付款后请核对目标 OpenAI 邮箱准确无误，通常 5~15 分钟内直充到账。',
    seo_keywords: 'GPT Plus 官方直充,ChatGPT Plus 代充,ChatGPT Plus 1个月',
    sort_order: 6,
  },
  {
    slug: 'gpt-plus-1m-account',
    category_slug: 'gpt',
    title: '【成品号】GPT Plus 1个月',
    short_spec_label: 'Plus 1个月 · 成品号',
    badge: '现货秒发',
    delivery_type: 'auto_card',
    eta_text: '付款后自动发货',
    price_cny: 90,
    original_price_cny: 125,
    stock: 74,
    sold_count: 935,
    summary: '全新独享 ChatGPT Plus 1个月成品号，附带初始邮箱访问权限，下单即自动发卡密，即登即用。',
    features: ['独享 Plus 成品账号', '附带初始邮箱权限', '自动发卡现货秒提'],
    detail_sections: [
      {
        title: '发货格式与包含内容',
        items: [
          '发货内容包含：ChatGPT 登录邮箱----密码----初始邮箱密码',
          '一人一号完全独享，已预先开通 1 个月完整 ChatGPT Plus 订阅',
        ],
      },
      {
        title: '使用与质保说明',
        items: [
          '支持登录后自行修改 OpenAI 密码，避免多人多地频繁并发登录触发安全风控',
          '7×24 小时自动发卡，支付成功后即可在订单页面直接查看并一键复制',
        ],
      },
    ],
    purchase_note: '付款成功后系统自动秒发独享 Plus 成品号与邮箱凭据，并在订单页直接展示。',
    seo_keywords: 'GPT Plus 成品号,ChatGPT Plus 独享账号,ChatGPT 账号购买',
    sort_order: 7,
  },
  {
    slug: 'gpt-pro-100-1m-direct',
    category_slug: 'gpt',
    title: '【官方直充】GPT Pro 100 1个月',
    short_spec_label: 'Pro 100 1个月 · 直充',
    badge: '算力天花板',
    delivery_type: 'direct_recharge',
    eta_text: '15~30 分钟',
    price_cny: 630,
    original_price_cny: 780,
    stock: 25,
    sold_count: 164,
    summary: '面向硬核研发、量化分析与重度生产力用户的 GPT Pro 100 1个月官方直充，突破常规用量上限。',
    features: ['GPT Pro 100 旗舰档位', '超高深度推理配额', '专属优先通道极速响应'],
    detail_sections: [
      {
        title: '旗舰算力权益',
        items: [
          '官方正规直充 Pro 100 档位订阅，解锁超高深度推理算力配额与高并发响应',
          '专为大型代码工程重构、科研量化与重度多模态工作流打造',
        ],
      },
      {
        title: '直充受理与售后',
        items: [
          '下单填写目标 OpenAI 邮箱后由专属通道优先受理直充，全程跟进至生效确认',
          '支持老号升级，保留全部历史会话与自定义指令配置',
        ],
      },
    ],
    purchase_note: '高价值旗舰直充项目，下单填写目标 OpenAI 邮箱后由专属通道优先受理。',
    seo_keywords: 'GPT Pro 100,ChatGPT Pro 官方直充,OpenAI Pro 会员',
    sort_order: 8,
  },

  // 3. Claude 系列
  {
    slug: 'claude-pro-1m-account',
    category_slug: 'claude',
    title: '【成品号】Claude pro 1个月',
    short_spec_label: 'Claude Pro · 1个月成品号',
    badge: '编程王者',
    delivery_type: 'auto_card',
    eta_text: '付款后自动发货',
    price_cny: 330,
    original_price_cny: 399,
    stock: 32,
    sold_count: 388,
    summary: '高稳定独享 Claude Pro 1个月免卡成品号，深度代码重构、Artifacts 可视化交互与超长上下文写作首选。',
    features: ['独享 Claude Pro 1个月', '高稳定低风控号源', '自动发卡质保 30 天'],
    detail_sections: [
      {
        title: '账号优势与权益',
        items: [
          '精选高稳定独享号源（非易封廉价域邮箱），已开通 1 个月完整 Claude Pro 订阅',
          '支持超长上下文工程代码分析、Claude Projects 知识库、Artifacts 实时预览与 Claude Code 生态接入',
          '质保首登与完整 30 天订阅周期，实测稳定可靠',
        ],
      },
      {
        title: '防风控环境提醒',
        items: [
          '建议配合干净稳定的美区/新加坡/瑞典等原生节点及固定浏览器环境登录',
          '验收登录无误后可尽快修改邮箱密码妥善保管，避免多设备频繁跳 IP',
        ],
      },
    ],
    purchase_note: '付款成功后系统自动秒发 Claude Pro 成品号，请配合干净节点登录使用。',
    seo_keywords: 'Claude Pro 成品号,Claude Pro 购买,Cluade Pro 1个月,Anthropic 账号',
    sort_order: 9,
  },

  // 4. 谷歌系列
  {
    slug: 'google-gmail-random-region',
    category_slug: 'google',
    title: 'Google 邮箱账户随机地区',
    short_spec_label: 'Google 邮箱 · 随机地区',
    badge: '基础必备',
    delivery_type: 'auto_card',
    eta_text: '付款后自动发货',
    price_cny: 15,
    original_price_cny: 25,
    stock: 300,
    sold_count: 2150,
    summary: '干净稳定的 Google Gmail 邮箱账户（随机地区），支持 2FA 验证登录，可用于注册或登录各类海外 AI 平台。',
    features: ['纯净注册 Gmail 账号', '支持 2FA 动态验证', '自动发卡现货秒发'],
    detail_sections: [
      {
        title: '发货格式与包含内容',
        items: [
          '发货格式：账号----密码----辅助邮箱 / 2FA 密钥',
          '支持通过标准 2FA 验证工具获取动态验证码，登录顺畅稳定',
        ],
      },
      {
        title: '养号与质保规则',
        items: [
          '质保首登可用！拿到邮箱上号后请先用常用设备 IP 养一养，切勿刚登录就立即修改所有安全信息，建议 7 天后再换绑最佳',
          '仅保证 Gmail 基础登录可用，适合配合登录 Gemini、Claude、Cursor 等海外平台',
        ],
      },
    ],
    purchase_note: '付款成功后自动秒发 Gmail 账号及安全验证信息，请勿首登后立即大改安全资料。',
    seo_keywords: 'Google 邮箱购买,Gmail 账号随机地区,谷歌邮箱成品号',
    sort_order: 10,
  },
  {
    slug: 'duolingo-super-1m-card',
    category_slug: 'google',
    title: '多邻国Super会员月卡',
    short_spec_label: '多邻国 Super 月卡',
    badge: '超值福利',
    delivery_type: 'auto_card',
    eta_text: '付款后自动发货',
    price_cny: 3,
    original_price_cny: 18,
    stock: 500,
    sold_count: 3280,
    summary: '仅需 ¥3 即可畅享多邻国 Duolingo Super 个人版月卡会员，无限红心、去广告、错题强化复习。',
    features: ['无限红心学习无中断', '全程去广告沉浸练习', '自动发卡即买即兑'],
    detail_sections: [
      {
        title: '会员权益亮点',
        items: [
          '30 天完整 Duolingo Super 会员体验：无限红心试错，彻底告别广告干扰',
          '解锁专属错题强化练习、进度测试与传奇关卡免费挑战',
        ],
      },
      {
        title: '兑换与售后',
        items: [
          '拍下支付后系统立即自动发放兑换卡密或激活指引，手机与网页端同步生效',
          '质保完整月卡周期，订单中心可随时回查提取记录',
        ],
      },
    ],
    purchase_note: '付款成功后系统自动秒发兑换卡密，并在订单页直接展示。',
    seo_keywords: '多邻国Super会员月卡,Duolingo Super 购买,多邻国会员 3元',
    sort_order: 11,
  },

  // 5. Muse 系列
  {
    slug: 'muse-token-1b',
    category_slug: 'muse',
    title: '10亿Token',
    short_spec_label: '10亿 Token',
    badge: '入门算力包',
    delivery_type: 'auto_card',
    eta_text: '付款后自动发货',
    price_cny: 2,
    original_price_cny: 10,
    stock: 999,
    sold_count: 1890,
    summary: 'Muse 系列 10亿 Token 算力成品号 / 兑换包，仅需 ¥2 低门槛体验高并发文本生成、批量翻译与自动化工作流。',
    features: ['内含 10 亿 Token 额度', '自动发卡付款即领', '质保 24 小时首登'],
    detail_sections: [
      {
        title: '规格与适用场景',
        items: [
          '内含完整 10 亿 Token 算力额度（成品号或兑换密钥），下单即发立即可用',
          '适合个人开发者评测、轻量文本生成与自动化脚本接入',
        ],
      },
      {
        title: '登录与代理提示',
        items: [
          '首次登录建议使用全局代理（推荐美国节点）并配合浏览器无痕模式登录',
          '质保 24 小时首登可用，付款后在订单页直接展示完整交付内容',
        ],
      },
    ],
    purchase_note: '质保 24 小时。付款成功后系统自动秒发 10亿Token 成品号 / 密钥，并在订单页直接展示。',
    seo_keywords: 'Muse 10亿Token,Muse Token 购买,AI 算力 Token',
    sort_order: 12,
  },
  {
    slug: 'muse-token-31b',
    category_slug: 'muse',
    title: '310亿Token',
    short_spec_label: '310亿 Token',
    badge: '海量旗舰包',
    delivery_type: 'auto_card',
    eta_text: '付款后自动发货',
    price_cny: 18,
    original_price_cny: 55,
    stock: 420,
    sold_count: 765,
    summary: 'Muse 系列 310亿 Token 超大容量算力包，折合每亿 Token 不到 6 分钱，专为团队批处理与高频 Agent 运行设计。',
    features: ['一次性交付 310亿 Token', '极低单位算力成本', '支持多笔叠加批量购买'],
    detail_sections: [
      {
        title: '海量算力优势',
        items: [
          '一次性交付 310 亿 Token 算力额度，性价比远超常规按量付费',
          '高可用负载均衡节点，满足大型语料批处理、长文档解析与多代理任务',
        ],
      },
      {
        title: '使用与质保说明',
        items: [
          '单笔最多支持 50 份批量采购与叠加使用，首次登录建议搭配美国节点与无痕模式',
          '质保 24 小时首登激活与额度核验，支持自动发卡秒级提取',
        ],
      },
    ],
    purchase_note: '质保 24 小时。付款成功后系统自动秒发 310亿Token 交付凭证，并在订单页直接展示。',
    seo_keywords: 'Muse 310亿Token,Muse 大容量Token,AI Token 批发',
    sort_order: 13,
  },
];

let dbInstance = null;
let dbInitPromise = null;

export async function getDb() {
  if (dbInstance) return dbInstance;
  if (dbInitPromise) return dbInitPromise;

  dbInitPromise = (async () => {
    const db = createDbAdapter({
      dbPath: config.dbPath,
      tursoUrl: config.tursoUrl,
      tursoToken: config.tursoToken,
    });
    await initSchema(db);
    await seedDatabase(db);
    dbInstance = db;
    return db;
  })();

  return dbInitPromise;
}

async function ensureProductColumns(db) {
  const cols = new Set((await db.all('PRAGMA table_info(products)')).map((c) => c.name));
  if (!cols.has('short_spec_label')) {
    await db.exec("ALTER TABLE products ADD COLUMN short_spec_label TEXT NOT NULL DEFAULT ''");
  }
  if (!cols.has('eta_text')) {
    await db.exec("ALTER TABLE products ADD COLUMN eta_text TEXT NOT NULL DEFAULT '付款后自动发货'");
  }
  if (!cols.has('detail_sections_json')) {
    await db.exec("ALTER TABLE products ADD COLUMN detail_sections_json TEXT NOT NULL DEFAULT '[]'");
  }
  if (!cols.has('purchase_note')) {
    await db.exec("ALTER TABLE products ADD COLUMN purchase_note TEXT NOT NULL DEFAULT ''");
  }
}

async function initSchema(db) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      subtitle TEXT NOT NULL,
      accent TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      category_slug TEXT NOT NULL,
      title TEXT NOT NULL,
      short_spec_label TEXT NOT NULL DEFAULT '',
      badge TEXT NOT NULL DEFAULT '',
      delivery_type TEXT NOT NULL DEFAULT 'auto_card',
      eta_text TEXT NOT NULL DEFAULT '付款后自动发货',
      price_cny REAL NOT NULL,
      original_price_cny REAL NOT NULL DEFAULT 0,
      stock INTEGER NOT NULL DEFAULT 100,
      sold_count INTEGER NOT NULL DEFAULT 0,
      summary TEXT NOT NULL,
      features_json TEXT NOT NULL DEFAULT '[]',
      detail_sections_json TEXT NOT NULL DEFAULT '[]',
      purchase_note TEXT NOT NULL DEFAULT '',
      seo_keywords TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (category_slug) REFERENCES categories(slug)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_no TEXT NOT NULL UNIQUE,
      user_id INTEGER,
      contact_email TEXT NOT NULL,
      lookup_pin TEXT NOT NULL,
      target_account TEXT NOT NULL DEFAULT '',
      payment_provider TEXT NOT NULL DEFAULT 'mock',
      payment_trade_no TEXT NOT NULL DEFAULT '',
      total_cny REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      delivery_content TEXT NOT NULL DEFAULT '',
      admin_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      paid_at TEXT,
      delivered_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      product_title TEXT NOT NULL,
      category_slug TEXT NOT NULL,
      delivery_type TEXT NOT NULL,
      unit_price_cny REAL NOT NULL,
      quantity INTEGER NOT NULL,
      subtotal_cny REAL NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id)
    );

    CREATE INDEX IF NOT EXISTS idx_orders_order_no ON orders(order_no);
    CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
    CREATE INDEX IF NOT EXISTS idx_orders_contact_email ON orders(contact_email);
    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_slug);
  `);
  await ensureProductColumns(db);
}

async function seedDatabase(db) {
  const upsertCategorySql = `
    INSERT INTO categories (slug, name, subtitle, accent, sort_order)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(slug) DO UPDATE SET
      name = excluded.name,
      subtitle = excluded.subtitle,
      accent = excluded.accent,
      sort_order = excluded.sort_order
  `;

  for (const cat of INITIAL_CATEGORIES) {
    await db.run(upsertCategorySql, [cat.slug, cat.name, cat.subtitle, cat.accent, cat.sort_order]);
  }

  const productCountRow = await db.get('SELECT COUNT(*) AS cnt FROM products');
  const productCount = Number(productCountRow?.cnt || 0);
  if (productCount === 0) {
    const insertProductSql = `
      INSERT INTO products (
        slug, category_slug, title, short_spec_label, badge, delivery_type, eta_text,
        price_cny, original_price_cny, stock, sold_count,
        summary, features_json, detail_sections_json, purchase_note, seo_keywords, sort_order, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `;
    for (const p of INITIAL_PRODUCTS) {
      await db.run(insertProductSql, [
        p.slug,
        p.category_slug,
        p.title,
        p.short_spec_label,
        p.badge,
        p.delivery_type,
        p.eta_text,
        p.price_cny,
        p.original_price_cny,
        p.stock,
        p.sold_count,
        p.summary,
        JSON.stringify(p.features),
        JSON.stringify(p.detail_sections),
        p.purchase_note,
        p.seo_keywords,
        p.sort_order,
      ]);
    }
  } else {
    const syncEditorialSql = `
      UPDATE products
      SET short_spec_label = ?,
          eta_text = ?,
          summary = ?,
          features_json = ?,
          detail_sections_json = ?,
          purchase_note = ?,
          seo_keywords = ?
      WHERE slug = ?
    `;
    for (const p of INITIAL_PRODUCTS) {
      await db.run(syncEditorialSql, [
        p.short_spec_label,
        p.eta_text,
        p.summary,
        JSON.stringify(p.features),
        JSON.stringify(p.detail_sections),
        p.purchase_note,
        p.seo_keywords,
        p.slug,
      ]);
    }
  }

  const adminExists = await db.get("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
  if (!adminExists) {
    await db.run('INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)', [
      'StoreAdmin',
      config.adminEmail.toLowerCase(),
      hashPassword(config.adminPassword),
      'admin',
    ]);
  }
}

export async function listCategories(db) {
  return db.all('SELECT * FROM categories ORDER BY sort_order ASC, id ASC');
}

export async function listProducts(db, { categorySlug = null, query = null, includeInactive = false } = {}) {
  const where = [];
  const params = [];
  if (!includeInactive) {
    where.push('p.is_active = 1');
  }
  if (categorySlug && categorySlug !== 'all') {
    where.push('p.category_slug = ?');
    params.push(categorySlug);
  }
  if (query && query.trim()) {
    const q = `%${query.trim()}%`;
    const normalized = query.trim().toLowerCase().includes('cluade') ? '%claude%' : q;
    where.push('(p.title LIKE ? OR p.summary LIKE ? OR p.seo_keywords LIKE ? OR p.title LIKE ? OR p.seo_keywords LIKE ?)');
    params.push(q, q, q, normalized, normalized);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await db.all(
    `SELECT p.*, c.name AS category_name, c.accent AS category_accent
     FROM products p
     JOIN categories c ON c.slug = p.category_slug
     ${whereSql}
     ORDER BY p.sort_order ASC, p.id ASC`,
    params
  );
  return rows.map(hydrateProduct);
}

export async function getProductBySlug(db, slug) {
  const row = await db.get(
    `SELECT p.*, c.name AS category_name, c.accent AS category_accent
     FROM products p
     JOIN categories c ON c.slug = p.category_slug
     WHERE p.slug = ? AND p.is_active = 1`,
    [slug]
  );
  return row ? hydrateProduct(row) : null;
}

export function hydrateProduct(row) {
  let features = [];
  let detail_sections = [];
  try {
    features = JSON.parse(row.features_json || '[]');
  } catch {
    features = [];
  }
  try {
    detail_sections = JSON.parse(row.detail_sections_json || '[]');
  } catch {
    detail_sections = [];
  }
  return {
    ...row,
    features,
    detail_sections,
  };
}

export async function getOrderWithItems(db, orderRow) {
  if (!orderRow) return null;
  const items = await db.all('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC', [orderRow.id]);
  return { ...orderRow, items };
}
