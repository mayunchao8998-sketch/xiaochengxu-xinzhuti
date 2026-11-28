// -*- coding: utf-8 -*-
// 问088 L257：模型版本一变，必须把回归卷全跑一遍。这是离线探针：
//   读 llm.js 里文字模型、看图模型的默认值（以及环境变量 AI_PROVIDER／AI_MODEL 若已设），与 aieval/模型指纹.json 里封存的比。
//   不一致＝模型变了，退出码 1 并写明「须全跑回归卷」；回归卷全跑通过后，用 --seal 把新指纹封存。
//   线上环境变量由运维改，这里只能在本机、上线前后各跑一次发现；不连线上、不读任何密钥。
'use strict';
const fs = require('fs'), path = require('path');
const LLM = path.join(__dirname, '..', '..', '..', 'cloudfunctions', 'ai', 'llm.js');
const FP = path.join(__dirname, '..', '模型指纹.json');
function read(src, env) {
  env = env || {};
  const pick = (name, envName1, envName2) => {
    const m = new RegExp('const ' + name + ' = \\{ provider: process\\.env\\.' + envName1 + " \\|\\| '([^']+)', model: process\\.env\\." + envName2 + " \\|\\| '([^']+)' \\}").exec(src);
    if (!m) return null;
    return { provider: env[envName1] || m[1], model: env[envName2] || m[2] };
  };
  return { 文字: pick('TEXT', 'AI_PROVIDER', 'AI_MODEL'), 看图: pick('VISION', 'AI_VISION_PROVIDER', 'AI_VISION_MODEL') };
}
function compare(cur, base) {
  const diffs = [];
  ['文字', '看图'].forEach(k => {
    if (!cur[k]) { diffs.push(k + ' 模型的定义找不到（llm.js 写法变了，探针要跟着改）'); return; }
    if (!base[k] || base[k].provider !== cur[k].provider || base[k].model !== cur[k].model) diffs.push(k + '：封存 ' + (base[k] ? base[k].provider + '/' + base[k].model : '无') + '，现在 ' + cur[k].provider + '/' + cur[k].model);
  });
  return diffs;
}
module.exports = { LLM, FP, read, compare };
if (require.main === module) {
  const cur = read(fs.readFileSync(LLM, 'utf8'), process.env);
  if (process.argv.includes('--seal')) {
    if (!cur['文字'] || !cur['看图']) { console.log('拒绝封存：模型定义读不到'); process.exit(1); }
    fs.writeFileSync(FP, JSON.stringify(cur, null, 1) + '\n'); console.log('封存：文字 ' + cur['文字'].provider + '/' + cur['文字'].model + '，看图 ' + cur['看图'].provider + '/' + cur['看图'].model); process.exit(0);
  }
  const base = fs.existsSync(FP) ? JSON.parse(fs.readFileSync(FP, 'utf8')) : {};
  const diffs = compare(cur, base);
  console.log(diffs.length ? '模型已变，须全跑回归卷（通过后再 --seal）：' + diffs.join('；') : '模型未变：文字 ' + cur['文字'].provider + '/' + cur['文字'].model + '，与封存一致');
  process.exit(diffs.length ? 1 : 0);
}
