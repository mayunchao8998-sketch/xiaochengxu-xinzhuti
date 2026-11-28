// -*- coding: utf-8 -*-
// 问1091-07：反证活性核。lab/aieval/反证登记.json 里每一条反证卷：
//   ① 卷文件在、头 20 行写明「拦在哪一层」且与登记的 layer 同词；② 登记了撤闸自检凭据（revert 非空）；
//   ③ 卷里真有撤闸自检的代码痕迹（变体／MUTS／mutant／必须红／错答案 之一）——光写不做不算；
//   ④ 真跑一遍，退出码 0，末 3 行有登记的 tail 格式；带 same 的，「反证 N/N」两数必须相等（全红）。
//   另：lab/ 下凡头 20 行写了「反证」二字的 d79xx 卷，必须在登记里（防新增反证卷漏登记）。
// 用法：node lab/aieval/tools/revgate.js [--no-run]  末行：「反证活性核：共 N 条，通过 M，失败 K」
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const R = path.join(__dirname, '..', '..', '..');
const REG = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '反证登记.json'), 'utf8'));
const NORUN = process.argv.indexOf('--no-run') > 0;
const bad = []; let n = 0, ok = 0;
const head = f => fs.readFileSync(f, 'utf8').split('\n').slice(0, 20).join('\n');
REG.entries.forEach(e => {
  n++; const f = path.join(R, e.drill); const why = [];
  if (!fs.existsSync(f)) why.push('卷文件不在');
  else {
    const h = head(f), src = fs.readFileSync(f, 'utf8');
    const m = /拦在哪一层[^：:]*[：:]\s*([^\n]*)/.exec(h);
    if (!m) why.push('头 20 行没写「拦在哪一层」');
    else if (!String(e.layer).split('＋').some(w => m[1].indexOf(w.slice(0, 4)) >= 0)) why.push('头注的层与登记不同词');
    if (!e.revert) why.push('没登记撤闸自检');
    if (!/变体|MUTS|mutant|必须红|错答案|＝红|UNDO/.test(src)) why.push('卷里没有撤闸自检的代码痕迹');
    if (!NORUN) {
      const r = cp.spawnSync('perl', ['-e', 'alarm 300; exec @ARGV', 'node', f], { cwd: R, encoding: 'utf8', timeout: 330000, env: Object.assign({}, process.env, { NODE_PATH: [path.join(R, 'lab', 'node_modules'), path.join(R, 'node_modules')].join(path.delimiter) }) });
      const tail = String(r.stdout || '').trim().split('\n').slice(-3).join('\n');
      if (r.status !== 0) why.push('退出码 ' + r.status);
      const mm = new RegExp(e.tail).exec(tail);
      if (!mm) why.push('末 3 行不含登记格式');
      else if (e.same && mm[1] !== mm[2]) why.push('反证没全红 ' + mm[1] + '/' + mm[2]);
    }
  }
  if (why.length) bad.push(e.drill + '：' + why.join('；')); else ok++;
});
// 防漏登记
const reged = new Set(REG.entries.map(e => path.basename(e.drill)));
fs.readdirSync(path.join(R, 'lab')).filter(x => /^d79\d\d_.*\.js$/.test(x)).forEach(x => {
  if (/反证/.test(head(path.join(R, 'lab', x))) && !reged.has(x)) { n++; bad.push('lab/' + x + '：头注写了反证但没登记'); }
});
bad.forEach(b => console.log('❌ ' + b));
console.log('反证活性核：共 ' + n + ' 条，通过 ' + ok + '，失败 ' + bad.length);
process.exit(bad.length ? 1 : 0);
