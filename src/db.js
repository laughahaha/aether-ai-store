import { config } from './config.js';
import { createDbAdapter } from './db-adapter.js';
import { hashPassword } from './auth.js';

const INITIAL_CATEGORIES = [
  {
    slug: 'gemini',
    name: 'Gemini',
    subtitle: 'Google AI Pro 个人账号直充、成品号、Pro/Ultra 5x 美区家庭组',
    accent: '#60a5fa',
    sort_order: 1,
  },
  {
    slug: 'gpt',
    name: 'GPT',
    subtitle: 'GPT官方账号直充（Go / Plus / Pro 100）与成品 Plus 账号',
    accent: '#10b981',
    sort_order: 2,
  },
  {
    slug: 'claude',
    name: 'Claude',
    subtitle: 'Claude 免k pro成品号，质保首登和 30 天订阅',
    accent: '#f59e0b',
    sort_order: 3,
  },
  {
    slug: 'google',
    name: '谷歌',
    subtitle: 'Google 邮箱账户随机地区、多邻国 Super 会员月卡、X 账号',
    accent: '#38bdf8',
    sort_order: 4,
  },
  {
    slug: 'muse',
    name: 'Muse',
    subtitle: 'Muse 成品账号（10亿 / 310亿 token 额度），Gmail 或 Outlook 注册',
    accent: '#c084fc',
    sort_order: 5,
  },
];

const INITIAL_PRODUCTS = [
  // 1. Gemini 系列（5 个规格：原有 4 个保留我们设定的名称价格 + 新增 Ultra 5x 美区家庭组 ￥191）
  {
    slug: 'gemini-pro-3m-promo',
    category_slug: 'gemini',
    title: '【活动号】Gemini Pro 3个月',
    short_spec_label: '活动号 · 3个月',
    badge: '限时特惠',
    delivery_type: 'direct_recharge',
    eta_text: '15~30 分钟',
    price_cny: 30,
    original_price_cny: 399,
    stock: 0,
    sold_count: 842,
    summary:
      '为个人 Google 账号开通 Google AI Pro（3 个月），包含 Gemini Advanced 与 Google One 会员权益。非学生认证。Antigravity 与 Gemini 模型的使用权限以账号自身状态为准。',
    features: ['Gemini Advanced', 'Google One 会员权益', '3 个月有效期'],
    detail_sections: [
      {
        title: '包含的权益',
        items: [
          'Gemini Advanced 使用权限',
          'Google One 会员权益',
          'Antigravity 使用权限取决于账号自身状态，不在保证范围内',
        ],
      },
      {
        title: '下单与账号要求',
        items: [
          '仅支持普通个人 @gmail.com 账号，不支持企业或学校托管域邮箱',
          '账号当前无生效中的 Google One / AI Pro 订阅，且未加入 Google 家庭组',
          '请勿使用新注册账号或批量协议号提交，建议使用外区老账号',
          '提交前请提前开启两步验证（准备 3 组以上 8 位备用码，或身份验证器密钥），并关闭 Google Pay 付款资料',
        ],
      },
      {
        title: '购前须知与批量说明',
        items: [
          '订阅成功即服务完成。本服务只保证订阅开通成功，对于后续谷歌官方变动和调整不做任何保证与担保',
          '不保证所有账号拥有 Antigravity 权限，请检查网络环境和账号地区；由于个人网络环境或其他违反官方政策的行为造成订阅失效、Antigravity 封禁的，不在质保范围内',
          '服务当前异常繁忙，下单后会排队处理，队列可能超过 12 小时，急单勿拍；特价商品除服务本身不可用外不提供退款，不在质保范围内退款的扣除 50% 手续费',
          '单次购买支持 1 至 50 份，充值完成或任务结束写入终态后系统会自动擦除保存的密码与两步验证凭据',
        ],
      },
    ],
    purchase_note: '仅保证本次订阅开通成功。Antigravity 权限取决于账号自身状态，不在保证范围内。',
    seo_keywords: 'Gemini Pro 3个月,Gemini 活动号,Google AI Pro 3个月,Gemini 会员购买',
    sort_order: 1,
  },
  {
    slug: 'gemini-pro-3m-account',
    category_slug: 'gemini',
    title: '【成品号】Gemini Pro 3个月',
    short_spec_label: '成品号 · 3个月',
    badge: '成品账号',
    delivery_type: 'auto_card',
    eta_text: '付款后自动发货',
    price_cny: 55,
    original_price_cny: 140,
    stock: 85,
    sold_count: 519,
    summary: '协议开通，仅保证 Gemini 服务可用；Antigravity、Flow 等其他 Google 服务的可用性与第三方登录授权不在保证范围内。',
    features: ['Gemini Advanced', 'Google One 会员权益', '成品账号'],
    detail_sections: [
      {
        title: '服务范围',
        items: [
          '仅保证 Gemini 服务可用。Antigravity、Flow 等其他 Google 服务的可用性与第三方登录授权不在保证范围内',
        ],
      },
      {
        title: '售后政策',
        items: [
          '质保期为下单后 1 小时，以首次登录为准',
          '请勿关闭付款资料，因关闭付款资料导致会员失效的，不在售后范围内',
          '对于后续谷歌官方相关活动的变动和调整，不做任何保证与担保；购买成功后请尽快使用，会员时长不在质保范围内，存在掉订阅风险，请确认能够承担该风险再下单',
        ],
      },
      {
        title: '发货格式与 2FA 登录步骤',
        items: [
          '发货格式：账号 — 密码 — 辅助邮箱 — 2FA 密钥',
          '获取验证码：复制发货信息中的 2FA 密钥，打开 2fa.show',
          '输入密钥：将 2FA 密钥输入网站，点击获取，即可得到当前的 6 位验证码',
          '登录账号：使用账号密码登录，输入验证码即可',
        ],
      },
    ],
    purchase_note: '获取验证码：复制发货信息中的 2FA 密钥打开 2fa.show 获取 6 位动态验证码后登录。',
    seo_keywords: 'Gemini Pro 成品号,Gemini 3个月成品账号,Gemini Pro 购买',
    sort_order: 2,
  },
  {
    slug: 'gemini-pro-1m-direct',
    category_slug: 'gemini',
    title: '【官方直充】Gemini Pro 1个月',
    short_spec_label: 'Pro一个月 · 质保30天',
    badge: '质保30天',
    delivery_type: 'direct_recharge',
    eta_text: '通常 5~15 分钟完成',
    price_cny: 110,
    original_price_cny: 144,
    stock: 60,
    sold_count: 306,
    summary: '通过兑换码直充 Gemini Pro 月度套餐，有效期 1 个月。质保 30 天。',
    features: ['Gemini Pro', '月度套餐', '质保 30 天'],
    detail_sections: [
      {
        title: '商品详情与说明',
        items: [
          '购买后领取兑换码，前往专属页面自行兑换（或由直充通道协助开通）。Gemini Pro 月度套餐，有效期 1 个月',
          '下单前账号须处于无订阅状态；如订阅未到期，充值可能不到账，此情况不在质保范围内',
          '质保期为订阅 30 天；账号被封不在质保范围内',
        ],
      },
      {
        title: '下单与账号要求',
        items: [
          '仅支持普通个人 @gmail.com 账号，不支持企业或学校托管域邮箱',
          '账号当前无生效中的 Google One / AI Pro 订阅，且未加入 Google 家庭组',
        ],
      },
    ],
    purchase_note: '下单前账号须处于无订阅状态。如订阅未到期，充值可能不到账，此情况不在质保范围内。质保 30 天。',
    seo_keywords: 'Gemini Pro 官方直充,Gemini 1个月代充,Pro月卡直充',
    sort_order: 3,
  },
  {
    slug: 'gemini-pro-1m-family',
    category_slug: 'gemini',
    title: '【家庭组】Gemini Pro 1个月',
    short_spec_label: 'Pro 美区家庭组',
    badge: '独享席位',
    delivery_type: 'direct_recharge',
    eta_text: '通常 5~15 分钟完成',
    price_cny: 35,
    original_price_cny: 140,
    stock: 96,
    sold_count: 678,
    summary: '加入家庭组后使用 Google Pro 订阅权益，席位一人独享，不与他人共用。',
    features: ['独享', '反重力', '席位不共用'],
    detail_sections: [
      {
        title: '账号与使用限制（下单即视为同意以下条款）',
        items: [
          '禁止使用垃圾账号、协议账号，以及其他非正常渠道来源的账号加入家庭组。仅接受本人正常注册、正常使用的 Google 账号',
          '禁止反代、反重力等绕过官方使用方式的操作',
          '禁止破甲，以及其他违反 Google 用户协议和服务条款的行为',
          '因使用非正常渠道账号，或因反代、反重力、破甲等违规操作导致账号被封、权益被取消、席位被移出的，封号不保：不补位、不退款，质保同时失效',
          '买家自行退出家庭组、更换账号，或因买家自身原因导致权益失效的，不在质保范围内',
        ],
      },
    ],
    purchase_note: '仅接受本人正常注册使用的 Google 账号；下单后等待系统排单接收家庭组邀请。',
    seo_keywords: 'Gemini Pro 家庭组,Pro 美区家庭组,Gemini 1个月家庭版',
    sort_order: 4,
  },
  {
    slug: 'gemini-ultra-5x-family',
    category_slug: 'gemini',
    title: 'Ultra 5x 美区家庭组',
    short_spec_label: 'Ultra 5x 美区家庭组',
    badge: '今日新增',
    delivery_type: 'direct_recharge',
    eta_text: '通常 5~15 分钟完成',
    price_cny: 191,
    original_price_cny: 366,
    stock: 40,
    sold_count: 28,
    summary: '加入家庭组后使用 Google Ultra 5x 订阅权益，席位一人独享，不与他人共用。',
    features: ['独享', '反重力', 'Ultra 5x 权益'],
    detail_sections: [
      {
        title: '账号与使用限制（下单即视为同意以下条款）',
        items: [
          '禁止使用垃圾账号、协议账号，以及其他非正常渠道来源的账号加入家庭组。仅接受本人正常注册、正常使用的 Google 账号',
          '禁止反代、反重力等绕过官方使用方式的操作',
          '禁止破甲，以及其他违反 Google 用户协议和服务条款的行为',
          '因使用非正常渠道账号，或因反代、反重力、破甲等违规操作导致账号被封、权益被取消、席位被移出的，封号不保：不补位、不退款，质保同时失效',
          '买家自行退出家庭组、更换账号，或因买家自身原因导致权益失效的，不在质保范围内',
        ],
      },
    ],
    purchase_note: '仅接受本人正常注册使用的 Google 账号；下单后等待系统排单接入 Ultra 5x 美区家庭组。',
    seo_keywords: 'Ultra 5x 美区家庭组,Google Ultra 家庭组,Gemini Ultra 购买',
    sort_order: 5,
  },

  // 2. GPT 系列（4 个规格，同步 xihu.chat 详情描述，保留我们设定的名称和价格）
  {
    slug: 'gpt-go-1m-direct',
    category_slug: 'gpt',
    title: '【官方直充】GPT Go 1个月',
    short_spec_label: 'Go月卡',
    badge: 'Session直充',
    delivery_type: 'direct_recharge',
    eta_text: '通常 5~15 分钟完成',
    price_cny: 35,
    original_price_cny: 50,
    stock: 150,
    sold_count: 420,
    summary: '为 ChatGPT 账号开通 Go 月度套餐，通过 Session 方式直充。',
    features: ['ChatGPT Go', '月度套餐', '质保 30 天'],
    detail_sections: [
      {
        title: '商品详情与说明',
        items: [
          'Go 月度套餐，通过 ChatGPT Session 方式开通',
          '付款后需登录目标 ChatGPT 账号，访问 chatgpt.com/api/auth/session，复制完整 JSON 提交',
        ],
      },
      {
        title: '下单前必读',
        items: [
          '请先创建好 ChatGPT 账号再下单',
          '请确保目标账号当前无生效中且冲突的订阅（升级、半价套餐需满足对应账号资格要求）',
          '质保 30 天，仅保证本次下单套餐开通成功；因个人网络环境或违反官方政策导致的封号、封禁不在质保范围内',
        ],
      },
    ],
    purchase_note: '本商品通过 ChatGPT Session JSON 自动开通订阅，请确保目标账号无生效中的冲突订阅。',
    seo_keywords: 'GPT Go 官方直充,ChatGPT Go 1个月,OpenAI 会员充值',
    sort_order: 6,
  },
  {
    slug: 'gpt-plus-1m-direct',
    category_slug: 'gpt',
    title: '【官方直充】GPT Plus 1个月',
    short_spec_label: 'Plus月卡',
    badge: '热销旗舰',
    delivery_type: 'direct_recharge',
    eta_text: '5~15 分钟',
    price_cny: 120,
    original_price_cny: 140,
    stock: 110,
    sold_count: 1420,
    summary: '为你的 ChatGPT 官方账号开通 Plus 月度套餐。',
    features: ['Codex', 'Dots', '质保 30 天'],
    detail_sections: [
      {
        title: '下单前必读',
        items: [
          '请先创建好 ChatGPT 账号再下单',
          '1 个月套餐：同一账号当月只能充值一次；当前 Pro / Plus 套餐未过期不能充值',
          '卡密自动充值，充值时间 3–5 分钟',
          '质保 30 天',
        ],
      },
      {
        title: '直充说明与质保口径',
        items: [
          '本商品通过 ChatGPT Session JSON 自动开通订阅，付款后需登录目标 ChatGPT 账号并访问 chatgpt.com/api/auth/session，复制完整 JSON 提交',
          '请确保目标账号当前无生效中且冲突的订阅（升级、半价套餐需满足对应账号资格要求）',
          '质保 30 天，仅保证本次下单套餐开通成功；因个人网络环境或违反官方政策导致的封号、封禁不在质保范围内',
        ],
      },
    ],
    purchase_note: '质保 30 天。同一账号当月只能充值一次，当前 Pro / Plus 套餐未过期不能充值。',
    seo_keywords: 'GPT Plus 官方直充,ChatGPT Plus 代充,ChatGPT Plus 1个月',
    sort_order: 7,
  },
  {
    slug: 'gpt-plus-1m-account',
    category_slug: 'gpt',
    title: '【成品号】GPT Plus 1个月',
    short_spec_label: '成品Plus',
    badge: '成品账号',
    delivery_type: 'auto_card',
    eta_text: '通常 5~15 分钟完成',
    price_cny: 90,
    original_price_cny: 140,
    stock: 0,
    sold_count: 935,
    summary: 'Plus 成品账号，有效期 1 个月。',
    features: ['ChatGPT Plus', '成品账号', '1 个月'],
    detail_sections: [
      {
        title: '商品详情与说明',
        items: [
          '成品账号，有效期 1 个月',
          '通过半价渠道开通。质保订阅本身；账号封禁不在质保范围内',
        ],
      },
    ],
    purchase_note: '成品账号，有效期 1 个月。通过半价渠道开通。质保订阅本身；账号封禁不在质保范围内。',
    seo_keywords: 'GPT Plus 成品号,ChatGPT Plus 独享账号,Plus成品一个月',
    sort_order: 8,
  },
  {
    slug: 'gpt-pro-100-1m-direct',
    category_slug: 'gpt',
    title: '【官方直充】GPT Pro 100 1个月',
    short_spec_label: 'Pro100月卡',
    badge: 'Pro100',
    delivery_type: 'direct_recharge',
    eta_text: '通常 5~15 分钟完成',
    price_cny: 630,
    original_price_cny: 670,
    stock: 25,
    sold_count: 164,
    summary: '为你的 ChatGPT 账号开通 Pro100 月度套餐。',
    features: ['Codex', 'Dots', '质保 30 天'],
    detail_sections: [
      {
        title: '商品详情与说明',
        items: [
          'Pro100 月度套餐，通过 ChatGPT Session 方式开通。付款后需登录目标 ChatGPT 账号，访问 chatgpt.com/api/auth/session，复制完整 JSON 提交',
          '1 个月套餐：同一账号当月只能充值一次；当前 Pro / Plus 套餐未过期不能充值',
          '质保 30 天，仅保证本次下单套餐开通成功；因个人网络环境或违反官方政策导致的封号、封禁不在质保范围内',
        ],
      },
    ],
    purchase_note: '本商品通过 ChatGPT Session JSON 自动开通订阅，同一账号当月限充一次，质保 30 天。',
    seo_keywords: 'GPT Pro 100,Pro100月卡直充,OpenAI Pro 会员',
    sort_order: 9,
  },

  // 3. Claude 系列（保留名称与价格，详情与 xihu.chat 一致）
  {
    slug: 'claude-pro-1m-account',
    category_slug: 'claude',
    title: '【成品号】Claude pro 1个月',
    short_spec_label: 'Claude 免k pro成品号',
    badge: '质保30天',
    delivery_type: 'auto_card',
    eta_text: '通常 5~15 分钟完成',
    price_cny: 330,
    original_price_cny: 0,
    stock: 32,
    sold_count: 388,
    summary: 'Claude 免k pro成品号，质保首登和 30 天订阅！',
    features: ['质保首登和30天订阅', '非 Outlook / Gmail', '可配置 Claude Code'],
    detail_sections: [
      {
        title: '商品详情与说明',
        items: [
          '质保首登和 30 天订阅！',
          '稳定号！稳定号！不是 outlook 邮箱和 gmail！',
          '自己实测基本 3% 封号率，都是因为环境操作问题',
          '美区供不应求，新加坡、瑞典节点号源均有，下单前可确认地区库存',
          '验收没问题的话尽快修改邮箱密码！可以配置 Claude Code / Claude cage',
        ],
      },
    ],
    purchase_note: '质保首登和 30 天订阅，验收没问题后请尽快修改邮箱密码并保持稳定干净网络环境。',
    seo_keywords: 'Claude Pro 成品号,Claude 免k pro成品号,Cluade Pro 1个月',
    sort_order: 10,
  },

  // 4. 谷歌 / 账号系列（原有 2 个保留名称价格并同步详情 + 新增 X账号 ￥9）
  {
    slug: 'google-gmail-random-region',
    category_slug: 'google',
    title: 'Google 邮箱账户随机地区',
    short_spec_label: 'Google邮箱账户随机地区',
    badge: '质保首登',
    delivery_type: 'auto_card',
    eta_text: '通常 5~15 分钟完成',
    price_cny: 15,
    original_price_cny: 0,
    stock: 300,
    sold_count: 2150,
    summary: 'Google 邮箱账户随机地区，发货格式：账号----密码----2fa，登录 2FA 可用（https://2fa.show）。',
    features: ['发货带 2FA 密钥', '支持 2fa.show 登录', '质保首登'],
    detail_sections: [
      {
        title: '商品详情与说明',
        items: [
          '发货格式：账号----密码----2fa',
          '登录 2Fa 可用（https://2fa.show）',
          '部分账号可能有轻微使用痕迹介意勿拍',
          '质保：质保首登，拿到邮箱上号后先养一养自己的设备 IP，不用马上修改安全信息，容易触发风控，在 7 天进行修改最佳',
          '仅保证 gmail 可用，因 google 业务范围太广，我们无法对成百上千不同需求的用户定制化服务，包括不限于 google 其他功能以及需要注册各种账号等等服务，建议勿拍，不对 gmail 外其他业务售后！',
        ],
      },
    ],
    purchase_note: '质保首登，拿到邮箱上号后先养一养设备 IP，建议 7 天后再修改安全信息。',
    seo_keywords: 'Google 邮箱账户随机地区,Gmail 购买,谷歌邮箱成品号',
    sort_order: 11,
  },
  {
    slug: 'duolingo-super-1m-card',
    category_slug: 'google',
    title: '多邻国Super会员月卡',
    short_spec_label: '多邻国Super会员个人版月卡',
    badge: '卡密兑换',
    delivery_type: 'auto_card',
    eta_text: '通常 5~15 分钟完成',
    price_cny: 3,
    original_price_cny: 0,
    stock: 500,
    sold_count: 3280,
    summary: '多邻国 Super 会员个人版月卡，卡密不过期，兑换日开始起算时间。',
    features: ['卡密不过期', '个人版月卡', '兑换页面带教程'],
    detail_sections: [
      {
        title: '兑换步骤与说明',
        items: [
          '1. 复制收到的卡密链接，使用浏览器打开（卡密不过期，兑换日开始起算时间）',
          '2. 使用手机号 + 验证码或账号 + 密码登录进行兑换',
          '3. 兑换前提：你的账号当前无 Super、Max 会员，处于普通账号状态或会员已过期，已有会员的账号无法叠加兑换',
          '4. 兑换页面自带详细教程，操作前建议先观看教程再进行兑换',
        ],
      },
    ],
    purchase_note: '兑换前提：账号当前需无生效中的 Super / Max 会员，已有会员无法叠加兑换。',
    seo_keywords: '多邻国Super会员月卡,多邻国Super会员个人版月卡,Duolingo Super',
    sort_order: 12,
  },
  {
    slug: 'x-account',
    category_slug: 'google',
    title: 'X账号',
    short_spec_label: 'X账号',
    badge: '今日新增',
    delivery_type: 'auto_card',
    eta_text: '通常 5~15 分钟完成',
    price_cny: 9,
    original_price_cny: 0,
    stock: 100,
    sold_count: 42,
    summary: 'X账号（发货格式：用户名----密码----2FA密钥----令牌），严格使用身份验证令牌登录。',
    features: ['带 2FA 密钥与令牌', '30min 首登售后', '防关联浏览器适用'],
    detail_sections: [
      {
        title: '购前确认与售后窗口',
        items: [
          '购买前先确认能够正常访问 X：请先打开 https://x.com/ 访问测试或 X 官网。无法正常访问时，请先不要购买；因不能正常访问 X 而导致无法登录，不提供售后',
          '售后窗口从购买时起算：30min 内完成首次登录并反馈账号或密码错误，非账号密码错误不退换。请勿购买后长时间搁置；“几天后再改资料”的建议不代表可以推迟首次登录',
        ],
      },
      {
        title: '发货格式与登录要求',
        items: [
          '发货格式是：用户名----密码----2FA密钥----令牌',
          '邮箱不可用。交付中如有邮箱字段，仅作为账号资料保留',
          '为最大限度延长账号使用寿命并保障安全，必须通过防关联浏览器或自动化工具，严格使用身份验证令牌登录所购买的账号',
        ],
      },
    ],
    purchase_note: '购买前请先确认能正常访问 x.com；售后窗口为购买后 30 分钟内首次登录反馈账号密码问题。',
    seo_keywords: 'X账号,Twitter账号购买,X 2FA 令牌账号',
    sort_order: 13,
  },

  // 5. Muse 系列（同步 xihu.chat 详情描述，保留名称和价格）
  {
    slug: 'muse-token-1b',
    category_slug: 'muse',
    title: '10亿Token',
    short_spec_label: '10亿token',
    badge: '质保24小时',
    delivery_type: 'auto_card',
    eta_text: '付款后自动发货',
    price_cny: 2,
    original_price_cny: 15,
    stock: 999,
    sold_count: 1890,
    summary: 'Muse 成品账号，10 亿 token 额度，Gmail 或 Outlook 邮箱注册。收到后可直接登录使用。',
    features: ['Muse', '10 亿 token', '质保 24 小时'],
    detail_sections: [
      {
        title: '登录方式与网络要求',
        items: [
          '登录方式为账号加验证码链接，收到后可直接登录使用',
          '登录前请开启全局代理（建议美国节点），建议配合浏览器无痕模式使用',
          '请提前检查 IP 纯净度，避免因网络环境异常导致登录失败',
        ],
      },
      {
        title: '账号安全与修改密码',
        items: [
          '收到后请先使用提供的原始账号密码登录，保持稳定的登录环境，不要频繁更换 IP、设备或地区',
          '建议稳定使用 7 天后再修改密码，避免刚登录就频繁修改账号信息而触发平台安全验证',
        ],
      },
      {
        title: '质保与售后',
        items: [
          '质保期为下单后 24 小时，期间账号本身出现问题可售后更换。视频生成功能不在保证范围内',
          '首次登录遇到账号错误、无法登录等问题，请联系售后客服处理',
        ],
      },
    ],
    purchase_note: '质保期为下单后 24 小时，期间账号本身出现问题可售后更换。视频生成功能不在保证范围内。',
    seo_keywords: 'Muse 10亿Token,Muse 成品号,10亿token',
    sort_order: 14,
  },
  {
    slug: 'muse-token-31b',
    category_slug: 'muse',
    title: '310亿Token',
    short_spec_label: '310亿token',
    badge: '超值大容量',
    delivery_type: 'auto_card',
    eta_text: '付款后自动发货',
    price_cny: 18,
    original_price_cny: 200,
    stock: 420,
    sold_count: 765,
    summary: 'Muse 成品账号，310 亿 token 额度，Gmail 或 Outlook 邮箱注册。收到后可直接登录使用。',
    features: ['Muse', '310 亿 token', '质保 24 小时'],
    detail_sections: [
      {
        title: '登录方式与网络要求',
        items: [
          '登录方式为账号加验证码链接，收到后可直接登录使用',
          '登录前请开启全局代理（建议美国节点），建议配合浏览器无痕模式使用',
          '请提前检查 IP 纯净度，避免因网络环境异常导致登录失败',
        ],
      },
      {
        title: '账号安全与修改密码',
        items: [
          '收到后请先使用提供的原始账号密码登录，保持稳定的登录环境，不要频繁更换 IP、设备或地区',
          '建议稳定使用 7 天后再修改密码，避免刚登录就频繁修改账号信息而触发平台安全验证',
        ],
      },
      {
        title: '质保与售后',
        items: [
          '质保期为下单后 24 小时，期间账号本身出现问题可售后更换。视频生成功能不在保证范围内',
          '首次登录遇到账号错误、无法登录等问题，请联系售后客服处理',
        ],
      },
    ],
    purchase_note: '质保期为下单后 24 小时，期间账号本身出现问题可售后更换。视频生成功能不在保证范围内。',
    seo_keywords: 'Muse 310亿Token,Muse 成品号,310亿token',
    sort_order: 15,
  },
];

let dbInstance = null;
let dbInitPromise = null;

// Only a local development store may bootstrap SQLite. Check before the
// adapter constructor can create a directory, file or WAL.
function requiresTurso() {
  return process.env.RENDER === 'true' || !!process.env.RENDER_SERVICE_ID ||
    process.env.NODE_ENV === 'production' || !!config.tursoUrl || !!config.tursoToken ||
    !['localhost', '127.0.0.1', '[::1]'].includes(new URL(config.siteUrl).hostname);
}

export async function getDb() {
  if (dbInstance) return dbInstance;
  if (dbInitPromise) return dbInitPromise;
  if (requiresTurso() && (!config.tursoUrl.trim() || !config.tursoToken.trim())) {
    throw new Error('生产存储配置不完整，已停止初始化');
  }

  dbInitPromise = (async () => {
    const db = createDbAdapter({
      dbPath: config.dbPath,
      tursoUrl: config.tursoUrl,
      tursoToken: config.tursoToken,
    });
    try {
      await prepareStore(db);
    } catch (error) {
      db.close();
      dbInitPromise = null;
      throw error;
    }
    dbInstance = db;
    return db;
  })();

  return dbInitPromise;
}

export async function prepareStore(db) {
  // Remote startup is read-only, even if schema objects or legacy markers
  // are missing. Never run migrations, seeds or role updates in production.
  if (requiresTurso() || db.kind === 'turso-http') {
    if (db.kind !== 'turso-http') throw new Error('生产数据库为空或存储类型不符');
    const state = await db.get(`SELECT
      (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name IN
        ('users','sessions','products','categories','orders','order_items','app_settings'))=7
      AND EXISTS (SELECT short_spec_label, eta_text, detail_sections_json, purchase_note FROM products)
      AND EXISTS (SELECT 1 FROM categories) AS ready`)
      .catch(() => { throw new Error('生产存储只读检查失败'); });
    if (state?.ready !== 1) throw new Error('生产数据库为空或结构不完整');
    return;
  }

  // Local development only.
  let ready;
  try {
    const admins = config.adminEmails;
    ready = await db.get(`SELECT
      (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name IN
        ('users','sessions','products','categories','orders','order_items','app_settings'))=7
      AND (SELECT COUNT(*) FROM sqlite_master WHERE type='index' AND name IN
        ('idx_orders_order_no','idx_orders_user_id','idx_orders_contact_email','idx_products_category'))=4
      AND (SELECT COUNT(*) FROM pragma_table_info('products') WHERE name IN
        ('short_spec_label','eta_text','detail_sections_json','purchase_note'))=4
      AND (SELECT COUNT(*) FROM categories WHERE slug IN ('gemini','gpt','claude','google','muse'))=5
      AND EXISTS (SELECT 1 FROM products)
      AND EXISTS (SELECT 1 FROM users WHERE role='admin')
      AND NOT EXISTS (SELECT 1 FROM users WHERE role<>'admin'
        AND LOWER(email) IN (${admins.map(()=>'?').join(',') || 'NULL'})) AS ready`, admins);
  } catch (error) {
    if (!/no such (?:table|column):/i.test(error.message)) throw error;
  }
  if (ready?.ready === 1) return;
  // Only a brand-new database may receive demo inventory. An empty existing
  // table or a missing seed marker is never evidence of available stock.
  const schema = await db.get("SELECT COUNT(*) AS cnt FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
  await initSchema(db);
  await seedDatabase(db, schema?.cnt === 0);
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

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_orders_order_no ON orders(order_no);
    CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
    CREATE INDEX IF NOT EXISTS idx_orders_contact_email ON orders(contact_email);
    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_slug);
  `);
  await ensureProductColumns(db);
}

async function seedDatabase(db, freshDatabase) {
  const upsertCategorySql = `
    INSERT INTO categories (slug, name, subtitle, accent, sort_order)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(slug) DO NOTHING
  `;

  for (const cat of INITIAL_CATEGORIES) {
    await db.run(upsertCategorySql, [cat.slug, cat.name, cat.subtitle, cat.accent, cat.sort_order]);
  }

  const catalogSeeded = await db.get("SELECT value FROM app_settings WHERE key = 'seed_catalog_v20261215'");
  const productCountRow = await db.get('SELECT COUNT(*) AS cnt FROM products');
  const productCount = Number(productCountRow?.cnt || 0);

  // Missing legacy markers must never overwrite a merchant's existing catalog or reset stock.
  if (freshDatabase && productCount === 0 && !catalogSeeded) {
    const insertProductSql = `
      INSERT INTO products (
        slug, category_slug, title, short_spec_label, badge, delivery_type, eta_text,
        price_cny, original_price_cny, stock, sold_count,
        summary, features_json, detail_sections_json, purchase_note, seo_keywords, sort_order, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `;

    await db.transaction(async tx => {
      for (const p of INITIAL_PRODUCTS) {
        await tx.run(insertProductSql, [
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

      await tx.run(
        `INSERT INTO app_settings (key, value) VALUES ('seed_catalog_v20261215', '1')
         ON CONFLICT(key) DO UPDATE SET value = '1', updated_at = datetime('now')`
      );
    });
  }

  for (const adminAddr of config.adminEmails) {
    await db.run("UPDATE users SET role = 'admin' WHERE LOWER(email) = ?", [adminAddr]);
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

export async function listCategories(db, { listedOnly = false } = {}) {
  const visible = listedOnly
    ? 'WHERE EXISTS (SELECT 1 FROM products p WHERE p.category_slug = c.slug AND p.is_active = 1)'
    : '';
  return db.all(`SELECT c.* FROM categories c ${visible} ORDER BY c.sort_order ASC, c.id ASC`);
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

// Keep the existing array format. The optional first section stores the tip
// separately from editable details, including an explicit empty override.
export function encodeDetails(sections, extraNote, merchantFields = []) {
  if (extraNote === undefined && !merchantFields.length) return JSON.stringify(sections);
  const tip = {title:'重要提示：', sourceExtra:true, items:extraNote ? [extraNote] : []};
  if (merchantFields.length) tip.merchantFields = merchantFields;
  return JSON.stringify([tip, ...sections]);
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
    if (!Array.isArray(detail_sections)) detail_sections = [];
  } catch {
    detail_sections = [];
  }
  const tip = detail_sections[0]?.sourceExtra === true ? detail_sections.shift() : null;
  return {
    ...row,
    ...(tip ? {
      extraNote:tip.items?.[0] ?? '',
      merchantFields:Array.isArray(tip.merchantFields) ? tip.merchantFields : [],
    } : {}),
    features,
    detail_sections,
  };
}

export async function getOrderWithItems(db, orderRow) {
  if (!orderRow) return null;
  const items = await db.all('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC', [orderRow.id]);
  return { ...orderRow, items };
}
