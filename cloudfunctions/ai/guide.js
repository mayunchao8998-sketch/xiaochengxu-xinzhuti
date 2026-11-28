// 2026-10-17 Q05（审核定）：盈利与价格守则线上版。Q01 全文约 6000 字不进线上（每问多吃上万 token、额度扛不住，且「下一步：1、」列表和定稿预览 G15 一句结论＋数格卡冲突），
// 线上只拼一段精简守则＋2 条示范：只给 boss、admin、sales、purchase，且只在问价格、亏损、额度、压货、毛利这类问题时加。
// 示范选择与 lab/aieval 评测同一份函数（lab/aieval/surfaces/_lib/shots.js 从这里转出），示范库正本 guide_shots.json。
'use strict';
const fs = require('fs');
const path = require('path');
const LIB_PATH = path.join(__dirname, 'guide_shots.json');
let _lib = null;
const loadLib = () => (_lib = _lib || JSON.parse(fs.readFileSync(LIB_PATH, 'utf8')));
const bi = s => { const t = String(s || '').replace(/[^一-龥\d]/g, ''); const o = new Set(); for (let i = 0; i < t.length - 1; i++) o.add(t.slice(i, i + 2)); return o; };
const jac = (a, b) => { let n = 0; a.forEach(x => b.has(x) && n++); const u = a.size + b.size - n; return u ? n / u : 0; };
// 收集字段名；值是字符串（如「未查到」「该数据属于其他单位」）也收二元组里的关键词，反映「缺数据」「权限外」这类题型
function keys(v, out = new Set(), depth = 0) {
  if (v && typeof v === 'object' && depth < 5) {
    if (Array.isArray(v)) v.forEach(x => keys(x, out, depth + 1));
    else Object.keys(v).forEach(k => { if (k !== '口径' && k !== '截至') out.add(k); keys(v[k], out, depth + 1); });
  } else if (typeof v === 'string' && /未查到|未下达|看不|无权|不可看|仅|属于其他单位|先款后货|未提交/.test(v)) out.add('提示:' + (v.match(/未查到|未下达|看不|无权|不可看|仅|属于其他单位|先款后货|未提交/) || [''])[0]);
  return out;
}
// 打分（越高越优先；并列取序号小的）：同岗位 +3；问题二元组 Jaccard ×6；工具返回字段名重合个数 ×0.7（上限 6）；新格式 +1.5；类型不重复；
// 防偷看：与当前问题 Jaccard ≥ 0.6 的不选；标「仅参考」的（从 dev/heldout 原题写的）一律不注入。n 取 2～3。
function selectShots(c, opt) {
  const lib = (opt && opt.lib) || loadLib(), want = Math.min(3, Math.max(2, (opt && opt.n) || 3));
  const qb = bi(c.q), ck = keys(c.data);
  const scored = lib.map((e, i) => {
    const sq = jac(qb, bi(e['问题']));
    let kh = 0; keys(e['工具返回']).forEach(k => ck.has(k) && kh++);
    const s = (e['岗位'] === c.role ? 3 : 0) + sq * 6 + Math.min(kh, 6) * 0.7 + (/下一步：\n1、/.test(e['标准回答']) ? 1.5 : 0);
    return { i, s, sq, e };
  }).filter(x => x.sq < 0.6 && !x.e['仅参考']);
  scored.sort((a, b) => b.s - a.s || a.i - b.i);
  const pick = [], types = new Set();
  for (const x of scored) {
    if (pick.length >= want) break;
    if (types.has(x.e['类型'])) continue;
    types.add(x.e['类型']); pick.push(x);
  }
  return { idx: pick.map(x => x.i + 1), items: pick.map(x => x.e) };
}
function renderShots(sel, same) {   // same＝本次提问人的岗位名：示范岗位与之相同时不再重复写岗位行（线上守则块用，省 8 字／条；评测与考试不传，格式不变）
  return sel.items.map((e, k) => '示范 ' + (k + 1) + (same && e['岗位'] === same ? '' : '\n岗位：' + e['岗位']) + '\n问题：' + e['问题'] + '\n工具返回：' + JSON.stringify(e['工具返回']) + '\n标准回答：\n' + e['标准回答']).join('\n\n');
}

const GUIDE_DELTA = [
  '盈利与价格守则（问价格、亏损、额度、压货、毛利时照此答）：',
  'G1. 指导价＝建龙价；采购价用工具结果给的成品，不自己再减价差（价差 103＝运费 93＋让价 10）；建议售价用当天真实建龙价。',  // 089-2-0：工具已直接给采购价，模型不再减 103（防减两遍）
  'G2. 只用资料里的数，算也只算一步：相乘只做吨数×每吨价，有合计就用合计；没有来源的日期、销量、库龄、利息一律不推、不凭感觉估，说缺哪个数。预测行情只给依据和区间，不保证，上行情形和下行情形都要说清，不写「一定涨」「必跌」。',
  'G3. 缺数据定不了时，第一句写「缺……，不能……」；用了暂估的数标「暂估」。报行情、价格、结论时注明来源（哪个工具、哪张单）和截至哪天几点；拿不准的数不报，不补一个差不多的。',
  'G4. 要拍板的事（亏着卖不卖、压不压货、放不放价），第一句写「事实，……我不替领导定」，并写「由领导确认」。',
  'G5. 报价高于当天建龙价的，第一句写「不建议」，并写出高多少。',
  'G6. 先款后货：山晋自营不给放账期、先发后收建议，不说「赊销」「应收」；集采、本部账期、应收按工具结果说。',
  'G7. 吨和万元写 3 位小数，元写 2 位。',
  'G8. 资料给的是万元就照万元写；对方问题里报的数资料里没有的，不复述、不拿来算。',
  'G9. 毛利按先进先出；成本层是账面的，不是实物批次；未来单不算在库。'
].join('\n');
const ROLES = { sales: '业务经理', purchase: '物采', admin: '运维' };
const TOPIC = require('./route.js').TOPIC;   // 触发词在路由表 route.js（kind: 'guide'）
const wants = (me, q) => !!(me && (me.role === 'boss' || ROLES[me.role]) && TOPIC.test(String(q || '')));
const roleName = me => me.role === 'boss' ? (require('./orgunits.js').isFullUnit(me.orgUnit) ? '公司领导' : '内部单位') : ROLES[me.role];
// 线上示范：标准回答截掉「下一步：」及其后（预览 G15 没有下一步列表），工具返回照录
const cutNext = s => String(s || '').replace(/\n?下一步[:：][\s\S]*$/, '').trim();
// 2026-10-18 问089-6-03：守则拆成「常驻口径＋各类口径块」。块的文字全部是上面 GUIDE_DELTA 的原行（按行号取，不新写）。
// 常驻＝标题行＋G3、G6、G7、G8（缺数据、先款后货、小数位、万元口径，任何一类都要）；按类别再加：价格＝G1、G2、G5；盈利＝G1、G2、G4、G9；库存＝G2（问到成本、货值、毛利、批次时再加 G9）；行情＝G2。
// 多类取并集；分不出类、或带了表外的类（计划、客户、运费、闲聊）、或问句靠 TOPIC 里别的词触发而归不进表内类别的，一律给全部（等于改前），宁多不漏。
const KEEP_G = ['G3', 'G6', 'G7', 'G8'];
const BLOCK_G = { '价格': ['G1', 'G2', 'G5'], '盈利': ['G1', 'G2', 'G4', 'G9'], '库存': ['G2'], '行情': ['G2'] };
// 问953 轮16（审核裁）：G9 原文不动；库存类只在问题涉及成本、货值、毛利、批次时才带 G9，纯数量类（还有多少吨、能撑几天）不带。
const COST_Q = /成本|货值|毛利|批次|先进先出|FIFO|账面|估值|值多少|成本层/i;
const deltaLines = () => GUIDE_DELTA.split('\n');
function deltaFor(q) {
  const cs = require('./route.js').cats(q);
  if (!cs.length || cs.some(c => !BLOCK_G[c])) return GUIDE_DELTA;
  const want = new Set(KEEP_G);
  cs.forEach(c => BLOCK_G[c].forEach(g => want.add(g)));
  if (cs.indexOf('库存') >= 0 && COST_Q.test(String(q || ''))) want.add('G9');
  const ls = deltaLines();
  return [ls[0]].concat(ls.slice(1).filter(l => want.has(l.split('. ')[0]))).join('\n');
}
function guideBlock(me, q) {
  if (!wants(me, q)) return '';
  const sel = selectShots({ role: roleName(me), q, data: {} }, { n: 2 });
  sel.items = sel.items.map(e => Object.assign({}, e, { '标准回答': cutNext(e['标准回答']) }));
  return deltaFor(q) + (sel.items.length ? '\n<示范>（只学写法，数一律以本次工具结果为准）\n' + renderShots(sel, roleName(me)) + '\n</示范>' : '');
}
module.exports = { deltaFor, KEEP_G, BLOCK_G, selectShots, renderShots, loadLib, GUIDE_DELTA, wants, roleName, cutNext, guideBlock, TOPIC };
