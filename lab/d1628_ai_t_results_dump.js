// d1628 · E13补 条5：执行结果 10 帧补样本（真服务端 tradeResults ＋ 真 utils/aiTradeResults.js ＋ 列表页真本）。输出 _data/res_*.json；被 d1623 复用。
// 帧：1 领导正常／2 领导部分／3 领导暂不可用／4 领导空／5 业务经理正常／6 部分／7 单条暂不可用／8 空／9 lite 部分＋单条不可用／10 领导毛利缺金额
const fs = require('fs'), path = require('path');
const H = require('./d1625_ai_t_rich_dump.js');
const OUT = path.join(__dirname, 'render_out', 'ai_t', '_data');
const S = H.F.S;
const rs = (id, task, caseId, scope, org, over) => Object.assign({ _id: id, taskId: task, caseId: caseId, recipientScope: scope, recipientOrgUnit: org, resultVer: 1, asOf: '2026-10-04', quantityMilli: 40000, pendingMilli: 0, grossFen: 100000, paymentStage: 'unknown', createdAt: '2026-10-04T02:00:00.000Z' }, over || {});
async function frame(n) {
  await H.seed(true);
  const boss = n === 1 || n === 2 || n === 3 || n === 4 || n === 10, who = boss ? 'boss' : 'sales';
  const cs = S.ai_trade_cases.find(c => c.type === 'OLD_STOCK_SALE');
  const ut = S.users.find(u => u._openid === 'oT-' + H.WHO[who]);
  const scope = boss ? 'role:boss' : 'role:sales';
  S.ai_trade_results = [];
  if (boss) {
    const q = [40000, 50000, 60400, 36000], g = [700000, 800000, 900000, 466000];   // 合计 186.400 吨、毛利 2,866,000 分＝+2.866 万元
    if (n !== 4) q.forEach((x, i) => S.ai_trade_results.push(rs('r' + i, 'tb' + i, cs._id, scope, ut.orgUnit || '', { quantityMilli: x, grossFen: n === 10 ? null : g[i], pendingMilli: n === 2 && i === 0 ? 12000 : 0 })));
    if (n === 3) S.__throwOn = { ai_trade_results: 'boom' };
  } else if (n !== 8) {
    const mine = S.ai_trade_tasks.filter(t => t.userId === ut._id && t.role === 'sales');
    const base = mine[0];
    ['x1', 'x2', 'x3'].forEach(id => S.ai_trade_tasks.push(Object.assign({}, base, { _id: id })));
    S.ai_trade_results.push(rs('s0', base._id, cs._id, scope, ut.orgUnit || '', { quantityMilli: 40000, pendingMilli: n === 6 || n === 9 ? 8000 : 0 }));
    S.ai_trade_results.push(rs('s1', 'x1', cs._id, scope, ut.orgUnit || '', { quantityMilli: n === 7 || n === 9 ? null : 12000 }));
    S.ai_trade_results.push(rs('s2', 'x2', cs._id, scope, ut.orgUnit || '', { quantityMilli: 25000 }));
  }
  const i = await H.mk('list', who); i.onShow(); await H.flush(); await H.flush(); await H.flush();
  S.__throwOn = null;
  return n === 9 ? Object.assign({}, i, { data: Object.assign({}, i.data, { lite: true }) }) : i;
}
module.exports = { frame };
if (require.main === module) (async () => {
  for (let n = 1; n <= 10; n++) {
    const i = await frame(n);
    fs.writeFileSync(path.join(OUT, 'res_' + (n < 10 ? '0' : '') + n + '.json'), JSON.stringify({ role: n <= 4 || n === 10 ? 'boss' : 'sales', page: 'pages/aitrade/list', variant: 'res_' + n, data: i.data }, (k, v) => typeof v === 'function' ? undefined : v));
    console.log(n, JSON.stringify(i.data.exr && { s: i.data.exr.state, k: i.data.exr.kind, rows: i.data.exr.rows && i.data.exr.rows.map(r => r.map(c => c.k + ':' + c.v).join(',')), items: i.data.exr.items && i.data.exr.items.map(x => x.title + (x.unavailable ? '(暂不可用)' : x.partial ? '(部分)' : '')) }));
  }
  process.exit(0);
})();
