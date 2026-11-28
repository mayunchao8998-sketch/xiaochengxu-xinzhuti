// d2717 · 问088 L210：评测报告头写明守则、示范库、实际提示词、工具说明的哈希。
// 反证：退回 run.js 加哈希之前的版本重跑，第 5～7 项必须变红。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path'), fs = require('fs'), cp = require('child_process'), crypto = require('crypto');
const VH = require('./aieval/tools/versions');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const real = f => crypto.createHash('sha256').update(fs.readFileSync(path.join(AI, f))).digest('hex').slice(0, 12);
ok(VH.fileSha('guide.js') === real('guide.js') && VH.fileSha('guide_shots.json') === real('guide_shots.json'), '1 线上守则与示范库的哈希就是文件本身的 sha256 前 12 位');
ok(VH.fileSha('不存在.js') === '无文件', '2 文件缺失写「无文件」，不假装有');
VH.reset(); VH.note({ sys: 'A提示词', toolDescs: { x: '甲', y: '乙' } }); VH.note({ sys: 'A提示词', toolDescs: { x: '甲' } });
const v1 = VH.collect();
ok(v1.promptCount === 1 && v1.toolCount === 2, '3 提示词和工具说明去重：1 种提示词、2 条工具说明');
VH.reset(); VH.note({ sys: 'A提示词改了一个字', toolDescs: { x: '甲', y: '乙' } }); const v2 = VH.collect();
VH.reset(); VH.note({ sys: 'A提示词', toolDescs: { x: '甲', y: '乙改' } }); const v3 = VH.collect();
ok(v2.prompts !== v1.prompts && v2.tools === v1.tools && v3.tools !== v1.tools && v3.prompts === v1.prompts, '4 提示词改一个字、工具说明改一个字，各自的哈希都变，互不牵连');
const res = cp.spawnSync('perl', ['-e', 'alarm 300; exec @ARGV', 'node', path.join(__dirname, 'aieval/run.js'), '--id', 'stock-all'], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', cwd: path.join(__dirname, '..') });
const out = (res.stdout || '') + (res.stderr || '');
ok(new RegExp('线上文件哈希：守则 ' + real('guide.js') + '，示范库 ' + real('guide_shots.json') + '；本次模型实际收到：提示词 [0-9a-f]{12}（[1-9]\\d* 种），工具说明 [0-9a-f]{12}').test(out), '5 run.js 控制台带哈希行，守则和示范库哈希与线上文件一致');
const dir = (out.match(/结果：(.+)/) || [])[1]; let sum = {}; try { sum = JSON.parse(fs.readFileSync(path.join(dir, 'summary.json'), 'utf8')); } catch (e) { }
ok(sum.versions && sum.versions.guide === real('guide.js') && sum.versions.toolCount > 0, '6 summary.json 带 versions');
ok(dir && /线上文件哈希/.test(fs.readFileSync(path.join(dir, 'report.html'), 'utf8')), '7 report.html 头部带哈希');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
