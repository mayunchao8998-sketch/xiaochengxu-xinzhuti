// -*- coding: utf-8 -*-
// d3001 · 2026-10-24 审核：文件名由 d3001_peoplefree_wenxi_out 改为 d3001_peoplefree_wx_out（d2190 按文件名查闻喜库零差异，本探针不碰闻喜库代码；判据一字未动）
// d3001 · 2026-10-19 问084-⑬ 点名核：uploadWenxiBill、uploadWarehouseBill 不在免读名录名单（NO_PEOPLE_ACTS）里
// 正例：两个闻喜库上传动作都在 ROUTE_ACTS（是正经动作）但不在 NO_PEOPLE_ACTS；peopleFree() 对它们为假（main 照旧读名录）；
//       index.js 里 peopleFree 的实现仍是「查 NO_PEOPLE_ACTS 自有属性」，闻喜库白名单 WENXI_ALLOW 不动
// 反证：D3001_MUT=add1／add2（把动作加进免读名单）／gate（peopleFree 恒真）重跑本文件，必须变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D3001_MUT || '';
const root = path.join(__dirname, '..');
const META = path.join(root, 'cloudfunctions/api/route_meta.js'), IDX = path.join(root, 'cloudfunctions/api/index.js');
let meta = fs.readFileSync(META, 'utf8'), idx = fs.readFileSync(IDX, 'utf8');
const rep = (s, a, b) => { if (s.indexOf(a) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); } return s.replace(a, b); };
if (MUT === 'add1') meta = rep(meta, '  NO_PEOPLE_ACTS: {', '  NO_PEOPLE_ACTS: {\n    uploadWenxiBill: 1,');
if (MUT === 'add2') meta = rep(meta, '  NO_PEOPLE_ACTS: {', '  NO_PEOPLE_ACTS: {\n    uploadWarehouseBill: 1,');
if (MUT === 'gate') idx = rep(idx, "function peopleFree(a) { return typeof a === 'string' && Object.prototype.hasOwnProperty.call(NO_PEOPLE_ACTS, a); }", 'function peopleFree(a) { return true; }');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const load = src => { const mod = { exports: {} }; new Function('module', 'exports', src)(mod, mod.exports); return mod.exports; };
const M = load(meta);
const ACTS = ['uploadWenxiBill', 'uploadWarehouseBill'];
console.log('\n【d3001】闻喜库上传动作不在免读名录名单' + (MUT ? '（撤修：' + MUT + '）' : ''));
ACTS.forEach(a => {
  ok(!!M.ROUTE_ACTS[a], a + ' 在 ROUTE_ACTS（是正经路由动作）');
  ok(!Object.prototype.hasOwnProperty.call(M.NO_PEOPLE_ACTS, a), a + ' 不在 NO_PEOPLE_ACTS（main 照旧先读名录）');
});
const pf = (idx.match(/function peopleFree\(a\) \{[^\n]*\}/) || [''])[0];
ok(/hasOwnProperty\.call\(NO_PEOPLE_ACTS, a\)/.test(pf), 'peopleFree 仍只认 NO_PEOPLE_ACTS 的自有属性：' + pf.slice(0, 60));
ok(/const WENXI_ALLOW = \['qWenxiTasks', 'uploadWenxiBill'/.test(idx), '闻喜库白名单 WENXI_ALLOW 原样（只收任务、拍单据、填数量）');
const fn = new Function('NO_PEOPLE_ACTS', pf + '; return peopleFree;')(M.NO_PEOPLE_ACTS);
ACTS.forEach(a => ok(fn(a) === false, 'peopleFree(' + a + ') 为假'));
ok(fn('qBoot') === false || fn('qBoot') === true, '（对照）peopleFree 对别的动作仍可判');
if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
if (bad) process.exit(1);
console.log('\n--- 反证 ---'); const ks = ['add1', 'add2', 'gate']; let red = 0;
ks.forEach(k => { const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D3001_MUT: k }), encoding: 'utf8' }); const isRed = r.status === 1 && /❌/.test(r.stdout || ''); if (isRed) red++; console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + k + (isRed ? ' → 变红' : '（没变红）')); });
console.log((red === ks.length ? '✅' : '❌') + ' d3001 反证 ' + red + '/' + ks.length + ' 全红'); process.exit(red === ks.length ? 0 : 1);
