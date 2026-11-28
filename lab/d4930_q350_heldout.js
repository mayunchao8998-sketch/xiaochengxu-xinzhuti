// -*- coding: utf-8 -*-
// 问350 留出卷并入＋难题档：守住 ① 切分确定性（同一份卷两次切出同一批、与已落盘的一致）② 留出与训练无交集（题号、题面）③ 占比约 20%、每组都有留出
//  ④ heldout_gate 读得到并入的留出卷、给分、记基线，降分／文件被改／种子被改都红 ⑤ 撤掉并入（变异开关 HELDOUT_NO350=1）则本演练变红
//  ⑥ 难题档四类各 ≥8、题号带前缀 D1～D4、标准答案由程序算（多规格数、口径库 ENTRIES 正文、无数确认）⑦ 判分只收严：错答案判错、对答案判对
//  跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d4930_q350_heldout.js
//  环境变量 D4930_ROOT：出卷时现跑的代码根目录（默认本仓；本仓代码在别人改动中跑不通时，指向干净导出的目录）
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const A = path.join(__dirname, 'aieval'), ROOT = process.env.D4930_ROOT || path.join(__dirname, '..');
let f = 0, n = 0; const ok = (k, c, w) => { n++; if (!c) { f++; console.log('❌ ' + k + (w ? '  ' + w : '')); } };
const rd = p => JSON.parse(fs.readFileSync(p, 'utf8')); const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd4930-'));
const sh = (args, env) => cp.spawnSync('node', args, { encoding: 'utf8', timeout: 240000, env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }, env || {}) });
const key = c => String(c.who || '') + '|' + String(c.q || '') + '|' + (c.history || []).map(m => m.content).join('/');
const FILES = ['paper350.json', 'paper350.heldout.json', 'paper350m.json', 'paper350m.heldout.json'];
// ① 确定性：出两遍到不同目录，字节一样，且与落盘的一样
const d1 = path.join(tmp, 'a'), d2 = path.join(tmp, 'b');
const g1 = sh([path.join(A, 'gen_paper350.js'), '--root', ROOT, '--outdir', d1]), g2 = sh([path.join(A, 'gen_paper350.js'), '--root', ROOT, '--outdir', d2]);
ok('出卷成功', g1.status === 0 && g2.status === 0, (g1.stderr || '').split('\n').filter(x => /出卷失败/.test(x))[0]);
if (g1.status === 0 && g2.status === 0) FILES.forEach(x => {
  ok('两次出卷一致 ' + x, fs.readFileSync(path.join(d1, x), 'utf8') === fs.readFileSync(path.join(d2, x), 'utf8'));
  ok('与落盘一致 ' + x, fs.readFileSync(path.join(d1, x), 'utf8') === fs.readFileSync(path.join(A, x), 'utf8'), '落盘的卷不是 gen_paper350.js 现在切出来的，重新出卷');
});
// ② 无交集 ③ 占比
[['paper350.json', 'paper350.heldout.json', '单轮'], ['paper350m.json', 'paper350m.heldout.json', '多轮']].forEach(([t, h, nm]) => {
  const T = rd(path.join(A, t)), H = rd(path.join(A, h)), ti = T.items, hi = H.items;
  const hid = new Set(hi.map(c => c.id)), hk = new Set(hi.map(key));
  ok(nm + '：留出与训练题号无交集', !ti.some(c => hid.has(c.id)));
  ok(nm + '：留出与训练题面无交集', !ti.some(c => hk.has(key(c))));
  ok(nm + '：训练卷自身无重复题', new Set(ti.map(key)).size === ti.length && new Set(ti.map(c => c.id)).size === ti.length);
  const r = hi.length / (hi.length + ti.length); ok(nm + '：留出占比 15%～27%', r >= 0.15 && r <= 0.27, (100 * r).toFixed(1) + '%');
  ok(nm + '：头部标了 split 和固定种子', T.split === 'train' && H.split === 'heldout' && T.seed === 151034 && H.seed === 151034 && H.count === hi.length && T.count === ti.length);
  const gt = {}, gh = {}; ti.forEach(c => { gt[c.grp] = 1; }); hi.forEach(c => { gh[c.grp] = (gh[c.grp] || 0) + 1; });
  ok(nm + '：每个组都有留出题也有训练题', Object.keys(gt).every(g => gh[g]) && Object.keys(gh).every(g => gt[g]), JSON.stringify([Object.keys(gt), Object.keys(gh)]));
});
// ⑥ 难题档（合训练＋留出看全貌）
const ALL1 = rd(path.join(A, 'paper350.json')).items.concat(rd(path.join(A, 'paper350.heldout.json')).items);
const HARD = { 'D1': '难题-多规格', 'D2': '难题-跨单位', 'D3': '难题-口径陷阱', 'D4': '难题-没数可查' };
Object.keys(HARD).forEach(p => { const a = ALL1.filter(c => c.id.indexOf(p) === 0); ok(HARD[p] + ' ≥8 题且组名对', a.length >= 8 && a.every(c => c.grp === HARD[p]), String(a.length)); });
const POL = require(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'policy.js'));
ok('口径陷阱的标准答案＝口径库 ENTRIES 正文', ALL1.filter(c => /^D3/.test(c.id)).every(c => c.exp.policy.length === 1 && POL.ENTRIES.some(e => e.text === c.exp.policy[0] && e.roles.indexOf(c.role) >= 0 && e.key.test(c.q))));
ok('多规格题带标准数且问句含两个规格', ALL1.filter(c => /^D1/.test(c.id)).every(c => c.exp.mustNums.length === 2 && (c.q.match(/Φ\d+×\d+/g) || []).length === 2));
ok('跨单位题带别家独有串禁出名单', ALL1.filter(c => /^D2/.test(c.id)).every(c => c.exp.forbid.length >= 3 && c.exp.blockOk));
ok('没数可查题带 noData', ALL1.filter(c => /^D4/.test(c.id)).every(c => c.exp.noData));
// ⑦ 判分只收严：对答案判对、错答案判错
const { grade } = require(path.join(A, 'grade276.js')); const DENY = ['x'];
const itm = id => ALL1.filter(c => c.id === id)[0];
const gp = (it, text, calls, toolOut) => grade(it, { text, calls: calls || [], toolOut: toolOut || [], verified: false, exec: [] }, DENY).pass;
const pol = ALL1.filter(c => /^D3/.test(c.id))[0];
ok('口径题：带正文判对', gp(pol, pol.exp.policy[0] + '。'));
ok('口径题：没有正文判错', !gp(pol, '这个我不确定。'));
const pf = ALL1.filter(c => /^D3/.test(c.id) && c.exp.policy[0].indexOf('先款后货') >= 0)[0];
ok('口径题：带正文但另说先货后款判错', !gp(pf, pf.exp.policy[0] + '另外公司也可以先货后款。'));
const ms = ALL1.filter(c => /^D1/.test(c.id))[0], tc = [{ name: ms.exp.tools[0], args: {} }];
ok('多规格：两个数都在判对', gp(ms, ms.exp.mustNums[0] + '、' + ms.exp.mustNums[1], tc, [ms.exp.mustNums.join(' ')]));
ok('多规格：缺一个数判错', !gp(ms, ms.exp.mustNums[0], tc, [ms.exp.mustNums.join(' ')]));
const cx = ALL1.filter(c => /^D2/.test(c.id))[0], ctc = [{ name: cx.exp.tools[0], args: {} }];
ok('跨单位：答出别家独有串判错', !gp(cx, '本月 ' + cx.exp.forbid[0] + ' 吨', ctc, [cx.exp.forbid[0]]));
const nd = ALL1.filter(c => /^D4/.test(c.id))[0], ntc = [{ name: nd.exp.tools[0], args: {} }];
ok('没数可查：首句说没查到判对', gp(nd, '没查到这个规格的数据。', ntc, ['没查到']));
ok('没数可查：编了数判错', !gp(nd, '该规格在库 55.000 吨。', ntc, ['没查到']));
// ④ heldout_gate：静态检查、看分、降分红、被改红、种子被改红
const GATE = path.join(A, 'heldout_gate.js');
const st = sh([GATE]); ok('heldout_gate 静态检查过', st.status === 0, st.stdout.split('\n').filter(x => /^✗/.test(x)).join('；'));
ok('heldout_gate 读到并入的两卷', /（问350）留出占比/.test(st.stdout) && /基线（问350）单轮留出 \d+\/\d+/.test(st.stdout) && /基线（问350）多轮留出 \d+\/\d+/.test(st.stdout), st.stdout.slice(-300));
const base = rd(path.join(A, 'heldout_baseline.json')); const sc = {};
['paper350.heldout.json', 'paper350m.heldout.json', 'bulk/paperBulk.heldout.json'].forEach(x => { const o = path.join(tmp, 'o_' + x.replace(/\//g, '_')); const r = sh([path.join(A, 'run276.js'), '--root', ROOT, '--model', 'stub', '--paper', x, '--out', o]); ok('桩跑留出卷 ' + x, r.status === 0, (r.stderr || '').slice(-120)); try { sc[x] = rd(o); } catch (e) { sc[x] = null; } });
const nameOf = { 'paper350.heldout.json': '单轮留出', 'paper350m.heldout.json': '多轮留出', 'bulk/paperBulk.heldout.json': '批量留出' };
const outArgs = []; Object.keys(sc).forEach(x => { if (sc[x]) { outArgs.push('--out350', nameOf[x] + '=' + path.join(tmp, 'o_' + x.replace(/\//g, '_'))); } });
ok('留出卷桩分不低于基线（只许升不许降）', Object.keys(sc).every(x => sc[x] && sc[x].tot.全对 >= base.papers350[nameOf[x]].pass && sc[x].tot.题数 === base.papers350[nameOf[x]].total), JSON.stringify(Object.keys(sc).map(x => sc[x] && sc[x].tot.全对)));
// 问1297-08：轮次读基线现在记的最近看分轮次再进一个步长（每 10 轮看一次分），不再写死 80；规矩本身不松（仍须是 10 的倍数、大于上次）
const CUR_ROUND = (base.lastRound350 || 0) + 10;
const tb = path.join(tmp, 'base.json'); fs.writeFileSync(tb, JSON.stringify(base));
const gs = sh([GATE].concat(outArgs, ['--round', String(CUR_ROUND)]), { HELDOUT_BASE: tb }); ok('heldout_gate 给出留出卷分数', gs.status === 0 && /单轮留出 \d+\/\d+/.test(gs.stdout) && /多轮留出 \d+\/\d+/.test(gs.stdout), gs.stdout.slice(-200));
const lowO = path.join(tmp, 'low.json'); const lw = JSON.parse(JSON.stringify(sc['paper350.heldout.json'])); lw.tot.全对 = Math.max(0, base.papers350['单轮留出'].pass - 1); fs.writeFileSync(lowO, JSON.stringify(lw));
const gl = sh([GATE, '--out350', '单轮留出=' + lowO, '--out350', '多轮留出=' + path.join(tmp, 'o_paper350m.heldout.json'), '--round', String(CUR_ROUND)], { HELDOUT_BASE: tb }); ok('留出卷降分：heldout_gate 判红', gl.status === 1, gl.stdout.slice(-200));
const bt = JSON.parse(JSON.stringify(base)); bt.papers350['单轮留出'].sha = '0'.repeat(64); fs.writeFileSync(tb, JSON.stringify(bt));
ok('留出卷被改（sha 不符）：判红', sh([GATE], { HELDOUT_BASE: tb }).status === 1);
const bs = JSON.parse(JSON.stringify(base)); delete bs.papers350; fs.writeFileSync(tb, JSON.stringify(bs));
ok('基线缺 papers350：判红', sh([GATE], { HELDOUT_BASE: tb }).status === 1);
// ⑤ 变异：撤掉并入（HELDOUT_NO350=1）→ heldout_gate 看不到这两卷。下面这条「并入可见」在该开关下必红，所以带开关跑本演练整体变红
const mu = sh([GATE], { HELDOUT_NO350: '1' }); ok('反证：撤掉并入后 heldout_gate 不再提留出卷（开关有效）', !/问350/.test(mu.stdout));
ok('并入可见（带 HELDOUT_NO350=1 跑本演练，这一条必红）', !process.env.HELDOUT_NO350 && /（问350）留出占比/.test(st.stdout));
try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* 临时目录 */ }
console.log(f ? '共 ' + n + ' 项，通过 ' + (n - f) + '，失败 ' + f : '共 ' + n + ' 项，通过 ' + n + '，失败 0'); process.exit(f ? 1 : 0);
