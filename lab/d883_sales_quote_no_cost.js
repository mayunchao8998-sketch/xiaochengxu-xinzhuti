// d883 · 2026-10-04 用户定（待用户统一定 10-04 第 4 条「B」）：业务经理利润页不出成本、利润两列，只给在库吨数和指导价；服务端也不下发成本
//   q 服务端 qQuoteStock：业务经理（公司领导 / 分公司）只回 规格 / 在库吨 / 指导价，不带成本、进价、均价
//   x 越权反证：领导（公司、分公司）、运维、库管、客户调这个口一律无权限；同一账号换岗位、换单位后按新身份判
//   f 前端利润页：业务经理只调 qQuoteStock、不调 qOrders / qPrices，页面数据里没有成本；领导照旧走原页
//   变异：M1 撤岗位闸 → x 红；M2 行里带成本 → q 红；M3 前端业务经理照走原页 → f 红
'use strict';
const fs = require('fs'), cp = require('child_process'), path = require('path');
const MUT = process.env.D883_MUT ? JSON.parse(process.env.D883_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync;
  fs.readFileSync = function (f, enc) {
    const s = orig.apply(fs, arguments);
    if (typeof f !== 'string' || !f.replace(/\\/g, '/').endsWith(MUT.file)) return s;
    const t = String(s);
    if (t.indexOf(MUT.from) < 0) { console.log('反证锚点没找到'); process.exit(3); }
    const u = t.split(MUT.from).join(MUT.to);
    return enc ? u : Buffer.from(u);
  };
}
const { S, call, seed, say, U } = require('./h83_common');
const { ROOT } = require('./load');
const { mkPage } = require('./mpload');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SP = 'Φ14×9000';
function seedQ() {
  seed('open');
  S.orders = [{ _id: 'IN1', mode: 'in', voided: false, code: 'RK-1', date: '2026-09-01', items: [{ spec: SP, weight: 200, pieces: 80, costPrice: 3123, price: 3123, settled: true }] },
    { _id: 'OUT1', mode: 'out', voided: false, code: 'CK-1', date: '2026-09-02', items: [{ spec: SP, weight: 50, pieces: 20, costPrice: 3123, salePrice: 3888 }] }];
  S.prices = [{ _id: 'p1', date: '2026-09-01', spread: 77, items: [{ diameter: 14, category: '螺纹钢', mill: 3500, price: 3500 }] }];
  S.users.push(U('se', 'sales', { orgUnit: '贸易分公司' }), U('be', 'boss', { orgUnit: '集采分公司' }), U('br', 'boss', { orgUnit: '贸易分公司' }));
}
const COSTY = /cost|avg|price|spread|mill|3123|3888|3423/i;
const setUser = (id, x) => { const u = S.users.find(v => v._id === id || v.openid === 'o-' + id || v._openid === 'o-' + id); Object.assign(u, x); return u; };

(async () => {
  let r;
  // q：业务经理拿到的只有规格 / 吨 / 指导价
  for (const [who, tag] of [['o-s', '业务经理（公司领导）'], ['o-se', '业务经理（贸易分公司）']]) {
    seedQ();
    r = await call(who, { action: 'qQuoteStock' });
    const rows = (r.data && r.data.rows) || [];
    const row = rows.find(x => x.spec === SP) || {};
    const keysOk = rows.length > 0 && rows.every(x => Object.keys(x).sort().join(',') === 'guide,spec,tons');
    ok(r.ok && row.tons === 150 && row.guide === 3500 && keysOk && !COSTY.test(JSON.stringify(rows)),
      'q ' + tag + '：只回 规格 / 在库吨 / 指导价（' + JSON.stringify(rows) + '）');
  }
  // 问959（问353 运维全部功能）：运维可调，但同样只回 规格 / 在库吨 / 指导价，不带成本
  seedQ();
  r = await call('o-a', { action: 'qQuoteStock' });
  { const rows = (r.data && r.data.rows) || [];
    ok(r.ok && rows.length > 0 && rows.every(x => Object.keys(x).sort().join(',') === 'guide,spec,tons') && !COSTY.test(JSON.stringify(rows)), 'x 运维调 qQuoteStock 可用且只回 规格 / 在库吨 / 指导价（' + JSON.stringify(rows) + '）'); }
  // x：越权反证
  const DENY = [['o-bt', '公司领导'], ['o-be', '分公司领导'], ['o-br', '贸易分公司领导'], ['o-k', '库管'], ['o-g', '客户']];
  for (const [who, tag] of DENY) {
    seedQ();
    r = await call(who, { action: 'qQuoteStock' });
    ok(!r.ok && /无权/.test(String(r.msg)) && !r.data, 'x ' + tag + '调 qQuoteStock 拒（' + say(r) + '）');
  }
  seedQ();
  setUser('s', { role: 'boss' });
  r = await call('o-s', { action: 'qQuoteStock' });
  ok(!r.ok, 'x 换岗位：业务经理改成领导后再调，按新岗位拒（' + say(r) + '）');
  seedQ();
  setUser('be', { role: 'sales' });
  r = await call('o-be', { action: 'qQuoteStock' });
  ok(r.ok && !COSTY.test(JSON.stringify(r.data.rows)), 'x 换岗位：分公司领导改成业务经理，按业务经理给、照样不带成本');
  seedQ();
  setUser('se', { orgUnit: '公司领导' });
  r = await call('o-se', { action: 'qQuoteStock' });
  ok(r.ok && !COSTY.test(JSON.stringify(r.data.rows)), 'x 换单位：业务经理从分公司换到公司领导，仍只回吨数和指导价');

  // f：前端利润页
  const pageRun = async (role, unit) => {
    const calls = [];
    const me = { _id: 'm', name: 'FAKE_我', role: role, orgUnit: unit };
    globalThis.wx._store = { user_role: role };
    const fake = async (a) => {
      calls.push(a);
      if (a === 'qQuoteStock') return { asOf: '2026-09-01', rows: [{ spec: SP, tons: 150, guide: 3500 }] };
      if (a === 'qOrders') return [{ _id: 'i1', mode: 'in', date: '2026-09-01', code: 'RK-1', items: [{ spec: SP, weight: 150, price: 3123, costPrice: 3123 }] }];
      if (a === 'qPrices') return [];
      return null;
    };
    const pg = mkPage('pages/profit/index.js', { call: fake, alert: () => {}, me: me, fetchMe: async () => me });
    pg.onShow(); await new Promise(res => setTimeout(res, 60));
    pg.onHide && pg.onHide(); pg.onUnload && pg.onUnload();
    return { pg, calls };
  };
  let o = await pageRun('sales', '公司领导');
  const d = o.pg.data;
  ok(d.salesView === true && o.calls.indexOf('qOrders') < 0 && o.calls.indexOf('qPrices') < 0 && o.calls.indexOf('qQuoteStock') >= 0,
    'f1 业务经理进利润页：只调 qQuoteStock，不调 qOrders / qPrices（' + o.calls.join(',') + '）');
  ok((d.qrows || []).length === 1 && String(d.qrows[0].tons).indexOf('150') >= 0 && /3,?500/.test(String(d.qrows[0].guide)) && !/3,?123/.test(JSON.stringify(d.qrows)) && !(o.pg._stock || []).length,
    'f2 页面数据只有在库吨数和指导价，没有成本（' + JSON.stringify(d.qrows) + '）');
  o = await pageRun('boss', '公司领导');
  ok(o.pg.data.salesView === false && o.calls.indexOf('qOrders') >= 0 && o.calls.indexOf('qQuoteStock') < 0, 'f3 公司领导照旧走原页（' + o.calls.join(',') + '）');
  const wx = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/profit/index.wxml'), 'utf8');
  const sb = (wx.match(/<block wx:if="\{\{!loading && !error && salesView\}\}">([\s\S]*?)<\/block>/) || [])[1] || '';
  ok(sb && /在库（吨）/.test(sb) && /指导价/.test(sb) && !/成本|利润|盈亏|进价/.test(sb) && /!loading && !error && !salesView/.test(wx),
    'f4 页面：业务经理那块只有「在库吨数 / 指导价」，原页整块包在 !salesView 里');

  if (!MUT) {
    const F = 'cloudfunctions/api/index.js', P = 'miniprogram/pages/profit/index.js';
    const muts = [
      ['M1 撤岗位闸', { file: F, from: "  if (!salesScope(me) && me.role !== 'admin' && !me._realAdmin) return fail('无权限');", to: '' }],
      ['M2 行里带成本', { file: F, from: "return { spec: spec, tons: tons, guide: g ? Number(g.mill) || 0 : 0 };", to: "return { spec: spec, tons: tons, guide: g ? Number(g.mill) || 0 : 0, avgCost: Number(r.avgCost) || 3123 };" }],
      ['M3 前端业务经理照走原页', { file: P, from: '    if (this._sales) return this.loadSales(seq, quiet);\n', to: '' }]   // 2026-10-17 审核：R14 静默刷新给 loadSales 加了 quiet 参数，锚点跟上
    ];
    for (const [name, m] of muts) {
      const c = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D883_MUT: JSON.stringify(m) }), encoding: 'utf8' });
      const red = c.status !== 0 && c.status !== 3;
      ok(red, '变异 ' + name + ' → ' + (red ? '变红（' + ((c.stdout.match(/❌ [qxf]\d* ?\S+/g) || []).join(' ')) + '）' : '没变红 status=' + c.status + ' ' + c.stdout.slice(-200)));
    }
  }
  console.log(bad ? '❌ d883 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d883 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('💥', e && e.stack); process.exit(1); });
