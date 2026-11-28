// d802 · 2026-10-04 X-02 后半（F-06）：「{单位}暂无领导账号，由你审批」页面级
// 公司领导打开「审批」页：某分公司的待审计划，该分公司没有在职领导账号 → 卡上 noUnitBoss + 整句用全称；
// 有了该单位领导就不再标；该单位领导自己的页面看不到别单位计划；被停用的领导不算「有领导」。服务端 qPlans 与页面真本 planapprove / pg-approve 一起验
// 样本 FAKE_ 前缀；本地桩，不连线上
const fs = require('fs'), path = require('path');
const H = require('./h83_common');
const { S, as, seed, call, U } = H;
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 60));
const R = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
const TJ = '天津分公司';
async function pageOf(openid, rel) {
  global.wx.setStorageSync('user_role', 'boss'); global.wx.pageScrollTo = () => {};
  const me = S.users.find(u => u._openid === openid);
  const pg = mkPage(rel, { me: Object.assign({}, me), call: async (a, d) => { as(openid); const x = await H.api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; }, alert() {}, askNotice: async () => true });
  pg.getTabBar = () => ({ setData() {}, refresh() {} });
  pg.onLoad && pg.onLoad({}); pg.onShow && pg.onShow(); await flush(); await flush();
  return pg;
}
(async () => {
  console.log('\n【d802】X-02b 审批页：本单位没有领导账号');
  seed('open');
  S.users = [U('top', 'boss', { name: 'FAKE_总部领导', orgUnit: '公司领导' }), U('sj', 'sales', { name: 'FAKE_天津业务', orgUnit: TJ })];
  S.prices = []; S.orders = [];
  S.plans = [
    { _id: 'pJ', schemeCode: 'FA-J1', status: 'pending', salesOpenid: 'o-sj', orgUnit: TJ, customerName: 'FAKE_天津客户', projectName: 'FAKE_项目', rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 5, pieces: 2, quotePrice: 3100 }], totalWeight: 5, createTime: new Date() },
    { _id: 'pT', schemeCode: 'FA-T1', status: 'pending', salesOpenid: 'o-top', orgUnit: '公司领导', customerName: 'FAKE_总部客户', projectName: 'FAKE_项目', rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 5, pieces: 2, quotePrice: 3100 }], totalWeight: 5, createTime: new Date() }];
  for (const rel of ['pages/planapprove/logic.js']) {
    console.log('\n' + rel);
    S.users = S.users.filter(u => u._id !== 'u-bj');
    const pg = await pageOf('o-top', rel);
    const cj = (pg.data.list || []).find(c => c.schemeCode === 'FA-J1') || {}, ct = (pg.data.list || []).find(c => c.schemeCode === 'FA-T1') || {};
    ok(cj.noUnitBoss === true && cj.unitFull === TJ && cj.unitTag === TJ, '天津无领导：卡带 noUnitBoss，整句用单位全称（' + cj.unitFull + '）');
    ok(ct.schemeCode && ct.noUnitBoss === false && ct.unitTag === '', '公司本部的计划：不标');
  }
  ok(/require\('\.\.\/\.\.\/pages\/planapprove\/logic\.js'\)/.test(R('components/pg-approve/index.js')), '槽内模块 pg-approve 的逻辑取自 planapprove/logic.js（原页 index.js 是它的生成副本，两份对齐由 preflight 把关）');
  const w = R('components/pg-approve/index.wxml'), c = R('components/pg-approve/index.wxml');
  const line = /<view class="pmeta" wx:if="\{\{p\.noUnitBoss\}\}">\{\{p\.unitFull\}\}暂无领导账号，由你审批<\/view>/;
  ok(line.test(w) && line.test(c), '两份模板都有那一行：「{{unitFull}}暂无领导账号，由你审批」');
  // 加上天津领导 → 不再标；停用 → 又标
  S.users.push(U('bj', 'boss', { name: 'FAKE_天津领导', orgUnit: TJ }));
  let r = await call('o-top', { action: 'qPlans', status: 'pending' });
  let pj = (r.data || []).find(p => p._id === 'pJ') || {};
  ok(r.ok && pj.unitTag === TJ && !pj.noUnitBoss, '天津有了在职领导：服务端不再给 noUnitBoss（仍带单位小标）');
  const pg2 = await pageOf('o-top', 'pages/planapprove/logic.js');
  ok(((pg2.data.list || []).find(x => x.schemeCode === 'FA-J1') || {}).noUnitBoss === false, '页面：卡上那一行消失');
  S.users.find(u => u._id === 'u-bj').status = 'disabled';
  r = await call('o-top', { action: 'qPlans', status: 'pending' }); pj = (r.data || []).find(p => p._id === 'pJ') || {};
  ok(pj.noUnitBoss === true, '天津领导被停用：不算有领导，又回落公司领导批');
  S.users.find(u => u._id === 'u-bj').status = 'active';
  const rb = await call('o-bj', { action: 'qPlans', status: 'pending' });
  ok(rb.ok && rb.data.map(p => p.schemeCode).join() === 'FA-J1' && rb.data.every(p => !p.noUnitBoss && !p.unitTag), '天津领导自己看：只有本单位计划，没有回落标记与别单位小标');
  console.log(bad ? '\n❌ d802 有 ' + bad + ' 条不过' : '\n✅ d802 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
