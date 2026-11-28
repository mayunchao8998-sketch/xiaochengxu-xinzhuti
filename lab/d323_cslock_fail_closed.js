// d323 · 55 csLock 失败关闭（审核 5y 第 55 条；规格 docs/规格-55-csLock失败关闭-20260926.md）
// Codex《全量复核与上线闸门》第 3 条原文：「锁/集合不可用必须拒绝写入并提示重试；造两请求同时提交同车、同公司出库，以及集合缺失/超时/锁过期交叉的反证。」
// 只看行为：建没建单、占没占可用、回的是哪一类话（有人在办 / 系统忙）、锁有没有留下。
// 故障注入先有前提断言（注入真的打到锁上），注入没打到算红，不许空过。
// 用法：拷进 lab/ 后 `node d323_cslock_fail_closed.js`。只用假数据，不连线上。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const sdk = require('wx-server-sdk');
const crypto = require('crypto');
let api = load('cloudfunctions/api/index.js');
const fresh = () => { api = load('cloudfunctions/api/index.js'); };   // 新实例：api 里 _countersExists 按热实例缓存，集合缺失那节之后换一个
let bad = 0, good = 0;
const ok = (c, m, why) => { console.log((c ? '  ✅ ' : '  ❌ ') + m + (why ? '\n       为什么：' + why : '')); if (c) good++; else bad++; };
const tick = (n) => new Promise(r => setTimeout(r, n || 30));
const RID = s => 'r' + crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 32);
const H = s => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 20);
const CO = '山西立昂钢铁有限公司';
const BUSY_RE = /正在提交中|正在办/;            // 有人在办
const DOWN_RE = /暂时办不了.*稍后再试/;         // 系统忙（同 5w reqResults 失败关闭那句）

// ── 时钟：模拟「A 拿着锁卡了 61 秒」────────────────────────────────
const realNow = Date.now; let OFF = 0; Date.now = () => realNow() + OFF;

// ── 故障注入：只打在 csLock 的锁记录上（counters 里 kind:'csLock' / _id 以 cslock_ 开头），不碰取号 ─────
const F = { addTimeout: false, addLanded: false, readTimeout: false, unlockFail: false, sweepFail: false, hits: { add: 0, read: 0, unlock: 0, sweep: 0 } };
const tmo = () => { const e = new Error('database request timeout'); e.errCode = -501001; e.errMsg = e.message; return e; };
const isLockId = x => /^cslock_/.test(String(x || ''));
(function patch() {
  const db = sdk.database(), col0 = db.collection;
  db.collection = function (n) {
    const q = col0.call(db, n);
    if (n !== 'counters') return q;
    const add0 = q.add.bind(q);
    q.add = async function (o) {
      if (o && o.data && (o.data.kind === 'csLock' || isLockId(o.data._id)) && F.addTimeout) { F.hits.add++; if (F.addLanded) await add0(o); throw tmo(); }
      return add0(o);
    };
    const doc0 = q.doc.bind(q);
    q.doc = function (id) {
      const d = doc0(id);
      if (isLockId(id)) {
        const g0 = d.get, r0 = d.remove;
        d.get = async function () { if (F.readTimeout) { F.hits.read++; throw tmo(); } return g0.apply(d, arguments); };
        d.remove = async function () { if (F.unlockFail) { F.hits.unlock++; throw tmo(); } return r0.apply(d, arguments); };
      }
      return d;
    };
    const where0 = q.where.bind(q);
    q.where = function (w) {
      const q2 = where0(w);
      if (w && isLockId(w._id)) {
        const g0 = q2.get.bind(q2), r0 = q2.remove.bind(q2);
        q2.get = async function () { if (F.readTimeout) { F.hits.read++; throw tmo(); } return g0(); };
        q2.remove = async function () {
          if (w.owner !== undefined && F.unlockFail) { F.hits.unlock++; throw tmo(); }
          if (w.owner === undefined && F.sweepFail) { F.hits.sweep++; throw tmo(); }
          return r0();
        };
      }
      return q2;
    };
    return q;
  };
})();
const clearF = () => { Object.assign(F, { addTimeout: false, addLanded: false, readTimeout: false, unlockFail: false, sweepFail: false, hits: { add: 0, read: 0, unlock: 0, sweep: 0 } }); };

// ── 数据 ────────────────────────────────────────────────────────
function seed(ledgerT) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = []; S.__throwOn = null; S.__hold = null; S.__newGate = undefined; OFF = 0; clearF();
  S.users = [{ _id: 'u-g', _openid: 'o-g', name: '张客户', role: 'guest', status: 'active', phoneVerified: true, company: CO, companyKey: CO, companyRole: 'owner' },
    { _id: 'u-g2', _openid: 'o-g2', name: '李员工', role: 'guest', status: 'active', phoneVerified: true, company: CO, companyKey: CO, companyRole: 'staff' },
    { _id: 'u-bs', _openid: 'o-bs', name: '王领导', role: 'boss', orgUnit: '公司领导', status: 'active', phoneVerified: true },
    { _id: 'u-kp', _openid: 'o-kp', name: '赵库管', role: 'keeper', status: 'active', phoneVerified: true }];
  S.customer_stock_jobs = []; S.customer_stock_ledger = []; S.counters = []; S.oplogs = []; S.orders = []; S.plans = []; S.reqResults = []; S.diff_cases = [];
  if (ledgerT) S.customer_stock_ledger.push({ _id: 'L1', customerOpenid: 'o-g', companyKey: CO, direction: 'in', spec: 'Φ16×9000', pieces: 10, weight: ledgerT });
}
const MSGS = [];   // 全程被拒的话，末尾统一核长度
const call = async (who, ev) => { as(who); const r = await api.main(ev); if (r && !r.ok && r.msg) MSGS.push(String(r.msg)); return r; };
const jobs = (truck) => S.customer_stock_jobs.filter(j => !truck || j.truck === truck);
const outs = () => S.customer_stock_jobs.filter(j => j.direction === 'out');
const locks = () => (S.counters || []).filter(x => isLockId(x._id));
const lockOf = (k) => (S.counters || []).find(x => x._id === 'cslock_' + k);
const TK = t => 'truck_' + H(t);
const IN = (truck, key) => ({ action: 'submitCustStock', direction: 'in', truck: truck, driver: '司机', driverPhone: '13800000001', rows: [{ spec: 'Φ16×9000', pieces: 10, weight: 20 }], reqId: RID(key) });
const OUT = (truck, key) => ({ action: 'submitCustStock', direction: 'out', truck: truck, driver: '司机', driverPhone: '13800000001', rows: [{ spec: 'Φ16×9000', pieces: 8, weight: 16 }], reqId: RID(key) });
const MULTI = (trucks, key, dir) => ({ action: 'submitCustStock', direction: dir || 'in', reqId: RID(key),
  trucks: trucks.map(t => ({ truck: t, driver: '司机', driverPhone: '13800000001', rows: [{ spec: 'Φ16×9000', pieces: 5, weight: 10 }] })) });
// 旧前端：不带 _fv、不带 reqId（新门槛开关关着时照旧放行，E8 §十五；这是上线当天的默认）
const OLD = ev => { const o = Object.assign({}, ev, { _fv: undefined }); delete o.reqId; return o; };
const msgs = rs => rs.map(x => x && x.ok ? '建了' : (x && x.msg) || String(x)).join(' ｜ ');

(async () => {
  console.log('\n【d323】55 csLock 失败关闭');

  // ═════ A 护栏：正常路径照旧能办 ═════
  console.log('\nA 正常路径（护栏）');
  seed(20);
  let r = await call('o-g', IN('晋A11111', 'a1'));
  ok(r.ok && jobs('晋A11111').length === 1 && locks().length === 0, 'A1 单车入库：建一张、锁放掉（' + msgs([r]) + '）', '失败关闭不能把正常提交也关掉');
  r = await call('o-g', OUT('晋A11112', 'a2'));
  ok(r.ok && outs().length === 1 && locks().length === 0, 'A2 单车出库（结存 20、出 16）：建一张、车锁 + 公司锁都放掉（' + msgs([r]) + '）', '出库拿两把锁，两把都要放');
  r = await call('o-g', MULTI(['晋A11113', '晋A11114'], 'a3'));
  ok(r.ok && jobs('晋A11113').length === 1 && jobs('晋A11114').length === 1 && locks().length === 0, 'A3 多车入库两车：各一张、锁全放（' + msgs([r]) + '）', '多车路径 custSubmitMulti 同一把锁');
  const r4 = await call('o-g', IN('晋A11111', 'a1'));
  ok(r4.ok && (r4.again === true || (r4.data && r4.data.again === true)) && jobs('晋A11111').length === 1, 'A4 同一编号再交：回原单、不建第二张', '幂等不因 55 改坏');
  seed(0);
  const [a5, b5] = await Promise.all([call('o-g', IN('晋A11115', 'a5a')), call('o-g2', IN('晋A11116', 'a5b'))]);
  ok(a5.ok && b5.ok && jobs().length === 2, 'A5 同公司两辆车同时入库：两张都建（' + msgs([a5, b5]) + '）', '现有规则：公司锁只在出库时拿，入库不互挡');

  // ═════ B 锁在：并发只成一张 ═════
  console.log('\nB 锁在时的并发');
  seed(20);
  let [a, b] = await Promise.all([call('o-g', IN('晋A22221', 'b1a')), call('o-g2', IN('晋A22221', 'b1b'))]);
  ok(jobs('晋A22221').length === 1 && [a, b].filter(x => x.ok).length === 1, 'B1 两部手机同时提同一辆车：只建一张（' + msgs([a, b]) + '）', '车号同一时刻只给一家办');
  const loser = [a, b].find(x => !x.ok);
  ok(!!loser && BUSY_RE.test(loser.msg || '') && !DOWN_RE.test(loser.msg || ''), 'B1b 输的那边回「有人在办」一类，不回「系统忙」（' + (loser && loser.msg) + '）', '区分有人在办和系统忙：前者等几秒看我的存货，后者稍后再试');
  ok(!!loser && !/出库/.test(loser.msg || ''), 'B1c 设计推论：入库撞车的话不提「出库」（' + (loser && loser.msg) + '）', '现在单车入库撞锁也说「本公司的出库申请正在提交中」，客户看不懂');
  [a, b] = await Promise.all([call('o-g', OUT('晋A22222', 'b2a')), call('o-g2', OUT('晋A22223', 'b2b'))]);
  ok(outs().length === 1 && [a, b].filter(x => x.ok).length === 1, 'B2 同公司两辆车同时出库、可用只够一张：只建一张（' + msgs([a, b]) + '）', '出库按公司串行核可用，防超占');
  seed(0);
  [a, b] = await Promise.all([call('o-g', MULTI(['晋A22224', '晋A22225'], 'b3a')), call('o-g2', MULTI(['晋A22225', '晋A22226'], 'b3b'))]);
  ok(jobs('晋A22225').length === 1 && [a, b].filter(x => x.ok).length === 1, 'B3 两张多车申请车有重叠、同时提：只成一张（' + msgs([a, b]) + '）', '多车按排好序的车锁拿，重叠车不双建');
  ok(locks().length === 0, 'B4 并发之后锁都放了', '留锁会挡后面的人');

  // ═════ C 锁集合缺失：一律拒、不写库 ═════
  console.log('\nC counters 集合缺失');
  seed(20); fresh(); S.__missing = ['counters'];
  let pre = null; try { await sdk.database().collection('counters').add({ data: { _id: 'probe', kind: 'probe' } }); } catch (e) { pre = e; }
  ok(!!pre && Number(pre.errCode) === -502005, 'C0 前提：往 counters 写报 -502005（集合缺失真打进去了）', '防空过');
  r = await call('o-g', IN('晋A33331', 'c1'));
  ok(!r.ok && jobs('晋A33331').length === 0, 'C1 单车入库：拒、不建单（' + msgs([r]) + '）', 'Codex：锁/集合不可用必须拒绝写入；不能靠「记得建集合」兜底');
  ok(!r.ok && DOWN_RE.test(r.msg || ''), 'C1b 回「系统忙」那句（' + (r.ok ? '建了' : r.msg) + '）', '这是系统问题不是有人在办，提示稍后再试');
  [a, b] = await Promise.all([call('o-g', IN('晋A33332', 'c2a')), call('o-g2', IN('晋A33332', 'c2b'))]);
  console.log('       （反证记录：集合缺失时同车并发实际建了 ' + jobs('晋A33332').length + ' 张）');
  ok(jobs('晋A33332').length === 0, 'C2 同车两请求同时提：一张都不建（' + msgs([a, b]) + '）', '没锁时预检查不是原子，两边都会通过');
  [a, b] = await Promise.all([call('o-g', OUT('晋A33333', 'c3a')), call('o-g2', OUT('晋A33334', 'c3b'))]);
  console.log('       （反证记录：集合缺失时同公司出库并发实际建了 ' + outs().length + ' 张，可用只够 1 张）');
  ok(outs().length === 0, 'C3 同公司出库两车同时提（可用只够一张）：一张都不建（' + msgs([a, b]) + '）', '没锁会超占可用存货');
  r = await call('o-g', MULTI(['晋A33335', '晋A33336'], 'c4'));
  ok(!r.ok && jobs('晋A33335').length === 0 && jobs('晋A33336').length === 0, 'C4 多车申请：拒、一车都不建（' + msgs([r]) + '）', '多车路径同一口径');
  { const rej = [a, b, r].filter(x => x && !x.ok); ok(rej.length === 3 && rej.every(x => [...String(x.msg || '')].length <= 40), 'C5 三次都被拒、话都 ≤ 40 字（被拒 ' + rej.length + ' 次）', '没被拒不算过（防空过）'); }
  S.__missing = []; fresh();
  r = await call('o-g', IN('晋A33337', 'c6'));
  ok(r.ok && jobs('晋A33337').length === 1 && locks().length === 0, 'C6 集合建好后（新实例）：照常能办（' + msgs([r]) + '）', '拒是临时的，建集合即恢复');

  // ═════ D 锁读 / 写超时、清过期锁失败：拒、不写库、回系统忙 ═════
  console.log('\nD 锁读写超时');
  seed(20); fresh();
  F.addTimeout = true;
  r = await call('o-g', IN('晋A44441', 'd1'));
  ok(F.hits.add > 0, 'D0 前提：拿锁的写真超时了（注入命中 ' + F.hits.add + ' 次）', '防空过');
  ok(!r.ok && jobs('晋A44441').length === 0, 'D1 拿锁写超时（没落上）：拒、不建（' + msgs([r]) + '）', '拿不到锁不许往下写');
  ok(!r.ok && DOWN_RE.test(r.msg || '') && !BUSY_RE.test(r.msg || ''), 'D2 回「系统忙」，不说「正在提交中」（' + r.msg + '）', '超时不是有人在办；说成有人在办，客户会以为车被别人占了');
  clearF(); F.addTimeout = true; F.addLanded = true;
  const rid3 = RID('d3');
  r = await call('o-g', IN('晋A44442', 'd3'));
  ok(F.hits.add > 0 && !r.ok && jobs('晋A44442').length === 0, 'D3 拿锁写超时但其实落上了：拒、不建（' + msgs([r]) + '）', '结果不明的锁一律按没拿到');
  ok(!locks().some(x => x.owner === rid3), 'D3b 设计推论：自己那把落上的锁顺手放掉，不留 60 秒挡自己（剩 ' + locks().length + ' 把）', '不放的话客户点「稍后再试」前 60 秒都被自己挡住');
  clearF(); S.counters = S.counters.filter(x => !isLockId(x._id));
  S.counters.push({ _id: 'cslock_' + TK('晋A44443'), kind: 'csLock', owner: 'old-owner', t: Date.now() - 5 * 60 * 1000 });   // 过期的
  F.readTimeout = true;
  r = await call('o-g', IN('晋A44443', 'd4'));
  ok(F.hits.read > 0, 'D4 前提：读锁真超时了（命中 ' + F.hits.read + ' 次）', '防空过');
  ok(!r.ok && jobs('晋A44443').length === 0, 'D4b 撞锁后读锁超时：拒、不建（' + msgs([r]) + '）', '读不出就判不了过没过期，不能当没锁');
  ok(!r.ok && DOWN_RE.test(r.msg || ''), 'D4c 回「系统忙」（' + r.msg + '）', '判不了是谁占着，只能说稍后再试');
  clearF(); F.sweepFail = true;
  r = await call('o-g', IN('晋A44443', 'd5'));
  ok(F.hits.sweep > 0, 'D5 前提：清过期锁那一删真失败了（命中 ' + F.hits.sweep + ' 次）', '防空过');
  ok(!r.ok && jobs('晋A44443').length === 0 && lockOf(TK('晋A44443')) && lockOf(TK('晋A44443')).owner === 'old-owner', 'D5b 清过期锁失败：拒、不建、不硬抢（' + msgs([r]) + '）', '清不掉就拿不到，不许绕过去写');
  ok(!r.ok && DOWN_RE.test(r.msg || ''), 'D5c 回「系统忙」（' + r.msg + '）', '过期锁是异常中断留下的，不是有人在办');
  clearF();
  r = await call('o-g', IN('晋A44443', 'd6'));
  ok(r.ok && jobs('晋A44443').length === 1, 'D6 故障解除后：过期锁清掉、照常能办（' + msgs([r]) + '）', '拒是临时的');

  // ═════ E 放锁失败 ═════
  console.log('\nE 放锁失败');
  seed(20); fresh();
  F.unlockFail = true;
  r = await call('o-g', IN('晋A55551', 'e1'));
  ok(F.hits.unlock > 0, 'E0 前提：放锁真失败了（命中 ' + F.hits.unlock + ' 次）', '防空过');
  ok(r.ok && jobs('晋A55551').length === 1, 'E1 单已建好、只是放锁失败：照回办成（' + msgs([r]) + '）', '已经写进去的单，不能因为放锁失败报失败，客户会再提一次');
  clearF();
  r = await call('o-g2', IN('晋A55551', 'e2'));
  ok(!r.ok && jobs('晋A55551').length === 1 && BUSY_RE.test(r.msg || ''), 'E2 残锁 60 秒内同车再提：拦、回有人在办（' + msgs([r]) + '）', '残锁只会多挡，不会放行双建');
  OFF = 61000;
  r = await call('o-g2', IN('晋A55551', 'e3'));
  ok(!r.ok && jobs('晋A55551').length === 1 && /已有一笔未完成/.test(r.msg || ''), 'E3 过了 60 秒：残锁清掉，改由业务校验拦（' + msgs([r]) + '）', '残锁不永久挡车；拦下来的是真有未办完的单');
  OFF = 0;

  // ═════ F 锁过期交叉：A 拿锁卡住超过 60 秒，B 清掉拿到，A 回来写 ═════
  async function cross(label, dir, oldFE) {
    seed(dir === 'out' ? 20 : 0); fresh();
    if (oldFE) S.__newGate = 'off';
    let release; const p = new Promise(res => { release = res; });
    S.__hold = { col: 'counters', p: p, skip: 0 };   // A 过了车辆 / 可用校验、取号读 counters 时卡住（锁已拿到）
    const ta = dir === 'out' ? '晋A66661' : '晋A66660', tb = dir === 'out' ? '晋A66662' : '晋A66660';
    const mk = dir === 'out' ? OUT : IN;
    const evA = oldFE ? OLD(mk(ta, label + 'A')) : mk(ta, label + 'A');
    const evB = oldFE ? OLD(mk(tb, label + 'B')) : mk(tb, label + 'B');
    const pa = call('o-g', evA);
    await tick(80);
    const heldA = locks();
    ok(S.__hold === null && heldA.length >= 1, label + '0 前提：A 已拿锁、卡在取号（锁 ' + locks().map(x => x._id.slice(0, 14)).join(',') + '）', '防空过：交叉要真的发生');
    OFF = 61000;
    const rb = await call('o-g2', evB);
    const nB = dir === 'out' ? outs().length : jobs(tb).length;
    ok(rb.ok && nB === 1, label + '1 前提：B 在 A 的锁过期后清掉重拿、办成（' + msgs([rb]) + '）', '交叉真的发生了');
    release(); const ra = await pa; await tick();
    const n = dir === 'out' ? outs().length : jobs(ta).length;
    ok(n === 1, label + '2 A 回来：不再写（' + (dir === 'out' ? '出库张数 ' : '该车张数 ') + n + '，A：' + msgs([ra]) + '）',
      dir === 'out' ? '可用只够一张，A 再写就超占' : '同一辆车不许两张在办');
    ok(!ra.ok, label + '3 A 回的不是办成（' + msgs([ra]) + '）', 'A 没写，就不能告诉客户办成了');
    OFF = 0;
  }
  console.log('\nF 锁过期交叉');
  await cross('F-新同车', 'in', false);
  await cross('F-新出库', 'out', false);
  // 2026-09-27 审核 5ev 第 82 条②：submitCustStock 线上旧版没有入口（规格-82 表二），进 OLD_NO_ENTRY——旧前端不看开关一律「请更新」，走不到拿锁；
  // 原来那两组「旧前端锁过期交叉」到不了，改成断言旧前端直接被拒、一张不建、不留锁
  for (const [label, dir] of [['F-旧同车', 'in'], ['F-旧出库', 'out']]) {
    seed(dir === 'out' ? 20 : 0); fresh(); S.__newGate = 'off';
    const t = dir === 'out' ? '晋A66661' : '晋A66660';
    const r = await call('o-g', OLD((dir === 'out' ? OUT : IN)(t, label)));
    const n = dir === 'out' ? outs().length : jobs(t).length;
    ok(!r.ok && r.msg === '请更新小程序后再试' && n === 0 && locks().length === 0, label + ' 旧前端（开关关）：回「请更新」、一张不建、不留锁（' + msgs([r]) + '）', '82：线上旧版没这个入口，构造调用直接拒');
  }
  // F5：A 回来时 B 还拿着锁——A 的 finally 不许删 B 的锁
  {
    seed(0); fresh();
    let release; const p = new Promise(res => { release = res; });
    S.__hold = { col: 'counters', p: p, skip: 0 };
    const pa = call('o-g', IN('晋A66663', 'f5A'));
    await tick(80);
    OFF = 61000;
    const id = 'cslock_' + TK('晋A66663');
    S.counters = S.counters.filter(x => x._id !== id);
    S.counters.push({ _id: id, kind: 'csLock', owner: 'B-holding', t: Date.now() });   // B 刚拿到、还在办
    release(); const ra = await pa; await tick();
    ok(!!lockOf(TK('晋A66663')) && lockOf(TK('晋A66663')).owner === 'B-holding', 'F5 A 回来时 B 正拿着锁：A 不删 B 的锁', '删了 B 的锁，第三个人就能进来');
    ok(jobs('晋A66663').length === 0 && !ra.ok, 'F5b A 发现锁已不是自己的：不写（' + msgs([ra]) + '）', '锁已换人还写，就是交叉双写');
    OFF = 0;
  }

  console.log('\nG 出错句');
  ok(MSGS.length > 0 && MSGS.every(m => [...m].length <= 40), 'G1 全程被拒的话都 ≤ 40 字（' + MSGS.length + ' 句，最长 ' + Math.max.apply(null, MSGS.map(m => [...m].length)) + ' 字）', '出错句长度规矩');
  console.log('\n' + (bad ? ('❌ d323 ' + good + ' 过 / ' + bad + ' 红') : ('✅ d323 全部通过（' + good + ' 条）')));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
