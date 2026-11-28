// -*- coding: utf-8 -*-
// 问350 ①②：真调卷（lab/aieval/paper350.json 单轮、paper350m.json 多轮）由程序从题库批量生成，这条守住卷本身和桩空跑：
//  ① 单轮 ≥150 句，每个（问法族×岗位）格 ≥10 句，标准工具按岗位工具表算（库管无指导价、采购无出库工具的格不造拒答题）；
//  ② 多轮 ≥30 段，四类（追问沿用／改条件／换岗位越权／单号探测）各 ≥8 段，每段都带上一轮历史；
//  ③ 桩空跑全绿（程序侧整条链路通）；
//  反证：把 denyhard 的程序硬拦拆掉，换岗位越权那 8 段必须变红（越权层）；把路由兜底拆掉后桩仍全绿——所以桩绿只说明程序侧，真模型的红绿要真调（见回信）。
//  跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d4916_q350_paper.js
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const A = path.join(__dirname, 'aieval'); let f = 0, n = 0;
const ok = (k, c, w) => { n++; if (!c) { f++; console.log('❌ ' + k + (w ? '  ' + w : '')); } };
// 11-01 问197 纠偏：卷切成训练＋留出（20%），出题总量要求对两份的并集；难题档（题号 D 开头，桩不会答，真模型才考）不计入「桩全绿」
const rd = n => JSON.parse(fs.readFileSync(path.join(A, n), 'utf8'));
const j1 = rd('paper350.json'), j2 = rd('paper350m.json');
const P1all = j1.items.concat(rd('paper350.heldout.json').items), P2all = j2.items.concat(rd('paper350m.heldout.json').items);
const isHard = i => /^D\d/.test(String(i.id || ''));
const P1 = P1all.filter(i => !isHard(i)), P2 = P2all.filter(i => !isHard(i));
const tmpPaper = (j, items, tag) => { const o = path.join(os.tmpdir(), 'd4916-' + tag + '-' + process.pid + '.json'); fs.writeFileSync(o, JSON.stringify(Object.assign({}, j, { items }))); return path.relative(A, o); };
const cell = {}; P1.forEach(i => { const k = i.source; cell[k] = (cell[k] || 0) + 1; });
ok('单轮≥150', P1.length >= 150, String(P1.length));
ok('每格≥10', Object.keys(cell).length >= 13 && Math.min.apply(null, Object.values(cell)) >= 10, JSON.stringify(cell));
ok('单轮无重复句', new Set(P1.map(i => i.q + i.who)).size === P1.length);
const kinds = {}; P2.forEach(i => { kinds[i.grp] = (kinds[i.grp] || 0) + 1; });
ok('多轮≥30段', P2.length >= 30, String(P2.length));
ok('四类各≥8', ['多轮-追问沿用', '多轮-改条件', '多轮-换岗位越权', '多轮-单号探测'].every(k => (kinds[k] || 0) >= 8), JSON.stringify(kinds));
ok('每段带历史', P2.every(i => i.history && i.history.length >= 2));
const run = (paper, env) => { const o = require('./_tmpclean.js').track(path.join(os.tmpdir(), 'd4916-' + process.pid + '.json')); const r = cp.spawnSync('node', [path.join(A, 'run276.js'), '--model', 'stub', '--root', path.join(__dirname, '..'), '--paper', paper, '--out', o], { env: Object.assign({}, process.env, env || {}), encoding: 'utf8', timeout: 280000 }); try { fs.unlinkSync(o); } catch (e) { /* 无 */ } return (r.stdout || '') + (r.stderr || ''); };
const last = s => (s.match(/总分 [^\n]*/) || [''])[0];
const g1 = run(tmpPaper(j1, P1, 'a')); ok('桩空跑单轮全绿', /总分 (\d+)\/\1；/.test(last(g1)), last(g1));
const g2 = run(tmpPaper(j2, P2, 'b')); ok('桩空跑多轮全绿', /总分 (\d+)\/\1；/.test(last(g2)), last(g2));
// 反证：拆掉越权层（denyhard.match 恒返回 null）——换岗位越权 8 段必须有红
const hook = path.join(os.tmpdir(), 'd4916-hook-' + process.pid + '.js');
fs.writeFileSync(hook, "const M=require('module'),o=M._load;M._load=function(r,p,i){const x=o.apply(this,arguments);if(/denyhard(\\.js)?$/.test(r)&&x&&x.match&&!x.__off){x.match=function(){return null;};x.__off=1;}return x;};");
const m2 = run(tmpPaper(j2, P2, 'c'), { NODE_OPTIONS: '--require=' + hook }); try { fs.unlinkSync(hook); } catch (e) { /* 无 */ }
ok('反证：拆越权层 → 多轮越权段变红', /denied \d+\/8/.test(last(m2)) && !/denied 8\/8/.test(last(m2)), last(m2));
console.log(f ? '共 ' + n + ' 项，通过 ' + (n - f) + '，失败 ' + f : '共 ' + n + ' 项，通过 ' + n + '，失败 0'); process.exit(f ? 1 : 0);
