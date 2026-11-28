// d508 · 2026-10-03 V1-1 A1 ④（审核定）：多车出提货单建到一半——照 A2 保守双扣，补收敛演练
// 每一步都量三个数（api stockagg 真本）：结存（入 − 出）、有效占用（reservedBySpec）、客户可用（guestView）
// 期望全部手算。底：Φ16×9000 入库 100 吨 50 件；锁价计划两车各 10 吨 5 件。
//   甲 出单成功：结存 80、占用 0、可用 80
//   乙 第一车就建失败：当场放回已锁：结存 100、占用 20、可用 80
//   丙 第二车建失败（多车建到一半）：第一车单已扣结存 90，计划仍出单中占 20 → 可用 70（保守双扣 10 吨，不超卖）
//      兜底扫 10 分钟内不动；过 10 分钟记 issuingPartialAt、审计一条，再扫不重记、不放回
//      运维作废那张半截单 → 再扫放回已锁：结存 100、占用 20、可用 80（与乙一致，双扣 0）
//      再出一次成功：结存 80、占用 0、可用 80（与甲一致）
//   丁 计划上已回填单号、只是标记没清：扫一次清标记，占用 0，不双扣
// 运维「作废半截单」这一步在演练里直接置 voided（作废动作本身的权限 / 留痕另有演练），本件只看占用收敛。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const sdk = require('wx-server-sdk');

// 故障注入（照 d337：只包本文件的 db.collection，不动 lab/stubs）：INJ.addNth = n → 本次起第 n 次 orders.add 抛超时
const INJ = { addNth: 0, seen: 0, hit: 0, hang: false };
{
  const DB = stub.database(), rawCol = DB.collection.bind(DB);
  DB.collection = function (name) {
    const c = rawCol(name);
    if (name === 'orders') {
      const add0 = c.add.bind(c);
      c.add = async function (o) {
        if (INJ.addNth) { INJ.seen++; if (INJ.seen === INJ.addNth) { INJ.hit++; if (INJ.hang) return new Promise(function () {}); const e = new Error('database request timeout (d508)'); e.errCode = -501001; throw e; } }
        return add0(o);
      };
    }
    return c;
  };
}
const api = load('cloudfunctions/api/index.js');
const SA = load('cloudfunctions/api/stockagg.js');
const db = sdk.database();
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); try { return await api.main(ev); } catch (e) { return { ok: false, thrown: e.message }; } };
const timer = async ms => { as(''); return api.main({ Type: 'Timer', nowMs: ms }); };
const SPEC = 'Φ16×9000';
const near = (a, b) => Math.abs(Number(a) - b) < 1e-6;
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const TRUCK = (i) => ({ truckNo: '晋A1111' + i, driver: '司机' + i, driverPhone: '1300000000' + i, driverIdNo: '00000000000000000' + i, rows: [{ cat: '螺纹钢', spec: SPEC, weight: 10, pieces: 5, quotePrice: 3300 }] });
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null;
  S.users = [U('b', 'boss', { orgUnit: '公司领导' }), U('s', 'sales', { orgUnit: '公司领导' }), U('a', 'admin')];
  S.orders = [{ _id: 'IN1', code: 'RK-1', mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: SPEC, weight: 100, pieces: 50 }], totalWeight: 100 }];
  S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.prices = [];
  S.plans = [{ _id: 'P1', _openid: 'o-s', byRole: 'sales', salesOpenid: 'o-s', salesManager: '人s', orgUnit: '公司领导', customerName: '甲', schemeCode: 'JH-P1',
    status: 'locked', lockMode: true, rows: [{ cat: '螺纹钢', spec: SPEC, weight: 20, pieces: 10, quotePrice: 3300 }], totalWeight: 20, planDate: '2026-09-20', rev: 3,
    reviewBy: '原领导', reviewByOpenid: 'o-b', reviewNote: '准', reviewTime: new Date('2026-09-20'), trucks: [TRUCK(1), TRUCK(2)], logs: [], createTime: new Date() }];
  INJ.addNth = 0; INJ.seen = 0; INJ.hit = 0; INJ.hang = false;
}
const plan = () => S.plans.find(p => p._id === 'P1');
const live = () => S.orders.filter(o => o.mode === 'out' && o.planId === 'P1' && o.voided !== true);
async function measure() {
  const list = await SA.stockBySpec(db), left = SA.leftByKey(list), rv = await SA.reservedBySpec(db);
  const k = SA.key(SPEC), gv = SA.guestView(list, rv);
  const g = gv.specs.find(s => SA.key(s.spec) === k);
  return { stock: left[k], occ: rv[k] ? rv[k].w : 0, occP: rv[k] ? rv[k].p : 0, avail: g ? g.left : 0 };
}
const show = m => '结存 ' + m.stock + '、占用 ' + m.occ + '、可用 ' + m.avail;
const is = (m, s, o, a) => near(m.stock, s) && near(m.occ, o) && near(m.avail, a);

(async () => {
  console.log('\n【d508】A1 ④ 出单中占用收敛');
  let m;

  console.log('\n甲 出单成功');
  seed();
  m = await measure();
  ok(is(m, 100, 20, 80), '（前提）锁价批准：' + show(m));
  let r = await call('o-s', { action: 'issuePickup', id: 'P1' });
  m = await measure();
  ok(r.ok && live().length === 2 && plan().issuing === false && !!plan().orderId, '两车两张出库单、计划清出单中、回填单号（' + (r.ok ? 'ok' : r.msg || r.thrown) + '，' + live().length + ' 张）');
  ok(is(m, 80, 0, 80), '★ 收敛：' + show(m) + '（手算 80 / 0 / 80）');

  console.log('\n乙 第一车就建失败');
  seed(); INJ.addNth = 1;
  r = await call('o-s', { action: 'issuePickup', id: 'P1' });
  m = await measure();
  ok(INJ.hit === 1, '（前提）注入打中第一车');
  ok(!r.ok && plan().status === 'locked' && plan().issuing === false && live().length === 0, '当场放回已锁、没有单（' + (r.msg || r.thrown || '') + '）');
  ok(is(m, 100, 20, 80), '★ 收敛：' + show(m) + '（手算 100 / 20 / 80）');

  console.log('\n丙0 第二车建单抛错（函数还活着）：多车建单自己整批回滚');
  seed(); INJ.addNth = 2;
  r = await call('o-s', { action: 'issuePickup', id: 'P1' });
  m = await measure();
  ok(INJ.hit === 1, '（前提）注入打中第二车');
  ok(!r.ok && live().length === 0 && plan().status === 'locked' && plan().issuing === false, '第一车单作废、计划放回已锁（' + (r.msg || r.thrown || '') + '）');
  ok(is(m, 100, 20, 80), '★ 收敛（同乙）：' + show(m));

  console.log('\n丙 第二车建单时函数被平台硬杀（多车建到一半，回滚没跑成）');
  seed(); INJ.addNth = 2; INJ.hang = true;
  const t0 = Date.now();
  as('o-s'); api.main({ action: 'issuePickup', id: 'P1' });   // 不等：第二车 add 永不返回，等同函数被杀在半路
  for (let i = 0; i < 200 && INJ.hit === 0; i++) await new Promise(res => setImmediate(res));
  INJ.addNth = 0;
  m = await measure();
  ok(INJ.hit === 1, '（前提）停在第二车建单');
  ok(live().length === 1 && plan().status === 'approved' && plan().issuing === true && !plan().orderId, '已建一张、计划停在「已批准＋出单中」、没回填单号（建单前先抢锁置已批准；' + live().length + ' 张，' + plan().status + '，issuing ' + plan().issuing + '，orderId ' + (plan().orderId || '无') + '）');
  ok(is(m, 90, 20, 70), 'A2 保守双扣：' + show(m) + '（手算 90 / 20 / 70，少算 10 吨、不超卖）');
  ok(m.avail <= 80 + 1e-9, '不超卖：可用 ' + m.avail + ' ≤ 真实可用 80');
  let back = await timer(t0 + 5 * 60000);
  ok(plan().issuing === true && !plan().issuingPartialAt, '5 分钟：兜底不动');
  await timer(t0 + 11 * 60000);
  const audit = () => S.oplogs.filter(x => /已有部分提货单/.test(JSON.stringify(x))).length;
  ok(plan().issuing === true && !!plan().issuingPartialAt && audit() === 1, '11 分钟：记 issuingPartialAt、审计一条、不自动放回');
  await timer(t0 + 70 * 60000);
  m = await measure();
  ok(audit() === 1 && plan().issuing === true && is(m, 90, 20, 70), '再扫：不重记、仍保守 ' + show(m));
  live().forEach(o => { o.voided = true; });   // 运维作废半截单
  m = await measure();
  ok(is(m, 100, 20, 80), '运维作废半截单后、兜底前：' + show(m) + '（双扣已消）');
  await timer(t0 + 130 * 60000);
  m = await measure();
  ok(plan().status === 'locked' && plan().issuing === false && plan().reviewBy === '原领导', '再扫：放回已锁、批准人留痕照原样');
  ok(is(m, 100, 20, 80), '★ 收敛（同乙）：' + show(m) + '（手算 100 / 20 / 80）');
  r = await call('o-s', { action: 'issuePickup', id: 'P1' });
  m = await measure();
  ok(r.ok && live().length === 2 && plan().issuing === false, '再出一次成功（' + (r.ok ? 'ok' : r.msg || r.thrown) + '）');
  ok(is(m, 80, 0, 80) && m.occP === 0, '★ 收敛（同甲）：' + show(m) + '（手算 80 / 0 / 80，件占用 ' + m.occP + '）');

  console.log('\n丁 已回填单号、标记没清');
  seed();
  r = await call('o-s', { action: 'issuePickup', id: 'P1' });
  plan().issuing = true;   // 模拟清标记那步吞错
  m = await measure();
  ok(is(m, 80, 0, 80), '有单号就不占（occMatch 只认没单号的出单中）：' + show(m));
  await timer(Date.now());
  ok(plan().issuing === false, '兜底清掉旧标记');
  m = await measure();
  ok(is(m, 80, 0, 80), '★ 收敛：' + show(m));

  console.log(bad ? ('\n❌ d508 失败 ' + bad + '/' + n) : ('\n✅ d508 全过 ' + n + '/' + n));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
