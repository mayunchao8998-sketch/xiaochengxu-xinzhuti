// -*- coding: utf-8 -*-
// d2703 · 问089-6-03 守则拆「常驻口径＋各类口径块」：每个岗位每一类的注入总长、示范条数都不超过改前；拆出的文字在原守则里逐段能找到。
// 基线：lab/d2703_baseline.json（改前 abbff700 的 guideBlock 长度和示范条数，254 句 × 5 个会带守则的岗位）。
// 反证：D2703_MUT=<k> 子进程重跑，改 guide.js 一处，对应项必须变红。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2703_MUT || '';
const GP = path.join(__dirname, '..', 'cloudfunctions/ai/guide.js');
const MUTS = {
  add_text: ["return [ls[0]].concat(", "return [ls[0], 'G10. 新写的一条口径，原守则里没有。'].concat("],
  drop_g6: ["const KEEP_G = ['G3', 'G6', 'G7', 'G8'];", "const KEEP_G = ['G3', 'G7', 'G8', 'G9'];"],
  drop_keep: ["const KEEP_G = ['G3', 'G6', 'G7', 'G8'];", "const KEEP_G = ['G3', 'G7', 'G8'];"],
  shots_up: ["{ n: 2 }", "{ n: 3 }"],
  union_off: ["cs.forEach(c => BLOCK_G[c].forEach(g => want.add(g)));", "BLOCK_G[cs[0]].forEach(g => want.add(g));"],
  unknown_cat_slim: ["if (!cs.length || cs.some(c => !BLOCK_G[c])) return GUIDE_DELTA;", "BLOCK_G['客户'] = BLOCK_G['计划'] = BLOCK_G['运费'] = BLOCK_G['闲聊'] = [];\n  if (!cs.length) return GUIDE_DELTA;"]
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith('cloudfunctions/ai/guide.js')) return t;
    if (t.indexOf(m[0]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    return t.split(m[0]).join(m[1]);
  };
  const Module = require('module'); require('./load');
  const mod = new Module(GP, module); mod.filename = GP; mod.paths = Module._nodeModulePaths(path.dirname(GP)); mod._compile(fs.readFileSync(GP, 'utf8'), GP); mod.loaded = true; require.cache[GP] = mod;
}
require('./load');
const G = require(GP);
const B = JSON.parse(fs.readFileSync(path.join(__dirname, 'd2703_baseline.json'), 'utf8'));
const ME = { boss: { role: 'boss', orgUnit: '公司领导' }, bossU: { role: 'boss', orgUnit: '一分公司' }, admin: { role: 'admin' }, sales: { role: 'sales' }, purchase: { role: 'purchase' } };
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\n【d2703】守则拆分：注入总长和示范条数都不超过改前' + (MUT ? '（撤修：' + MUT + '）' : ''));
const qs = Object.keys(B.data);
const shotsOf = t => (t.match(/示范 \d+\n(?:岗位|问题)：/g) || []).length;   // 2026-10-24 d2703：同岗位示范省掉岗位行，示范头后直接是「问题：」，两种写法都数
let n = 0, over = [], shotOver = [], shorter = 0, totalOld = 0, totalNew = 0;
const perRole = {};
qs.forEach(q => Object.keys(B.data[q]).forEach(rn => {
  const [oldLen, oldShots] = B.data[q][rn];
  const t = G.guideBlock(ME[rn], q);
  n++; totalOld += oldLen; totalNew += t.length;
  const r = perRole[rn] = perRole[rn] || { o: 0, w: 0, c: 0 }; r.o += oldLen; r.w += t.length; r.c++;
  if (t.length > oldLen) over.push(rn + '｜' + q + '：' + oldLen + '→' + t.length);
  if (shotsOf(t) > oldShots) shotOver.push(rn + '｜' + q);
  if (t.length < oldLen) shorter++;
}));
ok(B.head === 'abbff700' && qs.length >= 200, 'g0 基线来自改前 abbff700，题数 ' + qs.length);
ok(over.length === 0, 'g1 每个岗位每一类：注入总长 ≤ 改前（' + n + ' 项，超出 ' + over.length + (over.length ? '：' + over.slice(0, 3).join('；') : '') + '）');
ok(shotOver.length === 0, 'g2 示范条数 ≤ 改前（超出 ' + shotOver.length + '）');
ok(shorter > 0 && totalNew < totalOld, 'g3 有实际收窄：' + shorter + ' 项变短，合计 ' + totalOld + '→' + totalNew);
Object.keys(perRole).forEach(rn => console.log('     ' + rn + '：平均 ' + Math.round(perRole[rn].o / perRole[rn].c) + '→' + Math.round(perRole[rn].w / perRole[rn].c) + ' 字（' + perRole[rn].c + ' 句）'));
// 拆出的文字逐段在原守则里找得到
const D = G.GUIDE_DELTA;
const probes = ['价格报价多少', '这个月毛利多少', '压货利息', '唐山行情会涨吗', '赔了多少', '库存货值多少', '客户欠款亏损'];
let foundAll = true;
probes.forEach(q => G.deltaFor(q).split('\n').forEach(l => { if (D.indexOf(l) < 0) foundAll = false; }));
ok(foundAll, 'g4 拆出的每一行都能在原 GUIDE_DELTA 里逐字找到');
ok(D.length === 545 && D.split('\n').length === 10, 'g5 GUIDE_DELTA 本身原样保留（545 字、10 行；问1166-03 去「待核」只删不加，改前 548）');
const full = G.deltaFor('赔了多少') === D && G.deltaFor('客户欠款亏损') === D && G.deltaFor('今天天气') === D;
ok(full, 'g6 分不出类或带表外类别时给全部（等于改前）');
ok(['G3', 'G6', 'G7', 'G8'].every(g => G.deltaFor('唐山行情会涨吗').indexOf(g + '. ') >= 0 && G.deltaFor('Φ16 报价多少').indexOf(g + '. ') >= 0), 'g7 常驻 G3、G6、G7、G8 每类都在');
const need = [['Φ16 报价多少', ['G1', 'G2', 'G5']], ['这个月毛利多少', ['G1', 'G2', 'G4', 'G9']], ['库存货值多少', ['G2', 'G9']], ['压货利息多少', ['G1', 'G2', 'G4', 'G9']], ['报价能不能赚', ['G1', 'G2', 'G4', 'G5', 'G9']]];
ok(need.every(([q, gs]) => gs.every(g => G.deltaFor(q).indexOf(g + '. ') >= 0)), 'g8 各类要带的块都带了（价格、盈利、库存）');
ok(['sales', 'purchase', 'admin', 'boss'].every(rn => G.guideBlock(ME[rn], '今天天气') === '') && G.guideBlock({ role: 'keeper' }, '毛利多少') === '' && G.guideBlock({ role: 'guest' }, '毛利多少') === '', 'g9 不触发的问句和库管、客户仍不带守则');
if (!MUT) {
  const reds = Object.keys(MUTS).map(k => {
    const o = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D2703_MUT: k }), encoding: 'utf8', timeout: 120000 });
    const red = o.status !== 0 && /❌/.test(o.stdout) && !/撤修锚点没找到/.test(o.stdout);
    console.log('  ' + (red ? '✅' : '❌') + ' 反证 ' + k + '：撤掉后' + (red ? '变红' : '没变红'));
    if (!red) bad++;
    return red;
  });
  console.log(bad ? '\n❌ d2703 有 ' + bad + ' 处不过' : '\n✅ d2703 正例全过，反证 ' + reds.filter(Boolean).length + '/' + reds.length + ' 全红');
}
process.exit(bad ? 1 : 0);
