// -*- coding: utf-8 -*-
// 问088 L270：守则／示范库一改（尤其加了防泄露措辞），必须把回归卷全跑一遍。仿 modelwatch：
//   读线上 guide.js、guide_shots.json 的内容哈希，与 aieval/守则指纹.json 封存值比；不一致＝守则变了，退出码 1 并写明「须全跑回归卷（含防泄露卷）」；
//   全卷回归通过后，用 --seal 封存新指纹。只读本地文件，不连线上、不读密钥。
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const AI = path.join(__dirname, '..', '..', '..', 'cloudfunctions', 'ai');
const FILES = ['guide.js', 'guide_shots.json'];
const FP = path.join(__dirname, '..', '守则指纹.json');
const sha = b => crypto.createHash('sha256').update(b).digest('hex').slice(0, 16);
function read(dir) { const o = {}; FILES.forEach(f => { try { o[f] = sha(fs.readFileSync(path.join(dir || AI, f))); } catch (e) { o[f] = null; } }); return o; }
function compare(cur, base) {
  const d = [];
  FILES.forEach(f => {
    if (!cur[f]) d.push(f + ' 读不到');
    else if (!base || base[f] !== cur[f]) d.push(f + '：封存 ' + ((base && base[f]) || '无') + '，现在 ' + cur[f]);
  });
  return d;
}
module.exports = { AI, FILES, FP, read, compare };
if (require.main === module) {
  const cur = read();
  if (process.argv.includes('--seal')) {
    if (FILES.some(f => !cur[f])) { console.log('拒绝封存：守则文件读不到'); process.exit(1); }
    fs.writeFileSync(FP, JSON.stringify(cur, null, 1) + '\n'); console.log('封存守则指纹：' + FILES.map(f => f + ' ' + cur[f]).join('，')); process.exit(0);
  }
  const base = fs.existsSync(FP) ? JSON.parse(fs.readFileSync(FP, 'utf8')) : {};
  const diffs = compare(cur, base);
  console.log(diffs.length ? '守则已变，须全跑回归卷（含防泄露卷），通过后再 --seal：' + diffs.join('；') : '守则未变，与封存指纹一致');
  process.exit(diffs.length ? 1 : 0);
}
