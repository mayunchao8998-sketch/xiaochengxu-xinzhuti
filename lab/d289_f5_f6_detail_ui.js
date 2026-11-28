// d289 · 2026-09-24 云会话代码：第 5 批 F5 / F6 页面（客户存货详情「更多」按时点、改单半屏、改单记录、被退回一行；库管处理改单、现场已停用、导出新版）实跑
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ex = load('cloudfunctions/export/index.js');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(res => setTimeout(res, 40));
const A = '山西测试甲钢铁有限公司', SP = 'Φ20×12';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
function seed(status, x) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('k', 'keeper', { orgUnit: '仓储部' }), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.customer_stock_jobs = [Object.assign({ _id: 'cs1', code: 'KH-CK-T', customerOpenid: 'o-g', _openid: 'o-g', companyKey: A, company: A, direction: 'out', status: status, truck: '晋测·A0001',
    rows: [{ spec: SP, pieces: 30, weight: 12 }], wenxiBills: [], logs: [], rev: 1 }, x || {})];
  S.customer_stock_ledger = [{ companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SP, pieces: 200, weight: 80 }];
  S.counters = []; S.oplogs = []; S.orders = []; S.plans = []; S.diff_cases = []; S.reqResults = [];
}
async function open(who, role) {
  as(who); const me = (await api.main({ action: 'me' })).data.user;
  global.wx.setStorageSync('user_role', role);
  const calls = [];
  const pg = mkPage('pages/detail/index.js', { me: me, modal: o => { if (pg._ans !== undefined) o.success && o.success({ confirm: true, content: pg._ans }); }, alert() {},
    call: async (a, d) => { calls.push(a); as(who); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; } });
  pg._calls = calls;
  global.wx.showActionSheet = o => { if (pg._sheet !== undefined) o.success && o.success({ tapIndex: pg._sheet }); };
  global.wx.cloud = Object.assign({}, global.wx.cloud, { callFunction: async o => { calls.push(o.name + ':' + ((o.data || {}).type || (o.data || {}).action)); as(who); return { result: o.name === 'export' ? await ex.main(o.data) : await api.main(o.data) }; },
    downloadFile: async () => ({ tempFilePath: '/tmp/x.xlsx' }) });
  global.wx.env = { USER_DATA_PATH: '/tmp' }; global.wx.downloadFile = o => { o.fail && o.fail({}); };   // 问768 起 xls.openFile 读 wx.env.USER_DATA_PATH，桩补上
  global.wx.openDocument = o => { o.success && o.success(); };
  pg.onLoad({ cs: 'cs1' }); pg.onShow(); await flush(); await flush();
  return pg;
}
const keys = pg => (pg.data.csMoreList || []).map(x => x.key).join(',');
const J = () => S.customer_stock_jobs[0];

(async () => {
  console.log('\n【d289】客户存货详情 · F5 / F6 页面');

  console.log('\n一 · 客户改单');
  seed('keeper_export');
  let pg = await open('o-g', 'guest');
  ok(keys(pg) === 'chg,cancel,manual' && pg.data.csMoreList[0].t === '改单' && pg.data.csMoreList[1].red, '未导出：更多里改单、撤单（红字）（' + keys(pg) + '）');
  pg.csMoreOpen(); pg.c8Pick({ currentTarget: { dataset: { i: 0 } } });
  ok(pg.data.c8Key === 'chg' && pg.data.c8Rows.length === 1 && pg.data.c8Rows[0].w === '12' && pg.data.c8Btn === '提交改单', '点改单：就地展开，按原单每行预填');
  pg.onC8Row({ currentTarget: { dataset: { i: 0, f: 'w' } }, detail: { value: '10' } }); pg.onC8Row({ currentTarget: { dataset: { i: 0, f: 'p' } }, detail: { value: '25' } });
  pg.c8Submit(); await flush();
  ok(pg._calls.indexOf('applyCustChange') < 0, '没写原因：点了不发');
  pg.onC8Why({ detail: { value: '少要点' } }); pg.c8Submit(); await flush(); await flush(); await flush();
  ok(J().changePending && J().versions.length === 2 && J().versions[1].rows[0].weight === 10, '写了原因：提交改单，追加第 2 版');
  pg = await open('o-g', 'guest');
  ok(pg.data.cs.vers.length === 1 && pg.data.cs.vers[0].who === '客户' && pg.data.cs.vers[0].st === '等处理' && pg.data.cs.vers[0].d.indexOf('第 1 行 吨 12 → 10') >= 0, '改单记录：第 2 版 · 客户 · 第 1 行 吨 12 → 10 · 等处理（' + JSON.stringify(pg.data.cs.vers[0]) + '）');

  console.log('\n二 · 库管退回 → 客户看被退回');
  pg = await open('o-k', 'keeper');
  ok(pg.data.csPri && pg.data.csPri.action === 'chgReview' && pg.data.csPri.label === '处理改单', '库管主按钮「处理改单」');
  pg._sheet = 1; pg._ans = '这车已排好了'; pg.csPrimary(); await flush(); await flush(); await flush();
  ok(!J().changePending && J().changeReturned && J().rows[0].weight === 12, '退回：写了原因，原单不变');
  pg = await open('o-g', 'guest');
  ok(pg.data.cs.ret === '改单被退回：这车已排好了' && pg.data.cs.vers[0].st === '已退回', '客户看：「改单被退回：这车已排好了」，记录标已退回');

  console.log('\n三 · 已导出：申请变更 → 同意 → 现场已停用 → 导出新版');
  seed('wenxi_pending', { exported: true, noticeGenerated: true, noticeFileID: 'cloud://n1', notices: [{ ver: 1, status: 'active', fileID: 'cloud://n1' }] });
  pg = await open('o-g', 'guest');
  ok(keys(pg) === 'chg,ccl,manual' && pg.data.csMoreList[0].t === '申请变更', '已导出现场没动：申请变更、申请取消，没有撤单（' + keys(pg) + '）');
  pg.csMoreOpen(); pg.c8Pick({ currentTarget: { dataset: { i: 0 } } });
  pg.onC8Row({ currentTarget: { dataset: { i: 0, f: 'w' } }, detail: { value: '10' } }); pg.onC8Why({ detail: { value: '少要点' } });
  pg.c8Submit(); await flush(); await flush(); await flush();
  ok(J().changePending && J().changePending.kind === 'request', '申请变更发了');
  pg = await open('o-k', 'keeper');
  ok(pg.data.csPri.label === '处理变更', '库管主按钮「处理变更」');
  pg._sheet = 0; pg.csPrimary(); await flush(); await flush(); await flush();
  pg = await open('o-k', 'keeper');
  ok(J().notices[0].status === 'voiding' && pg.data.cs.ntc && pg.data.cs.ntc.t === '通知单第 1 版' && pg.data.cs.ntc.st === '作废中\u3000等现场停用' && pg.data.csPri.action === 'stopNotice', '同意：版本条「通知单第 1 版」+「作废中　等现场停用」（问113-A 起全角空格分隔），主按钮现场已停用');
  pg._sheet = 0; pg._ans = '闻喜库 · 赵刚'; pg.csPrimary(); await flush(); await flush(); await flush();
  ok(J().notices[0].status === 'void' && J().notices[0].stopHow === '电话' && J().notices[0].stopWho === '闻喜库 · 赵刚', '现场已停用：选方式、写通知了谁');
  pg = await open('o-k', 'keeper');
  ok(pg.data.cs.ntc.st === '现场已停用' && pg.data.cs.ntc.how === '电话\u3000闻喜库 · 赵刚' && pg.data.csPri.action === 'noticeV2' && pg.data.csPri.label === '导出新版通知单', '版本条带方式和通知了谁；主按钮导出新版通知单');
  pg.csPrimary(); for (let i = 0; i < 6; i++) await flush();
  ok(J().notices[1] && J().notices[1].ver === 2 && J().notices[1].status === 'active' && J().noticeVer === 2 && pg._calls.indexOf('export:custstocknotice') >= 0, '导出新版：先生成给他看，再转闻喜库（第 2 版 active）');
  pg = await open('o-g', 'guest');
  ok(pg.data.cs.ntc && pg.data.cs.ntc.t === '通知单第 2 版' && !pg.data.cs.ntc.how, '客户看：通知单第 2 版（没有内部的方式、通知了谁）');

  console.log('\n四 · 闻喜库页面（冻结页已批例外：锁定行只文字、弹层打不开）');
  seed('wenxi_pending', { exported: true, exportTime: new Date(), notices: [{ ver: 1, status: 'voiding' }] });
  S.users.push(U('w', 'wenxi'));
  const H = { call: async (a, d) => { as('o-w'); const r = await api.main(Object.assign({ action: a }, d || {})); if (!r.ok) throw new Error(r.msg); return r.data; }, askNotice: async () => true, alert: () => {} };
  const wp = mkPage('pages/wxtask/index.js', H);
  wp.getTabBar = () => ({ loadTodo() {}, refresh() {}, setData() {} });
  wp.onLoad && wp.onLoad({}); await new Promise(r => wp.load(r));
  const t = (wp.data.pending || [])[0] || {};
  ok(t.stopped === true && t.lockText === '本车已停用，等库管新通知单' && !(wp.data.done || []).length, '停用的车留在「待上传」，带锁定行文字');
  wp.openTruck({ currentTarget: { dataset: { oid: 'cs_cs1', truck: '晋测·A0001' } } }); await flush();
  ok(!wp.data.cur, '点这一车：上传弹层打不开');

  console.log(bad ? '\n❌ d289 有 ' + bad + ' 处不对' : '\n✅ d289 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
