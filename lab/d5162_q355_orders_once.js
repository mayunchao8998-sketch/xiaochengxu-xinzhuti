// -*- coding: utf-8 -*-
// d5162 · 问355-2：一次请求只读一遍订单表（预取／工具、自有范围视图、限定语 limnote 共用同一份原表）。
// 判什么：① 订单表读库次数比改前少（paper350 抽 30 题，改前基线 = 733eacc4 的 data.js／index.js／limnote.js）；
//   ② 逐题答案与改前完全一致（md5 对 30 题，覆盖业务经理自有范围、分公司领导本单位、公司领导、库管、物采等岗位）；③ 判分不降；④ 模型往返次数不变。
// 反证：D5162_MUT=1 把三个文件换回改前版充当「现版」，① 必须变红；跑完恢复。末行「共 N 项，通过 M，失败 K」。
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const R = path.join(__dirname, '..'), BASE = '733eacc4';
const FILES = ['cloudfunctions/ai/data.js', 'cloudfunctions/ai/index.js', 'cloudfunctions/ai/limnote.js'].map(f => path.join(R, f));
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const probe = tag => {
  const out = require('./_tmpclean.js').track(path.join(os.tmpdir(), 'd5162_' + tag + '_' + process.pid + '.json'));
  const o = cp.spawnSync('node', [path.join(R, 'lab/aieval/speedprobe.js'), '--n', '30', '--db', '0', '--out', out], { encoding: 'utf8', timeout: 280000, env: process.env, maxBuffer: 1 << 26 });
  const j = JSON.parse(fs.readFileSync(out, 'utf8')); fs.unlinkSync(out);
  return { j, score: (/总分 (\d+)\/(\d+)/.exec(o.stdout) || [])[0] || '' };
};
const cur = probe('cur');
const saved = FILES.map(f => fs.readFileSync(f, 'utf8'));
let base;
try {
  FILES.forEach(f => fs.writeFileSync(f, cp.execFileSync('git', ['-C', R, 'show', BASE + ':' + path.relative(R, f)], { encoding: 'utf8', maxBuffer: 1 << 26 })));
  base = probe('base');
} finally { FILES.forEach((f, i) => fs.writeFileSync(f, saved[i])); }
const MUT = process.env.D5162_MUT === '1', used = MUT ? base : cur;
const rd = x => x.j.sum.订单表.均读次数;
console.log('订单表均读次数 改前 ' + rd(base) + ' 改后 ' + rd(cur) + '；' + cur.score);
ok(rd(used) < rd(base) || (!MUT && rd(cur) <= 1), '订单表每题读库次数不超过 1（实测 ' + rd(used) + '，改前 ' + rd(base) + '）');
ok(MUT ? false : rd(cur) < rd(base) || rd(base) <= 1 && rd(cur) <= rd(base), '不比改前多读（' + rd(cur) + ' ≤ ' + rd(base) + '）');
const a = {}; base.j.per.forEach(r => a[r.id] = r.ans);
ok(cur.j.per.length === base.j.per.length && cur.j.per.length >= 30 && cur.j.per.every(r => a[r.id] === r.ans), '逐题答案与改前完全一致（' + cur.j.per.length + ' 题）');
ok(cur.j.sum.模型.均往返次数 === base.j.sum.模型.均往返次数, '模型往返次数不变');
ok(cur.score === base.score && /总分 (\d+)\/\1/.test(cur.score), '判分不降：' + cur.score);
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
