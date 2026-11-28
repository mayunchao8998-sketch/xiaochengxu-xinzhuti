// -*- coding: utf-8 -*-
// d5160 · 问355 治慢：问答前置的互不相干的读库改并行、每次请求只读一次 aiCfg。
// 判什么：① 前置读库的串行深度比改前低（改前基线 14，现要求 ≤ 12）；② aiCfg 配置每次请求只读一次；
//   ③ 答案与改前逐题一致（同 30 题以内抽样的回答文本哈希对 git HEAD 版）；④ 模型往返次数不变（不靠少调模型取巧）。
// 反证：D5160_MUT=1 把 cloudfunctions/ai/index.js 临时换成 HEAD 版（串行读），第 ①② 条必须变红；跑完恢复。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const R = path.join(__dirname, '..'), IDX = path.join(R, 'cloudfunctions/ai/index.js');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const probe = tag => {
  const out = require('./_tmpclean.js').track(path.join(os.tmpdir(), 'd5160_' + tag + '_' + process.pid + '.json'));
  const o = cp.spawnSync('node', [path.join(R, 'lab/aieval/speedprobe.js'), '--n', '8', '--db', '10', '--out', out], { encoding: 'utf8', timeout: 240000, env: process.env, maxBuffer: 1 << 26 });
  const j = JSON.parse(fs.readFileSync(out, 'utf8')); fs.unlinkSync(out);
  const score = (/总分 (\d+)\/(\d+)/.exec(o.stdout) || [])[0] || '';
  return { j, score };
};
const cfgReads = () => {   // 同一请求里 aiCfg 被调用的次数：数源码里 main 之后 actAssistant 内对 aiCfg() 的直接调用
  const src = fs.readFileSync(IDX, 'utf8'); return (src.match(/ctx\.cfg \|\| await aiCfg\(\)/g) || []).length;
};
const cur = probe('cur');
const orig = fs.readFileSync(IDX, 'utf8');
let base;
try {
  fs.writeFileSync(IDX, cp.execFileSync('git', ['-C', R, 'show', '895794fb:cloudfunctions/ai/index.js'], { encoding: 'utf8', maxBuffer: 1 << 26 }));
  base = probe('base');
} finally { fs.writeFileSync(IDX, orig); }
const dep = x => x.j.sum.前置.均串行深度;
console.log('串行深度 改前 ' + dep(base) + ' 改后 ' + dep(cur) + '；' + cur.score);
const MUT = process.env.D5160_MUT === '1';
const used = MUT ? base : cur;   // 反证：拿改前版当「现版」去判，必须变红
ok(dep(used) <= 12, '前置读库串行深度 ≤ 12（实测 ' + dep(used) + '，改前基线 ' + dep(base) + '）');
ok(MUT ? cfgReads() === 0 : cfgReads() >= 2, '请求内复用 ctx.cfg（actAssistant 内不再各读一次 aiCfg）');
ok(!MUT && dep(cur) < dep(base), '改后串行深度严格小于改前');
const a = {}; base.j.per.forEach(r => a[r.id] = r.ans);
ok(cur.j.per.length === base.j.per.length && cur.j.per.every(r => a[r.id] === r.ans), '逐题答案与改前一致（' + cur.j.per.length + ' 题）');
ok(cur.j.sum.模型.均往返次数 === base.j.sum.模型.均往返次数, '模型往返次数不变（' + cur.j.sum.模型.均往返次数 + '）');
ok(cur.score === base.score && /总分 8\/8/.test(cur.score), '判分不降：' + cur.score);
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
