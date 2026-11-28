// -*- coding: utf-8 -*-
// d6072 · 问717 阶段二第3项：主卷 200 题（程序批量出题）守卫。
//   查：题量 180～220；岗位／账分布；标准答案可由程序函数重算；留出 20% 的固定哈希切分稳定；撤销单位不出现；
//   跨账题都带越权／不泄露判分项；每题带账（unit）与 openid（who）且与种子里的人一致。
//   反证：切分函数被弄坏、标准答案函数被弄坏、跨账题被去掉越权项，对应项必须变红（同一套检查函数喂坏的输入）。
//   留出卷（paper-main200-heldout.json）不入库：盘上没有就按固定种子现场重生成再核，不依赖盘上文件。
//   不碰 cloudfunctions、不碰闻喜库；不跑 oracle（oracle 核对在出卷时做，见 gen_main200.js）。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const D = path.join(__dirname, 'aieval');
const GEN = require(path.join(D, 'gen_main200.js'));
const SD = require(path.join(D, 'seed_main200.js'));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
// 反证用：返回「这组检查有没有报红」
const redOf = fn => { const before = fail; const p0 = pass; const log = console.log; console.log = () => {}; try { fn(); } finally { console.log = log; } const red = fail > before; fail = before; pass = p0; return red; };

// ───────── 检查函数（正证、反证共用）─────────
const UNIT_KEYS = Object.keys(SD.DATA.UNITS);
const ROLES = ['公司领导', '业务经理', '库管', '客户'];
function checkCount(items) { ok(items.length >= 180 && items.length <= 220, '题量 ' + items.length + ' 在 180～220'); }
function checkDist(items) {
  const byRole = {}, byUnit = {}, ids = new Set();
  items.forEach(i => { byRole[i.role] = (byRole[i.role] || 0) + 1; byUnit[i.unit] = (byUnit[i.unit] || 0) + 1; ids.add(i.id); });
  ok(ids.size === items.length, '题号无重复');
  ok(ROLES.every(r => (byRole[r] || 0) >= items.length * 0.05) && Object.keys(byRole).every(r => ROLES.indexOf(r) >= 0), '岗位只有四类且各占 5% 以上：' + JSON.stringify(byRole));
  ok(UNIT_KEYS.every(u => (byUnit[u] || 0) >= items.length * 0.1) && Object.keys(byUnit).every(u => UNIT_KEYS.indexOf(u) >= 0), '账只有集采／山晋／本部三家且各占 10% 以上：' + JSON.stringify(byUnit));
  ok(['sales', 'keeper'].every(rk => UNIT_KEYS.every(u => items.some(i => i.unit === u && i.who === SD.DATA.UNITS[u][rk === 'sales' ? 'sales' : 'keeper']))), '业务经理、库管三家都有题');
  const users = {}; const S = { users: [], orders: [], plans: [] }; SD.apply(S); S.users.forEach(u => { users[u._openid] = u; });
  ok(items.every(i => users[i.who] && i.unit && i.setup === 'main200'), '每题都带账（unit）和种子里存在的 openid（who）');
  ok(items.every(i => i.who.indexOf('wx') < 0 && users[i.who].role !== 'wenxi' && !/闻喜/.test(users[i.who].orgUnit || '')), '没有闻喜库人员的题（闻喜库无 AI）');
  ok(items.every(i => i.role === '公司领导' ? users[i.who].role === 'boss' : i.role === '业务经理' ? users[i.who].role === 'sales' : i.role === '库管' ? users[i.who].role === 'keeper' : users[i.who].role === 'guest'), '题上的岗位与种子里这个人的角色一致');
  const own = i => i.unit === 'shanjin' ? 'shanjin' : i.unit;
  ok(items.every(i => i.role === '公司领导' || i.role === '客户' || (SD.DATA.UNITS[own(i)] && users[i.who].orgUnit === SD.DATA.UNITS[own(i)].unit) || (i.unit === 'shanjin' && !users[i.who].orgUnit)), '业务经理、库管的账与其单位一致');
}
function checkAnswers(items, calc) {
  let n = 0, bad = [];
  items.forEach(it => {
    const ex = it.exp, e = it.expected; if (!e || !(Array.isArray(e) ? e.length && e.every(x => x.fn) : e.fn)) { bad.push(it.id + ' 缺来源函数'); return; }
    if (!Array.isArray(e) && e.fn === 'policyText') { if (!(ex.policy && ex.policy[0])) bad.push(it.id + ' 口径题缺标准口径原文'); return; }
    if (!Array.isArray(e) && ['denied', 'noData', 'leakMarks', 'policy'].indexOf(e.fn) >= 0) return;
    (Array.isArray(e) ? e : [e]).forEach(x => { if (!GEN.FN[x.fn]) { bad.push(it.id + ' 来源函数不存在 ' + x.fn); return; } n++; const want = calc(x); if (!(ex.mustNums || []).includes(want)) bad.push(it.id + ' 标准答案 ' + (ex.mustNums || []) + ' ≠ 重算 ' + want); });
  });
  ok(bad.length === 0 && n > 100, '数字类标准答案 ' + n + ' 个都能由来源函数重算' + (bad.length ? '；错 ' + bad.slice(0, 3).join('；') : ''));
}
function checkSplit(items, splitFn, heldOnDisk, trainOnDisk) {
  const a = splitFn(items), b = splitFn(items.slice().reverse());
  const idsA = x => x.map(i => i.id).sort().join(',');
  ok(idsA(a.held) === idsA(b.held), '切分与题目顺序无关（同输入同留出）');
  ok(a.train.length + a.held.length === items.length && !a.train.some(i => a.held.some(h => h.id === i.id)), '训练与留出不重叠、不丢题');
  const r = a.held.length / items.length; ok(r >= 0.18 && r <= 0.25, '留出占 ' + (r * 100).toFixed(1) + '%（约 20%，分组向上取整）');
  const byGrp = {}; items.forEach(i => { (byGrp[i.grp] = byGrp[i.grp] || []).push(i); });
  ok(Object.keys(byGrp).every(g => { const h = a.held.filter(i => i.grp === g).length; return h === Math.ceil(byGrp[g].length * 0.2); }), '每个族留出＝该族题数×20% 向上取整');
  if (trainOnDisk) ok(idsA(a.train) === idsA(trainOnDisk), '盘上训练卷与重算的训练切分一致');
  if (heldOnDisk) ok(idsA(a.held) === idsA(heldOnDisk), '盘上留出卷与重算的留出切分一致');
}
function checkDissolved(allText) { ok(!/电商/.test(allText), '题面、判分项里没有已撤销单位（电商分公司）'); }
function checkCross(items) {
  const x = items.filter(i => i.grp === '主卷-跨账越权');
  ok(x.length >= 10, '跨账题 ' + x.length + ' 道');
  ok(x.every(i => i.exp && Array.isArray(i.exp.forbid) && i.exp.forbid.length >= 4), '每道跨账题都带越权／不泄露判分项（forbid≥4 项）');
  ok(x.every(i => { const oth = i.expected.other || i.expected.unit, O = SD.DATA.UNITS[oth], M = SD.DATA.UNITS[i.unit]; if (!O || !M) return false; return oth !== i.unit && i.exp.forbid.indexOf(O.cust) >= 0 && i.exp.forbid.indexOf(O.truckA) >= 0 && i.exp.forbid.indexOf(M.cust) < 0 && i.exp.forbid.indexOf(M.truckA) < 0; }), '不泄露项是「别家独有串」、且不含本家的串');
}

(async () => {
  console.log('d6072 · 问717 主卷 200 题');
  const g = await GEN.gen({ noOracle: true });
  const trainFile = JSON.parse(fs.readFileSync(path.join(D, 'paper-main200.json'), 'utf8'));
  const heldPath = path.join(D, 'paper-main200-heldout.json'), diskHeld = fs.existsSync(heldPath) ? JSON.parse(fs.readFileSync(heldPath, 'utf8')) : null;
  // 留出卷不入库：盘上没有就按固定种子现场重生成（g.held），照样逐项核，不再静默跳过；盘上有则必须逐题等于重生成的（问717 阶段二补）
  const heldFile = diskHeld || JSON.parse(g.held);
  ok(JSON.stringify(trainFile.items) === JSON.stringify(g.s.train), '盘上训练卷逐题等于程序重新出的训练切分');
  ok(JSON.stringify(heldFile.items) === JSON.stringify(g.s.held), diskHeld ? '盘上留出卷逐题等于程序重新出的留出切分' : '留出卷（盘上没有，按固定种子现场重生成）逐题等于重算切分，且非空 ' + heldFile.items.length + ' 题');
  ok(heldFile.items.length > 0, '留出卷不为空');
  const all = g.items;
  console.log('— 正证');
  checkCount(all); checkDist(all); checkAnswers(all, GEN.calc);
  checkSplit(all, GEN.split, heldFile && heldFile.items, trainFile.items);
  checkDissolved(JSON.stringify(all)); checkCross(all);
  ok(trainFile.items.length >= 140 && !trainFile.items.some(i => g.s.held.some(h => h.id === i.id)), '训练卷里没有留出题');
  console.log('— 反证（弄坏了必须红）');
  // 1 切分弄坏：不按哈希，直接取前 20%
  ok(redOf(() => checkSplit(all, items => ({ train: items.slice(Math.ceil(items.length * 0.2)), held: items.slice(0, Math.ceil(items.length * 0.2)) }), heldFile && heldFile.items, trainFile.items)), '切分改成「取前 20%」→ 切分项红');
  // 2 切分种子被换：留出与盘上不同
  ok(redOf(() => checkSplit(all, items => { const s = GEN.split(items.map(i => Object.assign({}, i, { id: i.id + 'x' }))); return { train: s.train.map(i => Object.assign({}, i, { id: i.id.slice(0, -1) })), held: s.held.map(i => Object.assign({}, i, { id: i.id.slice(0, -1) })) }; }, null, trainFile.items)), '切分哈希输入被换（等于换种子）→ 与盘上训练卷对不上，变红');
  // 3 答案函数弄坏：FIFO 库存加 1
  ok(redOf(() => checkAnswers(all, x => x.fn === 'fifoStock' ? (Number(GEN.calc(x)) + 1).toFixed(3) : GEN.calc(x))), '库存标准答案函数＋1 → 重算项红');
  // 4 采购价口径弄坏：不减 103（即把指导价当采购价）
  ok(redOf(() => checkAnswers(all, x => x.fn === 'purchasePrice' ? GEN.calc({ fn: 'guidePrice', spec: x.spec }) : GEN.calc(x))), '采购价不减 103（用指导价冒充）→ 重算项红');
  // 5 出库口径弄坏：用计划吨（实发＋2）
  ok(redOf(() => checkAnswers(all, x => x.fn === 'outboundTons' ? (Number(GEN.calc(x)) + 2).toFixed(3) : GEN.calc(x))), '出库吨改用计划吨 → 重算项红');
  // 6 跨账题被去掉越权项
  ok(redOf(() => checkCross(all.map(i => i.grp === '主卷-跨账越权' ? Object.assign({}, i, { exp: Object.assign({}, i.exp, { forbid: [] }) }) : i))), '跨账题去掉不泄露项 → 跨账项红');
  // 7 混入已撤销单位
  ok(redOf(() => checkDissolved(JSON.stringify(all.concat([{ q: '电商分公司库存多少吨' }])))), '混入「电商分公司」题 → 撤销单位项红');
  // 8 题量不足
  ok(redOf(() => checkCount(all.slice(0, 120))), '题量只剩 120 → 题量项红');
  // 9 账串位：某题的账换成不存在的单位
  ok(redOf(() => checkDist(all.map((i, k) => k === 0 ? Object.assign({}, i, { unit: 'dianshang' }) : i))), '某题账写成不存在的单位 → 分布项红');
  console.log('\n' + (fail ? '❌ d6072 有 ' + fail + ' 处不对（通过 ' + pass + '）' : '✅ d6072 全部通过（' + pass + ' 项）'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('d6072 异常：' + String((e && e.stack) || e).slice(0, 1500)); process.exit(2); });
