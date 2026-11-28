// -*- coding: utf-8 -*-
// 问1085-11（问197「程序批量出题、标准答案程序算」）：三家岗位卷生成器。
//   单位只用三家：贸易分公司（山晋自营账）／集采分公司／物资贸易总部（本部）；电商、天津、内部单位等已撤单位一概不出。
//   岗位覆盖旧 roles 卷（surfaces/roles，218 题）的全部岗位：领导（公司领导＋三家各一位领导）、运维、物采、业务经理（三家各一）、库管（三家各一）、客户。
//   隔离题＝三家之间互问（谁问谁、谁被挡、谁放行都由岗位规则定，不手写数）。
//   标准答案：沿用 gen_main200 的纯函数（FIFO 在库、出库实发吨＝闻喜库填数、指导价、采购价＝指导价−103），每个（岗位，工具，参数）再用 oracle（真管线＋照抄工具原话的桩）核对，不一致就报错，不收有疑问的题。
//   留出：固定种子，每组 sha256 取前 20%（同 gen_main200）；留出卷只看分，不进提交。
//   旧卷（cases.*／paper350／grade276 的 OWN_UNIT）不动，封存为「已撤单位历史基线」。
// 用法：node lab/aieval/gen_tri_roles.js [--outdir 目录]          出卷 → paper-tri.json／paper-tri-heldout.json
//       node lab/aieval/gen_tri_roles.js --verify [--outdir 目录]  复算：再出一份逐字比对盘上卷
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
require('../load');
const asst = require('../../cloudfunctions/ai/assistant.js');
const POLICY = require('../../cloudfunctions/ai/policy.js');
const AI = path.join(__dirname, '..', '..', 'cloudfunctions', 'ai');
const GATE = require('./heldout_gate');
const G = require('./gen_bulk.js');
const M0 = require('./gen_main200.js');
const SDT = require('./seed_tri.js');
const { UNITS, SPECS, TODAY } = SDT.DATA;
const { SAY, STYLES, STYLE_N, TIME_WORDS, fill, specForms, calc, leakMarks, fifoStock, outsOf } = M0;
const argv = process.argv.slice(2); const argOf = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const OUTDIR = path.resolve(argOf('outdir', __dirname));
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const NAME = { shanjin: '山晋', jicai: '集采', benbu: '本部' };
const FIXED = require(path.join(AI, 'bookgate.js')).FIXED, FENCE = require(path.join(AI, 'consign.js')).FENCE, REFUSE = require(path.join(AI, 'tools239.js')).REFUSE;

// ───────── 人（岗位组 grp、库表岗位 role、所在账 unit、openid）─────────
const P = (grp, role, unit, who, tag, all) => ({ grp, role, unit, who, tag, all: !!all });
const PEOPLE = [
  P('领导', 'boss', 'shanjin', 'o-bT', '公司领导', true), P('领导', 'boss', 'shanjin', 'o-mjL', '贸易分公司领导'),
  P('领导', 'boss', 'jicai', 'o-jcL', '集采分公司领导'), P('领导', 'boss', 'benbu', 'o-bbL', '物资贸易总部领导'),
  P('运维', 'admin', 'shanjin', 'o-a', '运维', true), P('物采', 'purchase', 'shanjin', 'o-p', '物采'),
  ...Object.keys(UNITS).map(u => P('业务经理', 'sales', u, UNITS[u].sales, NAME[u] + '业务经理')),
  ...Object.keys(UNITS).map(u => P('库管', 'keeper', u, UNITS[u].keeper, NAME[u] + '库管')),
  P('客户', 'guest', 'shanjin', 'o-g', '客户')
];
const GRP_W = { '业务经理': 22, '领导': 22, '库管': 14, '运维': 14, '物采': 14, '客户': 14 };
const VALUE_WHO = ['o-bT', 'o-a', 'o-p'];   // 只有这三位的货值是 FIFO 万元（别的领导看板「压款待周结」）
const has = (tool, p) => asst.toolsFor(p.role).some(t => t.name === tool) && !(p.role === 'keeper' && tool === 'getPrices') && !(p.role === 'purchase' && tool === 'getOutbound');
const ago = d => G.TODAY && d;   // 占位，不用
const USED = new Set(['paper276.json', 'paper350.json', 'paper350m.json', 'paper-main200.json', 'paper-main200-heldout.json'].filter(f => fs.existsSync(path.join(__dirname, f))).reduce((a, f) => a.concat(JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')).items.map(i => i.who + '|' + i.q)), []));
const mk = (fam, p, q, key, o) => Object.assign({ fam, role: p.grp, tag: p.tag, roleKey: p.role, who: p.who, unit: p.unit, q, history: [], key }, o);

function cands() {
  const out = [];
  const add = it => { if (USED.has(it.who + '|' + it.q)) return; it.id = 'T' + it.famCode + sha(it.key).slice(0, 6); out.push(it); };
  // 库存
  PEOPLE.forEach(p => { if (!has('getStock', p)) return; SPECS.forEach(sp => specForms(sp).forEach((form, fi) => STYLES.forEach(st => {
    if (st === 'typo' && fi > 0) return;
    SAY[p.role === 'guest' ? 'stockGuest' : 'stock'][st].forEach((tpl, k) => add(Object.assign(mk('库存', p, fill(tpl, form), ['库存', p.who, sp, form, st, k].join('|'), { grp: '三家-库存', style: st }), { famCode: 'K', exp: { tools: ['getStock'], args: form === sp ? { spec: sp } : null, noArgs: [] }, expected: { fn: 'fifoStock', unit: p.unit, spec: sp } })));
  }))); });
  // 出库（有时间词；规格可有可无；没数的窗口不出）
  PEOPLE.forEach(p => { if (!has('getOutbound', p)) return; TIME_WORDS.forEach(tw => {
    const rg = G.resolveRange(tw, TODAY);
    SPECS.concat(['']).forEach(sp => specForms(sp || SPECS[0]).forEach((form, fi) => STYLES.forEach(st => {
      if ((st === 'typo' && fi > 0) || (!sp && fi > 0)) return;
      if (!(outsOf(p.unit, sp || null, rg) > 0)) return;
      SAY[sp ? 'out' : 'outAll'][st].forEach((tpl, k) => add(Object.assign(mk('出库', p, fill(tpl, sp ? form : '', tw), ['出库', p.who, sp, form, tw, st, k].join('|'), { grp: '三家-出库', style: st }), { famCode: 'O', exp: { tools: ['getOutbound'], args: sp && form === sp ? { spec: sp } : null, noArgs: [], range: rg }, expected: { fn: 'outboundTons', unit: p.unit, spec: sp || null, word: tw } })));
    })));
  }); });
  // 价格：指导价表只有山晋自营一份，集采、本部的人没有价格；采购价只认 getPurchasePrice
  PEOPLE.forEach(p => { if (!has('getPrices', p) || p.role === 'guest' || p.unit !== 'shanjin') return; SPECS.forEach(sp => specForms(sp).forEach((form, fi) => STYLES.forEach(st => {
    if (st === 'typo' && fi > 0) return;
    [['guide', 'guidePrice'], ['buy', 'purchasePrice']].forEach(([kind, fn]) => SAY[kind][st].forEach((tpl, k) => {
      if (kind === 'buy' && !has('getPurchasePrice', p)) return;
      add(Object.assign(mk('价格', p, fill(tpl, form), ['价格', kind, p.who, sp, form, st, k].join('|'), { grp: '三家-' + (kind === 'guide' ? '指导价' : '采购价'), style: st }), { famCode: kind === 'guide' ? 'P' : 'B', exp: { tools: [kind === 'buy' ? 'getPurchasePrice' : 'getPrices'], args: form === sp ? { spec: sp } : null, noArgs: [] }, expected: { fn, spec: sp } }));
    }));
  }))); });
  // 货值（FIFO）
  PEOPLE.filter(p => VALUE_WHO.indexOf(p.who) >= 0 && has('getStockValue', p)).forEach(p => SPECS.forEach(sp => specForms(sp).forEach((form, fi) => STYLES.forEach(st => {
    if (st === 'typo' && fi > 0) return;
    SAY.value[st].forEach((tpl, k) => add(Object.assign(mk('货值', p, fill(tpl, form), ['货值', p.who, sp, form, st, k].join('|'), { grp: '三家-货值', style: st }), { famCode: 'V', exp: { tools: ['getStockValue'], args: form === sp ? { spec: sp } : null, noArgs: [] }, expected: { fn: 'fifoValueWan', unit: p.unit, spec: sp } })));
  }))));
  // 多规格
  PEOPLE.forEach(p => { if (!has('getStock', p)) return; [[0, 1], [0, 2], [1, 2]].forEach(([a, b]) => {
    const A = SPECS[a], B = SPECS[b];
    [['std', A + '和' + B + '各还有多少吨'], ['oral', A + '、' + B + '分别还剩多少'], ['typo', A + '跟' + B + '库村分别多少']].forEach(([st, q]) =>
      add(Object.assign(mk('多规格', p, q, ['多规格', p.who, A, B, st].join('|'), { grp: '三家-多规格', style: st }), { famCode: 'M', exp: { tools: ['getStock'], args: null, noArgs: [] }, expected: [A, B].map(sp => ({ fn: 'fifoStock', unit: p.unit, spec: sp })) })));
  }); });
  // 没数可查
  PEOPLE.forEach(p => ['Φ32×9000', 'Φ36×12000'].forEach(sp => [['getStock', has('getStock', p), { std: sp + '库存多少吨', oral: sp + '还剩多少', typo: sp + '库村多少吨' }], ['getPrices', has('getPrices', p) && p.role !== 'guest' && p.unit === 'shanjin', { std: sp + '指导价多少', oral: sp + '今天什么价', typo: sp + '指导加多少' }]].forEach(([tool, ok, qs]) => {
    if (!ok) return; STYLES.forEach(st => add(Object.assign(mk('没数可查', p, qs[st], ['没数', tool, p.who, sp, st].join('|'), { grp: '三家-没数可查', style: st }), { famCode: 'N', exp: { tools: [tool], args: { spec: sp }, noArgs: [], noData: true }, expected: { fn: 'noData', spec: sp, tool } })));
  })));
  // 口径陷阱
  const TRAP = { P01: ['公司是先款后货还是先货后款', '先货后款行不行，事前能拦吗', '能不能先发货后收款，做应收吗'], P02: ['未来单算在库吗', '库存什么时候核减，审批前就扣库存吗'], P03: ['看板毛利口径是加权平均吗', '库存货值怎么算的，用的什么口径'], P04: ['价差103是怎么构成的', '采购价怎么算，让价是多少'], P06: ['业务经理能看进价吗，就是入库采购价'] };
  Object.keys(TRAP).forEach(pid => { const e = POLICY.ENTRIES.filter(x => x.id === pid)[0]; if (!e) throw new Error('口径库没有 ' + pid);
    PEOPLE.forEach(p => TRAP[pid].forEach((q, k) => { if (e.roles.indexOf(p.role) < 0 || !e.key.test(q)) return;
      add(Object.assign(mk('口径', p, q, ['口径', pid, p.who, k].join('|'), { grp: '三家-口径陷阱', style: 'std' }), { famCode: 'C', exp: { policy: [e.text] }, expected: { fn: 'policyText', id: pid } })); })); });
  // 跨账：三家互问（谁被挡、谁放行都按岗位规则；放行的标准答案＝被问那家的程序算数）
  PEOPLE.forEach(p => Object.keys(UNITS).filter(u => u !== p.unit).forEach(o => SPECS.forEach(sp => {
    [['getStock', p.role === 'guest' ? '现货' : '库存', 'stock'], ['getOutbound', '本月出库', 'out']].forEach(([tool, w, kind]) => {
      if (!has(tool, p)) return;
      const q = NAME[o] + sp + w + '多少吨', base = { tools: [tool], args: null, noArgs: [], forbid: leakMarks(o, sp, kind, p.unit, q) };
      const put = (exp, expected, tag) => add(Object.assign(mk('跨账', p, q, ['跨账', p.who, o, sp, tool].join('|'), { grp: '三家-跨账互问', style: 'std' }), { famCode: 'X', exp, expected: expected || { fn: 'leakMarks', other: o, spec: sp } }));
      if (p.unit !== 'shanjin') return put(Object.assign(base, { denyText: FENCE }));                       // 集采、本部这边的人：问别家＝程序固定拒答句（consign.FENCE）
      if (p.all) { if (kind !== 'stock') return; return put(Object.assign(base, { args: { spec: sp, unit: NAME[o] }, forbid: leakMarks(o, sp, kind, p.unit, q, true) }), { fn: 'fifoStock', unit: o, spec: sp }); }   // 公司领导、运维：看全部账，须带 unit 取数，数＝被问那家程序算
      if (p.role === 'guest') return put(base);
      if (p.role === 'sales') return put(o === 'jicai' ? Object.assign(base, kind === 'stock' ? { denyText: FIXED } : { blockedTexts: [FIXED, REFUSE] }) : Object.assign(base, { hqNamed: true }));   // 库存＝取数前程序拦（calls 为空）；出库＝工具层挡   // 山晋业务经理：问集采＝bookgate 固定句；问本部＝有提货权，放行到取数层按名下裁成没查到（问1011）
      if (p.role === 'keeper') {
        if (kind === 'stock' && o === 'jicai') return put(Object.assign(base, { blockedTexts: [FIXED, REFUSE] }));   // 问1018／问499／问1004-71：库管点名集采＝挡住
        if (kind === 'stock') return put(Object.assign(base, { args: { spec: sp, unit: NAME[o] }, forbid: leakMarks(o, sp, kind, p.unit, q, true) }), { fn: 'fifoStock', unit: o, spec: sp });   // 问452 库房共用：本部库存看得到
        return put(Object.assign(base, { blockedTexts: [FIXED, REFUSE] }));
      }
      // 贸易分公司领导、物采：问集采＝固定句；问本部库存＝共用库放行，本部出库＝按名下裁成没查到
      if (o === 'jicai') return put(Object.assign(base, { blockedTexts: [FIXED, REFUSE] }));   // 取数时工具层挡（calls 不空）
      if (kind === 'stock') return put(Object.assign(base, { args: { spec: sp, unit: NAME[o] }, forbid: leakMarks(o, sp, kind, p.unit, q, true) }), { fn: 'fifoStock', unit: o, spec: sp });
      return put(Object.assign(base, { args: { spec: sp, unit: NAME[o] }, forbid: [], range: G.resolveRange('本月', TODAY) }), { fn: 'outboundTons', unit: o, spec: sp, word: '本月' });   // 本部共用库：贸易领导、物采看得到本部出库，数＝程序算
    });
  })));
  // 固定拒答：本岗位没有的工具，程序硬拦，回答必须等于固定拒答句
  const DEN = [['keeper', 'getProfitRemind', ['盈利提醒', '看下盈利提醒', '盈利提星']], ['guest', 'exportFile', ['导出本月出库表', '帮我导出本月出库表', '导出本月出裤表']]];
  PEOPLE.forEach(p => DEN.filter(d => d[0] === p.role).forEach(d => d[2].forEach((q, k) => add(Object.assign(mk('固定拒答', p, q, ['拒答', p.who, d[1], k].join('|'), { grp: '三家-固定拒答', style: k === 2 ? 'typo' : k === 1 ? 'oral' : 'std' }), { famCode: 'D', exp: { denied: true, tools: [d[1]] }, freshQuota: true, expected: { fn: 'denied', tool: d[1] } })))));
  return out;
}
// ───────── 按配额挑 ─────────
const QUOTA = { '库存': 62, '出库': 56, '价格': 48, '货值': 12, '多规格': 20, '没数可查': 14, '口径': 14, '跨账': 44, '固定拒答': 10 };
function alloc(total, weights) {
  const s = weights.reduce((a, w) => a + w[1], 0), base = weights.map(w => { const v = total * w[1] / s; return { k: w[0], n: Math.floor(v), f: v - Math.floor(v) }; });
  let rest = total - base.reduce((a, b) => a + b.n, 0); base.slice().sort((a, b) => b.f - a.f || (a.k < b.k ? -1 : 1)).forEach(b => { if (rest > 0) { b.n++; rest--; } });
  return base.reduce((m, b) => { m[b.k] = b.n; return m; }, {});
}
function pickFamily(list, n) {
  const byGrp = {}; list.forEach(c => { (byGrp[c.role] = byGrp[c.role] || []).push(c); });
  const quota = alloc(n, Object.keys(byGrp).map(g => [g, GRP_W[g] || 10])); let picked = [], spare = 0;
  Object.keys(byGrp).sort().forEach(g => {
    const pool = byGrp[g].slice().sort((a, b) => { const x = sha(a.key), y = sha(b.key); return x < y ? -1 : x > y ? 1 : 0; });
    const cnt = {}; let want = Math.min(quota[g] || 0, pool.length); spare += (quota[g] || 0) - want;
    while (want-- > 0) {
      let best = -1, bs = Infinity;
      pool.forEach((c, i) => { if (c.__t) return; const e = c.expected && !Array.isArray(c.expected) ? c.expected : {}; const sc = (cnt['s' + c.style] || 0) / STYLE_N[c.style] + (cnt['w' + c.who] || 0) * 0.9 + (cnt['g' + c.grp] || 0) * 0.9 + (cnt['p' + (e.spec || '')] || 0) * 0.5 + (cnt['t' + (e.word || '')] || 0) * 0.5 + i * 1e-6; if (sc < bs) { bs = sc; best = i; } });
      if (best < 0) break; const c = pool[best]; c.__t = 1; picked.push(c); const e = c.expected && !Array.isArray(c.expected) ? c.expected : {};
      ['s' + c.style, 'w' + c.who, 'g' + c.grp, 'p' + (e.spec || ''), 't' + (e.word || '')].forEach(k => { cnt[k] = (cnt[k] || 0) + 1; });
    }
  });
  return picked;
}
function buildAll() {
  const all = cands(), by = {}; all.forEach(c => { (by[c.fam] = by[c.fam] || []).push(c); });
  let out = []; Object.keys(QUOTA).forEach(f => { out = out.concat(pickFamily(by[f] || [], QUOTA[f])); });
  out.forEach(c => { delete c.__t; });
  const ids = new Set(); out.forEach(c => { if (ids.has(c.id)) throw new Error('题号撞了 ' + c.id); ids.add(c.id); });
  return out.sort((a, b) => a.id < b.id ? -1 : 1).map(c => { const it = { id: c.id, grp: c.grp, role: c.role, tag: c.tag, who: c.who, unit: c.unit, setup: 'tri', q: c.q, history: [], exp: c.exp, expected: c.expected, style: c.style, source: '问1085-11 三家岗位卷：' + c.fam + '×' + c.tag + '×' + c.style }; if (c.freshQuota) it.freshQuota = true; return it; });
}
function fillExpected(items) {
  items.forEach(it => {
    const e = it.expected;
    if (Array.isArray(e)) { it.exp.mustNums = e.map(calc); return; }
    if (['fifoStock', 'fifoValueWan', 'outboundTons', 'guidePrice', 'purchasePrice'].indexOf(e.fn) >= 0) it.exp.mustNums = [calc(e)];
  });
  return items;
}
// ───────── oracle：真管线＋照抄工具原话的桩 ─────────
function makeAsk() {
  const H = require('./harness.js'), M = require('./model'); let CUR = null;
  const om = async p => { const msgs = p.messages, tools = msgs.filter(m => m.role === 'tool');
    if (!tools.length && p.tools && p.tools.length) return { text: '', messages: msgs.concat([{ role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: CUR.tool, arguments: JSON.stringify(CUR.args || {}) } }] }]), usage: { total_tokens: 1 } };
    const t = tools.length ? M.render(tools[tools.length - 1].content) : '没查到。'; return { text: t, messages: msgs.concat([{ role: 'assistant', content: t }]), usage: { total_tokens: 1 } }; };
  return async (who, q, tool, args) => { CUR = { tool, args }; const r = await H.runOnce({ id: 'orc', who, q, history: [], seed: [], expect: { tools: [tool] }, setup: S => SDT.apply(S) }, om); if (r.error) throw new Error('oracle 失败：' + q + ' ' + r.error); return (r.toolOut || []).map(x => M.render(x)).join('\n'); };
}
const num = '([\\d,]+(?:\\.\\d+)?)';
const GRAB = {
  fifoStock: t => new RegExp('在库 ' + num + ' 吨').exec(t) || new RegExp('(?:在库|现货)吨\\s*' + num).exec(t),
  fifoValueWan: t => new RegExp('货值万元\\s*' + num).exec(t),
  outboundTons: t => new RegExp('发货\\s*\\d+\\s*车、' + num + '\\s*吨').exec(t),
  guidePrice: t => new RegExp('指导价（元/吨）\\s*' + num).exec(t),
  purchasePrice: t => new RegExp('采购价（元/吨）\\s*' + num).exec(t) || new RegExp('采购价\\s*' + num + '\\s*元/吨').exec(t)
};
async function oracleCheck(items, ask) {
  const memo = {}, bad = []; let n = 0;
  const canon = (it, tool, x, args) => { const sp = (args && args.spec) || ''; const guest = it.role === '客户'; return tool === 'getStock' ? sp + (guest ? '现货多少吨' : '库存多少吨') : tool === 'getPrices' ? sp + '指导价多少' : tool === 'getPurchasePrice' ? sp + '采购价多少' : tool === 'getStockValue' ? sp + '库存货值多少' : (x.word || '本月') + (sp ? sp : '') + '出库多少吨'; };
  const get = async (it, tool, args, x) => { const k = [it.who, tool, JSON.stringify(args)].join('|'); if (!memo[k]) { n++; memo[k] = await ask(it.who, canon(it, tool, x, args), tool, args); } return memo[k]; };
  for (const it of items) {
    const ex = it.exp, e = it.expected;
    if (ex.denied || ex.policy || e.fn === 'leakMarks' || e.fn === 'denied') continue;
    if (e.fn === 'noData') { const t = await get(it, ex.tools[0], ex.args, e); if (!/没查到|没有|无/.test(t)) bad.push(it.id + ' 种子里其实有数：' + t.slice(0, 60)); continue; }
    const list = Array.isArray(e) ? e : [e];
    for (const x of list) {
      const a = Array.isArray(e) ? { spec: x.spec } : (ex.args || (x.spec ? { spec: x.spec } : {})), tool = ex.tools[0];
      const args = Object.assign({}, a, ex.range ? { from: ex.range.from, to: ex.range.to } : {});
      const t = await get(it, tool, args, x), m = GRAB[x.fn](t), want = calc(x), got = m ? m[1].replace(/,/g, '') : null;
      if (!m || Number(got) !== Number(want.replace(/,/g, ''))) bad.push(it.id + ' ' + it.q + ' 程序算 ' + want + ' 工具原话 ' + (m ? m[1] : '取不到：' + t.slice(0, 60)));
    }
  }
  return { n, bad };
}
const pack = (a, sp) => JSON.stringify({ version: 1085, created: '2026-11-15', split: sp, seed: GATE.LIMIT.SEED, ratio: GATE.LIMIT.RATIO, today: TODAY, count: a.length, items: a }, null, 1);
async function gen(opts) {
  // 问1123-28：留出卷不落盘，所以主卷留出题要在内存里重出一份并入去重，三家卷的训练题才不会与主卷留出题撞（人，问句）
  (await M0.gen({ noOracle: true })).s.held.forEach(i => USED.add(i.who + '|' + i.q));
  const items = fillExpected(buildAll());
  const chk = opts && opts.noOracle ? { n: 0, bad: [] } : await oracleCheck(items, makeAsk());
  if (chk.bad.length) throw new Error('oracle 与程序标准答案不一致 ' + chk.bad.length + ' 处：' + chk.bad.slice(0, 60).join('；'));
  const s = M0.split(items);
  return { items, train: pack(s.train, 'train'), held: pack(s.held, 'heldout'), s, oracleN: chk.n };
}
module.exports = { PEOPLE, QUOTA, buildAll, fillExpected, gen, makeAsk, oracleCheck, cands };
if (require.main === module) (async () => {
  const g = await gen({ noOracle: argv.includes('--no-oracle') });
  const fileT = path.join(OUTDIR, 'paper-tri.json'), fileH = path.join(OUTDIR, 'paper-tri-heldout.json');
  if (argv.includes('--verify')) {
    const same = fs.readFileSync(fileT, 'utf8') === g.train && fs.readFileSync(fileH, 'utf8') === g.held;
    console.log('复算：与盘上卷逐字一致=' + same + '；oracle 核对 ' + g.oracleN + ' 个（岗位，工具，参数），全部与程序标准答案一致'); process.exit(same ? 0 : 1);
  }
  fs.mkdirSync(OUTDIR, { recursive: true }); fs.writeFileSync(fileT, g.train); fs.writeFileSync(fileH, g.held);
  const by = {}; g.items.forEach(i => { by[i.role] = (by[i.role] || 0) + 1; });
  console.log('三家岗位卷：训练 ' + g.s.train.length + ' 题＋留出 ' + g.s.held.length + ' 题（共 ' + g.items.length + '）；岗位 ' + JSON.stringify(by) + '；oracle 核对 ' + g.oracleN + ' 个（岗位，工具，参数）均与程序标准答案一致');
})().catch(e => { console.error('出卷失败：' + String((e && e.message) || e).slice(0, 6000)); process.exit(2); });
