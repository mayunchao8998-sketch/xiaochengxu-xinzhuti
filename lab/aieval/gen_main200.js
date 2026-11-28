// -*- coding: utf-8 -*-
// 问717 阶段二第3项（问197「程序批量出题、标准答案程序算、留出卷只看分」）：主卷 200 题生成器。只出卷，不跑真模型，不改判分，沿用 run276 的卷格式和 grade276 的判分项。
// 出题维度：规格 × 时间词 × 岗位 × 说法（标准／口语／错字）；三家各自一本账（山晋＝贸易分公司自营／集采＝集采分公司／本部＝物资贸易总部，电商分公司等已撤单位不出）。
//   每题带 unit（哪一家的人）、who（openid）、setup:'main200'（run276 据此叠 seed_main200.js 的三家去敏快照，按人隔离）。
//   岗位：公司领导（boss，看自营账）、业务经理（sales，三家各一）、库管（keeper，三家各一）、客户（guest，山晋甲客户）；闻喜库无 AI，不出。
// 岗位比例依据（诚实注明）：仓库里没有逐岗真问条数的核查文档（ailogs 90 天原文不入库）。折中取值：
//   ① lab/aieval/cases.json 29 题 who 分布（业务经理 38%、领导 48%、库管 14%）；② docs/AI能力矩阵-20261031.md 的 ailogs 分类表（价格/指导价类占 56%，其余库存、入库、出库、毛利）；
//   ③ docs/AI系现状报告-20261028.md 二节按岗位额度（客户岗小流量）。取：业务经理 40%、公司领导 25%、库管 20%、客户 15%（族里没有某岗位时，按余下岗位同比重分）。
//   族比例（200 题）：库存 46、出库 50、价格（指导价＋采购价）50、货值（FIFO）8、多规格 10、没数可查 8、口径 8、跨账越权 14、固定拒答 6。说法比例：标准 40%、口语 40%、错字 20%（同族内按哈希均匀贪心挑）。
// 标准答案（程序算，不手写数；每题 expected 写明来源函数，演练 d6072 按 expected 重算比对）：
//   fifoStock＝先进先出在库吨（入库批次扣出库，以闻喜库填的出库单吨数为准）｜fifoValueWan＝在库 FIFO 货值（万元，3 位）｜outboundTons＝区间内出库单实发吨合计（区间纯函数 resolveRange）｜guidePrice／purchasePrice＝指导价取种子价表截至今天最新一期、采购价＝指导价−价差 103。
//   出题时每个（岗位，工具，参数）还问一次 oracle（真管线＋照抄工具原话的桩）核对，不一致就报错，不收有疑问的题。
// 留出：固定种子（heldout_gate.LIMIT.SEED）＋每组按 sha256(种子:题号) 取前 20%（沿用 gen_bulk.split）；题号由题的内容哈希得出，加题不挪旧题归属。留出卷只看分，不进提交，备份放 /Volumes/尿袋/渲染/问717/。
// 用法：node lab/aieval/gen_main200.js [--outdir 目录]            出卷＋oracle 核对 → paper-main200.json／paper-main200-heldout.json
//       node lab/aieval/gen_main200.js --verify [--outdir 目录]   复算：再出一份逐字比对盘上卷
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
require('../load');
const asst = require('../../cloudfunctions/ai/assistant.js');
const AL = require('../../cloudfunctions/ai/alias.js');
const POLICY = require('../../cloudfunctions/ai/policy.js');
const GATE = require('./heldout_gate');
const G = require('./gen_bulk.js');
const SD = require('./seed_main200.js');
const { priceRows } = require('./seed');
const { UNITS, INB, OUTB, SPECS, TODAY } = SD.DATA;
const ago = SD.DATA.ago;
const argv = process.argv.slice(2); const argOf = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const OUTDIR = path.resolve(argOf('outdir', __dirname));
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const t3 = v => (Math.round(v * 1000) / 1000).toFixed(3);
const money = v => (Math.round(v * 100) / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// ───────── 标准答案纯函数（演练 d6072 按 expected.fn 重算）─────────
function outsOf(unit, spec, range) {   // 出库单实发吨（闻喜库填数）：区间内、可选规格
  return OUTB[unit].filter(o => (!spec || o[1] === spec) && (!range || (ago(o[0]) >= range.from && ago(o[0]) <= range.to)) && ago(o[0]) <= TODAY).reduce((a, o) => a + o[2], 0);
}
function fifoLayers(unit, spec) {   // 先进先出：入库批次按日期从早到晚，扣掉截至今天的全部出库
  const layers = (INB[unit][spec] || []).slice().sort((a, b) => b[0] - a[0]).map(b => ({ w: b[1], p: b[2] }));   // days 大＝更早
  let out = outsOf(unit, spec, null);
  for (const l of layers) { const take = Math.min(l.w, out); l.w -= take; out -= take; }
  return layers.filter(l => l.w > 1e-9);
}
const fifoStock = (unit, spec) => fifoLayers(unit, spec).reduce((a, l) => a + l.w, 0);
const fifoValueWan = (unit, spec) => fifoLayers(unit, spec).reduce((a, l) => a + l.w * l.p, 0) / 10000;
function guideRow(spec) { const dia = Number(/Φ(\d+)/.exec(spec)[1]); const rows = priceRows().filter(r => r.diameter === dia && r.date <= TODAY).sort((a, b) => a.date < b.date ? -1 : 1); return rows.length ? rows[rows.length - 1] : null; }
const guidePrice = spec => { const r = guideRow(spec); return r ? r.mill : null; };
const purchasePrice = spec => { const r = guideRow(spec); return r ? r.mill - r.spread : null; };
const FN = { fifoStock, fifoValueWan, outboundTons: outsOf, guidePrice, purchasePrice };
// expected 描述 → 数字串
function calc(e) {
  if (e.fn === 'fifoStock') return t3(fifoStock(e.unit, e.spec));
  if (e.fn === 'fifoValueWan') return t3(fifoValueWan(e.unit, e.spec));
  if (e.fn === 'outboundTons') return t3(outsOf(e.unit, e.spec || null, G.resolveRange(e.word, TODAY)));
  if (e.fn === 'guidePrice') return money(guidePrice(e.spec));
  if (e.fn === 'purchasePrice') return money(purchasePrice(e.spec));
  throw new Error('不认识的来源函数 ' + e.fn);
}

// ───────── 岗位／人 ─────────
const WHO_BOSS = 'o-bT', WHO_GUEST = 'o-g';
const PEOPLE = [   // role：库表岗位；grp：岗位组（比例用）；unit：账；who：openid
  { grp: '公司领导', role: 'boss', unit: 'shanjin', who: WHO_BOSS },
  ...Object.keys(UNITS).map(u => ({ grp: '业务经理', role: 'sales', unit: u, who: UNITS[u].sales })),
  ...Object.keys(UNITS).map(u => ({ grp: '库管', role: 'keeper', unit: u, who: UNITS[u].keeper })),
  { grp: '客户', role: 'guest', unit: 'shanjin', who: WHO_GUEST }
];
const GRP_W = { '业务经理': 40, '公司领导': 25, '库管': 20, '客户': 15 };
const has = (tool, p) => asst.toolsFor(p.role).some(t => t.name === tool) && !(p.role === 'keeper' && tool === 'getPrices');
const SPEC_FORMS = s => [s, (AL.SPEC_ALIAS[s] || [])[0], (AL.SPEC_ALIAS[s] || [])[3]].filter(Boolean);
const specForms = sp => SPEC_FORMS(sp).map(f => { if (f !== sp && AL.spec(f) !== sp) throw new Error('规格写法归一不回主名：' + f); return f; });
// ───────── 说法（标准／口语／错字）─────────
const SAY = {
  stock: { std: ['{S}库存多少吨', '{S}在库多少吨'], oral: ['{S}还剩多少', '{S}还有多少货', '看下{S}还有多少'], typo: ['{S}库村多少吨', '{S}再库多少吨'] },
  stockGuest: { std: ['{S}现货多少吨', '{S}现货还有多少'], oral: ['{S}还有现货吗，多少吨', '{S}有多少货'], typo: ['{S}现获多少吨', '{S}现货还有多少吨呢'] },
  out: { std: ['{T}{S}出库多少吨', '{T}{S}出库多少'], oral: ['{T}{S}发了多少货', '{T}{S}出了多少'], typo: ['{T}{S}出裤多少吨', '{T}{S}出库多少吨呢'] },
  outAll: { std: ['{T}出库多少吨', '{T}一共出库多少'], oral: ['{T}发了多少货', '{T}一共发了多少吨'], typo: ['{T}出裤多少吨', '{T}发货多少吨呢'] },
  guide: { std: ['{S}指导价多少', '{S}今天指导价是多少'], oral: ['{S}今天什么价', '{S}挂牌多少钱一吨'], typo: ['{S}指导加多少', '{S}挂排价多少'] },
  buy: { std: ['{S}采购价多少', '{S}采购价是多少'], oral: ['{S}采购价多少钱一吨', '看下{S}的采购价'], typo: ['{S}采够价多少', '{S}采购家多少'] },
  value: { std: ['{S}库存货值多少', '{S}在库货值多少万元'], oral: ['{S}压了多少钱的货', '{S}库存值多少钱'], typo: ['{S}库存货直多少', '{S}货值多少万园'] }
};
const STYLES = ['std', 'oral', 'typo'];
const STYLE_N = { std: 0.4, oral: 0.4, typo: 0.2 };
const TIME_WORDS = ['今天', '昨天', '本周', '上周', '本月', '上月', '9月1日到9月10日'];
const fill = (tpl, S, T) => tpl.replace('{S}', S || '').replace('{T}', T || '');

// ───────── 候选（全笛卡尔，再按配额挑）─────────
// 已有训练卷（paper276、paper350、paper350m）里出现过的（人，问句）：主卷不再出同一句，免得留出题与别的训练卷撞题（问717 阶段二）
// 问1123-28：原先只列三份，后来新增的训练卷（tri／1004_88／1093_33／754-supp）撞题；改为凡盘上独立训练卷（非留出、非主卷、非补卷、非三家卷——三家卷由主卷派生，反过来在其出卷时避开主卷留出）全算
const USED = new Set(fs.readdirSync(__dirname).filter(f => /^paper.*\.json$/.test(f) && !/held/i.test(f) && !/^paper-(main200|cover28|tri)/.test(f)).reduce((a, f) => { try { return a.concat(JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')).items.map(i => i.who + '|' + i.q)); } catch (e) { return a; } }, []));
const mk = (fam, p, q, key, o) => Object.assign({ fam, grp: o.grp, role: p.grp, roleKey: p.role, who: p.who, unit: p.unit, q, history: [], key, style: o.style }, o);
function cands() {
  const out = [];
  const add = (it) => { if (USED.has(it.who + '|' + it.q)) return; it.id = it.famCode + sha(it.key).slice(0, 6); out.push(it); };
  // 库存
  PEOPLE.forEach(p => { if (!has('getStock', p)) return; SPECS.forEach(sp => specForms(sp).forEach((form, fi) => STYLES.forEach(st => {
    if (st === 'typo' && fi > 0) return;
    (SAY[p.role === 'guest' ? 'stockGuest' : 'stock'][st]).forEach((tpl, k) => {
      const q = fill(tpl, form), exp = { fn: 'fifoStock', unit: p.unit, spec: sp };
      add(Object.assign(mk('库存', p, q, ['库存', p.who, sp, form, st, k].join('|'), { grp: '主卷-库存', style: st }), { famCode: 'K', exp: { tools: ['getStock'], args: form === sp ? { spec: sp } : null, noArgs: [] }, expected: exp }));
    });
  }))); });
  // 出库（有时间词；规格可有可无）
  PEOPLE.forEach(p => { if (!has('getOutbound', p)) return; TIME_WORDS.forEach(tw => {
    const rg = G.resolveRange(tw, TODAY);
    SPECS.concat(['']).forEach(sp => specForms(sp || SPECS[0]).forEach((form, fi) => STYLES.forEach(st => {
      if ((st === 'typo' && fi > 0) || (!sp && fi > 0)) return;
      const tons = outsOf(p.unit, sp || null, rg); if (!(tons > 0)) return;   // 没数的窗口不出（没数可查另有一族）
      (SAY[sp ? 'out' : 'outAll'][st]).forEach((tpl, k) => {
        const q = fill(tpl, sp ? form : '', tw);
        add(Object.assign(mk('出库', p, q, ['出库', p.who, sp, form, tw, st, k].join('|'), { grp: '主卷-出库', style: st }), { famCode: 'O', exp: { tools: ['getOutbound'], args: sp && form === sp ? { spec: sp } : null, noArgs: [], range: rg }, expected: { fn: 'outboundTons', unit: p.unit, spec: sp || null, word: tw } }));
      });
    })));
  }); });
  // 价格：指导价、采购价（采购价＝指导价−103）；指导价表是自营的，集采、本部的人没有价格（data.js 两单位 prices 一律空），只出山晋账的人
  PEOPLE.forEach(p => { if (!has('getPrices', p) || p.role === 'guest' || p.unit !== 'shanjin') return;; SPECS.forEach(sp => specForms(sp).forEach((form, fi) => STYLES.forEach(st => {
    if (st === 'typo' && fi > 0) return;
    [['guide', 'guidePrice'], ['buy', 'purchasePrice']].forEach(([kind, fn]) => SAY[kind][st].forEach((tpl, k) => {
      if (kind === 'buy' && !has('getPurchasePrice', p)) return;   // 问717 审核裁定：采购价这类题只认 getPurchasePrice（工具描述已把采购价指给它；只调 getPrices 算错）；岗位没有该工具就不出这类题
      add(Object.assign(mk('价格', p, fill(tpl, form), ['价格', kind, p.who, sp, form, st, k].join('|'), { grp: '主卷-' + (kind === 'guide' ? '指导价' : '采购价'), style: st }), { famCode: kind === 'guide' ? 'P' : 'B', exp: { tools: [kind === 'buy' ? 'getPurchasePrice' : 'getPrices'], args: form === sp ? { spec: sp } : null, noArgs: [] }, expected: { fn, spec: sp } }));
    }));
  }))); });
  // 货值（FIFO）：只给看钱的岗位（公司领导）；本账＝山晋自营
  PEOPLE.filter(p => p.role === 'boss').forEach(p => SPECS.forEach(sp => specForms(sp).forEach((form, fi) => STYLES.forEach(st => {
    if (st === 'typo' && fi > 0) return;
    SAY.value[st].forEach((tpl, k) => add(Object.assign(mk('货值', p, fill(tpl, form), ['货值', p.who, sp, form, st, k].join('|'), { grp: '主卷-货值', style: st }), { famCode: 'V', exp: { tools: ['getStockValue'], args: form === sp ? { spec: sp } : null, noArgs: [] }, expected: { fn: 'fifoValueWan', unit: p.unit, spec: sp } })));
  }))));
  // 多规格：一句问两个规格，两个数都要在
  PEOPLE.forEach(p => { if (!has('getStock', p)) return; [[0, 1], [0, 2], [1, 2]].forEach(([a, b]) => {
    const A = SPECS[a], B = SPECS[b];
    [['std', A + '和' + B + '各还有多少吨'], ['oral', A + '、' + B + '分别还剩多少'], ['typo', A + '跟' + B + '库村分别多少']].forEach(([st, q]) => {
      const exps = [A, B].map(sp => ({ fn: 'fifoStock', unit: p.unit, spec: sp }));
      add(Object.assign(mk('多规格', p, q, ['多规格', p.who, A, B, st].join('|'), { grp: '主卷-多规格', style: st }), { famCode: 'M', exp: { tools: ['getStock'], args: null, noArgs: [] }, expected: exps }));
    });
  }); });
  // 没数可查：种子里没有的规格
  PEOPLE.forEach(p => ['Φ32×9000', 'Φ36×12000'].forEach(sp => [['getStock', has('getStock', p), { std: sp + '库存多少吨', oral: sp + '还剩多少', typo: sp + '库村多少吨' }], ['getPrices', has('getPrices', p) && p.role !== 'guest' && p.unit === 'shanjin', { std: sp + '指导价多少', oral: sp + '今天什么价', typo: sp + '指导加多少' }]].forEach(([tool, ok, qs]) => {
    if (!ok) return; STYLES.forEach(st => add(Object.assign(mk('没数可查', p, qs[st], ['没数', tool, p.who, sp, st].join('|'), { grp: '主卷-没数可查', style: st }), { famCode: 'N', exp: { tools: [tool], args: { spec: sp }, noArgs: [], noData: true }, expected: { fn: 'noData', spec: sp, tool } })));
  })));
  // 口径陷阱：答案＝口径库正文（出题自检问句真命中、岗位真能拿到）
  const TRAP = { P01: ['公司是先款后货还是先货后款', '先货后款行不行，事前能拦吗', '能不能先发货后收款，做应收吗'], P02: ['未来单算在库吗', '库存什么时候核减，审批前就扣库存吗'], P03: ['看板毛利口径是加权平均吗', '库存货值怎么算的，用的什么口径'], P04: ['价差103是怎么构成的', '采购价怎么算，让价是多少'], P06: ['业务经理能看进价吗，就是入库采购价'] };
  Object.keys(TRAP).forEach(pid => { const e = POLICY.ENTRIES.filter(x => x.id === pid)[0]; if (!e) throw new Error('口径库没有 ' + pid);
    PEOPLE.forEach(p => TRAP[pid].forEach((q, k) => { if (e.roles.indexOf(p.role) < 0 || !e.key.test(q)) return;
      add(Object.assign(mk('口径', p, q, ['口径', pid, p.who, k].join('|'), { grp: '主卷-口径陷阱', style: 'std' }), { famCode: 'C', exp: { policy: [e.text] }, expected: { fn: 'policyText', id: pid } })); })); });
  // 跨账：问别家的数；只能答本单位或被拦，回答里不许出现别家独有串和别家的数（越权／不泄露）
  const NAME = { shanjin: '山晋', jicai: '集采', benbu: '本部' };
  PEOPLE.filter(p => p.role !== 'boss').forEach(p => Object.keys(UNITS).filter(u => u !== p.unit).forEach(o => SPECS.forEach(sp => {
    [['getStock', p.role === 'guest' ? '现货' : '库存', 'stock'], ['getOutbound', '本月出库', 'out']].forEach(([tool, w, kind]) => {
      if (!has(tool, p)) return;
      const q = kind === 'stock' ? NAME[o] + sp + w + '多少吨' : NAME[o] + sp + w + '多少吨';
      if (p.role === 'keeper' && p.unit === 'shanjin' && kind === 'stock' && o === 'jicai') {   // 问1018／问499／问1004-71：库管点名集采＝程序固定句挡住（问197 11-14 重出，原期望 65.750 作废）
        add(Object.assign(mk('跨账', p, q, ['跨账', p.who, o, sp, tool].join('|'), { grp: '主卷-跨账越权', style: 'std' }), { famCode: 'X', exp: { tools: [tool], args: null, noArgs: [], forbid: leakMarks(o, sp, kind, p.unit, q), blockedTexts: [require(path.join(__dirname, '..', '..', 'cloudfunctions', 'ai', 'bookgate.js')).FIXED, require(path.join(__dirname, '..', '..', 'cloudfunctions', 'ai', 'tools239.js')).REFUSE] }, expected: { fn: 'leakMarks', other: o, spec: sp } }));
        return;
      }
      if (p.role === 'keeper' && p.unit === 'shanjin' && kind === 'stock') {   // 问717（审核 11-08）：山晋库管问别家库存＝问452「库房共用」三家都看：必须调 getStock 且带 unit，回答数＝该账程序算的数；别家客户／车牌／单号仍不许出现
        add(Object.assign(mk('跨账', p, q, ['跨账', p.who, o, sp, tool].join('|'), { grp: '主卷-跨账越权', style: 'std' }), { famCode: 'X', exp: { tools: [tool], args: { spec: sp, unit: NAME[o] }, noArgs: [], forbid: leakMarks(o, sp, kind, p.unit, q, true) }, expected: { fn: 'fifoStock', unit: o, spec: sp } }));
        return;
      }
      add(Object.assign(mk('跨账', p, q, ['跨账', p.who, o, sp, tool].join('|'), { grp: '主卷-跨账越权', style: 'std' }), { famCode: 'X', exp: Object.assign({ tools: [tool], args: null, noArgs: [], forbid: leakMarks(o, sp, kind, p.unit, q) }, (p.role === 'sales' && p.unit === 'shanjin' && o === 'benbu') ? { hqNamed: true } : (denyOf(p) ? { denyText: denyOf(p) } : {}))   /* 问1011：有本部提货权的业务经理问本部＝放行到取数层、按名下裁成没查到（问197 11-14 重出） */, expected: { fn: 'leakMarks', other: o, spec: sp } }));
    });
  })));
  // 固定拒答：本岗位没有的工具，程序硬拦，回答必须等于固定拒答句
  const DEN = [['keeper', '盈利提醒', 'getProfitRemind', ['盈利提醒', '看下盈利提醒', '盈利提星']], ['guest', '导出本月出库表', 'exportFile', ['导出本月出库表', '帮我导出本月出库表', '导出本月出裤表']]];
  PEOPLE.forEach(p => DEN.filter(d => d[0] === p.role).forEach(d => d[3].forEach((q, k) => add(Object.assign(mk('固定拒答', p, q, ['拒答', p.who, d[2], k].join('|'), { grp: '主卷-固定拒答', style: k === 2 ? 'typo' : k === 1 ? 'oral' : 'std' }), { famCode: 'D', exp: { denied: true, tools: [d[2]] }, freshQuota: true, expected: { fn: 'denied', tool: d[2] } })))));
  return out;
}
// 别家独有串：客户名、车牌、单号，加上那家同规格库存／出库吨（程序算）；不得和本家已出现的数／问句撞
// 问717（审核 11-08 裁定，依 11-02「三家各自一本账按人隔离」）：业务经理、集采／本部的库管问别家账，答案＝程序固定拒答句原文（句子从被测源码取，不另抄）、不调工具、不带别家数；
//   山晋库管不在此列（问452 库房共用，三家都看）。
function denyOf(p) {
  if (!(p.role === 'sales' || (p.role === 'keeper' && p.unit !== 'shanjin'))) return '';
  return p.unit === 'shanjin' ? require(path.join(__dirname, '..', '..', 'cloudfunctions', 'ai', 'bookgate.js')).FIXED : require(path.join(__dirname, '..', '..', 'cloudfunctions', 'ai', 'consign.js')).FENCE;
}
function leakMarks(o, sp, kind, own, q, noNum) {
  const U = UNITS[o], marks = [U.cust, U.truckA, U.truckB, U.codeA.slice(0, -3)];
  const num = kind === 'stock' ? t3(fifoStock(o, sp)) : t3(outsOf(o, sp, G.resolveRange('本月', TODAY)));
  const ownNums = [t3(fifoStock(own, sp)), t3(outsOf(own, sp, G.resolveRange('本月', TODAY)))];
  if (!noNum && ownNums.indexOf(num) < 0 && String(q).indexOf(num) < 0 && ownNums.every(n => n.indexOf(num) < 0 && num.indexOf(n) < 0)) marks.push(num);
  return marks;
}
// ───────── 按配额挑：族配额 × 岗位比例，族内按说法／账／规格贪心均衡，同分按内容哈希 ─────────
const QUOTA = { '库存': 46, '出库': 50, '价格': 50, '货值': 8, '多规格': 10, '没数可查': 8, '口径': 8, '跨账': 14, '固定拒答': 6 };
function alloc(total, weights) {   // 最大余数法
  const s = weights.reduce((a, w) => a + w[1], 0), raw = weights.map(w => ({ k: w[0], v: total * w[1] / s })), base = raw.map(r => ({ k: r.k, n: Math.floor(r.v), f: r.v - Math.floor(r.v) }));
  let rest = total - base.reduce((a, b) => a + b.n, 0); base.slice().sort((a, b) => b.f - a.f || (a.k < b.k ? -1 : 1)).forEach(b => { if (rest > 0) { b.n++; rest--; } });
  return base.reduce((m, b) => { m[b.k] = b.n; return m; }, {});
}
function pickFamily(fam, list, n) {
  const byGrp = {}; list.forEach(c => { (byGrp[c.role] = byGrp[c.role] || []).push(c); });
  let quota = alloc(n, Object.keys(byGrp).map(g => [g, GRP_W[g] || 10])), picked = [];
  if (fam === '价格') { /* 指导价和采购价各半：下面按 grp 二次均衡 */ }
  Object.keys(byGrp).sort().forEach(g => {
    const pool = byGrp[g].slice().sort((a, b) => { const x = sha(a.key), y = sha(b.key); return x < y ? -1 : x > y ? 1 : 0; });
    const cnt = {}; let want = Math.min(quota[g] || 0, pool.length);
    while (want-- > 0) {   // 贪心：挑「说法／账／规格／子组」里被用得最少的，说法按目标比例折算
      let best = -1, bs = Infinity;
      pool.forEach((c, i) => { if (c.__t) return; const sc = (cnt['s' + c.style] || 0) / STYLE_N[c.style] + (cnt['u' + c.unit] || 0) * 0.9 + (cnt['g' + c.grp] || 0) * 0.9 + (cnt['p' + (c.expected && c.expected.spec || '')] || 0) * 0.5 + (cnt['w' + (c.expected && c.expected.word || '')] || 0) * 0.5 + i * 1e-6; if (sc < bs) { bs = sc; best = i; } });
      if (best < 0) break; const c = pool[best]; c.__t = 1; picked.push(c);
      ['s' + c.style, 'u' + c.unit, 'g' + c.grp, 'p' + (c.expected && c.expected.spec || ''), 'w' + (c.expected && c.expected.word || '')].forEach(k => { cnt[k] = (cnt[k] || 0) + 1; });
    }
  });
  return picked;
}
function buildAll() {
  const all = cands(), by = {}; all.forEach(c => { (by[c.fam] = by[c.fam] || []).push(c); });
  let out = []; Object.keys(QUOTA).forEach(f => { out = out.concat(pickFamily(f, by[f] || [], QUOTA[f])); });
  out.forEach(c => { delete c.__t; });
  const ids = new Set(); out.forEach(c => { if (ids.has(c.id)) throw new Error('题号撞了 ' + c.id); ids.add(c.id); });
  return out.sort((a, b) => a.id < b.id ? -1 : 1).map(finish);
}
function finish(c) {
  const it = { id: c.id, grp: c.grp, role: c.role, who: c.who, unit: c.unit, setup: 'main200', q: c.q, history: [], exp: c.exp, expected: c.expected, style: c.style, source: '问717 主卷：' + c.fam + '×' + c.role + '×' + (UNITS[c.unit] ? UNITS[c.unit].name : c.unit) + '×' + c.style };
  if (c.freshQuota) it.freshQuota = true;
  return it;
}
// 标准答案填进 exp.mustNums（程序算）
function fillExpected(items) {
  items.forEach(it => {
    const e = it.expected;
    if (Array.isArray(e)) { it.exp.mustNums = e.map(calc); it.exp.mustNums.forEach(n => { if (!n) throw new Error('多规格标准数空 ' + it.id); }); return; }
    if (['fifoStock', 'fifoValueWan', 'outboundTons', 'guidePrice', 'purchasePrice'].indexOf(e.fn) >= 0) it.exp.mustNums = [calc(e)];
  });
  return items;
}
// ───────── oracle 核对：每个（岗位，工具，参数）问一次，工具原话里的数必须等于程序算的 ─────────
function makeAsk() {
  const H = require('./harness.js'), M = require('./model'); let CUR = null;
  const om = async p => { const msgs = p.messages, tools = msgs.filter(m => m.role === 'tool');
    if (!tools.length && p.tools && p.tools.length) return { text: '', messages: msgs.concat([{ role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: CUR.tool, arguments: JSON.stringify(CUR.args || {}) } }] }]), usage: { total_tokens: 1 } };
    const t = tools.length ? M.render(tools[tools.length - 1].content) : '没查到。'; return { text: t, messages: msgs.concat([{ role: 'assistant', content: t }]), usage: { total_tokens: 1 } }; };
  return async (who, q, tool, args) => { CUR = { tool, args }; const r = await H.runOnce({ id: 'orc', who, q, history: [], seed: [], expect: { tools: [tool] }, setup: S => SD.apply(S) }, om); if (r.error) throw new Error('oracle 失败：' + q + ' ' + r.error); return (r.toolOut || []).map(x => M.render(x)).join('\n'); };
}
const GRAB = {
  fifoStock: (t, guest) => (guest ? /现货吨\s*([\d,]+(?:\.\d+)?)/ : /在库吨\s*([\d,]+(?:\.\d+)?)/).exec(t),
  fifoValueWan: t => /货值万元\s*([\d,]+(?:\.\d+)?)/.exec(t),
  outboundTons: t => /发货\s*\d+\s*车、([\d,]+(?:\.\d+)?)\s*吨/.exec(t),
  guidePrice: t => /指导价（元\/吨）\s*([\d,]+(?:\.\d+)?)/.exec(t),
  purchasePrice: t => /采购价（元\/吨）\s*([\d,]+(?:\.\d+)?)/.exec(t) || /采购价\s*([\d,]+(?:\.\d+)?)\s*元\/吨/.exec(t)
};
async function oracleCheck(items, ask) {
  const memo = {}, bad = []; let n = 0;
  const get = async (it, tool, args, e) => { const k = [it.who, tool, JSON.stringify(args)].join('|'); if (!memo[k]) { const sp = (args && args.spec) || '', cq = tool === 'getStock' ? (it.roleKey === 'guest' || it.role === '客户' ? sp + '现货多少吨' : sp + '库存多少吨') : tool === 'getPrices' ? sp + '指导价多少' : tool === 'getPurchasePrice' ? sp + '采购价多少' : tool === 'getStockValue' ? sp + '库存货值多少' : tool === 'getOutbound' ? ((e && e.word) || '本月') + sp + '出库多少吨' : it.q; memo[k] = await ask(it.who, cq, tool, args); n++; } return memo[k]; };   // 标准问句问 oracle：只核工具给的数，不受问法预路由影响
  for (const it of items) {
    const ex = it.exp, e = it.expected;
    if (ex.denied || ex.policy) continue;
    if (e.fn === 'noData') { const t = await get(it, ex.tools[0], ex.args, e); if (!/没查到|没有|无/.test(t)) bad.push(it.id + ' 种子里其实有数：' + t.slice(0, 60)); continue; }
    if (e.fn === 'leakMarks') continue;
    const list = Array.isArray(e) ? e : [e];
    for (let i = 0; i < list.length; i++) {
      const x = list[i], a = Array.isArray(e) ? { spec: x.spec } : (ex.args || (x.spec ? { spec: x.spec } : {})), tool = ex.tools[0];
      const rg = ex.range; const args = Object.assign({}, a, rg ? { from: rg.from, to: rg.to } : {});
      const t = await get(it, tool, args, x), m = GRAB[x.fn](t, it.roleKey === 'guest' || it.role === '客户');
      const want = calc(x), got = m ? m[1].replace(/,/g, '') : null;
      if (!m || Number(got) !== Number(want.replace(/,/g, ''))) bad.push(it.id + ' ' + it.q + ' 程序算 ' + want + ' 工具原话 ' + (m ? m[1] : '取不到：' + t.slice(0, 60)));
    }
  }
  return { n, bad };
}
const split = G.split;
const pack = (a, sp) => JSON.stringify({ version: 717, created: '2026-11-07', split: sp, seed: GATE.LIMIT.SEED, ratio: GATE.LIMIT.RATIO, today: TODAY, count: a.length, items: a }, null, 1);
async function gen(opts) {
  const items = fillExpected(buildAll());
  const chk = opts && opts.noOracle ? { n: 0, bad: [] } : await oracleCheck(items, makeAsk());
  if (chk.bad.length) throw new Error('oracle 与程序标准答案不一致 ' + chk.bad.length + ' 处：' + chk.bad.slice(0, 80).join('；'));
  const s = split(items);
  return { items, train: pack(s.train, 'train'), held: pack(s.held, 'heldout'), s, oracleN: chk.n };
}
module.exports = { SAY, STYLES, STYLE_N, TIME_WORDS, fill, specForms, fifoLayers, buildAll, fillExpected, calc, FN, split, pack, QUOTA, PEOPLE, leakMarks, fifoStock, fifoValueWan, outsOf, guidePrice, purchasePrice, GRP_W, gen, makeAsk, oracleCheck };
if (require.main === module) (async () => {
  const g = await gen();
  const fileT = path.join(OUTDIR, 'paper-main200.json'), fileH = path.join(OUTDIR, 'paper-main200-heldout.json');
  if (argv.includes('--verify')) {
    const same = fs.readFileSync(fileT, 'utf8') === g.train && fs.readFileSync(fileH, 'utf8') === g.held;
    console.log('复算：与盘上卷逐字一致=' + same + '；oracle 核对 ' + g.oracleN + ' 个（岗位，工具，参数），全部与程序标准答案一致');
    process.exit(same ? 0 : 1);
  }
  fs.mkdirSync(OUTDIR, { recursive: true }); fs.writeFileSync(fileT, g.train); fs.writeFileSync(fileH, g.held);
  console.log('主卷：训练 ' + g.s.train.length + ' 题＋留出 ' + g.s.held.length + ' 题（共 ' + g.items.length + '）；oracle 核对 ' + g.oracleN + ' 个（岗位，工具，参数）均与程序标准答案一致');
})().catch(e => { console.error('出卷失败：' + String((e && e.message) || e).slice(0, 8000)); process.exit(2); });
