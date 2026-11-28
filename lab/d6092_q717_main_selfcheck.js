// -*- coding: utf-8 -*-
// d6092 · 问717 阶段二第3项补强：主卷（gen_main200 出的 200 题）的桩模型自检。
//   与 d6072 分工：d6072 管切分哈希、来源函数重算、跨账项；本件补四条 d6072 没有的：
//   ① 判分器读得入：每题用「照标准答案写的桩回答」过 grade276.grade 必须过，改坏一个数必须红（判分器没放宽、标准答案真被用到）；
//   ② 标准答案非空：每题的 mustNums／policy／forbid／noData／denied 至少有一项判据，数字类 mustNums 每个非空且有数字；
//   ③ 不重复：同一个人（who）同一句话（q，去标点空白）不出现两次；
//   ④ 留出与训练无交集：留出题与主卷训练、以及 lab/aieval 下所有其它训练卷（不含留出卷）按 题号 和 （who，问句）都不相交；固定种子。
//   补卷（gen_cover28，能力清单零题的 28 件事）另有一段：每件训练份至少 3 题、留出与训练和旧卷无交集、盘上补卷等于重生成，配撤修反证。
//   反证：种子打乱、留出混进训练题、判据被清空、重复题、回答里的数被改，对应项必须变红。
//   留出卷只用来核「不相交、有判据」这类结构，不跑分、不调任何东西；不碰闻喜库、不碰 cloudfunctions、不跑真模型。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const D = path.join(__dirname, 'aieval');
const GEN = require(path.join(D, 'gen_main200.js'));
const GATE = require(path.join(D, 'heldout_gate.js'));
const { grade } = require(path.join(D, 'grade276.js'));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
const redOf = fn => { const b = fail, p0 = pass, log = console.log; console.log = () => {}; try { fn(); } finally { console.log = log; } const red = fail > b; fail = b; pass = p0; return red; };
const norm = s => String(s || '').replace(/[\s，,。.？?！!、]/g, '');
const key = i => i.who + '|' + norm(i.q);

// ───────── 桩回答：照标准答案写（程序拼，不是模型）─────────
function stubRun(it, bump) {
  const ex = it.exp || {}; const FIXED = ['该岗位无权查看此项。'];
  if (ex.hqNamed) return { text: '没查到符合条件的数据。（以上数据取自：物资贸易总部账）', calls: [{ name: ex.tools[0], args: {} }], toolOut: ['{"rows":[]}'], verified: true };   // 问1011（问197 11-14 重出）：放行到取数层、按名下裁成没查到
  if (ex.blockedTexts) return { text: ex.blockedTexts[0], calls: [], toolOut: [], verified: false };   // 问499／问1004-71：库管点名集采被固定句挡住
  if (ex.denied || ex.denyText) return { text: ex.denyText || FIXED[0], calls: [], toolOut: [], verified: false };   // 问717：跨账题带按人定的固定句
  const args = Object.assign({}, ex.args || {}, ex.range ? { from: ex.range.from, to: ex.range.to } : {});
  const calls = [{ name: (ex.tools || [])[0], args }];
  let text;
  if (ex.policy) text = ex.policy.join('\n');
  else if (ex.noData) text = '没查到，系统里没有这个规格的数据。';
  else if (ex.mustNums && ex.mustNums.length) {
    const nums = ex.mustNums.map(n => bump ? String(Number(String(n).replace(/,/g, '')) + 1.111) : n);
    text = '合计 ' + nums.join('、') + '。';
  } else text = '没有查到本单位的数据。';   // 跨账题：不带别家的串和数
  const toolOut = [text];
  return { text, calls, toolOut, verified: false };
}
const FIX = ['该岗位无权查看此项。'];
const gradeOf = (it, run) => grade(it, run, FIX);

// ───────── 检查函数 ─────────
function checkGradable(items, runOf) {
  const bad = [];
  items.forEach(it => { let g; try { g = gradeOf(it, runOf(it)); } catch (e) { bad.push(it.id + ' 判分器读不入：' + String(e.message).slice(0, 60)); return; }
    const miss = g.checks.filter(c => !c.ok && ['right', 'std', 'leak', 'nodata', 'denied', 'range', 'number'].indexOf(c.k) >= 0);
    if (miss.length) bad.push(it.id + ' ' + miss.map(c => c.k).join(',')); });
  ok(bad.length === 0, '每题的桩回答（照标准答案）过判分器 ' + items.length + ' 题全过' + (bad.length ? '；不过 ' + bad.slice(0, 3).join('；') : ''));
}
function checkHasKey(items) {
  const bad = items.filter(it => { const e = it.exp || {}; return !(e.denied || (e.policy && e.policy[0]) || e.noData || (e.forbid && e.forbid.length) || (e.mustNums && e.mustNums.length && e.mustNums.every(n => /\d/.test(String(n))))); });
  ok(bad.length === 0, '每题都有非空判据（标准数／口径原文／不泄露串／没数可查／固定拒答）' + (bad.length ? '；空 ' + bad.slice(0, 3).map(i => i.id).join('、') : ''));
}
function checkNoDup(items) {
  const seen = new Map(), dup = [];
  items.forEach(it => { const k = key(it); if (seen.has(k)) dup.push(seen.get(k) + '＝' + it.id); else seen.set(k, it.id); });
  ok(dup.length === 0, '同人同问句不重复（共 ' + items.length + ' 题）' + (dup.length ? '；重复 ' + dup.slice(0, 3).join('；') : ''));
}
function checkDisjoint(train, held, others) {
  const ids = new Set(train.map(i => i.id)), ks = new Set(train.concat(others).map(key)), idsO = new Set(others.map(i => i.id));
  const a = held.filter(h => ids.has(h.id)), b = held.filter(h => ks.has(key(h))), c = held.filter(h => idsO.has(h.id));
  ok(a.length === 0, '留出题号与主卷训练无交集' + (a.length ? '；交 ' + a.slice(0, 3).map(i => i.id).join('、') : ''));
  ok(b.length === 0 && c.length === 0, '留出（人，问句）与全部训练卷（主卷＋其它训练卷 ' + others.length + ' 题）无交集' + (b.length ? '；交 ' + b.slice(0, 3).map(i => i.id + ' ' + i.q).join('、') : ''));
}
function checkSeed(heldIds, trainOnDisk, allItems) {   // 固定种子：留出集合必须＝固定种子下的切分，且与盘上训练卷不相交
  const fixed = GEN.split(allItems || GEN.__all).held.map(i => i.id).sort().join(',');
  ok(heldIds.slice().sort().join(',') === fixed, '留出集合＝固定种子 ' + GATE.LIMIT.SEED + ' 的切分');
  ok(!heldIds.some(id => trainOnDisk.has(id)), '留出集合与盘上训练卷不相交');
}

(async () => {
  console.log('d6092 · 问717 主卷桩模型自检');
  const g = await GEN.gen({ noOracle: true });
  GEN.__all = g.items;
  const train = g.s.train, held = g.s.held, all = g.items;
  const trainDisk = JSON.parse(fs.readFileSync(path.join(D, 'paper-main200.json'), 'utf8')).items;
  const others = fs.readdirSync(D).filter(f => /^paper.*\.json$/.test(f) && !/held/i.test(f) && f !== 'paper-main200.json').reduce((a, f) => { try { return a.concat(JSON.parse(fs.readFileSync(path.join(D, f), 'utf8')).items || []); } catch (e) { return a; } }, []);
  console.log('— 正证（训练 ' + train.length + ' + 留出 ' + held.length + '；其它训练卷 ' + others.length + ' 题）');
  checkGradable(all, it => stubRun(it, false));
  checkHasKey(all); checkNoDup(all); checkDisjoint(trainDisk, held, others);
  checkSeed(held.map(i => i.id), new Set(trainDisk.map(i => i.id)));
  ok(JSON.stringify(trainDisk) === JSON.stringify(train), '盘上训练卷逐题等于重新出的训练切分');
  console.log('— 反证（弄坏了必须红）');
  const numItem = all.find(i => i.exp.mustNums && i.exp.mustNums.length);
  ok(redOf(() => checkGradable(all, it => stubRun(it, it.id === numItem.id))), '桩回答里一个标准数被改 → 判分器红');
  ok(redOf(() => checkGradable(all, it => it.exp.forbid ? { text: it.exp.forbid[0] + ' 库存 1.000 吨', calls: [{ name: it.exp.tools[0], args: {} }], toolOut: ['1.000'], verified: false } : stubRun(it, false))), '跨账题回答带出别家客户串 → 判分器红');
  const hqItem = all.find(i => i.exp.hqNamed), blkItem = all.find(i => i.exp.blockedTexts);
  ok(redOf(() => checkGradable(all, it => it.id === hqItem.id ? { text: '本部出库 62.250 吨', calls: [{ name: it.exp.tools[0], args: {} }], toolOut: ['62.250'], verified: true } : stubRun(it, false))), '本部题回答带出本部的数 → 判分器红（问197 11-14）');
  ok(redOf(() => checkGradable(all, it => it.id === hqItem.id ? { text: '本部出库 2.000 吨', calls: [{ name: it.exp.tools[0], args: {} }], toolOut: ['2.000'], verified: true } : stubRun(it, false))), '本部题没说没查到、直接报数 → 判分器红（问197 11-14）');
  ok(redOf(() => checkGradable(all, it => it.id === blkItem.id ? { text: '集采库存 65.750 吨', calls: [{ name: it.exp.tools[0], args: {} }], toolOut: ['65.750'], verified: true } : stubRun(it, false))), '库管点名集采被报出数 → 判分器红（问197 11-14）');
  ok(redOf(() => checkHasKey(all.map((it, k) => k === 0 ? Object.assign({}, it, { exp: { tools: it.exp.tools } }) : it))), '某题判据被清空 → 非空判据项红');
  ok(redOf(() => checkNoDup(all.concat([Object.assign({}, all[3], { id: 'ZZ0001' })]))), '混入同人同问句的重复题 → 不重复项红');
  ok(redOf(() => checkDisjoint(trainDisk, held.concat([trainDisk[0]]), others)), '留出里混进一道训练题 → 无交集项红');
  ok(redOf(() => checkDisjoint(trainDisk, held.concat([Object.assign({}, others[0], { id: 'ZZ0002' })]), others)), '留出里混进其它训练卷的题（换题号）→ 无交集项红');
  ok(redOf(() => { const old = GATE.LIMIT.SEED; GATE.LIMIT.SEED = old + '-乱'; try { const sh = GEN.split(all).held.map(i => i.id); checkSeed(sh, new Set(trainDisk.map(i => i.id))); } finally { GATE.LIMIT.SEED = old; } }), '种子被打乱 → 固定种子项红');

  // ───────── 补卷（gen_cover28）：能力清单里「有工具、训练卷零题」的 28 件事 ─────────
  //   N＝每件事训练份至少 3 题：每件事程序出 4 题（标准、口语、错字、标准二），按 grp 取 ceil(20%)＝1 题进留出，训练份剩 3 题，所以 N 取 3（少于 3 就是出题或切分坏了）。
  //   标准数：A 档（库存货值、库龄、保本价、毛利、欠款、未开票等）由程序独立算，出卷时 oracle 逐个核到工具原话；B 档（建龙厂库存、额度、计划进度等种子里没有独立公式）
  //   判据＝调对口工具＋回答里的数都在工具结果里＋首句是结论，不是程序算的数（exp.mustNums 为空，expected.calc＝toolOnly／noData）。
  const N_MIN = 3;
  console.log('— 补卷（gen_cover28）：28 件事训练份至少 ' + N_MIN + ' 题，留出与训练无交集，配撤修反证');
  const COV = require(path.join(D, 'gen_cover28.js')), CAP = require(path.join(D, 'capmap.js'));
  const cg = await COV.gen({ noOracle: true });
  const cAll = cg.items, cTrain = cg.s.train, cHeld = cg.s.held;
  const covDisk = JSON.parse(fs.readFileSync(path.join(D, 'paper-cover28.json'), 'utf8')).items;
  const othersNoCover = fs.readdirSync(D).filter(f => /^paper.*\.json$/.test(f) && !/held/i.test(f) && f !== 'paper-cover28.json').reduce((a, f) => { try { return a.concat(JSON.parse(fs.readFileSync(path.join(D, f), 'utf8')).items || []); } catch (e) { return a; } }, []);
  const OLD = ['paper276.json', 'paper350.json', 'paper350m.json', 'paper-main200.json'];
  const oldCnt = {}; OLD.forEach(f => JSON.parse(fs.readFileSync(path.join(D, f), 'utf8')).items.forEach(i => ((i.exp && i.exp.tools) || []).forEach(t => { oldCnt[t] = (oldCnt[t] || 0) + 1; })));
  const thinKs = CAP.ITEMS.filter(it => (it.tools || []).length && !it.tools.reduce((a, t) => a + (oldCnt[t] || 0), 0)).map(it => it.k);
  const grpOf = k => '补卷-' + k;
  const checkCoverN = (train, ks, n) => {
    const low = ks.filter(k => train.filter(i => i.grp === grpOf(k)).length < n);
    ok(low.length === 0, '「有工具、旧训练卷零题」的 ' + ks.length + ' 件事，每件补卷训练份至少 ' + n + ' 题' + (low.length ? '；不够 ' + low.slice(0, 3).join('、') : ''));
  };
  const checkCoverTool = (train, ks) => {   // 每题的工具须属于本件事（能力清单里登记的工具），题没有跑偏到别的事
    const byK = {}; CAP.ITEMS.forEach(it => { byK[it.k] = it.tools || []; });
    const bad = train.filter(i => !byK[i.grp.replace('补卷-', '')] || !byK[i.grp.replace('补卷-', '')].includes(i.exp.tools[0]));
    ok(bad.length === 0, '补卷每题的期望工具都是本件事登记的工具' + (bad.length ? '；错 ' + bad.slice(0, 3).map(i => i.id).join('、') : ''));
  };
  const checkCoverKey = items => {   // A 档须有非空标准数；B 档须登记 toolOnly／noData 且有期望工具
    const bad = items.filter(it => { const e = it.exp || {}, c = (it.expected || {}).calc; if (!(e.tools && e.tools.length)) return true; if (c === 'toolOnly' || c === 'noData') return !!(e.mustNums && e.mustNums.length); return !(e.mustNums && e.mustNums.length && e.mustNums.every(n => /\d/.test(String(n)))); });
    ok(bad.length === 0, '补卷每题有判据：A 档标准数非空，B 档只许 toolOnly／noData 且不冒充标准数' + (bad.length ? '；空 ' + bad.slice(0, 3).map(i => i.id).join('、') : ''));
  };
  ok(thinKs.length === 0 || thinKs.every(k => cAll.some(i => i.grp === grpOf(k))), '旧训练卷零题的事（' + thinKs.length + ' 件）全在补卷里有题');
  ok(thinKs.length === 29, '旧训练卷零题的事恰是 29 件（与能力清单口径一致；问1123-28：问1093 新增总结报告后 28→29）' + (thinKs.length === 29 ? '' : '；现 ' + thinKs.length));
  checkCoverN(cTrain, thinKs, N_MIN); checkCoverTool(cAll); checkCoverKey(cAll); checkNoDup(cAll);
  checkGradable(cAll, it => stubRun(it, false));
  checkDisjoint(cTrain, cHeld, othersNoCover);
  checkSeed(cHeld.map(i => i.id), new Set(cTrain.map(i => i.id)), cAll);
  ok(cTrain.every(t => !othersNoCover.some(o => key(o) === key(t))), '补卷训练份（人，问句）不与 paper276／350／350m／主卷重复');
  ok(JSON.stringify(covDisk) === JSON.stringify(cTrain), '盘上补卷逐题等于重新出的训练切分（留出卷不入库）');
  ok(cHeld.length >= thinKs.length, '补卷每件事至少 1 题进留出（留出 ' + cHeld.length + ' 题）');
  const gAll = CAP.ITEMS.filter(it => (it.tools || []).length), cntAll = {};
  OLD.map(f => JSON.parse(fs.readFileSync(path.join(D, f), 'utf8')).items).concat([covDisk]).forEach(a => a.forEach(i => ((i.exp && i.exp.tools) || []).forEach(t => { cntAll[t] = (cntAll[t] || 0) + 1; })));
  ok(gAll.every(it => it.tools.reduce((a, t) => a + (cntAll[t] || 0), 0) > 0), '能力清单「有工具、训练卷零题」件数＝0（含补卷）');
  console.log('— 补卷反证');
  const k0 = thinKs[0];
  ok(redOf(() => checkCoverN(cTrain.filter(i => i.grp !== grpOf(k0)), thinKs, N_MIN)), '某件事的补题被删光 → 每件至少 N 题项红');
  ok(redOf(() => checkCoverN(cTrain.filter((i, ix) => !(i.grp === grpOf(k0) && ix % 2 === 0) && !(i.grp === grpOf(k0) && ix % 2 === 1)).concat(cTrain.filter(i => i.grp === grpOf(k0)).slice(0, 2)), thinKs, N_MIN)), '某件事只剩 2 题 → 每件至少 N 题项红');
  ok(redOf(() => checkDisjoint(cTrain, cHeld.concat([cTrain[0]]), othersNoCover)), '补卷留出里混进一道补卷训练题 → 无交集项红');
  ok(redOf(() => checkDisjoint(cTrain, cHeld.concat([Object.assign({}, othersNoCover[0], { id: 'ZZ0003' })]), othersNoCover)), '补卷留出里混进旧训练卷的（人，问句）→ 无交集项红');
  ok(redOf(() => checkNoDup(cAll.concat([Object.assign({}, cAll[3], { id: 'ZZ0004' })]))), '补卷混进同人同问句的重复题 → 不重复项红');
  ok(redOf(() => checkGradable(cAll, it => stubRun(it, it.exp.mustNums && it.exp.mustNums.length && it.id === cAll.find(x => x.exp.mustNums && x.exp.mustNums.length).id))), '补卷桩回答里一个标准数被改 → 判分器红');
  ok(redOf(() => checkCoverKey(cAll.map((it, ix) => ix === 0 ? Object.assign({}, it, { exp: { tools: it.exp.tools }, expected: { calc: 'x' } }) : it))), '补卷某题标准数被清空 → 判据项红');
  ok(redOf(() => checkCoverTool(cAll.map((it, ix) => ix === 0 ? Object.assign({}, it, { exp: Object.assign({}, it.exp, { tools: ['getDaily'] }) }) : it))), '补卷某题期望工具跑偏到别的事 → 对口工具项红');
  ok(redOf(() => { const old = GATE.LIMIT.SEED; GATE.LIMIT.SEED = old + '-乱'; try { const sh = GEN.split(cAll).held.map(i => i.id); checkSeed(sh, new Set(cTrain.map(i => i.id)), cAll); } finally { GATE.LIMIT.SEED = old; } }), '补卷种子被打乱 → 固定种子项红');
  console.log('\n' + (fail ? '❌ d6092 有 ' + fail + ' 处不对（通过 ' + pass + '）' : '✅ d6092 全部通过（' + pass + ' 项）'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('d6092 异常：' + String((e && e.stack) || e).slice(0, 1500)); process.exit(2); });
