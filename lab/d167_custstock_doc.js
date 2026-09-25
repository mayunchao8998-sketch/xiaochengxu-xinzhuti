// d167 · 详情页第五类：客户存货（2026-09-23 待办 3.3，规格-统一详情页模板 §八「客户存货」）
// 客户可见（本公司、白名单）；驳回原因在 ② 第二行；主按钮取自权限表（领导批准 / 驳回在「更多」必填原因、库管就地导出通知单 / 确认入账）；
// 客户「改了重提」回存货页填回表单；下一步是下一环。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const flush = () => new Promise(res => setTimeout(res, 40));
async function open(who, role, q, stubs) {
  as(who); const me = (await api.main({ action: 'me' })).data.user;
  global.wx.setStorageSync('user_role', role);
  const modals = [], navs = [];
  global.wx.navigateTo = o => navs.push(o.url);
  const pg = mkPage('pages/detail/index.js', Object.assign({ me: me, modal: o => modals.push(o), alert: (t, e) => modals.push({ alert: t, e: e && e.message }),
    call: async (a, d) => { as(who); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; } }, stubs || {}));
  pg.onLoad(q); pg.onShow(); await flush(); await flush();
  pg._modals = modals; pg._navs = navs;
  return pg;
}

(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-w', _openid: 'o-w', name: '承岳库房', role: 'wenxi', status: 'active', phoneVerified: true },
    { _id: 'u-g', _openid: 'o-g', name: '张客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司', companyRole: 'owner' },
    { _id: 'u-g2', _openid: 'o-g2', name: '李别家', role: 'guest', status: 'active', phoneVerified: true, company: '运城别家建材有限公司', companyKey: '运城别家建材有限公司', companyRole: 'owner' }
  ];
  S.customer_stock_jobs = []; S.customer_stock_ledger = []; S.counters = []; S.oplogs = []; S.orders = []; S.plans = [];
  console.log('\n【d167】客户存货详情（第五类）');
  await call('o-g', { action: 'submitCustStock', direction: 'in', truck: '晋LA0446', driver: '袁艳', rows: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427 }] });
  const J = () => S.customer_stock_jobs[0];

  console.log('\n① 客户看：本公司、白名单、别家拒');
  let r = await call('o-g2', { action: 'qCustStockDoc', id: J()._id });
  ok(!r.ok, '别家公司客户：拒（' + (r.msg || '') + '）');
  r = await call('o-w', { action: 'qCustStockDoc', id: J()._id });
  ok(!r.ok, '闻喜库：拒（活在提货任务页）');
  let pg = await open('o-g', 'guest', { cs: J()._id });
  ok(pg.data.cs && pg.data.cs.code === J().code && pg.data.cs.dirText === '入库' && pg.data.cs.w === '23.427', '① 客户存货入库 · 申请号 · 23.427 吨');
  ok(pg.data.stRow.label === '待审批' && pg.data.stRow.wait === '等 领导' && pg.data.stRow.line2 === '下一步：库管导出通知单', '② 待审批 · 等 领导；下一步是下一环');
  ok(pg.data.chain.length === 5 && pg.data.chain[1].s === 'now', '③ 进度卡在「领导审批」');
  ok(!pg.data.csPri, '客户：没有主按钮');

  console.log('\n② 领导：批准为主按钮，驳回在「更多」必填原因');
  pg = await open('o-b', 'boss', { cs: J()._id });
  ok(pg.data.csPri && pg.data.csPri.label === '批准入库', '主按钮「批准入库」（权限表 reviewCustStock）');
  pg.csRejOpen(); pg.csReject(); await flush();
  ok(J().status === 'pending_approval', '原因空：点不动');
  pg.onCsRejWhy({ detail: { value: '车号和磅单对不上' } }); pg.csReject(); await flush(); await flush();
  ok(J().status === 'rejected' && J().reviewNote === '车号和磅单对不上' && !pg.data.csRejOpen, '写了原因：驳回、半屏收起、留在本页');

  console.log('\n③ 客户：驳回原因在 ② 第二行，「改了重提」回存货页');
  pg = await open('o-g', 'guest', { cs: J()._id });
  ok(pg.data.stRow.line2 === '驳回原因：车号和磅单对不上', '② 第二行：驳回原因');
  ok(pg.data.csPri && pg.data.csPri.action === 'redo', '主按钮「改了重提」');
  pg.csPrimary();
  ok(pg._navs[0] === '/pages/custstock/index?redo=' + J()._id, '点了回存货页（带单号，那边填回表单）');
  const cp = mkPage('pages/custstock/index.js', { call: async (a, d) => { as('o-g'); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; }, alert() {} });
  global.wx.setStorageSync('user_role', 'guest'); global.wx.pageScrollTo = () => {};
  cp.onLoad({ redo: J()._id }); cp.onShow(); await flush(); await flush(); await flush();
  ok(cp.data.redoOf === J()._id && cp.data.truck === '晋LA0446', '存货页：自动填回表单（改了重提）');
  cp.setData({ truck: '晋LA0447' }); cp.submit(); await flush(); cp.confirmSummary(); await flush(); await flush();   // 2026-09-24 第 7 批 F3：提交先出核对摘要，「确认提交」才发
  const J2 = S.customer_stock_jobs[1];
  ok(J2 && J().redoneCode === J2.code && require('../miniprogram/utils/state12.js').of('custstock', J()).role === '' && J2.redoOf === J()._id,   /* 2026-09-24 C7 4-3 对齐：不再写 currentRole，旧单等谁按 state12（redoneCode → 没人等） */ '重提：新单 ' + (J2 && J2.code) + '，旧单不再等客户');

  console.log('\n④ 库管：就地导出通知单 → 确认入账');
  await call('o-b', { action: 'reviewCustStock', id: J2._id, pass: true });
  // export 云函数的桩：同真函数，生成通知单时在 job 上记 noticeGenerated / noticeFileID（服务端 exportCustStock 认这个）
  global.wx.cloud.callFunction = async o => { const j = S.customer_stock_jobs.find(x => x._id === o.data.jobId); Object.assign(j, { noticeGenerated: true, noticeFileID: 'cloud://n.xlsx', rev: Number(j.rev || 0) + 1 }); return { result: { ok: true, fileID: 'cloud://n.xlsx', fileName: 'n.xlsx', rev: j.rev } }; };   // 2026-09-25 审核 5f F6：同真 export——生成加 rev、回新 rev
  global.wx.cloud.downloadFile = async () => ({ tempFilePath: '/tmp/n.xlsx' });
  global.wx.openDocument = o => o.success && o.success();
  pg = await open('o-k', 'keeper', { cs: J2._id });
  ok(pg.data.csPri && pg.data.csPri.label === '导出入库通知单', '主按钮「导出入库通知单」');
  pg.csPrimary(); await flush(); await flush(); await flush();
ok(J2.status === 'wenxi_pending', '就地导出后：服务端到了待闻喜库核实');
  // 闻喜库现场核实在 wxtask 页办（冻结，不在本演练）：直接把单推到待库管确认
  Object.assign(J2, { status: 'keeper_confirm', currentRole: 'keeper', actualRows: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427 }] });
  pg = await open('o-k', 'keeper', { cs: J2._id });
  ok(pg.data.csPri && pg.data.csPri.label === '确认入账', '主按钮「确认入账」');
  // 2026-09-23 待办 5.4：入库确认时填库区（可编辑弹窗）
  global.wx.showModal = o => o.success && o.success({ confirm: true, content: 'A 区 3 排' });
  pg.csPrimary(); await flush(); await flush();
  ok(J2.status === 'completed' && pg._navs.length === 0, '确认后：已完成，留在本页');
  ok(J2.zone === 'A 区 3 排' && S.customer_stock_ledger.some(l => l.jobId === J2._id && l.zone === 'A 区 3 排'), '5.4：库区落到业务和台账每一行');
  const gz = await call('o-g', { action: 'qCustStockDoc', id: J2._id });
  ok(gz.ok && gz.data.job.zone === 'A 区 3 排', '5.4：客户看得到自己的货放在哪个库区');

  console.log('\n⑥ 返修 K1：确认出库时余额不够——照实入账、提示、知会领导（§12.y 事后只能记）');
  S.customer_stock_jobs.push({ _id: 'cso', code: 'KC-OUT-1', direction: 'out', status: 'keeper_confirm', currentRole: 'keeper', customerOpenid: 'o-g', customerName: '张客户',
    company: '山西立昂钢铁有限公司', truck: '晋LA0446', rows: [{ spec: 'Φ14×9000', pieces: 20, weight: 50 }], actualRows: [{ spec: 'Φ14×9000', pieces: 20, weight: 50 }], logs: [], createTime: new Date() });
  S.__sent = [];
  r = await call('o-k', { action: 'confirmCustStock', id: 'cso' });
  const JO = S.customer_stock_jobs.find(x => x._id === 'cso');
  ok(r.ok && JO.status === 'completed' && JO.ledgered === true, '余额只有 23.427 吨、现场出了 50 吨：照实入账（不拦）');
  ok(JO.overdrawW === 26.573, '单上记超出 26.573 吨');
  const sentTo = (S.__sent || []).map(x => x.arg && x.arg.touser);
  ok(sentTo.indexOf('o-b') >= 0, '事后知会领导（订阅消息发给领导）');
  pg = await open('o-k', 'keeper', { cs: 'cso' });
  ok(pg.data.cs.over === '26.573', '详情页 ④ 琥珀提示「超出可用存货 26.573 吨」');
  const gl = await call('o-g', { action: 'custStockList' });
  ok(!JSON.stringify(gl.data).includes('overdrawW'), '客户那边白名单不带超出标记');
  r = await call('o-g', { action: 'submitCustStock', direction: 'out', truck: '晋A2', rows: [{ spec: 'Φ14×9000', pieces: 1, weight: 5 }] });
  ok(!r.ok, '事前那道照旧：余额已负，再提出库申请被拦（' + (r.msg || '') + '）');

  console.log('\n⑦ 5.4 返修：库区不拦入账；没填显示「未填库区」；库管「更多」里改库区（改业务单 + 台账追加「库区更正」，原行不动）');
  S.customer_stock_jobs.push({ _id: 'csz', code: 'KC-IN-Z', direction: 'in', status: 'keeper_confirm', currentRole: 'keeper', customerOpenid: 'o-g', customerName: '张客户',
    company: '山西立昂钢铁有限公司', truck: '晋LA0447', rows: [{ spec: 'Φ16×9000', pieces: 5, weight: 10 }], actualRows: [{ spec: 'Φ16×9000', pieces: 5, weight: 10 }], logs: [], createTime: new Date() });
  const JZ = () => S.customer_stock_jobs.find(x => x._id === 'csz');
  pg = await open('o-k', 'keeper', { cs: 'csz' });
  global.wx.showModal = o => o.success && o.success({ confirm: true, content: '' });   // 库区空着点确认
  pg.csPrimary(); await flush(); await flush();
  ok(JZ().status === 'completed' && JZ().ledgered === true && !JZ().zone, '★ 库区没填也能入账（到货是已发生的事，不拦）');
  pg = await open('o-k', 'keeper', { cs: 'csz' });
  const DW = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'detail', 'index.wxml'), 'utf8');
  ok(pg.data.cs.zone === '' && /\{\{cs\.zone \|\| '未填库区'\}\}/.test(DW) && /未填库区/.test(fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'custstock', 'index.wxml'), 'utf8')), '详情和存货列表显示「未填库区」');
  ok(!pg.data.csPri && pg.data.csFix === true, '库管打开已入账的入库：钉底栏「更多 ···」（改库区，取自权限表 fixCustZone）');
  const ledBefore = JSON.stringify(S.customer_stock_ledger.filter(l => l.jobId === 'csz'));
  global.wx.showActionSheet = o => o.success && o.success({ tapIndex: 0 });
  pg = await open('o-k', 'keeper', { cs: 'csz' }, { modal: o => o.success && o.success({ confirm: true, content: 'C 区 1 排' }) });
  pg.okSign = t2 => { pg._ok = t2; };
  pg.csMore(); await flush(); await flush();
  const led = S.customer_stock_ledger.filter(l => l.jobId === 'csz');
  ok(JZ().zone === 'C 区 1 排' && (JZ().logs || []).some(l => /库区更正/.test(l.act || '') && /未填 → C 区 1 排/.test(l.note || '')), '业务单库区改成「C 区 1 排」，记录写「库区更正 未填 → C 区 1 排」');
  ok(JSON.stringify(led.filter(l => l.kind !== 'zoneFix')) === ledBefore && led.filter(l => l.kind === 'zoneFix').length === 1 && led.find(l => l.kind === 'zoneFix').zone === 'C 区 1 排', '台账：原来那几行一个字不动，追加一条「库区更正」留痕行');
  as('o-k'); r = await api.main({ action: 'qCustHeld' });
  ok(r.ok && r.data.bySpec.every(x => x.spec) && Math.abs(r.data.bySpec.find(x => x.spec === 'Φ16×9000').weight - 10) < 0.001, '留痕行不进余额（仓库占用 Φ16 还是 10 吨，没有空规格行）');
  r = await call('o-k', { action: 'fixCustZone', id: 'cso', zone: 'D 区' });
  ok(!r.ok, '出库业务不能改库区：' + r.msg);
  r = await call('o-g', { action: 'fixCustZone', id: 'csz', zone: 'D 区' });
  ok(!r.ok, '客户不能改：' + r.msg);
  r = await call('o-b', { action: 'fixCustZone', id: 'csz', zone: 'D 区' });
  ok(!r.ok, '领导不能改（库管的活）：' + r.msg);

  {
    const DWX = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'detail', 'index.wxss'), 'utf8');
    const CW = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'custstock', 'index.wxml'), 'utf8');
    const CS = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'custstock', 'index.wxss'), 'utf8');
    ok(/'vpend'\}\}">\{\{cs\.zone \|\| '未填库区'\}\}/.test(DW) && /\.vpend\{ color:var\(--warnfg\); \}/.test(DWX), '渲染复核 R2-1：「未填库区」琥珀字、不带下划线（不用红色 .vwarn）');
    ok(/item\.status === 'completed'[^}]*\? 'done'/.test(CW) && /\.state\.done\{color:var\(--gray\)\}/.test(CS), '渲染复核 R2-2：列表「已完成 / 已驳回 / 已取消」灰字，琥珀只给等人动手的');
  }

  console.log('\n⑧ 审核插队：客户进「我的存货」不被全局闸弹回，看不到别家');
  {
    const APP = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'app.js'), 'utf8');
    const sub = (APP.match(/var GUEST_SUB = \[([^\]]*)\]/) || ['', ''])[1];
    const R = require(path.join(__dirname, '..', 'miniprogram', 'utils', 'role.js'));
    const allow = R.tabsOf('guest').map(x => x.path.replace(/^\//, ''));
    const route = 'pages/custstock/index';
    // 全局闸判据原样：客户，页面既不在自己页签、也不在 GUEST_SUB → reLaunch 回现货
    const bounced = allow.indexOf(route) < 0 && sub.indexOf("'" + route + "'") < 0;
    ok(!bounced, '★ 客户从现货页点「我的存货」进 custstock：全局闸不再弹回（GUEST_SUB 有它）');
    const CJ = require('./pagesrc').readPageSrc('pages/customer/index.js');
    ok(/navigateTo', '\/pages\/custstock\/index'/.test(CJ), '入口是现货页 navigateTo（不是页签）');
    let rr = await call('o-g2', { action: 'custStockList' });
    ok(rr.ok && rr.data.jobs.every(j => j.company !== '山西立昂钢铁有限公司'), '别家客户 custStockList：只有自己公司的（看不到立昂的）');
    rr = await call('o-g2', { action: 'qCustStockDoc', id: S.customer_stock_jobs[0]._id });
    ok(!rr.ok, '别家客户查立昂的单：拒（' + rr.msg + '）');
  }

  console.log('\n⑤ 列表入口');
  const W = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'custstock', 'index.wxml'), 'utf8');
  ok(/class="fulldoc"[^>]*catchtap="openFullDoc">查看完整单据 ›/.test(W), '存货页卡片最底「查看完整单据 ›」');

  console.log(bad ? ('\n❌ d167 有 ' + bad + ' 处不对') : '\n✅ d167 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
