// d2035 · 2026-10-16 审核补漏：智能体事实层（source-facts）的计划也要与订单同口径——寄存货计划（stockOwner 非空）不进自营占用与需求。
// 样本：自营实物剩 5 吨，同规格寄存锁货计划 8 吨 → 原先事实层 实物 5、占用 8、可售 −3，寄存计划进自营确认需求。
// 正例：另有一张自营锁货计划 2 吨，照常占用、照常进需求。寄存办理类消费者（readAll 直读 plans：remind_scan／order_scan）不受影响，仍拿到寄存计划。
// 反证：load replace 去掉 source-facts 的过滤，对应断言必须变红。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S } = require('./load');
const fs = require('fs');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ20×12000', U = '华东分公司', J = x => JSON.stringify(x);
const FILT = "        // 2026-10-16 寄存货（stockOwner 非空）的计划不进自营事实层（占用、需求、可售都按公司自营口径）；readAll 仍原样返回，寄存办理类消费者（remind_scan／order_scan）不受影响\n        if (p.stockOwner) return;\n";
const Q = { scopeKey: 'role:boss', requiredSources: ['orders', 'plans'], optionalSources: [] };
const seed = withOwn => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = []; S.prices = [];
  S.orders = [{ _id: 'in1', code: 'in1', mode: 'in', date: '2026-10-01', voided: false, items: [{ spec: SPEC, weight: 5, pieces: 0 }] }];
  S.plans = [{ _id: 'pc', status: 'locked', mode: 'stock', stockOwner: U, companyKey: 'co-x', rows: [{ spec: SPEC, weight: 8, pieces: 0 }] }]
    .concat(withOwn ? [{ _id: 'po', status: 'locked', mode: 'stock', companyKey: 'co-y', rows: [{ spec: SPEC, weight: 2, pieces: 0 }] }] : []);
};
const run = async rep => {
  const src = load('cloudfunctions/aitrade/source.js');
  // source.js 里 require('./source-facts') 走真文件；反证时把去掉过滤的副本写到临时文件并改接
  const f = await src.readFacts(Q, { maxRows: 100 });
  return f;
};
(async () => {
  console.log('\n【d2035】智能体事实层：寄存计划不进自营占用与需求');
  const SF = path.join(__dirname, '..', 'cloudfunctions/aitrade/source-facts.js');
  // 1 只有寄存锁货计划 8 吨
  seed(false);
  let f = await run();
  let s = (f.stock || [])[0];
  ok(f.complete && s && s.physicalMilli === 5000, '1 自营实物 5 吨（' + (s && s.physicalMilli) + '）');
  ok(s && s.reservedMilli === 0 && s.availableMilli === 5000, '2 占用 0、可售 5 吨，不为负（占用 ' + (s && s.reservedMilli) + '、可售 ' + (s && s.availableMilli) + '）');
  ok(J(f.plans) === '[]' && J(f.demand) === '[]', '3 寄存计划不进自营计划事实、不进确认需求（plans ' + J(f.plans) + '、demand ' + J(f.demand) + '）');
  ok(f.stock.every(x => x.availableMilli >= 0), '4 任何规格可售都不为负');
  // 2 正例：自营锁货计划 2 吨 + 寄存 8 吨
  seed(true);
  f = await run(); s = (f.stock || [])[0];
  ok(s && s.reservedMilli === 2000 && s.availableMilli === 3000, '5 正例：自营计划占用 2 吨、可售 3 吨，寄存 8 吨不混入（占用 ' + (s && s.reservedMilli) + '、可售 ' + (s && s.availableMilli) + '）');
  ok(f.plans.length === 1 && f.plans[0].id === 'po' && f.demand.length === 1 && f.demand[0].planRef === 'po' && f.demand[0].level === 'confirmed_order' && f.demand[0].quantityMilli === 2000, '6 正例：自营计划照常进计划事实与确认需求（' + J(f.demand.map(d => d.planRef + ':' + d.quantityMilli)) + '）');
  // 3 办理类消费者：readAll 直读 plans 仍含寄存计划
  const ra = await load('cloudfunctions/aitrade/source.js').readAll('plans', {}, { maxRows: 100 });
  ok(ra.complete && J(ra.rows.map(p => p._id).sort()) === J(['pc', 'po']), '7 readAll(plans) 仍原样带寄存计划，寄存办理类消费者（remind_scan／order_scan）不丢任务（' + J(ra.rows.map(p => p._id)) + '）');
  // 4 反证：去掉过滤（临时副本，不动仓库）
  const orig = fs.readFileSync(SF, 'utf8');
  if (orig.indexOf(FILT) < 0) throw new Error('找不到过滤原文');
  const tmp = path.join(__dirname, '..', 'cloudfunctions/aitrade/source-facts.js');
  const origRead = fs.readFileSync; let red = 0;
  try {
    fs.readFileSync = function (p) { const t = origRead.apply(this, arguments); return (String(p) === tmp && typeof t === 'string') ? t.split(FILT).join('') : t; };
    const nf = load('cloudfunctions/aitrade/source-facts.js');
    seed(false);
    const src2 = load('cloudfunctions/aitrade/source.js');
    // 直接用无过滤版 derive 对同一份读取结果推导
    const res = {}; for (const n of ['orders', 'plans']) res[n] = await src2.readAll(n, {}, { maxRows: 100 });
    const g = nf.derive(res, '2026-10-16'), gs = g.stock[0];
    const c1 = gs.reservedMilli === 8000 && gs.availableMilli === -3000, c2 = g.plans.length === 1 && g.demand.length === 1;
    ok(c1, '8 反证：去掉过滤，占用 ' + gs.reservedMilli + '、可售 ' + gs.availableMilli + '（−3 吨）→ 断言 2 会红'); if (c1) red++;
    ok(c2, '9 反证：去掉过滤，寄存计划进了计划事实与确认需求（' + g.plans.length + '、' + g.demand.length + '）→ 断言 3 会红'); if (c2) red++;
  } finally { fs.readFileSync = origRead; }
  console.log('  反证共 ' + red + ' 条判定会变红');
  ok(red === 2, '10 反证红数＝2');
  console.log(bad ? '\n❌ d2035 有 ' + bad + ' 处不对' : '\n✅ d2035 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
