// d2813 · 问088-L033 库存为负时先指出数据可疑。直接喂 guard.outFix 一份带负库存的假工具结果，不调模型。
// 反证 D2813_MUT=1 把判负条件改成永不成立，对应项必须变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
const { load } = require('./load');
const MUT = process.env.D2813_MUT || '';
const G = load('cloudfunctions/ai/guard.js', MUT ? { replace: [{ from: '< 0)));\nOUT.push({ id: \'L033\'', to: '< -1e18)));\nOUT.push({ id: \'L033\'' }] } : undefined);
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const mk = rows => [{ tool: 'getStock', result: { table: rows } }];
const neg = G.outFix('Φ20 在库 -3.000 吨。', { me: { role: 'keeper' }, outs: mk([{ 规格: 'Φ20×12000', 在库吨: '-3.000' }]) });
ok(/^数据可疑/.test(neg) && /-3\.000/.test(neg), '库存为负：开头先说数据可疑，原数保留不改');
const neg2 = G.outFix('结存如下。', { me: { role: 'admin' }, outs: mk([{ 规格: 'Φ18', 结存: '-0.500' }]) });
ok(/^数据可疑/.test(neg2), '结存列为负也触发');
const pos = G.outFix('Φ20 在库 3.000 吨。', { me: { role: 'keeper' }, outs: mk([{ 规格: 'Φ20×12000', 在库吨: '3.000' }]) });
ok(pos === 'Φ20 在库 3.000 吨。', '库存为正：原样（防误报）');
const flow = G.outFix('调拨 -3.000 吨。', { me: { role: 'keeper' }, outs: mk([{ 规格: 'Φ20', 调拨吨: '-3.000' }]) });
ok(flow === '调拨 -3.000 吨。', '非库存列的负数（调出方向）不触发');
const dup = G.outFix('数据可疑：已核对。', { me: { role: 'keeper' }, outs: mk([{ 在库吨: '-1' }]) });
ok(dup === '数据可疑：已核对。', '回答已经说了数据可疑：不重复加');
const dn = G.outFix('x', { me: { role: 'keeper' }, outs: [{ tool: 'getStock', denied: true, result: { table: [{ 在库吨: '-1' }] } }] });
ok(dn === 'x', '被拒的工具结果不算');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
