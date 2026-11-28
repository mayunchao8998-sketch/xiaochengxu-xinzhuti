// 2026-11-01 续合并3 裁定：offShort 反证锚点 avail < g.milli → avail < myNeed（合并后源码已是后者），只换锚点、判据不变。
// d3745 · 2026-10-25 问088补 L411 审批页 AI 提示／L401 计划详情客户话术／L402 缺货解除提醒
// L411：已处理的改单卡带 AI 提示（卖低了／压价）；只下发给公司领导、贸易分公司领导、运维；分公司领导、业务经理、库管、客户一律没有 aiHint 键
// L401：计划详情「客户话术 AI 起草」先检索（历史沟通、历史成交）再起草；过自检才许复制；只复制不外发；沿用 L424 的自检
// L402：缺货信号之后到货补齐 → 询价过的业务经理收「到货提醒」；走 notices／qNotices，不另起未读；半屏只给本人名下客户
const L = require('./lib_d313x');
const { ok } = L;
const path = require('path'), vm = require('vm'), Module = require('module');
const MUTS = {
  // L411
  hintGate: ['cloudfunctions/api/reqaihint.js', 'if (!(diff >= th)) return null;', ''],
  hintAdopt: ['cloudfunctions/api/reqaihint.js', 'adopted: result === advise', 'adopted: true'],
  hintStatus: ['cloudfunctions/api/reqaihint.js', "(q.status !== 'approved' && q.status !== 'rejected')", 'false'],
  hintTop: ['cloudfunctions/api/index.js', 'if (!isPending && isBoss(me) && !unitScope(me) && reqs.some(', 'if (!isPending && isBoss(me) && reqs.some('],
  hintStrip: ['cloudfunctions/api/index.js', '  reqs.forEach(function (q) { delete q.aiHint; });', ''],
  hintUi: ['miniprogram/pages/approve/index.wxml', '<view class="aib {{lite ? \'lite\' : \'\'}}" wx:if="{{item.aiHint}}">', '<view class="aib {{lite ? \'lite\' : \'\'}}">'],
  hintSum: ['miniprogram/pages/approve/index.js', 'aiSum: hn.length ? { n: hn.length, a: ha, b: hn.length - ha } : null', 'aiSum: null'],
  // L401
  talkCost: ['cloudfunctions/api/f088g.js', 'function talkCheck(text, f) {\n  if (COST_WORDS.test(text)) return false;', 'function talkCheck(text, f) {'],
  talkNums: ['cloudfunctions/api/f088g.js', "split(f.spec).join('');   // 客户名、规格里的数不算话术里的数\n  return nums(bare).every(", "split(f.spec).join('');   // 客户名、规格里的数不算话术里的数\n  return true || nums(bare).every("],
  talkScope: ['cloudfunctions/api/index.js', "const mine = orders.filter(function (o) { return String(o.stockOwner || '') === String(p.stockOwner || '') && (!salesScope(me) || ownsSales(me, o)) && inUnit(me, o); });", 'const mine = orders;'],
  talkPlans: ['cloudfunctions/api/index.js', "return String(x._id) !== String(p._id) && canReadPlan(me, x) && (!un || String(x.orgUnit || '') === un);", 'return String(x._id) !== String(p._id);'],
  talkEntry: ['miniprogram/pages/detail/index.wxml', '<view class="line" wx:if="{{canTalk}}" bindtap="goTalk">', '<view class="line" bindtap="goTalk">'],
  talkCopy: ['miniprogram/pages/f088g/talk/index.js', 'if (!t || !t.checked) return;', 'if (!t) return;'],
  talkDisp: ['cloudfunctions/api/index.js', "case 'qPlanTalk':            return await actQPlanTalk(me, event);", ''],
  // L402
  offDue: ['cloudfunctions/api/aiwatch.js', 'availMilli >= grp.milli; }', 'true; }'],
  offMine: ['cloudfunctions/api/aiwatch.js', 'const rows = grp.custs.map(c => { const q = minePart(c, openid); return q ? Object.assign({}, c, { milli: q.milli, at: q.at, code: q.code, pid: q.pid }) : null; }).filter(Boolean);', 'const rows = grp.custs.slice();'],
  offRole: ['cloudfunctions/api/index.js', "if (!isActive(me) || (me.role !== 'sales' && me.role !== 'admin')) return fail(NOPE_MSG);\n  // 10-29", "if (!isActive(me)) return fail(NOPE_MSG);\n  // 10-29"],
  offOwn: ['cloudfunctions/api/index.js', 'if (!doc || String(doc.to) !== String(who._openid)) return fail(NOPE_MSG);', 'if (!doc) doc = { to: who._openid, arrive: 0 };'],
  offShort: ['cloudfunctions/api/index.js', 'short: avail !== null && avail < myNeed,', 'short: false,'],
  offHook: ['cloudfunctions/api/index.js', "  try { await oosOffSweep(tNow); } catch (err) { console.error('[L402] 缺货解除没跑成', err && err.message); }", ''],
  offTodo: ['cloudfunctions/api/index.js', "(x.kind === 'oos' || x.kind === 'oosOff') && !x.read", "x.kind === 'oos' && !x.read"],
  offOpen: ['miniprogram/pages/notices/index.js', "it.kind === 'oosOff'", 'false'],
  offDisp: ['cloudfunctions/api/index.js', "case 'qOosOff':", "case 'qOosOffX':"]
};
L.mutate(MUTS);
const { setClock } = require('./fixclock');
const { S, as } = require('./load');
const stub = require('wx-server-sdk');
const API = 'cloudfunctions/api/index.js';

function loadInner() {
  const file = path.join(L.ROOT, API);
  const src = L.src(API) + '\n;module.exports.__T = { oosSweep: oosSweep, oosOffSweep: oosOffSweep };\n';
  const m = new Module(file, null); m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file)).concat([__dirname + '/node_modules', __dirname + '/vendor/node_modules']);
  const req = id => { if (id === 'wx-server-sdk') return stub; try { return m.require(id); } catch (e) { if (/^[a-z@]/.test(id)) return {}; throw e; } };
  req.resolve = id => Module._resolveFilename(id, m);
  vm.runInThisContext(Module.wrap(src), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
  return m.exports;
}
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const od = (id, party, spec, w, price, x) => Object.assign({ _id: id, code: 'FAKE-' + id, date: '2026-10-12', mode: 'out', party: party, customerName: party, salesOpenid: 'o-s', items: [{ spec: spec, weight: w, salePrice: price }] }, x || {});
const SPEC = 'Φ16×9000';
function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = []; stub.__clearSent();
  // 2026-11-03 问499 全量新红：贸易分公司领导无 bookAll 按单位范围、拿不到 aiHint（审核已裁），本项测「＝公司领导」，夹具加 bookAll:true
  S.users = [U('b', 'boss', { orgUnit: '公司领导' }), U('bt', 'boss', { orgUnit: '贸易分公司', bookAll: true }), U('bb', 'boss', { orgUnit: '集采分公司' }), U('a', 'admin'),
    U('s', 'sales'), U('s2', 'sales'), U('s3', 'sales'), U('p', 'purchase'), U('k', 'keeper'), U('g', 'guest')];
  S.prices = [{ _id: 'PR', date: '2026-10-14', spread: 100, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }];
  S.notices = []; S.orders = []; S.plans = []; S.requests = []; S.oplogs = []; S.counters = []; S.reqResults = []; S.aiconfig = []; S.switches = [{ _id: 'entry' }];
}
// 改单申请：base 是提交时存的快照（单据日期＋原明细 规格|吨|件|单价;…）
const rq = (id, status, newPrice, oldPrice, x) => Object.assign({ _id: id, type: 'edit', status: status, orderMode: 'out', orderCode: 'CK-' + id, _openid: 'o-s', applicantName: 'FAKE_人s',
  createTime: '2026-10-20T09:00:00+08:00', reviewTime: '2026-10-20T10:00:00+08:00', changes: { items: [{ spec: SPEC, weight: 10, salePrice: newPrice }] },
  base: { date: '2026-10-18', items: SPEC + '|10|5|' + oldPrice + ';' } }, x || {});
const hasKey = (row) => !!row && Object.prototype.hasOwnProperty.call(row, 'aiHint');

(async () => {
  console.log('\n【d3745】问088补 L411／L401／L402');
  setClock('2026-10-25T10:00:00+08:00');
  const api = loadInner(), T = api.__T;
  const call = (who, ev) => { as(who); return api.main(ev); };
  const F = require('../cloudfunctions/api/f088g.js');

  // ───────── L411 ─────────
  console.log('\n① L411 审批已处理卡的 AI 提示');
  reset();
  // 指导价 = 3300 − 100 = 3200
  S.requests = [rq('R1', 'approved', 3100, 3200), rq('R2', 'rejected', 3100, 3050), rq('R3', 'approved', 3180, 3200, { aiHint: { kind: '伪造', adopted: true } }), rq('R4', 'approved', 3100, 3200, { orderMode: 'in' }),
    rq('R5', 'pending', 3100, 3200), rq('R7', 'approved', 3000, 3200, { orgUnit: '集采分公司' }), rq('R6', 'approved', 3000, 3200, { type: 'void', changes: undefined })];
  const lb = await call('o-b', { action: 'listRequests', status: 'approved' });
  const lbR = await call('o-b', { action: 'listRequests', status: 'rejected' });
  const rows = (lb && lb.ok && lb.data) || [], byId = id => rows.concat((lbR && lbR.ok && lbR.data) || []).find(x => String(x._id) === id);
  const RQH0 = require('../cloudfunctions/api/reqaihint.js'), PR0 = require('../cloudfunctions/api/price.js').expandPrices(S.prices), CF0 = { lowPrice: 30 };
  const h1 = byId('R1') && byId('R1').aiHint;
  ok(!!h1 && h1.kind === '压价' && h1.deal === '3,100.00' && h1.guide === '3,200.00' && h1.diff === '100.00', 'L411-1 压价：成交 3,100.00、指导 3,200.00、差 100.00（' + JSON.stringify(h1) + '）');
  ok(!!h1 && h1.advise === '驳回' && h1.result === '批准' && h1.adopted === false, 'L411-1 批准了 AI 建议驳回的单＝未采纳');
  const h2 = byId('R2') && byId('R2').aiHint;
  ok(!!h2 && h2.kind === '卖低了' && h2.result === '驳回' && h2.adopted === true, 'L411-2 原价更低、新价还低于指导价＝卖低了；驳回＝已采纳（' + JSON.stringify(h2) + '）');
  ok(!hasKey(byId('R3')), 'L411-3 只低 20 元（没到门槛 30）不出提示；库里伪造的 aiHint 也被剥掉');
  ok(RQH0.hintOf(rq('Z1', 'pending', 3100, 3200), PR0, CF0) === null && RQH0.hintOf(rq('Z2', 'cancelled', 3100, 3200), PR0, CF0) === null && RQH0.hintOf(rq('Z3', 'approved', 3100, 3200), PR0, CF0) !== null, 'L411-3 纯规则：只对 approved／rejected 出，待办和撤回的不出');
  ok(RQH0.hintOf(rq('Z4', 'approved', 3100, 3200), PR0, Object.assign({}, CF0, { off: { lowPrice: true } })) === null, 'L411-3 提醒门槛页关了「卖低了」就不出');
  ok(!hasKey(byId('R4')), 'L411-3 入库类单据不出提示');
  ok(!hasKey(byId('R6')), 'L411-3 作废申请不出提示');
  const lp = await call('o-b', { action: 'listRequests', status: 'pending' });
  ok(lp && lp.ok && lp.data.every(x => !hasKey(x)), 'L411-3 待办（pending）不出提示：事前拦不在这里');
  // 汇总
  const RQH = require('../cloudfunctions/api/reqaihint.js');
  const sm = RQH.summaryOf([{ aiHint: h1 }, { aiHint: h2 }, {}]);
  ok(sm.n === 2 && sm.adopted === 1 && sm.notAdopted === 1, 'L411-4 汇总：提示 2 条，已采纳 1、未采纳 1（' + JSON.stringify(sm) + '）');
  const aj = L.src('miniprogram/pages/approve/index.js'), aw = L.src('miniprogram/pages/approve/index.wxml'), ax = L.src('miniprogram/pages/approve/index.wxss');
  ok(/<view class="aib \{\{lite \? 'lite' : ''\}\}" wx:if="\{\{item\.aiHint\}\}">/.test(aw), 'L411-4 AI 块只在有 aiHint 时渲染');
  ok(/aiSum: hn\.length \? \{ n: hn\.length, a: ha, b: hn\.length - ha \} : null/.test(aj) && /AI 提示（条）/.test(aw) && /已采纳（条）/.test(aw) && /未采纳（条）/.test(aw), 'L411-4 页顶汇总三格：标签在上、单位进标签');

  console.log('\n② L411 权限反例：谁看不到 aiHint');
  const noHint = async (who, label) => {
    const out = [];
    for (const st of ['approved', 'rejected']) { const r = await call(who, { action: 'listRequests', status: st }); if (r && r.ok) out.push.apply(out, r.data); }
    ok(out.every(x => !hasKey(x)), 'L411-5 ' + label + ' 拿到的申请里一条 aiHint 键都没有（' + out.length + ' 条）');
    return out.length;
  };
  await noHint('o-s', '业务经理（本人提的单）');
  await noHint('o-k', '库管');
  ok((await noHint('o-bb', '分公司领导（本单位的单子他看得到，但不给 AI 提示）')) >= 1, 'L411-5 分公司领导确实读到了本单位的已处理单（不是空列表蒙混）');
  const bbR = await call('o-bb', { action: 'listRequests', status: 'approved' });
  ok(bbR && bbR.ok && bbR.data.some(x => x._id === 'R7'), 'L411-5 R7 在他的列表里，且没有 aiHint');
  const nG = await call('o-g', { action: 'listRequests', status: 'approved' });
  ok(!nG || nG.ok === false || (nG.data || []).every(x => !hasKey(x)), 'L411-5 客户拿不到也没有 aiHint');
  const nBt = await call('o-bt', { action: 'listRequests', status: 'approved' });
  ok(nBt && nBt.ok && (nBt.data || []).some(x => x.aiHint), 'L411-5 贸易分公司领导＝公司领导，有 aiHint');
  const nA = await call('o-a', { action: 'listRequests', status: 'approved' });
  ok(nA && nA.ok && (nA.data || []).some(x => x.aiHint), 'L411-5 运维有 aiHint');
  const nS = await call('o-s', { action: 'listRequests', status: 'approved', mine: true });
  ok(nS && nS.ok && nS.data.length >= 1 && nS.data.every(x => !hasKey(x)), 'L411-5 业务经理看自己申请：有单但无 aiHint（' + (nS && nS.data && nS.data.length) + ' 条）');

  // ───────── L401 ─────────
  console.log('\n③ L401 计划详情客户话术');
  reset();
  S.orders = [od('IN1', '库', 'FAKE螺纹A', 200, 0, { mode: 'in', party: '库', customerName: '', date: '2026-09-01' }),
    od('A1', 'FAKE_甲', 'FAKE螺纹A', 20, 4000), od('A2', 'FAKE_甲', 'FAKE螺纹A', 16, 3900, { date: '2026-09-20' }),
    od('X3', 'FAKE_甲', 'FAKE螺纹A', 99, 1, { voided: true, date: '2026-10-13' }), od('O1', 'FAKE_甲', 'FAKE螺纹A', 7, 3000, { salesOpenid: 'o-s2', date: '2026-10-14' })];
  S.plans = [{ _id: 'P1', schemeCode: 'JH-1020-01', status: 'pending_approval', stCode: 'pending_approval', salesOpenid: 'o-s', customerName: 'FAKE_甲', planDate: '2026-10-28', totalWeight: 20, rows: [{ spec: 'FAKE螺纹A', weight: 20, salePrice: 4000 }] },
    { _id: 'P0', schemeCode: 'JH-1001-01', status: 'approved', stCode: 'approved', salesOpenid: 'o-s', customerName: 'FAKE_甲', planDate: '2026-10-05', totalWeight: 5, rows: [{ spec: 'FAKE螺纹A', weight: 5 }] },
    { _id: 'P9', schemeCode: 'JH-1001-09', status: 'approved', stCode: 'approved', salesOpenid: 'o-s2', customerName: 'FAKE_甲', planDate: '2026-10-06', totalWeight: 5, rows: [{ spec: 'FAKE螺纹A', weight: 5 }] },
    { _id: 'PX', schemeCode: 'JH-1020-02', status: 'pending_approval', stCode: 'pending_approval', salesOpenid: 'o-s2', customerName: 'FAKE_乙', planDate: '2026-10-28', totalWeight: 5, rows: [{ spec: 'FAKE螺纹A', weight: 5 }] }];
  const t0 = await call('o-s', { action: 'qPlanTalk', id: 'P1' });
  const tk = t0 && t0.ok && t0.data.talk;
  ok(!!tk && tk.found.join() === '历史沟通,历史成交', 'L401-1 先查再写：已查 历史沟通、历史成交（' + JSON.stringify(tk && tk.found) + '）');
  ok(!!tk && tk.cells.chat === '1' && tk.cells.deal === '2' && tk.cells.tons === '36.000', 'L401-1 数格：历史沟通 1 次（别人名下的计划不数）、历史成交 2 次、累计 36.000 吨（只数本人名下，作废的、别人的不数；' + JSON.stringify(tk && tk.cells) + '）');
  ok(!!tk && tk.checked === true && /FAKE_甲您好/.test(tk.text) && /10 月 28 日/.test(tk.text) && /20\.000 吨/.test(tk.text) && /在库可用 \d+\.\d{3} 吨/.test(tk.text), 'L401-2 话术含客户、提货日、20.000 吨、在库可用且自检通过（' + (tk && tk.text) + '）');
  ok(!!tk && !/进价|采购价|成本|毛利|指导价|价差/.test(tk.text), 'L401-2 话术里没有成本类词');
  const t1 = await call('o-s', { action: 'qPlanTalk', id: 'P1', variant: 1 });
  ok(t1 && t1.ok && t1.data.talk.variant === 1 && t1.data.talk.text !== tk.text && t1.data.talk.checked === true, 'L401-2 重写换一版仍自检通过');
  // 自检：坏稿必须拒
  const f = { party: 'FAKE_甲', spec: 'FAKE螺纹A', w: 20, date: '2026-10-28', avail: 87, ship: false };
  ok(F.talkCheck('FAKE_甲您好，FAKE螺纹A 这批 20.000 吨 10 月 28 日可以提货，在库可用 87.000 吨，按自提安排。', f) === true, 'L401-3 自检：对的数过');
  ok(F.talkCheck('FAKE_甲您好，FAKE螺纹A 这批 25.000 吨 10 月 28 日可以提货。', f) === false, 'L401-3 自检：编出来的吨数拒');
  ok(F.talkCheck('FAKE_甲您好，FAKE螺纹A 这批 20.000 吨 10 月 28 日可以提货，毛利很高。', f) === false, 'L401-3 自检：带成本词拒');
  const tlow = F.talk('FAKE_甲', { rows: [{ spec: 'FAKE螺纹A', weight: 20 }], planDate: '2026-10-28' }, [], [], 8000, 0);
  ok(!!tlow && /目前在库可用 8\.000 吨，到货后第一时间告诉您/.test(tlow.text) && tlow.checked === true, 'L401-3 库存不足的写法：到货后第一时间告诉您，且自检通过');
  console.log('\n④ L401 权限反例');
  const o2 = await call('o-s2', { action: 'qPlanTalk', id: 'P1' });
  ok(o2 && o2.ok === false, 'L401-4 别的业务经理拿别人的计划 id 调：拒');
  const o3 = await call('o-s2', { action: 'qPlanTalk', id: 'P9' });
  ok(o3 && o3.ok && o3.data.talk.cells.deal === '1' && o3.data.talk.cells.tons === '7.000' && o3.data.talk.cells.chat === '0', 'L401-4 业务经理 s2 的话术只数自己名下：成交 1 次 7.000 吨，不含 s 的单（' + JSON.stringify(o3 && o3.ok && o3.data.talk.cells) + '）');
  for (const [who, nm] of [['o-g', '客户'], ['o-k', '库管'], ['o-p', '物采']]) { const r = await call(who, { action: 'qPlanTalk', id: 'P1' }); ok(r && r.ok === false, 'L401-4 ' + nm + '调 qPlanTalk：拒'); }
  const bb = await call('o-bb', { action: 'qPlanTalk', id: 'P1' });
  ok(bb && bb.ok === false, 'L401-4 别的单位的分公司领导拿本单位外的计划：拒');
  const none = await call('o-s', { action: 'qPlanTalk', id: 'NOPE' });
  ok(none && none.ok === false, 'L401-4 不存在的计划：拒');
  const bo = await call('o-b', { action: 'qPlanTalk', id: 'P1' });
  ok(bo && bo.ok && bo.data.talk.cells.deal === '3', 'L401-4 公司领导按全口径数成交（3 次，含 s2 名下 1 次）');
  console.log('\n⑤ L401 前端');
  const dw = L.src('miniprogram/pages/detail/index.wxml'), dj = L.src('miniprogram/pages/detail/index.js');
  const tw = L.src('miniprogram/pages/f088g/talk/index.wxml'), tj = L.src('miniprogram/pages/f088g/talk/index.js'), tx = L.src('miniprogram/pages/f088g/talk/index.wxss');
  ok(/<view class="line" wx:if="\{\{canTalk\}\}" bindtap="goTalk">/.test(dw) && /canTalk: \['sales', 'boss', 'admin'\]\.indexOf\(getRole\(\)\) >= 0/.test(dj) && /goTalk\(/.test(dj), 'L401-5 入口：计划详情「客户话术 AI 起草」，业务经理、领导、运维可见');
  ok(/检索中/.test(tw) && /已查：\{\{t\.found\[0\]\}\}、\{\{t\.found\[1\]\}\}/.test(tw) && />话术草稿</.test(tw) && />重写</.test(tw) && /复制话术/.test(tw), 'L401-5 先检索后起草：检索中→已查→话术草稿；重写、复制话术');
  ok(/if \(!t \|\| !t\.checked\) return;/.test(tj), 'L401-5 复制函数里再核一次自检结果');
  ok(/t && t\.checked && !busy \? '' : 'off'/.test(tw) && /wx\.setClipboardData/.test(tj) && !/wx\.(request|requestSubscribeMessage|cloud\.callFunction)/.test(tj.replace(/call\('qPlanTalk'/, '')), 'L401-5 只复制不外发；没过自检不许复制');
  const grid8 = css => css.replace(/\/\*[\s\S]*?\*\//g, '').split('}').every(function (blk) { return (blk.match(/(?:^|[;{\s])(?:margin[a-z-]*|padding[a-z-]*|gap|height|min-height|width|top|bottom|left|right)\s*:\s*[^;]+/g) || []).every(function (d) { return (d.match(/-?\d+(?=rpx)/g) || []).every(function (v) { return Math.abs(v) <= 2 || Math.abs(v) % 8 === 0; }); }); });
  // 问1081-29 返工：审批页状态点对齐文字行中线（.sign 折行对齐首行 calc((1.5em-16rpx)/2)，.waiting 一行 top:50%＋translateY(-50%)），不再写死 16rpx／12rpx
  ok(/\.v2 \.sign::before\{left:0;top:calc\(\(1\.5em - 16rpx\) \/ 2\);\}/.test(ax) && /\.v2 \.waiting::before\{left:0;top:50%;transform:translateY\(-50%\);\}/.test(ax) && !/\.v2 \.sign::before,\.v2 \.waiting::before\{left:0;top:(12|16)rpx;\}/.test(ax), '问1081-29 返工：状态点按行中线对齐，不写死 top');
  ok(/\.lite/.test(tx) && grid8(tx) && grid8(L.src('miniprogram/pages/notices/oos-sheet/index.wxss')) && grid8(ax.slice(ax.indexOf('.aisum'))), 'L401-5 .lite 降级帧；间距、宽高走 8 的倍数（talk、半屏、审批 AI 块）')
  ok(/"cust\/index","contract\/index","talk\/index"/.test(L.src('miniprogram/app.json').replace(/\s/g, '')), 'L401-5 页面进 f088g 分包');
  ok(!/<text[^>]*>[^<{]*(请先|请在|点击|说明|提示：)/.test(tw), 'L401-5 页面没有说明性灰字');

  // ───────── L402 ─────────
  console.log('\n⑥ L402 缺货解除提醒');
  reset();
  const NOW = Date.parse('2026-10-25T09:30:00+08:00'), day = '2026-10-25';
  setClock(new Date(NOW).toISOString());
  const inq = (id, cust, sales, tons, hm) => ({ _id: id, schemeCode: 'JH-' + id, status: 'pending', rev: 1, orgUnit: '', customerName: cust, salesOpenid: sales,
    rows: [{ spec: SPEC, weight: tons }], createTime: day + 'T' + hm + ':00+08:00', stCode: 'pending_approval', stAt: day + 'T' + hm + ':00+08:00' });
  S.plans = [inq('X1', 'FAKE_钢构', 'o-s', 20, '09:10'), inq('X2', 'FAKE_建工', 'o-s', 16, '08:25'), inq('X3', 'FAKE_路桥', 'o-s2', 10, '08:40')];
  await T.oosSweep(Date.now());
  const shortRows = S.notices.filter(x => x.aiKind === 'oos');
  ok(shortRows.length >= 3 && shortRows.every(x => x.short === true), 'L402-1 缺货信号落行时记下「当时不够」（short＝true，' + shortRows.length + ' 行）');
  await T.oosOffSweep(Date.now());
  ok(S.notices.filter(x => x.aiKind === 'oosOff').length === 0, 'L402-1 货还没到：不发到货提醒');
  S.orders.push({ _id: 'IN9', code: 'RK-9', mode: 'in', date: '2026-10-25', voided: false, party: '库', items: [{ spec: SPEC, weight: 60, pieces: 30 }], totalWeight: 60 });
  await T.oosOffSweep(Date.now());
  const off = S.notices.filter(x => x.aiKind === 'oosOff');
  ok(off.length === 2 && off.map(x => x.to).sort().join() === 'o-s,o-s2', 'L402-1 货补齐：只给询价过的业务经理（s、s2）各一行（' + off.map(x => x.to) + '）');
  ok(!S.notices.some(x => x.aiKind === 'oosOff' && ['o-p', 'o-b', 'o-k', 'o-s3', 'o-a'].indexOf(x.to) >= 0), 'L402-1 没询价的业务经理、物采、领导、库管、运维一概不收');
  const r0 = off.find(x => x.to === 'o-s');
  ok(!!r0 && r0.title === SPEC + ' 已到货' && r0.sub === '询价过的客户可以回复了' && r0.cells.map(c => c.k).join() === '到货（吨）,在库可用（吨）,询价客户（家）', 'L402-1 标题、副行、数格标签（' + (r0 && r0.title) + '）');
  ok(!!r0 && r0.cells[0].v === '60.000' && r0.cells[1].v === '60.000' && r0.cells[2].v === '2', 'L402-1 到货 60.000 吨、在库可用 60.000 吨、s 的询价客户 2 家（吨 3 位）');
  await T.oosOffSweep(Date.now());
  ok(S.notices.filter(x => x.aiKind === 'oosOff').length === 2, 'L402-1 同一天再扫不重复');
  ok(stub.__sent().filter(x => /subscribeMessage/.test(x.api)).length === 0, 'L402-1 外发不开：一条订阅也不发');
  // 通知链
  const q = await call('o-s', { action: 'qNotices' });
  const nr = q && q.ok && q.data.list.find(x => x.kind === 'oosOff');
  ok(!!nr && nr.ref === r0.aiRef && nr.read === false && nr.cells && nr.cells.length === 3 && nr.to === undefined, 'L402-2 走 qNotices：带 kind／ref／数格，不带 to，未读');
  const c = await call('o-s', { action: 'qNoticeCount', withTodo: true });
  const nOos = S.notices.filter(x => x.to === 'o-s' && x.aiKind === 'oos').length;
  ok(c && c.ok && c.data.unread === nOos + 1 && c.data.todo === 2, 'L402-2 同一套未读：缺货信号 1 行＋到货提醒 1 行，未读 ' + (nOos + 1) + '、待办 2（没另起未读，' + JSON.stringify(c && c.data) + '）');
  const sv = await call('o-s', { action: 'qOosOff', ref: r0.aiRef });
  const v = sv && sv.ok && sv.data;
  ok(!!v && v.n === 2 && v.arrive === '60.000' && /^\d+\.\d{3}$/.test(v.avail) && v.rows.map(x => x.name).sort().join() === 'FAKE_建工,FAKE_钢构', 'L402-2 半屏：本人名下 2 家客户、到货 60.000 吨（' + JSON.stringify(v && { n: v.n, arrive: v.arrive }) + '）');
  ok(!!v && v.rows.every(x => x.pid && x.tons && /^\d+\.\d{3}$/.test(x.tons)), 'L402-2 每家客户带计划号可直达、吨 3 位');
  const sv2 = await call('o-s2', { action: 'qOosOff', ref: r0.aiRef });
  ok(sv2 && sv2.ok && sv2.data.n === 1 && sv2.data.rows[0].name === 'FAKE_路桥' && !sv2.data.rows.some(x => x.name === 'FAKE_钢构'), 'L402-3 s2 只看自己名下 1 家，看不到 s 的客户');
  console.log('\n⑦ L402 权限反例');
  for (const [who, nm] of [['o-p', '物采'], ['o-b', '公司领导'], ['o-k', '库管'], ['o-g', '客户'], ['o-bb', '分公司领导']]) {
    const r = await call(who, { action: 'qOosOff', ref: r0.aiRef });
    ok(r && r.ok === false, 'L402-4 ' + nm + ' 调 qOosOff：拒');
  }
  // 10-29 用户令：运维全部功能可用——带 salesUid 代业务经理看；不带、带非业务经理、带没这条提醒的人，一律拒
  const ra = await call('o-a', { action: 'qOosOff', ref: r0.aiRef, salesUid: 'u-s' });
  ok(ra && ra.ok === true && ra.data.n === 2 && ra.data.arrive === '60.000', 'L402-4b 运维带 salesUid 代业务经理 s 看半屏：同 s 本人所见（n 2、到货 60.000）');
  const ra0 = await call('o-a', { action: 'qOosOff', ref: r0.aiRef });
  const ra1 = await call('o-a', { action: 'qOosOff', ref: r0.aiRef, salesUid: 'u-p' });
  const ra2 = await call('o-a', { action: 'qOosOff', ref: r0.aiRef, salesUid: 'u-s3' });
  ok(ra0 && ra0.ok === false && ra1 && ra1.ok === false && ra2 && ra2.ok === false, 'L402-4c 运维不带 salesUid、带物采、带没有这条提醒的业务经理：拒');
  const uS = S.users.find(u => u._openid === 'o-s'); uS.role = 'purchase';
  const rr = await call('o-s', { action: 'qOosOff', ref: r0.aiRef });
  uS.role = 'sales';
  ok(rr && rr.ok === false, 'L402-4 名下有这条提醒但岗位不是业务经理：拒（岗位闸单独成立）');
  const keep = S.notices.filter(x => !(x.to === 'o-s2' && x.aiKind === 'oosOff')); const gone = S.notices.length - keep.length; S.notices = keep;
  const rg = await call('o-s2', { action: 'qOosOff', ref: r0.aiRef });
  ok(gone === 1 && rg && rg.ok === false, 'L402-4 名下有客户但没有这条提醒（自己的那行不存在）：拒（归属闸单独成立）');
  const r3 = await call('o-s3', { action: 'qOosOff', ref: r0.aiRef });
  ok(r3 && r3.ok === false, 'L402-4 没询价的业务经理 s3 拿别人的 ref：拒');
  const rb = await call('o-s', { action: 'qOosOff', ref: 'x|y' });
  ok(rb && rb.ok === false, 'L402-4 格式不对的 ref：拒');
  const rn = await call('o-s', { action: 'qOosOff', ref: day + '|nokey' });
  ok(rn && rn.ok === false, 'L402-4 没有这条提醒的 ref：拒');
  console.log('\n⑧ L402 静时、封顶');
  reset(); setClock('2026-10-25T23:10:00+08:00');
  S.plans = [inq('X1', 'FAKE_钢构', 'o-s', 20, '09:10'), inq('X2', 'FAKE_建工', 'o-s', 16, '08:25')];
  S.notices = [{ _id: 'seed', to: 'o-s', aiKind: 'oos', aiRef: day + '|' + require('../cloudfunctions/api/stockagg.js').key(SPEC), short: true, availAt: 0, createdAt: Date.now() - 3600e3 }];
  S.orders = [{ _id: 'IN9', code: 'RK-9', mode: 'in', date: '2026-10-25', voided: false, party: '库', items: [{ spec: SPEC, weight: 60, pieces: 30 }], totalWeight: 60 }];
  await T.oosOffSweep(Date.now());
  ok(S.notices.filter(x => x.aiKind === 'oosOff').length === 0, 'L402-5 北京 23 点不写');
  setClock('2026-10-25T10:00:00+08:00');
  await T.oosOffSweep(Date.now());
  ok(S.notices.filter(x => x.aiKind === 'oosOff').length === 1, 'L402-5 白天补发 1 行（占每日 3 条额度之一）');

  console.log('\n⑨ 静态：前端、挂载、冻结区');
  const idx = L.src(API), nj = L.src('miniprogram/pages/notices/index.js'), nw = L.src('miniprogram/pages/notices/index.wxml');
  const sw = L.src('miniprogram/pages/notices/oos-sheet/index.wxml'), sx = L.src('miniprogram/pages/notices/oos-sheet/index.wxss');
  ok(/try \{ await oosOffSweep\(tNow\); \}/.test(idx) && /case 'qOosOff':\s+return await actQOosOff\(me, event\);/.test(idx), 'L402-6 扫描挂进定时（独立 try/catch）、qOosOff 进分发');
  ok(/it\.kind === 'oosOff'/.test(nj) && /off="\{\{oosOff\}\}"/.test(nw) && /bind:go="offGo"/.test(nw), 'L402-6 通知页点到货提醒开半屏，沿用 oos-sheet');
  ok(/缺货已解除/.test(sw) && /去回复/.test(sw) && /到货提醒/.test(sw) && /\.gob\s*\{[^}]*height:\s*88rpx/.test(sx) && /\.lite/.test(sx), 'L402-6 半屏：缺货已解除胶囊、去回复按钮 88rpx 热区、.lite 降级帧');
  const g3 = (L.src('cloudfunctions/api/aiwatch.js').match(/function offCells[\s\S]*?\n}/) || [''])[0];
  ok(/到货（吨）/.test(g3) && /在库可用（吨）/.test(g3) && /询价客户（家）/.test(g3) && !/·/.test(g3), 'L402-6 数格不用「·」串数');
  const mineLn = t => t.split('\n').filter(l => /aiHint|aisum|aib|\.aih|\.ait|\.aip|\.aic|\.aid/.test(l)).join('\n');
  const all = mineLn(L.src('miniprogram/pages/approve/index.wxml')) + mineLn(L.src('miniprogram/pages/approve/index.wxss')) + L.src('miniprogram/pages/f088g/talk/index.wxml') + L.src('miniprogram/pages/notices/oos-sheet/index.wxml');
  ok(!/闻喜|wxtask/.test(all), '冻结区：新增前端不碰闻喜库字样');
  ok(!/pages\/aiask/.test(['miniprogram/pages/f088g/talk/index.js', 'miniprogram/pages/f088g/talk/index.wxml', 'miniprogram/pages/approve/index.js'].map(p => L.src(p)).join('\n')), '不碰 pages/aiask');
  ok(!/·/.test(L.src('miniprogram/pages/approve/index.wxml').split('\n').filter(l => /aiHint|aisum/.test(l)).join('\n')), 'L411-6 AI 块没有「·」串数');

  L.done(__filename, MUTS);
})().catch(e => { console.log('失败 抛错 ' + (e && e.stack)); process.exit(1); });
