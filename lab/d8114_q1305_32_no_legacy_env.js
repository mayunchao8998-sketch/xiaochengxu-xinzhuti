// -*- coding: utf-8 -*-
// d8114 · 问1305-32：演练设 UNITSTOCK_LEGACY_NEW=1、线上不设——涉及旧寄存货新建入口（submitUnitIn／submitUnitOut／proposeUnitOpening）的演练，加一遍「不设」的跑法。
//   A 组（不设也全绿）：与线上同模式、不依赖旧入口造数；必须一直绿（只许更严）。
//   B 组（要旧入口造数，不设会红）：钉住「不设就红、设了才绿」，说明它们验的是线上已关的旧路径，不当线上口径的证据；某个 B 组演练不设也绿了，提示挪进 A 组（不算红）。
//   另：d1795 钉住不设时三入口被拒（带反证），本演练核它在不设模式下绿。
//   反证：D8114_FORCE_ENV=1 把开关塞给不设组子进程，B 组「不设就红」必变红。
//   跑法：perl -e 'alarm 600; exec @ARGV' node lab/d8114_q1305_32_no_legacy_env.js
const path = require('path'), fs = require('fs'), cp = require('child_process');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = ['d7198_q1016_admin_can_all', 'd8119_q1305_49_status_confirm', 'd1390_unitstock_attach_reliability', 'd1795_unitstock_legacy_closed', 'd3795_coil_no_pcs', 'd3871_chain_internal_consign', 'd5913_q499_reqid_after_auth_rest', 'd660-unitstock', 'd664-unitstock-boundaries', 'd668-unitstock-sdk', 'd665-unitstock-actual', 'd669-unitstock-notice', 'd672-unitstock-rev', 'd678-unitstock-sdk-metadata', 'd7191_q1014_keeper_inbound', 'd7285_q1004_97_mut', 'd750_state_graph_consistency', 'd751_unitstock_occ', 'd7360_q1004_unitstock_red', 'd757_occ_unit_isolation', 'd667-unitstock-held', 'd670-unitstock-partial', 'd674-unitstock-reviewer', 'd7193_q1014_keeper_fix_back'];
const B = ['d1120_unitstock_server_u', 'd1223_unitstock_actingfor_more', 'd1392_unitstock_no_reviewer', 'd1600_opening_server', 'd1743_writegate_consign', 'd3337_org_unit_reviewer_fallback', 'd680_unitstock_api', 'd725_chain_unitstock', 'd770_f11_bizkey_e2e', 'd882_phone_loose'];
// 已知基线红（设开关也红，早于问1305 系列就红，归问1305-46 一类单独处理）：不进 A／B，只登记
const KNOWN_RED = [];   // 问1305-54：d7198 已修绿（旧钉点不带 book），摘出基线红，归 A 组
const run = (n, withEnv) => {
  const env = Object.assign({}, process.env); delete env.UNITSTOCK_LEGACY_NEW;
  if (withEnv) env.UNITSTOCK_LEGACY_NEW = '1';
  const f = path.join(__dirname, n + '.js');
  const r = cp.spawnSync('node', [f], { env, timeout: 180000, encoding: 'utf8' });
  return r.status;
};
console.log('\n【d8114】问1305-32 不设 UNITSTOCK_LEGACY_NEW 的跑法' + (process.env.D8114_FORCE_ENV ? '　〔反证：把开关塞给子进程〕' : ''));
// 静态：涉及三入口的演练必须全被 A、B 覆盖（新加的演练没归组即红）
const ALL = fs.readdirSync(__dirname).filter(x => /\.js$/.test(x) && /submitUnitIn|submitUnitOut|proposeUnitOpening/.test(fs.readFileSync(path.join(__dirname, x), 'utf8'))).map(x => x.replace(/\.js$/, ''));
const known = new Set(A.concat(B).concat(KNOWN_RED).concat(['d8114_q1305_32_no_legacy_env']));
const missing = ALL.filter(x => !known.has(x));
ok(missing.length === 0, '涉及旧入口的演练全部归了 A／B 组（未归组：' + (missing.join('、') || '无') + '）');
const noEnv = n => run(n, !!process.env.D8114_FORCE_ENV);
for (const n of A) ok(noEnv(n) === 0, 'A 组不设开关也绿：' + n);
for (const n of B) {
  const s = noEnv(n); ok(s !== 0, 'B 组不设开关就红（要旧入口造数）：' + n);
  if (!process.env.D8114_FORCE_ENV) ok(run(n, true) === 0, 'B 组设了开关绿（基线，防因别的原因红）：' + n);
}
console.log(bad ? '\n❌ d8114 红 ' + bad : '\n✅ d8114 全绿');
process.exit(bad ? 1 : 0);
