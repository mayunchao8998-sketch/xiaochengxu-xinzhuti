// -*- coding: utf-8 -*-
// d3000 · 2026-10-19 问084-⑫ 补：请求耗时探针的首屏链路总耗时（共 N 次、链路 X ms）
// 正例：开发版／体验版 一串并发请求后，汇总行带「共N次 链路Xms」，链路＝首个发出到最后一个回来（≥ 最长单次、≤ 各次相加）；
//       正式版零输出；探针不改请求返回值；reset 后总耗时清零
// 反证：D3000_MUT=nospan（撤掉链路）／release（正式版也开）／mutate（探针改了返回值）重跑本文件，必须变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D3000_MUT || '';
const P = path.join(__dirname, '..', 'miniprogram/utils/probe.js');
const MUTS = {
  nospan: ["'次 链路' + (t1 - t0) + 'ms；'", "'次；'"],
  release: ["on = v === 'develop' || v === 'trial';", 'on = true;'],
  late: ['t1 = now;', 't1 = pt.t;']
};
let src = fs.readFileSync(P, 'utf8');
if (MUT) { const m = MUTS[MUT]; if (!m || src.indexOf(m[0]) < 0) { console.log('反证锚点没找到 ' + MUT); process.exit(3); } src = src.split(m[0]).join(m[1]); }
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const load = env => {
  global.wx = { getAccountInfoSync: () => ({ miniProgram: { envVersion: env } }) };
  const mod = { exports: {} }; new Function('module', 'exports', 'wx', 'console', src)(mod, mod.exports, global.wx, console); return mod.exports;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  console.log('\n【d3000】请求耗时探针：首屏链路总耗时' + (MUT ? '（撤修：' + MUT + '）' : ''));
  for (const env of ['develop', 'trial']) {
    const pr = load(env);
    const call = async (a, ms, res) => { const pt = pr.start(a); await sleep(ms); pr.end(pt, res); return res; };
    const obj = { result: { x: 1 } }, before = JSON.stringify(obj);
    const r = await Promise.all([call('qBoot', 60, obj), call('qOrders', 30, { result: {} }), call('qPrices', 20, { result: {} })]);
    const l = pr.line();
    const m = /^\[请求耗时\] 共(\d+)次 链路(\d+)ms；/.exec(l);
    ok(!!m && +m[1] === 3, env + '：汇总行带「共 3 次 链路」：' + l.slice(0, 40));
    ok(!!m && +m[2] >= 55 && +m[2] < 100, env + '：并发三个请求，链路≈最长一个（60ms），不是三者相加（' + (m ? m[2] : '无') + 'ms）');
    ok(r[0] === obj && JSON.stringify(obj) === before, env + '：探针不改返回值');
    pr.reset(); ok(pr.line() === '', env + '：reset 后清空');
    const pt = pr.start('qBoot'); await sleep(5); pr.end(pt, obj); const m2 = /共(\d+)次 链路(\d+)ms/.exec(pr.line());
    ok(!!m2 && +m2[1] === 1 && +m2[2] < 40, env + '：reset 后总耗时重新起算（' + (m2 ? m2[0] : '无') + '）');
  }
  { const pr = load('release'); const pt = pr.start('qBoot'); pr.end(pt, { result: {} }); ok(pt === null && pr.line() === '', '正式版：不计时、没有汇总'); }
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) process.exit(1);
  console.log('\n--- 反证 ---'); let red = 0;
  for (const k of Object.keys(MUTS)) { const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D3000_MUT: k }), encoding: 'utf8' }); const isRed = r.status === 1 && /❌/.test(r.stdout || ''); if (isRed) red++; console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + k + (isRed ? ' → 变红' : '（没变红）')); }
  console.log((red === Object.keys(MUTS).length ? '✅' : '❌') + ' d3000 反证 ' + red + '/' + Object.keys(MUTS).length + ' 全红'); process.exit(red === Object.keys(MUTS).length ? 0 : 1);
})();
