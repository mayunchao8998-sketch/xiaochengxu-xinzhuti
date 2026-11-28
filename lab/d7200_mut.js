// -*- coding: utf-8 -*-
// 问1004 ②③ 撤修反证公共件：正跑要绿；把修法撤掉（muts 里 from→to 替换）再跑必须红；跑完恢复原文件。
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
exports.run = function (name, drill, muts, noteRed) {
  process.env.UNITSTOCK_LEGACY_NEW = '1';
  const go = () => cp.spawnSync('node', [path.join(__dirname, drill)], { env: process.env, encoding: 'utf8', timeout: 280000 });
  const last = r => String((r.stdout || '') + (r.stderr || '')).trim().split('\n').pop();
  let bad = 0;
  const g = go();
  const okG = g.status === 0;
  console.log((okG ? '  ✓ ' : '  ✗ ') + '正跑：' + last(g)); if (!okG) bad++;
  const groups = muts.some(m => m.alone) ? muts.map(m => [m]) : [muts];
  groups.forEach(grp => {
    const baks = grp.reduce((acc, m) => acc.concat([m], (m.also || []).map(x => Object.assign({ why: m.why }, x))), []).map(m => { const f = path.join(ROOT, m.file); return { f, s: fs.readFileSync(f, 'utf8'), m }; });
    try {
      baks.forEach(b => { if (b.s.indexOf(b.m.from) < 0) { console.log('  ✗ 反证锚点没找到：' + b.m.from.slice(0, 50)); bad++; } else fs.writeFileSync(b.f, fs.readFileSync(b.f, 'utf8').replace(b.m.from, b.m.to)); });
      const r = go(); const red = r.status !== 0;
      console.log((red ? '  ✓ ' : '  ✗ ') + '撤修反证（' + grp.map(m => m.why || '撤掉修法').join('＋') + '）必须红：' + last(r)); if (!red) bad++;
    } finally { baks.forEach(b => fs.writeFileSync(b.f, b.s)); }
  });
  console.log(name + (bad ? ' 未通过：' + bad + ' 项失败' : ' 全部通过：' + (1 + groups.length) + ' 项'));
  process.exit(bad ? 1 : 0);
};
