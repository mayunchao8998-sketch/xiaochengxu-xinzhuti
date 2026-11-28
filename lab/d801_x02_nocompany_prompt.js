// d801 · 2026-10-04 X-02 前半（K-09）：客户没填公司全称去提计划
// 真 api 桩：服务端 submitPlan 拒（没填公司全称）→ 页面 noCompany 接住 → 两种弹窗（没提过：去补全 / 稍后；已有在等：只说批了就能提）
// 补 d449 没验的：弹窗正文与按钮字、服务端拒绝文案与页面匹配正则的连带、点「去补全」才跳补全页、点「稍后」不跳
// 样本 FAKE_ 前缀；本地桩，不连线上
const H = require('./h83_common');
const { S, as, seed, call, U } = H;
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 40));
(async () => {
  console.log('\n【d801】X-02a 客户没填公司全称提计划');
  seed('open');
  S.users = S.users.filter(u => u.role !== 'guest');
  S.users.push(U('n', 'guest', { name: 'FAKE_无公司客户', company: '', companyKey: '' }));
  S.users.push(U('d', 'guest', { name: 'FAKE_在等客户', company: '', companyKey: '' }));
  S.switches = [{ _id: 'newGate', open: false }];   // 门槛开关按生产默认关：提计划才走到「还没填公司全称」这句
  global.wx.setStorageSync('user_role', 'guest');
  const rows = [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 5, pieces: 2, quotePrice: 3100 }];
  const sub = { action: 'submitPlan', customerName: 'FAKE_甲', projectName: 'FAKE_项目', address: '山西省运城市闻喜县', delivery: 'self', rows: rows, reqId: 'r' + 'a'.repeat(32) };
  const r = await call('o-n', sub);
  ok(!r.ok && /^还没填公司全称，领导批准后才能提计划/.test(r.msg), '服务端：没公司的客户提计划被拒，文案「' + r.msg + '」');
  ok(S.plans.length === 0, '拒后没落计划');
  // 在等的那位：先真提一条补资料申请
  const ap = await call('o-d', { action: 'applyOrgProfile', company: 'FAKE_乙钢铁有限公司', orgUnit: '物资贸易总部' });
  const mp = await call('o-d', { action: 'myProfileReq' });
  ok((ap.ok && mp.ok && mp.data && mp.data.req) || (console.log('   applyOrgProfile:', JSON.stringify(ap).slice(0, 160)), false), '造「在等领导批」：客户提了补公司全称的申请，myProfileReq 能读到');

  for (const rel of ['pages/plan/index.js', 'pages/add-tool/pg-plan/index.js']) {
    console.log('\n' + rel);
    for (const who of ['o-n', 'o-d']) {
      const rec = { modal: [], toast: [], nav: [] };
      const w0 = { t: globalThis.wx.showToast, n: globalThis.wx.navigateTo };
      globalThis.wx.showToast = o => rec.toast.push(o && o.title); globalThis.wx.navigateTo = o => rec.nav.push(o && o.url);
      const pg = mkPage(rel, { call: async (a, d) => { as(who); const x = await H.api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; }, modal: o => rec.modal.push(o), alert() {} });
      const fn = pg.noCompany || (pg.methods && pg.methods.noCompany);
      const rj = await call(who, Object.assign({}, sub, { reqId: 'r' + who.charCodeAt(2).toString(16).repeat(32).slice(0, 32) }));
      const hit = fn.call(pg, new Error(rj.msg)); await flush();
      const m = rec.modal[0] || {};
      ok(hit === true && rec.modal.length === 1 && m.title === '还不能提计划', who + '：服务端真拒文案被页面接住，弹「还不能提计划」');
      if (who === 'o-n') {
        ok(m.content === '还没填公司全称，领导批准后才能提计划。' && m.confirmText === '去补全' && m.cancelText === '稍后', '没提过：正文「' + m.content + '」，按钮「' + m.confirmText + '」「' + m.cancelText + '」');
        m.success({ confirm: false }); ok(rec.nav.length === 0, '点「稍后」：不跳转');
        m.success({ confirm: true }); ok(rec.nav.length === 1 && /pages\//.test(rec.nav[0]), '点「去补全」：跳补全资料页（' + rec.nav[0] + '）');
      } else {
        ok(m.content === '公司全称在等领导批，批了就能提。' && m.showCancel === false && m.confirmText === '知道了', '已有在等的：正文「' + m.content + '」，只有「知道了」');
        ok(rec.nav.length === 0, '已有在等的：不引导再去补全');
      }
      globalThis.wx.showToast = w0.t; globalThis.wx.navigateTo = w0.n;
    }
  }
  console.log(bad ? '\n❌ d801 有 ' + bad + ' 条不过' : '\n✅ d801 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
