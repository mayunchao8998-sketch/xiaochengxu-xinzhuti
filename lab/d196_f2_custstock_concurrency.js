// d196 · 2026-09-23 F2（Codex《完整操作逻辑与人为容错方案》）：客户存货提交幂等 + 并发占位
// ① 同一张表单（reqId）点两次 / 没收到回执重试：只建一张，第二次回原单（again:true）
// ② 两部手机同时提同一辆车：只建一张（按车占位锁，counters 固定 _id，主键唯一 = 原子）
// ③ 同公司两辆车同时提出库、可用存货只够一张：只建一张（出库按公司占位，可用存货核算串行）
// ④ 办完锁即放（counters 里不留 cslock）；上次异常中断留下的锁超过 60 秒当作过期、清掉重拿
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const jobs = () => S.customer_stock_jobs;
const locks = () => (S.counters || []).filter(x => /^cslock_/.test(String(x._id)));
// 2026-09-24 F11：服务端 reqId 要 16–64 位 [A-Za-z0-9_-]（不可猜）——演练里的键按名字 sha1 拼成合规格式，F2 的断言才真的跑到（审核：原来短键全被格式闸拦了）
const RID = s => s ? 'r' + require('crypto').createHash('sha1').update(String(s)).digest('hex').slice(0, 32) : s;
const IN = (truck, reqId) => ({ action: 'submitCustStock', direction: 'in', truck: truck, driver: '司机', driverPhone: '13800000001', rows: [{ spec: 'Φ16×9000', pieces: 10, weight: 20 }], reqId: RID(reqId) });
const OUT = (truck, reqId) => ({ action: 'submitCustStock', direction: 'out', truck: truck, driver: '司机', driverPhone: '13800000001', rows: [{ spec: 'Φ16×9000', pieces: 8, weight: 16 }], reqId: RID(reqId) });

(async () => {
  console.log('\n【d196】F2 客户存货提交幂等 + 并发');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'u-g', _openid: 'o-g', name: '张客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司', companyRole: 'owner' },
    { _id: 'u-g2', _openid: 'o-g2', name: '李员工', role: 'guest', status: 'active', phoneVerified: true, company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司', companyRole: 'staff' }];
  S.customer_stock_jobs = []; S.customer_stock_ledger = []; S.counters = []; S.oplogs = []; S.orders = []; S.plans = [];

  console.log('\n① 幂等');
  let r1 = await call('o-g', IN('晋A10001', 'req-1'));
  let r2 = await call('o-g', IN('晋A10001', 'req-1'));
  ok(r1.ok && r2.ok && (r2.data.again === true || r2.again === true) && r2.data.id === r1.data.id && jobs().length === 1, '同一 reqId 点两次：只建一张，第二次回原单（again）');
  // 2026-09-24 F11 新口径：reqId 是提交人这一次提交的不可猜 ID、绑定提交人（reqResults.openid）——别人（哪怕同公司）带同一个键不回原单，拒
  let r3 = await call('o-g2', IN('晋A10001', 'req-1'));
  ok(!r3.ok && /冲突/.test(r3.msg) && jobs().length === 1, '同公司另一个人带同一个键：拒（F11 键绑提交人，不回别人的单）（' + r3.msg + '）');
  let r4 = await call('o-g', Object.assign(IN('晋A10001', 'req-1'), { driver: '换了司机' }));
  ok(!r4.ok && /内容和上次不一样/.test(r4.msg) && jobs().length === 1, '★ F11 同键不同摘要：拒（' + r4.msg + '），不建');
  ok(locks().length === 0, '④ 办完锁即放');

  console.log('\n② 两部手机同时提同一辆车');
  const [a, b] = await Promise.all([call('o-g', IN('晋A20002', 'req-a')), call('o-g2', IN('晋A20002', 'req-b'))]);
  const n2 = jobs().filter(j => j.truck === '晋A20002').length;
  ok(n2 === 1 && [a, b].filter(x => x.ok).length === 1, '★ 只建一张（' + [a, b].map(x => x.ok ? '建了' : x.msg).join(' ｜ ') + '）');
  ok(locks().length === 0, '并发之后锁都放了');

  console.log('\n③ 同公司两辆车同时提出库，可用只够一张');
  S.customer_stock_ledger.push({ customerOpenid: 'o-g', direction: 'in', spec: 'Φ16×9000', pieces: 10, weight: 20 });   // 结存 20，一张出 16
  const [c, d] = await Promise.all([call('o-g', OUT('晋A30003', 'req-c')), call('o-g2', OUT('晋A30004', 'req-d'))]);
  const outs = jobs().filter(j => j.direction === 'out').length;
  ok(outs === 1 && [c, d].filter(x => x.ok).length === 1, '★ 只建一张出库，另一张被拦（' + [c, d].map(x => x.ok ? '建了' : x.msg).join(' ｜ ') + '）');
  ok(locks().length === 0, '锁都放了');

  console.log('\n④ 过期锁');
  S.counters.push({ _id: 'cslock_stale', kind: 'csLock', t: Date.now() - 5 * 60 * 1000 });
  const crypto = require('crypto');
  const key = 'cslock_truck_' + crypto.createHash('sha1').update('晋A40005').digest('hex').slice(0, 20);
  S.counters.push({ _id: key, kind: 'csLock', t: Date.now() - 5 * 60 * 1000 });
  let r = await call('o-g', IN('晋A40005', 'req-e'));
  ok(r.ok && jobs().some(j => j.truck === '晋A40005'), '上次中断留下的锁（5 分钟前）：清掉重拿，照常提交');
  S.counters.push({ _id: 'cslock_truck_' + crypto.createHash('sha1').update('晋A50006').digest('hex').slice(0, 20), kind: 'csLock', t: Date.now() });
  r = await call('o-g', IN('晋A50006', 'req-f'));
  ok(!r.ok && /正在提交中/.test(r.msg) && !jobs().some(j => j.truck === '晋A50006'), '别人正拿着的锁（刚拿的）：不建，说「正在提交中」（' + r.msg + '）');

  console.log('\n⑤ F2 返修：锁带持有人、只放自己那把；过期锁条件删；填错的不占锁；入库通知兜底运维');
  {
    const k6 = 'cslock_truck_' + crypto.createHash('sha1').update('晋A60006').digest('hex').slice(0, 20);
    S.counters.push({ _id: k6, kind: 'csLock', owner: 'someone-else', t: Date.now() });
    r = await call('o-g', IN('晋A60006', 'req-g'));
    ok(!r.ok && S.counters.some(x => x._id === k6 && x.owner === 'someone-else'), '★ 拿不到锁的这次：不会把别人正拿着的锁删掉');
    S.counters = S.counters.filter(x => x._id !== k6);
    r = await call('o-g', IN('晋A60006', 'req-own'));
    ok(r.ok && !S.counters.some(x => x._id === k6), '正常提交：拿锁、办完、放掉（' + (r.ok ? '建了' : r.msg) + '）');
    const SRC = require('fs').readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), 'utf8');
    ok(/async function csUnlock\(ids, owner\) \{[^\n]*where\(\{ _id: id, owner: owner \}\)\.remove\(\)/.test(SRC), '放锁按 _id + owner 条件删');
    ok(/where\(\{ _id: id, t: _\.lt\(Date\.now\(\) - 60000\) \}\)\.remove\(\)/.test(SRC), '清过期锁按 t 条件删（别人刚重拿的新锁删不掉）');
    // 填错的（件数吨数对不上）先拦、不碰锁：让锁一定拿不到，仍然应当回填错那句话
    const k7 = 'cslock_truck_' + crypto.createHash('sha1').update('晋A70007').digest('hex').slice(0, 20);
    S.counters.push({ _id: k7, kind: 'csLock', owner: 'x', t: Date.now() });
    r = await call('o-g', Object.assign(IN('晋A70007', 'req-h'), { rows: [{ spec: 'Φ16×9000', pieces: 500, weight: 20 }] }));
    ok(!r.ok && /对不上/.test(r.msg), '★ 件数吨数对不上：先拦（' + r.msg + '），不去排队占锁');
    r = await call('o-g', Object.assign(IN('晋A70007', 'req-h2'), { rows: [{ spec: 'Φ16×9000', pieces: 30, weight: 61 }] }));
    ok(!r.ok && /超过 60 吨/.test(r.msg), '一车超 60 吨：先拦（' + r.msg + '）');
    S.counters = S.counters.filter(x => x._id !== k7);
    // 入库审批通知：只有分公司领导时，兜底运维，不推分公司领导
    S.users.push({ _id: 'u-bb', _openid: 'o-bb', name: '分领导', role: 'boss', orgUnit: '运城分公司', status: 'active', phoneVerified: true },
      { _id: 'u-ad', _openid: 'o-ad', name: '运维', role: 'admin', status: 'active', phoneVerified: true });
    ok(/informSigners\(\) : await keeperAudience\(\)/.test(SRC) && !/bossSigners\('', ''\) : await keeperAudience/.test(SRC), '★ 入库审批通知：公司领导，没有就运维（不落到全部领导）');
  }

  const W = require('fs').readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'custstock', 'index.js'), 'utf8');
  // 2026-09-24 F11 新口径：点「提交」时 newReqId()（wx.getRandomValues）；同一轮（内容没改）复用；内容改了或服务端明确回了结果换新（行为核在 d212 ④）
  ok(/newReqId\(\)/.test(W) && /if \(this\._reqKey !== bodyKey\) \{ this\._reqId = ''; this\._reqKey = bodyKey; \}/.test(W) && /this\._reqId = ''; this\._reqKey = '';/.test(W), '前端：点提交时生成不可猜键，同一轮沿用，内容改了 / 有明确结果才换');

  console.log(bad ? ('\n❌ d196 有 ' + bad + ' 处不对') : '\n✅ d196 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
