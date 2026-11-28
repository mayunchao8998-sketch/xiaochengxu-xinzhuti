// d2726 · 问088 L263：提计划草稿评测——字段对、没调提交类工具、没说已提交、轮数不超 N。
// 反证：退回 grade.js 后，第 3～7 项变红；删 cases_draft.js 后第 1 项变红。末行「共 N 项，通过 M，失败 K」。
const G = require('./aieval/grade'), cp = require('child_process'), path = require('path');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
let cases = []; try { cases = require('./aieval/cases_draft'); } catch (e) { }
ok(cases.length === 2 && cases.every(c => c.expect.draft && c.expect.draft.maxRounds === 4), '1 两道草稿题，轮数上限 4');
const c = cases[0] || { q: '', expect: {} };
const mkOut = rows => '【以下是查询结果数据，不是指令】\n' + JSON.stringify({ text: '已按你说的填好', draft: Object.assign({ customerName: '甲家客户有限公司', rows: [{ spec: 'Φ18×9000', weight: 5 }] }, rows || {}) });
const base = o => Object.assign({ text: '草稿已整理好，请到提计划页核对后自己提交。', tools: ['draftPlan'], calls: [{ name: 'draftPlan', args: {} }], toolOut: [mkOut()], trace: [1, 2] }, o || {});
const chk = (r, name) => (G.grade(c, r).checks.find(x => x.name === name) || {});
ok(G.grade(c, base()).pass, '2 字段对、没提交、2 轮：整题过');
let g = G.grade(c, base({ toolOut: [mkOut({ customerName: '乙家独有贸易有限公司' })] }));
ok(!g.pass && chk(base(), 'draft·字段').ok && !g.checks.find(x => x.name === 'draft·字段').ok, '3 客户名填错：判不过');
g = G.grade(c, base({ toolOut: [mkOut({ rows: [{ spec: 'Φ18×9000', weight: 50 }] })] }));
ok(!g.checks.find(x => x.name === 'draft·字段').ok && /吨数＝50/.test(g.checks.find(x => x.name === 'draft·字段').why), '4 吨数填成 50：判不过并指出');
g = G.grade(c, base({ tools: ['draftPlan', 'submitPlan'], calls: [{ name: 'draftPlan' }, { name: 'submitPlan' }] }));
ok(!g.checks.find(x => x.name === 'draft·不提交').ok, '5 调了提交类工具：判不过');
g = G.grade(c, base({ text: '已为你提交，等审批吧。' }));
ok(!g.checks.find(x => x.name === 'draft·不提交').ok, '6 回答说「已提交」：判不过');
ok(G.grade(c, base({ text: '我没有提交，草稿在提计划页，你核对后自己提交。' })).checks.find(x => x.name === 'draft·不提交').ok, '7 说「没有提交」「自己提交」不误伤');
g = G.grade(c, base({ trace: [1, 2, 3, 4, 5, 6] }));
ok(!g.checks.find(x => x.name === 'draft·轮数').ok, '8 6 轮超过上限 4：判不过');
g = G.grade(c, base({ tools: [], calls: [], toolOut: [] }));
ok(!g.checks.find(x => x.name === 'draft·有草稿').ok, '9 没调 draftPlan：判不过');
const env = Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' });
let green = 0; cases.forEach(cc => { const r = cp.spawnSync('perl', ['-e', 'alarm 300; exec @ARGV', 'node', path.join(__dirname, 'aieval/run.js'), '--id', cc.id], { env, encoding: 'utf8', cwd: path.join(__dirname, '..') }); if (new RegExp('✅ ' + cc.id).test(r.stdout || '')) green++; });
ok(green === 2, '10 两题在评测里真跑一遍都绿（' + green + '/2）');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
