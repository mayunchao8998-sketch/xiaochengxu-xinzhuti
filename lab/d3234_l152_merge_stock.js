// d3234 · 问088 L152：getStock 与 getInboundBatches 合并试点。结论：不合并。
// 本演练证明：开关默认关；开关开不开，各岗位工具表逐字节相同；两个工具岗位名单、数据来源不同，canMerge 拒绝；老工具名照旧在表里。
// 反证：MUT 撤修后必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path'), crypto = require('crypto');
const L = require('./lib_d313x');
const MUTS = {
  switchOn: ['cloudfunctions/ai/assistant.js', "FLAGS.mergeStock = false;", "FLAGS.mergeStock = true;"],
  ignoreRoles: ['cloudfunctions/ai/mergecheck.js', "if (!sameSet(INTENTS[TOOLS[a].intent].roles, INTENTS[TOOLS[b].intent].roles))", "if (false)"],
  ignoreSource: ['cloudfunctions/ai/mergecheck.js', "if (!SOURCE[a] || SOURCE[a] !== SOURCE[b])", "if (false)"],
  dropOld: ['cloudfunctions/ai/assistant.js', "  getInboundBatches: { intent: 'inboundBatches'", "  getInboundBatchesX: { intent: 'inboundBatches'"]
};
const M = process.env.MUT || '';
if (M && !MUTS[M]) { console.log('没有这个反证 ' + M); process.exit(3); }
const ASST = M && MUTS[M][0] === 'cloudfunctions/ai/assistant.js';
if (M && !ASST) L.mutate({ [M]: MUTS[M] });
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load } = require('./load');
const asst = load('cloudfunctions/ai/assistant.js', ASST ? { replace: [{ from: MUTS[M][1], to: MUTS[M][2] }] } : undefined);
const MC = require('../cloudfunctions/ai/mergecheck.js');
const ROLES = ['boss', 'admin', 'sales', 'purchase', 'keeper', 'guest'];
const sig = () => crypto.createHash('sha1').update(JSON.stringify(ROLES.map(r => asst.toolsFor(r)))).digest('hex');
(async () => {
  L.ok(asst.FLAGS.mergeStock === false, '1 合并开关默认关');
  const off = sig();
  asst.FLAGS.mergeStock = true;
  L.ok(sig() === off, '2 开关打开后各岗位工具表逐字节不变（两个库存工具过不了闸，不合并）');
  asst.FLAGS.mergeStock = false;
  L.ok(sig() === off, '3 关回去还是同一份');
  const gs = asst.toolsFor('boss').find(t => t.name === 'getStock');
  L.ok(gs && !(gs.parameters.properties || {}).view, '4 getStock 没有多出 view 参数');
  ROLES.filter(r => r !== 'guest').forEach(r => L.ok(asst.toolsFor(r).some(t => t.name === 'getStock') && asst.toolsFor(r).some(t => t.name === 'getInboundBatches'), '5 ' + r + ' 两个老工具名都在'));
  const c = MC.canMerge(asst.INTENTS, asst.TOOLS, 'getStock', 'getInboundBatches');
  L.ok(c.ok === false && c.why === '岗位名单不同', '6 canMerge 拒绝：岗位名单不同（' + c.why + '）');
  L.ok(MC.SOURCE.getStock !== MC.SOURCE.getInboundBatches, '7 两个工具数据来源不同（结存 vs 先进先出测算）');
  L.ok(!asst.toolsFor('guest').some(t => t.name === 'getInboundBatches') && asst.toolsFor('guest').some(t => t.name === 'getStock'), '8 客户有库存工具、没有批次工具——岗位口径确实不同');
  // 假设岗位名单一致：仍因数据来源不同被拒
  const fake = { stock: { roles: ['boss'] }, inboundBatches: { roles: ['boss'] } };
  const c2 = MC.canMerge(fake, asst.TOOLS, 'getStock', 'getInboundBatches');
  L.ok(c2.ok === false && c2.why === '数据来源不同', '9 岗位一致时也因数据来源不同被拒（' + c2.why + '）');
  L.done(__filename, { switchOn: 1, ignoreRoles: 1, ignoreSource: 1, dropOld: 1 });
})().catch(e => { console.log('失败 抛错 ' + e.stack); process.exit(1); });
