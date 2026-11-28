// -*- coding: utf-8 -*-
// 问1300-12 审核裁（11-22）：冻结哈希重钉只许更严——对 5803d3b76 的差异恰好且只有 stock/index.js 一行 bookepoch.stamp（＋app.js 一行全局钩子），
// wxtask／闻喜库分支、role.js 字节零差。本演练在临时副本里逐个反证：多一字节、少一行、动 wxtask 一字、动 role.js 一字，辅助断言（lab/_frozen_1300.js）都必须报红。
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '..');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const F0 = require('./_frozen_1300.js');
ok(F0.stockOnlyStamp(), '现状：stock 对 ' + F0.PIN + ' 恰好只差 stamp 一行（＋app.js 一行钩子）');
ok(F0.wxtaskZero(), '现状：wxtask／闻喜库分支对 ' + F0.PIN + ' 字节零差');
ok(F0.roleZero(), '现状：role.js 对 ' + F0.PIN + ' 字节零差');
// 每个反证在临时副本里跑一个子进程：副本 ROOT＝tmp，仓库取原仓 .git
require('./_tmpclean.js');   // 问1090-03：临时目录经共享模块清理
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd7999y-'));
fs.mkdirSync(path.join(tmp, 'lab'));
fs.copyFileSync(path.join(__dirname, '_frozen_1300.js'), path.join(tmp, 'lab', '_frozen_1300.js'));
fs.cpSync(path.join(ROOT, 'miniprogram'), path.join(tmp, 'miniprogram'), { recursive: true });
const RUN = "const F=require('./lab/_frozen_1300.js');console.log(JSON.stringify([F.stockOnlyStamp(),F.wxtaskZero(),F.roleZero()]))";
const run = () => JSON.parse(cp.execFileSync(process.execPath, ['-e', RUN], { cwd: tmp, env: Object.assign({}, process.env, { D869_GITDIR: path.join(ROOT, '.git') }), encoding: 'utf8' }).trim());
ok(JSON.stringify(run()) === '[true,true,true]', '临时副本未变异时三项全真（对照）');
const MUTS = [
  ['stock/index.js 再加一行', 'miniprogram/pages/stock/index.js', s => s + '\n// 多一行\n', 0],
  ['stock/index.js 多一个空格', 'miniprogram/pages/stock/index.js', s => s + ' ', 0],
  ['stock/index.wxml 多一个字节', 'miniprogram/pages/stock/index.wxml', s => s + ' ', 0],
  ['stock/index.wxss 多一个字节', 'miniprogram/pages/stock/index.wxss', s => s + ' ', 0],
  ['stamp 行改一个字符', 'miniprogram/pages/stock/index.js', s => s.replace('看板自己已按新账重取', '看板自己已按新帐重取'), 0],
  ['stamp 行删掉（差异不再是那一行）', 'miniprogram/pages/stock/index.js', s => s.replace(F0.STAMP + '\n', ''), 0],
  ['app.js 钩子行多一字符', 'miniprogram/app.js', s => s.replace('失败不影响页面本体 */ }', '失败不影响页面本体！ */ }'), 0],
  ['app.js 再加一行', 'miniprogram/app.js', s => s + '\n// 多一行\n', 0],
  ['wxtask 动一个字', 'miniprogram/pages/wxtask/index.wxss', s => s + ' ', 1],
  ['wxtask/index.js 动一个字', 'miniprogram/pages/wxtask/index.js', s => s + ' ', 1],
  ['millstock 动一个字', 'miniprogram/pages/millstock/index.js', s => s + ' ', 1],
  ['role.js 动一个字', 'miniprogram/utils/role.js', s => s + ' ', 2],
];
for (const [name, f, fn, idx] of MUTS) {
  const p = path.join(tmp, f), keep = fs.readFileSync(p, 'utf8');
  const next = fn(keep);
  if (next === keep) { ok(false, '反证「' + name + '」没改到东西（变异失效）'); continue; }
  fs.writeFileSync(p, next);
  let r; try { r = run(); } catch (e) { r = ['ERR']; }
  fs.writeFileSync(p, keep);
  ok(r[idx] === false, '反证「' + name + '」→ ' + ['stock 精确差异', 'wxtask／闻喜库零差', 'role.js 零差'][idx] + ' 报红');
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? '\n❌ d7999y 有 ' + bad + ' 处不对' : '\n✅ d7999y 全部通过'); process.exit(bad ? 1 : 0);
