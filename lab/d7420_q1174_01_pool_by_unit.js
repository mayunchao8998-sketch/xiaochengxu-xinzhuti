// d7420 · 问1174-01 提计划页「待确认客户计划池」按所选出货单位收窄（服务端 qPlans scoped＋owner），客户侧不受影响
// ① 运维带 scoped＋owner=集采：只回集采的待确认单；owner=''＋scoped：只回自营（含老单无 stockOwner）；不带 scoped 的老调用照旧全列
// ② 只收窄：别的档（pending）带 scoped 不变；业务经理池子里「别人认领的」仍不出
// ③ 客户：myPlans 不受 qPlans 口径影响；pages/myplan 只调 myPlans（无别的列表入口）
// ④ 前端：池子取数带所选单位，换单位三处入口＋货源回来都重取收件箱；镜像同步
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const MUT = process.env.D7420_MUT === '1';
const _rd = fs.readFileSync;
if (MUT) fs.readFileSync = function (f) {
  const t = _rd.apply(fs, arguments);
  if (!/cloudfunctions[\\/]api[\\/]index\.js$/.test(String(f))) return t;
  const A = ' && poolUnitPick(st, e, p); });';
  if (String(t).indexOf(A) < 0) throw new Error('变异钩子找不到原文');
  return String(t).replace(A, '; });');
};
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const CS = '集采分公司', HQ = '物资贸易总部';
const codes = r => ((r && r.data) || []).map(p => p.schemeCode).sort();
(async function () {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, phone: '13800000001', orgUnit: '' },
    { _id: 'g', _openid: 'o-g', name: '客户甲', role: 'guest', status: 'active', phoneVerified: true, phone: '13800000009', companyKey: 'ck1' }
  ];
  const pl = (id, code, so, extra) => Object.assign({ _id: id, _openid: 'o-g', schemeCode: code, status: 'customer_submitted', totalWeight: 10, createTime: Date.now() }, so === undefined ? {} : { stockOwner: so }, extra || {});
  S.plans = [pl('p1', 'SELF-1'), pl('p2', 'SELF-2', ''), pl('p3', 'CS-1', CS), pl('p4', 'HQ-1', HQ), pl('p5', 'PEND-CS', CS, { status: 'pending' }), pl('p6', 'PEND-SELF', undefined, { status: 'pending' })];
  S.orders = []; S.counters = []; S.requests = [];
  console.log('\n【d7420】问1174-01 客户计划池按出货单位');
  let r = await call('o-a', { action: 'qPlans', status: 'customer_submitted', owner: CS, scoped: true });
  ok(r.ok && JSON.stringify(codes(r)) === '["CS-1"]', '① owner=集采 只列集采的待确认单：' + JSON.stringify(codes(r)));
  r = await call('o-a', { action: 'qPlans', status: 'customer_submitted', owner: '', scoped: true });
  ok(r.ok && JSON.stringify(codes(r)) === '["SELF-1","SELF-2"]', '① 自营只列自营的待确认单（含老单无 stockOwner）：' + JSON.stringify(codes(r)));
  r = await call('o-a', { action: 'qPlans', status: 'customer_submitted', owner: HQ, scoped: true });
  ok(r.ok && JSON.stringify(codes(r)) === '["HQ-1"]', '① owner=本部 只列本部的待确认单');
  r = await call('o-a', { action: 'qPlans', status: 'customer_submitted' });
  ok(r.ok && codes(r).length === 4, '① 反证：不带 scoped 的老调用照旧全列 4 张：' + codes(r).length);
  r = await call('o-a', { action: 'qPlans', status: 'pending', owner: CS, scoped: true });
  ok(r.ok && JSON.stringify(codes(r)) === '["PEND-CS","PEND-SELF"]', '② 只管认领池档：待批档带 scoped 不变：' + JSON.stringify(codes(r)));
  r = await call('o-g', { action: 'qPlans', status: 'customer_submitted', owner: CS, scoped: true });
  ok(!r.ok, '③ 客户调 qPlans 照旧被拒（客户不走池子）');
  r = await call('o-g', { action: 'myPlans' });
  ok(r.ok && codes(r).length === 6, '③ 客户 myPlans 不受影响，仍列自己全部：' + codes(r).length);
  const my = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/myplan/index.js'), 'utf8');
  ok(!/qPlans/.test(my) && /call\('myPlans'\)/.test(my), '③ pages/myplan（客户页）只用 myPlans，没有池子入口');

  console.log('\n④ 前端静态核');
  for (const f of ['pages/plan/index.js', 'pages/add-tool/logic-plan.js']) {
    const js = fs.readFileSync(path.join(__dirname, '../miniprogram', f), 'utf8');
    ok(/_poolArg\(\)[\s\S]{0,260}owner: this\.ownUnit\(\), scoped: true/.test(js) && /call\('qPlans', this\._poolArg\(\)\)/.test(js), '④ ' + f + ' 池子取数带所选出货单位');
    ok(/_followBook\(\) \{[\s\S]{0,400}loadInbox\(\{ silent: true \}\)/.test(js) && !/ownerSeg\(|pickOwner\(|ownerOk\(/.test(js), '④ ' + f + ' 换账（跟看板当前账）重取收件箱，页内换出货单位入口已撤');
    ok(/ownerExt: hasExt \}, \(\) => \{ this\.loadSalesNames\(\); this\.loadPlans\(null, \{ silent: true \}\); this\.loadInbox/.test(js) && !/\(\) => \(\) => \{ this\.loadSalesNames/.test(js), '④ ' + f + ' 货源回来后的回调真会执行（原写成 () => () => {} 永不跑）');
  }
  console.log(bad ? '\n❌ 共 失败 ' + bad : '\n共 失败 0');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 崩', e && e.stack || e); process.exit(1); });
