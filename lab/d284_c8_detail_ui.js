// d284 · 2026-09-24 云会话代码：第 3-4 批页面（C8 / F7 / F8，预览 20260924-预览-C8退回补充与标异常.png）——客户存货详情页实跑
// 库管「更多」里出退回补充、标为异常（红字）、结束重拍；点了就地展开，没选类型 / 没写说明按钮置灰、点了不发；
// 标了异常：红左条横幅（类型：说明 / 单位 · 姓名 · 时间），主按钮「解除异常」；客户看不到横幅；
// 证据未补齐：横幅（客户也看得到）；公司领导「更多」里出接受缺证；客户已完成的「更多 → 报差异」
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(res => setTimeout(res, 40));
const A = '山西立昂钢铁有限公司', SP = 'Φ14×9000';
async function open(who, role) {
  as(who); const me = (await api.main({ action: 'me' })).data.user;
  global.wx.setStorageSync('user_role', role);
  const calls = [];
  const pg = mkPage('pages/detail/index.js', { me: me, modal: o => { if (pg._ans !== undefined) o.success && o.success({ confirm: true, content: pg._ans }); }, alert() {},
    call: async (a, d) => { calls.push(a); as(who); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; } });
  pg._calls = calls;
  pg.onLoad({ cs: 'cs1' }); pg.onShow(); await flush(); await flush();
  return pg;
}
function seed(status, x) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-k', _openid: 'o-k', name: '李建军', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '仓储部' },
    { _id: 'u-g', _openid: 'o-g', name: '张客户', role: 'guest', status: 'active', phoneVerified: true, company: A, companyKey: A, companyRole: 'owner' }];
  S.customer_stock_jobs = [Object.assign({ _id: 'cs1', code: 'KH-RK-T', customerOpenid: 'o-g', _openid: 'o-g', companyKey: A, company: A, direction: 'in', status: status, exported: true, truck: '晋LA0446',
    rows: [{ spec: SP, pieces: 9, weight: 23.427 }], actualRows: [{ spec: SP, pieces: 9, weight: 23.427 }],
    wenxiBills: [{ ver: 1, current: true, bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], rows: [{ spec: SP, pieces: 9 }], by: '闻喜库', at: new Date() }], logs: [], rev: 2 }, x || {})];
  S.customer_stock_ledger = []; S.counters = []; S.oplogs = []; S.orders = []; S.plans = []; S.diff_cases = []; S.reqResults = [];
}
const keys = pg => (pg.data.csMoreList || []).map(x => x.key).join(',');

(async () => {
  console.log('\n【d284】客户存货详情 · C8 / F7 / F8 页面');

  console.log('\n一 · 库管待确认：更多 → 标为异常');
  seed('keeper_confirm');
  let pg = await open('o-k', 'keeper');
  ok(pg.data.csPri && pg.data.csPri.action === 'confirmCustStock' && keys(pg) === 'back,endrt,exc,manual' && pg.data.csMoreList[2].red, '主按钮确认入账；更多：退回补充、结束重拍、标为异常（红字）（' + keys(pg) + '）');
  pg.csMoreOpen(); pg.c8Pick({ currentTarget: { dataset: { i: pg.data.csMoreList.findIndex(x => x.key === 'exc') } } });   // 2026-09-27 T5④：按键找
  ok(pg.data.c8Open && pg.data.c8Key === 'exc' && pg.data.c8Types.length === 5 && pg.data.c8Btn === '标为异常', '点标为异常：就地展开，五类胶囊');
  pg.c8Submit(); await flush();
  ok(pg._calls.indexOf('markCustException') < 0, '没选类型、没写说明：点了不发');
  pg.c8PickType({ currentTarget: { dataset: { t: '件数差异' } } }); pg.onC8Why({ detail: { value: '实点 8 计划 9' } });
  pg.c8Submit(); await flush(); await flush(); await flush();
  ok(pg._calls.indexOf('markCustException') >= 0 && S.customer_stock_jobs[0].status === 'exception', '选了类型、写了说明：标上异常');
  pg = await open('o-k', 'keeper');
  ok(pg.data.cs.exc && /件数差异：实点 8 计划 9/.test(pg.data.cs.exc.t) && /仓储部 · 李建军/.test(pg.data.cs.exc.by), '异常横幅：类型：说明 / 单位 · 姓名（' + JSON.stringify(pg.data.cs.exc) + '）');
  ok(pg.data.csPri && pg.data.csPri.action === 'clearExc' && pg.data.csPri.label === '解除异常', '异常态主按钮「解除异常」');
  pg._ans = '核清了，是 9 件'; pg.csPrimary(); await flush(); await flush(); await flush();
  ok(S.customer_stock_jobs[0].status === 'keeper_confirm', '解除异常：回待库管确认');
  seed('exception', { prevState: 'keeper_confirm', excType: '件数差异', excNote: '内部判断', excBy: '李建军' });
  pg = await open('o-g', 'guest');
  ok(!pg.data.cs.exc && keys(pg) === 'manual', '客户看异常：没有横幅，更多里只有转人工');   // 2026-09-27 T5④ 规格 §4：客户在原单详情点转人工

  console.log('\n二 · 退回补充');
  seed('keeper_export');
  pg = await open('o-k', 'keeper');
  ok(keys(pg).split(',').indexOf('back') >= 0, '待库管导出：更多里有退回补充');
  pg.csMoreOpen(); pg.c8Pick({ currentTarget: { dataset: { i: pg.data.csMoreList.findIndex(x => x.key === 'back') } } });
  pg.c8PickType({ currentTarget: { dataset: { t: '资料缺失' } } }); pg.onC8Why({ detail: { value: '司机证件号不全' } });
  pg.c8Submit(); await flush(); await flush(); await flush();
  ok(S.customer_stock_jobs[0].status === 'rejected' && S.customer_stock_jobs[0].reviewNote === '资料缺失：司机证件号不全', '待库管导出退回：退给客户补资料');

  console.log('\n三 · 结束重拍 → 接受缺证');
  seed('keeper_confirm');
  pg = await open('o-k', 'keeper');
  pg.csMoreOpen(); pg.c8Pick({ currentTarget: { dataset: { i: pg.data.csMoreList.findIndex(x => x.key === 'endrt') } } });
  pg.onC8Why({ detail: { value: '车已走' } }); pg.c8Submit(); await flush(); await flush(); await flush();
  ok(S.customer_stock_jobs[0].gapPending === true, '库管结束重拍');
  pg = await open('o-k', 'keeper');
  ok(pg.data.cs.gap && pg.data.cs.gap.pending && keys(pg).indexOf('endrt') < 0, '证据未补齐 · 待接受横幅；结束重拍不再出');
  pg = await open('o-b', 'boss');
  ok(keys(pg).indexOf('gap') >= 0, '公司领导：更多里有接受缺证（' + keys(pg) + '）');
  pg.csMoreOpen(); pg.c8Pick({ currentTarget: { dataset: { i: pg.data.csMoreList.findIndex(x => x.key === 'gap') } } });
  pg.onC8Why({ detail: { value: '车已走，按现有证据' } }); pg.c8Submit(); await flush(); await flush(); await flush();
  ok(S.customer_stock_jobs[0].gapPending === false && S.customer_stock_jobs[0].evidenceGap === true, '接受缺证');
  pg = await open('o-g', 'guest');
  ok(pg.data.cs.gap && !pg.data.cs.gap.pending && !pg.data.cs.gap.why && !pg.data.cs.gap.acc, '客户看：证据未补齐横幅，没有内部原因和人名');

  console.log('\n四 · 客户报差异');
  seed('completed', { ledgered: true });
  pg = await open('o-g', 'guest');
  ok(keys(pg) === 'diff,manual', '客户已完成：更多里只有报差异、转人工');   // 2026-09-27 T5④：转人工同报差异一排
  pg.csMoreOpen();
  ok(pg.data.c8Open && !pg.data.c8Key, '只有一项也先出半屏（不是改库区）');
  pg.c8Pick({ currentTarget: { dataset: { i: 0 } } });
  pg.c8PickType({ currentTarget: { dataset: { t: '少' } } }); pg.c8Submit(); await flush();
  ok(!S.diff_cases.length, '没写差几件：不发');
  pg.onC8N({ detail: { value: '2' } }); pg.c8Submit(); await flush(); await flush(); await flush();
  ok(S.diff_cases.length === 1 && S.diff_cases[0].kind === '少' && S.diff_cases[0].spec === SP, '报差异：开一件（规格默认这单那一个）');

  console.log(bad ? '\n❌ d284 有 ' + bad + ' 处不对' : '\n✅ d284 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
