// -*- coding: utf-8 -*-
// d5422 · 问380 第 5 项：批量卷留出（paperBulk.heldout.json 331 题）登记进 heldout_baseline.json，heldout_gate 能拦留出题混进训练卷。
// 纯函数离线，不跑真模型；只用聚合分，不逐题看留出卷。反证：留出题塞进训练卷（同号／换号）、留出卷被改一字、训练卷头部不对、分数降，都必须红。
// 末行「共 N 项，通过 M，失败 K」。
const fs = require('fs'), path = require('path'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const A = path.join(__dirname, 'aieval'); const GATE = require(path.join(A, 'heldout_gate.js'));
let N = 0, M = 0, K = 0; const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const rd = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const base = rd(path.join(A, 'heldout_baseline.json')); const B = base.papers350 && base.papers350['批量留出'];
ok(!!B && B.total === 331 && B.file === 'bulk/paperBulk.heldout.json' && B.train === 'bulk/paperBulk.json', '1 基线登记了批量留出 331 题（留出卷＋对应训练卷）');
ok(!!B && B.pass >= 0 && B.pass <= B.total, '2 基线分在 0～331 内（' + (B && B.pass) + '/' + (B && B.total) + '）');
ok(GATE.staticCheck350(base, A).red.length === 0, '3 登记后静态检查全绿');
// 临时根目录：复制批量卷，做三条反证
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd5422-')); fs.mkdirSync(path.join(tmp, 'bulk'));
const copy = () => ['paperBulk.json', 'paperBulk.heldout.json'].forEach(n => fs.copyFileSync(path.join(A, 'bulk', n), path.join(tmp, 'bulk', n)));
const only = (b) => { const o = JSON.parse(JSON.stringify(b)); Object.keys(o.papers350).forEach(k => { if (k !== '批量留出') delete o.papers350[k]; }); return o; };
copy(); ok(GATE.staticCheck350(only(base), tmp).red.length === 0, '4 临时根里原样复制：绿');
// 反证一：留出题塞进训练卷
copy(); { const tf = path.join(tmp, 'bulk', 'paperBulk.json'), tr = rd(tf), he = rd(path.join(A, 'bulk', 'paperBulk.heldout.json')); tr.items.push(he.items[0]); fs.writeFileSync(tf, JSON.stringify(tr, null, 1));
  const r = GATE.staticCheck350(only(base), tmp).red; ok(r.some(x => /题号重叠/.test(x)) && r.some(x => /题面重叠/.test(x)), '5 反证：留出题混进训练卷 → 题号、题面重叠都红'); }
// 反证二：同题面换个题号混进训练卷，仍被题面重叠拦住
copy(); { const tf = path.join(tmp, 'bulk', 'paperBulk.json'), tr = rd(tf), he = rd(path.join(A, 'bulk', 'paperBulk.heldout.json')); const x = JSON.parse(JSON.stringify(he.items[0])); x.id = 'ZZ_renamed'; tr.items.push(x); fs.writeFileSync(tf, JSON.stringify(tr, null, 1));
  ok(GATE.staticCheck350(only(base), tmp).red.some(r => /题面重叠/.test(r)), '6 反证：换了题号混进训练卷 → 题面重叠红'); }
// 反证三：留出卷被改动
copy(); { const hf = path.join(tmp, 'bulk', 'paperBulk.heldout.json'), he = rd(hf); he.items[0].q = he.items[0].q + '啊'; fs.writeFileSync(hf, JSON.stringify(he, null, 1));
  ok(GATE.staticCheck350(only(base), tmp).red.some(r => /sha/.test(r)), '7 反证：留出卷被改一字 → sha 不符红'); }
// 反证四：训练卷头部不是 train（留出没剔除的标志）
copy(); { const tf = path.join(tmp, 'bulk', 'paperBulk.json'), tr = rd(tf); tr.split = 'heldout'; fs.writeFileSync(tf, JSON.stringify(tr, null, 1));
  ok(GATE.staticCheck350(only(base), tmp).red.some(r => /split/.test(r)), '8 反证：训练卷头部 split 不是 train → 红'); }
// 反证五：分数降 → 红
{ const sc = { 批量留出: { pass: B.pass - 1, total: B.total } }; const sc0 = Object.keys(base.papers350).reduce((o, k) => (o[k] = { pass: base.papers350[k].pass, total: base.papers350[k].total }, o), {}); sc0['批量留出'] = sc['批量留出'];
  ok(GATE.evaluate350(base, sc0, (base.lastRound350 || 0) + 10).red.length === 1, '9 反证：批量留出降 1 分 → 红'); }
try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0);
