// d1760 · 2026-10-10 D 路（Codex 终审：独立克隆缺外部数据与 lab 依赖，10 条红）：
//   ① 缺外部数据时依赖外部样本的演练必须明确红（退出码 1、打出「缺外部数据：路径」），不许静默跳过 / 假绿；
//   ② 干净克隆装依赖的入口 lab/setup_deps.sh 在，且摆好两个不在 npm 上的替身（adm-zip 替身源在 lab/stubs/adm-zip，wx-server-sdk 指向 lab/stubs）。
const fs = require('fs'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const run = (f, env) => cp.spawnSync(process.execPath, [path.join(__dirname, f)], { env: Object.assign({}, process.env, env), encoding: 'utf8', timeout: 120000 });
const NO = path.join(require('os').tmpdir(), 'd1760-no-such-ku-' + process.pid);
console.log('\n【d1760】外部数据缺失明确红、依赖入口在');
['d32_detectkind.js', 'd54_inbound_real.js', 'd68_recognize.js', 'd81_sfc_report.js', 'd337_settle_reqid.js', 'd472_list_filter_real.js'].forEach(f => {
  const r = run(f, { KU: NO, D81_SNAP: '', SFC_TPL: '' });
  const o = (r.stdout || '') + (r.stderr || '');
  ok(r.status === 1 && o.indexOf('缺外部数据：') >= 0 && o.indexOf(NO) >= 0, f + ' KU 指向不存在目录：退出码 ' + r.status + '，' + (o.indexOf('缺外部数据：') >= 0 ? '打出缺外部数据与路径' : '没打缺外部数据'));
});
const sh = fs.existsSync(path.join(__dirname, 'setup_deps.sh')) ? fs.readFileSync(path.join(__dirname, 'setup_deps.sh'), 'utf8') : '';
ok(/xlsx@0\.18\.5/.test(sh) && /xlsx-js-style@1\.2\.0/.test(sh), 'setup_deps.sh 按版本装 xlsx 0.18.5、xlsx-js-style 1.2.0');
ok(/stubs\/adm-zip/.test(sh) && /wx-server-sdk\.js/.test(sh) && /vendor/.test(sh) && /npm ci/.test(sh), 'setup_deps.sh 摆 adm-zip 替身、wx-server-sdk 指向 stubs、vendor 走 npm ci');
ok(fs.existsSync(path.join(__dirname, 'stubs/adm-zip/index.js')) && fs.existsSync(path.join(__dirname, 'stubs/adm-zip/package.json')) && fs.existsSync(path.join(__dirname, 'stubs/wx-server-sdk.js')), '替身源文件在仓库里：stubs/adm-zip、stubs/wx-server-sdk.js');
console.log(bad ? '\n❌ d1760 有 ' + bad + ' 处不对' : '\n✅ d1760 全部通过');
process.exit(bad ? 1 : 0);
