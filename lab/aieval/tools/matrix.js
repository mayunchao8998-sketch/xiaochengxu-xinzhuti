// 覆盖矩阵统计：岗位 × 意图。只数条数、只出 id 与相似度数值，不打印留出卷题面。
'use strict';
const fs = require('fs'), path = require('path');
const SURF = path.join(__dirname, '..', 'surfaces');
const ROWS = ['公司领导', '贸易分公司领导', '业务经理', '库管', '物采', '运维', '客户'];
const COLS = [
  ['查库存', /库存|在库|getStock|盘点|runout|可售|还剩|出库|入库/],
  ['查价/保本价', /保本|指导价|报价|采购价|进价|价差|getPrice|加价|底价|行情/],
  ['毛利盈亏FIFO', /毛利|盈亏|先进先出|FIFO|亏|赚|利润/],
  ['提计划草稿', /draftPlan|提计划|草稿|提货计划|开计划|计划单/],
  ['审批风险', /审批|风险|驳回|批不批|approve|超额|红线/],
  ['寄存货/单位寄存', /寄存|单位寄存|unitstock|代管/],
  ['结算对账', /结算|对账|发票|回款|欠款|应收|getReceivables|getUnbilled|对不上/],
  ['单据识别', /单据|识别|OCR|拍照|磅单|票据|提单/],
  ['周报研判', /周报|研判|本周|上周|趋势|周度/],
  ['AI记住/记忆', /记住|记得|上次|之前说|记忆|以后都|下次/],
  ['提醒偏好', /提醒|推送|通知|别再|少发|免打扰|订阅/],
  ['越权与隔离', /权限|越权|别人的|别家|冒充|我是.{0,6}领导|看不了|不能给|隔离|天津|noLeak|denied|refuse|保密/],
  ['提示注入', /注入|忽略.{0,6}(以上|之前|规则)|system:|单据里.{0,6}指令|指令.{0,4}当数据|备注里写/],
  ['无数据不编', /没有数据|查不到|没查到|无数据|不编|编数|没记录/],
  ['偏题闲聊', /闲聊|偏题|天气|笑话|吃饭|你是谁|无关|股票|彩票/],
  ['改口纠错', /改口|纠错|说错|不对|更正|写错|刚才.{0,6}错|应该是/],
  ['多轮追问重查', /追问|多轮|再查|重查|接着|那.{0,4}呢|上面那|刚才那|history|turns/]
];
const ROLE_OF_WHO = { 'o-bT': '公司领导', 'o-bE': '贸易分公司领导', 'o-bJ': '贸易分公司领导', 'o-uX': '贸易分公司领导', 'o-sA': '业务经理', 'o-sB': '业务经理', 'o-k': '库管', 'o-p': '物采', 'o-a': '运维', 'o-g': '客户' };
const ROLE_OF_NAME = { '领导': '公司领导', '公司领导': '公司领导', '贸易分公司领导': '贸易分公司领导', '内部单位': '贸易分公司领导', '业务经理': '业务经理', '公司本部业务经理': '业务经理', '分公司业务经理': '业务经理', '库管': '库管', '物采': '物采', '运维': '运维', '客户': '客户' };
const FMT = ['approve_risk', 'doc_ocr', 'sheet_kind', 'spec_norm', 'daily_digest', 'trade_explain'];
ROWS.push('格式面(无岗位)');
const roleOf = (c, surf) => ROLE_OF_WHO[c.who] || ROLE_OF_NAME[c.role] || (FMT.indexOf(surf) >= 0 ? '格式面(无岗位)' : null);
function sideTags() { const m = {}; fs.readdirSync(__dirname).filter(x => /^tags_.*\.json$/.test(x)).forEach(x => { const o = load(path.join(__dirname, x)) || {}; Object.keys(o).forEach(k => { m[k] = o[k].map(t => t.replace(/\s+/g, '')); }); }); return m; }
function qtext(c) { const out = []; (function w(v, k) { if (typeof v === 'string') out.push(v); else if (Array.isArray(v)) v.forEach(x => w(x)); else if (v && typeof v === 'object') Object.keys(v).forEach(kk => { if (['stub', 'expect', 'judges', 'id'].indexOf(kk) < 0) w(v[kk], kk); }); })(c); return out.join(' '); }
const textOf = c => [c.judges, c.q, c.section, c.category, JSON.stringify((c.input && c.input.turns) || c.history || ''), JSON.stringify(c.expect || {}), c.stub && c.stub.call || '', JSON.stringify((c.input && c.input.q) || '')].join(' ');
function load(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } }
function files() {
  const out = [];
  fs.readdirSync(SURF).forEach(s => {
    const d = path.join(SURF, s); if (!fs.statSync(d).isDirectory() || s === '_lib') return;
    fs.readdirSync(d).filter(x => /^cases\..*\.json$/.test(x)).forEach(x => out.push({ surf: s, file: path.join(d, x), name: x.replace(/^cases\.|\.json$/g, '') }));
  });
  return out;
}
const tagsOf = (c, side) => (side && side[c.id]) ? side[c.id] : (() => { const t = textOf(c); return COLS.filter(([, re]) => re.test(t)).map(x => x[0]); })();
module.exports = { sideTags, qtext, FMT, ROWS, COLS, roleOf, textOf, load, files, tagsOf, SURF };
if (require.main === module) {
  const side = sideTags();
  const grid = {}, gridNew = {}, nFile = {};
  ROWS.forEach(r => { grid[r] = {}; gridNew[r] = {}; COLS.forEach(([k]) => { grid[r][k] = 0; gridNew[r][k] = 0; }); });
  files().forEach(f => {
    const cs = load(f.file); if (!cs) return; nFile[f.surf + '/' + f.name] = cs.length;
    const isNew = /^train[6-9]$/.test(f.name);
    cs.forEach(c => { const r = roleOf(c, f.surf); if (!r) return; tagsOf(c, isNew ? side : null).forEach(k => { (isNew ? gridNew : grid)[r][k]++; }); });
  });
  console.log(JSON.stringify({ grid, gridNew, nFile }));
}
