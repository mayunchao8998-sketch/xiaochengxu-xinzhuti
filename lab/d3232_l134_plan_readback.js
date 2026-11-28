// d3232 · 问088 L134：AI 帮提计划提交（以及以后的撤销）之后回读单据真实状态；没成功说原因，由人定下一步，不自动重试。
// 服务端 planReadback 只读、按本人名下；前端 aiask 提交成功后读回，读出没提交上就写原因不置成功态，读回本身失败保持原行为。
// 反证：MUT 撤修后必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path'), fs = require('fs');
const L = require('./lib_d313x');
const MUTS = {
  liveAny: ['cloudfunctions/ai/planreadback.js', "if (LIVE.indexOf(out.status) >= 0) return", "if (true) return"],
  cancelAny: ['cloudfunctions/ai/planreadback.js', "if (out.status === 'canceled') return", "if (true) return"],
  noScope: ['cloudfunctions/ai/index.js', "asst.minePlans(await (env.plansStrict ? env.plansStrict() : env.plans()), me)", "(await (env.plansStrict ? env.plansStrict() : env.plans()))"]
};
const PAGE = 'miniprogram/pages/aiask/index.js';
const PMUT = {
  noReadback: [PAGE, "askFull('planReadback',", "Promise.resolve({ ok: false }) || askFull('planReadback',"],
  noBlock: [PAGE, "if (x.rb && x.rb.ok === false) {", "if (false) {"],
  autoRetry: [PAGE, "g.form.busy = false; g.form.err = (typeof x.rb.reason === 'string' && /[\\u4e00-\\u9fa5]/.test(x.rb.reason)) ? x.rb.reason : '没读到提交结果，请到「我的计划」核对，或点重试'; this._put(g.i, g.form); return; }", "g.form.busy = false; g.form.err = ''; this._put(g.i, g.form); g.form._rt = (g.form._rt || 0) + 1; if (g.form._rt < 2) { this._pcPass = d.id; this.onDraftSubmit(e); } return; }"]   // 2026-10-23：自动重试要先重放确认放行（L415 确认卡之后的 _pcPass），否则撤修只会再弹确认卡而不会真重发
};
const M = process.env.MUT || '';
if (PMUT[M]) {   // 页面反证：mkPage 自己读文件，这里替换读到的文本
  const rd = fs.readFileSync, f = path.join(L.ROOT, PMUT[M][0]);
  fs.readFileSync = function (p) { const t = rd.apply(this, arguments); if (String(p) === f && typeof t === 'string') { if (t.indexOf(PMUT[M][1]) < 0) { console.log('撤修锚点没找到 ' + M); process.exit(3); } return t.split(PMUT[M][1]).join(PMUT[M][2]); } return t; };
} else if (MUTS[M] && MUTS[M][0] === 'cloudfunctions/ai/index.js') { /* 下面 load 时替换 */ }
else if (MUTS[M]) L.mutate({ [M]: MUTS[M] });
else if (M) { console.log('没有这个反证 ' + M); process.exit(3); }
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const ai = load('cloudfunctions/ai/index.js', M === 'noScope' ? { replace: [{ from: MUTS.noScope[1], to: MUTS.noScope[2] }] } : undefined);
const call = async (who, body) => { as(who); return ai.main(body); };
const settle = async () => { for (let i = 0; i < 40; i++) await new Promise(r => setTimeout(r, 0)); };
(async () => {
  seed(S);
  const mk = (id, code, status, oid) => ({ _id: id, schemeCode: code, status, salesOpenid: oid, _openid: oid, customerName: '甲家客户有限公司', rows: [], totalWeight: 5 });
  S.plans = [mk('pa', 'SH-A', 'pending', 'o-sA'), mk('pb', 'SH-B', 'rejected', 'o-sA'), mk('pc', 'SH-C', 'canceled', 'o-sA'), mk('pd', 'SH-D', 'customer_submitted', 'o-sB')];
  // ── 服务端 ──
  let r = await call('o-sA', { action: 'planReadback', planId: 'pa', code: 'SH-A', expect: 'submitted' });
  L.ok(r.ok && r.data.ok === true && r.data.found && r.data.label === '待审批' && r.data.status === 'pending', '1 提交成功：读回计划存在、状态「待审批」');
  r = await call('o-sA', { action: 'planReadback', code: 'SH-B', expect: 'submitted' });
  L.ok(r.ok && r.data.ok === false && /已驳回/.test(r.data.reason) && /请你定下一步/.test(r.data.reason), '2 已驳回的计划不算提交成功，给原因并交给人');
  r = await call('o-sA', { action: 'planReadback', code: 'SH-C', expect: 'submitted' });
  L.ok(r.data.ok === false && /已取消/.test(r.data.reason), '3 已取消的计划不算提交成功');
  r = await call('o-sA', { action: 'planReadback', code: 'SH-NONE', expect: 'submitted' });
  L.ok(r.ok && r.data.ok === false && r.data.found === false && /不确定是否提交成功/.test(r.data.reason), '4 查不到：不说成功，说不确定并让人去核对');
  r = await call('o-sA', { action: 'planReadback', planId: 'pd', expect: 'submitted' });
  L.ok(r.data.ok === false && r.data.found === false, '5 别人名下的计划读不到（按本人范围，不泄露）');
  r = await call('o-a', { action: 'planReadback', planId: 'pa', code: 'SH-A', expect: 'submitted' });
  L.ok(r.ok && r.data.found === false, '5b 运维也只读到自己名下的计划，别人的读不到');
  r = await call('o-sA', { action: 'planReadback', code: 'SH-C', expect: 'withdrawn' });
  L.ok(r.data.ok === true && r.data.status === 'canceled', '6 撤销之后回读：已取消才算撤成功');
  r = await call('o-sA', { action: 'planReadback', code: 'SH-A', expect: 'withdrawn' });
  L.ok(r.data.ok === false && /没有撤销成功/.test(r.data.reason) && /待审批/.test(r.data.reason), '7 撤销后仍是待审批：说没撤成和原因');
  r = await call('o-k', { action: 'planReadback', code: 'SH-A', expect: 'submitted' });
  L.ok(r.ok === false, '8 库管等无权岗位调用被拒');
  const before = JSON.stringify(S.plans);
  await call('o-sA', { action: 'planReadback', planId: 'pa', expect: 'submitted' });
  L.ok(JSON.stringify(S.plans) === before, '9 只读：计划集合没有任何改动');
  L.ok(ai._t.ALLOW.planReadback && ai._t.NO_QUOTA.indexOf('planReadback') >= 0, '10 读回登记了岗位名单，且不占对话额度');
  // ── 前端 aiask ──
  const { mkPage } = require('./mpload');
  async function page(rbResult, submitRes) {
    const calls = { submit: 0, rb: 0 };
    const h = { me: { _openid: 'o1', role: 'sales', name: '甲', status: 'active' }, alert: () => {}, modal: () => {},
      call: async a => { if (a === 'openIntent') return { intentId: 'i1' }; if (a === 'me') return {}; if (a === 'submitPlan') { calls.submit++; return submitRes; } return {}; } };
    const pg = mkPage('pages/aiask/index.js', h);
    globalThis.wx.cloud.callFunction = async ({ data }) => { if (data.action === 'planReadback') { calls.rb++; calls.arg = data; if (rbResult === 'throw') throw new Error('网络断了'); return { result: rbResult }; } return { result: { ok: false } }; };
    const form = { cars: [{ truckNo: '', driver: '', driverPhone: '', driverIdNo: '', rows: [{ uid: 'u1', spec: 'HRB400E Φ25', specIndex: 0, pieces: '10', weight: '5', price: '3000' }] }],
      planDate: '', projectName: '某项目', address: '某地', customerName: '某客户', staff: true, salesManager: '张三', err: '', busy: false, okCode: '', totalWeight: '5' };
    pg.idGuard(); await settle();
    pg.data.msgs = [{ id: 'm1', idk: pg._idk, form }];
    pg._pcPass = 'm1';   // 2026-10-23 合并后修红：问088 L415 起提交前先出确认提货计划卡，点「提交计划」才放行（_pcPass＝该条草稿）；此处模拟已点确认，其后的提交与读回逻辑原样被验
    pg.onDraftSubmit({ currentTarget: { dataset: { id: 'm1' } } });
    await settle();
    return { f: pg.data.msgs[0].form, calls };
  }
  const SUB = { id: 'pa', schemeCode: 'SH-A' };
  let p = await page({ ok: true, data: { ok: true, found: true, label: '待审批' } }, SUB);
  L.ok(p.f.okCode === 'SH-A' && !p.f.err && p.calls.rb === 1 && p.calls.arg.expect === 'submitted' && p.calls.arg.code === 'SH-A', '11 页面：提交成功且读回确认——显示成功态，读回带着单号和 expect=submitted');
  p = await page({ ok: true, data: { ok: false, found: true, reason: '计划当前是「已驳回」，没有处在已提交状态，请你定下一步' } }, SUB);
  L.ok(!p.f.okCode && /已驳回/.test(p.f.err) && p.f.busy === false, '12 页面：读回显示没提交上——不置成功态，把原因写在表上');
  L.ok(p.calls.submit === 1, '13 页面：读回不成立也不自动重试（提交只发了 ' + p.calls.submit + ' 次）');
  p = await page('throw', SUB);
  L.ok(p.f.okCode === 'SH-A' && !p.f.err, '14 页面：读回这一步本身失败，保持原行为（成功态），不因读不到而拦人');
  p = await page({ ok: false, msg: '无权' }, SUB);
  L.ok(p.f.okCode === 'SH-A' && !p.f.err, '15 页面：读回被拒（ok:false）也保持原行为');
  p = await page({ ok: true, data: { ok: true } }, {});
  L.ok(p.calls.rb === 0, '16 页面：提交返回里没有单号就不读回（' + p.calls.rb + ' 次）');
  L.done(__filename, { liveAny: 1, cancelAny: 1, noScope: 1, noReadback: 1, noBlock: 1, autoRetry: 1 });
})().catch(e => { console.log('失败 抛错 ' + e.stack); process.exit(1); });
