// d3370 · 2026-10-19 问088 L419 往来摘要／L424 跟进话术／L409 合同偏离项
// d3272（模板）
// L407-1 草稿：已结算、未开票的自营出库单按客户分组，预勾=每客户吨数最多规格的行；吨数、金额服务端现算
// L407-2 提交：勾选确认才记一张开票申请（inv_apply，编号 KP-月日-序号），按客户拆单；不动单据、不标已开票
// L407-3 隔离：业务经理只看本人名下；已在申请里的单不重复出；金额以服务端为准
const L = require('./lib_d313x');
const { ok } = L;
const MUTS = {
  verifyQty: ['cloudfunctions/api/f088g.js', "return ns.some(function (n) { return Math.abs(n - v) < 0.0005; });", "return true;"],
  verifyPrice: ['cloudfunctions/api/f088g.js', "return ns.some(function (n) { return Math.abs(n - v) < 0.005; });", "return true;"],
  comma: ['cloudfunctions/api/f088g.js', "replace(/(\\d),(?=\\d{3})/g, '$1')", "replace(/(\\d),(?=\\d{3})/g, '$1$1')"],
  cost: ['cloudfunctions/api/f088g.js', "const COST_WORDS = /进价|采购价|成本|毛利|指导价|价差/;", "const COST_WORDS = /^$/;"],
  nums: ['cloudfunctions/api/f088g.js', "return nums(bare).every(function (n) { return ok.some(function (o) { return Math.abs(o - n) < 0.0005; }); });", "return true;"],
  book: ['cloudfunctions/api/index.js', "const mine = rows.filter(function (o) { return String(o.stockOwner || '') === book; }).filter(", "const mine = rows.filter(function (o) { return true; }).filter("],
  scope: ['cloudfunctions/api/index.js', "filter(function (o) { return !salesScope(me) || ownsSales(me, o); }).filter(function (o) { return inUnit(me, o); });\n  const out = F88G.follow(", "filter(function (o) { return true; }).filter(function (o) { return inUnit(me, o); });\n  const out = F88G.follow("],
  roleGate: ['cloudfunctions/api/index.js', "if (['sales', 'boss', 'admin'].indexOf(me.role) < 0) return { err: fail('无权查看') };", ""],
  readGate: ['cloudfunctions/api/index.js', "if (!p || !canReadPlan(me, p)) return { err: fail(NOPE_MSG || '无权限或不存在') };", "if (!p) return { err: fail('不存在') };"],
  payTest: ['cloudfunctions/api/f088g.js', "test: function (s) { return /先款后货|先款/.test(s); }", "test: function (s) { return true; }"],
  absent: ['cloudfunctions/api/f088g.js', "got: got || '未约定', dev: !got || !t.test(got)", "got: got || '未约定', dev: !t.test(got) && !!got"],
  pending: ['cloudfunctions/api/f088g.js', "state: 'pending', dev: null", "state: 'done', dev: 0"],
  guest: ['miniprogram/pages/detail/index.wxml', '<pg-digest wx:if="{{!fGuest}}"', '<pg-digest'],
  liteDg: ['miniprogram/pages/detail/digest/index.wxss', '.dg.lite{', '.dg.litex{'],
  liteCust: ['miniprogram/pages/f088g/cust/index.wxss', '.lite .cbtn{', '.litex .cbtn{'],
  checkedTag: ['miniprogram/pages/f088g/cust/index.wxml', 'wx:if="{{f.checked}}">已自检', '>已自检'],
  copyGate: ['miniprogram/pages/f088g/cust/index.js', "if (!f || !f.checked) return;", "if (!f) return;"]
};
L.mutate(MUTS);
const path = require('path'), vm = require('vm'), Module = require('module');
const { setClock } = require('./fixclock');
const { S, as } = require('./load');
const stub = require('wx-server-sdk');
const API = 'cloudfunctions/api/index.js';
function loadInner() {
  const file = path.join(L.ROOT, API);
  const m = new Module(file, null); m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file)).concat([__dirname + '/node_modules', __dirname + '/vendor/node_modules']);
  const req = id => { if (id === 'wx-server-sdk') return stub; try { return m.require(id); } catch (e) { if (/^[a-z@]/.test(id)) return {}; throw e; } };
  req.resolve = id => Module._resolveFilename(id, m);
  vm.runInThisContext(Module.wrap(L.src(API), { filename: file }), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
  return m.exports;
}
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const od = (id, party, spec, w, price, x) => Object.assign({ _id: id, code: 'FAKE-' + id, date: '2026-10-12', mode: 'out', party: party, customerName: party, salesOpenid: 'o-s', items: [{ spec: spec, weight: w, salePrice: price }] }, x || {});
const CL = { pay: '先款后货，款到发货', penalty: '逾期按日计违约金，每日万分之五', accept: '到货 3 日内书面异议' };
function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = [];
  S.users = [U('s', 'sales'), U('s2', 'sales'), U('a', 'admin'), U('k', 'keeper'), U('g', 'guest'), U('c', 'sales', { orgUnit: '集采分公司' })];
  S.orders = [
    od('A1', 'FAKE_甲', 'FAKE螺纹A', 20, 4000), od('A2', 'FAKE_甲', 'FAKE螺纹A', 16, 3900, { date: '2026-09-20' }), od('A3', 'FAKE_甲', 'FAKE盘螺B', 8, 4300, { date: '2026-08-01' }),
    od('X3', 'FAKE_甲', 'FAKE螺纹A', 99, 1, { voided: true, date: '2026-10-13' }),
    od('O1', 'FAKE_甲', 'FAKE螺纹A', 77, 3000, { salesOpenid: 'o-s2', date: '2026-10-14' }),
    od('B1', 'FAKE_甲', 'FAKE螺纹A', 55, 3500, { salesOpenid: 'o-s', stockOwner: '集采分公司', date: '2026-10-11' }),
    od('B2', 'FAKE_甲', 'FAKE螺纹A', 33, 3600, { salesOpenid: 'o-c', stockOwner: '集采分公司', date: '2026-10-10' }),
    od('B3', 'FAKE_甲', 'FAKE螺纹A', 11, 3700, { salesOpenid: 'o-c', date: '2026-10-09' })
  ];
  S.plans = [
    { _id: 'P1', schemeCode: 'JH-1012-03', status: 'approved', salesOpenid: 'o-s', customerName: 'FAKE_甲', totalWeight: 40, planDate: '2026-10-20', rows: [{ spec: 'FAKE螺纹A', weight: 40, salePrice: 4000 }], contract: { name: '购销合同.pdf', clauses: { pay: '货到 30 日付款', penalty: '', accept: '到货 7 日内书面异议' } } },
    { _id: 'P2', schemeCode: 'JH-1012-04', status: 'pending_approval', salesOpenid: 'o-s', customerName: 'FAKE_甲', totalWeight: 10, planDate: '2026-10-21', rows: [{ spec: 'FAKE螺纹A', weight: 10, salePrice: 4000 }], contract: { name: '新合同.pdf' } },
    { _id: 'P3', schemeCode: 'JH-1012-05', status: 'approved', salesOpenid: 'o-s', customerName: 'FAKE_甲', totalWeight: 10, planDate: '2026-10-21', rows: [{ spec: 'FAKE螺纹A', weight: 10 }], contract: { name: '好合同.pdf', clauses: CL } },
    { _id: 'P4', schemeCode: 'JH-1012-06', status: 'approved', salesOpenid: 'o-s2', customerName: 'FAKE_乙', totalWeight: 5, planDate: '2026-10-21', rows: [{ spec: 'A', weight: 5, salePrice: 1 }] }
  ];
  S.switches = [{ _id: 'entry' }]; S.reqResults = []; S.oplogs = []; S.counters = [];
}
(async () => {
  console.log('\n【d3370】问088 L419／L424／L409');
  setClock('2026-10-19T10:00:00+08:00');
  const api = loadInner();
  const call = (who, ev) => { as(who); return api.main(ev); };
  const F = require('../cloudfunctions/api/f088g.js');

  console.log('\n① L419 往来摘要：数回查原文，待谁办');
  reset();
  const r = await call('o-s', { action: 'qPlanDigest', id: 'P1' });
  const d = (r && r.ok && r.data.digest) || { facts: [], todo: [] };
  ok(d.facts.map(f => f.key + ':' + f.value).join() === 'qty:40.000,price:4,000.00,date:10-20', 'L419-1 定了什么：数量 40.000 吨、单价 4,000.00 元、提货 10-20，' + d.facts.map(f => f.value));
  ok(d.facts.every(f => f.ok === true && /40\.000 吨/.test(f.src.text) && f.src.no === 'JH-1012-03'), 'L419-2 每个数都带出处原文并回查一致');
  ok(d.todo.map(t => t.who + t.act).join() === '财务确认回款,库管排车', 'L419-1 待谁办：财务确认回款、库管排车');
  const r2 = await call('o-s', { action: 'qPlanDigest', id: 'P2' });
  ok(r2.ok && r2.data.digest.todo.map(t => t.who + t.act).join() === '领导审批', 'L419-1 待审批计划：领导审批');
  ok(F.verify('qty', 40, '要 39 吨') === false && F.verify('price', 4000, '4,000.00 元') === true && F.verify('price', 4000, '3,990.00 元') === false && F.verify('date', 20, '20 号提') && !F.verify('date', 21, '20 号提'), 'L419-2 回查：不一致就判不一致（吨、价、日），千分位价能认');
  const r3 = await call('o-s2', { action: 'qPlanDigest', id: 'P1' });
  ok(r3 && r3.ok === false, 'L419-3 别的业务经理拿别人名下计划号：拒');
  ok((await call('o-g', { action: 'qPlanDigest', id: 'P1' })).ok === false && (await call('o-k', { action: 'qPlanDigest', id: 'P1' })).ok === false, 'L419-3 客户、库管不能要摘要');
  ok((await call('o-a', { action: 'qPlanDigest', id: 'P4' })).ok === true, 'L419-3 运维可看');

  console.log('\n② L424 跟进话术：成交事实、不带进价、自检');
  const f = await call('o-s', { action: 'qCustFollow', party: 'FAKE_甲' });
  const fo = (f && f.ok && f.data.follow) || {};
  ok(fo.head && fo.head.tons3m === '44.000' && fo.head.n3m === 3 && fo.head.date === '10-12' && fo.head.spec === 'FAKE螺纹A', 'L424-1 近三月 44.000 吨、3 笔、上次 10-12、常买规格（作废单、别人的单不算），' + JSON.stringify(fo.head));
  ok(fo.cells && fo.cells.price === '4,000.00' && fo.cells.qty === '20.000' && fo.cells.date === '10-12', 'L424-2 上次价 4,000.00、上次数量 20.000');
  ok(/^FAKE_甲您好，您上次 10 月 12 日拿的FAKE螺纹A，按 4,000.00 元\/吨拿了 20.000 吨/.test(fo.text || '') && fo.checked === true, 'L424-2 草稿文照图句式、已自检：' + fo.text);
  const f1 = await call('o-s', { action: 'qCustFollow', party: 'FAKE_甲', variant: 1 });
  ok(f1.ok && f1.data.follow.text !== fo.text && f1.data.follow.checked === true, 'L424-2 换一版出另一句且自检过');
  ok(!F.COST_WORDS.test(fo.text) && !/进价|采购价|毛利|成本/.test(JSON.stringify(f.data)), 'L424 下发内容不含进价类字眼');
  ok(F.selfCheck('您好，进价 3897 元', F.followFacts([od('Z', 'x', 'S', 1, 1)], new Date('2026-10-19'))) === false, 'L424 自检：带进价字眼不过');
  ok(F.selfCheck('您好，毛利不错', F.followFacts(S.orders.slice(0, 1), new Date('2026-10-19'))) === false && F.selfCheck('您好，采购价不错', F.followFacts(S.orders.slice(0, 1), new Date('2026-10-19'))) === false, 'L424 自检：只带进价类字眼（无数字）也不过');
  ok(F.selfCheck(fo.text.replace('20.000', '21.000'), F.followFacts(S.orders.slice(0, 1), new Date('2026-10-19'))) === false, 'L424 自检：文中数对不上事实不过');
  const f2 = await call('o-s2', { action: 'qCustFollow', party: 'FAKE_甲' });
  ok(f2.ok && f2.data.follow.head.tons3m === '77.000', 'L424-3 业务经理只算本人名下（另一人只见自己的 77 吨）');
  // 问1203-16：账本边界——自营账的人不混算集采单（o-s 名下的集采单 B1 55 吨不进 44.000），集采账的人只算集采单（33 吨，不含自营 B3 11 吨）
  const fc = await call('o-c', { action: 'qCustFollow', party: 'FAKE_甲' });
  ok(fc.ok && fc.data.follow && fc.data.follow.head.tons3m === '33.000' && fc.data.follow.head.n3m === 1, '问1203-16 集采账业务经理只见集采账成交（33.000 吨、1 笔），' + JSON.stringify(fc.ok && fc.data.follow && fc.data.follow.head));
  ok((await call('o-g', { action: 'qCustFollow', party: 'FAKE_甲' })).ok === false && (await call('o-k', { action: 'qCustFollow', party: 'FAKE_甲' })).ok === false, 'L424-3 客户、库管不能要话术');
  ok((await call('o-s', { action: 'qCustFollow', party: 'FAKE_无人' })).data.follow === null, 'L424 没成交史：不出草稿');

  console.log('\n③ L409 合同偏离项：只标不改');
  const c1 = (await call('o-s', { action: 'qContractCheck', id: 'P1' })).data.contract;
  ok(c1.state === 'done' && c1.dev === 3 && c1.rows.map(x => x.title + ':' + x.got).join() === '付款条款:货到 30 日付款,违约责任:未约定,验收期限:到货 7 日内书面异议', 'L409-3 三条全偏离：货到 30 日付款／未约定／7 日内');
  const c2 = (await call('o-s', { action: 'qContractCheck', id: 'P2' })).data.contract;
  ok(c2.state === 'pending' && c2.rows.length === 0 && c2.dev === null, 'L409-2 只有文件没条款：对照中，偏离项、一致项显示「—」');
  const c3 = (await call('o-s', { action: 'qContractCheck', id: 'P3' })).data.contract;
  ok(c3.dev === 0 && c3.same === 3 && c3.rows.every(x => !x.dev), 'L409-3 条款齐：0 偏离');
  ok((await call('o-s', { action: 'qContractCheck', id: 'P4' })).ok === false && (await call('o-g', { action: 'qContractCheck', id: 'P1' })).ok === false, 'L409 别人名下、客户都拒');
  ok((await call('o-s', { action: 'qContractCheck', id: 'P4' })).ok === false && (await call('o-a', { action: 'qContractCheck', id: 'P4' })).data.contract === null, 'L409 无合同：不出入口');
  ok(JSON.stringify(S.plans.find(p => p._id === 'P1').contract.clauses) === JSON.stringify({ pay: '货到 30 日付款', penalty: '', accept: '到货 7 日内书面异议' }), 'L409-3 只标不改：合同条款一字没动');

  console.log('\n④ 静态：入口、分包、降级、界面规矩');
  const aj = JSON.parse(L.src('miniprogram/app.json'));
  const sp = aj.subpackages.find(x => x.root === 'pages/f088g');
  ok(sp && sp.pages.join() === 'cust/index,contract/index,talk/index', '页面进 f088g 分包');
  const dw = L.src('miniprogram/pages/detail/index.wxml'), dj = L.src('miniprogram/pages/detail/index.js');
  ok(/<pg-digest wx:if="\{\{!fGuest\}\}" plan-id="\{\{planId\}\}"/.test(dw) && /bindtap="goContract"/.test(dw) && /bindtap="goCust"/.test(dw), '计划详情挂往来摘要、合同附件行、客户进客户详情');
  ok(/fGuest: this\._guest === true/.test(dj) && /contractName: p\.contract && p\.contract\.name/.test(dj), '客户视角不出摘要；合同名取自服务端（客户白名单不下发）');
  ok(/"pg-digest": ".\/digest\/index"/.test(L.src('miniprogram/pages/detail/index.json')), '摘要组件在详情分包内');
  const cw = L.src('miniprogram/pages/f088g/cust/index.wxml');
  ok(/生成跟进话术/.test(cw) && /换一版/.test(cw) && /\{\{copied \? '已复制' : '复制'\}\}/.test(cw) && /跟进话术草稿/.test(cw) && /成交规格/.test(cw) && /上次价（元\/吨）/.test(cw) && /上次时间/.test(cw), 'L424 文案照图：生成跟进话术／换一版／复制→已复制／三格');
  ok(/wx:if="\{\{f\.checked\}\}">已自检/.test(cw) && /wx\.setClipboardData/.test(L.src('miniprogram/pages/f088g/cust/index.js')) && !/wx\.(request|requestSubscribeMessage|cloud\.callFunction)/.test(L.src('miniprogram/pages/f088g/cust/index.js').replace(/call\('qCustFollow'/, '')), 'L424 只在站内复制、不外发；过自检才标已自检、才许复制');
  ok(/L409|对照中/.test(L.src('miniprogram/pages/f088g/contract/index.wxml')) && /偏离项（项）/.test(L.src('miniprogram/pages/f088g/contract/index.wxml')) && /一致项（项）/.test(L.src('miniprogram/pages/f088g/contract/index.wxml')), 'L409 数格「偏离项（项）／一致项（项）」');
  const css = ['miniprogram/pages/f088g/cust/index.wxss', 'miniprogram/pages/f088g/contract/index.wxss', 'miniprogram/pages/detail/digest/index.wxss'].map(x => L.src(x)).join('\n');
  for (const pg of ['cust', 'contract']) ok(/\.lite \.cbtn\{/.test(L.src('miniprogram/pages/f088g/' + pg + '/index.wxss')), pg + ' 页 .lite 降级按钮');
  ok(/if \(!f \|\| !f\.checked\) return;/.test(L.src('miniprogram/pages/f088g/cust/index.js')) && /'已复制'/.test(cw), 'L424-3 没过自检不许复制；复制后变「已复制」');
  ok(/\.lite \.cbtn/.test(css) && /\.lite \.g3/.test(css) && /\.dg\.lite\{[^}]*backdrop-filter:none/.test(css), '.lite 降级帧（按钮、玻璃卡、摘要卡）');
  ok(!/@import/.test(css) && !/#fff\b/i.test(css), 'wxss 无 @import、无纯白');
  const pad = (css.match(/(?:padding|margin)[a-z-]*:\s*[^;}]+/g) || []).join(' ').match(/\d+rpx/g) || [];
  ok(pad.every(x => parseInt(x) % 8 === 0 || parseInt(x) % 4 === 0), '间距在 4pt 网格上');
  const all = [dw.slice(dw.indexOf('pg-digest') - 10, dw.indexOf('pg-digest') + 120), cw, L.src('miniprogram/pages/f088g/contract/index.wxml'), L.src('miniprogram/pages/detail/digest/index.wxml')].join('');
  ok(!/闻喜/.test(L.src('cloudfunctions/api/f088g.js') + css + all + L.src('miniprogram/pages/f088g/cust/index.js')), '新增代码不出现冻结区字样');
  ok(!/pages\/wxtask/.test(JSON.stringify(sp)), '不碰冻结区');
  L.done(__filename, MUTS);
})().catch(e => { console.log('失败 抛错 ' + (e && e.stack)); process.exit(1); });
