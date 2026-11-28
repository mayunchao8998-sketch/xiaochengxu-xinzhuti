// -*- coding: utf-8 -*-
// d5993 · d752 真优化：pages/plan 付款条件档案 qArTerms 挪到首屏之后取，提交时必须拿到才放行
//   ① 进页（onLoad／onShow）与选单位同步段内不发 qArTerms，下一拍（setTimeout 0）才发
//   ② 提交时它还在路上：等它回来再往下走
//   ③ 取失败：提交被拦、提示原因、不往下走（不得出核对摘要、不得发 submitPlan）
//   ④ 取成功：放行（出核对摘要）
//   反证：把「没取到就拦」的闸关掉，③ 必须变红（srcReplace 换回放行写法）
const { mkPage } = require('./mpload');
let bad = 0;
let unhandled = 0;
process.on('unhandledRejection', () => { unhandled++; });
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const W = globalThis.wx;
const UNIT = '集采分公司';
const ME = { _openid: 'o-t', companyKey: '演练公司', role: 'sales', status: 'active' };
W.getStorageSync = k => (k === 'user_role' ? 'sales' : '');
W.pageScrollTo = () => {};
const GATE = "if (this.data.ptShow && !this.data.editPlanId && !this._ptRows) {";

// mode: 'ok' | 'fail' | 'slow' | 'throw'（qArTerms 成功但回来后 applyPTArchive 抛错）
async function scene(mode, srcReplace) {
  const calls = [];
  const call = async (a, d) => {
    calls.push(a);
    if (a === 'qArTerms') {
      if (mode === 'fail') throw new Error('网络不通');
      if (mode === 'slow') await sleep(60);
      return { rows: [], defaultDays: 30 };
    }
    return [];
  };
  const pg = mkPage('pages/plan/index.js', { call, me: ME, askNotice: async () => true, alert: () => {}, srcReplace: srcReplace || [] });
  if (mode === 'throw') pg.applyPTArchive = () => { if (pg._ptRows) throw new Error('档案落页抛错'); };
  pg.onLoad({}); pg.onShow();
  const before = calls.filter(x => x === 'qArTerms').length;
  const row = { ok: true, cat: '螺纹钢', spec: 'Φ16×9000', pieces: 3, weight: 6.3, quotePrice: 3300 };
  pg.setData({ isStaff: true, isAdmin: false, ptShow: true, ptRO: false, payTerm: 'credit', planType: 'out', lockMode: true,
    owners: [{ name: UNIT }], ownerIdx: 0, mode: 'single', carCount: 1, cars: [{ prov: '晋', plateBody: '', driver: '', driverPhone: '', driverIdNo: '', rows: [row] }],
    customerName: '演练客户', salesManager: '业务经理甲', projectName: '项目甲', addrRegion: ['山西省', '运城市', '盐湖区'], addrDetail: '某路' });
  pg.syncPT();                    // 选了单位：下一拍才取档案（同步段内不发）
  const beforeReady = calls.filter(x => x === 'qArTerms').length;
  await sleep(5);
  const t0 = calls.filter(x => x === 'qArTerms').length;
  const p = pg.submit();
  const midSubmitting = pg.data.submitting;
  await sleep(mode === 'slow' ? 200 : 60);
  return { calls, before, beforeReady, t0, midSubmitting, perr: pg.data.perr || '', summary: !!pg.data.summaryShow, submitting: !!pg.data.submitting, sent: calls.filter(x => /^(submitPlan|createPlan)$/.test(x)).length };
}

(async () => {
  console.log('\n【d5993】d752 plan 付款条件档案：首屏后取、提交时拿到才放行');
  const okR = await scene('ok');
  ok(okR.before === 0 && okR.beforeReady === 0, '① 进页与选单位后、同步段内不发 qArTerms（首屏不取）');
  ok(okR.t0 >= 1, '① 下一拍才发 qArTerms');
  const slow = await scene('slow');
  ok(slow.midSubmitting === true, '② 档案还在路上：提交先挂起（防重复点）');
  ok(!/付款条件没取到/.test(slow.perr) && slow.summary, '② 等它回来后放行，出核对摘要　perr=' + slow.perr);
  const fail = await scene('fail');
  ok(/付款条件没取到/.test(fail.perr), '③ 取失败：提示原因「' + fail.perr + '」');
  ok(!fail.summary && fail.sent === 0 && fail.submitting === false, '③ 取失败：不出核对摘要、不发提交、按钮复位');
  ok(okR.summary && !/付款条件没取到/.test(okR.perr), '④ 取成功：放行，出核对摘要　perr=' + okR.perr);
  const u0 = unhandled;
  const fail2 = await scene('fail'); await sleep(20);
  ok(unhandled === u0, '③ 取失败：无未处理的 Promise 拒绝');
  const thr = await scene('throw'); await sleep(20);
  ok(/付款条件没取到/.test(thr.perr), '⑤ 取成功但落页抛错：提示原因「' + thr.perr + '」');
  ok(!thr.summary && thr.sent === 0 && thr.submitting === false, '⑤ 落页抛错：不出核对摘要、不发提交、按钮复位');
  ok(unhandled === u0, '⑤ 落页抛错：无未处理的 Promise 拒绝（共 ' + (unhandled - u0) + '）');
  const u1 = unhandled;
  const CATCH = "}).catch(() => this._ptUnit === unit && (this._ptUnit = this._ptRows = '') || 1));";
  const two = await scene('throw', [{ from: CATCH, to: "}, () => this._ptUnit === unit && (this._ptUnit = this._ptRows = '') || 1));" }]); await sleep(20);
  ok(unhandled > u1 || !/付款条件没取到/.test(two.perr), '反证：还原成 then(成功, 失败) 两参写法，落页抛错漏网（⑤ 会变红）　未处理=' + (unhandled - u1) + ' perr=' + two.perr);
  const rev = await scene('fail', [{ from: GATE, to: 'if (false) {' }]);
  ok(!/付款条件没取到/.test(rev.perr) && (rev.summary || rev.perr !== fail.perr), '反证：关掉闸后取失败照样往下走（③ 的断言会变红）　perr=' + rev.perr + ' summary=' + rev.summary);
  console.log('\n' + (bad ? '❌ ' + bad + ' 项红' : '✅ 全绿'));
  process.exit(bad ? 1 : 0);
})();
