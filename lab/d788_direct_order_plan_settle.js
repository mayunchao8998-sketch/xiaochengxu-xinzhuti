// d788 · 2026-10-05 wr1（本版五优先·直达）：order / plan / settle 三类直达那一单、返回、无权同一句、已失效、栈满、登录后重进
// 真服务端（h83 的 api.main）＋真详情页 / 启动页（mpload）＋navsim 最终栈断言。本组这三类没有改代码（基点已通），
// 「撤掉修复再红」改用变异：见 ../wr1-out/d788-*.txt（每处变异都要有对应条目变红）。
// 名字一律 FAKE_，不造手机号、车牌。
const H = require('./h83_common');
const { S, call } = H;
const path = require('path');
const { mkPage } = require('./mpload');
const sim = require('./navsim').install(globalThis.wx);
const ok = H.mkOk();
const MP = path.join(__dirname, '..', 'miniprogram');
globalThis.wx.showToast = () => {};
const setRole = r => globalThis.wx.setStorageSync('user_role', r);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const show = () => '[' + sim.routes().join(', ') + '] ← ' + (sim.log.map(r => r.fn + (r.ok ? '' : '✗')).join(' → ') || '没跳');
const topUrl = () => { const p = sim.stack[sim.stack.length - 1]; return p ? p.url : ''; };
const qOf = u => { const q = {}; String(u).split('?')[1] && String(u).split('?')[1].split('&').forEach(kv => { const [k, v] = kv.split('='); q[k] = decodeURIComponent(v || ''); }); return q; };
const later = ms => new Promise(r => setTimeout(r, ms || 20));
const flush = async () => { for (let i = 0; i < 8; i++) { await sim.settle(); await later(15); } };
const DET = '/pages/detail/index';
let CUR = 'o-bt';
globalThis.wx.cloud.callFunction = async o => ({ result: await call(CUR, Object.assign({}, o && o.data)) });
const bridge = who => (a, d) => call(who, Object.assign({ action: a, _fv: 2 }, d)).then(r => r.ok ? r.data : Promise.reject(Object.assign(new Error(r.msg || '操作失败'), { code: r.code })));
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const A = H.A, B = H.B, SNO = 'FAKE-XS-788';
function seed() {
  H.seed();
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('bj', 'boss', { orgUnit: '仓储物流分公司' }), U('k', 'keeper'), U('s', 'sales', { orgUnit: '贸易分公司' }),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner', orgUnit: '贸易分公司' }), U('h', 'guest', { company: B, companyKey: B, companyRole: 'owner' })];
  const mk = (id, code) => ({ _id: id, code: code, mode: 'out', date: '2026-10-04', party: A, customerName: A, orgUnit: '贸易分公司', salesOpenid: 'o-s', voided: false, exported: true,
    wbConfirmed: true, saleSettleStatus: 'settled', saleSettleNo: SNO, saleSettleDate: '2026-10-04', totalSale: 3250, saleQuoteTotal: 3250, saleDiffAmount: 0,
    items: [{ spec: H.SPEC, weight: 1, pieces: 1, salePrice: 3250 }], logs: [], rev: 1, createTime: new Date('2026-10-04T01:00:00Z') });
  S.orders = [mk('O1', 'FAKE-CK-788-1'), mk('O2', 'FAKE-CK-788-2')];
  S.plans = [{ _id: 'P1', schemeCode: 'FAKE-JH-788', status: 'pending', _openid: 'o-g', companyKey: A, company: A, customerName: A, orgUnit: '贸易分公司', rows: [], trucks: [], rev: 1, createTime: new Date('2026-10-04T01:00:00Z') }];
  globalThis.wx._store = {};
}
const det = (role, who) => { setRole(role); CUR = who; const p = mkPage('pages/detail/index.js', { me: S.users.filter(u => u._openid === who)[0], call: bridge(who), alert() {}, modal() {} }); p.selectComponent = () => null; return p; };
async function openDet(role, who, q) { const p = det(role, who); p.onLoad(q); p.onShow(); await flush(); p.onHide(); return p; }
const shown = (t, p) => t === 'order' ? ((p.data.o || {}).code || '') : t === 'plan' ? ((p.data.plan || {}).schemeCode || (p.data.plan || {}).code || '') : ((p.data.settle || {}).no || '');
const resolve = async (who, t, id) => (await call(who, { action: 'resolveBiz', bizType: t, bizId: id, _fv: 2 })).data || {};
const G = require(path.join(MP, 'utils/go.js')), SL = require(path.join(MP, 'utils/slot.js'));

// 每类：谁能看、要看的那一单、父列表、谁看不到（跨单位 / 别家）、不存在的号
const CASES = [
  { t: 'order', q: { id: 'O1' }, none: { id: 'O-none' }, want: 'FAKE-CK-788-1', role: 'keeper', who: 'o-k', parent: '/pages/planexport/index', xRole: 'boss', xWho: 'o-bj', nWho: 'o-k' },
  { t: 'plan', q: { plan: 'P1' }, none: { plan: 'P-none' }, want: 'FAKE-JH-788', role: 'guest', who: 'o-g', parent: '/pages/myplan/index', xRole: 'guest', xWho: 'o-h', nWho: 'o-g' },
  { t: 'settle', q: { settle: SNO }, none: { settle: 'FAKE-XS-none' }, want: SNO, role: 'sales', who: 'o-s', parent: '/pages/list/index', xRole: 'boss', xWho: 'o-bj', nWho: 'o-s' }
];

(async () => {
  console.log('\n【d788】order / plan / settle：直达、返回、无权同一句、已失效、栈满、登录后重进');
  for (const c of CASES) {
    console.log('\n—— ' + c.t);
    const id = c.q.id || c.q.plan || c.q.settle, nid = c.none.id || c.none.plan || c.none.settle;
    // ① 直达对象正确（从父列表点进）
    seed(); sim.set([c.parent, DET + '?' + Object.keys(c.q)[0] + '=' + encodeURIComponent(id)]);
    let p = await openDet(c.role, c.who, c.q);
    ok(shown(c.t, p) === c.want && !p.data.denied, '★ 788-' + c.t + '-1 直达：详情取到的正是 ' + c.want + '（实得 ' + shown(c.t, p) + '）');
    // ② 返回：回父列表同一实例
    const uid0 = sim.stack[0].uid;
    globalThis.wx.navigateBack({}); await flush();
    ok(same(sim.routes(), [c.parent]) && sim.stack[0].uid === uid0, '788-' + c.t + '-2 返回回父列表同一实例 ' + show());
    // ③ 无权和不存在同一句（服务端 resolveBiz 原文 + 页面无权块）
    const rx = await resolve(c.xWho, c.t, id), rn = await resolve(c.nWho, c.t, nid);
    sim.set([c.parent, DET]);
    const px = await openDet(c.xRole, c.xWho, c.q), pn = await openDet(c.role, c.nWho, c.none);
    ok(!rx.ok && !rn.ok && rx.reason === rn.reason && rx.reason === '无权限或不存在' && px.data.denied === true && pn.data.denied === true && !shown(c.t, px) && !shown(c.t, pn),
      '★ 788-' + c.t + '-3 看不到的人与不存在的号同一句「' + rx.reason + '」/「' + rn.reason + '」，页面都是无权块、一帧内容不出');
    // ④ 已失效：对象被别人办掉（单作废 / 计划被取消 / 结算撤销）→ 显示最新结果，不留旧按钮；旧动作服务端拒
    seed();
    if (c.t === 'order') {
      S.orders[0].voided = true; S.orders[0].status = 'void';
      p = await openDet(c.role, c.who, c.q);
      const acts = (p.data.o && p.data.o.acts) || [];
      const before = JSON.stringify(S.orders[0]);
      const r = await call('o-bt', { action: 'waiveWb', id: 'O1', note: 'FAKE_理由', reason: 'FAKE_理由', why: 'FAKE_理由', reqId: 'rq788order0000001', _fv: 2 });
      ok(shown(c.t, p) === c.want && (p.data.o.voided === true || /作废/.test(JSON.stringify(p.data.o.st || ''))) && !acts.length && !r.ok && JSON.stringify(S.orders[0]) === before,
        '★ 788-order-4 单已作废：详情照样是这一单、标作废、动作一个不留（acts=' + JSON.stringify(acts) + '）；旧动作（放行盖章出库单）服务端拒「' + r.msg + '」、单一字不动');
    } else if (c.t === 'plan') {
      const p0 = await openDet(c.role, c.who, c.q);
      ok(p0.data.planSub && !!p0.data.planSub.key, '788-plan-4a 对照：未取消时客户详情有次按钮（' + JSON.stringify(p0.data.planSub) + '）');
      S.plans[0].status = 'canceled';
      p = await openDet(c.role, c.who, c.q);
      const r = await call('o-g', { action: 'cancelMyPlan', planId: 'P1', reqId: 'rq788plan00000001', _fv: 2 });
      ok(shown(c.t, p) === c.want && /已取消/.test(JSON.stringify(p.data)) && !p.data.planPri && !p.data.planSub && !r.ok && S.plans[0].status === 'canceled',
        '★ 788-plan-4 计划已取消：详情照样是这一张、显示已取消、主次按钮都没有；再撤回服务端拒「' + r.msg + '」');
    } else {
      S.orders.forEach(o => { o.saleSettleStatus = ''; o.saleSettleNo = ''; });
      p = await openDet(c.role, c.who, c.q);
      ok(p.data.denied === true && !shown(c.t, p), '★ 788-settle-4 结算单已撤销（号不再存在）：出「无权限或不存在」块，不静默回首页、不显示旧合计');
    }
    // ⑤ 栈满：从 10 层的父列表点进详情 → go.js navigateTo 失败 → redirectTo；详情仍是这一单
    seed(); sim.set(Array.from({ length: 9 }, (_, i) => '/pages/list/index?x=' + i).concat([c.parent]));
    G.go('navigateTo', DET + '?' + Object.keys(c.q)[0] + '=' + encodeURIComponent(id) + '&from=x', { what: '单据详情', hard: true }); await flush();
    p = await openDet(c.role, c.who, qOf(topUrl()));
    ok(sim.stack.length === 10 && sim.routes()[9] === DET && /navigateTo✗ → redirectTo/.test(show()) && shown(c.t, p) === c.want, '★ 788-' + c.t + '-5 栈满：navigateTo 失败 → redirectTo 详情、仍是 ' + shown(c.t, p) + ' ' + show());
    // ⑥ 登录后重进 / 冷启动深链：栈深 1 打开详情 → 记意图回启动页 → [父列表, 详情] → 还是这一单
    seed(); sim.set([DET + '?' + Object.keys(c.q)[0] + '=' + encodeURIComponent(id)]);
    const cold = det(c.role, c.who); cold.onLoad(c.q); await flush();
    const wl = mkPage('pages/welcome/index.js', { me: S.users.filter(u => u._openid === c.who)[0], call: bridge(c.who) });
    const got = wl.routeIntent(c.role); await flush();
    ok(cold._rebuilding === true && got === true && same(sim.routes(), [SL.slotOf(c.parent, c.role), DET]), '★ 788-' + c.t + '-6a 重进：落 [父列表, 详情] ' + show());
    p = await openDet(c.role, c.who, qOf(topUrl()));
    ok(shown(c.t, p) === c.want, '★ 788-' + c.t + '-6b 重进后详情还是 ' + c.want + '（实得 ' + shown(c.t, p) + '）');
  }
  ok.end('d788');
})().catch(e => { console.error(e); process.exit(1); });
