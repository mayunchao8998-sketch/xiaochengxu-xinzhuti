// 问398：相对路径闸 chk_relpath.py 的演练——真树必须绿；临时树里造断路径（js/json/wxml/wxss/app.json 页面）必须红，修好必须绿。
const { spawnSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const py = path.join(__dirname, 'chk_relpath.py');
const run = d => spawnSync('python3', [py, d], { encoding: 'utf-8' });
let fail = 0; const t = (n, c) => { if (!c) { fail++; console.log('❌ ' + n); } else console.log('✓ ' + n); };
t('真树全绿', run(path.join(__dirname, '..', 'miniprogram')).status === 0);
const mk = files => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'd4964_')); for (const [f, c] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), c); } return d; };
const base = { 'utils/ok.js': '', 'components/ok/index.json': '{}', 'components/ok/index.js': '', 'components/ok/index.wxml': '', 'ok.wxml': '', 'ok.wxss': '', 'app.json': '{"pages":["pages/a/index"]}', 'pages/a/index.js': '', 'pages/a/index.wxml': '' };
const cases = [
  ['js require 断', 'pages/a/index.js', "require('../../utils/nope.js')"],
  ['js require 层级少一级（report-check 事故原型）', 'pages/a/index.js', "require('../utils/ok.js')"],
  ['usingComponents 断', 'pages/a/index.json', '{"usingComponents":{"x":"../../components/nope/index"}}'],
  ['wxml import 断', 'pages/a/index.wxml', '<import src="../../nope.wxml"/>'],
  ['wxss @import 断', 'pages/a/index.wxss', "@import '../../nope.wxss';"],
  ['app.json 页面缺文件', 'app.json', '{"pages":["pages/zz/index"]}'],
];
for (const [n, f, c] of cases) { const d = mk(Object.assign({}, base, { [f]: c })); t('反证红：' + n, run(d).status === 1); fs.rmSync(d, { recursive: true, force: true }); }
const d = mk(Object.assign({}, base, { 'pages/a/index.js': "require('../../utils/ok.js')", 'pages/a/index.json': '{"usingComponents":{"x":"../../components/ok/index"}}' }));
t('好路径绿', run(d).status === 0); fs.rmSync(d, { recursive: true, force: true });
console.log(fail ? '❌ d4964 失败 ' + fail : '✓ d4964 通过');
process.exit(fail ? 1 : 0);
