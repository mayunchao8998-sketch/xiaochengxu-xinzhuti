// d1303 · 2026-10-10 Pa 路（Codex 0003 第二节 4，P057）：销项发票页 / 弹层回填结果未明——
// 以真实保留表单和三态为先：form 标记保留（共用文案附「填的内容都还在」），且表单真的还在（票、勾的单、步骤都不清）；
// 明确拒绝不弹三条出路。不为逐字合图删 form 标记；视觉文字偏差单列（见回报）。
// 本演练是守卫：现状应绿；去掉 form 标记、或结果未明时把表单清了，都要红。
const { mkPage } = require('./mpload.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const tick = () => new Promise(r => setTimeout(r, 20));
const UNK = '还没确认是否提交上';
async function run(rel, mode) {
  wx._store = {};
  wx.showModal = o => { if (o && o.success) setTimeout(() => o.success({ confirm: true, cancel: false }), 0); };
  wx.showToast = () => {}; wx.showLoading = () => {}; wx.hideLoading = () => {};
  const alerts = [];
  const p = mkPage(rel, {
    call: async a => {
      if (a === 'qReqResult') return { found: false };
      if (a === 'markSaleInvoiceBatch') {
        if (mode === 'unk') throw Object.assign(new Error('cloud.callFunction:fail timeout'), { unknown: true, reqId: 'rFAKE' + Math.random().toString(16).slice(2) });
        throw new Error('FAKE_服务端拒了');
      }
      return {};
    },
    alert: (t, s) => alerts.push([t, s]),
    modal: o => { if (o && o.success) setTimeout(() => o.success({ confirm: true, cancel: false }), 0); }
  });
  if (p.methods) Object.assign(p, p.methods);
  p.triggerEvent = () => {};
  const cur = { no: 'FAKE_INV9', date: '2026-10-10', inc: 100, incText: '100.00', buyer: 'FAKE_买方' };
  p.setData({ canWrite: true, step: 'match', invoices: [cur], cur: cur, orders: [{ id: 'FAKE_o1', on: true }, { id: 'FAKE_o2', on: false }], diffBad: false });
  p.confirm();
  for (let i = 0; i < 10; i++) await tick();
  return { alerts, d: p.data };
}
(async () => {
  console.log('\n【d1303】销项发票回填结果未明：form 标记与真实保留');
  for (const [n, rel] of [['销项发票页', 'pages/saleinvoice/index.js'], ['销项发票弹层', 'pages/add-tool/sheets/saleinvoice-sheet/index.js']]) {
    const r = await run(rel, 'unk');
    const hit = r.alerts.filter(x => x[0] === UNK);
    ok(hit.length === 1 && hit[0][1] === (rel === 'pages/saleinvoice/index.js' ? '' : '填的内容都还在'), n + (rel === 'pages/saleinvoice/index.js' ? '：结果未明弹共用三条出路，不附「填的内容都还在」（问085 e3 照定稿，仅此页）' : '：结果未明弹共用三条出路，附「填的内容都还在」') + '（' + JSON.stringify(r.alerts) + '）');
    ok(r.d.step === 'match' && r.d.cur && r.d.cur.no === 'FAKE_INV9' && (r.d.orders || []).length === 2 && r.d.orders[0].on === true && r.d.orders[1].on === false,
      n + '：表单真的还在（步骤 ' + r.d.step + '、票 ' + (r.d.cur && r.d.cur.no) + '、单 ' + (r.d.orders || []).length + ' 张、勾选不变）');
    ok(r.d.busy === false, n + '：按钮放开，可再交');
    const j = await run(rel, 'rej');
    ok(j.alerts.length === 0 && j.d.error === 'FAKE_服务端拒了', n + '：明确拒绝不弹三条出路，显示服务端原话');
  }
  console.log(bad === 0 ? '\n✅ d1303 全过' : ('\n❌ d1303 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
