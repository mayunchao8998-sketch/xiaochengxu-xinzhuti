// d3272 · 2026-10-19 问088 L407 开票申请草稿
// L407-1 草稿：已结算、未开票的自营出库单按客户分组，预勾=每客户吨数最多规格的行；吨数、金额服务端现算
// L407-2 提交：勾选确认才记一张开票申请（inv_apply，编号 KP-月日-序号），按客户拆单；不动单据、不标已开票
// L407-3 隔离：业务经理只看本人名下；已在申请里的单不重复出；金额以服务端为准
const L = require('./lib_d313x');
const { ok } = L;
const MUTS = {
  settled: ['cloudfunctions/api/invdraft.js', "&& o.saleSettleStatus === 'settled' && o.saleInvoiceStatus !== 'invoiced'", ''],
  invoiced: ['cloudfunctions/api/invdraft.js', "&& o.saleInvoiceStatus !== 'invoiced'", ''],
  pick: ['cloudfunctions/api/invdraft.js', 'return rows.map(function (r) { return Object.assign({}, r, { on: r.spec === top }); });', 'return rows.map(function (r) { return Object.assign({}, r, { on: true }); });'],
  applied: ['cloudfunctions/api/invdraft.js', 'if (!eligible(o) || skip[String(o._id)]) return;', 'if (!eligible(o)) return;'],
  scope: ['cloudfunctions/api/index.js', '.filter(function (o) { return !salesScope(me) || ownsSales(me, o); })\n    .filter(function (o) { return inUnit(me, o); });\n  const applied = await invAppliedIds(me);', '.filter(function (o) { return inUnit(me, o); });\n  const applied = await invAppliedIds(me);'],
  mayEdit: ['cloudfunctions/api/index.js', '|| !salesMayEdit(me, o) || !inUnit(me, o) || applied[uniq[i]]', '|| !inUnit(me, o) || applied[uniq[i]]'],
  dup: ['cloudfunctions/api/index.js', '|| !inUnit(me, o) || applied[uniq[i]] ||', '|| !inUnit(me, o) ||'],
  mark: ['cloudfunctions/api/writegate.js', 'submitInvApply: \'money\',', ''],
  must: ['cloudfunctions/api/index.js', "REQ_MUST.push('submitInvApply');", ''],
  biz: ['miniprogram/utils/submitFlow.js', "submitInvApply: ['ids'],", ''],
  idsOnly: ['miniprogram/pages/saleinvoice/draft/index.js', "submitFlow('submitInvApply', { ids })", "submitFlow('submitInvApply', { ids, amount: this.data.selAmt })"],
  lite: ['miniprogram/pages/saleinvoice/draft/index.wxss', '.lite .cbtn', '.litex .cbtn']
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
const od = (id, party, spec, w, price, x) => Object.assign({ _id: id, code: 'FAKE-' + id, date: '2026-10-15', mode: 'out', party: party, customerName: party, salesOpenid: 'o-s',
  saleSettleStatus: 'settled', items: [{ spec: spec, weight: w, salePrice: price }] }, x || {});
function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = [];
  S.users = [U('s', 'sales'), U('s2', 'sales'), U('a', 'admin'), U('k', 'keeper'), U('p', 'purchase')];
  S.orders = [
    od('A1', 'FAKE_甲', 'FAKE螺纹A', 10, 3500), od('A2', 'FAKE_甲', 'FAKE螺纹A', 5.5, 3500, { date: '2026-10-16' }), od('A3', 'FAKE_甲', 'FAKE盘螺B', 3, 4000),
    od('B1', 'FAKE_乙', 'FAKE螺纹A', 2, 3600),
    od('X1', 'FAKE_甲', 'FAKE螺纹A', 9, 3500, { saleInvoiceStatus: 'invoiced' }),
    od('X2', 'FAKE_甲', 'FAKE螺纹A', 9, 3500, { saleSettleStatus: 'pending' }),
    od('X3', 'FAKE_甲', 'FAKE螺纹A', 9, 3500, { voided: true }),
    od('X4', 'FAKE_甲', 'FAKE螺纹A', 9, 3500, { mode: 'in' }),
    od('O1', 'FAKE_丙', 'FAKE螺纹A', 4, 3500, { salesOpenid: 'o-s2' })
  ];
  S.switches = [{ _id: 'entry' }]; S.inv_apply = []; S.reqResults = []; S.oplogs = []; S.counters = [];
}
(async () => {
  console.log('\n【d3272】问088 L407 开票申请草稿');
  setClock('2026-10-19T10:00:00+08:00');
  const api = loadInner();
  const call = (who, ev) => { as(who); return api.main(ev); };

  console.log('\n① 草稿：范围、预勾、数由服务端算');
  reset();
  const q = await call('o-s', { action: 'qInvDraft' });
  const gs = (q && q.ok && q.data.groups) || [];
  ok(gs.length === 2 && gs[0].party === 'FAKE_乙' && gs[1].party === 'FAKE_甲', 'L407-1 只出本人名下的甲、乙（丙是别人的、已开票／未结算／作废／入库都不出），' + JSON.stringify(gs.map(g => g.party)));
  const ja = gs.find(g => g.party === 'FAKE_甲') || { rows: [] };
  ok(ja.rows.map(r => r.id).join() === 'A1,A3,A2', 'L407-1 甲的三张按日期排：' + ja.rows.map(r => r.id));
  ok(ja.rows.map(r => r.on).join() === 'true,false,true', 'L407-1 预勾=吨数最多的规格（螺纹A 15.5 吨）的两行，盘螺B 不勾');
  ok(ja.rows[0] && ja.rows[0].tons === 10 && ja.rows[0].amount === 35000 && ja.rows[2].tons === 5.5 && ja.rows[2].amount === 19250, 'L407-1 吨数、金额由服务端按吨数×单价算（35,000.00／19,250.00）');
  const qa = await call('o-a', { action: 'qInvDraft' });
  ok(qa && qa.ok && qa.data.groups.length === 3, 'L407-3 运维看全部客户（甲乙丙）');
  const qk = await call('o-k', { action: 'qInvDraft' });
  ok(qk && qk.ok === false, 'L407-3 库管不能看');

  console.log('\n② 提交：按客户拆单、编号、不动单据');
  const r = await call('o-s', { action: 'submitInvApply', _fv: 2, reqId: 'req-l407-test-0001', ids: ['A1', 'A2', 'B1', 'A1'] });

  ok(r && r.ok && r.data.apps.length === 2, 'L407-2 两个客户记两张申请（' + JSON.stringify(r && r.data) + '）');
  const A = (r && r.data && r.data.apps) || [], a1 = A.find(x => x.party === 'FAKE_甲'), a2 = A.find(x => x.party === 'FAKE_乙');
  ok(a1 && a1.no === 'KP-1019-02' && a1.n === 2 && a1.tons === 15.5 && a1.amount === 54250, 'L407-2 甲：KP-1019-02、2 单、15.500 吨、54,250.00 元');
  ok(a2 && a2.no === 'KP-1019-01' && a2.n === 1 && a2.tons === 2 && a2.amount === 7200, 'L407-2 乙：KP-1019-01、1 单、2.000 吨、7,200.00 元');
  ok(S.inv_apply.length === 2 && S.inv_apply[0].status === 'submitted' && S.inv_apply[0].salesOpenid === 'o-s', 'L407-2 inv_apply 落两条，状态已提交、记提交人');
  ok(S.orders.every(o => o.saleInvoiceStatus !== 'invoiced' || o._id === 'X1'), 'L407-2 单据没被标已开票');
  const q2 = await call('o-s', { action: 'qInvDraft' });
  ok(q2.ok && q2.data.groups.length === 1 && q2.data.groups[0].rows.map(x => x.id).join() === 'A3', 'L407-3 已在申请里的单不再出，只剩 A3');
  const r2 = await call('o-s', { action: 'submitInvApply', _fv: 2, reqId: 'req-l407-test-0002', ids: ['A1'] });
  ok(r2 && r2.ok === false, 'L407-3 同一单不能再提第二次');
  const r3 = await call('o-s', { action: 'submitInvApply', _fv: 2, reqId: 'req-l407-test-0003', ids: ['O1', 'X1', 'X2', 'X3', 'X4'] });
  ok(r3 && r3.ok === false && S.inv_apply.length === 2, 'L407-3 别人的单、已开票、未结算、作废、入库都提交不了');
  const r4 = await call('o-s', { action: 'submitInvApply', _fv: 2, reqId: 'req-l407-test-0004', ids: ['A3'], amount: 1, tons: 99 });
  ok(r4 && r4.ok && r4.data.apps[0].no === 'KP-1019-03' && r4.data.apps[0].amount === 12000 && r4.data.apps[0].tons === 3, 'L407-3 前端多传金额、吨数不认，序号接着往后（KP-1019-03）');
  const r5 = await call('o-p', { action: 'submitInvApply', _fv: 2, reqId: 'req-l407-test-0005', ids: ['O1'] });
  ok(r5 && r5.ok === false, 'L407-3 非业务经理不能提交');
  const r6 = await call('o-s', { action: 'submitInvApply', _fv: 2, ids: ['B1'] });
  ok(r6 && r6.ok === false, 'L407-2 钱类动作不带编号（reqId）不受理');

  console.log('\n③ 静态：钱类归类、三态、前端、降级');
  const wg = L.src('cloudfunctions/api/writegate.js'), sw = L.src('shared/writegate.js');
  ok(/submitInvApply: 'money'/.test(wg) && /submitInvApply: 'money'/.test(sw), 'submitInvApply 归钱类（两份）');
  ok(/REQ_MUST\.push\('submitInvApply'\);/.test(L.src(API)), '须带编号');
  ok(/submitInvApply: \['ids'\]/.test(L.src('miniprogram/utils/submitFlow.js')), '三态业务键只含 ids');
  const dj = L.src('miniprogram/pages/saleinvoice/draft/index.js'), dw = L.src('miniprogram/pages/saleinvoice/draft/index.wxss');
  ok(/submitFlow\('submitInvApply', \{ ids \}\)/.test(dj) && /call\('qInvDraft'\)/.test(dj), '前端只传单 id，读草稿走服务端');
  ok(/\.lite \.cbtn/.test(dw) && /\.fbar\.lite/.test(dw), '.lite 降级帧');
  ok(!/#fff\b|@import/.test(dw), 'wxss 无纯白、无 @import');
  ok(/"draft\/index"/.test(L.src('miniprogram/app.json')), '页面进 saleinvoice 分包');
  ok(/goDraft\(\) \{ require\('\.\.\/\.\.\/utils\/go\.js'\)\.go\(/.test(L.src('miniprogram/pages/saleinvoice/index.js')) && /bindtap="goDraft"/.test(L.src('miniprogram/pages/saleinvoice/index.wxml')), '入口走 go.js 带兜底');
  L.done(__filename, MUTS);
})().catch(e => { console.log('失败 抛错 ' + (e && e.stack)); process.exit(1); });
