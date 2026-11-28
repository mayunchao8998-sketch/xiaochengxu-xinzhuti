// -*- coding: utf-8 -*-
// 演练 d7999d · 问1193：运维三家全可用——切到集采／本部／自营账后，运维仍是运维（最高权限），
// 读口不比「不切账」时少；越账的普通岗位照旧被拒。反证：撤掉 _realAdmin／运维不换视图两处，演练变红。只读，不碰线上。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const A = '贸易分公司', B = '集采分公司', C = '物资贸易总部';
const TD = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const U = (id, role, unit) => ({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true, orgUnit: unit });
const mk = (id, own, unit) => ({ _id: id, code: id, mode: 'out', date: TD, voided: false, customerName: '共同客户', stockOwner: own, orgUnit: unit, status: 'completed', items: [{ spec: 'Φ20×12000', weight: 3, pieces: 1, price: 3500 }] });
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('ad', 'admin', ''), U('sa', 'sales', A), U('bb', 'boss', B)];
  S.orders = [mk('CKX1', '', A), mk('CKX2', B, B), mk('CKX3', C, C)];
  ['plans', 'prices', 'counters', 'oplogs', 'requests', 'notices', 'reqResults', 'reqVerify', 'switches'].forEach(k => S[k] = []);
}
let seq = 0;
const call = async (api, who, ev) => { as(who); seed0(); return api.main(Object.assign({ reqId: 'rq-d7999d-' + String(++seq).padStart(8, '0') }, ev)); };
const seed0 = () => {};
const PORTS = ['qQuoteStock', 'qInvDraft', 'qArReconcile', 'qUnitStockFixes', 'qExtBindable', 'qLeadStrip', 'qGoneSales', 'qPhoneManual', 'qPlanCols', 'qUsageWeek', 'qOpsHealth', 'qAuditMiss'];
async function run(api) {
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  for (const p of PORTS) {
    seed(); const base = await call(api, 'o-ad', { action: p, ownerUnit: B });
    for (const bk of [B, C, 'self']) {
      seed(); const r = await call(api, 'o-ad', { action: p, book: bk, ownerUnit: bk === 'self' ? B : bk });
      ok(!base.ok || r.ok, '运维切到「' + bk + '」账读 ' + p + '：不比不切账少（' + (r.ok ? '放行' : String(r.msg || r.message)) + '）');
    }
  }
  // 普通岗位越账照旧被拒
  seed(); let r = await call(api, 'o-sa', { action: 'qOrderDoc', id: 'CKX2' }); ok(!r.ok, '贸易业务经理按单号读集采的单：拒');
  seed(); r = await call(api, 'o-bb', { action: 'qStock', book: C }); ok(!r.ok, '集采领导点名本部账：拒（越账）');
  return res;
}
const MUT = {
  real_admin: ["_bookView: true, _realAdmin: me.role === 'admin',", "_bookView: true,"],   // 问1298-13：问1298-01 起该行后面还带 _fundSee、_realRole，锚点只取前缀
  no_book: ["if (!adminNoBook && isReadAction(action)", "if (isReadAction(action)"]
};
(async () => {
  console.log('\n【d7999d】运维三家全可用（问1193）');
  const API = fs.readFileSync(path.join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
  let bad = 0; const out = a => a.forEach(x => { console.log((x.c ? '  ✅ ' : '  ❌ ') + x.m); if (!x.c) bad++; });
  out(await run(load('cloudfunctions/api/index.js')));
  for (const k of Object.keys(MUT)) {
    const [a, b] = MUT[k];
    if (API.indexOf(a) < 0) { console.log('  ❌ 反证 ' + k + '：锚点没找到'); bad++; continue; }
    const red = (await run(load('cloudfunctions/api/index.js', { replace: [{ from: a, to: b }] }))).filter(x => !x.c).length;
    console.log('  ' + (red ? '✅' : '❌') + ' 反证 ' + k + '：' + (red ? red + ' 条变红' : '没变红')); if (!red) bad++;
  }
  console.log(bad ? '❌ d7999d 有 ' + bad + ' 处失败' : '✅ d7999d 全过'); process.exit(bad ? 1 : 0);
})();
