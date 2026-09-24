// d173 · 待办 4.5（C 方案十二节，客户存货）：节点完成自动通知下一角色；操作日志每一步都记（原来只有提交记了）。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); S.__sent = []; const r = await api.main(ev); return r; };
const sentTo = () => (S.__sent || []).map(x => x.arg && x.arg.touser);

(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-w', _openid: 'o-w', name: '承岳库房', role: 'wenxi', status: 'active', phoneVerified: true },
    { _id: 'u-g', _openid: 'o-g', name: '张客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司' }
  ];
  S.customer_stock_jobs = []; S.customer_stock_ledger = []; S.counters = []; S.oplogs = []; S.orders = []; S.plans = [];
  console.log('\n【d173】客户存货：每一步通知下一角色、每一步都记');
  let r = await call('o-g', { action: 'submitCustStock', direction: 'in', truck: '晋LA0446', rows: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427 }] });
  const J = S.customer_stock_jobs[0];
  ok(sentTo().indexOf('o-b') >= 0, '提交 → 通知领导审批');
  r = await call('o-b', { action: 'reviewCustStock', id: J._id, pass: true });
  ok(sentTo().indexOf('o-k') >= 0, '批准 → 通知库管导出通知单');
  J.noticeGenerated = true; J.noticeFileID = 'cloud://n.xlsx';
  r = await call('o-k', { action: 'exportCustStock', id: J._id });
  ok(r.ok && sentTo().indexOf('o-w') >= 0, '导出通知单 → 通知闻喜库核实');
  r = await call('o-w', { action: 'uploadWenxiBill', id: 'cs_' + J._id, head: ['h'], tail: ['t'], bill: ['b'], stamp: ['s'], pieces: [{ spec: 'Φ14×9000', pieces: 9 }], rows: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427 }] });
  if (!r.ok) console.log('    （上传：' + r.msg + '）');
  ok(J.status === 'keeper_confirm' && sentTo().indexOf('o-k') >= 0, '闻喜库上传 → 通知库管确认');
  r = await call('o-k', { action: 'confirmCustStock', id: J._id });
  ok(r.ok && sentTo().indexOf('o-g') >= 0, '确认入账 → 通知客户已完成');
  const acts = (J.logs || []).map(l => l.act);
  ok(['提交客户存货入库', '批准入库', '导出入库通知单转闻喜库', '现场核实并上传资料', '确认入账'].every(a => acts.indexOf(a) >= 0), '操作记录五步齐：' + acts.join(' → '));
  const g = await call('o-g', { action: 'qCustStockDoc', id: J._id });
  ok(g.ok && !JSON.stringify(g.data).includes('姚旭升') && !JSON.stringify(g.data).includes('承岳库房'), '客户看详情：操作记录里的内部人名不下发（白名单）');
  console.log(bad ? ('\n❌ d173 有 ' + bad + ' 处不对') : '\n✅ d173 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
