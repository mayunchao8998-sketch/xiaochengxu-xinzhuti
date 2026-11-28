// -*- coding: utf-8 -*-
// d7439 · 问1029-11：离线导出与校验脚本 tools/toolcfg_export.js——
//  ①默认导出＝t1 基线文档（含所有工具说明、目录），再用 --check 校验自己：通过、退出码 0、改动层只有 tools／catalog
//  ②改成非法（描述变长）退出码 1、有「校验不过」③带 --paper：库里文字与考卷题面 8 字连续重合退出码 1，不带或不重合退出码 0
//  ④--parent：与上一版文字相同时改动层为「无」。反证 D7439_MUT：exit（校验不过也退出 0）、paper（不看考卷）必须变红。
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const L = require('./d743x_lib');
L.boot();
const MUT = process.env.D7439_MUT || '';
const c = L.counter();
const TOOLS = path.join(L.ROOT, 'tools');
const FROM = { exit: ["process.exit(r.ok ? 0 : 1);", "process.exit(0);"], paper: ["arg('--paper') ? { papers: papers(arg('--paper')) } : {}", "{}"] };
const script = FROM[MUT] ? L.mutCopy(TOOLS, 'toolcfg_export.js', FROM[MUT][0], FROM[MUT][1], 'd7439') : path.join(TOOLS, 'toolcfg_export.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd7439-'));
process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} });
const run = args => cp.spawnSync(process.execPath, [script].concat(args), { env: process.env, encoding: 'utf8', timeout: 120000, maxBuffer: 64 * 1024 * 1024 });
const w = (n, o) => { const f = path.join(dir, n); fs.writeFileSync(f, JSON.stringify(o)); return f; };
const ex = run([]);
let doc = null; try { doc = JSON.parse(ex.stdout); } catch (e) { /* 下面断言会红 */ }
c.ok(ex.status === 0 && doc && doc.ver === 't1' && doc.layers && doc.layers.tools && Object.keys(doc.layers.tools).length > 10 && doc.layers.catalog, '①默认导出 t1 基线文档（工具 ' + (doc && doc.layers && Object.keys(doc.layers.tools || {}).length) + ' 个）');
const f1 = w('t1.json', doc || {});
let r = run(['--check', f1]);
c.ok(r.status === 0 && /校验通过/.test(r.stdout) && /改动层 (tools|catalog|tools、catalog|catalog、tools)/.test(r.stdout), '①导出文档自己校验通过，退出码 0（' + (r.stdout || '').trim().slice(0, 60) + '）');
const names = Object.keys(doc.layers.tools);
const bad = JSON.parse(JSON.stringify(doc)); bad.ver = 't2'; bad.layers.tools[names[0]].desc += '多出来的字';
r = run(['--check', w('bad.json', bad)]);
c.ok(r.status === 1 && /校验不过/.test(r.stdout) && /比原文长/.test(r.stdout), '②描述变长：退出码 1，说清楚「比原文长」（退出码 ' + r.status + '）');
const seg = '一二三四五六七八九十';
const hit = JSON.parse(JSON.stringify(doc)); hit.ver = 't2'; hit.layers.tools[names[0]].desc = doc.layers.tools[names[0]].desc.slice(0, 5) + seg;
const paper = w('paper.json', ['请问' + seg + '是多少', { q: '别的题' }]);
r = run(['--check', w('hit.json', hit), '--paper', paper]);
c.ok(r.status === 1 && /反特判闸/.test(r.stdout), '③带考卷：与题面 8 字以上重合，退出码 1（' + r.status + '）');
r = run(['--check', w('hit.json', hit)]);
c.ok(r.status === 0, '③不带考卷：同一份文档只过服务端同款校验，退出码 0（' + r.status + '）');
const clean = JSON.parse(JSON.stringify(doc)); clean.ver = 't2';
r = run(['--check', w('clean.json', clean), '--paper', paper]);
c.ok(r.status === 0, '③带考卷但没有重合：退出码 0（' + r.status + '）');
const par = w('par.json', Object.assign({}, doc, { ver: 't1' }));
const same = JSON.parse(JSON.stringify(doc)); same.ver = 't2'; same.parent = 't1';
r = run(['--check', w('same.json', same), '--parent', par]);
c.ok(r.status === 0 && /改动层 无/.test(r.stdout), '④与上一版文字相同：改动层「无」（' + (r.stdout || '').trim().slice(0, 60) + '）');
if (!MUT) L.needRed(c, __filename, 'D7439_MUT', Object.keys(FROM));
c.end();
