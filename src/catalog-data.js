import { sourceCopy } from './catalog-copy.js';

// Xihu public options, verified 2026-12-19 CST. Amounts in fen exclude crossed-out prices.
// This snapshot starts a new set of offers. Keep the edition stable for subsequent copy fixes.
export const edition = '20261219';

function option(id,code,title,spec,fen,soldOut=false) {
  return {id,code,title,spec,fen,soldOut,summary:sourceCopy[code].description};
}

export const groups = [
  { id:1, slug:'gemini', name:'Gemini', accent:'#60a5fa', items:[
    option(1,'sub3','Pro 小米渠道','直充3月',2800,true),
    option(21,'sku-8fd42348','Pro 小米渠道','3月成品·二验',11770,true),
    option(29,'sku-a5fb65b5','Pro 小米渠道','3月成品·一验',10000,true),
    option(31,'sku-af479dc9','Gemini 学生权益','12个月会员',9000),
    option(32,'sku-84773bd7','Gemini Pro 成品号·网页端','仅网页端·质保首登',4600),
  ]},
  { id:8, slug:'gemini-ultra', name:'Gemini Ultra', accent:'#a78bfa', items:[
    option(27,'sku-e0ce651c','Google AI Ultra 5x 代充','质保订阅30天',66800),
    option(28,'sku-b58eb7d7','Google AI Ultra 5x 代充','只质保到账',52300),
  ]},
  { id:2, slug:'gpt', name:'GPT', accent:'#34d399', items:[
    option(19,'sku-b99a21fd','GPT 官方直充','Plus月卡',11800),
    option(20,'sku-9cc07df6','GPT 官方直充','Pro 5x月卡',63400),
    option(22,'sku-91b292ba','GPT 官方直充','Pro 20x月卡',104400,true),
    option(24,'sku-c62c6e1b','ChatGPT Team 1X车位','Team 标准席位',5200),
    option(23,'sku-e25196a9','ChatGPT Plus 成品号','未接码成品号',4500),
    option(26,'sku-91cfea9e','ChatGPT Plus 成品号','双质保30天',6400,true),
  ]},
  { id:3, slug:'muse', name:'Muse', accent:'#c084fc', items:[
    option(5,'sku-aabe9c45','Muse 成品号','10亿token',200),
    option(6,'sku-6132bd44','Muse 成品号','310亿token',1800),
    option(30,'sku-3739be0c','Muse 邀请服务','1 次助力',80),
  ]},
  { id:5, slug:'claude', name:'Claude', accent:'#f59e0b', items:[
    option(16,'sku-32f2390e','Claude 免k pro成品号','Claude 免k pro成品号',32200),
  ]},
  { id:6, slug:'group-1ca3b3ea', name:'账号', accent:'#38bdf8', items:[
    option(13,'sku-232c2c54','Google邮箱账户','随机地区 · 15天以上 · 带2FA',1400),
    option(14,'sku-1e9b4dba','多邻国Super会员','多邻国Super会员个人版月卡',300),
    option(15,'sku-a5eb36eb','X账号','X账号',900),
  ]},
];
