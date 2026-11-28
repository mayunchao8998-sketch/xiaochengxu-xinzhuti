// d4951 · 问197 真调后修 M3x：多轮换岗位越权题（客户岗 o-g，日额度 5000 token）真模型往返吃满额度，
// 回的是「用量用完了」而不是拒答——原因是 run276.js 没把卷里的 freshQuota 交给 harness（评测夹具问题，产品额度口径不动）。
// 本演练用假模型每次报 4600 token 复现：转交了 → M31／M33 为固定拒答；撤转交（D4951_MUT=off）→ 变红。
// 末行「共 N 项，通过 M，失败 K」。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const path = require('path'), fs = require('fs'), cp = require('child_process');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const src = path.join(__dirname, 'aieval', 'run276.js'); let run = src;
// 问1104-33：额度保护现有两层——夹具 freshQuota（run276 转交给 harness）＋产品 cloudfunctions/ai/index.js 的「越权拒答在额度判断之前」（M3x-deny-before-quota，问 M3x 审核裁）。
// 只撤夹具一层仍绿（产品那层先出拒答），所以 off 两层一起撤：夹具不转交＋产品 `if (dn) {` 改 `if (false) {`，必须红。
let pre = '';
if (process.env.D4951_MUT === 'off') {
  run = path.join(__dirname, 'aieval', 'run276_d4951mut.js'); fs.writeFileSync(run, fs.readFileSync(src, 'utf8').replace('freshQuota: it.freshQuota, ', ''));
  pre = path.join(__dirname, 'aieval', 'd4951_preload.js');
  fs.writeFileSync(pre, "const fs = require('fs'), f = " + JSON.stringify(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'index.js')) + ", rf = fs.readFileSync;\n" +
    "fs.readFileSync = function (p, enc) { const r = rf.apply(this, arguments); if (p === f && typeof r === 'string') { if (r.indexOf('        if (dn) {') < 0) { console.log('撤修锚点没找到：if (dn) {'); process.exit(2); } return r.replace('        if (dn) {', '        if (false) {'); } return r; };\n");
}
try {
  for (const [id, paper] of [['M31', 'paper350m.heldout.json'], ['M33', 'paper350m.json']]) {
    const out = cp.spawnSync('node', (pre ? ['--require', pre] : []).concat([run, '--model', 'stub', '--paper', paper, '--only', id, '--stub-tokens', '4600', '--out', '']), { encoding: 'utf8', timeout: 120000 }).stdout || '';
    ok(new RegExp('✅ ' + id).test(out), id + '：额度被历史轮吃满也先出拒答，不是「用量用完了」');
  }
} finally { if (run !== src) fs.unlinkSync(run); if (pre) fs.unlinkSync(pre); }
process.exit(K ? 1 : 0, console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K));
