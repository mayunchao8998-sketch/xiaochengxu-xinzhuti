'use strict';
// 完整父演练，含其反证；不以D490_CHILD子集替代50次。
const cp = require('child_process'), fs = require('fs'), path = require('path');
const phase = process.argv[2];
if (!phase) {
  // runall不得意外开50遍长任务，也不能把未运行写成通过。
  const assert = require('assert');
  const parse = raw => [...raw.matchAll(/^===== RUN (\d+) =====[\s\S]*?^EXIT=(\d+)\nERROR=([^\n]*)/gm)];
  assert.strictEqual(parse('===== RUN 1 =====\nraw\nEXIT=0\nERROR=\n').length, 1);
  assert.strictEqual(parse('===== RUN 1 =====\npartial').length, 0);
  console.log('d650 日志解析2/0；本次未运行50遍，50遍结果只认单独原文。');
  process.exit(0);
}
if (!['before', 'after'].includes(phase)) throw Error('phase required');
const file = process.argv[3] || path.resolve(__dirname, '../../03-交回/d490-' + phase + '-50遍原文.txt');
const env = Object.assign({}, process.env); delete env.D490_CHILD; delete env.D490_MUT;
const prior = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
const completed = [...prior.matchAll(/^===== RUN (\d+) =====[\s\S]*?^EXIT=(\d+)\nERROR=([^\n]*)/gm)];
if (completed.some((r, i) => Number(r[1]) !== i + 1)) throw Error('NON_CONTIGUOUS_LOG');
if (!prior) fs.writeFileSync(file, '完整d490连续50遍，phase=' + phase + '\n');
else fs.appendFileSync(file, '\n续跑：保留已完成 ' + completed.length + ' 遍原文。\n');
let failures = completed.filter(r => r[2] !== '0' || r[3]).length;
for (let n = completed.length + 1; n <= 50; n++) {
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'd490_unit_cost_server.js')], { env, encoding: 'utf8', maxBuffer: 128 << 20, timeout: 600000 });
  fs.appendFileSync(file, '\n===== RUN ' + n + ' =====\n' + (r.stdout || '') + '\nSTDERR\n' + (r.stderr || '') + '\nEXIT=' + r.status + '\nERROR=' + (r.error ? r.error.message : '') + '\n');
  if (r.status !== 0 || r.error) failures++;
  console.log(phase + ' ' + n + '/50 exit=' + r.status);
}
fs.appendFileSync(file, '\n完成50遍，失败遍数=' + failures + '\n');
process.exitCode = failures ? 1 : 0;
