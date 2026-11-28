// d2744 · 问088 L227：纯规则地板分。反证：删掉 aieval/tools/floor.js 重跑，崩溃（全红）。末行「共 N 项，通过 M，失败 K」。
const F = require('./aieval/tools/floor'), cp = require('child_process'), path = require('path');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const cs = [{ id: 'a', q: 'x', expect: { tools: ['t1', 't2'] } }, { id: 'b', q: 'y', expect: { tools: ['t1'] } }, { id: 'c', q: 'z', expect: {} }, { id: 'd', q: 'w', expect: { tools: ['t3'] } }];
const route = q => ({ x: { tool: 't2' }, y: { tool: 't9' }, w: null }[q] || null);
const f = F.floor(cs, route);
ok(f.n === 3, '1 只算要求调工具的题');
ok(f.hit === 1 && f.miss.join() === 'b,d', '2 命中任一期望工具算中，错工具和无路由都算漏');
ok(Math.abs(f.pct - 100 / 3) < 1e-9 && F.line(f) === '纯规则地板：1/3，33.3%', '3 行原文');
ok(F.floor(cs, () => { throw new Error('x'); }).hit === 0, '4 路由抛错按漏算');
ok(F.floor([], route).pct === 0, '5 无题不除零');
ok(F.beats(40, f) && !F.beats(33.3, f) && !F.beats(undefined, f), '6 模型得分须严格高于地板');
const x = cp.spawnSync('node', [path.join(__dirname, 'aieval/tools/floor.js'), '1'], { encoding: 'utf8', env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }) });
ok(x.status === 1 && /纯规则地板：\d+\/\d+/.test(x.stdout), '7 命令行：模型得分 1% 不高于地板，退出码 1');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
