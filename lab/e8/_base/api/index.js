// 统一写入口：所有会改数据的操作都从这里走
// 前端只读，集合权限设为「所有用户可读，仅管理端可写」，前端藏按钮才算数
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const crypto = require('crypto');

// ---------- 写库前统一净化：递归剔除 undefined 字段（2026-09-19） ----------
// 起因：JH-202609-003 上传出库单在真机报「上传失败」，云日志又翻不到。查明云库 update/set/add
// **不接受文档里含 undefined 的字段**，整条写入会抛非业务异常、掉进兜底。这个坑在**每一条写库路径**
// 上都埋着（bills/logs 里带进老的脏字段、某个可选字段没赋值都会中招），不是某个函数的问题——
// 所以在 db 这一层统一净化：任何 add/update/set 之前把 data 里的 undefined 递归删掉，一处生效、全局兜住。
// 关键：数据库命令（_.inc/_.push 等）、serverDate、Date **原样保留，绝不拆**——只动"纯对象/数组"。
function stripUndef(v) {
  if (v === null || typeof v !== 'object') return v;
  if (v instanceof Date) return v;
  // 数组里的 undefined 不能原样留（云库也不接受），转成 null——跟 JSON.stringify、跟云库一致；
  // 不能用删元素的办法（会改长度、错位）。对象是删键，数组是补 null，两种语义分开处理。
  if (Array.isArray(v)) return v.map(function (x) { const s = stripUndef(x); return s === undefined ? null : s; });
  if (v.constructor !== Object) return v;   // 命令 / serverDate / 类实例：原样，不重建（重建会丢原型、毁命令）
  const o = {};
  // 用 Reflect.ownKeys 而不是 Object.keys：数据库命令（桩里用 Symbol 键标记 push/inc 等）也是纯对象，
  // 只拷字符串键会把那个 Symbol 标记丢掉，命令就退化成普通对象、写坏数据（2026-09-19 被 29 条演练抓到）。
  Reflect.ownKeys(v).forEach(function (k) {
    const s = stripUndef(v[k]);
    if (s !== undefined) o[k] = s;           // undefined 整个丢弃：云库不接受
  });
  return o;
}
function cleanArg(a) {
  // add/update/set 的入参都是 { data: {...} }（可能还带 multi 等）；只净化 data
  if (a && typeof a === 'object' && a.data && typeof a.data === 'object') {
    return Object.assign({}, a, { data: stripUndef(a.data) });
  }
  return a;
}
// 把集合链上的对象包一层：add/update/set 调用前净化入参；链式返回的对象继续包，Promise 原样放行
function wrapChain(target) {
  if (!target || (typeof target !== 'object' && typeof target !== 'function')) return target;
  return new Proxy(target, {
    get: function (t, prop, recv) {
      const val = Reflect.get(t, prop, recv);
      if (typeof val !== 'function') return val;
      return function () {
        const args = Array.prototype.slice.call(arguments);
        if ((prop === 'add' || prop === 'update' || prop === 'set') && args.length) args[0] = cleanArg(args[0]);
        const r = val.apply(t, args);
        if (r && typeof r.then === 'function') return r;             // Promise：await 出来的是数据，不包
        if (r && (typeof r === 'object' || typeof r === 'function')) return wrapChain(r);
        return r;
      };
    }
  });
}
// db 只在 collection / runTransaction 两处进链；command、serverDate 等原样透出
function wrapWrites(rawDb) {
  return new Proxy(rawDb, {
    get: function (t, prop, recv) {
      if (prop === 'collection') return function (n) { return wrapChain(t.collection(n)); };
      if (prop === 'runTransaction') return function (fn) {
        return t.runTransaction(function (tx) {
          return fn(new Proxy(tx, { get: function (tt, p, rr) {
            if (p === 'collection') return function (n) { return wrapChain(tt.collection(n)); };
            return Reflect.get(tt, p, rr);
          } }));
        });
      };
      return Reflect.get(t, prop, recv);
    }
  });
}
// 仅供演练验证净化逻辑用（生产不调用）：sanitize 坐在所有写库路径上，命令/serverDate/Date/嵌套/ null
// 被改坏是静默的、只会写出错数据，必须能单测穿透不变（aa审核 2026-09-19 盯这条）。
exports._stripUndef = stripUndef;

const db = wrapWrites(cloud.database());
const _ = db.command;

const USERS = 'users';
const ORDERS = 'orders';
const REQUESTS = 'requests';
const PRICES = 'prices';
const COUNTERS = 'counters';

// 出库单号 ＝ 提货单号：SJTH-YYYYMM-NNN（山晋提货 ＋ 年月 ＋ 当月第几批，2026-08-27 用户定）。
// 原来那套「出库单」CK＋YYYYMMDD＋当日序号已停用——对外只出提货申请单，不再出出库单，
// 单号必须和纸质提货单上印的一致，否则大表按提货单号对账时两边永远对不上。
// 入库、直发不变，仍按日取号（RK/ZF ＋ YYYYMMDD ＋ 当日序号）。
const CODE_PREFIX = { in: 'RK', out: 'SJTH-', direct: 'ZF' };
// 按「月」发流水号的单据类型；未列出的按「日」。出库改月度是因为提货单号本来就是当月第几批。
const CODE_BY_MONTH = { out: true };

// 单据编号：独立 counters 集合 + 事务原子取号，杜绝并发撞号。编号唯一性是硬约束，设计如下：
//  · counters 集合存在 → 只走事务取号（失败重试；仍失败就报错让用户重试，绝不退回 count()+1，
//    因为 count()+1 会和计数器口径分叉、可能发重复号——宁可让用户重试，也不发重号）；
//  · counters 集合确实不存在（全账号一致）→ 全程用 count()+1，各实例口径一致、也不互撞。
// 计数器首次使用按「当天已有单量」播种，兼容历史 count()+1 生成的旧号，绝不复用。
// 只有「集合不存在」这类错误才切到 count()+1；瞬时错误一律重试/报错，避免个别实例误退回造成撞号。
let _countersExists = null;   // null=未知；true/false 按热实例缓存（集合是否存在是全局一致的）
function _looksAbsent(e) {
  const s = String((e && (e.errMsg || e.message)) || e || '');
  // counters 的 key 是按天的，每天第一次取号那个「文档」必然不存在——
  // 「document does not exist」也含 not exist，原来会被误判成「集合不存在」，
  // 于是热实例把 _countersExists 永久置 false，原子取号一次都跑不到、天天退回 count()+1。
  // 只认集合级信号。
  if (/document|文档/i.test(s)) return false;
  return /collection.*not exist|502005|COLLECTION_NOT_EXIST|集合不存在/i.test(s);
}
// 销售单号跟着提货单号走，同期同序：SJTH-202608-001 → XS-202608-001。
// 历史上的 CK20260827-001 仍按老规则出 XS20260827-001，不去改动已经发出去的单据。
function saleCodeOf(code) {
  const c = String(code || '');
  if (!c) return '';
  return c.indexOf('SJTH-') === 0 ? 'XS-' + c.slice(5) : 'XS' + c.slice(2);
}

// counters 事务取号：返回新序号；counters 集合不存在返回 0（调用方走扫描兜底）；事务多次冲突抛「系统繁忙」
async function counterNext(key, seedFn) {
  if (_countersExists === false) return 0;
  try {
    const seed = await db.collection(COUNTERS).doc(key).get().catch(e => { if (_looksAbsent(e)) throw e; return null; });
    if (!seed || !seed.data) {
      await db.collection(COUNTERS).add({ data: { _id: key, seq: (await seedFn()) } }).catch(e => { if (_looksAbsent(e)) throw e; });
    }
    _countersExists = true;
    let lastErr;
    for (let i = 0; i < 4; i++) {
      try {
        return await db.runTransaction(async t => {
          const d = await t.collection(COUNTERS).doc(key).get();
          const cur = Number((d.data && d.data.seq) || 0);
          await t.collection(COUNTERS).doc(key).update({ data: { seq: cur + 1 } });
          return cur + 1;
        });
      } catch (e) { lastErr = e; if (_looksAbsent(e)) { _countersExists = false; return 0; } }
    }
    console.error('取号事务多次失败', key, lastErr);
    throw new Error('系统繁忙，取号失败，请重试');
  } catch (e) {
    if (_looksAbsent(e)) { _countersExists = false; return 0; }
    throw e;
  }
}

async function nextCode(mode, dateYMD) {
  const prefix = CODE_PREFIX[mode] || 'DJ';
  const ymd = String(dateYMD);
  const byMonth = CODE_BY_MONTH[mode] === true;
  // 出库按月（202608），入库/直发按日（20260827）
  const day = byMonth ? ymd.slice(0, 7).replace(/-/g, '') : ymd.replace(/-/g, '');
  const key = prefix.replace(/-+$/, '') + '-' + day;
  // counters 集合不存在时的兜底发号。
  // 按月发号不能只数当天——同月第二天开单会从 001 重来，直接撞上前一天的号。
  // 这里按「本月前缀下已有的最大序号 +1」取，而不是按日期区间 count：
  // 日期区间查的是"这个月开了几单"，跟"号发到几"不是一回事——中间作废过、
  // 或者手工补录过带号的单，count 就会比实际号小，兜底一发就撞号。
  // code 是字典序，本月的号一定比往月大，orderBy desc 前 50 条必然覆盖本月全部。
  const seqNow = async () => {
    const pre = prefix + day + '-';
    // 三样取最大，缺一不可：
    //   1) code 里已发的号——正常情况只看它就够；
    //   2) ticketNo 里的号——换号规则之前建的单，code 还是老的 CK…，
    //      但提货单号那栏填的已经是 SJTH-…，那些号在纸质单上真发出去了，不能再发一次；
    //   3) 本月出库单张数——兜底。上面两栏都没填的历史单同样占着「当月第几批」的位子，
    //      不数进来的话新单会从 001 重发，直接跟手里的纸质单撞号。
    // 只增不减：宁可跳号，也绝不重号。
    const r = await db.collection(ORDERS).where({ mode: mode })
      .orderBy('code', 'desc').limit(200).field({ code: true, ticketNo: true, date: true }).get();
    const ym = ymd.slice(0, 7);
    let mx = 0, cnt = 0;
    (r.data || []).forEach(x => {
      if (String(x.date || '').slice(0, 7) === ym) cnt++;
      [x.code, x.ticketNo].forEach(v => {
        const c = String(v || '');
        if (c.indexOf(pre) === 0) {
          const n = Number(c.slice(pre.length));
          if (n > mx) mx = n;
        }
      });
    });
    return Math.max(mx, cnt);
  };
  const baseCount = async () => byMonth
    ? await seqNow()
    : ((await db.collection(ORDERS).where({ mode: mode, date: ymd }).count()).total || 0);
  const countWay = async () => {
    return prefix + day + '-' + String((await baseCount()) + 1).padStart(3, '0');
  };
  const raw = await _nextCodeRaw(key, prefix, day, baseCount, countWay);
  // 发号后查重：撞了就跳号重试，最多 5 次（2026-09-21 重号修复）
  let code = raw;
  for (let dup = 0; dup < 5; dup++) {
    const hit = await db.collection(ORDERS).where(_.or([{ code: code }, { ticketNo: code }]))
      .field({ _id: true }).limit(1).get().catch(function () { return { data: [] }; });
    if (!hit.data || !hit.data.length) return code;
    console.warn('nextCode 撞号 ' + code + '，跳号重试');
    var m = /-(\d{3,})$/.exec(code);
    var next = m ? Number(m[1]) + 1 : (await baseCount()) + 1;
    code = prefix + day + '-' + String(next).padStart(3, '0');
  }
  throw new Error('单号连续 5 次撞号（' + raw + '），请联系运维检查 counters 集合');
}
async function _nextCodeRaw(key, prefix, day, baseCount, countWay) {
  if (_countersExists === false) return countWay();
  try {
    const seed = await db.collection(COUNTERS).doc(key).get().catch(e => { if (_looksAbsent(e)) throw e; return null; });
    if (!seed || !seed.data) {
      await db.collection(COUNTERS).add({ data: { _id: key, seq: (await baseCount()) } }).catch(e => { if (_looksAbsent(e)) throw e; });
    }
    _countersExists = true;
    let lastErr;
    for (let i = 0; i < 4; i++) {
      try {
        const seq = await db.runTransaction(async t => {
          const d = await t.collection(COUNTERS).doc(key).get();
          const cur = Number((d.data && d.data.seq) || 0);
          await t.collection(COUNTERS).doc(key).update({ data: { seq: cur + 1 } });
          return cur + 1;
        });
        return prefix + day + '-' + String(seq).padStart(3, '0');
      } catch (e) { lastErr = e; if (_looksAbsent(e)) { _countersExists = false; return countWay(); } }
    }
    console.error('取号事务多次失败', key, lastErr);
    throw new Error('系统繁忙，取号失败，请重试');
  } catch (e) {
    if (_looksAbsent(e)) { _countersExists = false; return countWay(); }
    throw e;
  }
}

// 职务即角色；运维权限全开，仅限这一个账号能注册。
// 结算岗已并入库管：不再是可注册/可分配的角色，老账号在 main 里读到即当库管。
//
// 2026-08-30 拆岗：原来库管一个人从头干到尾，现在是一条接力链——
//   物采(purchase) 对建龙：提货申请、指导价、厂库存、发货表核对、结算回填、进项票
//   库管(keeper)   管实物：核实到货、登记入库、导提货单发库房、上传库房盖章出库单
//   业务经理(sales) 对客户：计划单、报价、出库/直发、销售结算、销项票
// 库管不是被拆掉的那个，他站在链子中间——吨数只有他手上那张盖章的纸能作准。
// 2026-09-05 新增岗位 wenxi（闻喜库）：承岳库房那头的人。只干一件事——
// 收到「提货申请单已发库房」的通知，按车上传盖章提货单、章面、车头、车尾四组照片。
// 看板、流水、金额、客户报价一概不给（服务端 WENXI_ALLOW 兜底，和客户岗一个做法）。
const ROLES = ['keeper', 'purchase', 'sales', 'boss', 'admin', 'guest', 'wenxi'];
const ROLE_LABEL = { boss: '领导', keeper: '库管', purchase: '物采', sales: '业务经理', admin: '运维', guest: '客户', wenxi: '闻喜库' };
// 客户(guest)只允许调这些动作，其余一律拒——光靠前端不给页签不算数，服务端这道才管用
// 2026-09-05 客户自助提计划重新放行：submitPlan（落成 customer_submitted，由业务经理确认后才进领导队列）、
// myPlans（看自己的计划走到哪一步）、updateMyPlan / cancelMyPlan（业务经理确认前可自己改、撤）。
const GUEST_ALLOW = ['qGuestStock', 'qGuestQuotes', 'qSalesNames', 'qPlanSuggest', 'submitPlan', 'myPlans', 'updateMyPlan', 'cancelMyPlan', 'setCompany', 'fillLockTrucks', 'issuePickup',
  // 业务经理确认之后要撤这张计划，客户自己也能提申请（领导批）。2026-09-18
  'applyPlanWithdraw', 'cancelRequest'];
// 闻喜库只放行这两个动作；不在表里的一律拒（fail-closed）
const WENXI_ALLOW = ['qWenxiTasks', 'uploadWenxiBill', 'qWenxiStock',
  // 库管确认后照片就锁了，糊了也得有路可走：申请重传 / 撤回申请（2026-09-18）
  'applyRetake', 'cancelRetake'];   // qWenxiStock：装车时看剩多少（09-09）
const ADMIN_ACCOUNT = 'myc5240552';
// 自举账号：只有用这些账号注册的人能自动启用（无需别人审批）。
// 其余任何人注册都进 pending，必须由已启用的负责人/运维审批。
const BOOTSTRAP_ACCOUNTS = [ADMIN_ACCOUNT];

// 审批提醒的微信订阅消息模板（mp 后台「订阅消息 → 我的模板」，两边标题都是「审批结果通知」）。
// 模板 ID 是跟 appid 绑的，字段编号又是选模板那一刻由微信定的，两个主体天然不一样——
// 所以这里按 appid 查表，而不是写死一个常量。这样两个项目的代码能保持逐字一致
// （sync_projects 零差异，不用开豁免），交接那天也不用记得回来改这一处。
// 查不到 appid 就回落到在用的那个；表里没有的 appid 一律不推（宁可不发，也不发错模板）。
// 收件人须先在小程序里授权过一次（一次性订阅，发一条要授权一次）。
const SUBSCRIBE_TMPLS = {
  // 老主体（在用）：模板编号 8295
  //   phrase1 审批结果(≤5字) / character_string4 审批单号 / date3 审批日期 / thing8 项目名称
  //   date 类型收 YYYY-MM-DD HH:mm:ss
  wx6522e339a13645ea: {
    id: 'OkjyRpAkO5kCFnX-j7QWh4Yy_6aIUIZpeAfcEXM-Sjw',
    result: 'phrase1', code: 'character_string4', time: 'date3', title: 'thing8', sec: true
  },
  // 新主体（公司）：模板编号 35588
  //   phrase2 结果 / character_string14 单据号 / time8 审批时间 / thing10 项目点
  //   time 类型只认到分，带秒会被判格式错整条不发，所以 sec 关掉
  wx120bc68c9dac2928: {
    id: 'PM1slg6kDSTVihewKuP8sxD4rfkSFkS5RyA_dboF7Ew',
    result: 'phrase2', code: 'character_string14', time: 'time8', title: 'thing10', sec: false
  }
};
const SUBSCRIBE_FALLBACK_APPID = 'wx6522e339a13645ea';
function subscribeTmpl() {
  let appid = '';
  try { appid = (cloud.getWXContext() || {}).APPID || ''; } catch (e) { appid = ''; }
  return SUBSCRIBE_TMPLS[appid] || SUBSCRIBE_TMPLS[SUBSCRIBE_FALLBACK_APPID] || null;
}

// 基准快照（2026-09-18）：申请提交时这张单的关键字段。审批落地前比一次，不一致 → 申请自动作废并通知申请人。
function orderBaseSnap(o) {
  return {
    truck: String(o.truck || ''), driver: String(o.driver || ''), driverPhone: String(o.driverPhone || ''), driverIdNo: String(o.driverIdNo || ''),
    party: String(o.party || ''), date: String(o.date || ''), ticketNo: String(o.ticketNo || ''),
    items: (o.items || []).map(function (it) { return [String(it.spec || ''), Number(it.weight || 0).toFixed(3), Number(it.pieces || 0), Number(it.salePrice || 0)].join('|'); }).join(';'),
    saleSettleStatus: String(o.saleSettleStatus || ''), voided: o.voided === true
  };
}
function baseChanged(snap, o) {
  if (!snap) return false;
  const now = orderBaseSnap(o);
  return Object.keys(snap).some(function (k) { return String(snap[k]) !== String(now[k]); });
}
// 三处同步（2026-09-18 马超那张错单暴露的）：司机信息不只存在 orders 里，
// plans 里有一份（车号叫 truckNo）、闻喜库凭证里还有车牌。只改 orders 不改 plans，计划页还是错的、重导提货单又印错。
async function syncDriverEverywhere(tx, order, upd) {
  const keys = ['truck', 'driver', 'driverPhone', 'driverIdNo'];
  const changed = keys.filter(function (k) { return Object.prototype.hasOwnProperty.call(upd, k); });
  if (!changed.length) return { plans: 0, wenxi: 0 };
  const norm = function (t) { return String(t || '').replace(/\s/g, ''); };
  const oldTruck = String(order.truck || ''), newTruck = Object.prototype.hasOwnProperty.call(upd, 'truck') ? String(upd.truck) : oldTruck;
  let plansN = 0, wenxiN = 0;
  // ① plans：按 orderId / orderIds 命中的计划
  const pr = await tx.collection(PLANS).where(_.or([{ orderId: String(order._id) }, { orderIds: String(order._id) }])).get().catch(function () { return { data: [] }; });
  for (const p of (pr.data || [])) {
    const pu = {};
    if (Array.isArray(p.trucks) && p.trucks.length) {
      pu.trucks = p.trucks.map(function (t) {
        if (norm(t.truckNo) !== norm(oldTruck)) return t;   // 多车：只改车牌对得上的那辆
        const t2 = Object.assign({}, t);
        if (changed.indexOf('truck') >= 0) t2.truckNo = newTruck;
        ['driver', 'driverPhone', 'driverIdNo'].forEach(function (k) { if (changed.indexOf(k) >= 0) t2[k] = upd[k]; });
        return t2;
      });
    } else {
      if (changed.indexOf('truck') >= 0) pu.truckNo = newTruck;
      ['driver', 'driverPhone', 'driverIdNo'].forEach(function (k) { if (changed.indexOf(k) >= 0) pu[k] = upd[k]; });
    }
    if (Object.keys(pu).length) { await tx.collection(PLANS).doc(String(p._id)).update({ data: pu }); plansN++; }
  }
  // ② 凭证里的车牌（闻喜库 wenxiBills / 库房 warehouseBills）
  if (changed.indexOf('truck') >= 0 && newTruck !== oldTruck) {
    const fix = function (arr) { return (arr || []).map(function (b) { return (b && norm(b.truck) === norm(oldTruck)) ? Object.assign({}, b, { truck: newTruck }) : b; }); };
    if (Array.isArray(order.wenxiBills) && order.wenxiBills.some(function (b) { return b && norm(b.truck) === norm(oldTruck); })) { upd.wenxiBills = fix(order.wenxiBills); wenxiN++; }
    if (Array.isArray(order.warehouseBills) && order.warehouseBills.some(function (b) { return b && norm(b.truck) === norm(oldTruck); })) upd.warehouseBills = fix(order.warehouseBills);
  }
  // ③ 行上的车牌与司机：单车单跟着单头走（多车单只动车牌对得上的行）
  const rows = upd.items || order.items;
  if (Array.isArray(rows)) {
    upd.items = rows.map(function (it) {
      if (!it) return it;
      const mine = !it.truck || norm(it.truck) === norm(oldTruck) || norm(it.truck) === norm(newTruck);
      if (!mine) return it;
      const it2 = Object.assign({}, it);
      if (changed.indexOf('truck') >= 0 && it.truck) it2.truck = newTruck;
      ['driver', 'driverPhone', 'driverIdNo'].forEach(function (k) { if (changed.indexOf(k) >= 0) it2[k] = upd[k]; });
      return it2;
    });
  }
  return { plans: plansN, wenxi: wenxiN };
}

// 单据上允许通过审批改动的字段，其余一律不认
const EDITABLE = [
  'ticketNo', 'truck', 'driver', 'driverPhone', 'driverIdNo', 'party', 'warehouse',
  'grade', 'date', 'opTime', 'remark', 'channel', 'payStatus'
];

const FIELD_LABEL = {
  ticketNo: '提货单号', truck: '车牌号', driver: '司机', driverPhone: '司机电话',
  driverIdNo: '司机身份证号', party: '往来单位',
  warehouse: '提货仓库', grade: '牌号', date: '业务日期', opTime: '装卸时间',
  remark: '备注', channel: '结算方式', payStatus: '回款状态'
};
// 按单据类型换叫法：与 miniprogram/utils/doclabel.js 同一份口径（入库=供货单位/到货日期/卸车时间，
// 出库与直发=客户名称/发货日期/装车时间）。审批卡、逐次对照的 label 都走这里，
// 否则同一个字段在登记页、详情页、审批页会出现三种叫法（2026-09-18 规格③B）。
const MODE_FIELD_LABEL = {
  in:     { party: '供货单位', date: '到货日期', opTime: '卸车时间' },
  out:    { party: '客户名称', date: '发货日期', opTime: '装车时间' },
  direct: { party: '客户名称', date: '发货日期', opTime: '装车时间' }
};
function fieldLabel(mode, k) {
  const m = MODE_FIELD_LABEL[mode] || MODE_FIELD_LABEL.out;
  return m[k] || FIELD_LABEL[k] || k;
}
function fmtFieldVal(k, v) {
  if (k === 'channel') return v === 'external' ? '对外销售' : '对内保供';
  if (k === 'payStatus') return v === 'paid' ? '已回款' : '未回款';
  return (v === undefined || v === null || v === '') ? '空' : String(v);
}
// 审批看到的 diffs 一律服务端按「原单 vs 实际要改的 changes」现算，绝不信前端传来的 diffs——
// 否则库管可伪造一条无害的 diff 骗领导批准，实际改的却是别的白名单字段（改单审批被架空）。
// 隐私打码（2026-09-18 走查 P1/P2）：操作记录、审批对比里的司机电话、证件号只留头尾；导出不走这里，保留全号
function maskPhoneS(p) { const s = String(p || '').replace(/\s/g, ''); return /^1\d{10}$/.test(s) ? s.slice(0, 3) + '****' + s.slice(7) : String(p || ''); }
function maskIdS(v) { const s = String(v || '').replace(/\s/g, ''); return s.length >= 15 ? s.slice(0, 6) + '********' + s.slice(-4) : String(v || ''); }
function maskDrv(x) { return [x.truck || x.truckNo, x.driver, maskPhoneS(x.driverPhone), maskIdS(x.driverIdNo)].filter(Boolean).join(' / '); }
function buildServerDiffs(order, changes, type) {
  if (type !== 'edit' || !changes) return [];
  const out = [];
  const f = changes.fields || {};
  Object.keys(f).forEach(k => {
    const from = order[k] == null ? '' : order[k];
    const to = f[k] == null ? '' : f[k];
    if (String(from) !== String(to)) {
      const mk = k === 'driverPhone' ? maskPhoneS : (k === 'driverIdNo' ? maskIdS : function (v) { return v; });
      out.push({ label: fieldLabel(order.mode, k), from: mk(fmtFieldVal(k, order[k])), to: mk(fmtFieldVal(k, f[k])) });
    }
  });
  // 落地时：改成对外销售且没另外指定回款状态 → 系统会把回款状态置为已回款(与建单口径一致)。
  // 这条副作用也要让领导在审批时看见，否则"看到的"和"实际改的"不一致。
  // 条件必须和落地那边一模一样（否则「看到的和实际改的不一致」，这个坑栽过两次了）。
  // 2026-09-17 马超：现在都是先款后货，对外一律已回款，不再为 credit 留例外（线上也没有这种单）。
  if (order.mode !== 'in' && f.channel === 'external' &&
      !Object.prototype.hasOwnProperty.call(f, 'payStatus') && order.payStatus !== 'paid') {
    out.push({ label: FIELD_LABEL.payStatus, from: fmtFieldVal('payStatus', order.payStatus), to: fmtFieldVal('payStatus', 'paid') });
  }
  // 反向那一支原来漏了：改成对内保供、又没另外指定回款状态时，服务端会把它复位成「未回款」，
  // 可差异清单里没有这一行 —— 领导看不见就批了，一笔已收的款从账上消失。
  // 现在前端只要动结算方式就会把回款状态一并交上来，走不到这里；这条是给老版本前端和
  // 直接构造调用兜底的。
  if (order.mode !== 'in' && f.channel === 'internal' &&
      !Object.prototype.hasOwnProperty.call(f, 'payStatus') && order.payStatus === 'paid') {
    out.push({ label: FIELD_LABEL.payStatus, from: fmtFieldVal('payStatus', 'paid'), to: fmtFieldVal('payStatus', 'unpaid') });
  }
  if (changes.items) {
    const ow = (order.items || []).reduce((s, x) => s + Number(x.weight || 0), 0);
    const nw = changes.items.reduce((s, x) => s + Number(x.weight || 0), 0);
    out.push({
      label: '货物明细',
      from: (order.items || []).length + ' 项 / ' + ow.toFixed(3) + ' 吨',
      to: changes.items.length + ' 项 / ' + nw.toFixed(3) + ' 吨'
    });
    // 逐行的吨数/单价变化也要摆出来（2026-09-02 通篇查抓到）：以前只给「N 项 / X 吨」，
    // 单价 3000→2500、或两行吨数互换、总吨不变，领导看到的差异是零——批了才知道钱变了。
    const oi = order.items || [];
    const n = Math.max(oi.length, changes.items.length);
    for (let i = 0; i < n; i++) {
      const a = oi[i] || {}, b = changes.items[i] || {};
      const aw = Number(a.weight || 0), bw = Number(b.weight || 0);
      const ap = Number(a.salePrice || 0), bp = Number(b.salePrice || 0);
      const asp = String(a.spec || ''), bsp = String(b.spec || '');
      if (asp !== bsp || Math.abs(aw - bw) > 0.0005 || Math.abs(ap - bp) > 0.005) {
        // 审批页要把「动钱的」标红并写清幅度和影响金额（2026-09-18 用户：改单一定要做好，领导批时得看得懂）
        const parts = [];
        if (asp && bsp && Math.abs(ap - bp) > 0.005 && ap > 0) {
          const pct = (bp - ap) / ap * 100;
          parts.push('单价' + (pct >= 0 ? '上调' : '下调') + ' ' + Math.abs(pct).toFixed(1) + '%');
        }
        const amtDelta = (bw * bp) - (aw * ap);
        if (order.mode !== 'in' && Math.abs(amtDelta) > 0.005 && (ap > 0 || bp > 0)) {
          parts.push('金额' + (amtDelta >= 0 ? '增加' : '减少') + ' ' + Math.abs(amtDelta).toFixed(2) + ' 元');
        }
        out.push({
          label: '第 ' + (i + 1) + ' 行',
          from: asp ? (asp + ' ' + aw.toFixed(3) + ' 吨' + (ap > 0 ? ' × ' + ap.toFixed(2) : '')) : '（无）',
          to: bsp ? (bsp + ' ' + bw.toFixed(3) + ' 吨' + (bp > 0 ? ' × ' + bp.toFixed(2) : '')) : '（删）',
          money: true,
          note: parts.join('，')
        });
      }
    }
    // 已开销售结算单的，改数会把结算复位——这条副作用领导必须看见
    // 判据与落地那边一模一样（salePrice@weight 逐行签名），否则又是「看到的和实际改的不一致」
    const sigOf = function (arr) {
      return (arr || []).map(function (x) { return Number(x.salePrice || 0) + '@' + Number(x.weight || 0).toFixed(3); }).join(',');
    };
    if (order.saleSettleStatus === 'settled' && sigOf(order.items) !== sigOf(changes.items)) {
      out.push({ label: '销售结算', from: '已开单' + (order.saleSettleNo ? '（' + order.saleSettleNo + '）' : ''), to: '批准后复位为未结算，须重新开单' });
    }
  }
  return out;
}

// 日期真实性：光对 /^\d{4}-\d{2}-\d{2}$/ 不够——2026-00-08 能过正则但 Date 认不出
// （getUTCDay() 返回 NaN，周末拦截被绕过），2026-02-30 会被 Date 悄悄滚到 3 月 2 日。
function isRealYMD(d) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = new Date(d + 'T00:00:00Z');
  return !isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
}
function fail(msg) { return { ok: false, msg: msg }; }
// 兜底异常统一诊断化（2026-09-19，JH-202609-003 之后推广）：非业务异常（不是 _fail）掉进 catch 时，
// 别只回"请重试"——把真实错误分个类 + 原样带回前 80 字，用户截图就能一眼定位是哪一层。
// 业务错误仍走 fail(e._fail) 原样透出，不进这里。用法：catch(e){ if(e&&e._fail)return fail(e._fail); console.error(..,e); return diagFail('开单失败', e); }
function diagFail(prefix, err) {
  const raw = String((err && (err.errMsg || err.message)) || err || '');
  const kind = /timeout|超时/i.test(raw) ? '网络超时'
    : /conflict|事务|transaction/i.test(raw) ? '并发冲突·多人同时在改'
    : /size|large|exceed|文档|limit|too big/i.test(raw) ? '数据体积超限'
    : /permission|denied|auth|权限/i.test(raw) ? '权限不足'
    : /invalid|undefined|null|参数|param|argument/i.test(raw) ? '数据字段异常'
    : '未知错误';
  return fail(prefix + '·' + kind + '。请把这句连同下面这行截图发管理员：' + (raw.slice(0, 80) || '（无详情）'));
}
function done(data) { return { ok: true, data: data === undefined ? null : data }; }

// 运维和领导都算「上级」：能审批、能看全部待办
function isBoss(u) { return !!u && (u.role === 'boss' || u.role === 'admin'); }
// 三个业务岗各自的判定。运维一律放行（技术岗，为排查问题保留全部访问）。
// 前端已按角色藏了入口，这几个是服务端兜底，防直接 callFunction 绕过。
//
// **三个岗各干各的，互不兼任（2026-08-30 用户定：「库管还是干库管的活儿」）。**
// 库管管实物、物采对建龙、业务经理对客户，一人一段，谁也不越到别人那一段去。
// 中间做成过「库管全权、另两个岗从他手上分出去」，用户否掉了：那样等于没拆干净，
// 责任还是糊在一个人身上，出了事说不清是谁的。
// 临时顶班也不靠这个解决——运维那个账号权限全开，走那条路。
// 尤其 isKeeper 这一档，实物凭证（核实到货、上传库房盖章出库单）必须由保管货的人来签，
// 让业务经理代签就等于卖货的人自己核自己要收钱的吨数。
function isKeeper(u)   { return !!u && (u.role === 'keeper'   || u.role === 'admin'); }
function isPurchase(u) { return !!u && (u.role === 'purchase' || u.role === 'admin'); }
function isSales(u)    { return !!u && (u.role === 'sales'    || u.role === 'admin'); }
// 「能录数据的岗」= 三个业务岗 + 运维。领导的岗位定义写明不参与结算录入。
// 这个只用于粗粒度兜底，具体每个动作归谁，看各 act 函数开头那一行。
function canWrite(u) { return !!u && ['keeper', 'purchase', 'sales', 'admin'].indexOf(u.role) >= 0; }
function isActive(u) { return !!u && u.status === 'active'; }

// ---------- 留痕（2026-08-30 用户定：每一步都要留）----------
//
// 三层，各记各的：单据 orders.logs、计划 plans.logs、其余进 oplogs。
// 每条都带 byRole——拆成三个岗之后光记名字不够，得看得出他当时是以什么身份做的，
// 人换岗以后回头查账才对得上。
// 日志只增不改不删：任何角色都不能改自己或别人的留痕，运维也不行。要更正只能再追一条。
// 结算锁死线（马超 2026-09-11：「结算可以申请修改，是从今天之前的不可以修改锁死」）
// 北京时间 2026-09-11 00:00 之前结算的单永久闭环；之后结算的可以走申请修改/撤销结算。
// 认日志里结算那一步的真实时间（结算日期字段可手填），找不到结算日志的按锁死。
// **与 miniprogram/utils/settlelock.js 逐字同口径，改一处必须改另一处。**
// 2026-09-17 马超：上线封账，锁死线从 9-11 挪到上线时刻（北京 9-18 00:00）；前端 utils/settlelock.js 同步
const SETTLE_LOCK_BEFORE = Date.parse('2026-09-17T16:00:00Z');
// 单车上限：与 miniprogram/utils/specs.js 的 MAX_CAR_TONS 同一份（40 吨，用户 2026-09-18 定）。
// **只用来提醒，不用来拦实发**——见下面 keeperConfirmBill 的「事前拦、事后记」注释。
const MAX_CAR_TONS = 40;
const FROZEN_MSG = '9 月 18 日之前结算的单据已闭环，不能修改、作废或撤销结算';
function settleMoment(o, re, undo) {
  // 认「最后一次撤销之后」的第一条结算日志：封账前结过的行，封账后再补结别的行（又写一条结算日志）不能把整单解封；
  // 撤销后重结的，按重结那次算。日志时间可能被序列化成字符串或 {$date}，都认。
  const at = function (l) { const v = l && l.t && l.t.$date !== undefined ? l.t.$date : (l && l.t); return new Date(v).getTime() || 0; };
  const logs = (o && o.logs) || [];
  let lastUndo = 0, t = 0;
  logs.forEach(function (l) { const act = String((l && l.act) || ''); if (undo.test(act)) lastUndo = Math.max(lastUndo, at(l)); });
  logs.forEach(function (l) {
    const act = String((l && l.act) || '');
    if (!re.test(act) || /撤销/.test(act)) return;
    const v = at(l);
    if (v && v >= lastUndo && (!t || v < t)) t = v;
  });
  return t;
}
function settleFrozen(o) {
  if (!o) return false;
  if (o.saleSettleStatus === 'settled') {
    let t = settleMoment(o, /销售结算/, /撤销销售结算/);
    if (!t && o.mode === 'direct' && o.createTime) t = new Date(o.createTime).getTime() || 0;
    if (!t || t < SETTLE_LOCK_BEFORE) return true;
  }
  if ((o.items || []).some(function (x) { return x && x.settled === true; })) {
    const t = settleMoment(o, /采购人工结算|结算回填|由结算单补录/, /撤销采购结算|批准撤销结算/);
    if (!t || t < SETTLE_LOCK_BEFORE) return true;
  }
  return false;
}

function logOf(me, act, note) {
  return {
    t: new Date(),
    by: (me && me.name) || '',
    byRole: (me && me.role) || '',
    act: String(act || ''),
    note: String(note || '')
  };
}

// 往计划单上追一条时间线：谁提的、谁批的、谁导的提货单、谁传的出库单、谁开的结算单，
// 一张计划经了几个人的手，看这一串就够。
async function planLog(planId, entry) {
  if (!planId) return;
  try {
    await db.collection(PLANS).doc(String(planId)).update({ data: { logs: _.push([entry]) } });
  } catch (err) { console.error('计划留痕失败（不拖主流程）', err && err.message); }
}

// 只知道单据 id 时（上传出库单、开销售结算单都是对着单据做的），反查它是从哪张计划出来的
async function planLogByOrder(orderId, entry) {
  if (!orderId) return;
  try {
    // 乙（每车一单）：一张计划 N 张单，单头 orderId 只存第一张；第 2..N 辆车得靠 orderIds 数组回指，
    // 否则上传盖章单/开结算单这些操作在后面几辆车上就记不回计划时间线。
    const r = await db.collection(PLANS)
      .where(_.or([{ orderId: String(orderId) }, { orderIds: String(orderId) }])).limit(1).get();
    const p = (r.data || [])[0];
    if (p) await planLog(p._id, entry);
  } catch (err) { console.error('计划留痕失败（不拖主流程）', err && err.message); }
}

// 不挂单据也不挂计划的操作。写失败一律不往上抛——留痕重要，但不能因为它没写成就让人干不了活。
async function oplog(me, act, note) {
  try {
    await db.collection(OPLOGS).add({ data: Object.assign(logOf(me, act, note), {
      openid: (me && me._openid) || '',
      ymd: beijingToday()
    }) });
  } catch (err) { console.error('操作日志写入失败（不影响主流程）', act, err && err.message); }
}

// 流水该看哪一半（2026-08-30 拆岗，用户定：物采看进，业务经理看出）。
// 返回 null 表示不限（库管管实物、进出两头都碰；领导和运维看全部）。
// 这一层必须落在服务端：前端只把「出」那半显示出来，接口照样把全部返回去，
// 等于门锁了窗户开着。
function flowModes(u) {
  if (!u) return null;
  if (u.role === 'purchase') return ['in'];
  return null;   // 业务经理流水全看，含入库（马超 2026-09-17）
}

// 按人隔离（2026-09-09 第 20 条，口径：待认领池）。
// 业务经理只看归自己的出库/直发单与计划：salesOpenid 是账号（09-09 起建单/确认时写），salesManager 是名字（老单只有它）。
// 两样都没有的老单归属不明，谁都看得见——宁可多看，不能让一张单谁都看不见。
// 客户提的（customer_submitted）是认领池，所有业务经理都看；谁确认谁认领。
function ownsSales(me, o) {
  if (!o) return false;
  const oid = String(o.salesOpenid || ''), nm = String(o.salesManager || '').trim();
  // 换过微信（搬家账号）的业务经理：老单上记的是 oldOpenid，同样算自己的（同 meIds）
  if (oid) return oid === me._openid || (!!me.oldOpenid && oid === me.oldOpenid);
  if (nm) return nm === String(me.name || '').trim();
  return true;
}
function salesScope(me) { return me && me.role === 'sales'; }
// 流水全看，但动手只能动自己的单（运维顶班不受限）。别的业务经理的单，看得到、改不了。
function salesMayEdit(me, o) { return !salesScope(me) || ownsSales(me, o); }
const NOT_YOURS = '该单属于其他业务经理，无法操作';
// 工作日历（马超 2026-09-20）：补班日算工作日、法定节假日算非工作日。
// **与 miniprogram/utils/holiday.js 逐字同一份**，改一处必须改另一处。
const { isWorkday, prevWorkday, HOLIDAYS } = require('./holiday.js');

// ---------- 只读接口的字段级隔离（2026-09-16 马超：「角色隔离还是没做好」）----------
//
// 定死的边界（马超口径）：**库存吨数允许所有内部岗共享**（spec/weight/mode/date/结存，
// 看板与台账都靠它），但**采购成本是物采/库管/领导的事、客户与销售价是对应业务经理的事**，
// 谁也不越到别人那一段去（与 §isKeeper 那段「三个岗各干各的」同一条线）。
// 隔离只做在把「原始单据」下发给前端的三个边界上（qOrders / qSettled / qOrderDoc）；
// getAllOrders 的其余调用方（qTodo 计数、销项待办、经营测算）是服务端内部算账，需要成本，
// 一律不经这层——否则把自己算账的数据也擦了。
//
// 内部岗（能碰单据/流水/成本的五个岗）。客户与闻喜库不在内——他们只有自己那一小块
// （现货结存 / 提货任务）。主入口的 GUEST_ALLOW / WENXI_ALLOW 已把这两类挡在 switch 之前，
// 这里是就地再兜一道（跟「各 act 开头兜底防直接 callFunction 绕过」一条线）：
// 万一将来谁把 qOrders 之类加进白名单，这一行仍守着单据全量不外泄。
function isInternal(u) {
  return !!u && ['keeper', 'purchase', 'sales', 'boss', 'admin'].indexOf(u.role) >= 0;
}
// **采购成本对内部各岗共享**（2026-08-31 马超定：业务经理知道成本才好报价，d29 有断言钉着，
// 别再顺手收紧）。这一层只隔离「客户与销售价」——那是各业务经理各自的客户，谁也不看谁的。
//
// 单据行级可见（qOrderDoc 用）：凭 id 取任意单据前先过这一关，堵 IDOR。
// 库管、业务经理进出都看；物采只看进货（口径同 qFlow）。
function canSeeOrder(me, o) {
  if (!o || !me) return false;
  const role = me.role || '';
  if (role === 'admin' || role === 'boss' || role === 'keeper' || role === 'sales') return true;
  if (role === 'purchase') return o.mode === 'in';
  return false;  // guest / wenxi 不看单据
}
// 下发前擦字段：返回浅拷贝，只删「不归自己那一段的客户与销售价」，成本与吨数一律保留。
//   物采：出库/直发是业务那一段，客户与售价擦掉（进货单对方=建龙，保留）。
//   业务经理：流水全看，不擦（2026-09-17）；按人分只在待办、销项/销售结算、计划列表里做。
//   库管/领导/运维：看全。
function scrubOrder(me, o) {
  if (!o || !me) return o;
  const role = me.role || '';
  if (role === 'admin' || role === 'boss' || role === 'keeper') return o;
  const isOut = (o.mode === 'out' || o.mode === 'direct');
  const stripSale = (role === 'purchase') && isOut;            // 物采：不看客户售价
  if (!stripSale) return o;   // 业务经理看全部流水，含别人的客户与售价（马超 2026-09-17）
  const out = Object.assign({}, o);
  if (Array.isArray(o.items)) {
    out.items = o.items.map(function (it) {
      if (!isOut) return it;
      const n = Object.assign({}, it);
      delete n.salePrice; delete n.saleAmount; delete n.quotePrice;
      return n;
    });
  }
  delete out.party; delete out.phone;
  delete out.salesManager; delete out.salesOpenid;
  delete out.saleSettlePrice; delete out.saleTotal;
  return out;
}

// 会签人 = 当前所有已启用的「领导」账号（不含运维、不含申请人本人）。
// 发起申请时快照一份存进申请里，之后新增领导不影响老申请。
// 这批 openid 里，现在还是「在职领导」的有哪些。会签判定只认这些人。
async function activeBossSet(openids) {
  const out = {};
  const list = (openids || []).filter(Boolean);
  if (!list.length) return out;
  const r = await db.collection(USERS)
    .where(_.or([
      { _openid: _.in(list), role: 'boss', status: 'active' },
      { uid: _.in(list), role: 'boss', status: 'active' }
    ])).limit(100).get();
  (r.data || []).forEach(u => { out[u._openid || u.uid] = true; });
  return out;
}

async function bossSigners(excludeOpenid) {
  const r = await db.collection(USERS)
    .where({ role: 'boss', status: 'active' }).limit(100).get();
  return (r.data || [])
    .map(u => ({ openid: u._openid || u.uid, name: u.name || '' }))
    .filter(u => u.openid && u.openid !== excludeOpenid);
}

// 给每个会签领导推一条微信订阅消息（模板未配置或领导未授权时静默跳过，绝不影响主流程）
// 模板 8295「审批结果通知」字段格式是死的，填错微信直接拒收：
//  结果 ≤5 个汉字；单号 只认字母数字和符号；项目名称 ≤20 字。
//  时间那一格两个主体的类型不同：老的是 date（要到秒），新的是 time（只认到分，
//  带秒会被判格式错、整条不发），所以由模板表里的 sec 决定要不要带秒。
function tmplDateNow(withSec) {
  const d = new Date(Date.now() + 8 * 3600 * 1000);   // 云函数是 UTC，转北京时间
  const p = n => String(n).padStart(2, '0');
  return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate())
    + ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes())
    + (withSec ? ':' + p(d.getUTCSeconds()) : '');
}
// 会签留痕：把签字人姓名与时间拼成一行写进单据操作记录。
// 落地那条日志的 by 只是最后一位点批准的人，前几位签字人只存在 requests.signed 里，
// 单据详情看不到——这行就是补上"到底哪几位领导签的"。
function bjMinute(d) {
  const t = d ? new Date(d).getTime() : 0;
  if (!t) return '';
  const x = new Date(t + 8 * 3600 * 1000);   // 云函数跑 UTC，一律按北京时间显示
  const p = n => String(n).padStart(2, '0');
  return p(x.getUTCMonth() + 1) + '-' + p(x.getUTCDate()) + ' ' + p(x.getUTCHours()) + ':' + p(x.getUTCMinutes());
}
// 单据日志只写「谁签的」，**不写谁没签**（2026-09-03 用户定）。
// 原因：不少领导注册账号只是想看看，角色选了领导但本来就不打算审批。
// 在单据上列一句「未签：某某」等于替他表态、还显得他失职，不合适。
// 留底不靠这行字——requests 里 signers 存着发起那刻的全名单、signed 存着谁几点签的，
// 要追责查那两处，一条不少。
function signText(signed, me) {
  const list = (signed || []).filter(s => s && s.name);
  const admin = me && me.role === 'admin' ? '运维 ' + (me.name || '') + ' 执行' : '';
  if (!list.length) return admin ? admin + '（无会签记录）' : '';
  const line = list.map(s => s.name + (bjMinute(s.at) ? ' ' + bjMinute(s.at) : '')).join('、');
  return '会签：' + line + (admin ? '；' + admin : '');
}

async function sendApproveNotice(signers, info) {
  const T = subscribeTmpl();
  if (!T || !T.id) return;
  // 待审的场景说"待审批"，出结果的场景由调用方给（如"已通过"）
  const result = String(info.result || '待审批').slice(0, 5);
  const code = String(info.orderCode || '').replace(/[^A-Za-z0-9-]/g, '') || '无单号';
  const title = String(info.title
    || (info.type === 'void' ? '单据作废申请' : '单据修改申请')).slice(0, 20);
  for (const s of (signers || [])) {
    if (!s.openid) continue;
    try {
      const data = {};
      data[T.result] = { value: result };
      data[T.code] = { value: code };
      data[T.time] = { value: tmplDateNow(T.sec) };
      data[T.title] = { value: title };
      await cloud.openapi.subscribeMessage.send({
        touser: s.openid,
        templateId: T.id,
        page: s.page || info.page || 'pages/approve/index',
        data: data
      });
    } catch (err) {
      console.error('审批推送失败', s.openid, (err && err.errMsg) || err);
    }
  }
}

function hashPwd(pwd, salt) {
  return crypto.createHash('sha256').update(salt + ':' + pwd).digest('hex');
}

// 密码相关字段不出服务器，给前端的人一律先擦干净
// 下发给「别人」的用户记录，再剥一层：account 是登录账号名，也是自举运维账号判定的全部依据，
// 前端渲染一处都没用到，没有理由发给每一个能看审批中心的人。
// 自己的记录（action:'me'）要保留 account —— 被驳回后重新申请时要回填它。
function listUser(u) {
  const c = publicUser(u);
  if (c) delete c.account;
  return c;
}
// ---------- 手机号实名（2026-09-17 马超：账号唯一性）----------
// 老账号的手机号都是当初手填的，没经过微信核验；新注册前端传上来的手机号服务端也没核对来源。
// 现在一律以「微信手机号快速验证」拿到的号为准：
//  · 已有账号：验证后写 phoneVerified，未验证的（运维除外）除查身份/验证/登录退出外一律不给用；
//  · 老库搬来还没接上新小程序的账号：验证出的手机号对上它，就地接回（替代已下线的账号密码认领）；
//  · 新注册：bindPhone 回一张签名凭据，register 只认凭据里的号，前端改号无效。
const PHONE_SIG_TTL = 30 * 60 * 1000;
// 凭据不再用 HMAC（原来没配密钥时退回一个能猜出来的默认值，可伪造，2026-09-17 审查）：
// 核验成功由服务端在 counters 里记一条「这个 openid 刚核验了这个号」，凭据只是一次性随机串。
// 小程序端即使能往 counters 里写，写出来的记录必然带 _openid；服务端写的没有，据此分辨。
function phoneRecId(openid) { return 'phonev_' + crypto.createHash('sha1').update(String(openid)).digest('hex').slice(0, 32); }
async function signPhone(openid, phone) {
  const nonce = crypto.randomBytes(16).toString('hex');
  await db.collection(COUNTERS).doc(phoneRecId(openid)).set({ data: { kind: 'phoneVerify', openid: String(openid), phone: String(phone), nonce: nonce, t: Date.now() } });
  return nonce;
}
async function checkPhoneSig(openid, phone, sig) {
  if (!openid || !sig) return false;
  const r = await db.collection(COUNTERS).doc(phoneRecId(openid)).get().catch(function () { return null; });
  const d = r && r.data;
  if (!d || d._openid || d.kind !== 'phoneVerify' || d.openid !== String(openid)) return false;
  if (d.phone !== String(phone) || d.nonce !== String(sig)) return false;
  const t = Number(d.t || 0);
  return !!t && Date.now() - t <= PHONE_SIG_TTL && t <= Date.now() + 60000;
}
async function burnPhoneSig(openid) {
  await db.collection(COUNTERS).doc(phoneRecId(openid)).remove().catch(function () {});
}
function needPhone(u) { return !!u && u.role !== 'admin' && u.phoneVerified !== true; }
const NEED_PHONE_MSG = '请先验证手机号';

function publicUser(u) {
  if (!u) return u;
  const c = Object.assign({}, u);
  delete c.pwdHash;
  delete c.pwdSalt;
  return c;
}

// 公司全称归一化：只用来查重和比对，绝不回写覆盖原文（原文 company 给人看、打单用）。
// 全角转半角、全角空格转普通空格、去掉所有空白、拉丁字母小写——把「尾巴一个空格」「（）全半角」
// 这类肉眼看不出的差异抹平，堵住靠这些花样绕过唯一性的恶意注册。
function normCompanyKey(str) {
  let x = String(str == null ? '' : str);
  x = x.replace(/[\uFF01-\uFF5E]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0); });
  x = x.replace(/\u3000/g, ' ');
  x = x.replace(/\s+/g, '');
  return x.trim().toLowerCase();
}

// 一个人可能有两个 openid：新小程序的（_openid/uid）和搬家前老小程序的（oldOpenid）。
// 查「我提交的」一律用它，单值就直接返回，免得平白套一层 in。
function meIds(me) {
  const a = me && me._openid, b = me && me.oldOpenid;
  return (b && b !== a) ? _.in([a, b]) : a;
}

async function findMe(openid) {
  // 没有 OPENID（控制台测试、HTTP 访问、云函数互调）一律不认人：where({_openid: undefined}) 会命中没有 _openid 的搬家账号
  if (!openid) return null;
  const r = await db.collection(USERS).where({ _openid: openid }).limit(1).get();
  const u0 = (r.data && r.data[0]) || null;
  if (u0 && u0.status === 'active') return u0;
  // 换主体重注册小程序后，同一个人的 openid 会变（openid 是「人＋小程序」绑出来的）。
  // 老账号从旧库搬过来时 _openid 置空、原值留在 oldOpenid，人用原账号原密码登一次，
  // 新 openid 记在 uid 上。下游一律拿 me._openid 当人的标识（写进计划/申请、会签判定），
  // 这里当场补齐，免得几十处逐个改。
  const r2 = await db.collection(USERS).where({ uid: openid }).limit(1).get();
  const u = (r2.data && r2.data[0]) || null;
  if (u) u._openid = openid;
  // 同一个 openid 有「按 _openid 的非在职记录」和「按 uid 的在职记录」时，以在职那条为准（与 export/settle/ai 一致）
  if (u0 && !(u && u.status === 'active')) return u0;
  if (u) return u;
  // ③ 搬家账号自动认领：换主体后 _openid 置空，密码登录已取消（2026-09-16），
  // 一键手机号有些设备不支持。两条路都没命中时，找未认领的搬家账号。
  // 恰好一条就自动认领；0 条或多条不动（多条交管理员判断）。
  const r3 = await db.collection(USERS).where({ _openid: '', status: 'active' }).limit(3).get();
  const unclaimed = (r3.data || []).filter(function (x) { return !x.uid && !!x.oldOpenid; });
  if (unclaimed.length === 1) {
    const m = unclaimed[0];
    await db.collection(USERS).doc(m._id).update({
      data: { _openid: openid, uid: openid, claimTime: db.serverDate() }
    });
    await oplog(m, '搬家账号自动认领', m.name + '（' + (m.role || '?') + '）');
    m._openid = openid;
    return m;
  }
  return null;
}

// 明细行统一在服务端算，前端传什么都要过这一道
// 规格落库前统一编码：西里尔 Ф(U+0424)→希腊 Φ(U+03A6)、各种乘号→×。
// 不这么做的话，一旦混入异编码，看板/客户/台账按 $items.spec 精确聚合会把同一规格拆成两行、结存全错。
function normSpecStr(s) {
  // 必须删掉内部空格。这是全系统唯一的落库入口：一个「Φ20 ×12000」进了库，
  // 看板/客户页/台账（按原始 $items.spec 聚合）会多出一行，
  // 库存页/报表（先 normSpec 再归堆）却合成一行 —— 同一档货两个结存、两个货值。
  // 顺带对齐 utils/specs.js 那份：剥掉尾巴上的 mm、字母统一大写。
  return String(s || '')
    // 全角→半角、西里尔 х 当乘号：与 miniprogram/utils/specs.js 同一套（2026-09-02 通篇查：
    // 前端加了这两条，服务端三份都没跟，「Φ３２×１２０００」「Φ32х12000」入库后看板/台账多一档）
    .replace(/[\uFF01-\uFF5E]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
    .replace(/\s+/g, '')
    .replace(/[ФΦφфΦ⌀∅]/g, 'Φ')
    .replace(/[×xXхХ*]/g, '×')
    .replace(/[mM][mM]$/, '')
    .toUpperCase();
}
// 建龙海鑫理重表：每规格每定尺，一件(一捆)的理论吨重。
// 与 miniprogram/utils/specs.js 里的 PIECE 是同一份数据——云函数 require 不到前端文件，
// 只能各存一份。**改一处必须两处同步改。**
const PIECE_T = {
  'Φ12×9000': 2.597, 'Φ12×12000': 2.344, 'Φ14×9000': 2.603, 'Φ14×12000': 2.468,
  'Φ16×9000': 2.560, 'Φ16×12000': 2.465, 'Φ18×9000': 2.520, 'Φ18×12000': 2.400,
  'Φ20×9000': 2.556, 'Φ20×12000': 2.519, 'Φ22×12000': 2.146,
  'Φ25×9000': 2.564, 'Φ25×12000': 2.541, 'Φ28×9000': 2.565, 'Φ28×12000': 2.434,
  'Φ32×9000': 2.556, 'Φ32×12000': 2.499
};
// 吨数 → 件数（吨 ÷ 每件理重）。需用计划表只给吨数，提货申请单上要填件数，靠这个反算。
// 只有吨数正好落在整件倍数上才填，零头车一律留空 —— 反算本身是「几件的理论重量」，
// 客户要 26.55 吨 Φ28×9米，除下来 10.35 件，取整成 10 件对应的是 25.65 吨，
// 差 900 公斤；这个数发给库方，库方就照 10 件备货，短一整捆。手工做单时零头车的
// 件数栏本来也是空着的（见 8.27 第一批），系统跟着这个规矩走。
// 容差 50 公斤：理重表本身是名义值，实称总有零点几个百分点的出入。
// 盘螺/高线按吨走、没有捆重概念 → 同样返回 0，那格留空，绝不瞎凑一个数。
const PIECE_TOL = 0.05;
// 只用于「看个大概」的场合（闻喜库看库存）：不设容差，按理重四舍五入
function approxPieces(spec, tons) {
  const t = PIECE_T[normSpecStr(spec)];
  const w = Number(tons) || 0;
  if (!(t > 0) || !(w > 0)) return 0;
  return Math.max(1, Math.round(w / t));
}
function piecesOfTons(spec, tons) {
  const t = PIECE_T[normSpecStr(spec)];
  const w = Number(tons) || 0;
  if (!(t > 0) || !(w > 0)) return 0;
  const n = Math.max(1, Math.round(w / t));
  return Math.abs(n * t - w) <= PIECE_TOL ? n : 0;
}

// 全系统认得的规格清单。与 miniprogram/utils/specs.js 的 SPECS、
// settle 云函数的 OUT_SPEC_NAMES 是同一份，改一处要三处一起改。
const KNOWN_SPECS = [
  'Φ12×9000', 'Φ12×12000', 'Φ14×9000', 'Φ14×12000',
  'Φ16×9000', 'Φ16×12000', 'Φ18×9000', 'Φ18×12000',
  'Φ20×9000', 'Φ20×12000', 'Φ22×12000', 'Φ25×9000', 'Φ25×12000',
  'Φ28×9000', 'Φ28×12000', 'Φ32×9000', 'Φ32×12000',
  '盘螺Φ6', '盘螺Φ8', '盘螺Φ10', '盘螺Φ12',
  '高线Φ6', '高线Φ8', '高线Φ10'
];

// allowNeg（2026-09-20 追加式订正）：只有带 correctsOrderId 的订正单能走负吨数，**其余路径硬拦不变**。
// 为什么要负数：订正不改原记录，而是另记一笔把它抵掉（和 climit「冲减额度」同一个形状，
// 也是大厂退款的做法）——原记录永远在，所以才敢把改错做得简单（skill §0.265）。
// 0 仍然拒：0 吨的订正没有任何意义，只会在台账上留一行谁也解释不了的空记录。
function normItems(list, grade, bad, allowNeg) {
  const out = [];
  (list || []).forEach(it => {
    const spec = normSpecStr(it.spec);
    const w = Number(it.weight || 0);
    if (!spec || !w || (!allowNeg && !(w > 0))) return;
    // 清单外的规格一律不许落库。这是最后一道闸：
    // 结算单里盘螺/高线的规格列是裸「Φ6」，品类只在「产品名称」列，
    // 从结算页「补录登记」那条路进来的一直没人补品类前缀 —— 落成「Φ6」以后
    // catOf 判成螺纹钢，取不到价（少记钱）、库存归堆键也和「盘螺Φ6」分了家，
    // 这批货永远扣不掉。出库导入那条路早就有白名单，建单这条没有。
    // 宁可当场拒绝、让人来问，也不要写一条日后谁都查不出来的脏数据。
    if (KNOWN_SPECS.indexOf(spec) < 0) {
      if (bad && bad.indexOf(spec) < 0) bad.push(spec);
      return;      // 这一行不收，由调用方看 bad 决定怎么回话
    }
    // 防 NaN（'十'/空 → 0），并夹掉负数：销售单价/件数为负会算出负销售额，污染看板销售/毛利，
    // 且能被直接构造 call 绕过前端数字输入框写进库
    const sp = Math.max(0, Number(it.salePrice) || 0);
    // 订正单的件数跟着吨数一起为负（退回 2 件就是 −2）；其余路径照旧夹到 ≥0。
    // 单价**任何时候都不许为负**：负单价 × 负吨数 = 正金额，那会把一笔冲减记成一笔收入。
    const pc = Math.round(Number(it.pieces) || 0);
    out.push({
      heat: String(it.heat || '').trim(),
      grade: it.grade || grade || '',
      spec: spec,
      pieces: allowNeg ? pc : Math.max(0, pc),   // 件数必须是整数；导入那两条路都 round 了，建单这条漏了
      weight: Number(w.toFixed(3)),   // 下面算金额必须用这个截断后的值，否则详情页「吨×单价」对不上金额
      costPrice: 0,
      costAmount: 0,
      salePrice: sp,
      saleAmount: Number((Number(w.toFixed(3)) * sp).toFixed(2)),
      settled: false
    });
  });
  return out;
}

// 没销售单价，不许出单（2026-09-02 用户定，硬口径）
//
// 起因：山西立昂 8-31 那一车 37.678 吨货已经发出去了，可系统里从头到尾没有单价——
// 没有定价单、没有结算单、盖章出库单上也不印价。结果是这单既开不出结算单、
// 也算不出毛利，还是过了两天对账才发现。用户原话：「以后如果没单价，就不能提提货单，
// 放在小程序里也是。」
//
// 所以口径从「没定价就留空、等库管补」改成「没定价就不许建单」——留空那条路
// 看着温和，实际是把问题推到没人看的地方去了。
//
// 三条建单路（出入库页建单、计划审批、出库清单导入）和一条改单路都要设这道闸，
// 漏一条那条路建的单就永远不卡（wbRequired 那个戳踩过同一个坑）。
// 只管卖货那两种：出库、直发。入库的价走指导价，是另一套。
function missingSalePrice(items, mode) {
  if (mode !== 'out' && mode !== 'direct') return '';
  const bad = [];
  (items || []).forEach(function (it) {
    if (!(Number(it.weight || 0) > 0)) return;
    if (Number(it.salePrice || 0) > 0) return;
    const sp = String(it.spec || '');
    if (bad.indexOf(sp) < 0) bad.push(sp);
  });
  if (!bad.length) return '';
  return (mode === 'direct' ? '直发单' : '提货单') + '不能没有销售单价：'
    + bad.join('、') + ' 这 ' + bad.length + ' 个规格还没有价。'
    + '请先让业务出定价单、把单价填进来再提交——系统不会替你估价。';
}

function totalsOf(items) {
  return {
    totalWeight: Number(items.reduce((s, i) => s + Number(i.weight || 0), 0).toFixed(3)),
    totalPieces: items.reduce((s, i) => s + Number(i.pieces || 0), 0),
    totalSale: Number(items.reduce((s, i) => s + Number(i.saleAmount || 0), 0).toFixed(2))
  };
}

// ---------- 人员 ----------

// ⚠ 已下线、活代码零调用（2026-09-18 安全审查下线，前端 2026-09-16 已删账号密码登录）。下面这段描述的是**已经拆掉**的机制，别当它还活着。
//   任何人想靠它做「审核员测试账号 / 临时免审通道」前，先看 docs/微信审核驳回预案-20260919.md 的裁决——那条路是死的、重开它要重开一个安全洞（口令外泄能把在职账号绑到别人微信上），审核已否决。
// 账号认领（历史）：换主体重注册小程序后，老账号照搬过来（_openid 置空、原值留在 oldOpenid），
// 人用**原账号原密码**登一次就把新 openid 绑上去，姓名/岗位/角色/状态一概不变，不用重新审批。
// 只认「设过账号密码、且还没被任何人绑走」的老记录；同名账号有多条一律不认，交给人工。
async function tryClaim(openid, e) {
  const account = String(e.account || '').trim();
  const pwd = String(e.pwd || '');
  if (!account || !pwd) return null;
  const r = await db.collection(USERS).where({ account: account }).limit(5).get()
    .catch(() => ({ data: [] }));
  const free = (r.data || []).filter(u => !u._openid && !u.uid);
  if (free.length !== 1) return null;          // 0 条＝没这个老账号；多条＝数据有问题，别猜
  const u = free[0];
  if (!u.pwdHash || !u.pwdSalt) return null;   // 老记录没设过密码，认不了，只能走正常注册
  if (hashPwd(pwd, u.pwdSalt) !== u.pwdHash) return fail('账号或密码不对');
  await db.collection(USERS).doc(u._id).update({
    data: { uid: openid, claimTime: db.serverDate() }
  });
  const me = Object.assign({}, u, { uid: openid, _openid: openid });
  return done({ user: publicUser(me), claimed: true });
}

async function actRegister(openid, e) {
  const exist = await findMe(openid);
  // 账号+密码认领已下线（2026-09-18 安全审查）：口令一旦外泄或被猜到，就能把在职账号（可能是领导、库管）
  // 绑到别人微信上，再用自己的号完成实名。老账号接回统一走「微信手机号快速验证」那条路（actBindPhone 里）。
  // tryClaim 已下线、活代码零调用（唯一调用在 _to_delete/.bak 死文件里）；想用它做测试账号/免审通道前先看
  // docs/微信审核驳回预案-20260919.md 的裁决（那条路是死的，2026-09-19 审核已否决重开）。下次清理时删。
  // 已启用/待审批直接返回现状；只有「被驳回」的允许重新申请（下面走覆盖更新）
  if (exist && exist.status !== 'rejected') return done({ user: publicUser(exist), already: true });

  const name = String(e.name || '').trim();
  const account = String(e.account || '').trim();
  const pwd = String(e.pwd || '');
  if (name.length < 2) return fail('请填写真实姓名');
  // 账号/密码可选：本系统以微信 openid 认身份。填了账号才校验密码并查重（给将来账号登录留口）
  if (account) {
    if (pwd.length < 6) return fail('密码不少于 6 位');
    // 查重要排除申请人自己：上面明确允许 rejected 覆盖重申，
    // 若把自己那条旧记录也数进来，被驳回的人用原账号重新申请必然被自己挡住。
    const dup = await db.collection(USERS).where({ account: account, _openid: _.neq(openid) }).count();
    if (dup.total > 0) return fail('该账号已被注册，请更换');
  }

  // 初始负责人不再「谁先注册谁当」——那样真正的负责人还没注册时，外人抢先注册就成了负责人。
  // 只有 BOOTSTRAP 里指定的自举账号能自动启用并成为负责人/运维；其余一律 pending，
  // 必须由已启用的负责人/运维审批后才能用。要新增初始负责人账号，往 BOOTSTRAP 里加即可。
  // 自举后门只在「系统还没有在职运维」时有效：你们的那个运维一旦存在，这个明文账号
  // 就再也不能自动变运维/负责人（别人抢注也只能 pending、等审批）。
  // 若运维账号意外被删、系统里一个在职运维都没有了，后门自动恢复，用于应急重建。
  const _adminCnt = await db.collection(USERS).where({ role: 'admin', status: 'active' }).count();
  const bootstrapOpen = (_adminCnt.total || 0) === 0;
  const isBootstrap = bootstrapOpen && !!account && BOOTSTRAP_ACCOUNTS.indexOf(account) >= 0;
  let role;
  if (isBootstrap) {
    role = e.role === 'admin' ? 'admin' : 'boss';
  } else {
    role = ROLES.indexOf(e.role) >= 0 ? e.role : 'keeper';
  }

  // 运维权限全开，仅限自举账号能取；负责人可申请但需审批。前端拦不住绕过的人，这一道才算数。
  if (role === 'admin' && !isBootstrap) return fail('运维岗位仅限指定账号注册');

  // 客户（guest）必须填公司全称，且在所有客户账号里唯一。这是「防恶意注册」的关口，
  // 也是这个客户所有流水的归属钥匙（往来单位＝公司全称）。查重排除自己（被驳回重申）。
  let company = '', companyKey = '';
  if (role === 'guest') {
    company = String(e.company || '').trim();
    if (company.replace(/\s/g, '').length < 4) return fail('请填写公司全称（至少 4 个字）');
    companyKey = normCompanyKey(company);
    if (!companyKey) return fail('公司全称无效，请重填');
    const dupC = await db.collection(USERS)
      .where({ role: 'guest', companyKey: companyKey, status: _.neq('rejected'), _openid: _.neq(openid) })
      .count();
    if (dupC.total > 0) return fail('该公司全称已被注册，如是贵公司请联系管理员');
  }

  // 手机号：本系统已取消账号密码，改用一键手机号登记（2026-09-16 马超定）。
  // 正常注册一律要手机号；只有自举应急账号（account 白名单、当前无在职运维时）可无手机号，
  // 用于系统里一个管理员都没有时的重建。全表唯一，重复拒。
  const regPhone = String(e.phone || '').trim();
  if (!regPhone && !isBootstrap) return fail('请先一键验证手机号');
  if (regPhone) {
    if (!/^1\d{10}$/.test(regPhone)) return fail('手机号格式不对');
    // 只认微信核验过的号：本次验证的凭据，或被驳回重申时原记录里已核验过的同一个号
    const sigOk = await checkPhoneSig(openid, regPhone, e.phoneSig);
    const keepOk = !!(exist && exist.phoneVerified === true && exist.phone === regPhone);
    if (!sigOk && !keepOk && !isBootstrap) return fail('手机号验证已过期，请重新一键验证');
    const dupPhone = await db.collection(USERS)
      .where({ phone: regPhone, status: _.neq('rejected'), _openid: _.neq(openid) }).count();
    if (dupPhone.total > 0) return fail('该手机号已注册');
  }

    const salt = account ? crypto.randomBytes(8).toString('hex') : '';
  const data = {
    _openid: openid,
    name: name,
    account: account,
    pwdSalt: salt,
    pwdHash: account ? hashPwd(pwd, salt) : '',
    position: String(e.position || '').trim() || ROLE_LABEL[role] || role,
    phone: String(e.phone || '').trim(),
    phoneVerified: !!String(e.phone || '').trim(),   // 走到这里的号都核验过（上面凭据那一关）
    role: role,
    company: company,
    companyKey: companyKey,
    status: isBootstrap ? 'active' : 'pending',
    applyTime: db.serverDate(),
    approveBy: isBootstrap ? '系统初始化' : '',
    approveTime: isBootstrap ? db.serverDate() : null
  };
  // 被驳回的人重新申请：覆盖原记录、状态回到待审批，不新建（避免同一 openid 多条记录）
  if (exist) {
    // 账号/密码只在这次真的填了才覆盖。原来无条件写回：重申表单里账号框是空的，
    // 提交一次就把原来那套账号密码抹成空串，人还不知道。
    // 第几次申请：审核卡上要标「第 2 次申请」，并把上次驳回原因摆出来——
    // 领导看得到他上次为什么没过，申请人也看得到该改什么（2026-09-18 规格③C）。
    // 次数不另存计数器，按审核历史里「被驳回过几次」算：+1 就是这一次。
    const tries = ((exist.reviewHistory || []).filter(function (h) { return h && h.pass === false; }).length) + 1;
    const upd = { name: name, position: data.position, phone: data.phone, phoneVerified: data.phoneVerified, role: role,
      status: 'pending', applyTime: db.serverDate(), approveBy: '', approveTime: null, reviewNote: '',
      applyTimes: tries,
      // rejectNote 留着不清：重申的表单顶上要常显「上次驳回原因」，清了就看不见要改什么
      lastRejectNote: String(exist.rejectNote || '') };
    if (account) { upd.account = account; upd.pwdSalt = salt; upd.pwdHash = data.pwdHash; }
    if (role === 'guest') { upd.company = company; upd.companyKey = companyKey; }
    await db.collection(USERS).doc(exist._id).update({ data: upd });
    if (regPhone) await burnPhoneSig(openid);
    return done({ user: publicUser(Object.assign({}, exist, data, { status: 'pending' })), reapplied: true });
  }
  const r = await db.collection(USERS).add({ data: data });
  // 先查后写挡不住并发：写完复查，同一 openid / 同一手机号出现多条时只留 _id 最小的那条，其余撤回
  const clash = [{ _openid: openid }];
  if (regPhone) clash.push({ phone: regPhone, status: _.neq('rejected') });
  for (const w of clash) {
    const same = await db.collection(USERS).where(w).field({ _id: true }).limit(20).get().catch(function () { return { data: [] }; });
    const ids = (same.data || []).map(function (x) { return String(x._id); }).sort();
    if (ids.length > 1 && ids[0] !== String(r._id)) {
      await db.collection(USERS).doc(r._id).remove().catch(function () {});
      return fail(w.phone ? '该手机号已注册' : '已经提交过申请，请刷新后查看');
    }
  }
  if (regPhone) await burnPhoneSig(openid);
  return done({ user: publicUser(Object.assign({ _id: r._id }, data)), first: isBootstrap });
}

// 老客户账号补公司全称：绑定一次即锁定，之后要改只能找管理员——
// 否则占了名字又释放、来回蹭别家公司名，唯一性就形同虚设。
async function actSetCompany(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (me.role !== 'guest') return fail('仅客户账号可绑定公司');
  if (String(me.company || '').trim()) return fail('公司全称已绑定，如需变更请联系管理员');
  const company = String(e.company || '').trim();
  if (company.replace(/\s/g, '').length < 4) return fail('请填写公司全称（至少 4 个字）');
  const companyKey = normCompanyKey(company);
  if (!companyKey) return fail('公司全称无效，请重填');
  const dupC = await db.collection(USERS)
    .where({ role: 'guest', companyKey: companyKey, status: _.neq('rejected'), _openid: _.neq(me._openid) })
    .count();
  if (dupC.total > 0) return fail('该公司全称已被注册，如是贵公司请联系管理员');
  await db.collection(USERS).doc(me._id).update({ data: { company: company, companyKey: companyKey } });
  return done({ company: company });
}

// 账号重建第③步：把除闻喜库和运维之外的账号全部退役（保留记录不删）。
// 两段式：默认只读体检，带 key 才真写。仅运维可调。
async function actRetireUsers(me, e) {
  if (me.role !== 'admin' || !isActive(me)) return fail('仅运维可执行账号退役');
  const key = String(e.key || '');
  const write = (key === 'RETIRE-GO');

  // 查出所有 active 用户（排除运维和闻喜库和调用者自己）
  const all = await db.collection(USERS).where({ status: 'active' }).limit(1000).get();
  const targets = (all.data || []).filter(function (u) {
    if (u.role === 'admin' || u.role === 'wenxi') return false;
    if (u._openid === me._openid) return false;
    return true;
  });

  if (!write) {
    return done({
      dryRun: true,
      count: targets.length,
      list: targets.map(function (u) { return { name: u.name, role: ROLE_LABEL[u.role] || u.role, id: u._id }; }),
      hint: '确认无误后传 key:"RETIRE-GO" 执行'
    });
  }

  let retired = 0;
  for (var i = 0; i < targets.length; i++) {
    await db.collection(USERS).doc(targets[i]._id).update({
      data: { status: 'retired', retiredAt: db.serverDate(), retiredBy: me.name }
    });
    retired++;
  }
  await oplog(me, '批量退役账号', '退役 ' + retired + ' 人（闻喜库和运维保留）');
  return done({ retired: retired });
}

// 手机号一键验证：前端 getPhoneNumber 拿到 code，传给服务端换取真实手机号并存入 users
// 接口按次收费 0.03 元，需在公众平台后台充值后方可调用
async function actBindPhone(openid, e) {
  const code = String(e.code || '');
  if (!code) return fail('缺少手机号验证码');
  let phoneInfo;
  try {
    phoneInfo = await cloud.openapi.phonenumber.getPhoneNumber({ code: code });
  } catch (err) {
    const msg = (err && err.errMsg) || String(err);
    if (msg.indexOf('insufficient') >= 0 || msg.indexOf('quota') >= 0) {
      console.error('[bindPhone] 手机号验证额度不足，请在微信公众平台充值');
      return fail('手机号验证暂时用不了，请联系管理员');
    }
    console.error('[bindPhone] ' + msg);
    return fail('手机号没取到，请退出重进再试一次；还不行请联系管理员');
  }
  const phone = (phoneInfo && phoneInfo.phoneInfo && phoneInfo.phoneInfo.purePhoneNumber) || '';
  if (!phone) return fail('未能获取到手机号，请重试');
  const me = await findMe(openid);
  // 老库搬来、还没接上新小程序的账号（没有 _openid 也没有 uid）：手机号对上就接回。
  // 微信核验过的手机号就是本人，比原来的账号密码认领更可靠。
  if (!me) {
    const fr = await db.collection(USERS).where({ phone: phone, status: _.neq('rejected') }).limit(5).get()
      .catch(function () { return { data: [] }; });
    // 只接回「在职、没人用过、这个号唯一对应」的那一条：退役/待审批的不接（接回后注册会卡死、还可能连岗位一起拿走）；
    // 同号命中两条以上说明老库手填有重，交给管理员处理，不猜
    const hits = fr.data || [];
    const free = hits.filter(function (u) { return !u._openid && !u.uid && u.status === 'active'; });
    if (hits.length === 1 && free.length === 1) {
      const u = free[0];
      await db.collection(USERS).doc(u._id).update({
        data: { uid: openid, claimTime: db.serverDate(), phoneVerified: true, phoneVerifiedAt: db.serverDate() }
      });
      await oplog(u, '手机号验证接回老账号', u.name + '　' + phone.slice(0, 3) + '****' + phone.slice(7));
      return done({ phone: phone, claimed: true,
        user: publicUser(Object.assign({}, u, { uid: openid, _openid: openid, phoneVerified: true })) });
    }
  }
  // 全表唯一：同一个手机号不能绑两个账号（排除已驳回的、排除本人那条）。
  // 按 _id 排除本人：运维等搬家账号的记录没有 _openid，用 _openid 排除会把自己算成重复。
  const w = { phone: phone, status: _.neq('rejected') };
  if (me) w._id = _.neq(me._id); else w._openid = _.neq(openid);
  const dup = await db.collection(USERS).where(w).count();
  if (dup.total > 0) return fail('该手机号已被其他账号使用，请联系管理员');
  if (me) {
    await db.collection(USERS).doc(me._id).update({ data: { phone: phone, phoneVerified: true, phoneVerifiedAt: db.serverDate() } });
    return done({ phone: phone, verified: true });
  }
  // 还没注册：给一张 30 分钟有效的凭据，注册时服务端只认凭据里的号
  return done({ phone: phone, phoneSig: await signPhone(openid, phone) });
}

async function actPendingUsers(me) {
  if (!isBoss(me) || !isActive(me)) return fail('仅已启用的领导或运维可查看待审批人员');
  // 待审批注册不设死上限：截断会让漏在外面的人永远审不到，红点数也少报。
  const r = await db.collection(USERS).where({ status: 'pending' }).orderBy('_id', 'asc').limit(1000).get();
  return done((r.data || []).map(listUser));
}

// ═══ 账号资料自助改（2026-09-18 规格②）════════════════════════════
// 四个字段规则不一样，别做成一律可改：
//   · 姓名   —— 能改，但要领导批（姓名印在提货单、结算单上，改了影响已发出去的纸）；
//   · 手机号 —— 能改，但走微信重新验证，不给手填（一人一号靠的就是这道验证）；
//   · 公司全称（客户）—— 不能改。换公司＝换客户身份，他名下的流水、额度、往来单位全挂在这个名字上；
//   · 岗位   —— 不能改。自己给自己换岗就等于自己给自己发权限。
// 前两条走这里，后两条服务端直接拒（前端也只读，两道都要有）。
async function actApplyProfile(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  const name = String(e.name || '').trim();
  const reason = String(e.reason || '').trim();
  if (e.role !== undefined) return fail('岗位不能自己改，请联系运维');
  if (e.company !== undefined) return fail('公司全称不能自己改，换公司请联系业务经理');
  if (!name) return fail('请填写姓名');
  if (name.length < 2 || name.length > 10) return fail('姓名 2 到 10 个字');
  if (name === String(me.name || '')) return fail('姓名没有变化');
  const dup = await db.collection(USERS)
    .where({ name: name, status: _.in(['active', 'pending']), _openid: _.neq(me._openid) }).count();
  if (dup.total > 0) return fail('已经有同名的在职账号了，请联系运维确认');
  const had = await db.collection(REQUESTS).where({ kind: 'profile', _openid: me._openid, status: 'pending' }).count();
  // 拒绝的同时给出路（2026-09-20）：原来只说「等结果出来再提」——
  // **而他明明能去「我的」撤回那条再提**，那是"只说不行、不说出路"。
  // 「撤回」两个字与 mine 那颗按钮一个字不差（三处同名那条规矩）。
  if (had.total > 0) return fail('你有一条资料修改申请在等审批。要改成别的名字，先去「我的」撤回那条申请');
  const signers = await bossSigners(me._openid);
  if (!signers.length && me.role !== 'admin') return fail('暂无可审批的负责人，请联系运维');
  const data = {
    _openid: me._openid,
    kind: 'profile',
    userId: String(me._id || ''),
    type: 'edit',
    reason: reason,
    changes: { fields: { name: name } },
    // 和改单审批同形：一套渲染两处用（approve 页的 .diffs 直接吃这个）
    diffs: [{ label: '姓名', from: String(me.name || '空'), to: name }],
    status: 'pending',
    signers: signers,
    signed: [],
    byName: me.name,
    byRole: me.role,
    createTime: db.serverDate(),
    reviewBy: '', reviewNote: '', reviewTime: null
  };
  const r = await db.collection(REQUESTS).add({ data: data });
  try {
    await sendApproveNotice(signers, { orderCode: '', result: '待审批',
      title: ((me.name || '') + ' 改姓名').slice(0, 20), page: 'pages/approve/index' });
  } catch (err) { console.error('资料修改推送失败', err && err.message); }
  return done({ id: r._id });
}

// 我自己那条待审的资料修改（「我的」页顶上要显示，并能撤回）
async function actMyProfileReq(me) {
  if (!isActive(me)) return fail('账号未启用');
  const r = await db.collection(REQUESTS)
    .where({ kind: 'profile', _openid: me._openid, status: 'pending' }).limit(1).get().catch(function () { return { data: [] }; });
  const q = (r.data || [])[0] || null;
  return done({ req: q ? { _id: q._id, diffs: q.diffs || [], createTime: q.createTime } : null });
}

async function actReviewUser(me, e) {
  if (!isBoss(me) || !isActive(me)) return fail('仅已启用的领导或运维可审批人员');
  const id = String(e.id || '');
  if (!id) return fail('缺少人员标识');
  if (id === me._id) return fail('不能审批自己的账号');
  // 先读一份用来留痕：update 之后这条记录的 status 已经变了，读不出他原来申请的是什么岗
  const pre = await db.collection(USERS).doc(id).get().catch(function () { return null; });
  const u2 = pre && pre.data;
  // 驳回必须说清为什么（2026-09-18 规格③C）：原来驳回不收原因，申请人只看到「注册申请未通过」，
  // 不知道哪里不对、重申也不知道改什么——新人被驳一次就卡死在门外，只能去问人。
  // 口径：凡是告诉用户「有问题」的文案，都要说清该谁做什么。
  const note = String(e.note || '').trim();
  if (!e.pass && note.length < 2) return fail('请写明驳回原因，申请人要照着改');
  const r = await db.collection(USERS).where({ _id: id, status: 'pending' }).update({
    data: {
      status: e.pass ? 'active' : 'rejected',
      approveBy: me.name,
      approveTime: db.serverDate(),
      rejectNote: e.pass ? '' : note,
      // 审核历史单独留一串：重申多次时要看得到每一次为什么被驳（不是只留最后一条）
      reviewHistory: _.push([{ at: new Date(), by: me.name, pass: !!e.pass, note: note }])
    }
  });
  if (!r.stats.updated) return fail('该申请已处理');
  // 谁把谁放进来的、按什么岗放进来的，事后要查得到
  await oplog(me, e.pass ? '审批通过人员注册' : '驳回人员注册',
    (u2 && u2.name ? u2.name : id) + '　申请岗位 ' + (ROLE_LABEL[(u2 && u2.role) || ''] || (u2 && u2.role) || '—'));

  // 归属衔接：审批通过业务经理时，若存在同姓名的 retired 业务经理，
  // 把老单上的 salesOpenid 迁到新 openid（幂等：同名已迁过的不重复）
  if (e.pass && u2 && u2.role === 'sales') {
    const newUser = await db.collection(USERS).doc(id).get().catch(function () { return null; });
    const newOpenid = newUser && newUser.data && newUser.data._openid;
    if (newOpenid) {
      const retired = await db.collection(USERS)
        .where({ name: u2.name, role: 'sales', status: 'retired', _openid: _.neq(newOpenid) })
        .limit(10).get();
      let migrated = 0;
      for (var ri = 0; ri < (retired.data || []).length; ri++) {
        var oldOid = retired.data[ri]._openid;
        if (!oldOid || oldOid === newOpenid) continue;
        // 迁 orders 表的 salesOpenid
        var mr = await db.collection(ORDERS)
          .where({ salesOpenid: oldOid }).update({ data: { salesOpenid: newOpenid, salesMigratedFrom: oldOid } });
        migrated += (mr.stats && mr.stats.updated) || 0;
        // 也在旧用户记录上标注已迁移到谁
        await db.collection(USERS).doc(retired.data[ri]._id).update({
          data: { migratedTo: newOpenid, migratedAt: db.serverDate() }
        });
      }
      if (migrated > 0) {
        await oplog(me, '归属迁移', u2.name + ' 业务经理：' + migrated + ' 张单的 salesOpenid 迁至新账号');
      }
    }
  }

  return done({ id: id, pass: !!e.pass });
}

// 查在册（已启用）人员：给改角色用。仅已启用领导/运维可看。
async function actActiveUsers(me) {
  if (!isBoss(me) || !isActive(me)) return fail('仅已启用的领导或运维可查看在册人员');
  const r = await db.collection(USERS).where({ status: 'active' }).limit(100).get();
  return done((r.data || []).map(listUser));
}

// 在职业务经理的姓名清单（只给名字，不给 openid/账号）：客户提计划时选「找哪位业务经理」（2026-09-09 用户定：
// 客户提交时就要写业务经理，业务经理好去认领）。所有已启用账号（含客户）可查。
// 录计划「输过就有备选」（2026-09-11 马超定）：把以往计划、出库单里用过的司机（车牌+姓名+电话+证件号）
// 和客户名汇总给提计划页，选一条就把四项一次带齐。
// 客户账号只汇总自己提过的计划（跟 myPlans 同口径：_openid in meIds），看不到别家的司机，也不给客户名；内部岗看全部。
// 返回完整号码（选中后要原样填进表单），打码只在前端列表里显示时做。
async function actQPlanSuggest(me) {
  if (!isActive(me)) return fail('账号未启用');
  const guest = me.role === 'guest';
  // 2026-09-18 角色隔离：这个接口回的是全部客户名 + 司机手机号、身份证全号。
  // 只有要填这些表单的岗位才给：客户（自己的）、业务经理（自己名下的）、库管和领导。物采、闻喜库一律空。
  if (!guest && ['boss', 'admin', 'keeper', 'sales'].indexOf(me.role) < 0) return done({ drivers: [], customers: [] });
  const pq = guest ? db.collection(PLANS).where({ _openid: meIds(me) }) : db.collection(PLANS);
  const pr = await pq.orderBy('createTime', 'desc').limit(300).get().catch(function () { return { data: [] }; });
  let outs = [];
  if (!guest) {
    const orr = await db.collection(ORDERS).where({ mode: 'out', voided: _.neq(true) })
      .orderBy('createTime', 'desc').limit(300).get().catch(function () { return { data: [] }; });
    outs = orr.data || [];
  }
  const drivers = [], seenD = {}, customers = [], seenC = {};
  const addD = function (truck, driver, phone, idNo) {
    const t = String(truck || '').replace(/\s/g, '').toUpperCase();
    const d = String(driver || '').trim();
    // 单头「晋A12345 等 3 车」、「待补」都不是一辆真车，不进备选
    if (!t || t === '待补' || /等/.test(t) || !d) return;
    const k = t + '|' + d;
    if (seenD[k]) return;
    seenD[k] = 1;
    drivers.push({ truck: t, driver: d, phone: String(phone || '').trim(), idNo: String(idNo || '').trim() });
  };
  const addC = function (n) {
    n = String(n || '').replace(/\s/g, '');
    if (n && !seenC[n]) { seenC[n] = 1; customers.push(n); }
  };
  // 业务经理只从自己名下的计划和单据里取备选，别把别人的客户和司机带出来
  const mine = function (x) { return !salesScope(me) || ownsSales(me, x); };
  (pr.data || []).filter(mine).forEach(function (p) {
    (Array.isArray(p.trucks) ? p.trucks : []).forEach(function (t) { addD(t.truckNo, t.driver, t.driverPhone, t.driverIdNo); });
    addD(p.truckNo, p.driver, p.driverPhone, p.driverIdNo);
    if (!guest) addC(p.customerName);
  });
  outs.filter(mine).forEach(function (o) {
    // 一单多车：行上有自己的司机才认；行上没有就只认单头那一对，别把单头司机安到别的车上
    (o.items || []).forEach(function (it) { if (it.driver) addD(it.truck, it.driver, it.driverPhone, it.driverIdNo); });
    addD(o.truck, o.driver, o.driverPhone, o.driverIdNo);
    addC(o.party);
  });
  return done({ drivers: drivers.slice(0, 200), customers: customers.slice(0, 100) });
}

async function actQSalesNames(me) {
  if (!isActive(me)) return fail('账号未启用');
  const r = await db.collection(USERS).where({ role: 'sales', status: 'active' }).limit(100).get()
    .catch(function () { return { data: [] }; });
  const names = [];
  (r.data || []).forEach(function (u) { const n = String(u.name || '').trim(); if (n && names.indexOf(n) < 0) names.push(n); });
  return done(names);
}

// 改角色：把某个已启用人员改成 库管/物采/业务经理/领导/客户。
// 运维(admin)是自举账号、权限特殊，不在这里改；也不能改自己（防误改锁死或自我提权）。
async function actSetUserRole(me, e) {
  // 小程序已上线：岗位只有运维能改（马超 2026-09-17），领导仍可审批注册、删人
  if (me.role !== 'admin' || !isActive(me)) return fail('岗位只能由运维修改');
  const id = String(e.id || '');
  const role = String(e.role || '');
  if (!id) return fail('缺少人员标识');
  if (id === me._id) return fail('不能修改自己的角色');
  if (['keeper', 'purchase', 'sales', 'boss', 'guest', 'wenxi'].indexOf(role) < 0) {
    return fail('只能改为 库管 / 物采 / 业务经理 / 领导 / 客户 / 闻喜库');
  }
  const cur = await db.collection(USERS).doc(id).get().catch(() => null);
  const u = cur && cur.data;
  if (!u) return fail('查无此人');
  if (u.status !== 'active') return fail('只能修改已启用的人员');
  if (u.role === 'admin') return fail('运维账号不在此修改');
  if (u.role === role) return fail('岗位没有变化');
  const r = await db.collection(USERS).doc(id).update({
    data: {
      role: role,
      position: ROLE_LABEL[role] || role,
      roleChangeBy: me.name,
      roleChangeAt: db.serverDate()
    }
  });
  if (!r.stats.updated) return fail('修改未生效，请重试');
  await oplog(me, '变更人员岗位',
    (u.name || '') + '　' + (ROLE_LABEL[u.role] || u.role) + ' → ' + (ROLE_LABEL[role] || role));
  return done({ id: id, role: role });
}

// 删除在册人员：从 users 表移除。此人再进入即视为未注册，需重新注册审批。
// 历史单据按姓名存(byName)，删人不影响已入账数据。守卫同改角色：只领导/运维、不能删自己、不能删运维。
// 重置某人的登录密码（2026-09-03 用户定：系统原来没有任何改密码/找回入口，
// 谁忘了密码就只能进云开发控制台手改 pwdHash/pwdSalt——那是运维的活，不该是常态）。
// 比改角色更敏感，所以比 setUserRole 更严：**只有运维能调**，领导不行。
// 重置不改 uid/oldOpenid —— 那人手机上的登录态和他名下的历史单据一概不受影响。
async function actResetPwd(me, e) {
  if (me.role !== 'admin' || !isActive(me)) return fail('仅运维可重置密码');
  const id = String(e.id || '');
  const pwd = String(e.pwd || '');
  if (!id) return fail('缺少人员标识');
  if (id === me._id) return fail('不能重置自己的密码');
  if (pwd.length < 6) return fail('新密码至少 6 位');
  const cur = await db.collection(USERS).doc(id).get().catch(() => null);
  const u = cur && cur.data;
  if (!u) return fail('查无此人');
  if (u.role === 'admin') return fail('运维账号的密码不在此重置');
  if (!u.account) return fail('这个人没设过登录账号，重置密码没有意义');
  // 换一副新盐，不复用旧的：旧盐配旧口令的那对哈希从此彻底作废
  const salt = crypto.randomBytes(8).toString('hex');
  const r = await db.collection(USERS).doc(id).update({
    data: {
      pwdSalt: salt,
      pwdHash: hashPwd(pwd, salt),
      pwdResetBy: me.name,
      pwdResetAt: db.serverDate()
    }
  });
  if (!r.stats.updated) return fail('重置未生效，请重试');
  // 留痕只记谁给谁重置的，**绝不落密码明文**
  await oplog(me, '重置登录密码', (u.name || '') + '　' + (u.account || ''));
  return done({ id: id, name: u.name || '' });
}

async function actRemoveUser(me, e) {
  if (!isBoss(me) || !isActive(me)) return fail('仅已启用的领导或运维可删除人员');
  const id = String(e.id || '');
  if (!id) return fail('缺少人员标识');
  if (id === me._id) return fail('不能删除自己');
  const cur = await db.collection(USERS).doc(id).get().catch(() => null);
  const u = cur && cur.data;
  if (!u) return fail('查无此人');
  if (u.role === 'admin') return fail('运维账号不能在此删除');
  // 领导删领导/闻喜库再让对方重注册、自己批，等于绕过「岗位只有运维能改」：这两类只有运维能删
  if (me.role !== 'admin' && (u.role === 'boss' || u.role === 'wenxi')) return fail('领导和闻喜库账号只能由运维删除');
  const r = await db.collection(USERS).doc(id).remove();
  if (!r.stats || !r.stats.removed) return fail('删除未生效，请重试');
  // 删人比改岗更不可逆，改岗都记了，这里不能不记
  await oplog(me, '删除人员', (u.name || '') + '　' + (ROLE_LABEL[u.role] || u.role || ''));
  return done({ id: id, name: u.name });
}

// ---------- 建单 ----------

async function actAddOrder(me, e) {
  if (!isActive(me)) return fail('账号未启用，无法登记');
  // 录数据只能业务岗。前端虽然不给领导「出入库」页签，但页签是本地角色算的、
  // 还有 60 秒缓存，改岗后仍能进页提交；构造调用更是直通。这道必须在服务端。
  if (!canWrite(me)) return fail('只有业务岗可以登记单据');

  const o = e.order || {};
  // 类型非法别静默当入库（会虚增库存），直接报错
  if (['in', 'out', 'direct'].indexOf(o.mode) < 0) return fail('单据类型不对');
  const mode = o.mode;
  // 拆岗后按单据类型再判一次：货进库归库管（他是实物保管人），
  // 卖出去和直发归业务经理（起点永远是客户要货）。两边不交叉。
  if (mode === 'in' && !isKeeper(me)) return fail('入库单由库管登记');
  if (mode !== 'in' && !isSales(me)) return fail('出库单与直发单由业务经理登记');
  const truck = String(o.truck || '').trim();
  const date = String(o.date || '').trim();
  // 直发（马超 2026-09-11）：业务经理直录，不走出入库；只填金额、规格、数量、项目地点、对方公司——车牌不强求
  if (!truck && mode !== 'direct') return fail('请填写车牌号');
  if (mode === 'direct') {
    if (!String(o.party || '').trim()) return fail('直发请填写对方公司名称');
    if (!String(o.address || o.projectName || '').trim()) return fail('直发请填写项目地点');
  }
  if (!isRealYMD(date)) return fail('业务日期不是有效日期');

  // ══ 追加式订正（2026-09-20）：这条路**不从这儿落库** ══
  // 订正是"动账"里最该留痕的一种，而 addOrder 不走审批 —— 从这儿放行等于
  // 我们守了一整晚的封账保护旁边开了一扇没锁的门：任何人点一下就能往账上写一行负吨数，
  // 没人签、没人知道。所以订正一律走 applyRequest（type='correct'）→ 领导会签 → 批了才由
  // actReviewRequest 落这条记录。服务端自己的既定态度就写在下面那条注释里：「照样领导批、强留痕」。
  if (String(o.correctsOrderId || '').trim()) {
    return fail('订正要从那张单上发起，领导批准后自动生成这一笔');
  }

  const badSpec = [];
  const items = normItems(o.items, o.grade, badSpec);
  // 坏规格要先说，否则会被下面那句「重量没填对」盖过去，人照着改重量怎么也改不对
  if (badSpec.length) {
    return fail('规格「' + badSpec[0] + '」不在清单里，不能入账。'
      + '盘螺、高线要写成「盘螺Φ6」「高线Φ8」这种带品类的写法；确实是新规格请先联系运维加进清单。');
  }
  // 填了规格却没被收进来的行 = 重量空/非数字/≤0，别静默少一车货
  const specRows = (o.items || []).filter(x => String((x && x.spec) || '').trim()).length;
  if (specRows > items.length) return fail('有货物的重量没填对（空/非数字或≤0），请检查后再提交');
  if (!items.length) return fail('请至少填写一项货物');
  const noPrice = missingSalePrice(items, mode);
  if (noPrice) return fail(noPrice);

  const fromSettle = o.source === 'settle';
  // 只认真实的云存储凭证(cloud:// fileID)，垃圾字符串一律滤掉——否则 verified 会被伪造
  const photos = (Array.isArray(o.photos) ? o.photos : []).filter(p => /^cloud:\/\//.test(String(p)));
  // 补录是事后行为，单据就在手上，拿不出凭证就不该认这车货
  if (fromSettle && !photos.length) return fail('结算单补录须上传实物凭证照片');

  const t = totalsOf(items);
  // 幂等兜底：云函数 20 秒超时，弱网下客户端已经报「提交失败」、服务端却写成功了，
  // 用户照提示再点一次 = 同一车货入两次账（库存虚增、应付多算），两张单编号不同、
  // 照片也不同，事后没有任何地方会报出来。出库导入那条路早就有这道兜底，建单没有。
  {
    const totalW0 = Number(items.reduce((s, i) => s + Number(i.weight || 0), 0).toFixed(3));
    if (truck && totalW0 > 0) {
      const dupList = await db.collection(ORDERS)
        .where({ voided: _.neq(true), mode: mode, date: date, truck: truck })
        .limit(20).get().catch(() => ({ data: [] }));
      const nowMs = Date.now();
      // 提示语让用户「填提货单号再提交」以区分另一趟货，那判重就必须认这个单号：
      // 本次带了非空提货单号、且和撞上的旧单单号不同 → 是另一趟货，放行（否则那句提示是空头支票）。
      const myTicket = String(o.ticketNo || '').trim();
      const hit = (dupList.data || []).some(x => {
        if (Math.abs(Number(x.totalWeight || 0) - totalW0) >= 0.005) return false;
        if (myTicket && String(x.ticketNo || '').trim() !== myTicket) return false;
        const ct = x.createTime ? new Date(x.createTime).getTime() : 0;
        return ct && (nowMs - ct) < 30 * 60 * 1000;
      });
      if (hit) {
        return fail('这车（' + truck + ' / ' + date + ' / ' + totalW0 + ' 吨）几分钟前刚登记过，没有重复建单。' +
                    '如果确实是另一趟货，请填上提货单号再提交，或稍后再试。');
      }
    }
  }

  const code = await nextCode(mode, date);   // 原子取号，防同秒并发撞号
  const channel = mode === 'in' ? '' : (o.channel === 'external' ? 'external' : 'internal');

  const data = {
    _openid: me._openid,
    // 归属（2026-09-18 补）：出库/直发手工建单也要记业务经理，否则 ownsSales 认成「归属不明＝谁都能改」，
    // 别的业务经理照样能看能结算能开单。只有计划那条路记了归属，这条和 settle 的导入都漏了。
    salesOpenid: mode !== 'in' && me.role === 'sales' ? me._openid : '',
    salesManager: mode !== 'in' && me.role === 'sales' ? String(me.name || '') : '',
    code: code,
    mode: mode,
    channel: channel,
    ticketNo: String(o.ticketNo || '').trim(),
    truck: truck,
    driver: String(o.driver || '').trim(),
    party: String(o.party || '').trim(),
    warehouse: String(o.warehouse || '').trim(),
    region: String(o.region || '').trim(),      // 交货地区（出库销售用）
    freight: Number(o.freight) || 0,            // 该地区建龙运费（带符号）；|| 0 在外面，'abc' 不会变 NaN 入库
    grade: String(o.grade || 'HRB400E'),
    date: date,
    opTime: String(o.opTime || ''),
    remark: String(o.remark || '').trim(),
    items: items,
    totalWeight: t.totalWeight,
    totalPieces: t.totalPieces,
    totalSale: t.totalSale,
    totalCost: 0,
    // 回款方式（2026-08-30 加）：prepay 先款后货 / credit 先货后款。只对出库、直发有意义。
    // 不传一律 prepay——与本字段出现之前的行为完全一致，老单不受影响。
    payMode: mode === 'in' ? '' : (o.payMode === 'credit' ? 'credit' : 'prepay'),
    // 回款状态：对内保供走集团结算，恒挂应收；对外销售看回款方式——
    // 先款后货落地即已回款，先货后款挂应收。
    // 原来只看 channel，等于「对外一律款到发货」，赊出去的货也算成钱已到。
    payStatus: (mode !== 'in' && channel === 'external') ? 'paid' : 'unpaid',   // 对外一律先款后货=已回款，不给 credit 留后门(2026-09-06)
    photos: photos,
    // 现场登记并当场拍了凭证的，落地即已核实；导入/无凭证的等人补拍
    verified: photos.length > 0,
    verifyBy: photos.length > 0 ? me.name : '',
    verifyTime: photos.length > 0 ? db.serverDate() : null,
    operator: me.name,
    source: fromSettle ? 'settle' : 'field',
    voided: false,
    settleStatus: 'none',
    // 出库单盖个戳：这张单是在「开单前必须有库房盖章出库单」这条规矩下建的。
    // 卡口只认这个戳，不认日期——老单没有戳，天然按老规矩走。直发不进库、没有库房盖章单，不盖戳。
    wbRequired: mode === 'out',
    // 直发（马超 2026-09-11「直接计入数据」）：录入时的单价就是结算价，落地即销售结算闭环，后面只剩开销项票
    projectName: String(o.projectName || '').trim(),
    address: String(o.address || '').trim(),
    saleSettleStatus: mode === 'direct' ? 'settled' : '',
    saleSettleNo: mode === 'direct' ? saleCodeOf(code) : '',
    saleSettleDate: mode === 'direct' ? date : '',
    saleSettleBy: mode === 'direct' ? 'direct' : '',
    saleSettlePrice: (mode === 'direct' && t.totalWeight > 0) ? Number((t.totalSale / t.totalWeight).toFixed(2)) : 0,
    logs: [logOf(me, mode === 'in' ? '登记入库单' : (mode === 'direct' ? '登记直发单' : '登记出库单'),
      (truck ? '车号 ' + truck + '　' : '') + items.length + ' 行　合计 ' + t.totalWeight + ' 吨')],
    createTime: db.serverDate()
  };

  const r = await db.collection(ORDERS).add({ data: data });
  return done({ id: r._id, code: code });
}

// ---------- 修改/作废申请 ----------

async function actApplyRequest(me, e) {
  if (!isActive(me)) return fail('账号未启用，无法提交申请');
  // 发起改单/作废的是三个业务岗；负责人是审批方，不自己发起（否则会签名单会把自己排掉→空名单卡死）。
  // 前端已藏按钮，这里服务端再卡一道，防直接构造调用绕过。
  if (['keeper', 'purchase', 'sales', 'admin'].indexOf(me.role) < 0) {
    return fail('当前岗位无需发起申请（负责人可直接审批）');
  }

  // unseal：封账单申请解封；unvoid：作废单申请恢复（2026-09-18 起作废不再是死路一条）
  // correct（2026-09-20 追加式订正）：已封账的单原始记录不能动，但数不对要有活路——
  // 另记一笔反向的，原单留着。**它照样走这条审批链**（会签 + 留痕），批了才由
  // actReviewRequest 落那条记录；addOrder 那条直通路径已明确拒绝带 correctsOrderId 的单。
  // uncorrect：撤销已经生效的那一笔订正（2026-09-20 审核裁）。
  // 「一张单最多挂一笔生效的订正」这条闸留着（否则"现在到底多少吨"要把一串记录加起来），
  // **但不许死在那儿**——他订正错了要能退回来，而且是他自己在小程序里退，不用找人。
  // 这就是退款的完整形状：申请中能撤回、退成了能再走一次流程。
  const TYPES = ['edit', 'void', 'unsettle', 'unseal', 'unvoid', 'correct', 'uncorrect'];
  const type = TYPES.indexOf(e.type) >= 0 ? e.type : 'edit';
  const orderId = String(e.orderId || '');
  const reason = String(e.reason || '').trim();
  if (!orderId) return fail('缺少单据标识');
  if (reason.length < 2) return fail('请填写申请原因');

  const cur = await db.collection(ORDERS).doc(orderId).get();
  const order = cur.data;
  if (!order) return fail('单据不存在');
  // 作废单只剩一条路：申请恢复。别的申请照旧拒（对一张作废单改吨数没有意义）。
  if (order.voided && type !== 'unvoid') return fail('该单据已作废；如果不该作废，可以申请恢复');
  if (!order.voided && type === 'unvoid') return fail('这张单没有作废，不用恢复');
  // 业务经理流水全看，但改单/作废只能提自己的出库/直发单
  if (salesScope(me) && (order.mode === 'in' || !ownsSales(me, order))) {
    return fail(order.mode === 'in' ? '入库单的申请由库管或物采提交' : NOT_YOURS);
  }
  // 物采只管进货：出库/直发单不归他，连申请都不能提（原来能提，再从 listRequests 的 diffs 里
  // 把往来单位和逐行销售价读回去，等于绕过 scrubOrder 给物采擦价的口径）。2026-09-18 角色隔离
  if (me.role === 'purchase' && order.mode !== 'in') return fail('出库单与直发单的申请由业务经理提交');
  // 封账单分两类（用户 2026-09-18 拍板）：
  //   · 不动账的字段（司机四项、提货单号、备注、装卸时间、仓库）——封账也能直接改，照样领导批、强留痕；
  //   · 动账的字段（吨数、件数、价格、规格、客户名、业务日期）——要先申请解封，批了才进「已解封待修正」。
  // 为什么不一律拦死：错误往往是对账之后才发现的，系统里改不了，人就会去控制台手改——
  // 那才是真危险（绕过审批、没有留痕、可能改坏关联数据）。2026-09-18 定。
  const sealed = settleFrozen(order);
  if (sealed && type === 'void') return fail(FROZEN_MSG);
  if (sealed && type === 'unsettle') return fail(FROZEN_MSG);

  // 追加式订正：只给封账单（未封账的直接提改单申请就行，那条路更短）。
  // 形状照 climit「冲减额度」：不改原记录，另记一笔把它抵掉，两笔都在。
  let corrItems = null;
  if (type === 'correct') {
    if (!sealed) return fail('这张单没有封账，直接提交修改申请就行，不用走订正');
    // 一张单只订正一次：连着订正会让「现在到底是多少吨」要把一串记录加起来才知道，
    // 而那正是我们不希望他去做的算术。要再订正，从最新那一笔上发起。
    if (String(order.correctedBy || '')) {
      return fail('这张单已经订正过一笔（' + order.correctedBy + '）。要改那一笔，先撤销它，再重新订正');
    }
    const badC = [];
    corrItems = normItems((e.correct && e.correct.items) || [], order.grade, badC, true);
    if (badC.length) return fail('规格「' + badC[0] + '」不在清单里，不能入账');
    if (!corrItems.length) return fail('请填写要订正的吨数（负数表示冲减）');
    // 订正的冲减量不许超过原单同规格的量：多冲出来的部分在台账上是一笔无中生有的货。
    const bySpec = {};
    (order.items || []).forEach(function (x) { bySpec[x.spec] = (bySpec[x.spec] || 0) + Number(x.weight || 0); });
    for (let ci = 0; ci < corrItems.length; ci++) {
      const c = corrItems[ci], base = bySpec[c.spec];
      if (base === undefined) return fail('原单里没有「' + c.spec + '」这个规格，订正只能针对原单上有的货');
      if (c.weight < 0 && Math.abs(c.weight) > Math.abs(base) + 0.001) {
        return fail('「' + c.spec + '」原单只有 ' + Number(base).toFixed(3) + ' 吨，冲减不能超过它');
      }
    }
  }

  if (type === 'uncorrect') {
    if (!String(order.correctedBy || '')) return fail('这张单没有生效的订正，不用撤销');
  }

  // 申请解封：只有封账单谈得上解封；已经解封的不用再申请
  if (type === 'unseal') {
    if (!sealed) return fail('这张单没有封账，直接提交修改申请就行');
    if (order.unsealed === true) return fail('这张单已经解封了，直接提交修改申请');
  }

  // 撤销结算：必须确有结算回填才谈得上撤销
  if (type === 'unsettle' && !(order.items || []).some(x => x.settled === true)) {
    return fail('本单没有结算回填，无需撤销');
  }

  const dup = await db.collection(REQUESTS)
    .where({ orderId: orderId, status: 'pending' }).count();
  if (dup.total > 0) return fail('这张单已有一条待审批的申请，先等它出结果');

  let changes = null;
  if (type === 'correct') changes = { fields: {}, items: null, correct: { items: corrItems } };
  if (type === 'edit') {
    const src = e.changes || {};
    const fields = {};
    EDITABLE.forEach(k => {
      if (src.fields && Object.prototype.hasOwnProperty.call(src.fields, k)) {
        fields[k] = typeof src.fields[k] === 'string' ? src.fields[k].trim() : src.fields[k];
      }
    });
    // 建单那头有 isRealYMD 把关，改单这条路上一道都没有：
    // 改成 '' 会让这单从看板/流水的月份区间里整个消失，却仍被算进台账期初；
    // 改成别的月份还会让原月份的当天单量变少，下一张补录的单直接撞号。
    if (Object.prototype.hasOwnProperty.call(fields, 'date') && !isRealYMD(fields.date)) {
      return fail('业务日期不是有效日期');
    }
    const badSpec2 = [];
    const items = src.items ? normItems(src.items, order.grade, badSpec2) : null;
    if (badSpec2.length) {
      return fail('规格「' + badSpec2[0] + '」不在清单里，不能入账。'
        + '盘螺、高线要写成「盘螺Φ6」「高线Φ8」这种带品类的写法。');
    }
    if (src.items && !items.length) return fail('修改后至少须保留一项货物');
    // 建单卡住了，改单这条路也要卡：否则先建一张有价的、再改成没价的，闸门形同虚设。
    if (items) {
      const noPriceEdit = missingSalePrice(items, order.mode);
      if (noPriceEdit) return fail(noPriceEdit);
    }
    // 建单那头有这道校验，改单这头原来漏了（2026-08-30 巡检抓到）：
    // 传三行、中间那行重量填成空 → normItems 静默扔掉那一行 → items.length=2 不为 0 → 放行。
    // 审批页 diff 只显示「3 项 → 2 项」，文案是「货物明细」，没人会读成「有一行被吞了」。
    // 批准之后这行货连同它的吨数从库存里凭空消失。宁可让人回去改，也不能悄悄少一行。
    if (src.items) {
      const specRows2 = (src.items || []).filter(function (x) {
        return String((x && x.spec) || '').trim();
      }).length;
      if (specRows2 > items.length) {
        return fail('有 ' + (specRows2 - items.length) + ' 行货物的重量没填对（空、非数字或 ≤0），'
          + '这些行会被丢掉。请补好再提交。');
      }
    }
    // 已结算的单，成本是按行位置挂上去的，动明细会把成本对错行
    if (items && (order.items || []).some(x => x.settled === true)) {
      return fail('本单据已有结算回填，货物明细不可修改；如需调整请修改表头，或作废后重新登记');
    }
    if (!Object.keys(fields).length && !items) return fail('未检测到任何修改');
    // 动账字段：改了会牵动金额、库存、报表口径的那些
    const MONEY_FIELDS = ['party', 'date'];
    const touchesMoney = !!items || Object.keys(fields).some(function (k) { return MONEY_FIELDS.indexOf(k) >= 0; });
    if (sealed && touchesMoney && order.unsealed !== true) {
      return fail('这是已封账的单。要改吨数、件数、价格、规格、客户名或业务日期，请先申请解封（领导批准后再改）；'
        + '只改司机、车牌、提货单号、备注这些不影响账的，可以直接提。');
    }
    changes = { fields: fields, items: items };
  }

  // 代行（2026-09-18）：运维替业务经理提申请时，真实操作人和被代者都要记，日志签名标「代」。
  // 否则以后查账分不清是李杰自己提的还是马芸超代提的。
  const onBehalf = (me.role === 'admin' && order.mode !== 'in' && order.salesOpenid && order.salesOpenid !== me._openid)
    ? { openid: String(order.salesOpenid), name: String(order.salesManager || '') } : null;
  // 基准快照：申请存的是「改成什么」，不是「在什么基础上改」。审批落地前拿它和当时的单比一次，
  // 基准变了就自动作废（否则 A 的改动会盖掉 B 的改动，B 的被悄悄冲掉）。2026-09-18 定。
  const baseSnap = orderBaseSnap(order);

  // 会签名单：发起这一刻的全部在职领导，快照存下
  const signers = await bossSigners(me._openid);
  // 一个能会签的领导都没有（系统里还没启用负责人）→ 这申请没人能批，别让它进来死等。
  // 运维可越权，允许其在无领导时提交（由运维自己处理）。
  if (!signers.length && me.role !== 'admin') {
    return fail('暂无可审批的负责人，请联系运维');
  }

  const data = {
    _openid: me._openid,
    orderId: orderId,
    orderCode: order.code || '',
    orderMode: order.mode,
    type: type,
    reason: reason,
    changes: changes,
    diffs: type === 'correct'
      // 领导批的时候要一眼看出「订正谁、订正多少」：逐行摆，带正负号和单位
      ? corrItems.map(function (c) {
          return { label: '订正 ' + c.spec, from: '原单 ' + (order.code || ''),
                   to: (c.weight > 0 ? '+' : '−') + Math.abs(c.weight).toFixed(3) + ' 吨'
                       + (c.pieces ? '　' + (c.pieces > 0 ? '+' : '−') + Math.abs(c.pieces) + ' 件' : '') };
        })
      : buildServerDiffs(order, changes, type),   // 服务端现算，不信前端
    status: 'pending',
    signers: signers,     // 需要会签的领导名单（快照）
    signed: [],           // 已会签的领导
    byName: me.name,
    onBehalfOf: onBehalf, // 运维代行时记被代的业务经理（2026-09-18）
    base: baseSnap,       // 提交时的基准快照，审批落地前比对（2026-09-18）
    sealed: sealed === true,
    createTime: db.serverDate(),
    reviewBy: '',
    reviewNote: '',
    reviewTime: null
  };
  const r = await db.collection(REQUESTS).add({ data: data });

  await db.collection(ORDERS).doc(orderId).update({
    data: {
      logs: _.push([logOf(me,
        ({ void: '申请作废', unsettle: '申请撤销结算', unseal: '申请解封', unvoid: '申请恢复',
           correct: '申请追加订正', uncorrect: '申请撤销订正' })[type] || '申请修改',
        reason)])
    }
  });

  // 推送审批提醒给会签领导（模板未配置/未授权时自动跳过，不影响提交）
  try {
    await sendApproveNotice(signers, {
      type: type, orderCode: order.code, result: '待审批',
      title: (type === 'void' ? '作废申请 ' : '修改申请 ') + me.name
    });
  } catch (err) { console.error(err); }

  return done({ id: r._id });
}

// 领导一键重新封账（解封了没改、或改完想收口）。不用审批：它只是关掉那个可修改的窗口。
// 实发异常的事后知会：**不是审批**，领导点一下「知道了」就消掉，不点也不卡任何人的活。
// 做成审批卡的样子会让领导以为不点就没完成，反而堵在那儿（2026-09-18 口径）。
// 某天之后被批准改过的单（2026-09-18）：大表那边重导时要知道该重导哪个区间，
// 不用整年重来。口径：**只报改过的事实，不动任何人的表**——改别人电脑上的 Excel 太危险，
// 而且大表可能已经被人工加过批注、调过格式（方案见交接清单「大表同步」）。
async function actQEditedSince(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!isInternal(me)) return fail('无权查看');
  const from = String(e.from || '');
  const to = String(e.to || '');
  const w = { voided: _.neq(true), editCount: _.gt(0) };
  const r = await db.collection(ORDERS).where(w)
    // 归属字段要一起取：不取的话 ownsSales 看不到 salesOpenid，会把别人的单当成自己的、
    // 连客户名一起给出去（2026-09-18 演练 d95 抓到）
    .field({ code: true, date: true, mode: true, party: true, editCount: true, lastEdit: true,
             reexportNeeded: true, totalWeight: true, salesOpenid: true, salesManager: true })
    .orderBy('date', 'desc').limit(500).get().catch(function () { return { data: [] }; });
  const list = (r.data || []).filter(function (o) {
    const t = o.lastEdit && o.lastEdit.at ? new Date(o.lastEdit.at).toISOString().slice(0, 10) : '';
    if (from && t && t < from) return false;
    if (to && t && t > to) return false;
    return true;
  }).map(function (o) {
    return {
      id: String(o._id), code: o.code || '', date: o.date || '',
      mode: o.mode || '', month: String(o.date || '').slice(0, 7),
      party: salesScope(me) && !ownsSales(me, o) ? '' : (o.party || ''),
      weight: Number(o.totalWeight || 0),
      editCount: Number(o.editCount || 0),
      lastAt: o.lastEdit && o.lastEdit.at ? o.lastEdit.at : null,
      by: (o.lastEdit && o.lastEdit.by) || '', approvedBy: (o.lastEdit && o.lastEdit.approvedBy) || '',
      reexport: o.reexportNeeded === true
    };
  });
  // 按月归拢：重导时是按月导的，人要知道「哪几个月要重导」
  const byMonth = {};
  list.forEach(function (x) { byMonth[x.month] = (byMonth[x.month] || 0) + 1; });
  const months = Object.keys(byMonth).sort().reverse().map(function (m) { return { month: m, n: byMonth[m] }; });
  return done({ list: list, months: months, n: list.length });
}

async function ackActualAlert(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!(me.role === 'boss' || me.role === 'admin')) return fail('仅负责人或运维可标记已读');
  const id = String(e.id || '');
  if (!id) return fail('缺少单据标识');
  const r = await db.collection(ORDERS).where({ _id: id }).update({
    data: { actualAlertAck: true, actualAlertAckBy: me.name, actualAlertAckAt: db.serverDate(),
      logs: _.push([logOf(me, '实发异常已知悉', '')]) }
  });
  if (!r.stats.updated) return fail('单据不存在');
  return done({ id: id });
}

// 还没人看过的实发异常（给领导的待办用）
async function actualAlertsOpen() {
  const r = await db.collection(ORDERS)
    .where({ voided: _.neq(true), actualAlerts: _.exists(true), actualAlertAck: _.neq(true) })
    .field({ code: true, truck: true, date: true, actualAlerts: true, actualAlertAt: true })
    .orderBy('actualAlertAt', 'desc').limit(50).get().catch(function () { return { data: [] }; });
  return (r.data || []).filter(function (o) { return (o.actualAlerts || []).length; });
}

async function actResealOrder(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!isBoss(me)) return fail('只有领导可以重新封账');
  const id = String(e.id || '');
  if (!id) return fail('缺少单据标识');
  const r = await db.collection(ORDERS).where({ _id: id, unsealed: true }).update({ data: {
    unsealed: false, resealedAt: db.serverDate(), resealBy: me.name,
    logs: _.push([logOf(me, '重新封账', '未修改，直接收口')])
  } });
  if (!r.stats.updated) return fail('这张单没有处于解封状态');
  await oplog(me, '重新封账', '单据 ' + id);
  return done({ id: id });
}
// 当前有几张单处于「已解封待修正」：账开着没人管比改错更危险，领导和运维的待办里要看得到
async function unsealedOpen() {
  const r = await db.collection(ORDERS).where({ unsealed: true, voided: _.neq(true) }).field({ code: true, unsealAt: true, unsealBy: true }).limit(50).get().catch(function () { return { data: [] }; });
  return r.data || [];
}

async function actCancelRequest(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  const id = String(e.id || '');
  if (!id) return fail('缺少申请标识');
  const r = await db.collection(REQUESTS)
    .where({ _id: id, status: 'pending', _openid: meIds(me) })
    .update({ data: { status: 'canceled', reviewTime: db.serverDate() } });
  if (!r.stats.updated) return fail('仅可撤回本人提交且尚未审批的申请');
  return done({ id: id });
}

async function actListRequests(me, e) {
  // 必须已启用才能看。否则：任何人注册时可自选 role:'boss'(仍 pending)，而 isBoss 只看角色不看状态，
  // 未审批的人就能拿到全公司的改单/作废申请(单号、改动前后值、原因、申请人)。这一道堵死。
  if (!isActive(me)) return fail('账号未启用');
  const w = { status: e.status || 'pending' };
  // 认领过来的人，搬家前提的那些还挂在老 openid 上，两个都认
  if (!isBoss(me)) w._openid = meIds(me);      // 库管只看自己提的
  // 待办(pending)绝不能被 limit(50) 截断：超过 50 条时最旧的会被丢掉，永远审不到。
  // 提到 1000（数据库单次上限，实际到不了）；已处理(approved/rejected)是历史，看最近 50 条即可。
  const isPending = (e.status || 'pending') === 'pending';
  const r = await db.collection(REQUESTS).where(w)
    .orderBy('createTime', 'desc').limit(isPending ? 1000 : 50).get();
  return done(r.data || []);
}

async function actReviewRequest(me, e) {
  if (!isBoss(me) || !isActive(me)) return fail('仅已启用的领导或运维可审批');
  const id = String(e.id || '');
  if (!id) return fail('缺少申请标识');

  // 单号不存在时 doc().get() 直接抛错，会变成「系统繁忙」；这里接住，给准话
  const q = await db.collection(REQUESTS).doc(id).get().catch(function () { return { data: null }; });
  const req = q.data;
  if (!req) return fail('申请不存在');
  if (req.status !== 'pending') return fail('该申请已处理');

  const note = String(e.note || '').trim();

  // 否决：任一领导/运维否决，整条申请即驳回
  if (!e.pass) {
    const lk = await db.collection(REQUESTS).where({ _id: id, status: 'pending' }).update({
      data: { status: 'rejected', reviewBy: me.name, reviewNote: note, reviewTime: db.serverDate() }
    });
    if (!lk.stats.updated) return fail('该申请已处理');
    if (req.kind === 'plan') {
      await planLog(req.planId, Object.assign(logOf(me, '驳回计划申请', note), { sign: signText(req.signed, me) }));
      return done({ id: id, pass: false });
    }
    // 资料修改的申请挂在账号上，没有 orderId——不拦一道下面那句会报「系统繁忙」，
    // 而申请其实已经驳回了，领导会以为没驳成、再点一次（2026-09-18）
    if (req.kind === 'profile') {
      await oplog(me, '驳回资料修改', (req.byName || '') + '　' + note);
      return done({ id: id, pass: false });
    }
    await db.collection(ORDERS).doc(req.orderId).update({
      data: { logs: _.push([Object.assign(logOf(me, '驳回申请', note),
        { sign: signText(req.signed, me) })]) }
    });
    return done({ id: id, pass: false });
  }

  // 批准前再卡一次锁死线：申请可能是锁死口径上线前提交的（马超 2026-09-11）
  // 2026-09-18 起封账单分两类：作废/撤销结算仍一律拦；解封申请和不动账的修改（司机四项等）放行，
  // 动账修改由 applyRequest 在提交处按「是否已解封」把关，落地前再由 baseChanged 兜底。
  if (req.kind !== 'plan' && req.orderId && (req.type === 'void' || req.type === 'unsettle')) {
    const fc = await db.collection(ORDERS).doc(req.orderId).get().catch(function () { return null; });
    if (fc && fc.data && settleFrozen(fc.data)) return fail(FROZEN_MSG + '，请驳回这条申请');
  }

  // 批准：会签。领导记一票即执行（2026-09-03 用户定），运维可越权直接执行。
  const signers = req.signers || [];
  let signed = req.signed || [];
  // 只有会签名单里的领导能投票——申请人本人在发起时已被排除出名单，无法自批；
  // 单领导环境（名单为空）时也走不到通过，只能由运维处理。运维(admin)可越权。
  if (me.role !== 'admin' && !signers.some(sg => sg.openid === me._openid)) {
    return fail('您不在本申请的会签名单，无法审批（可由运维处理）');
  }
  if (me.role !== 'admin') {
    // 原子记票：只在「我还没投过」时 push（'signed.openid' $ne 我 ⇒ 数组里没有我这一票）。
    // 不能再走「读整数组→改→整体写回」——两名领导几乎同时批准会互相覆盖、丢票，导致永远签不齐。
    if (!signed.some(s => s.openid === me._openid)) {
      await db.collection(REQUESTS)
        .where({ _id: id, status: 'pending', 'signed.openid': _.neq(me._openid) })
        .update({ data: { signed: _.push([{ openid: me._openid, name: me.name, at: new Date() }]) } });
    }
    // push 之后回读最新票数再判断是否签齐，避免用并发下的陈旧快照误判
    const fresh = await db.collection(REQUESTS).doc(id).get();
    if (!fresh.data || fresh.data.status !== 'pending') return fail('该申请已处理');
    signed = fresh.data.signed || [];
    // 签齐的判定只看「名单里还在职的那部分」。
    // 名单是发起那一刻的快照，其中某位之后被改岗或删号，他那一票就永远补不上——
    // 其他领导批到手软也只会停在 2/3，新领导点又被「不在会签名单」挡回去，
    // 而这单同时被「一单只能有一条待审批」锁着，库管连重提都不行，只能靠运维越权解。
    const stillBoss = await activeBossSet(signers.map(sg => sg.openid));
    const live = signers.filter(sg => stillBoss[sg.openid]);
    // 在职的一个都不剩（领导全换血了）→ 这申请没人能签，明确退回让人重提，别让它死等
    if (!live.length) {
      return fail('原来签字的领导都不在岗了，这条申请批不下去。请先驳回，再重新提交一次。');
    }
    // 2026-09-03 用户定：**任一领导签了就算过**，不再等名单上的人签齐。
    // 原来是 live.every(签了) 才落地，实际跑下来 5 条申请没有一条签齐过，
    // 全靠运维越权捞出来——两个 boss 挂着，只签一个就卡在 1/2，而这单同时被
    // 「一单只能有一条待审批」锁着，谁也重提不了。审批流程变成了摆设。
    // 改成任一即可之后，留底全靠 requests 这条记录本身：
    // signers 是发起那一刻的全名单，signed 是谁几点签的，两样都在库里。
    // 单据日志只写谁签的，不写谁没签（见 signText 上面那段）。
    void live;
  }

  // 签齐（或运维越权）→ 落地执行。把「申请状态 pending→approved 的 CAS 抢锁」和「改单据」
  // 放进同一个事务（事务可跨 requests/orders 两集合）：要么一起成、要么一起回滚，
  // 彻底杜绝「已批准但单据没改」的不一致，也天然防两名领导同时落地跑两遍。
  const has = (o, k) => o && Object.prototype.hasOwnProperty.call(o, k);

  // 计划类申请：落地逻辑在 applyPlanChange（作废连带出库单 / 修改同步出库单）
  // 资料修改（2026-09-18）：改的是 users 那条记录，不是单据。姓名印在单据上，所以要领导批。
  if (req.kind === 'profile') {
    const nm = String(((req.changes || {}).fields || {}).name || '').trim();
    if (!nm) return fail('这条申请没有要改的内容，请驳回');
    const uid = String(req.userId || '');
    const uc = uid ? await db.collection(USERS).doc(uid).get().catch(function () { return null; }) : null;
    const u = uc && uc.data;
    if (!u) return fail('账号不存在，请驳回这条申请');
    // 落地前再查一次重名：提交到批准之间可能有人用了这个名字
    const dup2 = await db.collection(USERS)
      .where({ name: nm, status: _.in(['active', 'pending']), _openid: _.neq(u._openid) }).count();
    if (dup2.total > 0) return fail('已经有同名的在职账号，请驳回并让本人换个写法');
    await db.collection(USERS).doc(uid).update({ data: {
      name: nm, nameChangeBy: me.name, nameChangeAt: db.serverDate(),
      nameHistory: _.push([{ from: String(u.name || ''), to: nm, by: me.name, at: new Date(), reqId: id }])
    } });
    await db.collection(REQUESTS).doc(id).update({ data: {
      status: 'approved', signed: signed, reviewBy: me.name, reviewNote: note, reviewTime: db.serverDate() } });
    await oplog(me, '批准改姓名', (u.name || '') + ' → ' + nm);
    return done({ id: id, pass: true, applied: 'profile' });
  }

  if (req.kind === 'plan') {
    try {
      const r = await applyPlanChange(me, req, id, note, signed);
      return done({ id: id, pass: true, applied: r.applied });
    } catch (e) {
      if (e && e._fail) return fail(e._fail);
      console.error('计划申请落地失败', e);
      return diagFail('执行失败', e);
    }
  }

  // 解封（2026-09-18 用户拍板）：批准 = 打开一个可修改的窗口，单子进入「已解封待修正」；
  // 之后走正常修改申请，改完自动重封（见批准修改那段）。没改之前领导可以一键重新封账（resealOrder）。
  if (req.type === 'unseal') {
    try {
      await db.runTransaction(async tx => {
        const rq = await tx.collection(REQUESTS).doc(id).get();
        if (!rq.data || rq.data.status !== 'pending') throw { _fail: '该申请已处理' };
        const c = await tx.collection(ORDERS).doc(req.orderId).get();
        const o = c && c.data;
        if (!o) throw { _fail: '单据不存在' };
        if (o.voided) throw { _fail: '该单据已作废' };
        await tx.collection(ORDERS).doc(req.orderId).update({ data: {
          unsealed: true, unsealBy: me.name, unsealAt: new Date(), unsealReqId: id,
          logs: (o.logs || []).concat([Object.assign(logOf(me, '批准解封', req.reason || ''), { sign: signText((rq.data && rq.data.signed) || signed, me) })])
        } });
        await tx.collection(REQUESTS).doc(id).update({ data: { status: 'approved', signed: (rq.data && rq.data.signed) || signed, reviewBy: me.name, reviewNote: note, reviewTime: new Date() } });
      });
      await oplog(me, '批准解封', '单据 ' + (req.orderCode || req.orderId) + '　' + (req.reason || ''));
      return done({ id: id, pass: true, applied: 'unseal' });
    } catch (err) {
      if (err && err._fail) return fail(err._fail);
      console.error('解封失败', err);
      return diagFail('执行失败', err);
    }
  }

  // 撤销作废（2026-09-18）：作废是一步「记录保留、不计入库存与资金」的动作，批准恢复就是把它撤回来。
  // 恢复要不要卡库存？**不卡**——这张单记的是已经发生的事（货当时确实拉走了），只是被误作废。
  // 作废这段时间里同一批货可能又卖了一次，恢复后库存会变成负的：那正说明账实不符，
  // 要让人看见，不是把它藏起来（口径见 DESIGN-SYSTEM §12.y：事前可以拦，事后只能记）。
  // 所以这里照恢复，库存对不上就挂一条实发异常提示给领导。
  if (req.type === 'unvoid') {
    try {
      await db.runTransaction(async tx => {
        const rq = await tx.collection(REQUESTS).doc(id).get();
        if (!rq.data || rq.data.status !== 'pending') throw { _fail: '该申请已处理' };
        const c = await tx.collection(ORDERS).doc(req.orderId).get();
        const o = c && c.data;
        if (!o) throw { _fail: '单据不存在' };
        if (o.voided !== true) throw { _fail: '这张单没有作废，不用恢复' };
        const logs = (o.logs || []).concat([Object.assign(logOf(me, '批准恢复', req.reason || ''),
          { sign: signText((rq.data && rq.data.signed) || signed, me) })]);
        const upd = { voided: false, unvoidTime: new Date(), unvoidBy: me.name, unvoidReqId: id, logs: logs };
        // 恢复之后库存够不够：不够照样恢复，只挂提示（领导那头是知会不是审批）
        if (o.mode === 'out') {
          try {
            const left = await stockLeftBySpec();
            const short = [];
            (o.items || []).forEach(function (it) {
              const sp = String(it.spec || ''), w = Number(it.weight || 0);
              if (w > 0.0005 && Number(left[sp] || 0) + 0.0005 < w) {
                short.push(sp + ' 恢复 ' + w.toFixed(3) + ' 吨，现货只剩 ' + Number(left[sp] || 0).toFixed(3) + ' 吨');
              }
            });
            if (short.length) {
              upd.actualAlerts = (o.actualAlerts || []).concat(['恢复后库存对不上：' + short.join('；')]);
              upd.actualAlertAt = new Date();
              upd.actualAlertAck = false;
            }
          } catch (err) { console.error('恢复库存核对失败（不影响恢复）', err && err.message); }
        }
        await tx.collection(ORDERS).doc(req.orderId).update({ data: upd });
        await tx.collection(REQUESTS).doc(id).update({
          data: { status: 'approved', signed: (rq.data && rq.data.signed) || signed, reviewBy: me.name, reviewNote: note, reviewTime: new Date() }
        });
      });
      await oplog(me, '批准恢复', '单据 ' + (req.orderCode || req.orderId) + '　' + (req.reason || ''));
      return done({ id: id, pass: true, applied: 'unvoid' });
    } catch (e) {
      if (e && e._fail) return fail(e._fail);
      console.error('恢复落地失败', e);
      return diagFail('恢复执行失败', e);
    }
  }

  if (req.type === 'unsettle') {
    try {
      await db.runTransaction(async tx => {
        const rq = await tx.collection(REQUESTS).doc(id).get();
        if (!rq.data || rq.data.status !== 'pending') throw { _fail: '该申请已处理' };
        const c = await tx.collection(ORDERS).doc(req.orderId).get();
        const o = c && c.data;
        if (!o) throw { _fail: '单据不存在' };
        if (o.voided === true) throw { _fail: '该单已作废，无需撤销结算' };
        if (settleFrozen(o)) throw { _fail: FROZEN_MSG };   // 马超 2026-09-11 锁死线
        const items = (o.items || []).map(it => {
          const n = Object.assign({}, it);
          // 结算写进去的字段全清，别留税额残值造成脏状态
          delete n.costPrice; delete n.costAmount; delete n.settled;
          delete n.settleQty; delete n.settleBy;
          delete n.costPriceTax; delete n.costAmountNoTax; delete n.tax; delete n.taxRate;
          // 发票核销建立在结算之上，撤销结算必须一并撤核销
          delete n.invoiced; delete n.invoiceNo; delete n.invoiceDate;
          return n;
        });
        const logs = (o.logs || []).concat([Object.assign(logOf(me, '批准撤销结算', req.reason || ''),
          { sign: signText((rq.data && rq.data.signed) || signed, me) })]);
        await tx.collection(ORDERS).doc(req.orderId).update({
          data: { items: items, totalCost: 0, settleStatus: 'none', invoiceStatus: 'none', logs: logs }
        });
        await tx.collection(REQUESTS).doc(id).update({
          // signed 写事务内重读到的最新值，别用事务外那个可能陈旧的快照——否则并发下另一位领导刚投的票会被覆盖丢掉
          data: { status: 'approved', signed: (rq.data && rq.data.signed) || signed, reviewBy: me.name, reviewNote: note, reviewTime: new Date() }
        });
      });
      return done({ id: id, pass: true, applied: 'unsettle' });
    } catch (e) {
      if (e && e._fail) return fail(e._fail);
      console.error('撤销结算落地失败', e);
      return diagFail('撤销结算执行失败', e);
    }
  }

  // ══ 批准追加订正（2026-09-20）：批了才落这一笔，不批什么都不写 ══
  // 形状：**不动原单一个字**，另建一张同类型的单，吨数为负（或正，补记少记的那部分），
  // `correctsOrderId/correctsCode` 指回原单。两笔都在账上，谁改的、何时、为什么一目了然。
  // 为什么不走 addOrder：那条路不走审批。订正是"动账"里最该留痕的一种，
  // 从那儿放行等于在封账保护旁边开一扇没锁的门（审核 2026-09-20 裁）。
  if (req.type === 'correct') {
    try {
      const cItems = ((req.changes || {}).correct || {}).items || [];
      if (!cItems.length) return fail('这条订正申请没有明细，请驳回');
      const co = await db.collection(ORDERS).doc(req.orderId).get().catch(function () { return null; });
      const src = co && co.data;
      if (!src) return fail('原单不存在');
      if (src.voided === true) return fail('原单已作废，这条订正请驳回');
      // 取号和建单同一条路：原子取号，防同秒并发撞号
      const nCode = await nextCode(src.mode, src.date);
      const nt = totalsOf(cItems);
      let newId = '';
      await db.runTransaction(async tx => {
        const rq = await tx.collection(REQUESTS).doc(id).get();
        if (!rq.data || rq.data.status !== 'pending') throw { _fail: '该申请已处理' };
        const c2 = await tx.collection(ORDERS).doc(req.orderId).get();
        const o2 = c2 && c2.data;
        if (!o2) throw { _fail: '单据不存在' };
        if (o2.voided === true) throw { _fail: '原单已作废，这条订正请驳回' };
        const add = await tx.collection(ORDERS).add({ data: {
          _openid: rq.data._openid || me._openid,
          salesOpenid: o2.salesOpenid || '', salesManager: o2.salesManager || '',
          code: nCode, mode: o2.mode, channel: o2.channel || '',
          ticketNo: '', truck: o2.truck || '', driver: '',
          party: o2.party || '', warehouse: o2.warehouse || '', region: o2.region || '',
          freight: 0, grade: o2.grade || '', date: o2.date, opTime: '',
          // 备注里写清它是什么：导出的流水表「改过」列也会印，大表那头才认得出这行负数的来历
          remark: '订正 ' + (o2.code || '') + (req.reason ? '：' + req.reason : ''),
          items: cItems,
          correctsOrderId: req.orderId,
          correctsCode: o2.code || '',
          totalWeight: nt.totalWeight, totalPieces: nt.totalPieces, totalSale: nt.totalSale, totalCost: 0,
          payMode: o2.payMode || '', payStatus: o2.payStatus || 'unpaid',
          photos: [], verified: true,
          createTime: db.serverDate(),
          logs: [Object.assign(logOf(me, '批准追加订正', '订正 ' + (o2.code || '') + '　' + (req.reason || '')),
                               { sign: signText((rq.data && rq.data.signed) || signed, me) })]
        } });
        newId = add._id;
        // 原单只加一行日志，**数据一个字没改**——这正是追加式订正的全部意义
        await tx.collection(ORDERS).doc(req.orderId).update({ data: {
          correctedBy: nCode,
          // 界面要说清「订正过一笔（−0.220 吨）」——不记下来的话，详情页得再查一次订正单才知道
          correctedWeight: nt.totalWeight,
          correctedId: newId,
          logs: (o2.logs || []).concat([Object.assign(logOf(me, '已追加订正', '订正单 ' + nCode + '　' + (req.reason || '')),
                                                      { sign: signText((rq.data && rq.data.signed) || signed, me) })])
        } });
        await tx.collection(REQUESTS).doc(id).update({ data: { status: 'approved', signed: (rq.data && rq.data.signed) || signed,
          reviewBy: me.name, reviewNote: note, reviewTime: new Date(), correctOrderId: newId, correctCode: nCode } });
      });
      await oplog(me, '批准追加订正', '原单 ' + (req.orderCode || req.orderId) + ' → 订正单 ' + nCode);
      return done({ id: id, pass: true, applied: 'correct', code: nCode, orderId: newId });
    } catch (err) {
      if (err && err._fail) return fail(err._fail);
      console.error('追加订正落地失败', err);
      return diagFail('执行失败', err);
    }
  }

  // 批准撤销订正：把那笔订正**作废**（留痕，不是删），原单回到「可订正」。
  // 不删记录是一贯口径：两笔都留着，谁订正的、谁撤的、何时，全在日志里。
  if (req.type === 'uncorrect') {
    try {
      const co = await db.collection(ORDERS).doc(req.orderId).get().catch(function () { return null; });
      const src = co && co.data;
      if (!src) return fail('原单不存在');
      if (!String(src.correctedBy || '')) return fail('这张单没有生效的订正，这条申请请驳回');
      await db.runTransaction(async tx => {
        const rq = await tx.collection(REQUESTS).doc(id).get();
        if (!rq.data || rq.data.status !== 'pending') throw { _fail: '该申请已处理' };
        const c2 = await tx.collection(ORDERS).doc(req.orderId).get();
        const o2 = c2 && c2.data;
        if (!o2 || !String(o2.correctedBy || '')) throw { _fail: '这张单没有生效的订正' };
        const cid = String(o2.correctedId || '');
        if (cid) {
          const cc = await tx.collection(ORDERS).doc(cid).get().catch(function () { return null; });
          const cdoc = cc && cc.data;
          if (cdoc && cdoc.voided !== true) {
            await tx.collection(ORDERS).doc(cid).update({ data: {
              voided: true, voidTime: new Date(), voidBy: me.name,
              logs: (cdoc.logs || []).concat([Object.assign(logOf(me, '批准撤销订正', req.reason || ''),
                { sign: signText((rq.data && rq.data.signed) || signed, me) })])
            } });
          }
        }
        await tx.collection(ORDERS).doc(req.orderId).update({ data: {
          correctedBy: '', correctedWeight: 0, correctedId: '',
          logs: (o2.logs || []).concat([Object.assign(logOf(me, '已撤销订正', '订正单 ' + (o2.correctedBy || '') + '　' + (req.reason || '')),
            { sign: signText((rq.data && rq.data.signed) || signed, me) })])
        } });
        await tx.collection(REQUESTS).doc(id).update({ data: { status: 'approved', signed: (rq.data && rq.data.signed) || signed,
          reviewBy: me.name, reviewNote: note, reviewTime: new Date() } });
      });
      await oplog(me, '批准撤销订正', '单据 ' + (req.orderCode || req.orderId));
      return done({ id: id, pass: true, applied: 'uncorrect' });
    } catch (err) {
      if (err && err._fail) return fail(err._fail);
      console.error('撤销订正失败', err);
      return diagFail('执行失败', err);
    }
  }

  if (req.type === 'void') {
    try {
      await db.runTransaction(async tx => {
        const rq = await tx.collection(REQUESTS).doc(id).get();
        if (!rq.data || rq.data.status !== 'pending') throw { _fail: '该申请已处理' };
        const c = await tx.collection(ORDERS).doc(req.orderId).get();
        const o = c && c.data;
        if (!o) throw { _fail: '单据不存在' };
        // 事务内复检：申请到批准之间单据可能已结算 / 开票（作废会留下「已结算的作废单」，账对不上）
        if (o.voided === true) throw { _fail: '该单据已作废' };
        if (settleFrozen(o)) throw { _fail: FROZEN_MSG + '，请驳回这条申请' };
        if (o.saleSettleStatus === 'settled' || (o.items || []).some(function (x) { return x && x.settled === true; })) {
          throw { _fail: '审批期间该单已结算，请先撤销结算再作废（这条申请请驳回）' };
        }
        if (o.saleInvoiceStatus === 'invoiced') throw { _fail: '该单已标记销项开票，请先取消开票标记再作废（这条申请请驳回）' };
        const logs = (o.logs || []).concat([Object.assign(logOf(me, '批准作废', req.reason || ''),
          { sign: signText((rq.data && rq.data.signed) || signed, me) })]);
        await tx.collection(ORDERS).doc(req.orderId).update({
          data: { voided: true, voidTime: new Date(), voidBy: me.name, logs: logs }
        });
        await tx.collection(REQUESTS).doc(id).update({
          // signed 写事务内重读到的最新值，别用事务外那个可能陈旧的快照——否则并发下另一位领导刚投的票会被覆盖丢掉
          data: { status: 'approved', signed: (rq.data && rq.data.signed) || signed, reviewBy: me.name, reviewNote: note, reviewTime: new Date() }
        });
      });
      return done({ id: id, pass: true, applied: 'void' });
    } catch (e) {
      if (e && e._fail) return fail(e._fail);
      console.error('作废落地失败', e);
      return diagFail('作废执行失败', e);
    }
  }

  // edit
  try {
    const res = await db.runTransaction(async tx => {
      const rq = await tx.collection(REQUESTS).doc(id).get();
      if (!rq.data || rq.data.status !== 'pending') throw { _fail: '该申请已处理' };
      const c = await tx.collection(ORDERS).doc(req.orderId).get();
      const order = c && c.data;
      if (!order) throw { _fail: '单据不存在' };
      const ch = req.changes || {};
      // 事务内复检：发起→批准之间若被结算，明细按行号贴成本会贴错行 → 在事务内把这条申请作废（提交），不改明细
      if (ch.items && ch.items.length && (order.items || []).some(x => x.settled === true)) {
        const logs0 = (order.logs || []).concat([Object.assign(
          logOf(me, '改单未执行', '审批期间已结算，明细改动作废'),
          { sign: signText((rq.data && rq.data.signed) || signed, me) })]);
        await tx.collection(ORDERS).doc(req.orderId).update({ data: { logs: logs0 } });
        await tx.collection(REQUESTS).doc(id).update({
          data: { status: 'rejected', reviewBy: '系统', reviewNote: '审批期间该单已结算回填，明细改动自动作废，请重新发起（可只改表头或作废后重登）', reviewTime: new Date() }
        });
        return { settled: true };
      }
      // 基准变了 → 申请自动作废，不落地（2026-09-18）
      if (baseChanged(req.base, order)) {
        await tx.collection(REQUESTS).doc(id).update({ data: { status: 'rejected', reviewBy: '系统',
          reviewNote: '这张单在申请提交之后被改过，原申请已失效，请核对最新内容后重新发起', reviewTime: new Date(), autoVoid: true } });
        return { baseChanged: true };
      }
      const upd = {};
      EDITABLE.forEach(k => { if (has(ch.fields, k)) upd[k] = ch.fields[k]; });
      if (ch.items && ch.items.length) {
        const old = order.items || [];
        const items = ch.items.map((it, i) => {
          const o = old[i] || {};
          return Object.assign({}, it, {
            costPrice: o.costPrice || 0, costPriceTax: o.costPriceTax || 0,
            costAmount: o.costAmount || 0, costAmountNoTax: o.costAmountNoTax || 0,
            tax: o.tax || 0, taxRate: o.taxRate || 0,
            settleQty: o.settleQty || 0, settled: o.settled === true
          });
        }).map(function (it, i) {
          // 出库当时的报价必须原样留着（2026-08-30 补）。
          // 原来这两个字段不在保留名单里，改一次单就被抹掉：单头还挂着「已结算」，
          // 而「报价 → 结算价」这条比对再也追不回来，销售结算等于白做了一遍。
          // 用条件赋值而不是写进 Object.assign：赋 undefined 会往库里塞一个空键。
          const o = (order.items || [])[i] || {};
          if (o.quotePrice !== undefined) it.quotePrice = o.quotePrice;
          if (o.priceDiff !== undefined) it.priceDiff = o.priceDiff;
          // 行级车牌/司机/项目也必须原样留着（2026-09-02 通篇查抓到）：
          // markPlanExported 按行落的三个车牌，改一次件数就全没了——盖章单的口子退成
          // 「第 N 辆（车号未记）」占位、提货申请单上逐行的项目地址退回单头。
          // normItems 只吐固定几个键，改单申请里本来也没有这几项，所以一律从旧行接过来。
          ['truck', 'driver', 'driverPhone', 'driverIdNo', 'projectName', 'projectAddress'].forEach(function (k) {
            if (it[k] === undefined && o[k] !== undefined) it[k] = o[k];
          });
          return it;
        });
        const t = totalsOf(items);
        upd.items = items;
        upd.totalWeight = t.totalWeight;
        upd.totalPieces = t.totalPieces;
        upd.totalSale = t.totalSale;
        // 销售价**或吨数**被改动了，之前那次销售结算就不作数了——复位成未结算，让人重新对一次。
        // 不复位的话，账上是一张「已结算」的单挂着跟结算价无关的金额，最难查。
        //
        // 2026-08-30 巡检抓到：原来只比 salePrice，**weight 一个字不看**。
        // 于是单价不动、吨数从 25.480 改成 30，单还挂着「已结算」和结算单号，
        // 可数字已经跟发给客户的那张纸不一样了，「较报价差额」那栏永远错着（实测差 452 元）
        // 且再也不会被重算。吨数是钱的乘数，比单价更该管。
        if (order.saleSettleStatus === 'settled') {
          const sig = function (arr) {
            return (arr || []).map(function (x) {
              return Number(x.salePrice || 0) + '@' + Number(x.weight || 0).toFixed(3);
            }).join(',');
          };
          if (sig(order.items) !== sig(items)) {
            upd.saleSettleStatus = 'none';
            upd.saleSettlePrice = 0; upd.saleSettleNo = ''; upd.saleSettleDate = '';
            upd.saleDiffAmount = 0; upd.saleQuoteTotal = 0;
            // 销项发票是开在这张结算单的金额上的，结算复位了发票核销也必须跟着撤——
            // 采购侧撤结算早就一并撤了进项核销（本文件「发票核销建立在结算之上」那一行），
            // 销售侧一直漏着：金额改了、票号还挂在单上，「未开票」的查询和待办从此都找不到它，
            // 全系统没有一处会报警（2026-09-03 补跑客户与账号页那一片抓到）。
            upd.saleInvoiceStatus = 'none';
            upd.saleInvoiceNo = ''; upd.saleInvoiceDate = '';
          }
        }
        upd.totalCost = Number(items.reduce((s, i) => s + Number(i.costAmount || 0), 0).toFixed(2));
      }
      // 对外款到发货：改成对外销售又没另外指定回款状态时，跟着置为已回款。
      // 例外：这单的回款方式本来就是「先货后款」(payMode==='credit')，那它对外也是赊的，
      // 不能被 channel 反推成已回款——否则一笔没收的款从应收里凭空消失。
      // 2026-09-17 审查 B11：与审批建单同口径——对外一律先款后货（不给对外赊账留口子，2026-09-06 定），对内挂未回款
      if (order.mode !== 'in' && has(upd, 'channel') && !has(upd, 'payStatus')
          && upd.channel === 'external') {
        upd.payStatus = 'paid';
      }
      // 反向也要管：改成对内保供又没另外指定回款状态时，复位为未回款。
      // 否则对外时代入的「已回款」残留下来，转内销后这单从应收里消失、占用也跟着少算。
      if (order.mode !== 'in' && has(upd, 'channel') && !has(upd, 'payStatus') && upd.channel === 'internal') {
        upd.payStatus = 'unpaid';
      }
      // 结算被复位时单独记一条「撤销销售结算」：封账判断认「最后一次撤销之后的第一次结算」，没有这条会把之后的重结算当成封账前的
      const resetLog = upd.saleSettleStatus === 'none' && order.saleSettleStatus === 'settled'
        ? [logOf(me, '改单复位：撤销销售结算', '售价或吨数变了，需重新开销售结算单')] : [];
      upd.logs = (order.logs || []).concat(resetLog, [Object.assign(
        logOf(me, '批准修改',
          (req.diffs || []).map(d => d.label + '：' + d.from + '→' + d.to).join('；') || req.reason || ''),
        { sign: signText((rq.data && rq.data.signed) || signed, me) })]);
      // 三处同步：司机四项改了，plans 和凭证里的车牌一并跟着改（2026-09-18）
      await syncDriverEverywhere(tx, order, upd);
      // 解封后改完自动重新封账，并永久标记（用户 2026-09-18 拍板的「先解封再改」）
      if (order.unsealed === true) {
        upd.unsealed = false;
        upd.resealedAt = new Date();
        upd.unsealHistory = (order.unsealHistory || []).concat([{ unsealBy: order.unsealBy || '', unsealAt: order.unsealAt || null, resealBy: me.name, resealAt: new Date(), reqId: id }]);
      }
      // 已导出发过库房的：内容变了，旧文书作废，要重导
      if (order.exported === true) { upd.reexportNeeded = true; upd.reexportSince = new Date(); }
      // 改过几次、最近一次谁改的：详情页顶部要显示，不能只进日志
      upd.editCount = (Number(order.editCount) || 0) + 1;
      const whoEdited = req.onBehalfOf ? ((req.byName || me.name) + '（代' + (req.onBehalfOf.name || '') + '）') : (req.byName || '');
      upd.lastEdit = { by: whoEdited, at: new Date(), approvedBy: me.name, reqId: id };
      // 逐次改动的完整对照：详情页「改过 N 次」点开要能一条条看。
      // diffs 直接沿用申请上那份（服务端算的 buildServerDiffs），和审批页 item.diffs 逐字同形，
      // **一套渲染两处用**，别再为详情页另算一遍（两份必然分叉）。留最近 20 次，够查。
      upd.edits = (Array.isArray(order.edits) ? order.edits : []).concat([{
        at: new Date(), by: whoEdited, approvedBy: me.name, reqId: id,
        reason: req.reason || '', diffs: req.diffs || []
      }]).slice(-20);
      await tx.collection(ORDERS).doc(req.orderId).update({ data: upd });
      await tx.collection(REQUESTS).doc(id).update({
        // signed 写事务内重读到的最新值，别用事务外那个可能陈旧的快照——否则并发下另一位领导刚投的票会被覆盖丢掉
          data: { status: 'approved', signed: (rq.data && rq.data.signed) || signed, reviewBy: me.name, reviewNote: note, reviewTime: new Date() }
      });
      return { settled: false };
    });
    if (res && res.settled) {
      return fail('本单在审批期间已产生结算回填，明细改动未执行、申请已作废；如需调整请只改表头或作废后重新登记');
    }
    return done({ id: id, pass: true, applied: 'edit' });
  } catch (e) {
    if (e && e._fail) return fail(e._fail);
    console.error('改单落地失败', e);
    return diagFail('修改执行失败', e);
  }
}



// ---------- 计划单删改申请（2026-09-05 用户定：已提计划要能删改，删改也要审批） ----------
//
// 走的是和改单/作废同一条 requests 审批路（会签名单、任一领导批准即落地、运维可越权），
// 只是对象从出库单换成计划：requests 里多一个 kind:'plan' + planId，其余字段照旧，
// 审批中心列表、待办红点、推送模板全部复用，不另开一套。
//
// 落地分两种情况（见 applyPlanChange）：
//   计划还没批准（pending）  ：修改 → 直接替换计划内容并重过库存闸；作废 → 计划置 canceled。
//   计划已批准（出库单已生成）：作废 → 连带作废全部出库单（单号不回收，库存自动回来）；
//                               修改 → 只支持单车计划：按新行重建出库单明细（价照报价、件数照理重表），
//                               库存闸只拦净增部分；提货申请单已发库房的，清掉「已导出」和闻喜库任务，让库管重导。
//                               多车已批准计划的修改不在这条路上（每辆车是一张单，改哪张走哪张的改单申请）。
//   硬拦：已开销售结算单 / 有结算回填的，不许改不许废，先撤销结算。
//   业务日期不动：按下计划日期填是硬规则，改计划不改日期。
const PLAN_HEAD_EDITABLE = ['schemeCode', 'customerName', 'projectName', 'address', 'contactor', 'contactorPhone',
                            'salesManager', 'payMode', 'delivery', 'region', 'freight', 'channel', 'planDate'];
const PLAN_HEAD_LABEL = { schemeCode: '计划编号', customerName: '客户', projectName: '项目', address: '地址',
  contactor: '联系人', contactorPhone: '联系电话', salesManager: '业务经理', payMode: '回款方式',
  delivery: '提货方式', region: '交货地区', freight: '运费', channel: '销售去向', planDate: '下计划日期' };
function planHeadVal(k, v) {
  if (k === 'payMode') return v === 'credit' ? '先货后款' : '先款后货';
  if (k === 'delivery') return v === 'ship' ? '我方送货' : '自提';
  if (k === 'channel') return v === 'internal' ? '对内保供' : '对外销售';
  return (v === undefined || v === null || v === '') ? '空' : String(v);
}
function planOrderIds(plan) {
  if (!plan) return [];
  if (Array.isArray(plan.orderIds) && plan.orderIds.length) return plan.orderIds.map(String);
  return plan.orderId ? [String(plan.orderId)] : [];
}
function planRowsText(rows) {
  return (rows || []).map(function (r) { return r.spec + ' ' + Number(r.weight || 0).toFixed(3) + '吨'; }).join('，') || '空';
}
function planTrucksText(trucks) {
  return (trucks || []).map(function (t) { return t.truckNo + '：' + planRowsText(t.rows); }).join('；') || '';
}
function buildPlanDiffs(plan, pc) {
  const out = [];
  Object.keys(pc.head || {}).forEach(function (k) {
    if (String(plan[k] == null ? '' : plan[k]) !== String(pc.head[k] == null ? '' : pc.head[k])) {
      out.push({ label: PLAN_HEAD_LABEL[k] || k, from: planHeadVal(k, plan[k]), to: planHeadVal(k, pc.head[k]) });
    }
  });
  if (pc.trucks && pc.trucks.length) {
    const a = planTrucksText(plan.trucks), b = planTrucksText(pc.trucks);
    if (a !== b) out.push({ label: '分车明细', from: a || '（无）', to: b });
  } else if (pc.rows) {
    const a = planRowsText(plan.rows), b = planRowsText(pc.rows);
    if (a !== b) out.push({ label: '货物明细', from: a, to: b });
  }
  return out;
}

// 计划撤回申请（2026-09-18）：业务经理确认之前，客户在「我的计划」直接撤（现有逻辑，不动）；
// **确认之后**货可能已经在备了，撤回要领导批。这条路客户和业务经理都能走。
async function actApplyPlanWithdraw(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (['guest', 'sales', 'admin'].indexOf(me.role) < 0) return fail('撤回计划由客户或业务经理发起');
  const planId = String(e.planId || '');
  const reason = String(e.reason || '').trim();
  if (!planId) return fail('缺少计划标识');
  if (reason.length < 2) return fail('请填写撤回原因');

  const cur = await db.collection(PLANS).doc(planId).get().catch(function () { return null; });
  const plan = cur && cur.data;
  if (!plan) return fail('计划不存在');
  // 各看各的：客户只能撤自己提的，业务经理只能撤自己名下的（运维顶班不受限）
  if (me.role === 'guest' && String(plan._openid || '') !== String(me._openid)) return fail('无权操作');
  if (me.role === 'sales' && !salesMayEdit(me, plan) && String(plan._openid || '') !== String(me._openid)) return fail(NOT_YOURS);
  if (plan.status === 'canceled' || plan.status === 'rejected') return fail('这张计划已经不作数了，不用撤回');
  if (plan.status === 'customer_submitted') return fail('业务经理还没确认，在「我的计划」里可以直接撤回，不用申请');

  const dup = await db.collection(REQUESTS).where({ planId: planId, status: 'pending' }).count();
  if (dup.total > 0) return fail('这张计划已有一条待审批的申请，先等它出结果');

  // 已开销售结算单的不给撤：钱已经结了，撤回等于把一笔已结算的账凭空抹掉
  const oids = planOrderIds(plan);
  const orders = [];
  let exported = false;
  for (const oid of oids) {
    const oc = await db.collection(ORDERS).doc(oid).get().catch(function () { return null; });
    if (oc && oc.data && oc.data.voided !== true) {
      orders.push(Object.assign({ _id: oid }, oc.data));
      if (oc.data.exported === true) exported = true;
    }
  }
  const settled = orders.filter(function (o) { return o.saleSettleStatus === 'settled' || (o.items || []).some(function (x) { return x && x.settled === true; }); });
  if (settled.length) return fail('这批货已经开了销售结算单，撤不了。要撤请先联系业务经理撤销结算。');

  const signers = await bossSigners(me._openid);
  if (!signers.length && me.role !== 'admin') return fail('暂无可审批的负责人，请联系运维');

  const data = {
    _openid: me._openid,
    kind: 'plan',
    planId: planId,
    planCode: plan.schemeCode || '',
    orderCode: plan.schemeCode || '',
    type: 'withdraw',
    reason: reason,
    changes: null,
    // 审批卡上要摆出来的事实：撤的是哪张、多少吨、提货申请单出没出（出了的话库房可能已经在备货）
    diffs: [
      { label: '计划', from: (plan.customerName || '') + '　' + planRowsText(plan.rows), to: '撤回后作废' },
      { label: '合计', from: Number(plan.totalWeight || 0).toFixed(3) + ' 吨', to: '不再提货' }
    ],
    exported: exported,
    status: 'pending',
    signers: signers,
    signed: [],
    byName: me.name,
    byRole: me.role,
    createTime: db.serverDate(),
    reviewBy: '', reviewNote: '', reviewTime: null
  };
  const r = await db.collection(REQUESTS).add({ data: data });
  await planLog(planId, logOf(me, '申请撤回计划', reason));
  try {
    await sendApproveNotice(signers, { orderCode: plan.schemeCode || '', result: '待审批',
      title: ('计划撤回 ' + (plan.customerName || me.name)).slice(0, 20), page: 'pages/planapprove/index' });
  } catch (err) { console.error('撤回推送失败', err && err.message); }
  return done({ id: r._id, exported: exported });
}

async function actApplyPlanChange(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!isSales(me)) return fail('计划单的修改、作废由业务经理发起');
  const type = e.type === 'void' ? 'void' : 'edit';
  const planId = String(e.planId || '');
  const reason = String(e.reason || '').trim();
  if (!planId) return fail('缺少计划标识');
  if (reason.length < 2) return fail('请填写申请原因');

  const cur = await db.collection(PLANS).doc(planId).get().catch(function () { return null; });
  const plan = cur && cur.data;
  if (!plan) return fail('计划不存在');
  // 看得到、改不了：别的业务经理名下的计划，不许替他发起修改/作废（运维顶班不受限）
  if (!salesMayEdit(me, plan) && String(plan._openid || '') !== String(me._openid)) return fail(NOT_YOURS);
  if (plan.status === 'rejected' || plan.status === 'canceled') return fail('该计划已' + (plan.status === 'rejected' ? '被驳回' : '作废') + '，无需再申请');
  // 锁货单（locked）也可发起申请——但只放「作废＝撤锁放货」，不放改数（要改先撤锁重锁，2026-09-06）
  if (plan.status !== 'pending' && plan.status !== 'approved' && plan.status !== 'locked') return fail('该计划当前状态不支持申请');
  if (plan.status === 'locked' && type === 'edit') return fail('锁货单不支持改数，请先撤锁再重新锁货');

  const dup = await db.collection(REQUESTS).where({ planId: planId, status: 'pending' }).count();
  if (dup.total > 0) return fail('这张计划已有一条待审批的申请，先等它出结果');

  // 已批准的计划：出库单在哪、结算了没，先查清
  const oids = planOrderIds(plan);
  const orders = [];
  for (const oid of oids) {
    const oc = await db.collection(ORDERS).doc(oid).get().catch(function () { return null; });
    if (oc && oc.data && oc.data.voided !== true) orders.push(Object.assign({ _id: oid }, oc.data));
  }
  if (plan.status === 'approved') {
    const locked = orders.filter(function (o) {
      return o.saleSettleStatus === 'settled' || (o.items || []).some(function (x) { return x && x.settled; });
    });
    if (locked.length) {
      if (locked.some(settleFrozen)) return fail(FROZEN_MSG);
      return fail('提货单 ' + locked.map(function (o) { return o.code; }).join('、') + ' 已结算，要改请先在提货单详情申请修改或撤销结算');
    }
  }

  let changes = null;
  if (type === 'edit') {
    if (plan.status === 'approved' && orders.length > 1) {
      return fail('这张计划已拆成 ' + orders.length + ' 张提货单，改数请对具体那张提货单发起改单申请；整批不要了就申请作废');
    }
    const src = e.changes || {};
    const head = {};
    PLAN_HEAD_EDITABLE.forEach(function (k) {
      if (!src.head || !Object.prototype.hasOwnProperty.call(src.head, k)) return;
      // 计划号是系统发的，不许手改；客户提的计划（业务经理确认过的）客户名是流水归属钥匙，也不许改（同 confirmPlan）
      if (k === 'schemeCode' && plan.schemeCode) return;
      if (k === 'customerName' && plan.confirmBy) return;
      let v = src.head[k];
      if (k === 'payMode') v = v === 'credit' ? 'credit' : 'prepay';
      else if (k === 'delivery') v = v === 'ship' ? 'ship' : 'self';
      else if (k === 'channel') v = v === 'internal' ? 'internal' : 'external';
      else if (k === 'freight') v = Math.max(0, Number(v || 0));
      else v = String(v == null ? '' : v).trim();
      if (k === 'planDate' && !isRealYMD(v)) return;
      head[k] = v;
    });
    // 对外一律先款后货：去向是对外（或没改去向而原计划就是对外）时，回款方式不许是先货后款
    const chFinal = Object.prototype.hasOwnProperty.call(head, 'channel') ? head.channel : (plan.channel === 'internal' ? 'internal' : 'external');
    if (chFinal !== 'internal' && head.payMode === 'credit') head.payMode = 'prepay';
    // 对外一律先款后货（硬规矩）：回款方式只能在「对内保供」时改成先货后款。计划本身没有对内/对外字段，
    // 这里不拦，落到出库单那一步 channel:'external' 时 payStatus 按 payMode 走，与建单口径一致。
    const pc = { head: head, rows: null, trucks: null };
    if (Array.isArray(src.trucks) && src.trucks.length) {
      const nt = normPlanTrucks(src.trucks);
      if (nt.errs.length) return fail(nt.errs.join('；'));
      if (plan.status === 'approved') return fail('已批准的计划不能改成多车，请作废后重提');
      pc.trucks = nt.trucks; pc.rows = nt.flatRows;
    } else if (Array.isArray(src.rows) && src.rows.length) {
      const n = normPlanRows(src.rows);
      if (n.errs.length) return fail(n.errs.join('；'));
      if (!n.rows.length) return fail('修改后至少须保留一行货物');
      const specRows = src.rows.filter(function (x) { return String((x && x.spec) || '').trim(); }).length;
      if (specRows > n.rows.length) return fail('有 ' + (specRows - n.rows.length) + ' 行货物没填对（品类/规格/吨数），这些行会被丢掉，请补好再提交');
      if (plan.status === 'approved' && Array.isArray(plan.trucks) && plan.trucks.length) {
        // 走查 M33：说清楚怎么做，而不是只说不行
        return fail('这单是多车，实发要一车一车改。请到「上传盖章出库单」里按车填。');
      }
      pc.rows = n.rows;
      // 已批准的单车计划：改行等于改出库单明细，没价的行不许进（与建单闸一致）
      if (plan.status === 'approved') {
        const np = missingSalePrice(planRowsToItems(n.rows), 'out');
        if (np) return fail(np);
      }
    }
    const diffs = buildPlanDiffs(plan, pc);
    if (!diffs.length) return fail('未检测到任何修改');
    // 库存闸：pending 按新行整批比；approved 只拦净增
    const newRows = pc.rows || null;
    if (newRows) {
      // 直发不出库、不占现货，改单也不该过库存闸（与 livePlanReservedBySpec 同口径，2026-09-18）
      if (plan.mode !== 'direct') {
        const already = plan.status === 'approved' ? await planIssuedBySpec(plan) : [];
        const stockMsg = await planStockBlockMsg(newRows, already, plan._id);
        if (stockMsg) return fail(stockMsg);
      }
    }
    changes = { plan: pc };
    changes.diffs = diffs;
  }

  const signers = await bossSigners(me._openid);
  if (!signers.length && me.role !== 'admin') {
    return fail('暂无可审批的负责人，请联系运维');
  }
  const data = {
    _openid: me._openid,
    kind: 'plan',
    planId: planId,
    planCode: plan.schemeCode || '',
    planStatus: plan.status,
    orderId: oids[0] || '',           // 审批中心列表按 orderCode 显示，这里给它一个代表值
    orderCode: (orders[0] && orders[0].code) || plan.code || '',
    orderIds: oids,
    orderMode: 'out',
    type: type,
    reason: reason,
    changes: changes ? { plan: changes.plan } : null,
    diffs: changes ? changes.diffs : [],
    status: 'pending',
    signers: signers, signed: [],
    byName: me.name,
    createTime: db.serverDate(),
    reviewBy: '', reviewNote: '', reviewTime: null
  };
  const r = await db.collection(REQUESTS).add({ data: data });
  await planLog(planId, logOf(me, type === 'void' ? '申请作废计划' : '申请修改计划', reason));
  for (const o of orders) {
    await db.collection(ORDERS).doc(o._id).update({ data: { logs: _.push([logOf(me, type === 'void' ? '申请作废（随计划）' : '申请修改（随计划）', reason)]) } }).catch(function () {});
  }
  try {
    await sendApproveNotice(signers, {
      type: type, orderCode: plan.schemeCode || data.orderCode, result: '待审批',
      title: ((type === 'void' ? '计划作废 ' : '计划修改 ') + (plan.customerName || me.name)).slice(0, 20)
    });
  } catch (err) { console.error(err); }
  return done({ id: r._id });
}

// 领导批准计划类申请后的落地。由 actReviewRequest 在会签判定通过后调用。
async function applyPlanChange(me, req, id, note, signed) {
  const planId = String(req.planId || '');
  const stamp = function (rq) { return { status: 'approved', signed: (rq && rq.data && rq.data.signed) || signed, reviewBy: me.name, reviewNote: note, reviewTime: new Date() }; };
  const pc = (req.changes && req.changes.plan) || {};

  // 作废 / 撤回：落地动作一样（计划撤掉、随行的出库单一并作废），区别只在措辞——
  // 「作废」是我方发现单子不该存在；「撤回」是客户或业务经理主动不要这批货了（2026-09-18）。
  // 两边都留痕写清是哪一种，查账时分得开。
  if (req.type === 'void' || req.type === 'withdraw') {
    const actWord = req.type === 'withdraw' ? '撤回' : '作废';
    await db.runTransaction(async tx => {
      const rq = await tx.collection(REQUESTS).doc(id).get();
      if (!rq.data || rq.data.status !== 'pending') throw { _fail: '该申请已处理' };
      const pcur = await tx.collection(PLANS).doc(planId).get();
      const plan = pcur && pcur.data;
      if (!plan) throw { _fail: '计划不存在' };
      if (plan.status === 'canceled') throw { _fail: '该计划已作废' };
      const sign = signText((rq.data && rq.data.signed) || signed, me);
      for (const oid of planOrderIds(plan)) {
        const oc = await tx.collection(ORDERS).doc(oid).get().catch(function () { return null; });
        const o = oc && oc.data;
        if (!o || o.voided === true) continue;
        if (o.saleSettleStatus === 'settled') throw { _fail: settleFrozen(o) ? FROZEN_MSG : '提货单 ' + o.code + ' 已开销售结算单，要作废请先在提货单详情申请撤销' };
        await tx.collection(ORDERS).doc(oid).update({ data: {
          voided: true, voidTime: new Date(), voidBy: me.name,
          logs: (o.logs || []).concat([Object.assign(logOf(me, '批准' + actWord + '（随计划）', req.reason || ''), { sign: sign })])
        } });
      }
      await tx.collection(PLANS).doc(planId).update({ data: {
        status: 'canceled', cancelBy: me.name, cancelTime: new Date(),
        withdrawn: req.type === 'withdraw',
        logs: (plan.logs || []).concat([Object.assign(logOf(me, '批准' + actWord + '计划', req.reason || ''), { sign: sign })])
      } });
      await tx.collection(REQUESTS).doc(id).update({ data: stamp(rq) });
    });
    return { applied: 'planVoid' };
  }

  // 修改
  // 事务外再过一次库存闸（发起→批准之间库存可能变了）
  if (pc.rows) {
    const pcur0 = await db.collection(PLANS).doc(planId).get().catch(function () { return null; });
    const plan0 = pcur0 && pcur0.data;
    if (!plan0) throw { _fail: '计划不存在' };
    if (plan0.mode !== 'direct') {
      const already = plan0.status === 'approved' ? await planIssuedBySpec(plan0) : [];
      const stockMsg = await planStockBlockMsg(pc.rows, already, planId);
      if (stockMsg) throw { _fail: stockMsg };
    }
  }
  await db.runTransaction(async tx => {
    const rq = await tx.collection(REQUESTS).doc(id).get();
    if (!rq.data || rq.data.status !== 'pending') throw { _fail: '该申请已处理' };
    const pcur = await tx.collection(PLANS).doc(planId).get();
    const plan = pcur && pcur.data;
    if (!plan) throw { _fail: '计划不存在' };
    if (plan.status !== 'pending' && plan.status !== 'approved') throw { _fail: '该计划当前状态不支持修改' };
    const sign = signText((rq.data && rq.data.signed) || signed, me);
    const pu = {};
    Object.keys(pc.head || {}).forEach(function (k) { pu[k] = pc.head[k]; });
    if (pc.trucks && pc.trucks.length) { pu.trucks = pc.trucks; pu.rows = pc.rows; }
    else if (pc.rows) { pu.rows = pc.rows; }
    if (pu.rows) pu.totalWeight = Number(pu.rows.reduce(function (s2, r) { return s2 + Number(r.weight || 0); }, 0).toFixed(3));
    const diffText = (req.diffs || []).map(function (d) { return d.label + '：' + d.from + '→' + d.to; }).join('；') || req.reason || '';

    // 已批准的单车计划：同步改出库单
    if (plan.status === 'approved') {
      const oids = planOrderIds(plan);
      if (oids.length !== 1) throw { _fail: '这单是多车，不能整批改。请在流水里找到要改的那一张提货单，单独申请改单。' };
      const oc = await tx.collection(ORDERS).doc(oids[0]).get();
      const o = oc && oc.data;
      if (!o || o.voided === true) throw { _fail: '提货单不存在或已作废' };
      if (o.saleSettleStatus === 'settled' || (o.items || []).some(function (x) { return x && x.settled; })) {
        throw { _fail: settleFrozen(o) ? FROZEN_MSG : '提货单 ' + o.code + ' 已结算，要改请在提货单详情申请修改' };
      }
      const ou = {};
      if (pc.rows) {
        const items = planRowsToItems(pc.rows).map(function (it) {
          // 车牌司机从原单头接过来（单车计划每行同车）
          return Object.assign(it, { truck: o.truck || '', driver: o.driver || '', driverPhone: o.driverPhone || '', driverIdNo: o.driverIdNo || '' });
        });
        const t = totalsOf(items);
        ou.items = items; ou.totalWeight = t.totalWeight; ou.totalPieces = t.totalPieces; ou.totalSale = t.totalSale; ou.totalCost = 0;
        // 库房盖章单是按旧明细核的，明细变了得重新核；已发库房的提货申请单要重导
        if (o.exported === true) {
          ou.exported = false; ou.exportBy = ''; ou.exportTime = null;
          ou.wxStatus = ''; ou.wenxiBills = [];
        }
      }
      if (pc.head) {
        if (Object.prototype.hasOwnProperty.call(pc.head, 'customerName')) ou.party = pc.head.customerName;
        if (Object.prototype.hasOwnProperty.call(pc.head, 'projectName')) ou.projectName = pc.head.projectName;
        if (Object.prototype.hasOwnProperty.call(pc.head, 'address')) ou.projectAddress = pc.head.address;
        const chNew = Object.prototype.hasOwnProperty.call(pc.head, 'channel') ? pc.head.channel : (o.channel || 'external');
        if (Object.prototype.hasOwnProperty.call(pc.head, 'channel')) ou.channel = pc.head.channel;
        if (Object.prototype.hasOwnProperty.call(pc.head, 'payMode') || Object.prototype.hasOwnProperty.call(pc.head, 'channel')) {
          // 只改 channel（对内→对外）不带 payMode 时，原来会把老单的 credit 原样留着，
          // 落地成「对外 + 先货后款 + 未回款」，与建单、确认那两条路的口径相反（2026-09-18 审查）。
          // 对外一律先款后货、落地即已回款。
          let pm = Object.prototype.hasOwnProperty.call(pc.head, 'payMode') ? pc.head.payMode : (o.payMode || 'prepay');
          if (chNew !== 'internal') pm = 'prepay';
          ou.payMode = pm;
          ou.payStatus = (chNew === 'internal' || pm === 'credit') ? 'unpaid' : 'paid';
        }
        // 业务日期 = 下计划日期（硬规则）
        if (Object.prototype.hasOwnProperty.call(pc.head, 'planDate')) ou.date = pc.head.planDate;
        if (Object.prototype.hasOwnProperty.call(pc.head, 'region')) ou.region = pc.head.region;
        if (Object.prototype.hasOwnProperty.call(pc.head, 'freight')) ou.freight = pc.head.freight;
      }
      ou.logs = (o.logs || []).concat([Object.assign(logOf(me, '批准修改（随计划）', diffText), { sign: sign })]);
      await tx.collection(ORDERS).doc(oids[0]).update({ data: ou });
      if (ou.exported === false) pu.exported = false;
    }
    pu.logs = (plan.logs || []).concat([Object.assign(logOf(me, '批准修改计划', diffText), { sign: sign })]);
    await tx.collection(PLANS).doc(planId).update({ data: pu });
    await tx.collection(REQUESTS).doc(id).update({ data: stamp(rq) });
  });
  return { applied: 'planEdit' };
}

// ---------- 核实到货 ----------

// 导入进来的单据只是"账上有"，实物到没到得有人拍凭证认一次。
// 没核实的货不该被当成能发的库存，所以库存页把两者分开算。
async function actVerifyOrder(me, e) {
  if (!isActive(me)) return fail('账号未启用，无法核实');
  // 核实＝把「账上有」变成「能发的货」，且没有反向操作。只能库管。
  if (!isKeeper(me)) return fail('只有库管可以核实到货');
  const id = String(e.id || '');
  const photo = String(e.photo || '');
  if (!id) return fail('缺少单据标识');
  // 必须是真实的云存储凭证(cloud:// fileID)。只判非空会被构造调用用一段垃圾字符串
  // 骗过核实——那样"已核实"这个凭证担保就形同虚设。
  if (!/^cloud:\/\//.test(photo)) return fail('凭证照片无效，请重新上传实物凭证');

  const cur = await db.collection(ORDERS).doc(id).get();
  const order = cur.data;
  if (!order) return fail('单据不存在');
  if (order.voided) return fail('该单据已作废');
  if (order.verified === true) return fail('本单据已完成核实');

  // 条件更新：只在「未作废且未核实」时落地，杜绝两次核实并发都通过读检查、各 push 一张重复凭证
  const r = await db.collection(ORDERS)
    .where({ _id: id, voided: _.neq(true), verified: _.neq(true) })
    .update({
      data: {
        verified: true,
        verifyBy: me.name,
        verifyTime: db.serverDate(),
        photos: _.push([photo]),
        logs: _.push([logOf(me, '核实到货', '上传凭证并核实')])
      }
    });
  if (!r.stats.updated) return fail('该单据已核实或已作废');
  return done({ id: id });
}

// ---------- 指导价 ----------

// 取价用「就近沿用」：取生效日期 ≤ 发货日的最近一期。周末、以及任何没出新价的日子
// 都自动沿用上一期，所以指导价只需在「变价当天」存一期，不再需要周末特判或逐日补。

// 小程序自己得有价格，不然库存页只能显示吨位、显示不了金额。
// 口径跟总表一致：我方采购单价 = 建龙价 － 价差。
async function actSavePrices(me, e) {
  // 每条都记下是谁录的，改错了查得到
  if (!isActive(me)) return fail('账号未启用，无法维护指导价');
  if (!isPurchase(me)) return fail('指导价由物采维护');
  const date = String(e.date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail('生效日期格式不对，应为 YYYY-MM-DD');
  // 光对形状不够：2026-00-08 / 2026-02-30 都能过正则。前者让 getUTCDay() 返回 NaN、
  // 绕过下面的周末拦截；后者会被 Date 滚到下个月，镜像日期和源日期对不上。
  if (!isRealYMD(date)) return fail('生效日期不是有效日期');
  // 硬规则（马超 2026-09-20 推广）：**非工作日不单独出价，一律沿用前一个工作日的指导价。**
  //   · 普通周六/周日 → 当周周五（老规则，是这条的一个特例）；
  //   · 法定节假日 → 节假日前一天的工作日；
  //   · **补班日（日历上是周末但上班）→ 照常出价、照常录入**，不再被拦。
  // 挡在源头，库里就永远不会有非工作日的价，取价时也不会误沿用到它。
  // 日历见 holiday.js（与 miniprogram/utils/holiday.js 逐字同一份）。
  {
    const wk = isWorkday(date);
    if (wk === false) {
      const pv = prevWorkday(date);
      return fail((HOLIDAYS[date] ? (HOLIDAYS[date] + '（法定节假日）') : '周六、周日')
        + '不单独出价，一律沿用前一个工作日的指导价。请把生效日期改成 ' + pv + ' 再保存。');
    }
  }
  const spread = Number(e.spread || 0);
  const list = Array.isArray(e.list) ? e.list : [];
  if (!list.length) return fail('无价格数据');

  // 原子写法：一天的价存成「一整条」记录（items 数组装全部规格）。
  // 一次写入 → 要么整天全成、要么整天没有，永远不会残缺半套。
  const items = [];
  for (const it of list) {
    const dia = Number(it.diameter || 0);
    const mill = Number(it.mill || 0);
    if (!(dia > 0) || !(mill > 0)) continue;
    items.push({
      diameter: dia,
      coil: it.coil === true,
      category: String(it.category || ''),
      label: String(it.label || ''),
      mill: mill,
      net: Number(it.net || 0),
      price: Math.max(0, Number((mill - spread).toFixed(2)))   // 价差>建龙价时别存成负单价
    });
  }
  if (!items.length) return fail('无有效价格数据，请检查直径与建龙价');

  // 取价规则是「就近沿用」（取生效日期 ≤ 发货日的最近一期），所以只需存变价当天这一期。
  // 没变价的日子、周末，取价时自动沿用上一期，不用逐日写、也不用周末特判。
  const now = db.serverDate();
  // 一天一条、用「确定性文档 id」= D+日期 做 upsert（set 覆盖写）。这样：
  //  1) 不会「先删后加」丢整天价（set 是原地覆盖，没有中间空窗）；
  //  2) 两次并发保存同一天不会互删对方新记录（都写同一个 _id，后者覆盖，永远剩一条有效的）。
  // 再顺手清掉历史遗留的「随机 id」旧记录（含老「一条一个规格」），清不掉也不影响 priceOf 取新。
  // 存哪几天：变价当天必存；再把**紧跟着的那几个非工作日**按同价一并「镜像」存好，
  // 让「已存日期」按日历齐整、不缺假。镜像只由工作日那天联动生成/覆盖（mirrorOf 记来源），
  // 与来源日永远一致；来源日改价重存时镜像随之覆盖，不会各存各的对不上。
  // 2026-09-20 马超把规则推广到法定节假日之后，这里不能再写死「周五补两天」：
  //   · 周五存价 → 镜像周六、周日（和以前一模一样）；
  //   · 节前最后一个工作日存价 → **整段假期都镜像成它的价**，正是「按节假日前一天的工作日算」；
  //   · 遇到补班日就停 —— 那天要上班、会单独出价，不许被上一天的价盖掉。
  // 原来这里用的是上面那个 `dow`，而周末拦截改成工作日历之后 `dow` 已经不存在了 ——
  // 写死的分支和它依赖的变量必须一起改，只改一头就是运行时炸在这一行。
  const addDays = (d, n) => {
    const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n);
    return t.toISOString().slice(0, 10);
  };
  const targets = [{ d: date, src: '' }];
  for (let i = 1; i <= 15; i++) {
    const nd = addDays(date, i);
    if (isWorkday(nd) !== false) break;   // 碰到工作日（含补班日）就停
    targets.push({ d: nd, src: date });
  }
  const written = [];
  for (const t of targets) {
    const did = 'D' + t.d.replace(/-/g, '');
    await db.collection(PRICES).doc(did).set({
      data: { date: t.d, spread: spread, items: items, byName: me.name, createTime: now, mirrorOf: t.src }
    });
    await db.collection(PRICES).where({ date: t.d, _id: _.neq(did) }).remove().catch(() => {});
    written.push(t.d);
  }

  // 回读核数：以变价当天为准
  const chk = await db.collection(PRICES).where({ date: date }).get().catch(() => ({ data: [] }));
  const inDb = (chk.data || []).reduce((s, d) => s + (Array.isArray(d.items) ? d.items.length : 1), 0);
  await oplog(me, '录入指导价',
    '生效日期 ' + (written.length > 1 ? written.join('、') : date) + '　' + items.length + ' 档');
  return done({ date: date, dates: written, received: list.length, count: items.length, inDb: inDb });
}


// ---------- 人工结算 ----------

// 钢厂结算单来之前，库存金额用的是发货当日指导价算的暂估价。
// 有时候价钱是电话里定的、结算单还没发，就用这个把实际价敲进去。
// 只输价：日期和数量是单据上现成的，不许改——改了就跟建龙的发货记录对不上了。
async function actSettleItem(me, e) {
  if (!isActive(me)) return fail('账号未启用，无法结算');
  if (!isPurchase(me)) return fail('采购结算由物采录入');
  const id = String(e.id || '');
  const idx = Number(e.idx);
  const price = Number(e.price);
  if (!id) return fail('缺少单据标识');
  if (!(idx >= 0)) return fail('缺少明细行号');
  if (!(price > 0)) return fail('单价须大于 0');

  // 事务内「读整单→改这一行→重算 totalCost/settleStatus→写回」，与另一处结算/反结算串行，
  // 杜绝两处基于旧快照各写整个 items 数组、后写覆盖先写那一行的丢更新。
  try {
    const out = await db.runTransaction(async tx => {
      const cur = await tx.collection(ORDERS).doc(id).get();
      const order = cur && cur.data;
      if (!order) throw { _fail: '单据不存在' };
      if (order.voided) throw { _fail: '该单据已作废' };
      // 结算只对采购（入库/直发）成本；销售单没有采购成本可结，挡掉构造出来的越权调用
      if (order.mode === 'out') throw { _fail: '销售单无需结算' };
      const items = (order.items || []).slice();
      const it = items[idx];
      if (!it) throw { _fail: '该行明细不存在' };
      // 下面三道校验对齐结算回填那条路（settle 的 applyRows），原来这条路一道都没有：
      //   1) 已结算的行不许覆盖 —— 结算单回填过的行被人工价盖掉，税额等字段还留着旧值，
      //      发票三方对账从此永远差一个数，而且查不出是哪一行；
      //   2) idx 是页面 build 时算出来的下标，随快照停在屏幕上。期间若有改单审批落地重排了
      //      明细，服务端只按下标写就会把成本贴到另一个规格上；
      //   3) 重量同理，用来兜住「行还在但内容换了」。
      if (it.settled === true) {
        throw { _fail: '这一行已经结算过了（' + (it.spec || '') + '），如需修改请申请撤销结算。' };
      }
      const spec = String(e.spec || '');
      if (spec && normSpecStr(spec) !== normSpecStr(it.spec)) {
        throw { _fail: '这一行的规格已经变了（页面上是 ' + spec + '，现在是 ' + (it.spec || '') + '），请退出重进再试。' };
      }
      const w = Number(it.weight || 0);
      const wSnap = Number(e.weight);
      if (wSnap > 0 && Math.abs(wSnap - w) >= 0.005) {
        throw { _fail: '这一行的重量已经变了（页面上是 ' + wSnap + '，现在是 ' + w + '），请退出重进再试。' };
      }
      const amt = Number((w * price).toFixed(2));
      items[idx] = Object.assign({}, it, {
        costPrice: price, costAmount: amt, settled: true, settleQty: w, settleBy: 'manual',
        // 人工价是含税口径（弹框里写明了）。结算单回填会写这几个字段，人工这条路不写，
        // 留着上一次的残值会让「含税金额 ≠ 不含税+税额」，发票核销永远对不平。
        costPriceTax: price, costAmountNoTax: 0, tax: 0, taxRate: 0
      });
      const totalCost = Number(items.reduce((s, x) => s + Number(x.costAmount || 0), 0).toFixed(2));
      const allSettled = items.every(x => x.settled === true);
      const logs = (order.logs || []).concat([logOf(me, '采购人工结算',
        (it.spec || '') + ' ' + w + '吨 × ' + price + ' = ' + amt)]);
      await tx.collection(ORDERS).doc(id).update({
        data: { items: items, totalCost: totalCost, settleStatus: allSettled ? 'settled' : 'part', logs: logs }
      });
      return { id: id, idx: idx, price: price, amount: amt };
    });
    return done(out);
  } catch (e) {
    if (e && e._fail) return fail(e._fail);
    console.error('人工结算事务失败', e);
    return diagFail('结算失败', e);
  }
}

// ---------- 需用计划（客户提交 → 领导审批 → 生成提货单+销售单 → 库管核对导出） ----------
// 数据存独立 plans 集合（微信云集合须先在控制台手工创建，同 millstock 的教训——
// 集合不存在时写入会抛错，这里统一转成人话提示）。
const PLANS = 'plans'
// 不挂在单据上的操作日志（指导价、厂库存、批量导入、发票认领、角色与额度变更）。
// 单据上的动作记在单据自己的 logs 里，计划的记在计划的 logs 里，剩下这些没地方挂的进这张表。
// 2026-08-30 用户要求「每一步操作都要留痕，谁提的计划谁对的结算，全部留痕」。
const OPLOGS = 'oplogs'
// 「开单前必须先有库房盖章出库单」这道卡口，靠**单据自己带的标记**分新老，不靠日期。
//
// 一开始写成了「上线日期之前的单不卡」，硬编码一个 WB_SINCE。用户否掉了：
// 「明天新版本一旦启用，我不想时时刻刻修改代码。」——他说得对，
// 把上线日期写进代码，等于每次部署都得有人记着改，迟早忘，忘了这道闸就等于没装。
//
// 现在的办法：**新单在建的时候自己盖一个 wbRequired 戳**（下面三条建单路都盖）。
// 库里已经躺着的老单没有这个字段，天然放行；代码一部署，之后建的单自带戳，天然要盖章单。
// 不用改日期、不用记上线时间、部署几次都不用管。;
function planCollErr(e) {
  const s = String((e && (e.errMsg || e.message)) || e || '');
  if (/collection.*not exist|502005|COLLECTION_NOT_EXIST|集合不存在/i.test(s)) {
    return fail('系统尚未初始化，请联系运维');
  }
  return null;
}

// 指导价取价（与 export 云函数同一口径：就近沿用、周末归周五、周末残价不认）
function _diaOf(s) { const m = String(s || '').match(/(\d+(?:\.\d+)?)/); return m ? Number(m[1]) : 0; }
function _catOf(s) { s = String(s || ''); if (s.indexOf('盘螺') >= 0) return '盘螺'; if (s.indexOf('高线') >= 0 || s.indexOf('线材') >= 0) return '高线'; return '螺纹钢'; }
function _toCeil(d) { const t = new Date(d + 'T00:00:00Z'); if (isNaN(t.getTime())) return d; const w = t.getUTCDay(); if (w === 6) t.setUTCDate(t.getUTCDate() - 1); else if (w === 0) t.setUTCDate(t.getUTCDate() - 2); return t.toISOString().slice(0, 10); }
function _isWeekend(ymd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ''));
  if (!m) return false;
  const w = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
  return w === 0 || w === 6;
}
// 【当前无调用】2026-08-28 起售价只认库管录入的报价，建单不再按指导价暂估，
// 这两个函数（_loadFlatPrices / _priceOf）随之闲置。保留是因为「建议售价」那条线日后可能用到，
// 但**绝不要再把它接回建单的售价上**——那正是被废掉的错误口径。
async function _loadFlatPrices() {
  const docs = [];
  let skip = 0;
  while (true) {
    const r = await db.collection(PRICES).skip(skip).limit(100).get();
    const d = r.data || [];
    docs.push.apply(docs, d);
    if (d.length < 100) break;
    skip += 100;
  }
  const out = [];
  docs.forEach(dc => {
    if (dc && Array.isArray(dc.items)) {
      dc.items.forEach(it => out.push({ date: dc.date, spread: dc.spread, createTime: dc.createTime, diameter: it.diameter, category: it.category, mill: it.mill }));
    } else if (dc && dc.diameter !== undefined) {
      out.push(dc);
    }
  });
  return out;
}
function _priceOf(prices, spec, date) {
  const dia = _diaOf(spec), cat = _catOf(spec), d0 = String(date || '');
  if (!d0) return 0;
  const d = _toCeil(d0);
  const ctOf = x => { const t = x ? new Date(x).getTime() : 0; return isNaN(t) ? 0 : t; };
  let best = null;
  for (const p of (prices || [])) {
    if (Number(p.diameter) !== dia) continue;
    if (String(p.category || '') !== cat) continue;
    const pd = String(p.date || '');
    if (!pd || pd > d) continue;
    if (_isWeekend(pd)) continue;
    const ct = ctOf(p.createTime);
    if (!best || pd > best.pd || (pd === best.pd && ct > best.ct)) {
      best = { pd: pd, ct: ct, v: Number(p.mill || 0) };   // 对外售价参考建龙挂牌价(mill)，不减价差
    }
  }
  return best && best.v > 0 ? best.v : 0;
}

// 计划行清洗：品类/规格/吨数缺一不可（前端提交前已卡，这里服务端兜底）
function normPlanRows(rows) {
  const out = [], errs = [];
  (Array.isArray(rows) ? rows : []).forEach((r, i) => {
    r = r || {};
    const cat = String(r.cat || '');
    const spec = normSpecStr(r.spec);
    const w = Number(r.weight || 0);
    if (['螺纹钢', '盘螺', '高线'].indexOf(cat) < 0) { errs.push('第 ' + (i + 1) + ' 行品类认不出'); return; }
    if (!spec || !/^Φ\d+/.test(spec)) { errs.push('第 ' + (i + 1) + ' 行规格不对'); return; }
    if (cat === '螺纹钢' && !/×\d{4,5}$/.test(spec)) { errs.push('第 ' + (i + 1) + ' 行螺纹钢缺定尺(米数)'); return; }
    if (!(Number(w.toFixed(3)) > 0)) { errs.push('第 ' + (i + 1) + ' 行吨数没填'); return; }
    // 落库规格形态与全系统一致：螺纹钢 Φ16×12000;盘螺/高线 带品类前缀 盘螺Φ8/高线Φ6
    const specDb = cat === '螺纹钢' ? spec : (cat + spec);
    out.push({
      cat: cat, spec: specDb,
      grade: String(r.grade || '').trim(),
      weight: Number(w.toFixed(3)),
      // 件数：客户按车按件下单时填，吨数由件重表算出；老计划表没有这一项，为 0
      pieces: Math.max(0, Math.round(Number(r.pieces) || 0)),
      weightType: String(r.weightType || '').trim(),
      factory: String(r.factory || '').trim(),
      reachDate: String(r.reachDate || '').trim(),
      note: String(r.note || '').trim(),
      // 客户报价：扫描件里没有，由库管录入时逐规格填。不填(0)则批准时退回按当日指导价暂估
      quotePrice: Math.max(0, Number(r.quotePrice || 0)) || 0,
      // 行级项目名与地址：一张计划表里可以有好几个项目、好几个交付地点，
      // 提货申请单是逐行印的，丢了这两项货就会拉错地方（2026-09-02 实测）
      projectName: String(r.projectName || '').trim(),
      address: String(r.address || '').trim()
    });
  });
  return { rows: out, errs: errs };
}

// 各规格现货结存（入库−出库），口径与现货查询(actGuestStock)一致；提计划时用它拦「没货的规格」
async function stockLeftBySpec() {
  const agg = await db.collection(ORDERS).aggregate()
    .match({ voided: _.neq(true), mode: _.in(['in', 'out']) })
    .unwind('$items')
    .group({
      _id: '$items.spec',
      inW:  $.sum($.cond({ if: $.eq(['$mode', 'in']),  then: '$items.weight', else: 0 })),
      outW: $.sum($.cond({ if: $.eq(['$mode', 'out']), then: '$items.weight', else: 0 }))
    })
    .limit(1000).end();
  const m = {};
  (agg.list || []).forEach(r => { m[String(r._id || '')] = Number(((r.inW || 0) - (r.outW || 0)).toFixed(3)); });
  return m;
}

// 已下、还没建单的计划预留（customer_submitted 客户已提 + pending 待审批）按规格汇总吨/件。
// 提计划闸 planStockBlockMsg 与客户现货 actGuestStock 共用——保证「下计划即锁」两处同口径（铁律9）。
async function livePlanReservedBySpec(excludePlanId) {
  const live = await db.collection(PLANS)
    .where({ status: _.in(['customer_submitted', 'pending', 'locked']) })
    .field({ _id: true, rows: true, mode: true }).limit(1000).get().catch(function () { return { data: [] }; });
  const m = {};
  (live.data || []).forEach(function (p) {
    if (excludePlanId && String(p._id) === String(excludePlanId)) return;
    if (p.mode === 'direct') return;   // 直发不出库、不占现货（与 planStockBlockMsg 对直发不设闸同口径）
    (p.rows || []).forEach(function (r) {
      const k = r.spec;
      if (!m[k]) m[k] = { w: 0, p: 0 };
      m[k].w = Number((m[k].w + Number(r.weight || 0)).toFixed(3));
      m[k].p += Math.max(0, Math.round(Number(r.pieces) || 0));
    });
  });
  return m;
}

// 计划库存闸（口径 c，2026-09-05 用户定）：按规格汇总计划吨数，与现货结存比，
// 结存 < 计划量就拦（含结存≤0）。提交(actSubmitPlan)、审批建单(actReviewPlan)两处共用，避免只改一半。
// 已批准计划名下那些出库单当前的实发吨（按规格）。改单回加库存只能按这个数，
// 不能按 plan.rows 的计划吨：闻喜库实发少于计划时，按计划吨回加会把不存在的货算成现货，
// 改单就能批出负库存（2026-09-18 审查）。
async function planIssuedBySpec(plan) {
  const ids = [];
  if (plan && Array.isArray(plan.orderIds)) plan.orderIds.forEach(function (x) { if (x) ids.push(String(x)); });
  if (plan && plan.orderId) ids.push(String(plan.orderId));
  const uniq = ids.filter(function (x, i) { return ids.indexOf(x) === i; });
  const out = [];
  for (let i = 0; i < uniq.length; i += 100) {
    const r = await db.collection(ORDERS).where({ _id: _.in(uniq.slice(i, i + 100)) })
      .field({ items: true, voided: true }).limit(100).get().catch(function () { return { data: [] }; });
    (r.data || []).forEach(function (o) { if (o.voided !== true) (o.items || []).forEach(function (it) { out.push({ spec: it.spec, weight: Number(it.weight || 0) }); }); });
  }
  // 一张单都没查到（老单缺 orderId 之类）时退回计划行，宁可放行也别把正常改单卡死
  return out.length ? out : ((plan && plan.rows) || []);
}

async function planStockBlockMsg(rows, alreadyRows, excludePlanId) {
  const left = await stockLeftBySpec();  // 现货 = 入库 − 已建单出库（已批准计划均已建成 out 单，已计入）
  // 已下、还没建单的计划（customer_submitted 客户已提、pending 待审批）也占库存——
  // 下计划那一刻就把货锁住，不等审批。否则同一批货能被两张计划先后下走 → 超卖 → 负库存。
  // 改一张已存在的计划时传 excludePlanId 跳过它自己那张，免得把自家的货重复扣一遍。
  const reserved = await livePlanReservedBySpec(excludePlanId);
  Object.keys(reserved).forEach(function (spec) {
    left[spec] = Number(((left[spec] || 0) - reserved[spec].w).toFixed(3));
  });
  // 改已批准的计划：原计划那几行已经建成 out 单扣过库存了，比较时先加回去，只拦「净增」的部分
  (alreadyRows || []).forEach(function (r) { left[r.spec] = Number(((left[r.spec] || 0) + Number(r.weight || 0)).toFixed(3)); });
  const want = {};
  (rows || []).forEach(function (r) { want[r.spec] = Number(((want[r.spec] || 0) + Number(r.weight || 0)).toFixed(3)); });
  const bad = [];
  Object.keys(want).forEach(function (spec) {
    const have = Number((left[spec] || 0).toFixed(3));
    if (have + 0.0005 < want[spec]) {
      bad.push(have <= 0.0005
        ? (spec + ' 当前无库存')
        : (spec + ' 库存不足：现货 ' + have + ' 吨 < 计划 ' + want[spec] + ' 吨'));
    }
  });
  return bad.length ? ('以下规格库存不够，不能下计划单：' + bad.join('；') + '。有货再提，或改数量/规格。') : '';
}

// 多车计划（方案 A，2026-09-05 用户定）：一张计划带 N 辆车，审批一次拆成 N 张提货单。
// 每辆车 = 车牌 + 司机三项 + 这辆车自己的货物行（规格/吨/报价，逐车逐行独立、允许各车不同货不同价）。
// 校验：至少一辆车；每辆车须有车牌、且至少一行有效货；同一张计划内车牌不许重复（防手抖录两遍）。
// flatRows = 全部车货物行拼平，供库存闸按规格「整批加总」比现货、以及计划表沿用单车那套的总吨/查重/列表展示。
function normPlanTrucks(trucks, requireDriver) {
  const errs = [], seen = {}, outTrucks = [], flat = [];
  const arr = Array.isArray(trucks) ? trucks : [];
  if (!arr.length) return { trucks: [], flatRows: [], errs: ['一辆车都没有'] };
  arr.forEach(function (t, ti) {
    const tag = '第 ' + (ti + 1) + ' 辆车';
    // 2026-09-09 第 14/15 条：提计划时车牌、司机全部选填（客户提计划时多半还没派车、锁价更用不着）。
    // 批准后由业务经理在待导出页补齐（savePlanTrucks），库管导出前四项必填那道闸不变（提货单要印）。
    // 填了的仍查重复车牌；司机三项只在填了车牌时提示缺项、不再拦。
    const truckNo = String((t && t.truckNo) || '').trim();
    if (truckNo) {
      const key = truckNo.replace(/\s/g, '');
      if (seen[key]) { errs.push(tag + '车牌 ' + truckNo + ' 与前面重复'); return; }
      seen[key] = 1;
    }
    const dName = String((t && t.driver) || '').trim();
    const dPhone = String((t && t.driverPhone) || '').trim();
    const dIdNo = String((t && t.driverIdNo) || '').trim();
    // 2026-09-09 晚定：谁提计划谁填齐司机四项；唯一例外是锁价（款到货先锁、还没派车），出提货单时再补
    if (requireDriver) {
      const missD = [];
      if (!truckNo) missD.push('车牌');
      if (!dName) missD.push('司机姓名');
      if (!dPhone) missD.push('电话');
      if (!dIdNo) missD.push('证件号');
      if (missD.length) { errs.push(tag + '缺：' + missD.join('、')); return; }
    }
    const nr = normPlanRows((t && t.rows) || []);
    if (nr.errs.length) { errs.push(tag + '（' + truckNo + '）：' + nr.errs.join('；')); return; }
    if (!nr.rows.length) { errs.push(tag + '（' + truckNo + '）没有有效货物行'); return; }
    outTrucks.push({
      truckNo: truckNo,
      driver: dName,
      driverPhone: dPhone,
      driverIdNo: dIdNo,
      rows: nr.rows
    });
    nr.rows.forEach(function (r) { flat.push(r); });
  });
  return { trucks: outTrucks, flatRows: flat, errs: errs };
}

// 客户提交需用计划
// 计划编号由系统发：JH-YYYYMM-NNN，按月递增，取本月已有最大号 +1，只增不减、宁跳不重（与 SJTH 同一套规矩）。
// 以前 schemeCode 只认调用方传来的：计划页压根没有编号栏 → 全是「（无编号）」；Excel 导入照抄客户表里
// 手写的「TZ-20260TZ-202609-4」→ 乱号。客户自带的编号改存 extCode，不再当我们的编号用（2026-09-09 第 7 条+A）。
async function nextPlanCode(ymd) {
  const ym = String(ymd || beijingToday()).slice(0, 7).replace(/-/g, '');
  const pre = 'JH-' + ym + '-';
  // 走 counters 事务（同 nextCode）：并发提交不重号；counters 不在时退回扫描
  const scan = async function () {
    let mx = 0;
    const r = await db.collection(PLANS).where({ schemeCode: _.gte(pre).and(_.lt(pre + '\uffff')) })
      .orderBy('schemeCode', 'desc').limit(100).field({ schemeCode: true }).get().catch(function () { return { data: [] }; });
    (r.data || []).forEach(function (x) {
      const m = /-(\d{3,})$/.exec(String(x.schemeCode || ''));
      if (m) mx = Math.max(mx, parseInt(m[1], 10) || 0);
    });
    // 字典序下 -999 排在 -1000 前面，再拿张数兜一下
    const c = await db.collection(PLANS).where({ schemeCode: _.gte(pre).and(_.lt(pre + '\uffff')) }).count().catch(function () { return { total: 0 }; });
    return Math.max(mx, c.total || 0);
  };
  const seq = await counterNext('JH-' + ym, scan);
  var raw = seq ? pre + String(seq).padStart(3, '0') : pre + String((await scan()) + 1).padStart(3, '0');
  // 发号后查重：撞了就跳号重试，最多 5 次（2026-09-21 重号修复，同 nextCode）
  var code = raw;
  for (var dup = 0; dup < 5; dup++) {
    var hit = await db.collection(PLANS).where({ schemeCode: code })
      .field({ _id: true }).limit(1).get().catch(function () { return { data: [] }; });
    if (!hit.data || !hit.data.length) return code;
    console.warn('nextPlanCode 撞号 ' + code + '，跳号重试');
    var pm = /-(\d{3,})$/.exec(code);
    var pnext = pm ? Number(pm[1]) + 1 : (await scan()) + 1;
    code = pre + String(pnext).padStart(3, '0');
  }
  throw new Error('计划号连续 5 次撞号（' + raw + '），请联系运维检查 counters 集合');
}

async function actSubmitPlan(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  // 2026-09-05：客户（guest）也能提，落成 customer_submitted，由业务经理确认、补价后才进领导队列；
  // 业务经理提的照旧直接 pending。其他岗位不许提。
  const asCustomer = me.role === 'guest';
  if (!asCustomer && !isSales(me)) return fail('需用计划由业务经理或客户录入');
  // 客户提计划一律挂公司全称（流水归属的钥匙）；老账号还没绑定公司的，先去「我的」补全再提。
  if (asCustomer && !String(me.company || '').trim()) return fail('请先在「我的」页补填公司全称');
  // 多车（方案 A）：e.trucks 有内容就按车录入，拆车留到审批建单；否则走单车老路，一字不变。
  const multi = Array.isArray(e.trucks) && e.trucks.length > 0;
  let planTrucks = [], n;
  if (multi) {
    const nt = normPlanTrucks(e.trucks, e.lockMode !== true);
    if (nt.errs.length) return fail(nt.errs.join('；'));
    planTrucks = nt.trucks;
    n = { rows: nt.flatRows, errs: [] };
  } else {
    n = normPlanRows(e.rows);
    if (n.errs.length) return fail(n.errs.join('；'));
  }
  if (!n.rows.length) return fail('计划里没有有效的货物行');
  // 出库类型：out（出库）或 direct（直发）。直发不入库、不影响结存，但记流水、扣预付额度。
  // 直发不走计划（马超 2026-09-11：直发由业务经理在「出入库」页直录），客户端页面也没有这个选项；客户提的一律按出库
  if (asCustomer && e.mode === 'direct') return fail('直发请联系业务经理办理');
  const planMode = e.mode === 'direct' ? 'direct' : 'out';
  // 库存闸按整批加总：多车时把所有车同规格吨数合起来跟现货比（口径 c），单车照旧。
  // 直发不走库存，跳过库存闸。
  if (planMode !== 'direct') {
    const stockMsg = await planStockBlockMsg(n.rows);
    if (stockMsg) return fail(stockMsg);
  }
  const totalW = Number(n.rows.reduce((s, r) => s + r.weight, 0).toFixed(3));
  // 2026-09-09 晚定：客户自己填单价、每行必填，业务经理认领后可改、不再填一遍；业务经理自己录的也必须每行有价。
  const npAll = missingSalePrice(planRowsToItems(n.rows), planMode);
  if (npAll) return fail(npAll);
  // 项目名称、项目地点谁提谁填（提货申请单要印）
  if (!String(e.projectName || '').trim()) return fail('请填写项目名称');
  if (!String(e.address || '').trim()) return fail('请填写项目地点');
  // 对内/对外（2026-09-05 用户定）：对外一律先款后货；对内可赊销。
  // 客户自己提的一律对外、先款后货——赊不赊是公司给的，不能客户自己勾（2026-09-17 d65 抓到）
  const channel = (!asCustomer && e.channel === 'internal') ? 'internal' : 'external';
  const payMode = (channel === 'internal' && e.payMode === 'credit') ? 'credit' : 'prepay';
  // 客户提计划必须写找哪位业务经理（2026-09-09 用户定）：进认领池后被指名的那位好去认领；别的业务经理也看得见
  // 2026-09-11 马超定：业务经理名字必填——业务经理自己录的也要填，不再默认记成录单人
  if (!String(e.salesManager || '').trim()) return fail(asCustomer ? '请选择您的业务经理' : '请填写业务经理姓名');
  // 下计划日期（2026-09-05 硬规则：业务日期按下计划日期填，不取批准日、不取实发日）。不填默认今天。
  const planDate = isRealYMD(String(e.planDate || '')) ? String(e.planDate) : beijingToday();
  const data = {
    _openid: me._openid,
    schemeCode: await nextPlanCode(planDate),                 // 我们的编号，系统发
    extCode: String(e.schemeCode || '').trim().slice(0, 40),   // 客户/Excel 自带的编号，只存不当号用
    customerName: asCustomer ? me.company : (String(e.customerName || '').trim() || me.name),
    mode: planMode,
    channel: channel,
    planDate: planDate,
    projectName: String(e.projectName || '').trim(),
    address: String(e.address || '').trim(),
    contactor: String(e.contactor || '').trim(),
    contactorPhone: String(e.contactorPhone || '').trim(),
    periodCycle: String(e.periodCycle || '').trim(),
    // 业务经理（谁的业务）：手填一个名字，跟着单子走到审批页和提货申请单；也是按人隔离的依据
    salesManager: String(e.salesManager || '').trim().slice(0, 20) || (me.role === 'sales' ? String(me.name || '') : ''),
    // 业务经理自己录的从建档起归他（账号）；客户提的留空，等哪个业务经理确认就归谁（认领池）
    salesOpenid: (!asCustomer && me.role === 'sales') ? me._openid : '',
    // 回款方式：prepay 先款后货 / credit 先货后款。只认这两个值，别的一律当先款后货——
    // 与本字段出现之前的行为一致（那时批准建单恒 payStatus:'paid'），老计划单落到同一支，
    // 历史账一个数都不会变。真正的账在批准建单那一步，见 actReviewPlan。
    payMode: payMode,
    // 提货方式与交货地区：原来批准建单时写死 region:'' / freight:0，等于默认全部自提，
    // 我方送货的运费从头到尾没进过账。改为录入时就填，跟着计划走。
    delivery: e.delivery === 'ship' ? 'ship' : 'self',
    region: e.delivery === 'ship' ? String(e.region || '').trim() : '',
    freight: e.delivery === 'ship' ? Math.max(0, Number(e.freight || 0)) : 0,
    rows: n.rows,
    // 多车分车明细（方案 A）：单车提交为空数组，审批建单靠它判断是否拆车；rows 仍存拼平后的全部行，
    // 沿用查重/待导出/列表那套不动。
    trucks: planTrucks,
    totalWeight: totalW,
    // customer_submitted 客户已提（等业务经理确认）→ pending 待领导审批 → approved / rejected；canceled 作废
    status: asCustomer ? 'customer_submitted' : 'pending',
    // 锁货锁价（2026-09-06）：true=只锁货锁价、审批通过不建出库单，等 issuePickup 出提货单
    lockMode: e.lockMode === true,
    // 客户提交时上传的银行流水照片（2026-09-06）：只存图 fileID 给业务经理看款到没到，
    // 不识别、不参与任何账；最多 9 张，只收 cloud:// 云存储地址。
    payProof: Array.isArray(e.payProof) ? e.payProof.filter(function (x) { return typeof x === 'string' && x.indexOf('cloud://') === 0; }).slice(0, 9) : [],
    byName: me.name,
    createTime: db.serverDate(),
    reviewBy: '', reviewNote: '', reviewTime: null,
    orderId: '', code: '', saleCode: '',
    exported: false, exportBy: '', exportTime: null
  };
  // 手抖点两下「提交审批」，库里就是两张一模一样的计划；领导那头看到两条、批两次，
  // 就是两张出库单、库存扣两遍。有编号的按「客户＋编号」查重（一张计划表只有一个编号）；
  // 没编号的按「提交人＋总吨数＋行数＋3 分钟内」兜底，只拦误点，不拦真的再报一单。
  if (data.extCode) {
    const dup = await db.collection(PLANS)
      .where({ extCode: data.extCode, customerName: data.customerName, status: _.nin(['rejected', 'canceled']) })
      .count().catch(function () { return { total: 0 }; });
    if ((dup.total || 0) > 0) {
      return fail('编号 ' + data.extCode + ' 的计划已经提交过了，这次没有再提交。' + (asCustomer ? '要改请在「我的计划」里改，或先撤回。' : '要改请先让领导驳回。'));
    }
  } else {
    const since = Date.now() - 3 * 60 * 1000;
    const rq = await db.collection(PLANS)
      .where({ _openid: me._openid, totalWeight: totalW, status: _.in(['pending', 'customer_submitted']) })
      .orderBy('createTime', 'desc').limit(5).get().catch(function () { return { data: [] }; });
    const hit = (rq.data || []).some(function (x) {
      return (x.rows || []).length === n.rows.length
        && x.createTime && new Date(x.createTime).getTime() >= since;
    });
    if (hit) return fail('刚提交过一张一样的计划（' + totalW + ' 吨），这次没有再提交。');
  }
  // 谁提的计划，从建档那一刻就记上——这是整条链的第一环
  data.logs = [logOf(me, '提交需用计划',
    '编号 ' + data.schemeCode + (data.extCode ? '（客户编号 ' + data.extCode + '）' : '') + '　客户 ' + (data.customerName || '')
    + '　' + n.rows.length + ' 行　合计 ' + totalW + ' 吨')];
  try {
    const r = await db.collection(PLANS).add({ data: data });
    // 库存闸是「先读后写」，两张计划同时提交时都读到同一份现货，合起来就超卖，
    // 而且之后两张互相占着对方的货，谁都批不了，只能人工作废一张（2026-09-18 审查）。
    // 落库后再验一次：这时自己那张已经在库里，别人的也在，超了就把自己这张撤回来。
    // 两张同时提交会双双撤回、都提示重提——宁可多退一步，也不留超卖和互锁。
    if (planMode !== 'direct') {
      const again = await planStockBlockMsg(n.rows, [], String(r._id));
      if (again) {
        await db.collection(PLANS).doc(String(r._id)).remove().catch(function () {});
        return fail(again);
      }
    }
    // 客户提的：推给全部在职业务经理去确认
    if (asCustomer) {
      try {
        const who = await activeUsersOfRole('sales');
        await sendApproveNotice(who, {
          orderCode: data.schemeCode, result: '待确认',
          title: ('客户计划 ' + me.name).slice(0, 20), page: 'pages/plan/index'
        });
      } catch (err) { console.error('客户计划推送失败', err && err.message); }
    } else {
      // 业务经理直接提的（直接进 pending）也推领导——与客户提→确认后推领导一致，别让直接提的漏了提醒（2026-09-06 用户定）
      try {
        const bosses = await bossSigners('');
        await sendApproveNotice(bosses, {
          orderCode: data.schemeCode, result: '待审批',
          title: ('需用计划 ' + (data.customerName || me.name)).slice(0, 20), page: 'pages/planapprove/index'
        });
      } catch (err) { console.error('计划待审批推送领导失败', err && err.message); }
    }
    // schemeCode 一并带回（2026-09-20）：号在 :3217 就发了（「我们的编号，系统发」），
    // 但一直没回给前端——于是"提交结果"第一段（单号）根本没数据可填。
    // **取 data 上已经算好的那个，绝不再调一次 nextPlanCode**：号是递增的，多调一次就在台账上留一个空号。
    return done({ id: r._id, status: data.status, schemeCode: data.schemeCode });
  } catch (err) {
    const f = planCollErr(err); if (f) return f;
    throw err;
  }
}

// ---------- 客户自助计划：确认前自己改/撤；业务经理确认或退回（2026-09-05） ----------
// 客户只能动自己提的、且还停在 customer_submitted 的那张。业务经理一确认（进 pending）就走审批那条路。
async function actUpdateMyPlan(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  const id = String(e.planId || '');
  if (!id) return fail('缺少计划标识');
  const cur = await db.collection(PLANS).doc(id).get().catch(function () { return null; });
  const plan = cur && cur.data;
  if (!plan) return fail('计划不存在');
  if (String(plan._openid) !== String(me._openid) && me.role !== 'admin') return fail('只能改自己提的计划');
  if (plan.status !== 'customer_submitted') return fail('业务经理已确认，请联系业务经理申请修改');
  const multi = Array.isArray(e.trucks) && e.trucks.length > 0;
  let planTrucks = [], n;
  if (multi) {
    const nt = normPlanTrucks(e.trucks, !(plan.lockMode === true || e.lockMode === true));
    if (nt.errs.length) return fail(nt.errs.join('；'));
    planTrucks = nt.trucks; n = { rows: nt.flatRows, errs: [] };
  } else {
    n = normPlanRows(e.rows);
    if (n.errs.length) return fail(n.errs.join('；'));
  }
  if (!n.rows.length) return fail('计划里没有有效的货物行');
  // 客户改单同样每行要有价（2026-09-09 晚定：客户自己填单价）
  const npMy = missingSalePrice(planRowsToItems(n.rows), 'out');
  if (npMy) return fail(npMy);
  const projectName = String(e.projectName || '').trim() || String(plan.projectName || '');
  const address = String(e.address || '').trim() || String(plan.address || '');
  if (!projectName) return fail('请填写项目名称');
  if (!address) return fail('请填写项目地点');
  if (plan.mode !== 'direct') {   // 直发不走库存闸（同提交、审批）
    const stockMsg = await planStockBlockMsg(n.rows, null, id);
    if (stockMsg) return fail(stockMsg);
  }
  // 客户改单同提交：一律对外、先款后货
  const channel = (me.role !== 'guest' && e.channel === 'internal') ? 'internal' : 'external';
  const payMode = (channel === 'internal' && e.payMode === 'credit') ? 'credit' : 'prepay';
  const upd = {
    schemeCode: plan.schemeCode || await nextPlanCode(plan.planDate),   // 系统发的号，客户改单不动它
    projectName: projectName, address: address,
    contactor: String(e.contactor || '').trim(), contactorPhone: String(e.contactorPhone || '').trim(),
    channel: channel, payMode: payMode,
    planDate: isRealYMD(String(e.planDate || '')) ? String(e.planDate) : (plan.planDate || beijingToday()),
    delivery: e.delivery === 'ship' ? 'ship' : 'self',
    region: e.delivery === 'ship' ? String(e.region || '').trim() : '',
    freight: e.delivery === 'ship' ? Math.max(0, Number(e.freight || 0)) : 0,
    rows: n.rows, trucks: planTrucks,
    totalWeight: Number(n.rows.reduce(function (s2, r) { return s2 + r.weight; }, 0).toFixed(3)),
    logs: _.push([logOf(me, '客户修改计划', n.rows.length + ' 行　合计 ' + Number(n.rows.reduce(function (s2, r) { return s2 + r.weight; }, 0).toFixed(3)) + ' 吨')])
  };
  // 条件写：读完到写之间业务经理已经确认/退回的，客户这版不许盖上去
  const wr = await db.collection(PLANS).where({ _id: id, status: 'customer_submitted' }).update({ data: upd });
  if (!wr.stats.updated) return fail('业务经理刚刚处理了这张计划，请下拉刷新');
  // 同 submitPlan：号和状态一并带回，字段名统一叫 schemeCode（同一个文件里不能一处叫 code 一处叫 schemeCode）
  return done({ id: id, status: 'customer_submitted', schemeCode: upd.schemeCode });
}

async function actCancelMyPlan(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  const id = String(e.planId || '');
  if (!id) return fail('缺少计划标识');
  const r = await db.collection(PLANS)
    .where({ _id: id, _openid: meIds(me), status: 'customer_submitted' })
    .update({ data: { status: 'canceled', cancelBy: me.name, cancelTime: db.serverDate(),
                      logs: _.push([logOf(me, '客户撤回计划', String(e.reason || ''))]) } });
  if (!r.stats.updated) return fail('仅可撤回本人提交、业务经理尚未确认的计划；已确认的请联系业务经理');
  return done({ id: id });
}

// 业务经理确认客户计划：核对、补报价、可改任何字段，然后进领导队列（pending）。
// 入参与 submitPlan 同一套（rows/trucks/schemeCode/…），服务端同样清洗、同样过库存闸、同样卡「没价不许进」。
async function actConfirmPlan(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!isSales(me)) return fail('客户计划由业务经理确认');
  const id = String(e.planId || '');
  if (!id) return fail('缺少计划标识');
  const cur = await db.collection(PLANS).doc(id).get().catch(function () { return null; });
  const plan = cur && cur.data;
  if (!plan) return fail('计划不存在');
  if (plan.status !== 'customer_submitted') return fail('该计划不在待确认状态');
  const multi = Array.isArray(e.trucks) && e.trucks.length > 0;
  let planTrucks = [], n;
  if (multi) {
    const nt = normPlanTrucks(e.trucks, !(plan.lockMode === true || e.lockMode === true));
    if (nt.errs.length) return fail(nt.errs.join('；'));
    planTrucks = nt.trucks; n = { rows: nt.flatRows, errs: [] };
  } else {
    n = normPlanRows(e.rows);
    if (n.errs.length) return fail(n.errs.join('；'));
  }
  if (!n.rows.length) return fail('计划里没有有效的货物行');
  // 没价不许往领导那儿送（与提交/审批同一道闸）
  const np = missingSalePrice(planRowsToItems(n.rows), 'out');
  if (np) return fail(np);
  if (plan.mode !== 'direct') {   // 直发不走库存闸（同提交、审批）
    const stockMsg = await planStockBlockMsg(n.rows, null, id);
    if (stockMsg) return fail(stockMsg);
  }
  const channel = e.channel === 'internal' ? 'internal' : (e.channel === 'external' ? 'external' : (plan.channel || 'external'));
  const payMode = (channel === 'internal' && e.payMode === 'credit') ? 'credit' : 'prepay';
  const totalW = Number(n.rows.reduce(function (s2, r) { return s2 + r.weight; }, 0).toFixed(3));
  const projectName = String(e.projectName || '').trim() || String(plan.projectName || '');
  const address = String(e.address || '').trim() || String(plan.address || '');
  if (!projectName) return fail('请填写项目名称');
  if (!address) return fail('请填写项目地点');
  const upd = {
    schemeCode: plan.schemeCode || await nextPlanCode(plan.planDate),   // 系统发的号，确认时不动它
    // 客户提的计划挂的是客户注册的公司全称，是这个客户全部提货流水的归属钥匙，确认时不许改（2026-09-17 d65）
    customerName: plan.customerName,
    projectName: projectName, address: address,
    contactor: String(e.contactor || '').trim(), contactorPhone: String(e.contactorPhone || '').trim(),
    salesManager: String(e.salesManager || '').trim().slice(0, 20) || me.name,
    salesOpenid: me._openid,
    channel: channel, payMode: payMode,
    planDate: isRealYMD(String(e.planDate || '')) ? String(e.planDate) : (plan.planDate || beijingToday()),
    delivery: e.delivery === 'ship' ? 'ship' : 'self',
    region: e.delivery === 'ship' ? String(e.region || '').trim() : '',
    freight: e.delivery === 'ship' ? Math.max(0, Number(e.freight || 0)) : 0,
    rows: n.rows, trucks: planTrucks, totalWeight: totalW,
    status: 'pending', confirmBy: me.name, confirmTime: db.serverDate(),
    logs: _.push([logOf(me, '业务经理确认客户计划', n.rows.length + ' 行　合计 ' + totalW + ' 吨　提交领导审批')])
  };
  const r = await db.collection(PLANS).where({ _id: id, status: 'customer_submitted' }).update({ data: upd });
  if (!r.stats.updated) return fail('该计划已被处理，请下拉刷新');
  try {
    const bosses = await bossSigners('');
    await sendApproveNotice(bosses, {
      orderCode: upd.schemeCode, result: '待审批',
      title: ('需用计划 ' + upd.customerName).slice(0, 20), page: 'pages/planapprove/index'
    });
  } catch (err) { console.error('领导推送失败', err && err.message); }
  return done({ id: id, status: upd.status || 'pending', schemeCode: upd.schemeCode });
}

// 业务经理退回客户计划（写原因，客户能看到）
async function actRejectCustomerPlan(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!isSales(me)) return fail('客户计划由业务经理确认或退回');
  const id = String(e.planId || '');
  const note = String(e.note || '').trim();
  if (!id) return fail('缺少计划标识');
  if (!note) return fail('退回要写原因，客户那头要能看到为什么');
  const cur = await db.collection(PLANS).doc(id).get().catch(function () { return null; });
  const plan = cur && cur.data;
  if (!plan) return fail('计划不存在');
  const r = await db.collection(PLANS).where({ _id: id, status: 'customer_submitted' }).update({
    data: { status: 'rejected', reviewBy: me.name, reviewNote: note, reviewTime: db.serverDate(),
            logs: _.push([logOf(me, '退回客户计划', note)]) }
  });
  if (!r.stats.updated) return fail('该计划不在待确认状态');
  try {
    await sendApproveNotice([{ openid: plan._openid }], {
      orderCode: plan.schemeCode, result: '已退回',
      title: ('计划退回 ' + (plan.customerName || '')).slice(0, 20), page: 'pages/myplan/index'
    });
  } catch (err) { console.error('退回推送失败', err && err.message); }
  return done({ id: id });
}

// 客户看自己的计划
async function actMyPlans(me) {
  if (!isActive(me)) return fail('账号未启用');
  try {
    const r = await db.collection(PLANS).where({ _openid: meIds(me) })
      .orderBy('createTime', 'desc').limit(50).get();
    const list = r.data || [];
    // 撤回申请走到哪一步了 + 这批货开没开结算单：前端据此决定给「撤回」「申请撤回」还是
    // 「已开结算，如需撤回请联系业务经理」（2026-09-18 规格① 第七节）
    const ids = list.map(function (p) { return String(p._id); });
    const reqs = ids.length
      ? await db.collection(REQUESTS).where({ kind: 'plan', type: 'withdraw', status: 'pending', planId: _.in(ids) })
          .field({ planId: true, byName: true, createTime: true }).limit(100).get().catch(function () { return { data: [] }; })
      : { data: [] };
    const byPlan = {};
    (reqs.data || []).forEach(function (q) { byPlan[String(q.planId)] = { _id: String(q._id), by: q.byName || '', at: q.createTime }; });
    const oidAll = [];
    list.forEach(function (p) { planOrderIds(p).forEach(function (x) { oidAll.push(x); }); });
    const settledSet = {};
    if (oidAll.length) {
      const oc = await db.collection(ORDERS).where({ _id: _.in(oidAll.slice(0, 100)) })
        .field({ saleSettleStatus: true }).limit(100).get().catch(function () { return { data: [] }; });
      (oc.data || []).forEach(function (o) { if (o.saleSettleStatus === 'settled') settledSet[String(o._id)] = 1; });
    }
    list.forEach(function (p) {
      p.withdrawReq = byPlan[String(p._id)] || null;
      p.saleSettled = planOrderIds(p).some(function (x) { return !!settledSet[x]; });
    });
    // 客户看自己的计划：报价是业务经理确认时填的内部价，不下发（对外材料不带价）
    // 2026-09-17：还在「待业务经理确认」的，单价是客户自己填的，照发——不发的话客户改单得把每行价重填一遍。
    if (me.role === 'guest') {
      const strip = function (rows) { return (rows || []).map(function (x) { const y = Object.assign({}, x); delete y.quotePrice; return y; }); };
      // 给客户下发业务经理联系方式（2026-09-19 马超「客户很重要」）：客户最典型的卡点是"单出问题找谁"，
      // 客户侧原来没有任何联系出口。口径（章程「联系谁」是服务内容白名单、且是我们主动公开）：
      //   **只给业务经理的姓名 + 电话**；按 salesOpenid 从 users 精确查（名字会重），
      //   **只挑 name/phone 两个字段**，绝不把整份 user 文档带出去；不下发 openid、不带别人任何信息、不带这个业务经理名下别的单。
      const soids = Array.from(new Set(list.map(function (p) { return String(p.salesOpenid || ''); }).filter(Boolean)));
      const contactOf = {};
      if (soids.length) {
        const us = await db.collection(USERS).where({ _openid: _.in(soids.slice(0, 100)) })
          .field({ _openid: true, name: true, phone: true }).limit(100).get().catch(function () { return { data: [] }; });
        (us.data || []).forEach(function (u) { contactOf[String(u._openid)] = { name: u.name || '', phone: u.phone || '' }; });
      }
      // 客户看不到内部动作：审批日志、内部批注、归属人账号、内部单号（2026-09-18 角色隔离）
      const inner = function (p) {
        const q = Object.assign({}, p);
        // 业务经理联系方式：姓名优先取计划上的 salesManager，缺则用 users 里查到的名字；电话按 salesOpenid 查得
        const c = contactOf[String(p.salesOpenid || '')] || null;
        q.salesManager = q.salesManager || (c && c.name) || '';
        // 前端（myplan「联系业务经理 · X」）读的字段名是 salesName —— 2026-09-19 查出前后端对不上：
        // 服务端只给了 salesManager，客户那条入口的名字永远是空的（电话在、名字缺）。两个都给，salesManager 留着不动（内部页面在用）。
        q.salesName = q.salesManager;
        q.salesPhone = (c && c.phone) || '';   // 没有就空串，前端据此优雅降级（不显示联系入口）
        // 退回原因（reviewNote）和提货申请单号（code）是给客户看的，留着；内部审批日志和归属账号不下发
        delete q.logs; delete q.salesOpenid; delete q.saleCode;
        return q;
      };
      return done(list.map(function (p0) {
        const p = inner(p0);
        if (p.status === 'customer_submitted') return p;
        const q = Object.assign({}, p, { rows: strip(p.rows) });
        if (Array.isArray(p.trucks)) q.trucks = p.trucks.map(function (t) { return Object.assign({}, t, { rows: strip(t.rows) }); });
        return q;
      }));
    }
    return done(list);
  } catch (err) {
    const f = planCollErr(err); if (f) return done([]);   // 集合还没建=没有计划
    throw err;
  }
}

// 内部看计划列表：领导审批用 pending，库管待导出用 approved
// 待导出这一档还要带上「库房出库单传了没」——业务经理那半个页面靠它决定开单按钮亮不亮，
// 前端不能自己猜，得跟着单据走。
async function actQPlans(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  // 计划这条路带客户名、销售报价、司机手机号和身份证：只给用得着的岗位。
  // 物采只管进货，原来也能拉全部计划，跟 scrubOrder 给物采擦价擦往来单位的口径正好矛盾（2026-09-18 角色隔离）
  if (['boss', 'admin', 'keeper', 'sales'].indexOf(me.role) < 0) return fail('无权查看');
  const st = ['pending', 'approved', 'rejected', 'customer_submitted', 'locked'].indexOf(e.status) >= 0 ? e.status : 'pending';
  const w = { status: st };
  if (st === 'approved' && e.exported === false) w.exported = _.neq(true);
  try {
    const r = await db.collection(PLANS).where(w).orderBy('createTime', 'desc').limit(200).get();
    // 业务经理：客户提的是认领池、全看；其余状态只看归自己的（09-09 第 20 条）
    const list = (r.data || []).filter(function (p) { return st === 'customer_submitted' || !salesScope(me) || ownsSales(me, p); });
    if (st !== 'approved') return done(list);
    // 收全部出库单 id：单车用 orderId；乙（每车一单）用 orderIds[]。
    const ids = [];
    list.forEach(function (p) {
      if (Array.isArray(p.orderIds) && p.orderIds.length) {
        p.orderIds.forEach(function (x) { if (x) ids.push(String(x)); });
      } else if (p.orderId) { ids.push(String(p.orderId)); }
    });
    if (!ids.length) return done(list);
    // 一次取回这批计划对应的出库单，只要判断开单卡口用得上的那几项
    // 分批取：_.in 一次别塞太多，get() 也必须显式 limit——
    // 不写 limit 默认只回 20 条，计划一多，后面那些单的 wbDone 全成 false，
    // 业务经理点开单按钮是灰的，界面上还看不出为什么。
    const byId = {};
    for (let i = 0; i < ids.length; i += 100) {
      const part = ids.slice(i, i + 100);
      const od = await db.collection(ORDERS).where({ _id: _.in(part) })
        .field({ warehouseBill: true, warehouseBills: true, truck: true,
                 driver: true, driverPhone: true, driverIdNo: true,   // 预填车/司机要用（09-09）
                 saleSettleStatus: true, saleSettleNo: true, items: true,
                 exported: true, exportBy: true, exportTime: true,
                 wxStatus: true, wenxiBills: true,
                 // 2026-09-11 审计：原来没取 wbConfirmed，下面「库管已确认」只能靠 wxStatus 兜；
                 // 销项票状态也要，计划页「开票」那一环才走得完
                 wbConfirmed: true, voided: true, todoSealed: true, saleInvoiceStatus: true })
        .limit(100).get().catch(function () { return { data: [] }; });
      (od.data || []).forEach(function (o) { byId[String(o._id)] = o; });
    }
    // 把一张出库单的回传/结算/实发状态灌进卡片
    const enrich = function (target, o) {
      const wb = o && o.warehouseBill;
      // 库管已确认/闻喜传齐(done) 视为库管环节已过；结算不能替代盖章件上传（09-10 修）
      target.wbDone = !!o && (wbAllDone(o) || o.wbConfirmed === true || o.wxStatus === 'done');
      // 放行过的要让提货页看得出来：它的下一步是「开结算」，不是「还在等盖章单」
      target.wbWaived = !!(o && o.wbWaived === true);
      // 提货页那颗「放行」的显示条件要用它：没有这个戳的老单本来就不卡，不该给放行入口
      target.wbRequired = !!(o && o.wbRequired === true);
      target.wbConfirmed = !!(o && (o.wbConfirmed === true || o.wxStatus === 'done'));   // 库管确认闸：确认过或老单已 done
      target.saleInvoiced = !!(o && o.saleInvoiceStatus === 'invoiced');                // 销项发票已开（计划页「开票」环）
      target.wbMissing = o ? wbMissing(o) : [];
      target.wbTrucks = o ? wbTrucksOf(o) : [];
      target.wbNo = (wb && wb.billNo) || '';
      target.wbBy = (wb && wb.by) || '';
      target.wbAt = (wb && wb.at) || null;
      target.wbRows = (wb && wb.rows) || [];
      // 闻喜库传来的凭证（按车）：库管核实发吨数时对着看
      target.wxStatus = (o && o.wxStatus) || '';
      target.wxBills = (o && Array.isArray(o.wenxiBills)) ? o.wenxiBills : [];
      // 闻喜库申请重传（2026-09-18 规格②）：库管在这张卡上直接处理，不用去别处找
      const _rt = ((o && Array.isArray(o.retakes)) ? o.retakes : []).filter(function (x) { return x && x.status === 'pending'; }).pop();
      target.retakeReq = _rt ? { truck: _rt.truck || '', reason: _rt.reason || '', by: _rt.by || '', at: _rt.at } : null;
      target.saleSettled = !!(o && o.saleSettleStatus === 'settled');
      target.saleSettleNo = (o && o.saleSettleNo) || '';
      target.todoSealed = !!(o && o.todoSealed === true);
      target.voided = !!(o && o.voided === true);
      // 实发吨数落到单据上之后，销售单那半边显示的就该是它，不再是计划数
      target.actualRows = (o && o.items || []).map(function (it) {
        return { spec: String(it.spec || ''), weight: Number(it.weight || 0), truck: String(it.truck || ''),
                 driver: String(it.driver || ''), driverPhone: String(it.driverPhone || ''), driverIdNo: String(it.driverIdNo || '') };
      });
      // 单头那组车/司机：计划里填的、或业务经理批准后补的，待导出页据此预填，库管不用重打（2026-09-09 第 16/17 条）
      target.carInfo = o ? { truck: String(o.truck || ''), driver: String(o.driver || ''),
                             driverPhone: String(o.driverPhone || ''), driverIdNo: String(o.driverIdNo || '') } : null;
    };
    // 乙：一张多车计划摊成 N 张卡，每张卡就是一辆车那张单——前端逐单界面原样复用，
    // 卡片 _id 用 orderId 保证 wx:key 唯一、且导出/回传/结算天然打到本车那张单。
    const out = [];
    list.forEach(function (p) {
      const multi = Array.isArray(p.orderIds) && p.orderIds.length > 0;
      if (!multi) { enrich(p, byId[String(p.orderId || '')]); out.push(p); return; }
      p.orderIds.forEach(function (oid, k) {
        const o = byId[String(oid)];
        const tr = (p.trucks && p.trucks[k]) || null;
        const card = Object.assign({}, p, {
          _id: String(oid),                 // 卡片键=orderId，别和别的车撞
          _planId: String(p._id),
          orderId: String(oid),
          code: (p.codes && p.codes[k]) || (o && o.code) || '',
          saleCode: (p.saleCodes && p.saleCodes[k]) || '',
          // 这张卡的货物行只放这辆车的，wbRows/明细/装车都按本车算
          rows: tr ? tr.rows : (p.rows || []),
          trucks: undefined, orderIds: undefined, codes: undefined, saleCodes: undefined,
          totalWeight: (o && Number(o.totalWeight || 0)) || (tr ? Number(tr.rows.reduce(function (s, r) { return s + Number(r.weight || 0); }, 0).toFixed(3)) : 0),
          truckNo: tr ? tr.truckNo : '',
          // 导出状态按「单」算（乙），不再看计划
          exported: !!(o && o.exported === true),
          exportTime: (o && o.exportTime) || null,
          multiCar: true, carIndex: k + 1, carTotal: p.orderIds.length
        });
        enrich(card, o);
        out.push(card);
      });
    });
    return done(out.filter(function (p) { return !p.todoSealed && !p.voided; }));
  } catch (err) {
    const f = planCollErr(err); if (f) return done([]);
    throw err;
  }
}

function planRowsToItems(rows) {
  return rows.map(r => {
    const sp = Math.max(0, Number(r.quotePrice || 0));
    const w = Number(r.weight.toFixed(3));
    return {
      heat: '', grade: r.grade || (r.cat === '螺纹钢' ? 'HRB400E' : ''),
      // 计划行自己填了件数就用它；只有没填时才按理重反算（2026-09-18 审查：
      // 零头车吨数不是整件倍数时 piecesOfTons 返回 0，计划件数被丢掉，
      // 闻喜库填的实发件数就没了参照，实发吨数被当成计划吨数，库存虚减）
      spec: r.spec, pieces: Math.max(0, Math.round(Number(r.pieces) || 0)) || piecesOfTons(r.spec, w), weight: w,
      costPrice: 0, costAmount: 0,
      salePrice: sp, saleAmount: Number((w * sp).toFixed(2)),
      settled: false,
      // 跟着行走，单头那两项只当默认值。老单据没有这两个字段，导出时自动退回单头，行为不变。
      projectName: String(r.projectName || ''),
      projectAddress: String(r.address || '')
    };
  });
}

// 计划批准后谁该收到通知：提交人（客户或业务经理）+ 确认的业务经理 + 全部在职库管（库管接着导提货申请单）
async function planApprovedAudience(plan) {
  const out = [], seen = {};
  const add = function (openid, page) { if (openid && !seen[openid]) { seen[openid] = 1; out.push({ openid: openid, page: page }); } };
  add(plan._openid, await isGuestOpenid(plan._openid) ? 'pages/myplan/index' : '');
  add(plan.salesOpenid);
  (await keeperAudience()).forEach(function (u) { add(u.openid); });
  return out;
}
// 计划提交人是不是客户：客户点提醒要落到「我的计划」，落到内部页会被页面守卫弹回首页
async function isGuestOpenid(openid) {
  if (!openid) return false;
  const r = await db.collection(USERS).where(_.or([{ _openid: openid }, { uid: openid }]))
    .field({ role: true }).limit(1).get().catch(function () { return { data: [] }; });
  return !!(r.data && r.data[0] && r.data[0].role === 'guest');
}

// 领导审批计划：批准 = 生成提货单(CK) + 销售单号(XS,同号勾稽) + 入账扣库存；驳回给原因。
// 领导可在批准时带上补齐/修正后的 rows（标黄行补米数/吨数），服务端重新清洗后为准。
// 已锁货（locked）按规格汇总——只给客户端「已锁 X 吨」展示用（现货 left 已在 reserved 里扣过它）。
async function lockedReservedBySpec() {
  const live = await db.collection(PLANS).where({ status: 'locked' })
    .field({ rows: true }).limit(1000).get().catch(function () { return { data: [] }; });
  const m = {};
  (live.data || []).forEach(function (p) {
    (p.rows || []).forEach(function (r) {
      const k = r.spec; if (!m[k]) m[k] = { w: 0, p: 0 };
      m[k].w = Number((m[k].w + Number(r.weight || 0)).toFixed(3));
      m[k].p += Math.max(0, Math.round(Number(r.pieces) || 0));
    });
  });
  return m;
}

// 锁货转提货（2026-09-06）：locked 计划 → 转回 pending → 复用 actReviewPlan 建单出提货单。
// 锁的货和价原样带过去，不重定价、不重审批。仅业务经理/库管/运维可发起。
// 锁价单归属（2026-09-09 晚定）：挂在提的人（客户或业务经理）和对应业务经理名下，只有他们能动；运维顶班。
function ownsLock(me, plan) {
  if (!me || !plan) return false;
  if (me.role === 'admin') return true;
  if (String(plan._openid || '') === String(me._openid)) return true;
  return me.role === 'sales' && ownsSales(me, plan);
}
// 锁价单的司机四项齐了没（出提货单前必须齐）
function lockTrucksMissing(plan) {
  const ts = Array.isArray(plan.trucks) ? plan.trucks : [];
  if (!ts.length) return ['车辆信息'];
  const miss = [];
  ts.forEach(function (t, i) {
    const m = [];
    if (!String(t.truckNo || '').trim()) m.push('车牌');
    if (!String(t.driver || '').trim()) m.push('司机');
    if (!String(t.driverPhone || '').trim()) m.push('电话');
    if (!String(t.driverIdNo || '').trim()) m.push('证件号');
    if (m.length) miss.push('第 ' + (i + 1) + ' 辆车缺' + m.join('、'));
  });
  return miss;
}
// ---------- 锁满 3 天自动退回（2026-09-17 马超定）----------
// 「缩满三天退回并通知业务经理，在对应的金额规格上变回去」：
// 锁货批准满 72 小时还没出提货单的，计划改成已作废（系统退回），占着的规格吨数随之放回现货
// （现货口径只把 customer_submitted/pending/locked 算作预留，作废即释放），并提醒对应业务经理。
// 没有专门的定时器也不漏：任何人调一次 api 都会顺手检查（同一实例 1 分钟最多查一次），
// 另有 api 的定时触发器每小时兜一次底。
const LOCK_TTL_MS = 72 * 3600 * 1000;
let _lockSweepAt = 0;
async function expireLocks(force) {
  const now = Date.now();
  if (!force && now - _lockSweepAt < 60000) return 0;
  _lockSweepAt = now;
  const r = await db.collection(PLANS).where({ status: 'locked' }).limit(1000).get().catch(function () { return { data: [] }; });
  let n = 0;
  for (const p of (r.data || [])) {
    const t = new Date(p.lockedTime || p.reviewTime || 0).getTime();
    if (!t || now - t < LOCK_TTL_MS) continue;
    const sys = { name: '系统', role: 'system' };
    const up = await db.collection(PLANS).where({ _id: p._id, status: 'locked' }).update({
      data: { status: 'canceled', lockExpired: true, cancelBy: '系统（锁满 3 天自动退回）', cancelTime: db.serverDate(),
        cancelReason: '锁货满 3 天未出提货单，自动退回，货已放回现货',
        logs: _.push([logOf(sys, '锁满3天自动退回', '锁定 ' + Number(p.totalWeight || 0).toFixed(3) + ' 吨已放回现货')]) }
    }).catch(function () { return { stats: { updated: 0 } }; });
    if (!up.stats.updated) continue;
    n++;
    await oplog(sys, '锁满3天自动退回', (p.schemeCode || p._id) + '　' + (p.customerName || '') + '　' + Number(p.totalWeight || 0).toFixed(3) + ' 吨');
    try {
      let who = p.salesOpenid ? [{ openid: p.salesOpenid, page: 'pages/salesplan/index' }] : [];
      if (!who.length && p.salesManager) {
        who = (await activeUsersOfRole('sales'))
          .filter(function (u) { return u.name === String(p.salesManager).trim(); })
          .map(function (u) { return { openid: u.openid, page: 'pages/salesplan/index' }; });
      }
      if (who.length) {
        await sendApproveNotice(who, { orderCode: p.schemeCode, result: '已退回',
          title: ((p.customerName || '锁货') + ' 锁货超 3 天，货已放回').slice(0, 20), page: 'pages/salesplan/index' });
      }
    } catch (err) { console.error('锁货退回通知失败', err && err.message); }
  }
  return n;
}

// 锁价单补司机（2026-09-09 晚定）：只改 trucks 里的车牌/司机四项，货和价不动；谁提的锁价谁能补
async function actFillLockTrucks(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  const id = String(e.planId || e.id || '');
  if (!id) return fail('缺少计划标识');
  const cur = await db.collection(PLANS).doc(id).get().catch(function () { return null; });
  const plan = cur && cur.data;
  if (!plan) return fail('计划不存在');
  if (plan.status !== 'locked') return fail('只有已锁货待提的计划才在这里补司机');
  if (!ownsLock(me, plan)) return fail('这张锁价计划只有提的人和对应业务经理能操作');
  const inT = Array.isArray(e.trucks) ? e.trucks : [];
  // 老路（只有 rows、没有 trucks）的锁价单：按单车处理，把整单货挂到补进来的第一辆车上
  const base = (Array.isArray(plan.trucks) && plan.trucks.length) ? plan.trucks
    : (inT.length ? [{ truckNo: '', driver: '', driverPhone: '', driverIdNo: '', rows: plan.rows || [] }] : []);
  if (!base.length) return fail('没有车辆信息可补');
  const ts = base.map(function (t, i) {
    const x = inT[i] || {};
    return Object.assign({}, t, {
      truckNo: String(x.truckNo || t.truckNo || '').trim(),
      driver: String(x.driver || t.driver || '').trim(),
      driverPhone: String(x.driverPhone || t.driverPhone || '').trim(),
      driverIdNo: String(x.driverIdNo || t.driverIdNo || '').trim()
    });
  });
  const seen = {};
  for (let i = 0; i < ts.length; i++) {
    const k = ts[i].truckNo.replace(/\s/g, '');
    if (k && seen[k]) return fail('第 ' + (i + 1) + ' 辆车车牌 ' + ts[i].truckNo + ' 与前面重复');
    if (k) seen[k] = 1;
  }
  const wr = await db.collection(PLANS).where({ _id: id, status: 'locked' }).update({ data: { trucks: ts,
    logs: _.push([logOf(me, '锁价单补司机', ts.map(function (t, i) { return (i + 1) + '. ' + maskDrv(t); }).join('；'))]) } });
  if (!wr.stats.updated) return fail('这张锁价单刚刚已出提货单或被退回，请下拉刷新');
  return done({ id: id, missing: lockTrucksMissing({ trucks: ts }) });
}

async function actIssuePickup(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  const id = String(e.id || '');
  if (!id) return fail('缺少计划标识');
  const cur = await db.collection(PLANS).doc(id).get().catch(function () { return null; });
  const plan = cur && cur.data;
  if (!plan) return fail('计划不存在');
  // 2026-09-09 晚定：谁提的锁价谁能操作（客户本人 / 对应业务经理 / 运维），库管不再代出
  if (!ownsLock(me, plan)) return fail('这张锁价计划只有提的人和对应业务经理能出提货单');
  if (plan.status !== 'locked') return fail('这张不是已锁货待提的计划');
  if (plan.orderId) return fail('该锁货单已出过提货单，不能重复出。请下拉刷新。');
  // 出提货单前司机四项必须齐（锁价时免填，到这一步补齐）
  const lm = lockTrucksMissing(plan);
  if (lm.length) return fail('先补齐司机车牌再出提货单：' + lm.join('；'));
  // CAS：locked → pending 并清 lockMode，好让 actReviewPlan 走正常建单支
  const flip = await db.collection(PLANS).where({ _id: id, status: 'locked' }).update({
    // 出库日期不再沿用锁价那天（马超 09-17：以闻喜库上传的实际出库单为准）：
    // 出单这一刻先按今天建单，闻喜库上传盖章出库单时再改成上传当天；锁价那天留在 lockPlanDate
    data: { status: 'pending', lockMode: false, planDate: beijingToday(), lockPlanDate: plan.planDate || '',
      logs: _.push([logOf(me, '锁货转提货', '开始出提货单')]) }
  });
  if (!flip.stats.updated) return fail('该锁货单状态已变，请下拉刷新');
  // 留痕别失真（2026-09-18）：客户自己点「出提货单」时，下面建单会把操作人、「审批：」签字都记成客户姓名，
  // 事后按留痕追责这一环对不上人。名字上标明是客户自助，openid 仍是本人（确实是他点的）。
  const asWho = me.role === 'guest' ? Object.assign({}, me, { name: '客户自助（' + String(me.name || '') + '）' }) : me;
  const r = await actReviewPlan(asWho, { id: id, pass: true, rows: plan.rows, note: '锁货转提货，价已锁' }, true);
  if (r && r.ok) {
    const oids = (r.data && (r.data.orderIds || (r.data.orderId ? [r.data.orderId] : []))) || [];
    for (const oid of oids) {
      await db.collection(ORDERS).doc(oid).update({ data: { fromLock: true, lockPlanDate: plan.planDate || '' } }).catch(function () {});
    }
  }
  // 建单失败时 actReviewPlan 会把计划退回 pending；这里若确认没建出单，补退回 locked，别卡在 pending
  if (r && r.ok === false) {
    const chk = await db.collection(PLANS).doc(id).get().catch(function () { return null; });
    if (chk && chk.data && !chk.data.orderId) {
      await db.collection(PLANS).where({ _id: id, status: 'pending' })
        .update({ data: { status: 'locked', lockMode: true, planDate: plan.planDate || '', lockPlanDate: '' } }).catch(function () {});
    }
  }
  return r;
}

async function actReviewPlan(me, e, internal) {
  if (!isActive(me)) return fail('账号未启用');
  // internal=true 仅 issuePickup 内部调用（锁货转提货，已在 issuePickup 里验过业务/库管权限、且计划本来就领导批过一次）；
  // 是函数第三参、不从 event 来，客户端传不进来，领导审批闸对外照旧。
  if (!internal && me.role !== 'boss' && me.role !== 'admin') return fail('只有领导可以审批需用计划');
  const id = String(e.id || '');
  if (!id) return fail('缺少计划标识');
  const cur = await db.collection(PLANS).doc(id).get().catch(() => null);
  const plan = cur && cur.data;
  if (!plan) return fail('计划不存在');
  if (plan.status !== 'pending') return fail('该计划已处理');
  // 兜底：这张计划已经生成过提货单了，绝不能再建第二张。
  // 「单已建成、但回写计划那一步失败」会留下 status 还是 pending 的半截状态，
  // 只靠上面那句拦不住；再批一次就是同一张计划两张提货单、库存扣两遍。
  if (plan.orderId) {
    return fail('该计划已生成提货单' + (plan.code ? ' ' + plan.code : '') + '，不能重复批准。请下拉刷新。');
  }
  // 出库类型：跟着计划走，老计划没有 mode 字段的默认 out
  const planMode = plan.mode === 'direct' ? 'direct' : 'out';

  const note = String(e.note || '').trim();
  if (!e.pass) {
    if (!note) return fail('驳回要写原因，客户那头要能看到为什么');
    const r = await db.collection(PLANS).where({ _id: id, status: 'pending' }).update({
      data: { status: 'rejected', reviewBy: me.name, reviewNote: note, reviewTime: db.serverDate(),
        logs: _.push([logOf(me, '驳回计划', note)]) }
    });
    if (!r.stats.updated) return fail('该计划已处理');
    try {
      const guest = await isGuestOpenid(plan._openid);
      const who = [{ openid: plan._openid, page: guest ? 'pages/myplan/index' : 'pages/salesplan/index' }];
      if (plan.salesOpenid && plan.salesOpenid !== plan._openid) who.push({ openid: plan.salesOpenid, page: 'pages/salesplan/index' });
      await sendApproveNotice(who, { orderCode: plan.schemeCode, result: '已驳回',
        title: ('计划驳回 ' + (plan.customerName || '')).slice(0, 20) });
    } catch (err) { console.error('驳回推送失败', err && err.message); }
    return done({ id: id, pass: false });
  }

  // 多车（方案 A）：以提交时存下的 plan.trucks 为准逐车建单；单车沿用老逻辑，rows 以领导页当前为准。
  // 领导页只补单车的货物行，不逐车改行，所以多车不吃 e.rows。
  const isMulti = Array.isArray(plan.trucks) && plan.trucks.length > 0;
  let n, reviewTrucks = null;
  if (isMulti) {
    const nt = normPlanTrucks(plan.trucks);
    if (nt.errs.length) return fail('还有待补的行：' + nt.errs.join('；'));
    reviewTrucks = nt.trucks;
    n = { rows: nt.flatRows, errs: [] };
  } else {
    // 批准：rows 以领导页当前(可能补齐过的)为准
    n = normPlanRows(e.rows && e.rows.length ? e.rows : plan.rows);
    if (n.errs.length) return fail('还有待补的行：' + n.errs.join('；'));
  }
  if (!n.rows.length) return fail('计划里没有有效的货物行');
  // 审批建单也复查库存：提交时有货、审批时可能已被别的单拉空（口径 c，同 actSubmitPlan）。
  // 多车按整批加总（n.rows 已是全部车拼平）。直发不走库存，跳过库存闸。
  if (planMode !== 'direct') {
    const stockMsg = await planStockBlockMsg(n.rows, null, id);
    if (stockMsg) return fail(stockMsg);
  }

  // 业务日期 = 下计划日期（2026-09-05 硬规则）；老计划没有 planDate 的，退回批准当天
  const date = isRealYMD(String(plan.planDate || '')) ? String(plan.planDate) : beijingToday();
  // 对内/对外跟着计划走；老计划没这个字段 = 对外
  const planChannel = plan.channel === 'internal' ? 'internal' : 'external';

  // 售价只认库管录入的客户报价（2026-08-28 用户定，硬口径）：
  //   「销售价格都是库管填的」——系统绝不自己编价。
  // 原来没填就回退到「批准当日建龙挂牌价」暂估，那是错的：挂牌价是采购侧的参考数，
  // 拿它冒充我方售价没有任何业务依据，高了虚增销售额和毛利、低了虚减，
  // 而且撤销销售结算时售价还会退回这个暂估值，一单能错两回（8-27 两张单就这么虚高了 8,237.93 元）。
  // 与采购侧「没有指导价就把单价空着」同一个道理：没定价就留空，等库管补，绝不估。
  const buildItems = planRowsToItems;
  // 批准就是建提货单，这一步过不去就别锁计划——报错要在 CAS 之前，
  // 否则计划被锁成 approved、单又没建成，人回去连改都改不了。
  // 价格闸：多车逐车查（点名到车牌），单车查整单。
  let items = null, t = null;
  if (isMulti) {
    for (const tr of reviewTrucks) {
      const np = missingSalePrice(buildItems(tr.rows), planMode);
      if (np) return fail('车 ' + tr.truckNo + '：' + np);
    }
  } else {
    items = buildItems(n.rows);
    const noPricePlan = missingSalePrice(items, planMode);
    if (noPricePlan) return fail(noPricePlan);
    t = totalsOf(items);
  }

  // 锁货锁价（2026-09-06）：审批通过只「锁」，不建出库单——货和价锁死在计划里，
  // 客户要提时走 issuePickup 才建单。livePlanReservedBySpec 已把 locked 计入预留，
  // 所以锁的那一刻对外现货就扣掉了（铁律9 同口径）。价缺不缺上面 missingSalePrice 已拦。
  if (plan.lockMode) {
    const lockW = Number(n.rows.reduce(function (a, r) { return a + Number(r.weight || 0); }, 0).toFixed(3));
    const lkc = await db.collection(PLANS).where({ _id: id, status: 'pending' }).update({
      data: { status: 'locked', reviewBy: me.name, reviewNote: note, reviewTime: db.serverDate(),
        approvedDate: date, rows: n.rows, totalWeight: lockW, lockedTime: db.serverDate(),
        logs: _.push([logOf(me, '锁货锁价批准', '已锁货锁价　合计 ' + lockW + ' 吨' + (note ? '　批注：' + note : ''))]) }
    });
    if (!lkc.stats.updated) return fail('该计划已处理');
    try {
      await sendApproveNotice(await planApprovedAudience(plan), {
        result: '已锁货', title: (plan.customerName || plan.byName || '需用计划') + ' 已锁货待提',
        page: 'pages/planexport/index' });
    } catch (err) { console.error('锁货通知失败', err); }
    return done({ id: id, pass: true, locked: true });
  }

  // CAS 抢锁：先把计划 pending→approved 锁住，再建单。建单失败则回滚计划状态。
  const lk = await db.collection(PLANS).where({ _id: id, status: 'pending' }).update({
    data: { status: 'approved', reviewBy: me.name, reviewNote: note, reviewTime: db.serverDate() }
  });
  if (!lk.stats.updated) return fail('该计划已处理');

  // ===== 多车建单（方案 A）：抢到锁后，逐车取号、逐车建一张提货单；单车走下面老逻辑 =====
  if (isMulti) {
    const orderMetaMulti = function (its, ck, sc, tr, idx, total) {
      const t2 = totalsOf(its);
      return {
        _openid: me._openid,
        code: ck, saleCode: sc,
        mode: planMode, channel: planChannel,
        ticketNo: '', truck: String(tr.truckNo || '').trim() || '待补',
        driver: String(tr.driver || ''), driverPhone: String(tr.driverPhone || ''), driverIdNo: String(tr.driverIdNo || ''),
        party: plan.customerName || plan.byName || '',
        warehouse: '',
        projectName: String(plan.projectName || ''),
        projectAddress: String(plan.address || ''),
        region: plan.delivery === 'ship' ? String(plan.region || '') : '',
        freight: plan.delivery === 'ship' ? Number(plan.freight || 0) : 0,
        grade: (its[0] && its[0].grade) || 'HRB400E',
        date: date, opTime: '',
        remark: '需用计划 ' + (plan.schemeCode || '') + ' 审批生成（多车 ' + idx + '/' + total + '：' + tr.truckNo + '）',
        items: its,
        totalWeight: t2.totalWeight,
        totalPieces: its.reduce(function (s, i) { return s + Number(i.pieces || 0); }, 0),
        totalSale: t2.totalSale, totalCost: 0,
        payStatus: planChannel === 'external' ? 'paid' : 'unpaid',   // 对外一律 paid（先款后货）；对内挂 unpaid，口径不变(2026-09-06)
        salesManager: String(plan.salesManager || ''),
        salesOpenid: String(plan.salesOpenid || ''),   // 按人隔离：单跟着业务经理账号走（09-09）
        payMode: plan.payMode === 'credit' ? 'credit' : 'prepay',
        photos: [], verified: false, verifyBy: '', verifyTime: null,
        operator: me.name, source: 'plan',
        voided: false, settleStatus: 'none',
        saleInvoiceStatus: 'none',
        wbRequired: true,
        // 乙（每车一单）：导出状态挂在「单」上，不再挂计划——一张计划 N 张单各自导各自的提货单。
        exported: false, exportBy: '', exportTime: null,
        planId: id, planCode: plan.schemeCode || '',
        logs: [Object.assign(
          logOf(me, '需用计划批准生成',
            '计划 ' + (plan.schemeCode || '（无编号）') + '　车 ' + tr.truckNo + '　'
            + (plan.byName || plan.customerName || '') + ' 提交' + (note ? '　批注：' + note : '')),
          { sign: '审批：' + me.name })],
        createTime: db.serverDate()
      };
    };
    const created = [];   // {id, code, saleCode, truckNo, weight}
    try {
      for (let k = 0; k < reviewTrucks.length; k++) {
        const tr = reviewTrucks[k];
        // 取号必须逐车、且都在抢到锁之后。任一步失败都抛出去统一回滚：
        // 已建的整批作废（只增不减、号照跳），计划放回待审批，交人重批。
        const ck = await nextCode(planMode, date);
        const sc = saleCodeOf(ck);
        const od = orderMetaMulti(buildItems(tr.rows), ck, sc, tr, k + 1, reviewTrucks.length);
        const r = await db.collection(ORDERS).add({ data: od });
        created.push({ id: r._id, code: ck, saleCode: sc, truckNo: tr.truckNo, weight: od.totalWeight });
      }
    } catch (err) {
      console.error('多车批准建单失败，回滚', err);
      for (const c of created) {
        await db.collection(ORDERS).doc(c.id).update({
          data: { voided: true, remark: '【系统】多车批准中途失败，整批回滚作废' }
        }).catch(function () {});
      }
      await db.collection(PLANS).doc(id).update({ data: { status: 'pending', reviewBy: '', reviewNote: '', reviewTime: null } }).catch(function () {});
      return fail((err && err.message) || '多车批准建单失败，已回滚，请重试');
    }
    // 全部建成，回写计划。回写失败绝不放回待审批（会重复建单），只把话说明白交人工。
    const codes = created.map(function (c) { return c.code; });
    const grand = Number(created.reduce(function (s, c) { return s + Number(c.weight || 0); }, 0).toFixed(3));
    const first = created[0];
    try {
      await db.collection(PLANS).doc(id).update({
        data: {
          orderId: first.id, code: first.code, saleCode: first.saleCode,
          orderIds: created.map(function (c) { return c.id; }),
          codes: codes, saleCodes: created.map(function (c) { return c.saleCode; }),
          approvedDate: date, rows: n.rows, totalWeight: grand,
          logs: _.push([logOf(me, '批准计划',
            '多车生成 ' + created.length + ' 张提货单：' + codes.join('、') + '　合计 ' + grand + ' 吨'
            + (note ? '　批注：' + note : ''))])
        }
      });
    } catch (err) {
      console.error('多车计划回写失败', err);
      return fail('提货单已生成（' + codes.join('、') + '），但计划状态没写回去。请下拉刷新确认，不要重复批准。');
    }
    try {
      await sendApproveNotice(await planApprovedAudience(plan), {
        result: '已通过', orderCode: first.code,
        title: (plan.customerName || plan.byName || '需用计划') + ' 待导出',
        page: 'pages/planexport/index'
      });
    } catch (err) { console.error('计划批准通知失败', err); }
    return done({ id: id, pass: true, multi: true, count: created.length, codes: codes, orderIds: created.map(function (c) { return c.id; }) });
  }

  // 取号必须在抢到锁之后：放在前面的话，两个领导同时点批准，输的那个也已经把
  // 计数器 +1 了却什么都没建，白白跳一个号；counters 集合不存在、退回按 orders 计数
  // 的那条路上，跳掉的号还会被下一张单重新用上，变成真重号。
  // 取号失败（counters 事务冲突 4 次 → 「系统繁忙，取号失败」）也必须把锁放回去，
  // 否则计划停在 approved、orderId 为空，再批被「该计划已处理」挡住，只能改库（2026-09-02 通篇查抓到）
  let code, saleCode;
  try {
    code = await nextCode(planMode, date);
    saleCode = saleCodeOf(code);   // 与提货单同期同序，天然勾稽、无并发取号问题
  } catch (err) {
    await db.collection(PLANS).doc(id).update({ data: { status: 'pending', reviewBy: '', reviewNote: '', reviewTime: null } }).catch(() => {});
    return fail((err && err.message) || '取号失败，请稍后再批');
  }
  let createdId = '';
  try {
    const orderData = {
      _openid: me._openid,
      code: code, saleCode: saleCode,
      mode: planMode, channel: planChannel,
      ticketNo: '', truck: String(plan.truckNo || '').trim() || '待补',
      driver: '', driverPhone: '', driverIdNo: '', party: plan.customerName || plan.byName || '',
      warehouse: '',
      // 提货申请单要列项目名称与项目地址，这两项只有计划单里有，建单时一并带过来，
      // 否则导出时无处可取（客户名同一个、项目可能好几个）
      projectName: String(plan.projectName || ''),
      projectAddress: String(plan.address || ''),
      region: plan.delivery === 'ship' ? String(plan.region || '') : '',
      freight: plan.delivery === 'ship' ? Number(plan.freight || 0) : 0,
      grade: (items[0] && items[0].grade) || 'HRB400E',
      date: date, opTime: '',
      remark: '需用计划 ' + (plan.schemeCode || '') + ' 审批生成',
      items: items,
      totalWeight: t.totalWeight,
      totalPieces: items.reduce(function (s, i) { return s + Number(i.pieces || 0); }, 0),
      totalSale: t.totalSale, totalCost: 0,
      // 回款状态跟着计划单上选的「回款方式」走（2026-08-30 用户定）：
      //   先款后货 prepay → paid   款已到，不进应收。这也是本字段出现之前的唯一行为，
      //                            老计划单没有 payMode，落到这一支，历史账一个数不变。
      //   先货后款 credit → unpaid 赊出去的货，整笔 totalSale 进应收，
      //                            看板 / 周报 / 库存台账三处的资金占用都会跟着变大。
      // channel 仍是 external：它答的是「卖给谁」（对外销售 vs 对内保供），
      // 跟「钱到没到」是两件事，别再拿 channel 反推回款状态。
      payStatus: planChannel === 'external' ? 'paid' : 'unpaid',   // 对外一律 paid（先款后货）；对内挂 unpaid，口径不变(2026-09-06)
      // 这两项只有计划单里有，提货申请单要印，建单时一并带过来，否则导出时无处可取
      salesManager: String(plan.salesManager || ''),
      salesOpenid: String(plan.salesOpenid || ''),   // 按人隔离：单跟着业务经理账号走（09-09）
      payMode: plan.payMode === 'credit' ? 'credit' : 'prepay',
      photos: [], verified: false, verifyBy: '', verifyTime: null,
      operator: me.name, source: 'plan',
      voided: false, settleStatus: 'none',
      saleInvoiceStatus: 'none',
      wbRequired: true,          // 同 addOrder：新单自带戳，卡口靠它分新老
      planId: id, planCode: plan.schemeCode || '',
      logs: [Object.assign(
        logOf(me, '需用计划批准生成',
          '计划 ' + (plan.schemeCode || '（无编号）') + '　' + (plan.byName || plan.customerName || '') + ' 提交'
          + (note ? '　批注：' + note : '')),
        { sign: '审批：' + me.name })],
      createTime: db.serverDate()
    };
    const r = await db.collection(ORDERS).add({ data: orderData });
    createdId = r._id;
    await db.collection(PLANS).doc(id).update({
      // approvedDate 一直没人写，而待办那头 `p.approvedDate || p.date` 就指着它算压单天数
      data: { orderId: r._id, code: code, saleCode: saleCode, approvedDate: date,
        rows: n.rows, totalWeight: t.totalWeight,
        logs: _.push([logOf(me, '批准计划',
          '生成提货单 ' + code + '　销售单号 ' + saleCode + '　合计 ' + t.totalWeight + ' 吨'
          + (note ? '　批注：' + note : ''))]) }
    });
    try {
      await sendApproveNotice(await planApprovedAudience(plan), {
        result: '已通过', orderCode: code,
        title: (plan.customerName || plan.byName || '需用计划') + ' 待导出',
        page: 'pages/planexport/index'
      });
    } catch (err) { console.error('计划批准通知失败', err); }
    return done({ id: id, pass: true, code: code, saleCode: saleCode, orderId: r._id });
  } catch (err) {
    console.error('计划批准建单失败', err);
    if (createdId) {
      // 提货单已经建出来了，只是回写计划那一步没成。这时候**绝不能**把计划放回待审批：
      // 放回去再批一次，就是同一张计划两张提货单、库存扣两遍，而且第一张没有任何计划
      // 指向它，补车辆信息都补不上，事后没地方能查出来。
      // 尽力把单号补记回计划；补不上就留在已批准状态并把话说明白，交给人工，不要自动重来。
      await db.collection(PLANS).doc(id).update({
        data: {
          orderId: createdId, code: code, saleCode: saleCode,
          reviewNote: (note ? note + '　' : '') + '【系统】提货单已生成，计划回写失败，已补记单号'
        }
      }).catch(function () {});
      return fail('提货单已生成（' + code + '），但计划状态没写回去。请下拉刷新确认，不要重复批准。');
    }
    // 单没建成，才可以放回待审批，不留半截
    await db.collection(PLANS).doc(id).update({ data: { status: 'pending', reviewBy: '', reviewNote: '', reviewTime: null } }).catch(() => {});
    return diagFail('批准失败', err);
  }
}
function beijingToday() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}
// 某个日期往前/往后挪几天，仍按 YYYY-MM-DD 返回
function beijingShift(ymd, n) {
  const t = new Date(String(ymd) + 'T00:00:00.000Z').getTime() + Number(n || 0) * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}

// 库管：核对无误标记已导出（可顺带补车号，写回提货单）
// 乙（每车一单）：待导出把一张多车计划摊成 N 张卡，卡片 _id = 出库单 id。
// 库管在某张卡点「确认导出」时，传来的 id 是「单」不是「计划」——这里按单标记已导出：
// 落本车司机行、把这张单 exported 置真；本计划下所有车都导出了，才把计划整体也置为已导出。
// 把前端按行传来的车/司机四项写进一张出库单（items 逐行 + 单头代表值），不动导出状态。
// markOneOrderExported / actSavePlanTrucks 共用，别各写一份（自检表 3.55）。
function truckUpdOf(ord, e) {
  const pick = x => ({
    truck: String((x && x.truck) || '').trim(),
    driver: String((x && x.driver) || '').trim(),
    driverPhone: String((x && x.driverPhone) || '').trim(),
    driverIdNo: String((x && x.driverIdNo) || '').trim()
  });
  const any = v => v.truck || v.driver || v.driverPhone || v.driverIdNo;
  const rowsIn = Array.isArray(e.rows) ? e.rows : [];
  const head = pick(e);
  const upd = {};
  if (!(rowsIn.length || any(head))) return upd;
  const items = (ord.items || []).map(function (it, i) {
    const d = rowsIn.length ? pick(rowsIn[i]) : head;
    if (!any(d)) return it;
    return Object.assign({}, it, d);
  });
  const first = items.filter(x => x.truck || x.driver)[0] || head;
  upd.items = items;
  if (first.truck) upd.truck = first.truck;
  if (first.driver) upd.driver = first.driver;
  if (first.driverPhone) upd.driverPhone = first.driverPhone;
  if (first.driverIdNo) upd.driverIdNo = first.driverIdNo;
  const plates = [];
  items.forEach(function (x) { if (x.truck && plates.indexOf(x.truck) < 0) plates.push(x.truck); });
  if (plates.length > 1) upd.truck = plates[0] + ' 等 ' + plates.length + ' 车';
  return upd;
}

// 批准后补司机车牌（2026-09-09 第 15 条）：业务经理/库管/运维都可以；写进出库单，导出前库管只核不打。
// id 可以是计划 id（单车计划）也可以是出库单 id（多车摊卡）。已导出/已结算的也允许改（车换了得能回来改）。
async function actSavePlanTrucks(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!(isSales(me) || me.role === 'keeper' || me.role === 'admin')) return fail('司机车牌由业务经理或库管填');
  const id = String(e.id || '');
  if (!id) return fail('缺少标识');
  const cur = await db.collection(PLANS).doc(id).get().catch(() => null);
  const plan = cur && cur.data;
  const orderId = plan ? String(plan.orderId || '') : id;
  if (plan && !orderId) return fail(plan.status === 'approved' ? '该计划尚未生成出库单' : '计划批准后才能补司机');
  const c = await db.collection(ORDERS).doc(orderId).get().catch(() => null);
  const ord = c && c.data;
  if (!ord) return fail('单据不存在，请下拉刷新');
  if (ord.voided === true) return fail('该单据已作废');
  if (ord.mode !== 'out' && ord.mode !== 'direct') return fail('只有出库单能补司机车牌');
  // 业务经理只能补自己名下的单（库管、运维不受限）
  if (me.role === 'sales' && !ownsSales(me, ord) && !(plan && (ownsSales(me, plan) || String(plan._openid || '') === String(me._openid)))) return fail(NOT_YOURS);
  const upd = truckUpdOf(ord, e);
  if (!upd.items) return fail('没有填任何车辆信息');
  const note = upd.items.map(function (x, i) {
    return (i + 1) + '. ' + maskDrv(x);
  }).filter(function (t) { return t.length > 3; }).join('；');
  const prevNote = ((ord.logs || []).filter(function (l) { return l && l.act === '补车辆信息'; }).pop() || {}).note;
  if (note && note !== prevNote) upd.logs = _.push([logOf(me, '补车辆信息', note)]);
  await db.collection(ORDERS).doc(orderId).update({ data: upd });
  return done({ id: id, orderId: orderId });
}

async function markOneOrderExported(me, id, e) {
  const c = await db.collection(ORDERS).doc(id).get().catch(() => null);
  const ord = c && c.data;
  if (!ord) return fail('单据不存在，请下拉刷新');
  if (ord.voided === true) return fail('该单据已作废');
  if (ord.mode !== 'out') return fail('只有出库单要导提货申请单');
  const pick = x => ({
    truck: String((x && x.truck) || '').trim(),
    driver: String((x && x.driver) || '').trim(),
    driverPhone: String((x && x.driverPhone) || '').trim(),
    driverIdNo: String((x && x.driverIdNo) || '').trim()
  });
  const any = v => v.truck || v.driver || v.driverPhone || v.driverIdNo;
  const rowsIn = Array.isArray(e.rows) ? e.rows : [];
  const head = pick(e);
  const upd = {};
  if (rowsIn.length || any(head)) {
    const items = (ord.items || []).map(function (it, i) {
      const d = rowsIn.length ? pick(rowsIn[i]) : head;
      if (!any(d)) return it;
      return Object.assign({}, it, d);
    });
    const first = items.filter(x => x.truck || x.driver)[0] || head;
    // 闻喜库已按车传过凭证、库管已确认或已开结算的单：车牌不许再换（按车核对会对不上）
    const plateChanged = items.some(function (it, i) { return String(it.truck || '') !== String(((ord.items || [])[i] || {}).truck || ''); });
    const hasWx = Array.isArray(ord.wenxiBills) && ord.wenxiBills.length > 0;
    if (plateChanged && (hasWx || ord.wbConfirmed === true || ord.saleSettleStatus === 'settled')) {
      return fail('这张单闻喜库已上传凭证或已确认 / 已结算，车牌不能再换');
    }
    upd.items = items;
    if (first.truck) upd.truck = first.truck;
    if (first.driver) upd.driver = first.driver;
    if (first.driverPhone) upd.driverPhone = first.driverPhone;
    if (first.driverIdNo) upd.driverIdNo = first.driverIdNo;
  }
  const wasExported = ord.exported === true;
  upd.exported = true;
  upd.exportBy = me.name;
  if (!wasExported) {
    upd.exportTime = db.serverDate();
    upd.logs = _.push([logOf(me, '导出提货申请单发库房', '提货单 ' + (ord.code || ''))]);
  }
  await db.collection(ORDERS).doc(id).update({ data: upd });
  // 发给库房的同时通知闻喜库（重复导出不重复推）
  await notifyWenxiExported(me, Object.assign({}, ord, upd));
  // 本计划下所有车都导出了，才把计划整体置为已导出（待导出列表、待办据此收口）
  const planId = String(ord.planId || '');
  if (planId) {
    const pc = await db.collection(PLANS).doc(planId).get().catch(() => null);
    const pl = pc && pc.data;
    const oids = pl && Array.isArray(pl.orderIds) ? pl.orderIds.map(String) : [];
    if (pl && oids.length && pl.exported !== true) {
      const sib = await db.collection(ORDERS).where({ _id: _.in(oids) })
        .field({ exported: true }).limit(100).get().catch(function () { return { data: [] }; });
      const doneCnt = (sib.data || []).filter(function (o) {
        return String(o._id) === id || o.exported === true;
      }).length;
      if (doneCnt >= oids.length) {
        await db.collection(PLANS).doc(planId).update({
          data: { exported: true, exportBy: me.name, exportTime: db.serverDate(),
            logs: _.push([logOf(me, '导出提货申请单发库房', '本计划 ' + oids.length + ' 车提货申请单已全部导出')]) }
        }).catch(function () {});
      }
    }
  }
  return done({ id: id, again: wasExported });
}

async function actMarkPlanExported(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!isKeeper(me)) return fail('提货申请单由库管导出发给库房');
  const id = String(e.id || '');
  if (!id) return fail('缺少计划标识');
  const cur = await db.collection(PLANS).doc(id).get().catch(() => null);
  const plan = cur && cur.data;
  // 乙（每车一单）：待导出摊卡后卡片 _id 是出库单 id，计划查不到就按单处理。
  if (!plan) return await markOneOrderExported(me, id, e);
  if (plan.status !== 'approved') return fail('该计划尚未批准');
  // 司机信息按「行」落：一辆车拉两个规格就是两行同车同司机，两辆车分拉就是两行不同司机。
  // 提货申请单上车号/司机/电话/证件号本来就是逐行列的，挂在单头上表达不了多车。
  // e.rows = [{ truck, driver, driverPhone, driverIdNo }]，下标与计划行一一对应。
  const rowsIn = Array.isArray(e.rows) ? e.rows : [];
  const pick = x => ({
    truck: String((x && x.truck) || '').trim(),
    driver: String((x && x.driver) || '').trim(),
    driverPhone: String((x && x.driverPhone) || '').trim(),
    driverIdNo: String((x && x.driverIdNo) || '').trim()
  });
  // 兼容老调用：只传了单头四项时，等同于「全部行都是这一组」
  const head = pick(e);
  const any = v => v.truck || v.driver || v.driverPhone || v.driverIdNo;

  if (plan.orderId && (rowsIn.length || any(head))) {
    const cur2 = await db.collection(ORDERS).doc(plan.orderId).get().catch(() => null);
    const ord = cur2 && cur2.data;
    if (ord) {
      const items = (ord.items || []).map(function (it, i) {
        const d = rowsIn.length ? pick(rowsIn[i]) : head;
        if (!any(d)) return it;
        return Object.assign({}, it, d);
      });
      // 单头仍存第一行那组：流水列表、单据详情按单显示时要有个代表值
      const first = items.filter(x => x.truck || x.driver)[0] || head;
      const upd = { items: items };
      if (first.truck) upd.truck = first.truck;
      if (first.driver) upd.driver = first.driver;
      if (first.driverPhone) upd.driverPhone = first.driverPhone;
      if (first.driverIdNo) upd.driverIdNo = first.driverIdNo;
      // 多车时单头车号写成「晋A12345 等 2 车」，免得列表上只看见一辆
      const plates = [];
      items.forEach(function (x) { if (x.truck && plates.indexOf(x.truck) < 0) plates.push(x.truck); });
      if (plates.length > 1) upd.truck = plates[0] + ' 等 ' + plates.length + ' 车';
      const note = items.map(function (x, i) {
        return (i + 1) + '. ' + maskDrv(x);
      }).filter(function (t) { return t.length > 3; }).join('；');
      // 这个按钮不拦重复点——车换了、司机填错了都得能回来改。但内容跟上次一模一样就别再记一条，
      // 否则狂点几下，单据详情的操作记录里全是重复行。
      const prevNote = ((ord.logs || []).filter(function (l) {
        return l && l.act === '补车辆信息';
      }).pop() || {}).note;
      const newLogs = [];
      if (note && note !== prevNote) {
        newLogs.push(logOf(me, '补车辆信息', note));
      }
      // 谁导的提货申请单也要留痕，且只在首次导出时记一条，重复点不再累加
      if (plan.exported !== true) {
        newLogs.push(logOf(me, '确认导出提货申请单',
          '计划 ' + (plan.schemeCode || '（无编号）')
          + (plan.reviewBy ? '　' + plan.reviewBy + ' 批准' : '')));
      }
      if (newLogs.length) upd.logs = _.push(newLogs);
      await db.collection(ORDERS).doc(plan.orderId).update({ data: upd }).catch(() => {});
    }
  }
  const pu = { exported: true, exportBy: me.name };
  // 首次导出的时间要留住：再点一次不该把「什么时候导的」改成现在
  if (plan.exported !== true) pu.exportTime = db.serverDate();
  // 时间线只在首次导出时记一笔，重复点不累加
  if (plan.exported !== true) {
    pu.logs = _.push([logOf(me, '导出提货申请单发库房',
      '提货单 ' + (plan.code || '') + (plan.reviewBy ? '　' + plan.reviewBy + ' 批准' : ''))]);
  }
  await db.collection(PLANS).doc(id).update({ data: pu });
  // 单车计划：出库单在 plan.orderId 上，导出即通知闻喜库
  if (plan.orderId) {
    const oc = await db.collection(ORDERS).doc(String(plan.orderId)).get().catch(function () { return null; });
    if (oc && oc.data) {
      if (oc.data.exported !== true) {
        await db.collection(ORDERS).doc(String(plan.orderId)).update({ data: { exported: true, exportBy: me.name, exportTime: db.serverDate() } }).catch(function () {});
      }
      await notifyWenxiExported(me, Object.assign({}, oc.data, { exported: true }));
    }
  }
  return done({ id: id, again: plan.exported === true });
}

// 销项发票打标：出库销售单开票后，库管标记已开票（流水发票状态用）
async function actMarkSaleInvoice(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!isSales(me)) return fail('销项发票由业务经理标记');
  const id = String(e.id || '');
  if (!id) return fail('缺少单据标识');
  const cur = await db.collection(ORDERS).doc(id).get().catch(() => null);
  const o = cur && cur.data;
  if (!o) return fail('单据不存在');
  if (o.voided) return fail('该单据已作废');
  if (o.mode !== 'out' && o.mode !== 'direct') return fail('只有销售单或直发单可以标销项发票');
  if (!salesMayEdit(me, o)) return fail(NOT_YOURS);
  const on = e.on !== false;
  const no = String(e.no || '').trim();
  // 封账单的开票记录跟着闭环：不许取消、不许换成别的票号
  // 传空票号时原来 `(no && …)` 短路成 false，闸门整个失效，票号反被抹掉（2026-09-18 审查）：
  // 封账 + 已开票，票号对不上（含空）一律拒绝
  if (settleFrozen(o) && o.saleInvoiceStatus === 'invoiced' && (!on || no !== String(o.saleInvoiceNo || ''))) return fail(FROZEN_MSG);
  await db.collection(ORDERS).doc(id).update({
    data: {
      saleInvoiceStatus: on ? 'invoiced' : 'none',
      saleInvoiceNo: on ? no : '',
      saleInvoiceDate: on ? beijingToday() : '',
      saleInvoiceTotal: on ? (o.saleInvoiceTotal || 0) : 0,
      logs: _.push([logOf(me, on ? '标记销项已开票' : '取消销项开票标记', String(e.no || '').trim())])
    }
  });
  return done({ id: id, on: on });
}


// 销项待开票：已发货、销项发票还没开的销售提货单。发票导入页按购买方挑单用。
async function actQSaleUninvoiced(me) {
  if (!isActive(me)) return fail('账号未启用');
  if (me.role === 'purchase' || me.role === 'keeper') return fail('销项发票归业务经理');
  const rows = (await getAllOrders(
    { voided: _.neq(true), mode: _.in(['out', 'direct']), saleInvoiceStatus: _.neq('invoiced') }, 'date', 'desc'))
    .filter(function (o) { return !salesScope(me) || ownsSales(me, o); });   // 按人隔离（09-09）
  return done((rows || []).map(function (o) {
    const items = o.items || [];
    let wsum = 0, asum = 0;
    items.forEach(function (i) {
      const w = Number(i.weight || 0);
      wsum += w;
      // 已回填结算价的按结算价，没回填的按出库时的报价——和详情页口径一致
      asum += w * Number(i.salePrice || 0);
    });
    return {
      id: o._id,
      code: o.code || o.ticketNo || o.truck || '单据',
      date: o.date || '',
      party: o.party || '',
      weight: Number(wsum.toFixed(3)),
      amount: Number(asum.toFixed(2))
    };
  }));
}

// 销项发票批量回填：一张票可能覆盖多张提货单（按期汇总开票），所以按 id 数组落。
// 识别只做预填，勾选确认过才走到这里——单张的 markSaleInvoice 仍保留，手工补录用。
async function actMarkSaleInvoiceBatch(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!isSales(me)) return fail('销项发票由业务经理标记');
  const ids = Array.isArray(e.ids) ? e.ids.map(String).filter(Boolean) : [];
  if (!ids.length) return fail('没有选中单据');
  if (ids.length > 60) return fail('一次最多回填 60 张单据，请分批');
  const no = String(e.no || '').trim();
  const date = String(e.date || '').trim() || beijingToday();
  const amt = Math.max(0, Number(e.amount || 0)) || 0;
  let n = 0, same = 0; const skip = [], conflict = [];
  const uniq = ids.filter(function (x, i) { return ids.indexOf(x) === i; });   // 列表里重复的 id 只处理一次
  for (let i = 0; i < uniq.length; i++) {
    const id = uniq[i];
    const cur = await db.collection(ORDERS).doc(id).get().catch(() => null);
    const ord = cur && cur.data;
    if (!ord || ord.voided === true || (ord.mode !== 'out' && ord.mode !== 'direct') || !salesMayEdit(me, ord)) { skip.push(id); continue; }
    // 同一张票重复回填（多点一次、或名单没变又提交一次）：内容一样就跳过，别再记一条日志
    if (ord.saleInvoiceStatus === 'invoiced' && String(ord.saleInvoiceNo || '') === no
        && String(ord.saleInvoiceDate || '') === date) { same++; continue; }
    // 已经回填了别的票号：不静默覆盖（换票请在单据详情先取消再标）
    if (ord.saleInvoiceStatus === 'invoiced' && String(ord.saleInvoiceNo || '') && String(ord.saleInvoiceNo) !== no) { conflict.push(ord.code || id); continue; }
    // 封账单跟单张那条路同口径：已开票就不许再改票号、开票日和票面金额（2026-09-18 审查：这条路原来一道都没有）
    if (settleFrozen(ord) && ord.saleInvoiceStatus === 'invoiced') { conflict.push(ord.code || id); continue; }
    await db.collection(ORDERS).doc(id).update({
      data: {
        saleInvoiceStatus: 'invoiced',
        saleInvoiceNo: no,
        saleInvoiceDate: date,
        // 整张票的价税合计（一票可覆盖多张单，不是本单金额，别按单相加）
        saleInvoiceTotal: amt,
        logs: _.push([logOf(me, '导入回填销项发票', no + (amt ? ('　整票价税合计 ' + amt) : ''))])
      }
    });
    n++;
  }
  return done({ n: n, skipped: skip.length, same: same, conflict: conflict });
}

// ---------- 销售结算：出库时挂的是报价，正式售价定下来后回填并核对 ----------
// 现阶段为人工录入（正式销售单据样本未到，解析器无从编写）。字段与将来一键导入完全一致，
// 导入上线后按同一字段覆盖，本处代码不必返工。
// 首次回填时把出库当时的报价另存 quotePrice，此后无论覆盖多少次，报价这个原始值都还在，
// 「报价 → 结算价」这条比对才追得回来。
// 逐规格回填（2026-08-30 改）：原来只收一个 price，整单所有规格拿它覆盖——
// 一张 Φ12 + Φ14 混装的单在详情页手工填，两个规格被抹成同一个价，
// 而批量那条路（settleSaleBatch）明说「同一张单里 Φ28 和 Φ32 可以不同价」。
// 同一个系统两条路两种口径，必然错账。现在两条路统一收 prices:[{spec,price}]；
// 只传 price 的老调用仍然认，但**多规格单不许只传一个价**，必须逐规格给。
async function actSettleSale(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!isSales(me)) return fail('销售结算价由业务经理回填');
  const id = String(e.id || '');
  if (!id) return fail('缺少单据标识');
  const price = Number(e.price);
  const priceMap = {};
  let nPrice = 0;
  (e.prices || []).forEach(function (x) {
    const sp = String((x && x.spec) || '').trim();
    const v = Number(x && x.price);
    if (!sp || !(v > 0)) return;
    if (v > 100000) return;
    priceMap[sp] = v; nPrice++;
  });
  if (!nPrice) {
    if (!(price > 0)) return fail('结算单价须大于 0');
    if (price > 100000) return fail('结算单价明显异常，请核对后再填');
  }

  try {
    const out = await db.runTransaction(async tx => {
      const cur = await tx.collection(ORDERS).doc(id).get();
      const order = cur && cur.data;
      if (!order) throw { _fail: '单据不存在' };
      if (order.voided) throw { _fail: '该单据已作废' };
      if (order.mode !== 'out' && order.mode !== 'direct') throw { _fail: '只有销售提货单或直发单可以回填结算价' };
      if (!salesMayEdit(me, order)) throw { _fail: NOT_YOURS };
      if (order.saleSettleStatus === 'settled') {
        throw { _fail: settleFrozen(order) ? FROZEN_MSG : '本单结算价已回填过，要改请在单据详情申请修改（负责人批准后重新回填）' };
      }
      const wbMsg = order.mode === 'direct' ? '' : wbBlocked(order);   // 直发没有库房盖章单
      if (wbMsg) throw { _fail: wbMsg };
      const src = order.items || [];
      // 只给了一个价、而单里不止一个规格 → 拦下。宁可让人多填两个框，
      // 也不能把两个规格的钱抹成一个数（抹完之后谁也看不出来错在哪）。
      if (!nPrice) {
        const specs = {};
        src.forEach(function (x) { specs[String(x.spec || '')] = 1; });
        if (Object.keys(specs).length > 1) {
          throw { _fail: '本单有 ' + Object.keys(specs).length + ' 个规格，须逐规格填结算价，不能整单一个价' };
        }
      } else {
        // 逐规格：每一行都得配到价，配不到的整单不落——绝不拿 0 或别的规格的价顶上去
        for (let i = 0; i < src.length; i++) {
          if (!(priceMap[String(src[i].spec || '')] > 0)) {
            throw { _fail: '规格「' + String(src[i].spec || '') + '」没填结算价，本单未回填' };
          }
        }
      }
      const items = src.map(function (it) {
        const w = Number(it.weight || 0);
        const pv = nPrice ? priceMap[String(it.spec || '')] : price;
        const quoted = it.quotePrice !== undefined && it.quotePrice !== null && it.quotePrice !== ''
          ? Number(it.quotePrice)
          : Number(it.salePrice || 0);
        return Object.assign({}, it, {
          quotePrice: quoted,                                   // 出库当时的报价，原样留档
          salePrice: pv,                                        // 结算价，覆盖报价
          saleAmount: Number((w * pv).toFixed(2)),
          priceDiff: Number((pv - quoted).toFixed(2))            // 结算价 − 报价
        });
      });
      const totalSale = Number(items.reduce(function (a, x) { return a + Number(x.saleAmount || 0); }, 0).toFixed(2));
      // 逐行先算到分再相加，跟 totalSale 同一套口径：原来这里整体算一次，
      // 两边差出 1 分，结算价没变也会报出 0.01 的价差，甚至提示「还有钱没收到」（2026-09-18 审查）
      const quotedSale = Number(items.reduce(function (a, x) {
        return a + Number((Number(x.weight || 0) * Number(x.quotePrice || 0)).toFixed(2));
      }, 0).toFixed(2));
      const diffAmount = Number((totalSale - quotedSale).toFixed(2));
      // 单头这个价只作展示：多规格时存加权均价（与 settleSaleBatch 同口径），
      // 真实价在每一行的 salePrice 上，别拿单头这个数去算钱。
      const totW = items.reduce(function (a, x) { return a + Number(x.weight || 0); }, 0);
      const headPrice = nPrice
        ? Number((totW > 0 ? totalSale / totW : 0).toFixed(2))
        : price;
      const priceNote = nPrice
        ? items.map(function (x) { return String(x.spec || '') + ' ' + x.salePrice; }).join('、')
        : (price + ' 元/吨');
      const logs = (order.logs || []).concat([logOf(me, '回填销售结算价',
        '结算价 ' + priceNote + '，较报价合计 ' + (diffAmount >= 0 ? '+' : '') + diffAmount + ' 元'
        + (e.settleNo ? '，结算单号 ' + String(e.settleNo).trim() : ''))]);
      await tx.collection(ORDERS).doc(id).update({
        data: {
          items: items,
          totalSale: totalSale,
          saleQuoteTotal: quotedSale,
          saleDiffAmount: diffAmount,
          saleSettlePrice: headPrice,
          saleSettleNo: String(e.settleNo || '').trim(),
          saleSettleDate: String(e.settleDate || '').trim() || beijingToday(),
          saleSettleBy: 'manual',                                // 将来一键导入写 'import'
          saleSettleStatus: 'settled',
          logs: logs
        }
      });
      // 结算价比报价高、而这单挂着「已回款」——多出来的那部分是**还没收到的钱**。
      // 系统不替人改回款状态（钱到没到只有人知道），但必须提示，否则这笔钱静默消失、
      // 既不进应收也没人追（2026-08-30 补的漏账口）。
      const recvHint = (order.payStatus === 'paid' && diffAmount > 0.005)
        ? Number(diffAmount.toFixed(2)) : 0;
      return { id: id, price: headPrice, totalSale: totalSale, quotedSale: quotedSale,
               diffAmount: diffAmount, recvHint: recvHint };
    });
    return done(out);
  } catch (err) {
    if (err && err._fail) return fail(err._fail);
    console.error('销售结算回填失败', err);
    return diagFail('回填失败', err);
  }
}

// 销售待结算：已发货、结算价还没定下来的销售提货单
async function actQSaleUnsettled(me) {
  if (!isActive(me)) return fail('账号未启用');
  if (me.role === 'purchase' || me.role === 'keeper') return fail('销售结算归业务经理');
  const rows = (await getAllOrders(
    { voided: _.neq(true), todoSealed: _.neq(true), mode: _.in(['out', 'direct']), saleSettleStatus: _.neq('settled') }, 'date', 'desc'))
    .filter(function (o) { return !salesScope(me) || ownsSales(me, o); });   // 按人隔离（09-09）
  return done((rows || []).map(function (o) {
    const items = o.items || [];
    // 报价可能逐行不同，列表上给加权均价，进详情再看分行
    let wsum = 0, asum = 0;
    items.forEach(function (i) {
      const w = Number(i.weight || 0);
      wsum += w;
      asum += w * Number(i.salePrice || 0);
    });
    return {
      id: o._id,
      code: o.code || o.ticketNo || o.truck || '单据',
      date: o.date || '',
      party: o.party || '',
      weight: Number(wsum.toFixed(3)),
      quote: wsum > 0 ? Number((asum / wsum).toFixed(2)) : 0,
      fromPlan: !!o.planId,
      // 逐规格明细：定价单按规格给价，导入页要靠它逐行配价，配不齐的单不许勾
      items: items.map(function (i) {
        return {
          spec: String(i.spec || ''),
          weight: Number(i.weight || 0),
          quote: Number(i.quotePrice !== undefined && i.quotePrice !== null && i.quotePrice !== ''
            ? i.quotePrice : (i.salePrice || 0))
        };
      })
    };
  }));
}

// 销售结算批量回填：一张定价单管一个客户的一批提货单，价按规格逐行取。
// 单价不是一单一个数——同一张单里 Φ28 和 Φ32 可以不同价，所以按 spec 映射落，
// 有一行配不到价就整单跳过，绝不拿 0 顶上去（会把毛利算飞）。
async function actSettleSaleBatch(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!isSales(me)) return fail('销售结算价由业务经理回填');
  const list = Array.isArray(e.orders) ? e.orders : [];
  if (!list.length) return fail('没有选中单据');
  if (list.length > 40) return fail('一次最多回填 40 张单据，请分批');
  const settleNo = String(e.settleNo || '').trim();
  const settleDate = String(e.settleDate || '').trim() || beijingToday();
  const okList = []; const skip = [];
  for (let k = 0; k < list.length; k++) {
    const row = list[k] || {};
    const id = String(row.id || '');
    if (!id) { skip.push('缺单据标识'); continue; }
    const map = {};
    (Array.isArray(row.prices) ? row.prices : []).forEach(function (x) {
      const sp = String((x && x.spec) || '').trim();
      const v = Number((x && x.price) || 0);
      if (sp && v > 0 && v <= 100000) map[sp] = v;
    });
    try {
      const one = await db.runTransaction(async function (tx) {
        const cur = await tx.collection(ORDERS).doc(id).get();
        const order = cur && cur.data;
        if (!order) throw { _fail: '单据不存在' };
        if (order.voided) throw { _fail: '已作废' };
        if (order.mode !== 'out' && order.mode !== 'direct') throw { _fail: '不是销售提货单或直发单' };
        if (!salesMayEdit(me, order)) throw { _fail: '非本人单据' };
        if (order.saleSettleStatus === 'settled') throw { _fail: '已回填过' };
        // 批量回填也走同一道卡口——只在 issueSaleBill 上设卡等于留了两扇后门（直发没有库房盖章单，不卡）
        const wbMsg = order.mode === 'direct' ? '' : wbBlocked(order);
        if (wbMsg) throw { _fail: '库房出库单未上传' };
        const src = order.items || [];
        for (let i = 0; i < src.length; i++) {
          if (!(map[String(src[i].spec || '')] > 0)) throw { _fail: '有规格没配到价' };
        }
        const items = src.map(function (it) {
          const w = Number(it.weight || 0);
          const price = map[String(it.spec || '')];
          const quoted = it.quotePrice !== undefined && it.quotePrice !== null && it.quotePrice !== ''
            ? Number(it.quotePrice) : Number(it.salePrice || 0);
          return Object.assign({}, it, {
            quotePrice: quoted,
            salePrice: price,
            saleAmount: Number((w * price).toFixed(2)),
            priceDiff: Number((price - quoted).toFixed(2))
          });
        });
        const totalSale = Number(items.reduce(function (a, x) { return a + Number(x.saleAmount || 0); }, 0).toFixed(2));
        // 同上：逐行算到分再加（2026-09-18 审查）
        const quotedSale = Number(items.reduce(function (a, x) {
          return a + Number((Number(x.weight || 0) * Number(x.quotePrice || 0)).toFixed(2));
        }, 0).toFixed(2));
        const diffAmount = Number((totalSale - quotedSale).toFixed(2));
        // 一单多价时 saleSettlePrice 存加权均价，只作展示；逐行真价在 items 里
        const wsum = items.reduce(function (a, x) { return a + Number(x.weight || 0); }, 0);
        const avg = wsum > 0 ? Number((totalSale / wsum).toFixed(2)) : 0;
        const logs = (order.logs || []).concat([logOf(me, '导入回填销售结算价',
          '结算价按定价单逐规格取，均价 ' + avg + ' 元/吨，较报价合计 '
          + (diffAmount >= 0 ? '+' : '') + diffAmount + ' 元'
          + (settleNo ? '，定价单号 ' + settleNo : ''))]);
        await tx.collection(ORDERS).doc(id).update({
          data: {
            items: items, totalSale: totalSale, saleQuoteTotal: quotedSale,
            saleDiffAmount: diffAmount, saleSettlePrice: avg,
            saleSettleNo: settleNo, saleSettleDate: settleDate,
            saleSettleBy: 'import', saleSettleStatus: 'settled', logs: logs
          }
        });
        // 结算价比报价高、单子却挂着「已回款」——多出来的是还没收到的钱，得提示（同 settleSale）
        return { id: id, code: order.code || '', totalSale: totalSale, diffAmount: diffAmount,
                 recvHint: (order.payStatus === 'paid' && diffAmount > 0.005) ? Number(diffAmount.toFixed(2)) : 0 };
      });
      okList.push(one);
    } catch (err) {
      skip.push((row.code || id) + '：' + ((err && err._fail) || '回填失败'));
    }
  }
  const recvRows = okList.filter(function (x) { return x.recvHint > 0; });
  return done({
    n: okList.length,
    totalSale: Number(okList.reduce(function (a, x) { return a + x.totalSale; }, 0).toFixed(2)),
    diffAmount: Number(okList.reduce(function (a, x) { return a + x.diffAmount; }, 0).toFixed(2)),
    // 这几张单结算价比报价高、却记着已回款：多出来的钱还没收，让人去核一遍回款状态
    recvHint: Number(recvRows.reduce(function (a, x) { return a + x.recvHint; }, 0).toFixed(2)),
    recvCodes: recvRows.map(function (x) { return x.code; }).filter(Boolean),
    skipped: skip
  });
}

// ---------- 开销售结算单：导出即结算（2026-08-30 用户定）----------
// 我方开出这张单就是**正式结算**，不再等客户签回来回填。所以开单这一步要把账定死：
//   · 单价写进每一行，销售额随之定案，从此不是暂估；
//   · 吨数允许在开单时订正（钢材按整捆发，计划 27 吨实发 26.030 是常事），
//     **订正同时改出库单**——库存结存、出库成本、毛利全部跟着重算。
//     账单必须一致：账上 27 吨、客户按 26.03 吨付钱，那 1 吨就成了糊涂账。
//   · 吨数每改一行都写进单据日志，改了什么、从多少到多少，谁都翻得到。
// 开过一次之后要再改，得由负责人先撤销销售结算（unsettleSale），跟采购侧同一道闸。
// 「开单/回填结算价之前必须先有库房盖章出库单」这道卡口，三条销售结算的路共用这一份判定：
//   issueSaleBill（计划单待导出页开单）、settleSale（单据详情手工回填）、settleSaleBatch（定价单批量回填）
// 一开始只写在 issueSaleBill 上，另两条完全绕过去（2026-08-30 巡检抓到）——
// 业务经理走「定价单导入」就能按客户报的预估吨数把账定死，之后库管再传盖章单会被
// 「已开单不能改吨数」拒掉，实发数永远进不来，只能领导撤销重来。
// 判据是单据自己带的 wbRequired 戳，不是日期；老单没有戳，天然放行。
// 2026-09-02 又栽了一次同样的坑：按车留口子（wbAllDone）只改在 issueSaleBill 上，
// 这里还是「单头有一张就放行」——三车单传一辆，详情页回填 / 定价单批量结算照样能定案。
// 现在这一个函数就是唯一的判定，三条路只准调它，别再各写各的。
function wbBlocked(order) {
  if (order.wbRequired !== true) return '';
  if (!wbAllDone(order)) {
    const miss = wbMissing(order);
    return '库房出库单还没齐，不能定销售结算价。'
      + (miss.length ? '还差 ' + miss.join('、') + ' 这 ' + miss.length + ' 辆车的盖章单。' : '')
      + '等库管传上来、核定实发吨数之后再来。';
  }
  // 2026-09-06 库管确认闸：传齐后还要库管确认无误才放行。老单（wxStatus 已是 done）开绿灯，不回头卡。
  if (order.wbConfirmed !== true && order.wxStatus !== 'done') {
    return '库房出库单已传齐，等库管确认无误后再开结算。';
  }
  return '';
}

// 盖章出库单给的是「一个规格一个总吨数」，而单据 items 里同一个规格**可能有好几行**——
// 钢材按捆发货，两捆不同炉号就是两行；一张计划分两批到货、牌号不同也是两行。
// 直接 items.map(it => map[it.spec]) 会给每一行都贴上同一个总数，两行就翻倍：
// 实测计划两行各 13 吨、盖章单实发 25.480，落库变成 50.96 吨、销售额翻一倍，
// 库存结存、毛利、应收全跟着错，而且没有任何地方会报警（2026-08-30 巡检抓到）。
//
// 正确做法：按该规格**原有各行的吨数比例**把总数分摊回去。总数一定准，
// 行与行之间的分配沿用原单的比例；原吨数全是 0 时平均分。
// 舍入的零头补在最后一行，保证逐行加起来分毫不差等于盖章单上的数。
function spreadBySpec(src, totals, key) {
  const base = {}, cnt = {}, seen = {};
  src.forEach(function (it) {
    const sp = String(it.spec || '');
    base[sp] = (base[sp] || 0) + Number(it[key] || 0);
    cnt[sp] = (cnt[sp] || 0) + 1;
  });
  const out = [];
  const acc = {};
  src.forEach(function (it, i) {
    const sp = String(it.spec || '');
    const total = Number(totals[sp] || 0);
    seen[sp] = (seen[sp] || 0) + 1;
    let v;
    if (seen[sp] === cnt[sp]) {
      // 这个规格的最后一行：拿总数减掉前面几行，零头全落在这里
      v = Number((total - (acc[sp] || 0)).toFixed(3));
    } else {
      const share = base[sp] > 0 ? Number(it[key] || 0) / base[sp] : 1 / cnt[sp];
      v = Number((total * share).toFixed(3));
      acc[sp] = Number(((acc[sp] || 0) + v).toFixed(3));
    }
    out.push(v);
  });
  return out;
}

// 把盖章单的实发折回 items（多车按车分摊、同规格多行按原比例，见 spreadBySpec）。
// 原来这段逻辑埋在 actUploadWarehouseBill 的多车 nowDone 分支里；2026-09-16 把闻喜库照片
// 直接当出库单之后，闻喜库那条路也要同一套折算——抽出来共用，别写第二份口径漂移。
// bills = warehouseBills（每条带 truck + rows[{spec,weight,pieces}]）。
function foldActualIntoItems(order, bills) {
  const src = order.items || [];
  const hasRowTrucks = src.some(function (it) { return it && wbPlates(it.truck).length; });
  const byTruck = {};
  (bills || []).forEach(function (b) {
    const key = wbKeys(b && b.truck)[0] || '';
    ((b && b.rows) || []).forEach(function (r) {
      const k = hasRowTrucks ? key : '';
      byTruck[k] = byTruck[k] || { w: {}, p: {} };
      const sp = String(r.spec || '');
      byTruck[k].w[sp] = Number((Number(byTruck[k].w[sp] || 0) + Number(r.weight || 0)).toFixed(3));
      byTruck[k].p[sp] = Number(byTruck[k].p[sp] || 0) + Number(r.pieces || 0);
    });
  });
  const groups = {};
  src.forEach(function (it, i) {
    const k = hasRowTrucks ? (wbKeys(it && it.truck)[0] || '') : '';
    (groups[k] = groups[k] || []).push(i);
  });
  const wFix = [];
  const nextItems = src.map(function (it) { return Object.assign({}, it); });
  Object.keys(groups).forEach(function (k) {
    const tot = byTruck[k]; if (!tot) return;
    const sub = groups[k].map(function (i) { return src[i]; });
    const wEach = spreadBySpec(sub, tot.w, 'weight');
    const pEach = spreadBySpec(sub, tot.p, 'pieces');
    groups[k].forEach(function (i, j) {
      const it = nextItems[i];
      if (tot.w[String(it.spec || '')] === undefined) return;   // 这车没这个规格，不动
      const oldW = Number(it.weight || 0), nw = wEach[j];
      // 第一次折实发时把计划数留底：重传、核对都要拿计划比，不能拿折过的数比
      if (it.planWeight === undefined) it.planWeight = oldW;
      if (it.planPieces === undefined) it.planPieces = Number(it.pieces || 0);
      if (Math.abs(nw - oldW) > 0.0005) {
        wFix.push((k ? k + ' ' : '') + String(it.spec || '') + ' ' + oldW.toFixed(3) + '→' + nw.toFixed(3));
      }
      it.weight = nw;
      if (tot.p[String(it.spec || '')] > 0) it.pieces = Math.round(pEach[j]);
      const pr = Number(it.salePrice || 0);
      if (pr > 0) it.saleAmount = Number((nw * pr).toFixed(2));
    });
  });
  const totalWeight = Number(nextItems.reduce(function (a, x) { return a + Number(x.weight || 0); }, 0).toFixed(3));
  const totalPieces = nextItems.reduce(function (a, x) { return a + (Number(x.pieces) || 0); }, 0);
  const totalSale = Number(nextItems.reduce(function (a, x) { return a + Number(x.saleAmount || 0); }, 0).toFixed(2));
  return { items: nextItems, totalWeight: totalWeight, totalPieces: totalPieces, totalSale: totalSale, wFix: wFix };
}

// ---------- 库房盖章出库单：实发吨数的唯一凭证（2026-08-30 用户定）----------
//
// 链条是这样的：业务经理导入客户计划 → 领导批 → 库管导提货单发库房 → 库房发货 →
// **库管把盖章出库单传上来** → 业务经理才能开销售结算单给客户。
//
// 为什么这一步非有不可：计划吨数是客户报的预估，实发多少只有库房那张盖章的纸算数。
// 以前订正吨数是开单时顺手填，等于让收钱的人自己改要收钱的吨数；现在依据是纸，
// 业务经理开单时看到的吨数已经核过，他改不动。
//
// 识别只做预填：OCR 认出来的原值存 ocr 留档，库管核对后的值存 rows，两者不一样就记进日志。

// ---------- 库房盖章出库单：按车留口子（2026-09-02 用户定） ----------
//
// 用户原话：**「我只传了一车的盖章单子，但是上传入口已经关闭了。你要记住几车就留几个口子，
// 才能形成闭环。」**
//
// 老结构是单头一个 `warehouseBill` 对象，传一次就把口子占满了：一单三车，
// 第二、三辆的盖章单**永远传不上来**，归档目录里也就永远只有一张。
// 自动核账那头报「SJTH-202609-001 共 3 车，缺 晋L52480、晋LC1554」——
// 那不是库管懒，是系统没给他地方传。
//
// 新结构：`order.warehouseBills = [ {truck, files, billNo, ...}, ... ]`，**按车牌一条**，
// 同一辆车重传就替换那一条（不新增，也不追加成两条）。
// `order.warehouseBill` 仍写最近这一条，**只为兼容**：导出、凭证打包、老页面都读它，
// 一次改光风险太大。新逻辑一律走 `wbBillsOf()` / `wbMissing()`。
//
// 一单几辆车，以**行级车牌**为准（items[].truck，markPlanExported 按行落的）；
// 行上没有就退回单头 truck，单头写着「晋A12345 等 2 车」时把车牌正则提出来。
// 提不出任何车牌的老单，当成一辆车，行为跟以前完全一样。
// 省份 + 发牌字母 + 5 位（普通）/ 6 位（新能源），或 4 位 + 挂（挂车）；中间允许空格，字母大小写都认
const WB_PLATE_RE = /[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼]\s*[A-Z](?:\s*[A-Z0-9]){4}(?:\s*挂|\s*[A-Z0-9][A-Z0-9]?)/g;

function wbPlates(s) {
  const out = [];
  let m;
  WB_PLATE_RE.lastIndex = 0;
  while ((m = WB_PLATE_RE.exec(String(s || '').toUpperCase())) !== null) {
    const p = m[0].replace(/\s+/g, '');
    if (out.indexOf(p) < 0) out.push(p);
  }
  return out;
}

// 这张单一共几辆车。**单内去重，绝不跨单去重**（跨单去重会把两趟货算成一趟）。
//
// 单头车号可能写成「晋M05377D 等 2 车」——这种写法里只有一个真车牌，另一辆的号
// 压根没记下来。**不能因为提不出第二个车牌就认成一辆车**：2026-09-02 自查时实测，
// 老单只传一张盖章单就被判成「齐了」，闭环在这类单上等于没有。
// 提不出的那几辆用占位符顶上，数量以「等 N 车」里的 N 为准，缺就是缺。
function wbTrucksOf(order) {
  const out = [];
  (order.items || []).forEach(function (it) {
    wbPlates(it && it.truck).forEach(function (p) { if (out.indexOf(p) < 0) out.push(p); });
  });
  const head = String(order.truck || '');
  wbPlates(head).forEach(function (p) { if (out.indexOf(p) < 0) out.push(p); });
  // 「等 N 车」声明的车数比认得出的车牌多，差几辆就补几个占位
  const m = /等\s*(\d+)\s*车/.exec(head);
  const n = m ? Number(m[1]) : 0;
  for (let i = out.length; i < n; i++) out.push('第 ' + (i + 1) + ' 辆（车号未记）');
  return out;
}

// 已经传上来的那几条（新老结构都认）
function wbBillsOf(order) {
  const arr = Array.isArray(order.warehouseBills) ? order.warehouseBills.slice() : [];
  if (arr.length) return arr;
  const w = order.warehouseBill;
  // 老单只有单头那一份：把它当成「第一辆车的」，别丢
  if (w && w.at) return [Object.assign({}, w, { truck: String(w.truck || order.truck || '') })];
  return [];
}

// 一条盖章单占的是哪个口子。车牌能提出来就按车牌；提不出来（比如占位的
// 「第 2 辆（车号未记）」）就按原文当键——只按 wbPlates 认的话，占位那辆
// 传上来了也永远算不进「已传」，会一直显示还差一辆。
function wbKeys(s) {
  const ps = wbPlates(s);
  if (ps.length) return ps;
  const t = String(s || '').trim();
  return t ? [t] : [];
}

// 还差哪几辆车的盖章单。返回空数组 = 齐了 = 闭环成立。
function wbMissing(order) {
  const want = wbTrucksOf(order);
  const got = {};
  wbBillsOf(order).forEach(function (b) {
    wbKeys(b && b.truck).forEach(function (p) { got[p] = 1; });
  });
  if (!want.length) {
    // 一辆车都认不出来的老单：有一份就算齐
    return wbBillsOf(order).length ? [] : ['（车号未知）'];
  }
  return want.filter(function (p) { return !got[p]; });
}

// 卡口用：这张单的盖章单齐没齐。三条结算路和待办链共用这一份，别各写各的。
function wbAllDone(order) {
  const bills = wbBillsOf(order).filter(function (b) { return b && b.at && (b.rows || []).length; });
  if (!bills.length) return false;
  return wbMissing(order).length === 0;
}

// ---------- 闻喜库（wenxi）：提货任务与凭证上传（2026-09-05） ----------
//
// 链路：库管点「导出提货申请单发库房」→ 单据打 wxStatus:'pending' 并推送给全部在职闻喜库账号
//       → 闻喜库按车上传四组照片（盖章提货单 bill / 章面 stamp / 车头 head / 车尾 tail）
//       → 本单所有车都传齐 → wxStatus:'done'，推送给库管。
// 闻喜库的上传**只存档、只通知，不改吨数**——实发吨数仍由库管在「上传库房盖章出库单」那一步核定，
// 那道卡口（wbBlocked）一个字不动。库管在待导出卡片上能看到闻喜库传来的照片（actQPlans 带 wxBills）。
// 库管的提醒：库管 + 运维。马超 2026-09-17：库管由他本人兼（只有一个微信号，已注册成运维），
// 服务端 isKeeper 早就放行运维，但提醒只发 role=keeper，库管这几步的提醒就没人收。
async function keeperAudience() {
  const a = await activeUsersOfRole('keeper'), b = await activeUsersOfRole('admin');
  const seen = {};
  return a.concat(b).filter(function (u) { if (seen[u.openid]) return false; seen[u.openid] = 1; return true; });
}
async function activeUsersOfRole(role) {
  const r = await db.collection(USERS).where({ role: role, status: 'active' }).limit(100).get()
    .catch(function () { return { data: [] }; });
  return (r.data || []).map(function (u) {
    return { openid: u.uid || u._openid, name: u.name || '' };
  }).filter(function (u) { return !!u.openid; });
}

// 出库单上「这辆车」的行：行上写了车牌的按车牌取；单车单（行上没车牌）整单都算它的
function wxTruckRows(order, truck) {
  const items = order.items || [];
  const mine = items.filter(function (it) { return wbPlates(it && it.truck).indexOf(truck) >= 0; });
  // 按规格合并（同车同规格两行时，闻喜库按盖章单只填一个数）；计划数用第一次折算前留下的原值，
  // 否则同一车重传时会拿已经按实发折过的 items 当计划（件数 0 的行折成 0 吨后就再也回不来）
  const out = [], at = {};
  (mine.length ? mine : items).forEach(function (it) {
    const sp = String(it.spec || '');
    const pc = Number(it.planPieces !== undefined ? it.planPieces : (it.pieces || 0));
    const w = Number(it.planWeight !== undefined ? it.planWeight : (it.weight || 0));
    if (at[sp] !== undefined) {
      const r = out[at[sp]];
      r.pieces += pc; r.weight = Number((r.weight + w).toFixed(3));
      return;
    }
    at[sp] = out.length;
    out.push({
      spec: sp, grade: String(it.grade || ''),
      pieces: pc, weight: Number(w.toFixed(3)),
      driver: String(it.driver || order.driver || ''), driverPhone: String(it.driverPhone || order.driverPhone || '')
    });
  });
  return out;
}

// 单据 → 闻喜库看到的任务。**不带任何价格字段**（对外材料不带价，08-31 用户定）。
function wxTaskOf(order) {
  const trucks = wbTrucksOf(order);
  const list = trucks.length ? trucks : [String(order.truck || '（车号未记）')];
  const bills = Array.isArray(order.wenxiBills) ? order.wenxiBills : [];
  return {
    _id: String(order._id), code: String(order.code || ''), party: String(order.party || ''),
    projectName: String(order.projectName || ''), projectAddress: String(order.projectAddress || ''),
    date: String(order.date || ''), exportTime: order.exportTime || null,
    wxStatus: String(order.wxStatus || 'pending'),
    locked: order.saleSettleStatus === 'settled' || order.wbConfirmed === true,   // 库管确认/已结算后闻喜库不能再改凭证（09-09）
    trucks: list.map(function (t) {
      const b = bills.filter(function (x) { return x && x.truck === t; })[0] || null;
      // 重传申请（2026-09-18 规格②）：库管确认之后照片就锁了，闻喜库要重拍只能申请。
      // 三种状态都挂在这辆车上：待库管处理 / 库管不同意（带原因）/ 库管已撤销确认（带要求重拍哪组）。
      const rt = (Array.isArray(order.retakes) ? order.retakes : []).filter(function (x) { return x && x.truck === t; }).pop() || null;
      return { truck: t, rows: wxTruckRows(order, t), done: !!b, mismatch: b ? !!b.mismatch : false,
               bill: b ? b.bill : [], stamp: b ? b.stamp : [], head: b ? b.head : [], tail: b ? b.tail : [],
               by: b ? b.by : '', at: b ? b.at : null,
               retake: rt ? { status: rt.status, reason: rt.reason || '', note: rt.note || '', at: rt.at } : null };
    })
  };
}

// 导出提货申请单那一刻调：打 pending、推送闻喜库。重复导出（again）不重复推。
async function notifyWenxiExported(me, order) {
  // 只在还没进入闻喜库流程（空）或本来就待上传时置 pending；已传齐待确认 / 待复核 / 已完成的，重复导出不回退、不重推
  if (!order || (order.wxStatus && order.wxStatus !== 'pending')) return;
  try {
    await db.collection(ORDERS).doc(String(order._id)).update({ data: { wxStatus: 'pending' } });
  } catch (err) { console.error('置 wxStatus 失败', err && err.message); }
  if (order.wxStatus === 'pending') return;   // 已经通知过
  try {
    const who = await activeUsersOfRole('wenxi');
    await sendApproveNotice(who, {
      orderCode: order.code, result: '待上传',
      title: ((order.party || '') + ' 请传出库单照片').slice(0, 20), page: 'pages/wxtask/index'
    });
  } catch (err) { console.error('闻喜库推送失败', err && err.message); }
}

// 闻喜库看库存（2026-09-09 马超加：装车时看每个规格还剩多少）。只给物理结存吨数和折算件数，不带任何价格。
async function actQWenxiStock(me) {
  if (!isActive(me)) return fail('账号未启用');
  if (me.role !== 'wenxi' && me.role !== 'admin' && me.role !== 'keeper') return fail('仅闻喜库/库管可查看');
  const left = await stockLeftBySpec();
  const out = Object.keys(left).map(function (spec) {
    const w = Number(left[spec] || 0);
    // 结存是一堆车凑出来的，几乎不会正好是整件倍数，piecesOfTons 的 50 公斤容差在这儿一律返回 0，
    // 闻喜库看到的永远是「76.050 吨 / 0 件」（2026-09-18 审查）。这里是给装车估个数，按理重四舍五入即可。
    return { spec: spec, weight: Number(w.toFixed(3)), pieces: piecesOfTons(spec, w) || approxPieces(spec, w) };
  }).filter(function (x) { return Math.abs(x.weight) >= 0.0005; })
    .sort(function (a, b) { return a.spec < b.spec ? -1 : 1; });
  return done(out);
}

async function actQWenxiTasks(me) {
  if (!isActive(me)) return fail('账号未启用');
  if (me.role !== 'wenxi' && me.role !== 'admin') return fail('仅闻喜库可查看提货任务');
  const r = await db.collection(ORDERS)
    // 2026-09-11 审计抓到：传齐后 actUploadWenxiBill 把状态写成 kconfirm（等库管确认）/ recheck（件数不符），
    // 原来只查 pending/done，传完最后一辆车任务就从两个页签里一起消失，也补传不了。四种都要查。
    .where({ voided: _.neq(true), mode: 'out', exported: true, wxStatus: _.in(['pending', 'kconfirm', 'recheck', 'done']) })
    .orderBy('exportTime', 'desc').limit(100).get().catch(function () { return { data: [] }; });
  // 按人隔离（09-09 第 20 条）：待传的任务库房是一个库、全看；已完成的只看本账号传过的
  const mine = (r.data || []).filter(function (o) {
    if (o.wxStatus !== 'done' || me.role === 'admin') return true;
    return (Array.isArray(o.wenxiBills) ? o.wenxiBills : []).some(function (b) { return b && b.by === me.name; });
  });
  return done(mine.map(wxTaskOf));
}

// 闻喜库能看到哪些单：只有已导出的出库单（与 ai/index.js 的同名判定逐字一致）
function wenxiMay(o) { return !!o && o.mode === 'out' && o.exported === true && o.voided !== true; }

// ═══ 凭证重传（2026-09-18 规格②）═══════════════════════════════════
// 库管一确认，这车的照片就锁了。可照片糊了、拍错车了这种事照样会发生——
// 原来只能找人去后台改，现在给一条明路：闻喜库申请 → 库管撤销确认 → 车解锁重传。
// 库管不同意也要说清为什么，那句话原样回给闻喜库（口径：告诉人「不行」就要说清该怎么办）。
async function actApplyRetake(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (me.role !== 'wenxi' && me.role !== 'admin') return fail('凭证重传由闻喜库申请');
  const id = String(e.id || ''), truck = String(e.truck || '').trim();
  const reason = String(e.reason || '').trim();
  if (!id || !truck) return fail('缺少单据或车号');
  if (reason.length < 2) return fail('请写一句为什么要重传');
  const c = await db.collection(ORDERS).doc(id).get().catch(function () { return null; });
  const o = c && c.data;
  if (!o) return fail('单据不存在');
  if (o.voided) return fail('该单据已作废');
  if (!wenxiMay(o)) return fail('单据不存在');
  if (o.saleSettleStatus === 'settled') return fail('这单已开销售结算单，凭证要改请联系业务经理先撤销结算');
  if (o.wbConfirmed !== true) return fail('这车凭证还没锁，直接在上传里补传或更换就行');
  const had = (Array.isArray(o.retakes) ? o.retakes : []).filter(function (x) { return x && x.truck === truck && x.status === 'pending'; });
  if (had.length) return fail('这车已经提过重传申请，等库管处理');
  await db.collection(ORDERS).doc(id).update({ data: {
    retakes: _.push([{ truck: truck, reason: reason, status: 'pending', by: me.name, at: new Date() }]),
    logs: _.push([logOf(me, '申请重传凭证', truck + '：' + reason)])
  } });
  try {
    const ks = await activeUsersOfRole('keeper');
    await sendApproveNotice(ks, { orderCode: o.code, result: '待处理',
      title: (truck + ' 申请重传凭证').slice(0, 20), page: 'pages/planexport/index' });
  } catch (err) { console.error('重传申请推送失败', err && err.message); }
  return done({ id: id, truck: truck });
}

// 闻喜库撤回自己提的重传申请
async function actCancelRetake(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (me.role !== 'wenxi' && me.role !== 'admin') return fail('无权操作');
  const id = String(e.id || ''), truck = String(e.truck || '').trim();
  const c = await db.collection(ORDERS).doc(id).get().catch(function () { return null; });
  const o = c && c.data;
  if (!o || !wenxiMay(o)) return fail('单据不存在');
  const list = (Array.isArray(o.retakes) ? o.retakes : []).map(function (x) {
    return (x && x.truck === truck && x.status === 'pending') ? Object.assign({}, x, { status: 'canceled', at: new Date() }) : x;
  });
  await db.collection(ORDERS).doc(id).update({ data: { retakes: list,
    logs: _.push([logOf(me, '撤回重传申请', truck)]) } });
  return done({ id: id, truck: truck });
}

// 库管：撤销确认（＝同意重传，车解锁）/ 不同意（说明原因，原样回给闻喜库）
async function actReviewRetake(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!(me.role === 'keeper' || me.role === 'admin')) return fail('只有库管可以撤销确认');
  const id = String(e.id || ''), truck = String(e.truck || '').trim();
  const agree = e.agree !== false;
  const note = String(e.note || '').trim();
  if (!id) return fail('缺少单据标识');
  if (!agree && note.length < 2) return fail('不同意也要说一句为什么，闻喜库会看到');
  const c = await db.collection(ORDERS).doc(id).get().catch(function () { return null; });
  const o = c && c.data;
  if (!o) return fail('单据不存在');
  if (o.voided) return fail('该单据已作废');
  // 顺序倒不过来：已开销售结算单的，先撤结算再谈解锁（否则金额已经定案，照片一换数就对不上）
  if (o.saleSettleStatus === 'settled') return fail('本单已开销售结算单，要解锁请先撤销结算');
  const list = (Array.isArray(o.retakes) ? o.retakes : []).map(function (x) {
    return (x && (!truck || x.truck === truck) && x.status === 'pending')
      ? Object.assign({}, x, { status: agree ? 'agreed' : 'refused', note: note, by2: me.name, at2: new Date() }) : x;
  });
  const data = { retakes: list, logs: _.push([logOf(me, agree ? '撤销确认（同意重传）' : '不同意重传', (truck ? truck + '：' : '') + note)]) };
  if (agree) {
    // 解锁：确认状态退回，闻喜库那边回到「补传 / 更换」；实发吨数不动——
    // 换的是照片，数要改仍然走改单申请（口径见 DESIGN-SYSTEM §12.y）。
    data.wbConfirmed = false;
    data.wbConfirmBy = '';
    data.wbConfirmTime = null;
    data.wxStatus = 'kconfirm';
  }
  await db.collection(ORDERS).doc(id).update({ data: data });
  return done({ id: id, truck: truck, agreed: agree });
}

// 按车上传四组照片。四组缺一不可（用户 09-05 定：盖章提货单、盖章图片、车头、车尾）。
async function actUploadWenxiBill(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (me.role !== 'wenxi' && me.role !== 'admin') return fail('仅闻喜库可上传提货凭证');
  const id = String(e.id || '');
  if (!id) return fail('缺少单据标识');
  const truck = wbPlates(e.truck).join('') || String(e.truck || '').trim();
  const pick = function (k) {
    return (Array.isArray(e[k]) ? e[k] : []).map(function (x) { return String(x || '').trim(); }).filter(Boolean);
  };
  const g = { bill: pick('bill'), stamp: pick('stamp'), head: pick('head'), tail: pick('tail') };
  const LABEL = { bill: '盖章提货单', stamp: '盖章图片', head: '车头照片', tail: '车尾照片' };
  const miss = Object.keys(g).filter(function (k) { return !g[k].length; }).map(function (k) { return LABEL[k]; });
  if (miss.length) return fail('还缺：' + miss.join('、'));

  // 事务：两个闻喜库账号同时传同一单的不同车时，wenxiBills / warehouseBills 整组读改写不能互相盖掉（09-17 审查 S14）
  let T;
  try {
    T = await db.runTransaction(async tx => {
    const cur = await tx.collection(ORDERS).doc(id).get();
    const order = cur && cur.data;
    if (!order) throw { _fail: '单据不存在' };
    if (order.voided) throw { _fail: '该单据已作废' };
    if (order.mode !== 'out' || order.exported !== true) throw { _fail: '该单据尚未发给库房' };
    // 闻喜库可以补传/更换/删照片（第 6 条本就支持：同车重传整组替换），但库管确认无误或已开结算之后就锁死——
    // 那时实发数已经进了账（09-09）。要改走库管撤销确认/负责人撤销结算那条正路。
    if (order.saleSettleStatus === 'settled') throw { _fail: '本单已开销售结算单，凭证不能再改' };
    if (order.wbConfirmed === true) throw { _fail: '库管已确认无误，凭证不能再改；确需更换请联系库管' };
    const trucks = wbTrucksOf(order);
    const list = trucks.length ? trucks : [String(order.truck || '（车号未记）')];
    const myTruck = truck || (list.length === 1 ? list[0] : '');
    if (!myTruck) throw { _fail: '这张单有 ' + list.length + ' 辆车（' + list.join('、') + '），请说明是哪辆车的' };
    if (list.indexOf(myTruck) < 0) throw { _fail: '车号「' + myTruck + '」不在这张单上。本单的车是：' + list.join('、') };

    // 本车计划行（规格 / 计划件数 / 计划吨数）——用来比对实发件数、并按件重算实发吨数
    const planRows = wxTruckRows(order, myTruck);
    const planBySpec = {};
    planRows.forEach(function (r) { planBySpec[r.spec] = r; });
    // 实发件数：闻喜库按盖章出库单每规格填（他不碰吨数）。吨数系统按 计划件重(计划吨÷计划件) × 实发件数 自动算
    const actBySpec = {};
    (Array.isArray(e.pieces) ? e.pieces : []).forEach(function (r) {
      const sp = String((r && r.spec) || '').trim();
      const pc = Math.round(Number(r && r.pieces));
      // 同规格多行（老前端按行报）累加，不是后一行盖前一行
      if (sp && pc >= 0) actBySpec[sp] = (actBySpec[sp] || 0) + pc;
    });
    const noPc = planRows.filter(function (r) { return actBySpec[r.spec] === undefined; }).map(function (r) { return r.spec; });
    if (noPc.length) throw { _fail: '以下规格未填实发件数：' + noPc.join('、') + '（缺捆也要明确填 0）' };
    const stray = Object.keys(actBySpec).filter(function (sp) { return !planBySpec[sp]; });
    if (stray.length) throw { _fail: '本车计划里没有 ' + stray.join('、') + '，不该填' };

    // 算实发吨数 + 比对件数
    const actRows = [];
    const diffs = [];
    planRows.forEach(function (r) {
      const planPc = Number(r.pieces || 0);
      const planW = Number(r.weight || 0);
      const pc = actBySpec[r.spec];
      // 计划没有件数（盘螺/高线按吨走）：件数不作数，实发吨数按计划吨数，库管确认时可改
      if (!(planPc > 0)) { actRows.push({ spec: r.spec, pieces: 0, weight: Number(planW.toFixed(3)) }); return; }
      const w = Number((pc * (planW / planPc)).toFixed(3));
      actRows.push({ spec: r.spec, pieces: pc, weight: w });
      if (pc !== planPc) diffs.push(r.spec + ' 计划 ' + planPc + ' 件→实发 ' + pc + ' 件');
    });
    const truckMismatch = diffs.length > 0;

    // 存证：4 组照片 + 实发件数/吨数 + 是否与计划不符，按车一条（同车重传替换本车那条）
    const rec = { truck: myTruck, bill: g.bill, stamp: g.stamp, head: g.head, tail: g.tail,
                  rows: actRows, mismatch: truckMismatch,
                  by: me.name || '', at: new Date() };
    const wbills = (Array.isArray(order.wenxiBills) ? order.wenxiBills : [])
      .filter(function (b) { return b && b.truck !== myTruck; }).concat([rec]);
    const doneTrucks = wbills.map(function (b) { return b.truck; });
    const allDone = list.every(function (t) { return doneTrucks.indexOf(t) >= 0; });
    const anyMismatch = wbills.some(function (b) { return b && b.mismatch; });

    const upd = { wenxiBills: wbills };

    // 闻喜库的照片 + 实发件数**直接当库房盖章出库单**（2026-09-16 马超定：「闻喜库照片自动当出库单，
    // 库管只确认」）。原来只有「件数与计划一致」才写卡口，不一致就落 recheck、逼库管再走一遍
    // 「上传盖章出库单」——而实发对不上计划本是常态，等于每单库管都要再导一次。现在一律写卡口，
    // 实发吨数按 计划件重×实发件数 折进 items；与计划不符只作标记（mismatch），提醒库管确认时核一眼，
    // 需要微调实发在「确认」那一步改（keeperConfirmBill 收 rows），不再走重复上传。
    const wb = {
      files: g.bill.concat(g.stamp, g.head, g.tail),
      billNo: '', truck: myTruck, driver: '',
      rows: actRows.map(function (r) { return { spec: r.spec, weight: r.weight, pieces: r.pieces }; }),
      mismatch: truckMismatch, fromWenxi: true, by: me.name, byRole: me.role, at: new Date()
    };
    const hb = wbBillsOf(order).filter(function (b) { return !(b && String(b.truck || '') === myTruck); });
    hb.push(wb);
    upd.warehouseBill = wb;
    upd.warehouseBills = hb;

    // 全车传齐的那一刻，把各车实发折回 items——之后开单/回填/导出/报表读的都是 items，一个口径。
    if (allDone) {
      const folded = foldActualIntoItems(order, hb);
      upd.items = folded.items;
      upd.totalWeight = folded.totalWeight;
      upd.totalPieces = folded.totalPieces;
      if (folded.totalSale > 0) upd.totalSale = folded.totalSale;
    }

    // wxStatus：全传齐 → kconfirm（待库管确认，不符的照片上已带 mismatch 标记，库管重点核）；否则仍 pending。
    upd.wxStatus = allDone ? 'kconfirm' : 'pending';
    // 锁货转来的单：出库日期以闻喜库上传实际出库单的那天为准（马超 09-17）
    if (order.fromLock === true && order.saleSettleStatus !== 'settled') upd.date = beijingToday();

    const logLine = myTruck + '　实发 '
      + actRows.map(function (r) { return r.spec + ' ' + r.pieces + ' 件/' + r.weight.toFixed(3) + ' 吨'; }).join('；')
      + (truckMismatch ? '　与计划不符：' + diffs.join('、') : '　与计划一致')
      + (allDone ? '　本单 ' + list.length + ' 车已传齐' : '　还差 ' + list.filter(function (t) { return doneTrucks.indexOf(t) < 0; }).join('、'));
    upd.logs = (order.logs || []).concat([logOf(me, '闻喜库上传提货凭证', logLine)]);

    await tx.collection(ORDERS).doc(id).update({ data: upd });
    return { order: order, myTruck: myTruck, allDone: allDone, anyMismatch: anyMismatch, truckMismatch: truckMismatch };
    });
  } catch (err) {
    if (err && err._fail) return fail(err._fail);
    throw err;
  }
  const { order, myTruck, allDone, anyMismatch, truckMismatch } = T;
  await planLogByOrder(id, logOf(me, '闻喜库上传提货凭证',
    myTruck + (allDone ? (anyMismatch ? '　已传齐但有车与计划不符，待库管核实' : '　全部车辆已传齐，可开结算') : '')));

  // 通知（2026-09-06 库管确认闸）：传齐一律先推库管去确认（不符的重点核实）；库管确认后才推业务经理
  if (allDone) {
    try {
      const who = await keeperAudience();
      await sendApproveNotice(who, {
        orderCode: order.code, result: anyMismatch ? '待核实' : '待确认',
        title: (anyMismatch ? ((order.party || '') + ' 实发与计划不符') : ((order.party || '') + ' 照片已传齐，请确认')).slice(0, 20), page: 'pages/planexport/index'
      });
    } catch (err) { console.error('传齐推送失败', err && err.message); }
  }
  return done({ id: id, truck: myTruck, allDone: allDone, mismatch: truckMismatch });
}
// 库管确认出库单（2026-09-06 库管确认闸）：闻喜库传齐后，库管核对无误点确认，才转业务经理开结算。
async function actKeeperConfirmBill(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!(me.role === 'keeper' || me.role === 'admin')) return fail('只有库管可以确认出库单');
  const id = String(e.id || '');
  if (!id) return fail('缺少单据标识');
  const oc = await db.collection(ORDERS).doc(id).get().catch(function () { return null; });
  const order = oc && oc.data;
  if (!order) return fail('单据不存在');
  if (order.voided === true) return fail('单据已作废');
  if (!wbAllDone(order)) return fail('还有车的盖章单没传齐，传齐再确认');
  if (order.wbConfirmed === true) return done({ id: id, already: true });

  // 库管确认时可微调实发（2026-09-16：闻喜库照片自动折算，库管确认这一步能改）。
  // 传了 rows 就按库管填的重折一遍 items；不传就沿用闻喜库折出来的数，直接确认。
  const data = { wbConfirmed: true, wbConfirmBy: me.name, wbConfirmTime: db.serverDate(), wxStatus: 'done' };
  let note = '实发核对无误，转业务经理开结算';
  const kRows = [];
  (Array.isArray(e.rows) ? e.rows : []).forEach(function (row) {
    const sp = String((row && row.spec) || '').trim();
    const w = Number(row && row.weight);
    if (!sp || !(w > 0)) return;
    kRows.push({ spec: sp, weight: Number(w.toFixed(3)), pieces: Number(row.pieces) > 0 ? Math.round(Number(row.pieces)) : 0 });
  });
  if (kRows.length) {
    // 已开销售结算单（含老单 done 已结的）不许在确认这里改吨数：结算按的是原数，改完金额和状态对不上
    if (order.saleSettleStatus === 'settled') return fail(settleFrozen(order) ? FROZEN_MSG : '本单已开销售结算单，实发要改请在单据详情申请修改');
    // 改定的规格必须是本单有的，且本单每个规格都要给数（漏填的会被当成 0 吨）
    const have = {};
    (order.items || []).forEach(function (it) { have[String(it.spec || '')] = true; });
    const bad = kRows.filter(function (r) { return !have[r.spec]; }).map(function (r) { return r.spec; });
    if (bad.length) return fail('本单没有这些规格：' + bad.join('、'));
    const miss = Object.keys(have).filter(function (sp) { return !kRows.some(function (r) { return r.spec === sp; }); });
    if (miss.length) return fail('这些规格没填实发：' + miss.join('、'));
    const hasRowTrucks = (order.items || []).some(function (it) { return it && wbPlates(it.truck).length; });
    if (hasRowTrucks && wbTrucksOf(order).length > 1) {
      return fail('这单是多车、每车分规格，实发要按车在「上传盖章出库单」里逐车改，不在整单确认这里改');
    }
    // 合成一张盖章单喂折算：单车单要带上那辆车的车牌，否则 items 按车牌分组时对不上、改不动
    const only = wbTrucksOf(order);
    const folded = foldActualIntoItems(order, [{ truck: only.length === 1 ? only[0] : '', rows: kRows }]);
    data.items = folded.items;
    data.totalWeight = folded.totalWeight;
    data.totalPieces = folded.totalPieces;
    if (folded.totalSale > 0) data.totalSale = folded.totalSale;
    // 库管改定后，明细就是实发的正本：开销售结算单时不再按盖章单重分摊（否则 19.5 又被改回 20）
    data.wbKeeperFixed = true;
    note = '库管改定实发：' + kRows.map(function (r) { return r.spec + ' ' + r.weight.toFixed(3) + ' 吨'; }).join('；')
      + '，合计 ' + folded.totalWeight + ' 吨' + (folded.wFix.length ? '（' + folded.wFix.join('、') + '）' : '');
    // ── 少拉多拉三道闸（2026-09-18 定的口径：**事前可以拦，事后只能记**）──────────
    // 车已经走了，这里是「记录」不是「放行」。拦住记录等于逼库管改数字去"通过"——
    // 他面对一个不让填 41.25 吨的系统，就会填 40，然后账实不符，而且再也查不出来。
    // 所以下面三项一律**照实落地**，只做两件事：留痕写清楚、给领导一条事后知会。
    // 真正该拦的是事前动作：提计划时超 40 吨在 planStockBlockMsg / 前端 plan 页拦，那是还没发生的事。
    const alerts = [];
    const newW = Number(folded.totalWeight || 0);
    // ① 单车上限：一单一车时整单就是这辆车；多车单这里改不动（上面已拦回逐车传），不重复判
    if (wbTrucksOf(order).length <= 1 && newW > MAX_CAR_TONS + 0.0005) {
      alerts.push('实发 ' + newW.toFixed(3) + ' 吨，超过单车上限 ' + MAX_CAR_TONS + ' 吨');
    }
    // ② 超计划：跟这张单原来的吨数（来自计划）比，差 0.5 吨以上才提——磅差几十公斤不算事
    const planW = Number(order.totalWeight || 0);
    if (planW > 0 && Math.abs(newW - planW) > 0.5) {
      alerts.push(newW > planW
        ? ('比计划多拉 ' + (newW - planW).toFixed(3) + ' 吨（计划 ' + planW.toFixed(3) + '，实发 ' + newW.toFixed(3) + '）')
        : ('比计划少拉 ' + (planW - newW).toFixed(3) + ' 吨（计划 ' + planW.toFixed(3) + '，实发 ' + newW.toFixed(3) + '）'));
    }
    // ③ 库存：实发比原单多出来的那部分要有现货顶着。超了**更要如实记**——那说明账实已经不符，
    // 这种单正是最该被发现的，不是最该被拦住的。
    try {
      const left = await stockLeftBySpec();
      const oldBy = {};
      (order.items || []).forEach(function (it) { oldBy[String(it.spec || '')] = (oldBy[String(it.spec || '')] || 0) + Number(it.weight || 0); });
      const shortage = [];
      (folded.items || []).forEach(function (it) {
        const sp = String(it.spec || '');
        const delta = Number(it.weight || 0) - Number(oldBy[sp] || 0);
        if (delta > 0.0005 && Number(left[sp] || 0) + 0.0005 < delta) {
          shortage.push(sp + ' 多发 ' + delta.toFixed(3) + ' 吨，现货只剩 ' + Number(left[sp] || 0).toFixed(3) + ' 吨');
        }
      });
      if (shortage.length) alerts.push('库存对不上：' + shortage.join('；'));
    } catch (err) { console.error('实发库存核对失败（不影响记录）', err && err.message); }
    if (alerts.length) {
      data.actualAlerts = alerts;          // 详情页/提货页据此出醒目提示
      data.actualAlertAt = db.serverDate();
      note = note + '。⚠ ' + alerts.join('；');
    }
  }
  data.logs = _.push([logOf(me, '库管确认出库单', note)]);
  const r = await db.collection(ORDERS).where({ _id: id, wbConfirmed: _.neq(true) }).update({ data: data });
  if (!r.stats.updated) return done({ id: id, already: true });
  await planLogByOrder(id, logOf(me, '库管确认出库单', '实发核对无误，可开结算')).catch(function () {});
  // 事后知会领导：让他知道并能追，而不是卡在那儿等他批（2026-09-18 口径）
  if (data.actualAlerts && data.actualAlerts.length) {
    try {
      const bosses = await activeUsersOfRole('boss');
      await sendApproveNotice(bosses, { orderCode: order.code, result: '已记录',
        title: ((order.truck || '') + ' 实发异常').slice(0, 20), page: 'pages/detail/index?id=' + id });
    } catch (err) { console.error('实发异常知会失败（不影响记录）', err && err.message); }
  }
  try {
    const who = order.salesOpenid ? [{ openid: order.salesOpenid }] : await activeUsersOfRole('sales');
    await sendApproveNotice(who, { orderCode: order.code, result: '可开结算',
      title: ((order.party || '') + ' 请开销售结算单').slice(0, 20), page: 'pages/planexport/index' });
  } catch (err) { console.error('确认推送失败', err && err.message); }
  return done({ id: id, confirmed: true });
}

async function actUploadWarehouseBill(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!isKeeper(me)) return fail('库房出库单由库管上传');
  const id = String(e.id || '');
  if (!id) return fail('缺少单据标识');

  const files = (Array.isArray(e.files) ? e.files : [e.fileID])
    .map(function (x) { return String(x || '').trim(); }).filter(Boolean);
  if (!files.length) return fail('请先上传库房出库单的照片');
  // 这张盖章单是**哪辆车**的。一单多车时必须说清楚，否则第二辆传上来会盖掉第一辆。
  // 单车单不要求传（老调用一直没传这个字段），下面拿到 allTrucks 后自动落成那唯一一辆。
  const myTruckIn = wbPlates(e.truck).join('') || String(e.truck || '').trim();

  // 库管确认后的实发明细
  const rows = [];
  (Array.isArray(e.rows) ? e.rows : []).forEach(function (r) {
    const sp = String((r && r.spec) || '').trim();
    const w = Number(r && r.weight);
    if (!sp || !(w > 0)) return;
    rows.push({
      spec: sp,
      weight: Number(w.toFixed(3)),
      pieces: Number(r.pieces) > 0 ? Math.round(Number(r.pieces)) : 0
    });
  });
  if (!rows.length) return fail('实发明细里没有有效的吨数');

  try {
    const out = await db.runTransaction(async tx => {
      const cur = await tx.collection(ORDERS).doc(id).get();
      const order = cur && cur.data;
      if (!order) throw { _fail: '单据不存在' };
      if (order.voided) throw { _fail: '该单据已作废' };
      if (order.mode !== 'out') throw { _fail: '只有销售提货单有库房出库单（直发不进库，凭证是建龙发货单与磅单）' };
      // 已开销售结算单的走「仅存档」：只补存盖章单这张凭证，一个吨数都不回写。
      // 金额已经定案，让一张照片悄悄改掉开给客户的结算单是绝对不行的。
      // 盖章单跟已结算的吨数真对不上，走改单申请、由负责人撤销结算后重开，不在这儿改。
      // 2026-08-31 用户报「现在已经销售的没法儿补出库单」——原来这里是直接拒，
      // 结果货卖了、钱结了，那张盖章单就永远归不了档，台账上一直挂着「缺票」。
      const archiveOnly = order.saleSettleStatus === 'settled';

      const src = order.items || [];
      const allTrucks = wbTrucksOf(order);
      // 一单多车时，**这张盖章单只管它那辆车的行**。
      // 老逻辑拿一张单的 rows 去覆盖整单 items——三车里传第一张，
      // 就把另外两车的吨数也按第一张改了，账当场就错。
      const multi = allTrucks.length > 1;
      // 单车单没传车号时自动补上那唯一一辆：老调用（前端一直没传 truck）行为不变，
      // 而 wb.truck 有值，wbMissing 才对得上，闭环才成立。
      // 不补的话单车单会永远显示「还差 1 辆」，开不了销售结算单——d20/d21/d22/d24/d30
      // 当场就红了，是闸门替我抓住的。
      const myTruck = myTruckIn || (allTrucks.length === 1 ? allTrucks[0] : '');
      if (multi && !myTruck) {
        throw { _fail: '这张单派了 ' + allTrucks.length + ' 辆车（' + allTrucks.join('、')
          + '），请说明这张盖章单是哪辆车的。' };
      }
      if (multi && allTrucks.indexOf(myTruck) < 0) {
        throw { _fail: '车号「' + myTruck + '」不在这张单上。本单的车是：' + allTrucks.join('、') };
      }
      // 多车单：这张盖章单只管本车拉的规格。行上有车牌的单，别的车拉的规格不许出现在这张单上——
      // 不拦的话，前端要求每个规格都填数，库管只能给别的车的规格也填一个，
      // 传齐之后按规格累加，吨数就翻倍（2026-09-02 通篇查抓到）。
      // 行上没车牌的老单（只在单头写「等 N 车」）分不清哪车拉了什么，不拦。
      const mineSpecs = {};
      let mineRows = 0;
      if (multi) {
        src.forEach(function (it) {
          // 车牌按归一后比（带空格、小写的也对得上）
          if (it && (String(it.truck || '') === myTruck || wbPlates(it.truck).indexOf(wbPlates(myTruck)[0] || myTruck) >= 0)) { mineSpecs[String(it.spec || '')] = 1; mineRows++; }
        });
        if (mineRows) {
          const stray = rows.filter(function (r) { return !mineSpecs[r.spec]; }).map(function (r) { return r.spec; });
          if (stray.length) {
            throw { _fail: myTruck + ' 这辆车没拉 ' + stray.join('、') + '，这张盖章单上不该有它。本车拉的是：'
              + Object.keys(mineSpecs).join('、') };
          }
        }
      }
      let items = src;
      let wFix = [];
      let totalWeight = Number(order.totalWeight || 0);
      let totalSale = Number(order.totalSale || 0);

      // 多车单只存档，不回写吨数：每辆车只拉了一部分货，拿一张单去改整单合计一定错；
      // 要按实发订正，等所有车的盖章单都齐了再由人工走改单，那条路有审批、有留痕。
      const partial = multi;
      if (!archiveOnly && !partial) {
        const map = {};
        rows.forEach(function (r) { map[r.spec] = r; });
        for (let i = 0; i < src.length; i++) {
          if (!map[String(src[i].spec || '')]) {
            throw { _fail: '规格「' + String(src[i].spec || '') + '」没填实发吨数，本单未落' };
          }
        }

        // 同规格多行时按原比例分摊，不给每行贴同一个总数（见上面 spreadBySpec 的注释）
        const wTot = {}, pTot = {};
        rows.forEach(function (r) { wTot[r.spec] = r.weight; pTot[r.spec] = r.pieces; });
        const wEach = spreadBySpec(src, wTot, 'weight');
        const pEach = spreadBySpec(src, pTot, 'pieces');
        items = src.map(function (it, i) {
          const oldW = Number(it.weight || 0);
          const nw = wEach[i];
          if (Math.abs(nw - oldW) > 0.0005) {
            wFix.push(String(it.spec || '') + ' ' + oldW.toFixed(3) + '→' + nw.toFixed(3));
          }
          const nit = Object.assign({}, it, { weight: nw });
          if (pTot[String(it.spec || '')] > 0) nit.pieces = Math.round(pEach[i]);
          // 单价还没定案就先不算金额；已有报价的按新吨数把金额跟上，免得列表里显示的还是旧数
          const pr = Number(it.salePrice || 0);
          if (pr > 0) nit.saleAmount = Number((nw * pr).toFixed(2));
          return nit;
        });
        totalWeight = Number(items.reduce(function (a, x) { return a + Number(x.weight || 0); }, 0).toFixed(3));
        totalSale = Number(items.reduce(function (a, x) { return a + Number(x.saleAmount || 0); }, 0).toFixed(2));
      }

      // 识别原值 vs 库管确认值，不一样就写清楚，日后追账看得见是谁改的
      const ocrRows = (Array.isArray(e.ocr) ? e.ocr : []).map(function (r) {
        return { spec: String((r && r.spec) || ''), weight: Number((r && r.weight) || 0),
                 pieces: Number((r && r.pieces) || 0) };
      });
      const ocrMap = {};
      ocrRows.forEach(function (r) { ocrMap[r.spec] = r; });
      const edits = [];
      rows.forEach(function (r) {
        const o = ocrMap[r.spec];
        if (o && Math.abs(Number(o.weight || 0) - r.weight) > 0.0005) {
          edits.push(r.spec + ' 识别 ' + Number(o.weight).toFixed(3) + '→改为 ' + r.weight.toFixed(3));
        }
      });

      const wb = {
        files: files,
        billNo: String(e.billNo || '').trim(),
        shipDate: String(e.shipDate || '').trim(),
        truck: myTruck || String(e.truck || '').trim(),
        driver: String(e.driver || '').trim(),
        ocr: ocrRows,
        rows: rows,
        edited: edits.length > 0,
        archiveOnly: archiveOnly,
        by: me.name || '',       // 2026-09-19：兜底防 undefined——云库不接受文档里有 undefined 字段，会整条 update 抛错
        byRole: me.role || '',
        at: new Date()
      };

      const logs = (order.logs || []).concat([logOf(me, archiveOnly ? '补存库房出库单' : '上传库房出库单',
        (wb.billNo ? '单号 ' + wb.billNo + '，' : '')
          + (archiveOnly
              ? '本单已开销售结算单'
                  + (order.saleSettleNo ? '（' + order.saleSettleNo + '）' : '')
                  + '，吨数不动，只补存凭证'
              : '实发 ' + rows.map(function (r) { return r.spec + ' ' + r.weight.toFixed(3) + ' 吨'; }).join('；')
                  + '，合计 ' + totalWeight + ' 吨'
                  + (wFix.length ? '。按实发订正：' + wFix.join('、') : '')
                  + (edits.length ? '。库管改了识别值：' + edits.join('、') : '')))]);

      // 件数也按盖章单改了，单头合计得跟着重算——不然明细加起来是 9 件、单头还写 10 件
      const totalPieces = items.reduce(function (a, x) { return a + (Number(x.pieces) || 0); }, 0);
      // 按车存：同一辆车重传就替换那一条，别的车原样保留。
      // warehouseBill 仍写最近这一条，纯为兼容（导出、凭证打包、老页面都读它）。
      const bills = wbBillsOf(order).filter(function (b) {
        return !(b && String(b.truck || '') === String(wb.truck || ''));
      });
      bills.push(wb);
      const upd = { warehouseBill: wb, warehouseBills: bills, logs: logs };
      // 多车单传齐的那一刻，把各车的实发折回 items——之后开单、回填、导出、报表读的都是 items，
      // 这样三条结算路和导出拿到的是同一个吨数。没齐之前只存档，一个数都不动。
      const nowDone = multi && !archiveOnly && wbMissing(Object.assign({}, order, { warehouseBills: bills })).length === 0;
      if (nowDone) {
        const hasRowTrucks = src.some(function (it) { return it && wbPlates(it.truck).length; });
        const byTruck = {};
        bills.forEach(function (b) {
          const key = wbKeys(b && b.truck)[0] || '';
          ((b && b.rows) || []).forEach(function (r) {
            const k = hasRowTrucks ? key : '';
            byTruck[k] = byTruck[k] || { w: {}, p: {} };
            const sp = String(r.spec || '');
            byTruck[k].w[sp] = Number((Number(byTruck[k].w[sp] || 0) + Number(r.weight || 0)).toFixed(3));
            byTruck[k].p[sp] = Number(byTruck[k].p[sp] || 0) + Number(r.pieces || 0);
          });
        });
        // 按车分组后各组内按原比例分摊（同规格多行不给每行贴总数，见 spreadBySpec）
        const groups = {};
        src.forEach(function (it, i) {
          const k = hasRowTrucks ? (wbKeys(it && it.truck)[0] || '') : '';
          (groups[k] = groups[k] || []).push(i);
        });
        const nextItems = src.map(function (it) { return Object.assign({}, it); });
        Object.keys(groups).forEach(function (k) {
          const tot = byTruck[k]; if (!tot) return;
          const sub = groups[k].map(function (i) { return src[i]; });
          const wEach = spreadBySpec(sub, tot.w, 'weight');
          const pEach = spreadBySpec(sub, tot.p, 'pieces');
          groups[k].forEach(function (i, j) {
            const it = nextItems[i];
            if (tot.w[String(it.spec || '')] === undefined) return;   // 这车的盖章单上没这个规格，不动
            const oldW = Number(it.weight || 0), nw = wEach[j];
      // 第一次折实发时把计划数留底：重传、核对都要拿计划比，不能拿折过的数比
      if (it.planWeight === undefined) it.planWeight = oldW;
      if (it.planPieces === undefined) it.planPieces = Number(it.pieces || 0);
            if (Math.abs(nw - oldW) > 0.0005) {
              wFix.push((k ? k + ' ' : '') + String(it.spec || '') + ' ' + oldW.toFixed(3) + '→' + nw.toFixed(3));
            }
            it.weight = nw;
            if (tot.p[String(it.spec || '')] > 0) it.pieces = Math.round(pEach[j]);
            const pr = Number(it.salePrice || 0);
            if (pr > 0) it.saleAmount = Number((nw * pr).toFixed(2));
          });
        });
        items = nextItems;
        totalWeight = Number(items.reduce(function (a, x) { return a + Number(x.weight || 0); }, 0).toFixed(3));
        totalSale = Number(items.reduce(function (a, x) { return a + Number(x.saleAmount || 0); }, 0).toFixed(2));
        upd.items = items;
        upd.totalWeight = totalWeight;
        upd.totalPieces = items.reduce(function (a, x) { return a + (Number(x.pieces) || 0); }, 0);
        if (totalSale > 0) upd.totalSale = totalSale;
      }
      if (!archiveOnly && !partial) {
        upd.items = items;
        upd.totalWeight = totalWeight;
        upd.totalPieces = totalPieces;
        if (totalSale > 0) upd.totalSale = totalSale;
      }
      await tx.collection(ORDERS).doc(id).update({ data: upd });
      const after = Object.assign({}, order, { warehouseBills: bills });
      return { id: id, totalWeight: totalWeight, wFix: wFix, edits: edits,
               billNo: wb.billNo, archiveOnly: archiveOnly || (partial && !nowDone),
               partial: partial && !nowDone, truck: wb.truck,
               trucks: allTrucks, missing: wbMissing(after) };
    });
    // 计划那一头也记一笔：这张计划走到第几步、经了谁的手，看计划的时间线就够
    await planLogByOrder(id, logOf(me, out.archiveOnly ? '补存库房出库单' : '上传库房出库单',
      (out.billNo ? '单号 ' + out.billNo + '　' : '')
      + (out.archiveOnly
          ? '已结算单补存凭证，吨数未动'
          : '核定实发 ' + out.totalWeight + ' 吨'
              + ((out.wFix || []).length ? '　订正：' + out.wFix.join('、') : ''))));
    return done(out);
  } catch (err) {
    if (err && err._fail) return fail(err._fail);
    console.error('上传库房出库单失败', err);
    return diagFail('上传失败', err);
  }
}

async function actIssueSaleBill(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!isSales(me)) return fail('销售结算单由业务经理开');
  const id = String(e.id || '');
  if (!id) return fail('缺少单据标识');
  const map = {};
  let nRow = 0;
  (Array.isArray(e.rows) ? e.rows : []).forEach(function (r) {
    const sp = String((r && r.spec) || '').trim();
    const w = Number(r && r.weight), p = Number(r && r.price);
    if (!sp || !(w > 0) || !(p > 0) || p > 100000) return;
    map[sp] = { w: Number(w.toFixed(3)), p: Number(p.toFixed(2)) };
    nRow++;
  });
  if (!nRow) return fail('没有可开单的明细，吨数和单价都要大于 0');

  try {
    const out = await db.runTransaction(async tx => {
      const cur = await tx.collection(ORDERS).doc(id).get();
      const order = cur && cur.data;
      if (!order) throw { _fail: '单据不存在' };
      if (order.voided) throw { _fail: '该单据已作废' };
      // 2026-09-11：直发（建龙直接发客户）也要开销售结算单。原来只认 out，直发批下来整条销售链走不通。
      if (order.mode !== 'out' && order.mode !== 'direct') throw { _fail: '只有销售提货单或直发单可以开销售结算单' };
      if (!salesMayEdit(me, order)) throw { _fail: NOT_YOURS };
      if (order.saleSettleStatus === 'settled') {
        throw { _fail: settleFrozen(order) ? FROZEN_MSG : '本单已开过销售结算单（' + (order.saleSettleNo || '') + '），要改请在单据详情申请修改' };
      }
      // 卡口：库房盖章出库单是实发吨数的唯一凭证，没传就开不了单。
      // 不然开出去的还是客户报的预估吨数，纸都发到客户手里了再改就麻烦了。
      // 判定用公用的 wbBlocked（三条结算路同一份），只卡带 wbRequired 戳的新单。
      // 一单多车要**每辆车都有盖章单**才算齐（2026-09-02 用户定：「几车就留几个口子，才能形成闭环」）
      // 直发不进库，没有库房盖章出库单，不走这道卡口
      { const blk = order.mode === 'direct' ? '' : wbBlocked(order); if (blk) throw { _fail: blk }; }
      const src = order.items || [];
      for (let i = 0; i < src.length; i++) {
        if (!map[String(src[i].spec || '')]) {
          throw { _fail: '规格「' + String(src[i].spec || '') + '」没填吨数或单价，本单未开' };
        }
      }
      // 吨数一律以库房盖章出库单为准，前端传来的 weight 不采信——
      // 业务经理只定价，不定量。量在库管上传那一步就核过了。
      // 老单（没有 wbRequired 戳的）没有盖章单，这里取不到值，吨数就还是听开单时填的，
      // 跟这个功能上线之前的行为一模一样。
      // 同规格多行同样要按比例分摊，不能每行贴同一个总数（见 spreadBySpec 的注释）。
      // 实发吨数取盖章单的 rows。一单多车时**把各车的行加起来**，
      // 别只拿其中一张（那只是一部分货）。老单只有单头那一份，wbBillsOf 照样带得出来。
      const wbW = {};
      wbBillsOf(order).forEach(function (b) {
        ((b && b.rows) || []).forEach(function (r) {
          const k = String(r.spec || '');
          wbW[k] = Number((Number(wbW[k] || 0) + Number(r.weight || 0)).toFixed(3));
        });
      });
      // 库管在确认时改定过实发：明细就是正本，不再按盖章单重分摊
      const trustItems = order.wbKeeperFixed === true;
      const hasWB = !trustItems && Object.keys(wbW).length > 0;
      if (hasWB) {
        const lost = src.map(function (it) { return String(it.spec || ''); }).filter(function (sp, i, a) { return a.indexOf(sp) === i && !(wbW[sp] > 0); });
        // 盖章单上没有的规格，不能拿开单页填的吨数顶上（量只认库房的纸）
        if (lost.length) throw { _fail: '库房盖章出库单上没有：' + lost.join('、') + '。请库管核对补传后再开' };
      }
      const wbEach = hasWB ? spreadBySpec(src, wbW, 'weight') : null;
      const wFix = [];
      const items = src.map(function (it, i) {
        const sp = String(it.spec || '');
        const m = map[sp];
        const oldW = Number(it.weight || 0);
        // 本行的吨数用局部变量，别往 map[sp] 上写——同规格多行共用同一个 m 对象，
        // 写回去等于让几行互相踩，眼下靠「同一次迭代里先写后读」侥幸不出事，太脆。
        const w = trustItems ? oldW : ((wbEach && wbW[sp] > 0) ? wbEach[i] : m.w);
        // 出库当时的报价原样留档，首次开单时定下来，之后无论改多少次都还在
        const quoted = it.quotePrice !== undefined && it.quotePrice !== null && it.quotePrice !== ''
          ? Number(it.quotePrice) : Number(it.salePrice || 0);
        if (Math.abs(w - oldW) > 0.0005) {
          wFix.push(sp + ' ' + oldW.toFixed(3) + '→' + w.toFixed(3));
        }
        return Object.assign({}, it, {
          weight: w,
          quotePrice: quoted,
          salePrice: m.p,
          saleAmount: Number((w * m.p).toFixed(2)),
          priceDiff: Number((m.p - quoted).toFixed(2))
        });
      });
      const totalWeight = Number(items.reduce(function (a, x) { return a + Number(x.weight || 0); }, 0).toFixed(3));
      const totalSale = Number(items.reduce(function (a, x) { return a + Number(x.saleAmount || 0); }, 0).toFixed(2));
      // 逐行先算到分再相加，跟 totalSale 同一套口径：原来这里整体算一次，
      // 两边差出 1 分，结算价没变也会报出 0.01 的价差，甚至提示「还有钱没收到」（2026-09-18 审查）
      const quotedSale = Number(items.reduce(function (a, x) {
        return a + Number((Number(x.weight || 0) * Number(x.quotePrice || 0)).toFixed(2));
      }, 0).toFixed(2));
      const diffAmount = Number((totalSale - quotedSale).toFixed(2));
      const avg = totalWeight > 0 ? Number((totalSale / totalWeight).toFixed(2)) : 0;
      // 销售结算单号沿用已有规则：跟提货单号同期同序（XS-202608-001），不另起一套号
      const saleNo = String(order.saleCode || '').trim() || saleCodeOf(String(order.code || ''));
      const settleDate = String(e.settleDate || '').trim() || beijingToday();
      const logs = (order.logs || []).concat([logOf(me, '开销售结算单',
        '单号 ' + saleNo + '，' + items.map(function (x) {
          return String(x.spec || '') + ' ' + Number(x.weight || 0).toFixed(3) + ' 吨 × ' + x.salePrice;
        }).join('；')
          + '，合计 ' + totalSale + ' 元'
          + (wFix.length ? '。按实发数订正吨数：' + wFix.join('、') + '（件数未动，如需一并改请走改单申请）'
                         : ''))]);
      await tx.collection(ORDERS).doc(id).update({
        data: {
          items: items,
          totalWeight: totalWeight,
          totalSale: totalSale,
          saleQuoteTotal: quotedSale,
          saleDiffAmount: diffAmount,
          saleSettlePrice: avg,
          saleSettleNo: saleNo,
          saleSettleDate: settleDate,
          saleSettleBy: 'bill',            // 由开单落地，区别于 manual(手工填) / import(定价单导入)
          saleSettleStatus: 'settled',
          logs: logs
        }
      });
      // 结算价比报价高、单子却记着已回款 —— 多出来的是还没收到的钱（同 settleSale）
      const recvHint = (order.payStatus === 'paid' && diffAmount > 0.005)
        ? Number(diffAmount.toFixed(2)) : 0;
      return {
        id: id, saleNo: saleNo, settleDate: settleDate,
        totalWeight: totalWeight, totalSale: totalSale, diffAmount: diffAmount,
        wFix: wFix, recvHint: recvHint
      };
    });
    await planLogByOrder(id, logOf(me, '开销售结算单',
      '单号 ' + out.saleNo + '　' + out.totalWeight + ' 吨　' + out.totalSale + ' 元'));
    return done(out);
  } catch (err) {
    if (err && err._fail) return fail(err._fail);
    console.error('开销售结算单失败', err);
    return diagFail('开单失败', err);
  }
}

// 撤销销售结算：把结算价退回出库时的报价。改动金额，故只有领导可以做，等同于审批。
async function actUnsettleSale(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!isBoss(me)) return fail('撤销销售结算须由负责人操作');
  const id = String(e.id || '');
  if (!id) return fail('缺少单据标识');
  try {
    const out = await db.runTransaction(async tx => {
      const cur = await tx.collection(ORDERS).doc(id).get();
      const order = cur && cur.data;
      if (!order) throw { _fail: '单据不存在' };
      // 这两道守卫原来漏了，而同文件里 settleSale 和 actUnsettleOrder 都有（2026-08-30 补）
      if (order.voided === true) throw { _fail: '该单据已作废' };
      if (order.mode !== 'out' && order.mode !== 'direct') throw { _fail: '只有销售提货单或直发单有销售结算可撤销' };
      if (order.saleSettleStatus !== 'settled') throw { _fail: '本单尚未回填结算价' };
      if (settleFrozen(order)) throw { _fail: FROZEN_MSG };   // 马超 2026-09-11 锁死线
      const items = (order.items || []).map(function (it) {
        const w = Number(it.weight || 0);
        // 直发单建单时不写 quotePrice（落地即结算），原来退回报价就把售价和金额全清成 0，
        // 金额再也找不回来。没有报价就退回当前售价，与 settleSale / issueSaleBill 同口径（2026-09-18 审查）
        const q = Number(it.quotePrice || 0) || Number(it.salePrice || 0);
        return Object.assign({}, it, {
          salePrice: q,                                  // 退回报价
          saleAmount: Number((w * q).toFixed(2)),
          priceDiff: 0
        });
      });
      const totalSale = Number(items.reduce(function (a, x) { return a + Number(x.saleAmount || 0); }, 0).toFixed(2));
      const logs = (order.logs || []).concat([logOf(me, '撤销销售结算',
        '结算价退回出库报价，金额回到 ' + totalSale + ' 元')]);
      await tx.collection(ORDERS).doc(id).update({
        data: {
          items: items, totalSale: totalSale,
          saleSettleStatus: 'none', saleSettlePrice: 0, saleSettleNo: '',
          saleSettleDate: '', saleDiffAmount: 0, saleQuoteTotal: 0,
          // 销项发票开在结算金额上，结算撤了核销也得撤（与改单批准那条同一份口径）
          saleInvoiceStatus: 'none', saleInvoiceNo: '', saleInvoiceDate: '',
          logs: logs
        }
      });
      return { id: id, totalSale: totalSale };
    });
    return done(out);
  } catch (err) {
    if (err && err._fail) return fail(err._fail);
    console.error('撤销销售结算失败', err);
    return diagFail('撤销失败', err);
  }
}

// ---------- 入口 ----------

// 删除某天的全部报价（录错、录漏时清掉重录）
async function actDeletePrices(me, e) {
  if (!isActive(me)) return fail('账号未启用，无法删除报价');
  // 删一天的价是不可恢复的，还会连带删掉周末镜像，收得比保存更紧
  if (!isPurchase(me)) return fail('指导价由物采维护');
  const date = String(e.date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail('日期格式不对');
  // 一次性批量删，别逐条 await
  const r = await db.collection(PRICES).where({ date: date }).remove().catch(() => ({ stats: {} }));
  let removed = (r && r.stats && r.stats.removed) || 0;
  // 连带删掉这天联动生成的周末镜像（周五存价会把周六周日按同价写好，mirrorOf 记来源）。
  // 不删的话：镜像那两条自己的 date 是周末、不匹配上面的 where，会留成孤儿；
  // 「就近沿用」还会取到它，等于这天的价根本没删干净。
  const rm = await db.collection(PRICES).where({ mirrorOf: date }).remove().catch(() => ({ stats: {} }));
  removed += (rm && rm.stats && rm.stats.removed) || 0;
  await oplog(me, '删除指导价', '生效日期 ' + date + '　删除 ' + removed + ' 条');
  return done({ date: date, removed: removed });
}

// 撤销一张单的结算：清掉实际结算价，金额回到「按当日指导价暂估」
async function actUnsettleOrder(me, e) {
  if (!isActive(me)) return fail('账号未启用，无法撤销结算');
  // 已回填的结算不准直接撤：撤销会把成本、税额、发票核销一起抹掉，必须走审批。
  // 这里只给运维留一条兜底通道（与全系统「运维可越权」一致），业务岗一律提申请。
  if (me.role !== 'admin') {
    return fail('已回填的结算不能直接撤销，请在单据详情提交「撤销结算」申请，由负责人审批');
  }
  const id = String(e.id || '');
  if (!id) return fail('缺少单据标识');
  // 事务化，避免与人工结算/回填并发时互相覆盖 items
  try {
    await db.runTransaction(async tx => {
      const cur = await tx.collection(ORDERS).doc(id).get();
      const order = cur && cur.data;
      if (!order) throw { _fail: '单据不存在' };
      if (order.voided === true) throw { _fail: '该单已作废，无需撤销结算' };
      if (settleFrozen(order)) throw { _fail: FROZEN_MSG };   // 马超 2026-09-11 锁死线
      const items = (order.items || []).map(it => {
        const n = Object.assign({}, it);
        // 结算写进去的字段全清掉，别留税额残值造成脏状态
        delete n.costPrice; delete n.costAmount; delete n.settled;
        delete n.settleQty; delete n.settleBy;
        delete n.costPriceTax; delete n.costAmountNoTax; delete n.tax; delete n.taxRate;
        // 发票核销是建立在结算之上的，撤销结算就得一并撤核销：否则残留 invoiced=true+票号，
        // 重新结算后这张其实要重开票的单会被「未核建龙发票」计数漏掉，永远补不回来。
        delete n.invoiced; delete n.invoiceNo; delete n.invoiceDate;
        return n;
      });
      const logs = (order.logs || []).concat([logOf(me, '撤销采购结算', '结算已撤销，金额回到按当日指导价暂估')]);
      await tx.collection(ORDERS).doc(id).update({
        data: { items: items, totalCost: 0, settleStatus: 'none', invoiceStatus: 'none', logs: logs }
      });
    });
    return done({ id: id });
  } catch (e) {
    if (e && e._fail) return fail(e._fail);
    console.error('撤销结算事务失败', e);
    return diagFail('撤销结算失败', e);
  }
}

// ---------- 只读查询（第二道闸：数据也只发给已启用用户） ----------
// 集合权限改为「仅管理端可读写」后，前端不再直接读库，一律走这里，服务端先认人再给数据。
// 每个 q* 完整照搬原页面的查询（同筛选、同聚合、同上限），只把执行搬到服务端；
// 前端后续加工逻辑一字不改，避免口径漂移。服务端 get() 单次上限 1000，按 1000 翻页兜底。

const $ = db.command.aggregate;

function buildOrderWhere(d) {
  const w = { voided: _.neq(true) };
  if (d && d.mode) w.mode = d.mode;
  if (d && Array.isArray(d.modeIn) && d.modeIn.length) w.mode = _.in(d.modeIn);
  if (d && Array.isArray(d.settleIn) && d.settleIn.length) w.settleStatus = _.in(d.settleIn);
  if (d && d.dateFrom && d.dateTo) w.date = _.gte(d.dateFrom).and(_.lte(d.dateTo));
  else if (d && d.dateFrom) w.date = _.gte(d.dateFrom);
  else if (d && d.dateTo) w.date = _.lte(d.dateTo);
  return w;
}
// 对外展示的单号：出库/直发一律以**提货单号**为准（2026-08-27 用户定：提货单号就是出库单号）。
// 换规则之前建的单，数据库里 code 还是老的 CK20260827-001，可纸面上、大表里、客户手里
// 认的都是提货单 SJTH-202608-001；界面和导出再显示 CK 号，就是两套编号并行。
// 这里只改「拿出去给人看的那个值」，数据库原样不动 —— code 不参与任何查询条件
// （云函数里没有一处 where/match 用它），所以覆盖展示值是安全的。
// 入库单没有提货单号，仍显示自己的 RK 号。
function showCode(o) {
  if (!o) return '';
  const t = String(o.ticketNo || '').trim();
  if ((o.mode === 'out' || o.mode === 'direct') && /^SJTH-\d{6}-\d{3}$/.test(t)) return t;
  return String(o.code || '');
}
// 整单归一：返回给前端之前过一道，前端各页照旧读 o.code，不必逐页改
function withShowCode(o) {
  if (!o) return o;
  const c = showCode(o);
  return c && c !== o.code ? Object.assign({}, o, { code: c }) : o;
}

// ---------- 周报月报的人员维度（2026-08-30 用户定）----------
//
// 用户原话：「周报月报要写清楚，哪个员工干了什么，干了多少，没干多少。」
// 前两问靠留痕答：把区间内的单据日志、计划时间线、oplogs 归到人头上数一遍。
// 第三问「没干多少」是另一回事——它问的不是谁偷懒，是**这条链在谁那儿卡住了**：
// 计划批了没人导提货单、提货单发出去了盖章单没回来、货发完了结算单没开。
// 所以按「卡在哪一环」列，每一环挂到该负责的岗位，看的人一眼知道该催谁。
// ── 一笔业务卡在哪一环 ────────────────────────────────────────────
// 经营报告（领导看全链）和「我的待办」（每个角色看自己那一段）共用这一份。
// 每一条都带 who：谁该动手。加一环就在这张表里加一行，别去各页面里散着写。
//
// 「压了多久」用的是单据日期到今天的天数——这个库靠资金快周转赚钱，
// 压得久比压得多更要命，所以待办上最该显眼的是天数不是笔数。
// 压了几天。喂进来的可能是 'YYYY-MM-DD' 业务日期，也可能是 serverDate（Date 对象）——
// plans 文档只有 createTime/reviewTime 这类 Date，没有业务日期字段。
// 原来只认字符串：Date 对象走 String(...).slice(0,10) 得到 'Wed Sep 03'，getTime() 是 NaN，
// 于是计划那几档的「压了 N 天」恒为 0，红标签永远不出（2026-09-03 补跑那一片抓到）。
function daysSince(d) {
  if (!d) return 0;
  let t;
  if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d)) {
    t = new Date(d.slice(0, 10) + 'T00:00:00+08:00').getTime();
  } else {
    const x = new Date(d).getTime();
    if (!x || isNaN(x)) return 0;
    // 折算到北京时间那天的零点，跟上面那支同口径
    t = new Date(new Date(x + 8 * 3600000).toISOString().slice(0, 10) + 'T00:00:00+08:00').getTime();
  }
  if (!t || isNaN(t)) return 0;
  return Math.max(0, Math.floor((Date.now() - t) / 86400000));
}
function chainPending(orders, plans) {
  // ★ 封账关闭（2026-09-20 马超定：「不要让他再出现在待办里」「你处理掉」）。
  // 现实里有些事永远走不完（建龙不出票了、账并进了别的单、实物早已无法追溯核验），
  // 而在此之前**待办只会挂着，没有出路** —— 全项目搜「忽略/关闭/挂账/不再提醒」零命中。
  // **过滤放在这一行、不放在各条待办里**：下面十二类共用这一个 live/ins/outs，
  // 在源头滤一次 = 十二类一次性覆盖；逐条加判据必然漏（今晚证过五回）。
  // **它只影响"出不出现在待办里"**：settleStatus / invoiceStatus / verified / 库存 / 成本一个字不动。
  const live = (orders || []).filter(function (o) { return o.voided !== true && o.todoSealed !== true; });
  const outs = live.filter(function (o) { return o.mode === 'out'; });
  const ins = live.filter(function (o) { return o.mode === 'in'; });
  const wbDone = wbAllDone;   // 一单多车要每辆车都有，口径与结算卡口同一份
  const planOf = {};
  (plans || []).forEach(function (p) {
    if (p.orderId) planOf[String(p.orderId)] = p;
    // 乙（每车一单）：一张计划 N 张单，每张单都要能回指到计划
    if (Array.isArray(p.orderIds)) p.orderIds.forEach(function (oid) { if (oid) planOf[String(oid)] = p; });
  });

  function pack(who, label, list, hint, go) {
    const ds = list.map(function (x) { return daysSince(x.date); });
    // 这一类属于哪条链（马超 2026-09-13：「别人卡着的，只显示和自己本身角色有关的事情」）：
    //   buy  采购链：入库 → 到货通知单 → 核实到货 → 跟建龙对结算 → 进项票
    //   sale 销售链：客户计划 → 提货申请单 → 盖章出库单 → 库管确认 → 销售结算 → 销项票
    const chain = (who === 'purchase' || /到货通知单|入库单/.test(label)) ? 'buy' : 'sale';
    return {
      who: who, whoName: ROLE_LABEL[who] || who, label: label, hint: hint || '', go: go || '',
      chain: chain,
      n: list.length,
      weight: Number(list.reduce(function (a, x) { return a + Number(x.totalWeight || 0); }, 0).toFixed(3)),
      maxDays: ds.length ? Math.max.apply(null, ds) : 0,
      // 这一类单据的日期跨度：到货通知单那条按日导单时要用它对准日期（马超 2026-09-13
      // 「到货通知单没有内容」——入库单的日期是建龙发货日，默认取今天必然筛不到）
      dateFrom: (function () {
        const ymd = list.map(function (x) { return String(x.date || '').slice(0, 10); }).filter(function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d); }).sort();
        return ymd[0] || '';
      })(),
      dateTo: (function () {
        const ymd = list.map(function (x) { return String(x.date || '').slice(0, 10); }).filter(function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d); }).sort();
        return ymd[ymd.length - 1] || '';
      })(),
      items: list.slice(0, 10).map(function (x) {
        // _id（2026-09-20）：库管「核实到货」的待办要点开就是那一张单——没有 id 就只能把他送去列表里自己找。
        // 这是他自己那条待办里本来就在下发的单据，不新增可见面（code/date/party 早就在给了）。
        return { _id: String(x._id || ''), code: x.code || '', date: x.date || '', party: x.party || '' };
      })
    };
  }

  const pApproved = plans.filter(function (p) {
    return p.status === 'approved' && p.exported !== true;
  }).map(function (p) {
    // 老计划没有 approvedDate（这个字段 2026-09-03 才开始写），退到批准时间、再退到提交时间
    return { code: p.code || p.schemeCode || '', date: p.approvedDate || p.date || p.reviewTime || p.createTime || '',
             party: p.customerName || '', totalWeight: p.totalWeight };
  });

  // 链的第一环：客户自助提的计划停在 customer_submitted，只有业务经理核对补价后才进领导队列。
  // 以前这一档没有待办也没有红点，入口埋在「出入库→出库→录入计划」页顶，业务经理根本不知道有单在等（2026-09-09 第 18 条）。
  const pCustomer = plans.filter(function (p) {
    return p.status === 'customer_submitted';
  }).map(function (p) {
    return { code: p.schemeCode || p.code || '', date: p.date || p.createTime || '',
             party: p.customerName || '', totalWeight: p.totalWeight };
  });

  // 已批准、还没导出、车/司机四项没齐的：业务经理先补，库管才好导（2026-09-09 第 15 条）
  const orderById = {};
  outs.forEach(function (o) { orderById[String(o._id)] = o; });
  const truckMissing = function (o) {
    if (!o) return true;
    const its = (o.items || []);
    const rows = its.length ? its : [o];
    return rows.some(function (x) {
      const t = String(x.truck || o.truck || '').trim();
      return !t || t === '待补' || !String(x.driver || o.driver || '').trim()
        || !String(x.driverPhone || o.driverPhone || '').trim() || !String(x.driverIdNo || o.driverIdNo || '').trim();
    });
  };
  const pNeedTruck = plans.filter(function (p) {
    if (p.status !== 'approved' || p.exported === true) return false;
    const ids = (Array.isArray(p.orderIds) && p.orderIds.length) ? p.orderIds : (p.orderId ? [p.orderId] : []);
    if (!ids.length) return false;
    return ids.some(function (oid) { return truckMissing(orderById[String(oid)]); });
  }).map(function (p) {
    return { code: p.schemeCode || p.code || '', date: p.approvedDate || p.date || p.reviewTime || p.createTime || '',
             party: p.customerName || '', totalWeight: p.totalWeight };
  });

  // 锁货待提（2026-09-11 审计）：原来谁的待办里都没有，锁满 3 天必须出货的单没人提醒
  const pLocked = plans.filter(function (p) { return p.status === 'locked'; }).map(function (p) {
    return { code: p.schemeCode || p.code || '', date: p.approvedDate || p.date || '',
             party: p.customerName || '', totalWeight: p.totalWeight };
  });

  return [
    pack('sales', '客户提了计划，等你审核', pCustomer,
      '通过即到领导审批；不通过直接驳回', 'plan'),
    pack('sales', '计划已批准，等你补司机车牌', pNeedTruck,
      '补齐后库管才能导提货申请单', 'planexport'),
    pack('sales', '锁货待提，出提货单前补齐司机', pLocked,
      '锁满 3 天未出提货单自动退回、货放回现货', 'planexport'),
    pack('keeper', '计划已批准，提货申请单还没导出', pApproved,
      '导出后发给库房才能发货', 'planexport'),
    pack('wenxi', '提货单已导出，库房盖章出库单还没传',
      outs.filter(function (o) {
        const p = planOf[String(o._id)];
        // 乙：导出状态挂在单上（o.exported）；单车/甲仍看计划（p.exported）。任一为真即算已导出。
        const exp = (o.exported === true) || (p && p.exported === true);
        // 已结算/库管已确认/闻喜done 的单，库管这环已过，不再报「盖章没传」（09-06 修：车牌口径差异误报）
        // 放行过的不再报「盖章单还没传」——已经由领导/运维明确决定这一单不要求它了（2026-09-20）
        return exp && !wbDone(o) && o.wbWaived !== true
          && o.saleSettleStatus !== 'settled' && o.wbConfirmed !== true && o.wxStatus !== 'done';
      }), '实发吨数以盖章单为准，不传业务经理就开不了结算单', 'planexport'),
    pack('keeper', '库房出库单已传齐，等你确认无误',
      outs.filter(function (o) {
        const p = planOf[String(o._id)];
        const exp = (o.exported === true) || (p && p.exported === true);
        // 传齐但库管还没点确认的单，进库管待办，别只靠推送（09-06）
        return exp && wbDone(o) && o.wbConfirmed !== true && o.saleSettleStatus !== 'settled';
      }), '确认后业务经理才能开销售结算单', 'planexport'),
    // C-34（2026-09-11）：物采导入建龙发货表后，库管要先导到货通知单发承岳库，库房才好备验收。
    // 只算还没核实的——核实了说明货已到、这张通知单没意义了，存量不会一下冒出来。
    // arrivalExported 由 export 云函数导出到货通知单时打戳。
    pack('keeper', '入库单到了，到货通知单还没导出',
      ins.filter(function (o) { return o.arrivalExported !== true && o.verified !== true; }),
      '导出发给闻喜承岳库，库房才知道有货要到', 'arrival'),
    // 2026-09-17 马超定：核实到货只有库管能点，待办归库管（09-13 曾归物采，物采点不动）
    // go 从 'list' 改成 'verify'（2026-09-20）：这条待办点开应该就是那一张单（前端 components/verify-sheet），
    // 而 'list' 只是"去流水页自己找"。**同一页上另有一条 go:'list' 的知会型待办**（实发对不上），
    // 靠"items 是不是空的"去区分太脆，给它一个自己的 go。前端 todonav 里 verify 的兜底仍指流水页，
    // 所以宿主没接住时行为和以前一模一样。
    pack('keeper', '入库单还没核实到货',
      ins.filter(function (o) { return o.verified !== true; }),
      '货到没到、对不对得上，要有人签这一笔', 'verify'),
    // 2026-09-11 审计：go 从 settle 改成 planexport——开销售结算单的按钮在提货页，结算页里没有开单入口
    pack('sales', '出库单已核定实发，销售结算单还没开',
      outs.filter(function (o) { return (o.wbConfirmed === true || o.wxStatus === 'done') && o.saleSettleStatus !== 'settled'; }),
      '开单即结算，拖着这笔销售额一直挂在暂估上', 'planexport'),
    // go 从 list 改成 saleinvoice（销项发票批量回填页）；直发单（业务经理直录）也要开销项票
    pack('sales', '已结算，销项发票还没开',
      live.filter(function (o) {
        return (o.mode === 'out' || o.mode === 'direct') && o.saleSettleStatus === 'settled' && o.saleInvoiceStatus !== 'invoiced';
      }), '', 'saleinvoice'),
    pack('purchase', '采购单还没跟建龙对结算',
      ins.filter(function (o) { return o.settleStatus !== 'settled'; }),
      '没对结算的按当日指导价暂估，库存占用是估数', 'settle'),
    pack('purchase', '已结算，进项发票还没核销',
      ins.filter(function (o) {
        return o.settleStatus === 'settled' && o.invoiceStatus !== 'invoiced';
      }), '', 'invoice')
  ].filter(function (x) { return x.n > 0; });
}

// ── 我的待办 ─────────────────────────────────────────────────────
// 用户 2026-08-31 定：「一笔完整的业务流程如果没有做，要提醒。而不是挂起不管了。」
// 所以这里**不限区间**，全量扫——挂了三个月的那一笔，正是最该被提醒的。
//
// 业务岗只看卡在自己这儿的；领导看全链：先是等他批的，后面按角色列出别人卡着的。
// 运维顶班，看全链但不带审批。
// 本月装订情况：只在自然月最后 3 天返回数，其余时候返回 null（口径同 export 的 binderRows）
function binderStat(orders, today) {
  const ym = String(today).slice(0, 7);
  const d = new Date(today + 'T00:00:00Z');
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  if (last - d.getUTCDate() > 2) return null;          // 不到最后 3 天不提
  const list = (orders || []).filter(function (o) {
    return o && o.voided !== true && o.mode === 'out' && String(o.date || '').slice(0, 7) === ym;
  });
  if (!list.length) return null;
  let miss = 0;
  list.forEach(function (o) {
    const wb = (Array.isArray(o.warehouseBills) && o.warehouseBills.length)
      ? o.warehouseBills : (o.warehouseBill && o.warehouseBill.at ? [o.warehouseBill] : []);
    const wx = Array.isArray(o.wenxiBills) ? o.wenxiBills : [];
    const stamped = wb.length > 0 || wx.some(function (b) { return (b.stamp || []).length || (b.bill || []).length; });
    const photos = !wx.length || wx.every(function (b) { return (b.head || []).length && (b.tail || []).length; });
    if (!stamped || !photos) miss++;
  });
  return { ym: ym, n: list.length, miss: miss };
}

// 装订两本：出库单一本、提货单一本（2026-09-19 用户拍板分开装）。各自算齐/缺 + 读装订标记。
// 判据：出库单齐＝有盖章件(库房盖章单 warehouseBills 或 wenxiBills.stamp/bill) 且 车头车尾照全；
//       提货单齐＝盖章提货单照片已传（wenxiBills[].bill，每车都有）。
function binderJudge(o) {
  const wb = (Array.isArray(o.warehouseBills) && o.warehouseBills.length)
    ? o.warehouseBills : (o.warehouseBill && o.warehouseBill.at ? [o.warehouseBill] : []);
  const wx = Array.isArray(o.wenxiBills) ? o.wenxiBills : [];
  const stamped = wb.length > 0 || wx.some(function (b) { return (b.stamp || []).length || (b.bill || []).length; });
  const photos = !wx.length || wx.every(function (b) { return (b.head || []).length && (b.tail || []).length; });
  const pickupOk = wx.length > 0 && wx.every(function (b) { return (b.bill || []).length; });
  return { stamped: stamped, photos: photos, outOk: stamped && photos, pickupOk: pickupOk };
}
// 读某月某类的装订标记；集合还没建（第一次用）时返回 null，不报错
async function binderMark(ym, type) {
  try {
    const r = await db.collection('binder_marks').doc(ym + '_' + type).get();
    return (r && r.data) || null;
  } catch (err) { return null; }
}
function markView(mk, curN) {
  if (!mk || mk.marked !== true) return { marked: false, markedCount: 0, hasNew: false };
  const c = Number(mk.count || 0);
  return { marked: true, markedBy: mk.byName || mk.by || '', markedAt: mk.at || null,
    markedCount: c, hasNew: curN > c };   // 标记后又补了单：只提示，不动他标过的状态
}

// 装订清单页要的数：这个月几张单、两本各自齐/缺 + 装订标记
async function actQBinder(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (['keeper', 'boss', 'admin'].indexOf(me.role) < 0) return fail('装订清单由库管导出');
  const ym = String((e && e.ym) || '').slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(ym)) return fail('请选择要装订的月份');
  const list = (await getAllOrders({ voided: _.neq(true), mode: 'out' }, 'date', 'asc'))
    .filter(function (o) { return String(o.date || '').slice(0, 7) === ym; });
  const n = list.length;
  let outMissStamp = 0, outMissPhoto = 0, outOk = 0, pickupOk = 0, pickupMiss = 0;
  list.forEach(function (o) {
    const j = binderJudge(o);
    if (!j.stamped) outMissStamp++;
    else if (!j.photos) outMissPhoto++;
    else outOk++;
    if (j.pickupOk) pickupOk++; else pickupMiss++;
  });
  const outMk = markView(await binderMark(ym, 'out'), n);
  const pickupMk = markView(await binderMark(ym, 'pickup'), n);
  return done({ ym: ym, n: n,
    out: Object.assign({ n: n, ok: outOk, missStamp: outMissStamp, missPhoto: outMissPhoto, miss: outMissStamp + outMissPhoto }, outMk),
    pickup: Object.assign({ n: n, ok: pickupOk, miss: pickupMiss }, pickupMk) });
}

// 标记「已装订」/撤销：库管、运维能标（装订是库管的活），领导只读。记谁标、何时、当时几张，留痕可撤。
async function actMarkBinder(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (['keeper', 'admin'].indexOf(me.role) < 0) return fail('只有库管、运维能标记装订');
  const ym = String((e && e.ym) || '').slice(0, 7);
  const type = (e && e.type) === 'pickup' ? 'pickup' : (e && e.type) === 'out' ? 'out' : '';
  if (!/^\d{4}-\d{2}$/.test(ym) || !type) return fail('参数不对');
  const list = (await getAllOrders({ voided: _.neq(true), mode: 'out' }, 'date', 'asc'))
    .filter(function (o) { return String(o.date || '').slice(0, 7) === ym; });
  const n = list.length;
  if (!n) return fail('这个月没有出库单，不用装订');
  const id = ym + '_' + type;
  const prev = await binderMark(ym, type);
  const entry = { action: 'mark', by: me.name || '', at: new Date(), count: n };
  const history = (prev && Array.isArray(prev.history) ? prev.history : []).concat([entry]);
  const doc = { _id: id, ym: ym, type: type, marked: true, by: me._openid || '', byName: me.name || '',
    at: new Date(), count: n, history: history };
  try {
    await db.collection('binder_marks').doc(id).set({ data: doc });
  } catch (err) { console.error('binder标记失败', err); return diagFail('标记没存上', err); }
  await oplog(me, '标记装订', (type === 'out' ? '出库单' : '提货单') + ' ' + ym + '，' + n + ' 张');
  return done({ ok: true });
}
async function actUnmarkBinder(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (['keeper', 'admin'].indexOf(me.role) < 0) return fail('只有库管、运维能撤销装订标记');
  const ym = String((e && e.ym) || '').slice(0, 7);
  const type = (e && e.type) === 'pickup' ? 'pickup' : (e && e.type) === 'out' ? 'out' : '';
  if (!/^\d{4}-\d{2}$/.test(ym) || !type) return fail('参数不对');
  const id = ym + '_' + type;
  const prev = await binderMark(ym, type);
  if (!prev || prev.marked !== true) return fail('这本还没标过装订');
  const entry = { action: 'unmark', by: me.name || '', at: new Date(), count: Number(prev.count || 0) };
  const history = (Array.isArray(prev.history) ? prev.history : []).concat([entry]);
  try {
    await db.collection('binder_marks').doc(id).update({ data: { marked: false, history: history, unmarkBy: me.name || '', unmarkAt: new Date() } });
  } catch (err) { console.error('binder撤销失败', err); return diagFail('撤销没存上', err); }
  await oplog(me, '撤销装订标记', (type === 'out' ? '出库单' : '提货单') + ' ' + ym);
  return done({ ok: true });
}

async function actQTodo(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (me.role === 'guest') return fail('无权查看');
  // 运维「切换页签视图」看某个岗位时，待办也要按那个岗位分（马超 2026-09-11：
  // 「是谁的待办，就在谁的待办显示」——原来服务端只认真实身份 admin，四个视角的「我的待办」一模一样）。
  // 只有真实身份是运维才认 as；别的岗位传了也不理，免得谁都能冒充别人的视角。
  const AS_OK = ['boss', 'keeper', 'purchase', 'sales', 'wenxi'];
  const viewRole = (me.role === 'admin' && e && AS_OK.indexOf(e.as) >= 0) ? e.as : me.role;

  // 性能优化（09-10）：出库/直发已开完销项发票的 = 全链走完，不再进待办，DB 层排除
  // 入库单量级小且终态条件复杂（采购结算+进项发票两步独立），全拉代价可控
  var _r = await Promise.all([
    getAllOrders({ voided: _.neq(true), mode: _.in(['out', 'direct']), saleInvoiceStatus: _.neq('invoiced') }, 'date', 'asc'),
    getAllOrders({ voided: _.neq(true), mode: 'in' }, 'date', 'asc'),
    (async function () {
      var out = [];
      try {
        for (var skip = 0; skip < 200000; skip += 500) {
          var pr = await db.collection(PLANS)
            .where({ status: _.in(['customer_submitted', 'pending', 'approved', 'locked']) })
            .orderBy('createTime', 'asc').skip(skip).limit(500).get();
          var d = pr.data || [];
          out = out.concat(d);
          if (d.length < 500) break;
        }
      } catch (err) { /* 集合还没建 */ }
      return out;
    })()
  ]);
  let orders = _r[0].concat(_r[1]);
  let plans = _r[2];

  // 业务经理只算归自己的单和计划；客户提的（认领池）保留给所有业务经理（09-09 第 20 条）
  if (salesScope(me)) {
    orders = orders.filter(function (o) { return ownsSales(me, o); });
    plans = plans.filter(function (p) { return p.status === 'customer_submitted' || ownsSales(me, p); });
  }
  const all = chainPending(orders, plans);
  const role = viewRole;
  let mine = [], others = [];

  if (role === 'boss' || role === 'admin') {
    // 领导那一档：等他批的东西。计划、改单、人员注册三种，各自去各自的页。
    const waitPlan = plans.filter(function (p) { return p.status === 'pending'; });
    // 待审的计划没有业务日期，压单天数从提交时间算
    const ds = waitPlan.map(function (p) { return daysSince(p.date || p.createTime || ''); });
    if (waitPlan.length) {
      mine.push({ who: role, whoName: ROLE_LABEL[role], label: '需用计划等我审批',
        hint: '批了库管才能导提货单', go: 'planapprove',
        n: waitPlan.length,
        weight: Number(waitPlan.reduce(function (a, p) { return a + Number(p.totalWeight || 0); }, 0).toFixed(3)),
        maxDays: ds.length ? Math.max.apply(null, ds) : 0, items: [] });
    }
    // 性能优化（09-10）：改单申请 + 待审注册并行查
    var _bossQ = await Promise.all([
      db.collection(REQUESTS).where({ status: 'pending' }).limit(200).get().catch(function () { return { data: [] }; }),
      db.collection(USERS).where({ status: 'pending' }).limit(200).get().catch(function () { return { data: [] }; })
    ]);
    // 等了几天：只报「最早那一位/那一张」等了多久，超过 1 天才提——当天提交的不用催（规格③C）。
    // 注册和改单分两行，不并成一个数：批人和批单是两种事，并在一起看不出哪种在等。
    var _waited = function (list, key) {
      var ds = (list || []).map(function (x) {
        var t = x && x[key] ? new Date(x[key]).getTime() : 0;
        return t ? Math.floor((Date.now() - t) / 86400000) : 0;
      });
      return ds.length ? Math.max.apply(null, ds) : 0;
    };
    var nq = (_bossQ[0].data || []).length;
    var dq = _waited(_bossQ[0].data, 'createTime');
    if (nq) mine.push({ who: role, whoName: ROLE_LABEL[role], label: '改单申请等我审批',
      hint: dq >= 1 ? ('最早一张已等 ' + dq + ' 天') : '', go: 'approve', n: nq, weight: 0, maxDays: dq, items: [] });
    var nu = (_bossQ[1].data || []).length;
    var du = _waited(_bossQ[1].data, 'applyTime');
    if (nu) mine.push({ who: role, whoName: ROLE_LABEL[role], label: '有人注册等我通过',
      hint: du >= 1 ? ('最早一位已等 ' + du + ' 天，不通过他进不来') : '不通过他进不来',
      go: 'approve', n: nu, weight: 0, maxDays: du, items: [] });
    // 2026-09-19 马超实机反馈修：admin 原来把整条链也塞进 mine（concat all），
    // 于是同一单在「我的待办」和「其他环节待办」各显一次，用户以为角色隔离漏了。
    // 判据：「我的待办」= 我必须亲手做的事。admin 亲手做的只有上面 push 的那几项
    //（计划/改单/注册审批、解封没改、实发对不上、本月装订）；链路类一律只进 others、按岗标名，
    // 运维照样看得见（在「其他环节待办」里标着物采/业务/库管），一条没少。boss 本来就没 concat，不动。
    others = all;                       // 全链，每条自己带 whoName
  } else {
    mine = all.filter(function (x) { return x.who === role; });
    // 马超 2026-09-13：「我的」只放自己的；别人的活也要看得见（否则催不动人），
    // 但**只看跟自己这条链有关的**——业务经理不该看到进项票核销，物采不该看到销项票和客户计划。
    const MY_CHAINS = {
      keeper:   ['sale', 'buy'],   // 库管两条链都在：他导提货单、确认盖章单，也导到货通知单
      wenxi:    ['sale'],          // 闻喜库只管出库
      sales:    ['sale'],
      purchase: ['buy']
    };
    const mc = MY_CHAINS[role] || ['sale', 'buy'];
    others = all.filter(function (x) { return x.who !== role && mc.indexOf(x.chain) >= 0; });
  }

  // 已解封待修正的单（2026-09-18）：账是开着的，不能没人管。超过 24 小时没改就催。
  if (role === 'boss' || role === 'admin') {
    const opens = await unsealedOpen();
    if (opens.length) {
      const stale = opens.filter(function (o) { return o.unsealAt && (Date.now() - new Date(o.unsealAt).getTime()) > 24 * 3600 * 1000; }).length;
      mine.push({ who: role, whoName: ROLE_LABEL[role], label: '有单据解封后还没改',
        hint: opens.length + ' 张处于已解封状态' + (stale ? ('，其中 ' + stale + ' 张超过 24 小时，改完请重新封账') : ''),
        go: 'approve', n: opens.length, weight: 0, maxDays: 0, items: [] });
    }
  }
  // 实发和计划对不上的单：**知会，不是待批**。文案里写明"看过点一下就行"，
  // 免得领导以为不处理就卡着别人（2026-09-18 口径：事前可以拦，事后只能记）。
  if (role === 'boss' || role === 'admin') {
    const al = await actualAlertsOpen();
    if (al.length) {
      mine.push({ who: role, whoName: ROLE_LABEL[role], label: '有实发和计划对不上的单',
        hint: al.length + ' 张已照实记录，不用审批，看过点一下「知道了」就消',
        go: 'list', n: al.length, weight: 0, maxDays: 0, items: [] });
    }
  }
  // 月末装订提醒（2026-09-18 马超：单位要求每个自然月装订一本盖章的出库单、提货单）。
  // 每月最后 3 天给库管（领导、运维同看）；本月一张出库单都没有就不提。
  if (role === 'keeper' || role === 'boss' || role === 'admin') {
    const b = binderStat(orders, beijingToday());
    if (b) {
      mine.push({ who: role, whoName: ROLE_LABEL[role], label: '本月出库单该装订了',
        hint: b.miss ? ('共 ' + b.n + ' 张，其中 ' + b.miss + ' 张缺盖章件') : ('共 ' + b.n + ' 张，都已盖章齐'),
        go: 'binder', n: b.n, weight: 0, maxDays: 0, items: [] });
    }
  }
  const maxD = mine.concat(others).reduce(function (a, x) { return Math.max(a, x.maxDays || 0); }, 0);
  return done({
    role: role, roleName: ROLE_LABEL[role] || role,
    mine: mine, others: others,
    total: mine.reduce(function (a, x) { return a + x.n; }, 0),
    maxDays: maxD
  });
}

async function actQTrace(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!isBoss(me)) return fail('人员工作量仅领导可看');
  const start = String(e.start || '').slice(0, 10);
  const end = String(e.end || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    return fail('起止日期不对');
  }
  // 日志时间戳是 UTC 存的，区间按北京时间的零点到二十四点折算
  const t0 = new Date(start + 'T00:00:00.000+08:00').getTime();
  const t1 = new Date(end + 'T23:59:59.999+08:00').getTime();
  const inR = function (t) {
    if (!t) return false;
    const x = new Date(t).getTime();
    return x >= t0 && x <= t1;
  };

  // 谁干了什么，按 人+岗 归集。同一个人换过岗就算两行——那本来就是两段工作。
  const bag = {};
  function bump(by, byRole, act) {
    const name = String(by || '').trim();
    if (!name || !act) return;
    const key = name + '|' + (byRole || '');
    if (!bag[key]) bag[key] = { name: name, role: byRole || '', roleName: ROLE_LABEL[byRole] || '', total: 0, acts: {} };
    bag[key].total++;
    bag[key].acts[act] = (bag[key].acts[act] || 0) + 1;
  }

  // 同一个动作会在两头各留一条：单据上记一条，计划的时间线上再记一条镜像。
  // 时间线要完整所以两头都得留，但**算工作量时只能算一次**，否则每个人的笔数都翻倍。
  // 规矩定死：单据那头是主，计划那头只补单据上没有的三件事（提计划、批计划、导提货单）。
  const SKIP_ON_ORDER = {
    '需用计划批准生成': 1,     // 这条记的是单子怎么来的，是溯源不是工作量；批准本身算在计划那头
    '确认导出提货申请单': 1    // 与计划那头的「导出提货申请单发库房」是同一次操作
  };
  const COUNT_ON_PLAN = {
    '提交需用计划': 1, '批准计划': 1, '驳回计划': 1, '导出提货申请单发库房': 1
  };

  // ① 单据日志。按 date 拉一段带缓冲的窗口：8-27 的单可能 8-30 才开结算单，
  //    只按 date 卡区间会把这条漏掉，所以往前多取 60 天再按日志时间筛。
  const from = beijingShift(start, -60);
  const ords = await db.collection(ORDERS)
    .where({ date: _.gte(from).and(_.lte(end)) })
    .field({ logs: true, mode: true, code: true, date: true, party: true, voided: true,
             verified: true, settleStatus: true, saleSettleStatus: true, saleInvoiceStatus: true,
             // chainPending 要判「盖章单齐没齐」（读 items[].truck / truck / warehouseBills）和
             // 「进项发票核了没」（读 invoiceStatus）。以前这四个没投影，多车单被判成齐了、
             // 发票那档永远等于全部已结算入库单——报告和「我的待办」两页两说（2026-09-02 通篇查抓到）
             warehouseBill: true, warehouseBills: true, items: true, truck: true, invoiceStatus: true,
             wbRequired: true, totalWeight: true, channel: true })
    // 加 orderBy：不写的话超过 1000 条时截掉的是哪一批不确定，同一份报告跑两次数可能不一样
    .orderBy('date', 'desc').orderBy('_id', 'asc')
    .limit(1000).get().catch(function () { return { data: [] }; });
  const orders = ords.data || [];
  orders.forEach(function (o) {
    (o.logs || []).forEach(function (l) {
      if (!l || SKIP_ON_ORDER[l.act]) return;
      if (inR(l.t)) bump(l.by, l.byRole, l.act);
    });
  });

  // ② 计划时间线。
  // 原来只 `orderBy('createTime','desc').limit(500)`——计划累计过 500 条之后，查上个月的月报，
  // 业务经理提计划、领导批计划、库管导提货单三类全部显示 0，看的人只会以为这几个人
  // 那个月没干活，而且不会报错（2026-08-30 巡检抓到）。
  //
  // 不按 createTime 圈区间：计划的动作（批准、导提货单、传盖章单）可能远晚于建单，
  // 按建单时间圈会把「这个月才批的上个月的计划」漏掉。计划一天也就几张，
  // 分批全量取完最稳；上限 5000 条够好几年，真到那时候再说。
  let plans = [];
  try {
    for (let sk = 0; sk < 5000; sk += 500) {
      const pr = await db.collection(PLANS)
        .orderBy('createTime', 'desc').orderBy('_id', 'asc').skip(sk).limit(500).get();
      const d = pr.data || [];
      plans = plans.concat(d);
      if (d.length < 500) break;
    }
  } catch (err) { plans = []; }
  plans.forEach(function (p) {
    (p.logs || []).forEach(function (l) {
      if (!l || !COUNT_ON_PLAN[l.act]) return;   // 其余都是单据日志的镜像，不重复计
      if (inR(l.t)) bump(l.by, l.byRole, l.act);
    });
  });

  // ③ oplogs（指导价、厂库存、批量导入这些挂不到单据上的）
  try {
    const ol = await db.collection(OPLOGS)
      .where({ ymd: _.gte(start).and(_.lte(end)) }).limit(1000).get();
    (ol.data || []).forEach(function (l) { bump(l.by, l.byRole, l.act); });
  } catch (err) { /* 集合还没建，当没有 */ }

  const people = Object.keys(bag).map(function (k) {
    const x = bag[k];
    x.key = k;          // name|role，前端列表拿它当 key——光用姓名的话，换过岗的人两行同名会串位
    x.acts = Object.keys(x.acts).map(function (a) { return { act: a, n: x.acts[a] }; })
      .sort(function (a, b) { return b.n - a.n; });
    return x;
  }).sort(function (a, b) { return b.total - a.total; });

  // ---------- 卡在哪一环 ----------
  // 算法抽进了 chainPending()：经营报告和「我的待办」用的是同一份。
  // 各写一份的话，加一环、改一句提示就得改两处，早晚分叉（自检表 3.55）。
  const pending = chainPending(orders, plans);

  return done({ start: start, end: end, people: people, pending: pending });
}

async function getAllOrders(where, field, dir) {
  const out = [];
  for (let skip = 0; skip < 200000; skip += 1000) {
    const r = await db.collection(ORDERS).where(where)
      // 不下发 logs 和 photos：这两个数组只在单据详情页用（那里单独取一张单），
      // 却占了整个文档的大头，而 qOrders 是全量下发的。返回包超过云函数上限之后，
      // 库存页、经营报告、出库登记页会在同一天一起报错，且报的是通用文案，看不出是撑爆了。
      .field({ logs: false, photos: false })
      .orderBy(field || 'date', dir || 'asc').orderBy('_id', 'asc').skip(skip).limit(1000).get();
    const d = r.data || [];
    out.push.apply(out, d.map(withShowCode));
    if (d.length < 1000) break;
  }
  return out;
}
async function getAllPricesRaw() {
  const out = [];
  for (let skip = 0; skip < 200000; skip += 1000) {
    const r = await db.collection(PRICES).orderBy('date', 'desc').orderBy('_id', 'asc').skip(skip).limit(1000).get();
    const d = r.data || [];
    out.push.apply(out, d);
    if (d.length < 1000) break;
  }
  return out;
}

// 所有非作废单据（可带筛选），前端 price.js / 库存 / 结算预结算 / 补价体检都用它
async function actQOrders(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!isInternal(me)) return fail('无权查看单据');   // 客户/闻喜库不给单据全量（原来只判 isActive）
  const rows = await getAllOrders(buildOrderWhere(e), 'date', 'asc');
  return done(rows.map(function (o) { return scrubOrder(me, o); }));   // 只擦别人的客户/售价，成本与吨数保留
}
// 全部报价原始文档（前端自行 expandPrices）
async function actQPrices(me) {
  if (!isActive(me)) return fail('账号未启用');
  if (!isInternal(me)) return fail('无权查看指导价');
  return done(await getAllPricesRaw());
}
// 看板：结存/本月/销售三个聚合 + 缺凭证/未结算两个计数 + 最近 5 车。start/end 由前端按本地月份传入
// 看板一次把要的东西全带回来（2026-08-30 查卡顿时加的）。
//
// 原来看板首屏并发发四次云函数调用：qStock、qOrders、qPrices、getConfig。
// **一次往返热实例两三百毫秒、冷启动一到三秒**，四次里只要有一次赶上冷启动，
// 整页就卡在那儿等。合成一次之后只赌一次冷启动。
//
// 返回包会大一些（带全量单据），但单据早就 field 掉了 logs 和 photos，
// 眼下二三十张单不成问题。真到单据几千张、返回包顶到上限那天，
// 这里要改成「聚合照旧一次带回，单据分页另取」——留个话在这儿。
async function actQBoot(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  const [stock, orders, prices, config] = await Promise.all([
    actQStock(me, e),
    actQOrders(me, {}),
    actQPrices(me),
    actGetConfig(me)
  ]);
  // 里面任何一个失败都原样把它的失败带出去，别让看板拿着半份数据画出个错的红线
  const bad = [stock, orders, prices, config].filter(function (x) { return x && x.ok === false; })[0];
  if (bad) return bad;
  return done({
    stock: stock.data, orders: orders.data, prices: prices.data, config: config.data
  });
}

async function actQStock(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!isInternal(me)) return fail('无权查看看板');
  const start = String(e.start || ''), end = String(e.end || '');
  const [agg, mon, sale, miss, pend, unbilled, day, rec] = await Promise.all([
    db.collection(ORDERS).aggregate()
      .match({ voided: _.neq(true), mode: _.in(['in', 'out']) })
      .unwind('$items')
      .group({
        _id: '$items.spec',
        inW:  $.sum($.cond({ if: $.eq(['$mode', 'in']),  then: '$items.weight', else: 0 })),
        outW: $.sum($.cond({ if: $.eq(['$mode', 'out']), then: '$items.weight', else: 0 })),
        inP:  $.sum($.cond({ if: $.eq(['$mode', 'in']),  then: '$items.pieces', else: 0 })),
        outP: $.sum($.cond({ if: $.eq(['$mode', 'out']), then: '$items.pieces', else: 0 }))
      })
      .limit(1000).end(),
    db.collection(ORDERS).aggregate()
      .match({ voided: _.neq(true), date: _.gte(start).and(_.lte(end)) })
      // 按 mode + 车牌分组。原来只按 mode 分组、把单据条数当车数——
      // 那是「一单一车」，而一张提货单可以派两辆车
      //（2026-08-28 看板把 3 车印成 2 车就是这么来的）。
      // 这里的计数现在是「该车牌在这个方向上跑了几趟」，含义变了，别再按单数读。
      // 车牌原样带回前端，由 utils/cars.js 统一折算车次：
      // 同一个车牌值出现在 N 张单里就是 N 趟，一格里塞了两个车牌就乘 2。
      .group({ _id: { mode: '$mode', truck: '$truck' },
               cars: $.sum(1), w: $.sum('$totalWeight') })
      .limit(1000).end(),
    // 应收 = 出库(mode:'out')未回款的销售额，对内保供 + 对外销售都算(不按 channel 过滤)。
    // 绝不含直发！直发未回款已由前端 directOcc 按「采购成本」计一次，这里若再按销售额计一次，
    // 同一笔直发就被双算(成本+售价)、占用虚高、480 万红线误报。所以这里只挑 out。
    // 回款汇总是全公司口径，领导、业务经理、物采都看（马超 2026-09-17 定，别按人拆）
    db.collection(ORDERS).aggregate()
      .match({ voided: _.neq(true), mode: 'out' })
      .group({ _id: '$payStatus', s: $.sum('$totalSale') })
      .limit(1000).end(),
    // 缺凭证只数采购侧（入库/直发）：销售单不要求磅单照片（用户拍板），
    // 不排除的话每张没照片的销售单都永久挂在「缺凭证」里，这个数归不了零。
    db.collection(ORDERS).where({ voided: _.neq(true), todoSealed: _.neq(true), mode: _.neq('out'), photos: [] }).count(),
    // 未结算单数：只数采购侧（入库/直发）。销售单(out)建单即 settleStatus:'none' 且永不被结算，
    // 若不排除，会把全部销售单永久算进「未结算」，这个数字永远归不了零、看板长期虚高。
    db.collection(ORDERS).where({ voided: _.neq(true), todoSealed: _.neq(true), mode: _.neq('out'), settleStatus: _.neq('settled') }).count(),
    // 未开票单数：只数采购侧、且「已结算」的（结算完才轮到开票）。invoiceStatus 非 'invoiced'
    // 即未开票（老单没这字段=从没核销过，_.neq 也会算进来，正合口径）。
    db.collection(ORDERS).where({ voided: _.neq(true), todoSealed: _.neq(true), mode: _.neq('out'), settleStatus: 'settled', invoiceStatus: _.neq('invoiced') }).count(),
    // 在库趋势：按发货日聚合入库/出库吨（直发不进库、不计），前端累计成每日在库曲线
    db.collection(ORDERS).aggregate()
      .match({ voided: _.neq(true), mode: _.in(['in', 'out']) })
      .group({
        _id: '$date',
        inW:  $.sum($.cond({ if: $.eq(['$mode', 'in']),  then: '$totalWeight', else: 0 })),
        outW: $.sum($.cond({ if: $.eq(['$mode', 'out']), then: '$totalWeight', else: 0 }))
      })
      .limit(1000).end(),
    // 「最近 5 车」按岗位口径（同 qFlow）：物采只看进货，不然点进出库单详情会被拒
    db.collection(ORDERS).where(Object.assign({ voided: _.neq(true) }, flowModes(me) ? { mode: _.in(flowModes(me)) } : {}))
      .orderBy('createTime', 'desc').limit(5).get()
  ]);
  // 累计成每日在库（截止当日的净在库），按日期升序
  const dayRows = (day.list || [])
    .map(r => ({ date: String(r._id || ''), inW: Number(r.inW || 0), delta: (Number(r.inW || 0) - Number(r.outW || 0)) }))
    .filter(r => r.date)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  let run = 0;
  // tons=截止当日在库(累计)，inW=当日进货吨，拖动曲线时气泡要用
  const trend = dayRows.map(d => { run += d.delta; return { date: d.date, tons: Number(run.toFixed(3)), inW: Number(d.inW.toFixed(3)) }; });
  return done({
    specAgg: agg.list || [], monAgg: mon.list || [], saleAgg: sale.list || [],
    missTotal: miss.total || 0, pendTotal: pend.total || 0, unbilledTotal: unbilled.total || 0,
    // 「最近 5 车」是原始单据，跟 qOrders 同一道边界，下发前过 scrubOrder
    trend: trend, recent: (rec.data || []).map(function (o) { return scrubOrder(me, o); })
  });
}
// 客户视图：只回各规格现货结存（入库−出库），一个字段的钱/流水/客户名都不带
async function actGuestStock(me) {
  if (!isActive(me)) return fail('账号未启用');
  const agg = await db.collection(ORDERS).aggregate()
    .match({ voided: _.neq(true), mode: _.in(['in', 'out']) })
    .unwind('$items')
    .group({
      _id: '$items.spec',
      inW:  $.sum($.cond({ if: $.eq(['$mode', 'in']),  then: '$items.weight', else: 0 })),
      outW: $.sum($.cond({ if: $.eq(['$mode', 'out']), then: '$items.weight', else: 0 })),
      inP:  $.sum($.cond({ if: $.eq(['$mode', 'in']),  then: '$items.pieces', else: 0 })),
      outP: $.sum($.cond({ if: $.eq(['$mode', 'out']), then: '$items.pieces', else: 0 }))
    })
    .limit(1000).end();
  // 铁律9（2026-09-06）：客户看到的是「可用」= 结存 − 已提交/待批的计划预留，不是毛结存。
  // 下计划那一刻就从现货里减掉，别让客户按虚高的数下单（出过货错到厂的事故）。
  // 对账要的物理结存另走 stockLeftBySpec（不扣预留），两个数不同名不同用途，别混。
  const reserved = await livePlanReservedBySpec();
  // 只发有货的规格：负结存(超卖)、零、以及被计划占满的，一律在服务端丢掉，不让客户看到
  const specs = (agg.list || [])
    .map(r => {
      const spec = String(r._id || '');
      const rv = reserved[spec] || { w: 0, p: 0 };
      return {
        spec: spec,
        left: Number((((r.inW || 0) - (r.outW || 0)) - rv.w).toFixed(3)),
        pieces: Math.max(0, ((r.inP || 0) - (r.outP || 0)) - rv.p)
      };
    })
    .filter(s => s.left > 0.0005);
  // 已锁货另算一份给客户看「已锁 X 吨」——现货 left 已扣掉它（reserved 含 locked）
  const lockedMap = await lockedReservedBySpec();
  const locked = Object.keys(lockedMap).map(function (k) {
    return { spec: k, weight: Number(lockedMap[k].w.toFixed(3)), pieces: Math.max(0, Math.round(lockedMap[k].p)) };
  }).filter(function (x) { return x.weight > 0.0005 || x.pieces > 0; });
  return done({ specs: specs, locked: locked });
}

// 客户·行情播报：只吐「涨跌方向和幅度」(公开行情、差值)。**建龙报价 mill 是绝对价、减去价差=我方入库价，绝不发给客户**(2026-09-19 用户纠正：mill 不是公开价、是建龙给我们的价)。
// 近 7 天走货、进货底价、价差、加权成本、货值一律不出服务端——那是内部信息。
// **现货吨数是个例外**：2026-09-03 用户明确要给客户看（现货页搜索框就写着「查型号看余量」），
// 由 actGuestStock 发。这里不发，只是因为行情播报这一条用不着，不是「吨数不许出服务端」。
// 别看见这行注释就去把 actGuestStock 的 left 删掉。
async function actGuestQuotes(me) {
  if (!isActive(me)) return fail('账号未启用');
  const now = new Date();
  const [invAgg, priceDocs] = await Promise.all([
    db.collection(ORDERS).aggregate()
      .match({ voided: _.neq(true), mode: _.in(['in', 'out']) })
      .unwind('$items')
      .group({ _id: '$items.spec',
        inW:  $.sum($.cond({ if: $.eq(['$mode', 'in']),  then: '$items.weight', else: 0 })),
        outW: $.sum($.cond({ if: $.eq(['$mode', 'out']), then: '$items.weight', else: 0 })) })
      .limit(1000).end(),
    db.collection(PRICES).orderBy('date', 'desc').limit(400).get()
  ]);
  const diaOf = s => { const m = String(s).match(/(\d+(?:\.\d+)?)/); return m ? Number(m[1]) : 0; };
  const catOf = s => { s = String(s); return s.indexOf('盘螺') >= 0 ? '盘螺' : (s.indexOf('高线') >= 0 || s.indexOf('线材') >= 0 ? '高线' : '螺纹钢'); };
  // 每个「品类|直径」按日期收 mill（一天一条，直接取）
  const pk = {};
  (priceDocs.data || []).forEach(doc => {
    const dt = String(doc.date || ''); if (!dt) return;
    if (doc.mirrorOf) return;   // 跳过周末镜像（=周五同值），否则最新两期同值、涨跌永远算成 0
    // 兼容老的「一条一个规格」扁平记录：前端 expandPrices 有这一路，这边没有的话，
    // 只存在老格式里的品类直径会取不到价，客户行情页显示「挂牌价 0、持平」。
    const list = (doc.items && doc.items.length) ? doc.items
               : (doc.diameter !== undefined ? [doc] : []);
    list.forEach(it => {
      const mill = Number(it.mill || 0); if (!(mill > 0)) return;
      const key = String(it.category || '') + '|' + Number(it.diameter);
      if (!pk[key]) pk[key] = {};
      if (pk[key][dt] === undefined) pk[key][dt] = mill;   // desc 遍历，同日只保留先到的
    });
  });
  const millInfo = {};
  Object.keys(pk).forEach(key => {
    const dates = Object.keys(pk[key]).sort();            // 升序
    const n = dates.length;
    const last = pk[key][dates[n - 1]];
    const prev = n >= 2 ? pk[key][dates[n - 2]] : last;
    const chg = last - prev;
    millInfo[key] = { mill: Math.round(last), chg: Math.round(chg), dir: chg > 0 ? 'up' : (chg < 0 ? 'down' : 'flat') };
  });
  const items = (invAgg.list || []).map(r => {
    const spec = String(r._id || '');
    const remain = Number(((r.inW || 0) - (r.outW || 0)).toFixed(3));
    if (remain <= 0.0005) return null;
    const key = catOf(spec) + '|' + diaOf(spec);
    const mi = millInfo[key] || { mill: 0, chg: 0, dir: 'flat' };
    // 游客只给「挂牌价涨跌」这类公开行情，绝不发我们的现货吨数、近 7 天走货、紧俏标记
    // ——那是内部库存与销售节奏，泄给客户等于亮底牌（与 guestStock 不发吨数同口径）。
    // 2026-09-19 用户定：建龙报价 mill(绝对价、减价差=我方入库价)不给客户；只发涨跌 chg/dir(公开行情、差值)。
    return { spec: spec, dia: diaOf(spec), cat: catOf(spec),
      chg: mi.chg, dir: mi.dir };
  }).filter(Boolean);
  // asOf 是给客户看的「截至哪天」，必须是北京日期。
  // 原来写 now.toISOString() 取的是 UTC 日期，云函数跑在 UTC，
  // 北京 0 点到 8 点之间客户会看到前一天的日期（2026-09-03 用户定：时间一律绑北京）。
  return done({ items: items, asOf: beijingToday() });
}

// 建龙厂库存：只存最新一期（doc LATEST 覆盖写）。内部员工可读，登记岗可更新。
async function actMillStock(me) {
  if (!isActive(me)) return fail('账号未启用');
  const r = await db.collection('millstock').doc('LATEST').get().catch(() => null);
  const d = r && r.data;
  return done({ asOf: (d && d.asOf) || '', rows: (d && d.rows) || [], byName: (d && d.byName) || '' });
}
async function actSaveMillStock(me, e) {
  if (!isActive(me)) return fail('账号未启用，无法更新建龙库存');
  // doc('LATEST').set 是整表覆盖，覆盖即不可恢复。
  if (!isPurchase(me)) return fail('建龙厂库存由物采录入');
  const asOf = String((e && e.asOf) || '').trim();
  const rows = (e && Array.isArray(e.rows)) ? e.rows : [];
  if (!rows.length) return fail('没有可导入的库存数据');
  await db.collection('millstock').doc('LATEST').set({
    data: { asOf: asOf, rows: rows, byName: me.name, createTime: db.serverDate() }
  });
  await oplog(me, '录入建龙厂库存', rows.length + ' 行');
  return done({ ok: true, n: rows.length });
}

// 全局配置（预付额度等）：单例，存在 millstock 集合的 CONFIG 文档里。
// 之所以复用 millstock 集合而不新开 config 集合——微信云集合必须先在控制台建，
// 复用现成集合就免去这一步，也不会因为漏建集合导致保存失败。
// 任何在职账号可读（看板/库存要按额度画红线）；只有领导/运维能改。
// 预付额度批次（马超 2026-09-13：「增加预付额度调整记录」「第一批 100 万还剩 3 万，第二批 50 万还剩多少」）：
// 一批打款一条，存在 CONFIG.fundBatches 里；总额度 = 各批之和。
// 没录过批次的老数据仍按单一 fundLimit 走，两者不混。
function fundBatchesOf(d) {
  const arr = (d && Array.isArray(d.fundBatches)) ? d.fundBatches : [];
  return arr.map(function (b) {
    return { id: String(b.id || ''), date: String(b.date || '').slice(0, 10),
             amount: Number(b.amount || 0), note: String(b.note || ''),
             byName: String(b.byName || ''), at: b.at || null };
  }).filter(function (b) { return b.date && b.amount !== 0; })
    .sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0); });
}
// 期初批次（马超 2026-09-17「现在还得手填」）：上线前只有一个手填总数、没有逐笔记录。
// 没录过批次时，把这个总数当成一笔「期初」，日期取第一张提货单的日子，看板和流水立刻能按批算；
// 第一次记一笔时把它落库，总额度不会因为「只有新录的这一笔」而突然变小。
const FUND_OPEN_ID = 'FB-OPEN';
// 上线前的实际打款（马超 2026-09-16：「8.14 号打的 480 万，9.10 打的 130 万」）。
// 线上那个手填总数正好等于这两笔之和时，直接按这两批显示、落库；对不上才退回「期初」一笔。
const FUND_KNOWN = [
  { id: 'FB-20260814', date: '2026-08-14', amount: 4800000, note: '第一批预付（上线前）' },
  { id: 'FB-20260910', date: '2026-09-10', amount: 1300000, note: '第二批预付（上线前）' }
];
async function fundOpening(d) {
  const list = await fundOpeningList(d);
  return list.length ? list : null;
}
async function fundOpeningList(d) {
  if (!d || !(Number(d.fundLimit) > 0) || fundBatchesOf(d).length) return [];
  if (Math.abs(fundSum(FUND_KNOWN) - Number(d.fundLimit)) < 0.005) {
    return FUND_KNOWN.map(function (b) { return Object.assign({ byName: String(d.byName || ''), at: null, opening: true }, b); });
  }
  const one = await fundOpeningOne(d);
  return one ? [one] : [];
}
async function fundOpeningOne(d) {
  const r = await db.collection(ORDERS).where({ mode: _.in(['in', 'direct']), voided: _.neq(true) })
    .orderBy('date', 'asc').limit(1).field({ date: true }).get().catch(function () { return { data: [] }; });
  const first = String(((r.data || [])[0] || {}).date || '').slice(0, 10);
  return { id: FUND_OPEN_ID, date: isRealYMD(first) ? first : beijingToday(), amount: Number(d.fundLimit),
           note: '期初：上线前累计预付（可按实际打款拆成几批后删掉这条）', byName: String(d.byName || ''), at: null, opening: true };
}
// 只改这几个字段，CONFIG 里别的配置原样留着（原来用 set 整篇覆盖）
async function saveFundConfig(d0, data) {
  const keep = Object.assign({}, d0 || {});
  delete keep._id; delete keep._openid;
  await db.collection('millstock').doc('CONFIG').set({ data: Object.assign(keep, data, { updateTime: db.serverDate() }) });
}
function fundSum(list) {
  return Math.round((list || []).reduce(function (a, b) { return a + Number(b.amount || 0); }, 0) * 100) / 100;
}

async function actGetConfig(me) {
  if (!isActive(me)) return fail('账号未启用');
  const r = await db.collection('millstock').doc('CONFIG').get().catch(() => null);
  const d = r && r.data;
  const stored = fundBatchesOf(d);
  const open = stored.length ? null : await fundOpening(d);
  const batches = stored.length ? stored : (open || []);
  // 录过批次就以批次合计为准（每批各算各的余额）；没录过维持原来那个单一数字
  const fundLimit = batches.length ? fundSum(batches)
    : ((d && Number(d.fundLimit) > 0) ? Number(d.fundLimit) : 4800000);
  // 谁改的、哪天改的一并带回——预付额度是资金红线，改动要能追溯到人
  let updText = '';
  if (d && d.updateTime) {
    const t = new Date(d.updateTime).getTime();
    if (t > 0) updText = new Date(t + 8 * 3600 * 1000).toISOString().slice(0, 10);
  }
  // 批次明细只给领导、库管、物采、运维（马超 2026-09-13：「只在领导和库管、物采、运维可以看见」）
  const canSeeBatch = ['boss', 'admin', 'keeper', 'purchase'].indexOf(me.role) >= 0;
  return done({ fundLimit: fundLimit, byName: (d && d.byName) || '', updText: updText,
                fundBatches: canSeeBatch ? batches : [], canSeeBatch: canSeeBatch,
                // 已按批次记账：总额度只能靠「记一笔」增减，不再直接改总数
                byBatch: batches.length > 0, openingOnly: !stored.length && !!open });
}

// 加一批预付款（或冲销一笔：amount 允许为负）。日期由领导/运维自己填，不强制今天。
async function actAddFundBatch(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (me.role !== 'boss' && me.role !== 'admin') return fail('只有领导或运维可以调整预付额度');
  const date = String((e && e.date) || '').slice(0, 10);
  if (!isRealYMD(date)) return fail('打款日期不是有效日期');
  const amount = Math.round(Number(e && e.amount) * 100) / 100;
  if (!amount) return fail('金额要填一个不为 0 的数（冲销填负数）');
  if (Math.abs(amount) > 1e10) return fail('金额过大，请确认单位为元');
  const note = String((e && e.note) || '').trim().slice(0, 60);
  const cur = await db.collection('millstock').doc('CONFIG').get().catch(() => null);
  const d0 = cur && cur.data;
  const list = fundBatchesOf(d0);
  if (!list.length) {
    (await fundOpeningList(d0)).forEach(function (b) { delete b.opening; list.push(b); });
  }
  const row = { id: 'FB' + Date.now() + Math.random().toString(36).slice(2, 6), date: date,
                amount: amount, note: note, byName: (me && me.name) || '', at: new Date() };
  list.push(row);
  const sum = fundSum(list);
  if (!(sum > 0)) return fail('冲减后总额度不能小于等于 0，请核对金额');
  await saveFundConfig(d0, { fundLimit: sum, fundBatches: list, byName: (me && me.name) || '' });
  await oplog(me, '调整预付额度', (amount > 0 ? '新增一批 ' : '冲销 ') + amount + ' 元　打款日 ' + date
    + (note ? '　' + note : '') + '　合计 ' + sum + ' 元');
  return done({ ok: true, fundLimit: sum, batch: row });
}

// 删掉录错的那一条（领导/运维）。删除也记账本。
async function actDelFundBatch(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (me.role !== 'boss' && me.role !== 'admin') return fail('只有领导或运维可以调整预付额度');
  const id = String((e && e.id) || '');
  if (!id) return fail('缺少记录标识');
  const cur = await db.collection('millstock').doc('CONFIG').get().catch(() => null);
  const d0 = cur && cur.data;
  const list = fundBatchesOf(d0);
  const hit = list.filter(function (b) { return b.id === id; })[0];
  if (!hit) return fail((id === FUND_OPEN_ID || /^FB-2026/.test(id)) ? '这条是上线前的额度，还没落库：先记一笔，再来删' : '这条记录已经不在了');
  const left = list.filter(function (b) { return b.id !== id; });
  const sum = fundSum(left);
  // 删完总额度为 0（或负）会让看板退回默认 480 万，账就乱了：至少留一笔
  if (!(sum > 0)) return fail('删掉后总额度为 0。请先把实际的打款批次记上，再删这条');
  await saveFundConfig(d0, { fundLimit: sum, fundBatches: left, byName: (me && me.name) || '' });
  await oplog(me, '调整预付额度', '删除一条 ' + hit.amount + ' 元　打款日 ' + hit.date + '　合计 ' + sum + ' 元');
  return done({ ok: true, fundLimit: sum });
}
async function actSetFundLimit(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  // 预付额度是打给厂里的钱这条线，不给库管动
  if (me.role !== 'boss' && me.role !== 'admin') return fail('只有领导可以修改预付额度');
  const v = Math.round(Number(e && e.fundLimit) * 100) / 100;   // 精确到分（2026-09-04）
  if (!(v > 0)) return fail('预付额度要填一个大于 0 的数');
  if (v > 1e10) return fail('金额过大，请确认单位为元');
  const cur = await db.collection('millstock').doc('CONFIG').get().catch(() => null);
  const d0 = cur && cur.data;
  // 已经按批次记账的，不许再直接改总数（会把逐笔记录整个冲掉）
  // 已经有额度（按批记账，或上线前那个总数——它就是「期初」一批）：一律用「记一笔」增减，不再直接改总数
  if (fundBatchesOf(d0).length || (d0 && Number(d0.fundLimit) > 0)) return fail('预付额度已按批次记账，请用「记一笔」增加或冲减');
  await saveFundConfig(d0, { fundLimit: v, byName: (me && me.name) || '' });
  await oplog(me, '调整预付额度', '改为 ' + v + ' 元');
  return done({ ok: true, fundLimit: v });
}

// 公开现货一览（未登录游客可查）：只回「哪些规格当前有货」，绝不带吨数/件数/金额/流水/客户。
// 具体库存吨数只有注册并通过审批的正式用户能看——所以这里连吨数都不出服务端，遮不遮由不得前端。
// 为满足微信「用户未登录也能先浏览体验功能」的要求而设：游客能看现货规格目录、能搜，但看不到数量。
async function actPublicStock() {
  const agg = await db.collection(ORDERS).aggregate()
    .match({ voided: _.neq(true), mode: _.in(['in', 'out']) })
    .unwind('$items')
    .group({
      _id: '$items.spec',
      inW:  $.sum($.cond({ if: $.eq(['$mode', 'in']),  then: '$items.weight', else: 0 })),
      outW: $.sum($.cond({ if: $.eq(['$mode', 'out']), then: '$items.weight', else: 0 }))
    })
    .limit(1000).end();
  // 只留下当前有货的规格名，吨数在服务端就丢掉，不发给未登录端
  const specs = (agg.list || [])
    .filter(r => (Number(r.inW || 0) - Number(r.outW || 0)) > 0.0005)
    .map(r => ({ spec: String(r._id || '') }));
  return done({ specs: specs });
}

// 台账：期初(<start) 与本期([start,end]) 两个聚合
async function actQLedger(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!isInternal(me)) return fail('无权查看台账');   // 客户/闻喜库不给（原来只判 isActive）
  const start = String(e.start || ''), end = String(e.end || '');
  // 只聚合进出吨数（库存吨数人人可共享）。原来还带 inAmt=ΣcostAmount（采购成本金额），
  // 前端台账货值另走 loadPriced→stockRemain 算，这个字段一处都没读，纯粹把采购成本
  // 白送到每个能开台账的岗（含业务经理）——删掉（2026-09-16 角色隔离）。
  const grp = {
    _id: '$items.spec',
    inW:  $.sum($.cond({ if: $.eq(['$mode', 'in']),  then: '$items.weight', else: 0 })),
    outW: $.sum($.cond({ if: $.eq(['$mode', 'out']), then: '$items.weight', else: 0 }))
  };
  const [pre, cur] = await Promise.all([
    db.collection(ORDERS).aggregate()
      .match({ voided: _.neq(true), mode: _.in(['in', 'out']), date: _.lt(start) })
      .unwind('$items').group(grp).limit(1000).end(),
    db.collection(ORDERS).aggregate()
      .match({ voided: _.neq(true), mode: _.in(['in', 'out']), date: _.gte(start).and(_.lte(end)) })
      .unwind('$items').group(grp).limit(1000).end()
  ]);
  return done({ pre: pre.list || [], cur: cur.list || [] });
}
// 流水分页：按月份，createTime 倒序，每页 20（含作废单，前端划掉显示）
// 物采只返入库、业务经理只返出库与直发，库管和领导返全部。过滤在 where 里，
// 分页因此仍然连续——不能取回来再在内存里筛，那样每页数量会忽多忽少。
async function actQFlow(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  const start = String(e.start || ''), end = String(e.end || ''), page = Math.max(0, Math.floor(Number(e.page) || 0));
  const w = { date: _.gte(start).and(_.lte(end)), todoSealed: _.neq(true) };
  const modes = flowModes(me);
  if (modes) w.mode = _.in(modes);
  // 流水不按人分：业务经理看得到所有人做的出库/直发（马超 2026-09-17）。按人分只在待办里做。
  const r = await db.collection(ORDERS)
    .where(w)
    .orderBy('createTime', 'desc').orderBy('_id', 'asc').skip(page * 20).limit(20).get();
  return done((r.data || []).map(withShowCode));
}
// 已结算/部分结算的采购单据（结算页采购侧可逐单撤销）
async function actQSettled(me) {
  if (!isActive(me)) return fail('账号未启用');
  // 采购结算归物采（领导/运维看全）。原来是黑名单只挡 sales/keeper，客户/闻喜库照样能进；
  // 改成白名单，只有这三种能读采购结算单。
  if (!(isPurchase(me) || me.role === 'boss')) return fail('采购结算归物采');
  const rows = await getAllOrders({ voided: _.neq(true), settleStatus: _.in(['settled', 'part']) }, 'date', 'desc');
  return done(rows.map(function (o) { return scrubOrder(me, o); }));
}
// 最近一次入库的发货日（指导价页默认日期用，指导价归物采）
async function actQLastIn(me) {
  if (!isActive(me)) return fail('账号未启用');
  if (me.role === 'sales' || me.role === 'keeper') return fail('指导价归物采');
  const r = await db.collection(ORDERS)
    .where({ voided: _.neq(true), mode: 'in' })
    .orderBy('date', 'desc').limit(1).field({ date: true }).get();
  const d = (r.data || [])[0];
  return done({ date: d ? String(d.date || '') : '' });
}
// 车辆运输照片（车头/车尾/卸货）与物流轨迹截图，按车存。库管或业务经理可传。
// 只存媒体，绝不碰吨数金额——照片不定案，跟 warehouseBills（定实发吨数、带卡口）分开走。
async function actCarMedia(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  // 出库/直发：库管或业务经理；入库：库管或物采（马超 2026-09-13「闻喜库只管出库，入库物采和库管」）。
  // 判定要等取到单据之后才知道是哪种单，这里先放行三个业务岗，下面拿到 order 再按单据类型卡。
  if (!(isKeeper(me) || isSales(me) || isPurchase(me))) return fail('车辆照片由库管、业务经理或物采上传');
  const id = String(e.id || '');
  if (!id) return fail('缺少单据标识');
  const op = String(e.op || 'set');
  const field = String(e.field || '');
  const FIELDS = ['head', 'tail', 'unload'];
  const files = (Array.isArray(e.files) ? e.files : [e.fileID])
    .map(function (x) { return String(x || '').trim(); }).filter(Boolean);

  const cur = await db.collection(ORDERS).doc(id).get().catch(function () { return { data: null }; });
  const order = cur && cur.data;
  if (order) {
    const okRole = order.mode === 'in' ? (isKeeper(me) || isPurchase(me)) : (isKeeper(me) || isSales(me));
    if (!okRole) {
      return fail(order.mode === 'in' ? '入库单的车辆照片由库管或物采上传' : '出库单的车辆照片由库管或业务经理上传');
    }
  }
  if (!order) return fail('单据不存在');
  if (order.voided) return fail('该单据已作废');
  if (!salesMayEdit(me, order)) return fail(NOT_YOURS);

  // 车号归位到本单的某个口子；单车单没传车号时自动落到那唯一一辆（同 uploadWarehouseBill 的处理）。
  const trucks = wbTrucksOf(order);
  let key = (wbKeys(e.truck)[0]) || String(e.truck || '').trim();
  if (!key) key = trucks.length === 1 ? trucks[0] : '';
  if (!key) return fail('这单有多辆车，请说明是哪辆车的照片');
  if (trucks.length && trucks.indexOf(key) < 0 && !/车号未记|车号未知/.test(key)) {
    return fail('车号「' + key + '」不在这张单上。本单的车是：' + trucks.join('、'));
  }

  const cm = Object.assign({}, order.carMedia || {});
  const one = Object.assign({ head: '', tail: '', unload: '', tracks: [] }, cm[key] || {});

  if (op === 'set') {
    if (FIELDS.indexOf(field) < 0) return fail('未知照片位');
    if (!files.length) return fail('没有照片');
    one[field] = files[0];
  } else if (op === 'clear') {
    if (FIELDS.indexOf(field) < 0) return fail('未知照片位');
    one[field] = '';
  } else if (op === 'addTracks') {
    if (!files.length) return fail('没有轨迹截图');
    one.tracks = (Array.isArray(one.tracks) ? one.tracks : []).concat(files).slice(0, 40);
  } else if (op === 'removeTrack') {
    const fid = files[0] || String(e.fileID || '');
    one.tracks = (Array.isArray(one.tracks) ? one.tracks : []).filter(function (x) { return x !== fid; });
  } else {
    return fail('未知操作');
  }

  cm[key] = one;
  await db.collection(ORDERS).doc(id).update({ data: { carMedia: cm } });
  const note = order.code + '　' + key + '　'
    + (op === 'addTracks' ? '物流轨迹+' + files.length
      : (op === 'removeTrack' ? '删轨迹'
      : (field === 'head' ? '车头照' : field === 'tail' ? '车尾照' : '卸货照') + (op === 'clear' ? '清除' : '上传')));
  await oplog(me, '车辆照片', note);
  return done({ ok: true, carMedia: cm });
}

// 单张单据（详情、改单/作废申请页用）
async function actQOrderDoc(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  const id = String(e.id || '');
  if (!id) return fail('缺少单据标识');
  const r = await db.collection(ORDERS).doc(id).get().catch(() => ({ data: null }));
  if (!r || !r.data) return fail('单据不存在');
  // IDOR 兜底：凭 id 取任意单据前先认岗位与归属，别让「流水列表锁了、详情接口开着」。
  // 库管、业务经理两头看，物采只看进货（同 qFlow），其余不看。
  if (!canSeeOrder(me, r.data)) return fail('无权查看该单据');
  // 盖章单按车留口子：把「这单几辆车、还差哪几辆」一并给前端，
  // 让详情页能列出 N 个上传位，而不是传完一张就把入口关了。
  const o = withShowCode(scrubOrder(me, r.data));   // 业务经理连自己单子的采购成本也擦掉
  o.wbTrucks = wbTrucksOf(r.data);
  o.wbMissing = wbMissing(r.data);
  o.wbBills = wbBillsOf(r.data).map(function (b) {
    return { truck: String(b.truck || ''), billNo: String(b.billNo || ''),
             by: String(b.by || ''), at: b.at || null,
             // 闻喜库一车传 出库单+盖章页+车头+车尾，出库单可能多页，只给 4 张会截掉（2026-09-09）
             files: (b.files || []).slice(0, 8) };
  });
  // 车辆运输照片与物流轨迹按车留位：把这单的车号清单一并给前端（入库出库都用同一套 wbTrucksOf）。
  o.carTrucks = wbTrucksOf(r.data);
  o.carMedia = r.data.carMedia || {};
  return done({ order: o });
}
// 某单是否有待审批的申请（详情页提示用）
async function actQPendingReq(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  const id = String(e.id || '');
  if (!id) return fail('缺少单据标识');
  // 看得见这张单才看得见它的申请（申请里带申请人姓名和原因）。2026-09-18 角色隔离
  const ro = await db.collection(ORDERS).doc(id).get().catch(function () { return null; });
  if (!ro || !ro.data) return done(null);
  if (!canSeeOrder(me, ro.data) || (salesScope(me) && !ownsSales(me, ro.data))) return fail('无权查看该单据');
  const r = await db.collection(REQUESTS)
    .where({ orderId: id, status: 'pending' }).limit(1).get().catch(() => ({ data: [] }));
  const q = (r.data || [])[0] || null;
  const mine = !!q && meIds(me).indexOf(q._openid) >= 0;   // 本人提的才给「撤回」入口（服务端 cancelRequest 同口径）
  // fixes：这条待审申请**按字段**改了什么（2026-09-20 改错三步第三节）。
  // 详情页要在那一行原地显示「36.420 → 38.200 等领导批 · 撤回」，不跳页、不 toast 一闪而过；
  // 只靠前端记本次提交是不够的——他退出去再进来、或换台手机，那一行就什么都不显示，
  // 而「已有待审申请」的弹框拦又正好被撤掉了，等于既不让改也不说为什么。
  // 只读追加：`diffs`/`changes` 本来就存在申请里（buildServerDiffs 存的），这里按字段摆一遍，
  // 不新增写入、不改存储形状、不放宽上面那两道可见性判定。
  const ch = (q && q.changes) || {};
  const fixes = [];
  Object.keys(ch.fields || {}).forEach(function (k) {
    const mk = k === 'driverPhone' ? maskPhoneS : (k === 'driverIdNo' ? maskIdS : function (v) { return v; });
    const from = mk(fmtFieldVal(k, ro.data[k]));
    const to = mk(fmtFieldVal(k, ch.fields[k]));
    if (String(from) !== String(to)) fixes.push({ field: k, from: String(from), to: String(to) });
  });
  if (ch.items) {
    // 明细按行摆：哪一行的件数/吨数被改了，就只报那一行（详情页按 index 对到那一行上）
    (ch.items || []).forEach(function (x, i) {
      const o0 = (ro.data.items || [])[i] || {};
      if (String(o0.weight) !== String(x.weight)) fixes.push({ field: 'weight', idx: i, from: String(o0.weight == null ? '' : o0.weight), to: String(x.weight) });
      if (String(o0.pieces) !== String(x.pieces)) fixes.push({ field: 'pieces', idx: i, from: String(o0.pieces == null ? '' : o0.pieces), to: String(x.pieces) });
    });
  }
  return done({ pendingReq: q ? { _id: q._id, type: q.type, byName: q.byName || '', reason: q.reason || '', mine: mine,
    onBehalfOf: q.onBehalfOf ? String(q.onBehalfOf.name || '') : '', fixes: fixes } : null });
}

// ══ 豁免盖章出库单（2026-09-20 马超：「这笔我上传凭证上传不了，都弄不掉」「你去处理」）══
// 这不是为某一笔开后门，它本身是个缺口：08-30 之后建的单全带 `wbRequired: true` 戳，
// **而一旦盖章单传不上去（不管什么原因），这一单就永远卡死 —— 全项目没有任何人、任何路径能放行。**
// 那就是又一条死路，和今晚拆掉的那几条同型。
// ★ 和他 08-30 否掉的那条不是一回事：他否的是「**按日期一刀切、自动不卡**」（见 :3108 注释），
//   这里是「**一单一单由人放行，必填原因、永久留痕、可撤销**」。性质不同，写在这儿免得下一个人以为我们在推翻他。
// 不走审批：**领导自己就是审批人**，让领导申请再让领导批是多此一举。
// 那三条（原因必填 + 永久留痕 + 可撤销）就是这个口子不被滥用的全部保证，一条都不能少。
async function actWaiveWb(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!isBoss(me) && me.role !== 'admin') return fail('放行盖章出库单只有领导或运维可以做');
  const id = String(e.id || '');
  if (!id) return fail('缺少单据标识');
  const why = String(e.why || '').trim();
  if (why.length < 2) return fail('写一句为什么放行（这一单以后都会显示这句话）');
  const cur = await db.collection(ORDERS).doc(id).get().catch(function () { return null; });
  const o = cur && cur.data;
  if (!o) return fail('单据不存在');
  if (o.voided === true) return fail('该单据已作废');
  if (o.mode !== 'out') return fail('只有销售提货单有库房出库单');
  if (o.wbRequired !== true) return fail('这一单本来就不要求盖章出库单，不用放行');
  await db.collection(ORDERS).doc(id).update({ data: {
    // 只动这道卡口本身：吨数、金额、saleSettleStatus、wxStatus、items 一个字不改
    wbRequired: false,
    wbWaived: true, wbWaivedBy: me.name, wbWaivedAt: new Date(), wbWaivedWhy: why,
    logs: _.push([logOf(me, '放行：不再要求盖章出库单', why)])
  } });
  await oplog(me, '豁免盖章出库单', '单据 ' + (o.code || id) + '　' + why);
  return done({ id: id });
}
async function actUnwaiveWb(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!isBoss(me) && me.role !== 'admin') return fail('撤销放行只有领导或运维可以做');
  const id = String(e.id || '');
  if (!id) return fail('缺少单据标识');
  const cur = await db.collection(ORDERS).doc(id).get().catch(function () { return null; });
  const o = cur && cur.data;
  if (!o) return fail('单据不存在');
  if (o.wbWaived !== true) return fail('这一单没有放行过，不用撤销');
  await db.collection(ORDERS).doc(id).update({ data: {
    wbRequired: true, wbWaived: false, wbUnwaiveBy: me.name, wbUnwaiveAt: new Date(),
    logs: _.push([logOf(me, '撤销放行：重新要求盖章出库单', String(e.why || ''))])
  } });
  await oplog(me, '撤销豁免盖章出库单', '单据 ' + (o.code || id));
  return done({ id: id });
}

// ══ 封账关闭：给"永远走不完的那几笔"一条出路（2026-09-20）══
// 为什么不走「标成已结算」：① 标了它立刻跳到下一条待办上（已结算→进项票没核销），只是换个地方继续出现；
// ② 未结算按当日指导价暂估、已结算用实际结算价 —— 标成已结算却没有结算价，保本价和在库成本会跟着变。
// **那是动地基。** 所以另开一个只管"出不出现在待办里"的标记，账上的字段一个不碰。
const SEAL_MAX = 200;   // 一次最多关多少笔：批量是给 46 笔那种历史账用的，不是给"一键清空"用的
async function actSealTodo(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  // 只有领导和运维能关：它让一笔单从所有人的待办里消失，**别人看不见它消失了**。
  // 服务端拦，不只靠界面藏（界面藏得住的，构造调用绕得过）。
  if (!isBoss(me) && me.role !== 'admin') return fail('封账关闭只有领导或运维可以做');
  const ids = Array.isArray(e.ids) ? e.ids.map(function (x) { return String(x || ''); }).filter(Boolean)
                                   : [String(e.id || '')].filter(Boolean);
  if (!ids.length) return fail('没选要关的单据');
  if (ids.length > SEAL_MAX) return fail('一次最多关 ' + SEAL_MAX + ' 笔，分批来');
  const why = String(e.why || '').trim();
  // 原因必填：半年后翻账，「它为什么不在待办里」只能靠这句话回答
  if (why.length < 2) return fail('写一句为什么关掉（半年后翻账要靠它）');
  const now = new Date();
  const okList = [], skip = [];
  for (const id of ids) {
    const cur = await db.collection(ORDERS).doc(id).get().catch(function () { return null; });
    const o = cur && cur.data;
    if (!o) { skip.push({ id: id, why: '单据不存在' }); continue; }
    if (o.voided === true) { skip.push({ id: id, code: o.code || '', why: '已作废，本来就不在待办里' }); continue; }
    if (o.todoSealed === true) { skip.push({ id: id, code: o.code || '', why: '已经关过了' }); continue; }
    await db.collection(ORDERS).doc(id).update({ data: {
      todoSealed: true, todoSealedBy: me.name, todoSealedAt: now, todoSealedWhy: why,
      logs: _.push([logOf(me, '封账关闭（不再出现在待办里）', why)])
    } });
    okList.push({ id: id, code: o.code || '' });
  }
  await oplog(me, '封账关闭', okList.length + ' 笔　' + why);
  return done({ done: okList, skipped: skip });
}
// 重新打开：关错了要能开回来，而且**这个动作本身也留痕**（否则关和开一来一回就没影了）
async function actUnsealTodo(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!isBoss(me) && me.role !== 'admin') return fail('重新打开只有领导或运维可以做');
  const id = String(e.id || '');
  if (!id) return fail('缺少单据标识');
  const cur = await db.collection(ORDERS).doc(id).get().catch(function () { return null; });
  const o = cur && cur.data;
  if (!o) return fail('单据不存在');
  if (o.todoSealed !== true) return fail('这张单没有被封账关闭，不用打开');
  await db.collection(ORDERS).doc(id).update({ data: {
    todoSealed: false, todoReopenBy: me.name, todoReopenAt: new Date(),
    logs: _.push([logOf(me, '重新打开（放回待办）', String(e.why || ''))])
  } });
  await oplog(me, '重新打开封账关闭', '单据 ' + (o.code || id));
  return done({ id: id });
}
// 批量关之前，先把「将要关掉哪几笔」原样列出来给他看一眼（不许一键关掉全部）
async function actQSealable(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  if (!isBoss(me) && me.role !== 'admin') return fail('只有领导或运维能看这一份');
  const kind = String(e.kind || 'inNoPhoto');
  const r = await db.collection(ORDERS).where({ voided: _.neq(true), todoSealed: _.neq(true), mode: 'in' })
    .orderBy('date', 'asc').limit(SEAL_MAX).get().catch(function () { return { data: [] }; });
  const rows = (r.data || []).filter(function (o) {
    // 现在只做一类：导入建的入库单，凭证缺、核实不了（实物早就没了）
    return kind === 'inNoPhoto' ? (o.verified !== true) : true;
  }).map(function (o) {
    return { id: o._id, code: o.code || '', date: o.date || '', party: o.party || '',
             weight: Number(o.totalWeight || 0).toFixed(3), remark: String(o.remark || '').slice(0, 30) };
  });
  return done({ rows: rows, total: rows.length });
}

// ---------- 只读诊断 / 一次性规范化（盘螺、高线旧写法） ----------
// 必须和 miniprogram/utils/specs.js 保持一致。原来少了 6 条（全部 9 米货 + 盘螺Φ12），
// 库管跑一次「规格体检」会看到它们被列成「非规范规格」，误判成脏数据去点规范化。
const CANON_SPECS = [
  'Φ12×9000', 'Φ12×12000', 'Φ14×9000', 'Φ14×12000',
  'Φ16×9000', 'Φ16×12000', 'Φ18×9000', 'Φ18×12000',
  'Φ20×9000', 'Φ20×12000', 'Φ22×12000', 'Φ25×9000', 'Φ25×12000',
  'Φ28×9000', 'Φ28×12000', 'Φ32×9000', 'Φ32×12000',
  '盘螺Φ6', '盘螺Φ8', '盘螺Φ10', '盘螺Φ12',
  '高线Φ6', '高线Φ8', '高线Φ10'
];
// 旧写法 'Φ6（盘螺）'/'Φ8(高线)' → 规范 '盘螺Φ6'/'高线Φ8'；不是旧写法返回 null
function canonizeCoilSpec(s) {
  const str = String(s || '');
  const m = str.match(/[（(](盘螺|高线)[）)]/);
  if (!m) return null;
  const d = (str.match(/(\d+(?:\.\d+)?)/) || [])[1];
  if (!d) return null;
  return m[1] + 'Φ' + d;
}

// ---------- 单据行订正：声明式改数通道（2026-09-02 加） ----------
//
// 起因：9-01 SJTH-202609-001 两行 Φ18×9000 被录成 35.14 吨，而盖章的提货申请单写的是
// 35.280；三辆车挤在一个车牌字段里，行级项目也没落。桌面大表那头已按盖章单改回，
// 可小程序这头不改，下一次导出流水表又会把错数原样带回大表。用户原话：「你在后台改。」
//
// 所以这里不写一次性补丁，写一条**声明式**通道：把「哪张单、第几行、改哪几个字段、
// 改成什么、依据是哪张盖章件」当数据传进来，服务端校验、重算合计、留痕。
// 换主体迁移、批量纠错走的是同一条路——不用库管一笔笔重录。
//
// 边界是故意留窄的：
//   · 只改**事实项**：吨数、件数、车牌、司机三项、行级项目名与地址；单头只放开
//     业务日期、客户、项目、备注。销售单价与成本单价一概不从这里改——定价和结算
//     各有各的路和状态机，从这儿绕过去会把已结算的账改花。
//   · 已作废、已结算（单据级或任一行）一律拒绝，只报不改，走撤销结算那条正路。
//   · 每行必须带 expect.spec 对暗号，规格对不上整张单不动——防行序变了改到别的行。
//   · 幂等：改完再跑一次零改动。默认试跑只报不写，带口令 FIX-ROWS-GO 才真写。
const FIX_ITEM_FIELDS = ['weight', 'pieces', 'truck', 'driver', 'driverPhone', 'driverIdNo',
                         'projectName', 'projectAddress'];
const FIX_HEAD_FIELDS = ['date', 'party', 'projectName', 'projectAddress', 'remark'];

// 预置补丁：把依据写在注释里，谁来看都知道这几个数是从哪张纸上抄的。
const FIX_PRESETS = {
  // 依据：盖章提货申请单《出库单-陕西华欣创-20260901-SJTH-202609-001-晋M00343D.jpg》
  // 单上合计 43 件 106.560 吨，三行三车三司机、两个项目。
  'FIX-20260902': [
    {
      code: 'SJTH-202609-001',
      why: '盖章提货申请单 20260901',
      rows: [
        { i: 0, expect: { spec: 'Φ18×12000' },
          set: { weight: 36.000, pieces: 15, truck: '晋M00343D', driver: '常建峰',
                 projectName: '马西乡道路建设', projectAddress: '山西省吕梁市文水县马西乡' } },
        { i: 1, expect: { spec: 'Φ18×9000' },
          set: { weight: 35.280, pieces: 14, truck: '晋L52480', driver: '崔明明',
                 projectName: '选煤厂建设项目', projectAddress: '晋城市沁水县龙港镇瓦窑坡' } },
        { i: 2, expect: { spec: 'Φ18×9000' },
          set: { weight: 35.280, pieces: 14, truck: '晋LC1554', driver: '张志峰',
                 projectName: '选煤厂建设项目', projectAddress: '晋城市沁水县龙港镇瓦窑坡' } }
      ]
    },
    // 依据：盖章提货申请单上的发货日期是 8-31，系统记成了 8-30
    { code: 'SJTH-202608-005', why: '盖章提货申请单 20260831', head: { date: '2026-08-31' } }
  ],
  // 依据：盖章出库单 出库单-超跃-20260904-SJTH-202609-002-晋L09840D.jpg，发货时间 2026-9-4
  // WX-08：系统误录 09-03，应为 09-04
  'FIX-20260905-WX08': [
    { code: 'SJTH-202609-002', why: '盖章出库单发货时间 2026-9-4，系统误录 09-03', head: { date: '2026-09-04' } }
  ],
  // 依据：立昂 9.4 计划变更——Φ14×9000 由 11 件 28.633 吨改为 10 件 26.030 吨
  //（新计划表《立昂9.4建龙到临汾3》，用户 2026-09-05 确认原计划作废、库房已按 10 件发货；
  //  盖章纸面仍印 11 件，以实发为准）。补录时按旧纸录成 11 件，Φ14×9000 结存因此多扣 1 件、
  //  看板显示 -2.603 吨；订正后该规格结存恰为 0。
  'FIX-20260905-WX03': [
    { code: 'SJTH-202609-004', why: '立昂9.4计划变更·Φ14×9000 实发10件26.030吨',
      rows: [ { i: 0, expect: { spec: 'Φ14×9000' }, set: { weight: 26.030, pieces: 10 } } ] }
  ],
  // 依据：闻喜库-提货单与凭证清单-20260908.xlsx
  // 014/015/016 三单车牌含空格（"晋 LC4355"等），客户名"山西超越贸易有限公司"应为"山西超跃贸易有限公司"
  'FIX-20260910-A3A4': [
    { code: 'SJTH-202609-014', forceSettled: true, why: '车牌去空格+客户名统一',
      head: { party: '山西超跃贸易有限公司' },
      rows: [
        { i: 0, expect: { spec: 'Φ12×12000' }, set: { truck: '晋LC4355' } },
        { i: 1, expect: { spec: 'Φ14×12000' }, set: { truck: '晋LC4355' } }
      ] },
    { code: 'SJTH-202609-015', forceSettled: true, why: '车牌去空格+客户名统一',
      head: { party: '山西超跃贸易有限公司' },
      rows: [
        { i: 0, expect: { spec: 'Φ32×12000' }, set: { truck: '晋L09840D' } },
        { i: 1, expect: { spec: 'Φ28×12000' }, set: { truck: '晋L09840D' } },
        { i: 2, expect: { spec: 'Φ25×9000' }, set: { truck: '晋L09840D' } }
      ] },
    { code: 'SJTH-202609-016', forceSettled: true, why: '车牌去空格+客户名统一',
      head: { party: '山西超跃贸易有限公司' },
      rows: [
        { i: 0, expect: { spec: 'Φ18×12000' }, set: { truck: '晋LB2287' } },
        { i: 1, expect: { spec: 'Φ25×9000' }, set: { truck: '晋LB2287' } }
      ] }
  ],
  // 依据：盖章出库单 出库单-超跃-20260904-SJTH-202609-002-晋L09840D.jpg
  // 002 日期 09-03→09-04（WX-08）+ 客户名清理回车符 + 011 客户名回车符
  // 已结算，用 forceSettled 绕过（只改日期和客户名，不动金额）
  'FIX-20260910-SETTLED': [
    { code: 'SJTH-202609-002', forceSettled: true,
      why: '盖章出库单发货时间 2026-9-4 + 客户名清理回车符',
      head: { date: '2026-09-04', party: '山西超跃贸易有限公司' } },
    { code: 'SJTH-202609-011', forceSettled: true,
      why: '客户名清理回车符',
      head: { party: '山西超跃贸易有限公司' } }
  ],
  'FIX-20260910-A1': [
    { code: 'SJTH-202609-003', forceSettled: true,
      why: '盖章出库单实发 2.344 吨（原录 2.597）',
      rows: [
        { i: 0, expect: { spec: 'Φ12×12000' }, set: { weight: 2.344 } }
      ] }
  ],
  // 2026-09-21 已作废：FIX-20260921-RENAME003（003→007 改号）。
  // 作废原因：用户截图确认 007 那笔单 ticketNo 本来就是 007，问题是计划 JH-202609-003
  // 的 orderId 指向了不存在的 _id（closeAll 快照时序 bug 导致孤儿链接），不是单号重复。
  // 修法改为重挂计划链接（actRelinkPlan，action='relinkPlan'）。
  'FIX-VOIDED-20260921-RENAME003': []
};

async function actFixOrderRows(me, e) {
  // 全表任意单据改数，比 migrateSpecs 还重。收到运维，不给领导也不给库管。
  if (me.role !== 'admin' || !isActive(me)) return fail('仅运维可执行单据订正');
  const write = e.key === 'FIX-ROWS-GO';        // 不带口令 = 试跑，只报不写
  // forceSettled: 允许订正已结算的单据（仅限事实项：日期/客户/车牌/司机/项目/备注；
  // 吨数/件数在已结算单上改会导致已开出去的结算单金额对不上，仍然拦）。
  // 用法：patches 或 preset 里某条补丁写 forceSettled:true。
  // 只有运维能到这里，再加这道开关是为了留痕——报告里会标「⚠ 绕过结算锁」。

  let patches = Array.isArray(e.patches) ? e.patches : null;
  if (!patches) {
    patches = FIX_PRESETS[String(e.preset || '')];
    if (!patches) {
      return fail('没传 patches，preset 也不认识。可用 preset：' + Object.keys(FIX_PRESETS).join('、'));
    }
  }

  const report = [];
  let changedOrders = 0, changedFields = 0;

  for (const p of patches) {
    const code = String((p && p.code) || '').trim();
    const byId = String((p && p._id) || '').trim();
    if (!code && !byId) { report.push({ code: '', ok: false, why: '这条补丁没写单号也没写 _id' }); continue; }
    if (byId && /^__.*__$/.test(byId)) { report.push({ code: byId, ok: false, why: '_id 是占位符「' + byId + '」，请从自检结果中取真实 _id 填入' }); continue; }

    var hit;
    if (byId) {
      var qr = await db.collection(ORDERS).doc(byId).get().catch(function () { return { data: null }; });
      hit = qr && qr.data ? [qr.data] : [];
    } else {
      var qr2 = await db.collection(ORDERS).where({ code: code }).limit(2).get().catch(function () { return { data: [] }; });
      hit = qr2.data || [];
    }
    if (!hit.length) { report.push({ code: code || byId, ok: false, why: '库里没有这张单' }); continue; }
    if (hit.length > 1) { report.push({ code: reportCode, ok: false, why: '同一个单号有多张单，先人工查清再订正' }); continue; }

    const o = hit[0];
    var reportCode = byId || code;
    if (byId && p.expect) {
      var ex = p.expect;
      var mismatch = [];
      if (ex.truck && String(o.truck || '') !== String(ex.truck)) mismatch.push('车牌：库=' + (o.truck || '') + ' 期望=' + ex.truck);
      if (ex.date && String(o.date || '') !== String(ex.date)) mismatch.push('日期：库=' + (o.date || '') + ' 期望=' + ex.date);
      if (ex.totalWeight && Math.abs(Number(o.totalWeight || 0) - Number(ex.totalWeight)) >= 0.0005) mismatch.push('吨数：库=' + o.totalWeight + ' 期望=' + ex.totalWeight);
      if (mismatch.length) { report.push({ code: reportCode, ok: false, why: '对暗号失败：' + mismatch.join('；') }); continue; }
    }
    if (o.voided === true) { report.push({ code: reportCode, ok: false, why: '这张单已作废，不动' }); continue; }
    var settled = false;
    if (o.settleStatus && o.settleStatus !== 'none') settled = '采购结算（' + o.settleStatus + '）';
    if (!settled && (o.items || []).some(x => x && x.settled)) settled = '有行已结算';
    if (!settled && o.saleSettleStatus === 'settled')
      settled = '已开销售结算单' + (o.saleSettleNo ? '（' + o.saleSettleNo + '）' : '');
    if (settled && !p.forceSettled) {
      report.push({ code: reportCode, ok: false, why: settled + '，先撤销结算再订正（或在补丁里加 forceSettled:true 绕过）' }); continue;
    }
    // forceSettled + 改吨数/件数：自动撤销销售结算（同编辑审批流），改完需从小程序重新开结算单。
    var needUnsaleSettle = false;
    if (settled && p.forceSettled) {
      var moneyRows = (Array.isArray(p.rows) ? p.rows : []).filter(function (r) {
        var s = r && r.set || {};
        return ('weight' in s) || ('pieces' in s);
      });
      if (moneyRows.length && o.saleSettleStatus === 'settled') {
        needUnsaleSettle = true;
      }
    }

    // 先把行的暗号全对完再动手：对不上就整张单不改，不留改一半的单据
    const rows = Array.isArray(p.rows) ? p.rows : [];
    const items = (o.items || []).map(x => Object.assign({}, x));
    let bad = '';
    for (const r of rows) {
      const i = Number(r && r.i);
      if (!(i >= 0 && i < items.length)) { bad = '第 ' + (i + 1) + ' 行超出这张单的行数（共 ' + items.length + ' 行）'; break; }
      const want = String(((r.expect || {}).spec) || '').trim();
      if (!want) { bad = '第 ' + (i + 1) + ' 行没写 expect.spec，不敢改'; break; }
      if (String(items[i].spec || '') !== want) {
        bad = '第 ' + (i + 1) + ' 行规格对不上：单里是「' + (items[i].spec || '') + '」，补丁写的是「' + want + '」';
        break;
      }
    }
    if (bad) { report.push({ code: reportCode, ok: false, why: bad }); continue; }

    const changes = [];
    let touchedTruck = false, touchedDriver = false;
    rows.forEach(r => {
      const i = Number(r.i);
      const set = r.set || {};
      FIX_ITEM_FIELDS.forEach(f => {
        if (!(f in set)) return;
        let nv = set[f];
        if (f === 'weight') {
          const n = Number(nv);
          if (!(n > 0)) { changes.push({ row: i + 1, field: f, skip: '吨数必须大于 0' }); return; }
          nv = Number(n.toFixed(3));
        } else if (f === 'pieces') {
          nv = Math.max(0, Math.round(Number(nv) || 0));
        } else {
          nv = String(nv == null ? '' : nv).trim();
        }
        const ov = items[i][f];
        const same = (typeof nv === 'number') ? Math.abs(Number(ov || 0) - nv) < 0.0005 : String(ov || '') === nv;
        if (same) return;                       // 幂等：已经是这个值就不算一处改动
        changes.push({ row: i + 1, spec: items[i].spec, field: f, from: ov === undefined ? '' : ov, to: nv });
        items[i][f] = nv;
        if (f === 'truck') touchedTruck = true;
        if (f === 'driver') touchedDriver = true;
      });
      // 吨数一改，这一行的销售额必须跟着重算——单价不动，金额不能停在旧吨数上
      const sp = Number(items[i].salePrice || 0);
      const amt = Number((Number(items[i].weight || 0) * sp).toFixed(2));
      if (Math.abs(Number(items[i].saleAmount || 0) - amt) >= 0.005) {
        changes.push({ row: i + 1, spec: items[i].spec, field: 'saleAmount', from: items[i].saleAmount, to: amt });
        items[i].saleAmount = amt;
      }
    });

    const upd = {};
    const head = p.head || {};
    FIX_HEAD_FIELDS.forEach(f => {
      if (!(f in head)) return;
      const nv = String(head[f] == null ? '' : head[f]).trim();
      if (f === 'date' && !isRealYMD(nv)) { changes.push({ field: 'date', skip: '不是有效日期' }); return; }
      if (String(o[f] || '') === nv) return;
      changes.push({ field: f, from: o[f] || '', to: nv });
      upd[f] = nv;
    });

    // 合计与单头车号：改完必须重算，否则详情页逐行相加对不上合计，导出流水表也带着旧数走
    const t = totalsOf(items);
    if (Math.abs(Number(o.totalWeight || 0) - t.totalWeight) >= 0.0005) {
      changes.push({ field: 'totalWeight', from: o.totalWeight, to: t.totalWeight });
    }
    if (Math.abs(Number(o.totalSale || 0) - t.totalSale) >= 0.005) {
      changes.push({ field: 'totalSale', from: o.totalSale, to: t.totalSale });
    }
    if (Number(o.totalPieces || 0) !== t.totalPieces) {
      changes.push({ field: 'totalPieces', from: o.totalPieces, to: t.totalPieces });
    }
    // 单头车号沿用 markPlanExported 那套写法：一辆就写那辆，多辆写「第一辆 等 N 车」。
    // 单头只是列表上的代表值，逐行的 items[].truck 才是权威——出单据一律逐行列全。
    const plates = [];
    items.forEach(x => { if (x.truck && plates.indexOf(x.truck) < 0) plates.push(x.truck); });
    if (touchedTruck && plates.length) {
      const ht = plates.length > 1 ? (plates[0] + ' 等 ' + plates.length + ' 车') : plates[0];
      if (String(o.truck || '') !== ht) { changes.push({ field: 'truck', from: o.truck || '', to: ht }); upd.truck = ht; }
    }
    const firstDrv = (items.filter(x => x.driver)[0] || {}).driver || '';
    if (touchedDriver && firstDrv && String(o.driver || '') !== firstDrv) {
      changes.push({ field: 'driver', from: o.driver || '', to: firstDrv }); upd.driver = firstDrv;
    }

    if (p.newCode) {
      var ncDry = String(p.newCode).trim();
      if (ncDry !== String(o.code || '')) changes.push({ field: 'code', from: o.code || '', to: ncDry });
    }
    if (p.newTicketNo) {
      var ntDry = String(p.newTicketNo).trim();
      if (ntDry !== String(o.ticketNo || '')) changes.push({ field: 'ticketNo', from: o.ticketNo || '', to: ntDry });
    }
    if (p.syncPlanCodes && (p.newCode || p.newTicketNo)) changes.push({ field: 'plan.codes', from: '(同步)', to: '改号同步到计划' });
    const real = changes.filter(c => !c.skip);
    report.push({
      code: reportCode, ok: true, changed: real.length, why: String(p.why || ''),
      settledOverride: settled ? ('⚠ 绕过结算锁：' + settled + (needUnsaleSettle ? '　→ 自动撤销销售结算，需重新开单' : '')) : undefined,
      changes: changes,
      totals: { weight: t.totalWeight, pieces: t.totalPieces, sale: t.totalSale }
    });
    if (!real.length) continue;                  // 幂等：没有一处要改就别写、也别记日志
    changedOrders++;
    changedFields += real.length;

    if (write) {
      upd.items = items;
      upd.totalWeight = t.totalWeight;
      upd.totalPieces = t.totalPieces;
      upd.totalSale = t.totalSale;
      // forceSettled + 吨数/件数变动 → 自动撤销销售结算（同编辑审批流 line 1480）
      if (needUnsaleSettle) {
        upd.saleSettleStatus = 'none';
        upd.saleSettlePrice = 0; upd.saleSettleNo = ''; upd.saleSettleDate = '';
        upd.saleDiffAmount = 0; upd.saleQuoteTotal = 0;
        upd.saleInvoiceStatus = 'none';
        upd.saleInvoiceNo = ''; upd.saleInvoiceDate = '';
      }
      var renameLog = [];
      if (p.newCode) {
        var nc = String(p.newCode).trim();
        if (nc !== String(o.code || '')) { upd.code = nc; renameLog.push('code ' + (o.code || '') + '→' + nc); }
      }
      if (p.newTicketNo) {
        var nt = String(p.newTicketNo).trim();
        if (nt !== String(o.ticketNo || '')) { upd.ticketNo = nt; renameLog.push('ticketNo ' + (o.ticketNo || '') + '→' + nt); }
      }
      if (renameLog.length) {
        changes.push.apply(changes, renameLog.map(function (rl) { return { field: 'rename', from: '', to: rl }; }));
        changedFields += renameLog.length;
      }
      upd.logs = _.push((needUnsaleSettle ? [logOf(me, '订正复位：撤销销售结算', '吨数或件数变了，需重新开销售结算单')] : []).concat(
        renameLog.length ? [logOf(me, '订正单号', renameLog.join('；') + (p.why ? '　依据 ' + p.why : ''))] : [],
        [logOf(me, '按凭证订正单据',
        (p.why ? '依据 ' + p.why + '　' : '')
        + real.map(c => (c.row ? c.row + '行' : '单头') + ' ' + c.field + '：' + c.from + '→' + c.to).join('；'))]));
      await db.collection(ORDERS).doc(o._id).update({ data: upd });
      if ((p.newCode || p.newTicketNo) && p.syncPlanCodes) {
        try {
          var planW = Array.isArray(o.orderIds) ? { orderIds: String(o._id) } : { orderId: String(o._id) };
          var planQ = await db.collection(PLANS).where(planW).limit(1).get();
          if (planQ.data && planQ.data.length) {
            var thePlan = planQ.data[0];
            var oids = Array.isArray(thePlan.orderIds) ? thePlan.orderIds : (thePlan.orderId ? [thePlan.orderId] : []);
            var idx = oids.indexOf(String(o._id));
            if (idx < 0) idx = 0;
            var pUpd = {};
            if (p.newCode && Array.isArray(thePlan.codes) && idx < thePlan.codes.length) {
              thePlan.codes[idx] = String(p.newCode).trim();
              pUpd.codes = thePlan.codes;
            }
            if (p.newCode && String(thePlan.code || '') === String(o.code || '')) {
              pUpd.code = String(p.newCode).trim();
            }
            if (Object.keys(pUpd).length) {
              pUpd.logs = _.push([logOf(me, '订正同步单号到计划', renameLog.join('；'))]);
              await db.collection(PLANS).doc(thePlan._id).update({ data: pUpd });
            }
          }
        } catch (planErr) { console.error('plan codes sync failed', planErr); }
      }
    }
  }

  return done({
    mode: write ? 'written' : 'dry-run',
    orders: report.length, changedOrders: changedOrders, changedFields: changedFields,
    report: report
  });
}


// ═══════════════════════════════════════════════════════════════
// qPageBoot — 一页一次调用，替掉进页时连调 3-5 次 action 的问题（09-10 性能）
// ═══════════════════════════════════════════════════════════════
async function actQPageBoot(me, e) {
  if (!isActive(me)) return fail('账号未启用');
  const page = e && e.page;
  if (!page) return fail('missing page');
  const role = me.role;

  // ── mine 页 ──
  if (page === 'mine') {
    const boss = isBoss(me);
    const purchase = role === 'purchase' || role === 'admin';

    const [todoRes, puRes, reqRes, ppRes] = await Promise.all([
      actQTodo(me).catch(function () { return null; }),
      boss ? actPendingUsers(me).catch(function () { return { ok: true, data: [] }; }) : Promise.resolve({ ok: true, data: [] }),
      actListRequests(me, { status: 'pending' }).catch(function () { return { ok: true, data: [] }; }),
      boss ? actQPlans(me, { status: 'pending' }).catch(function () { return { ok: true, data: [] }; }) : Promise.resolve({ ok: true, data: [] })
    ]);

    var todo = todoRes && todoRes.ok ? todoRes.data : null;
    var pu = puRes && puRes.ok ? puRes.data : [];
    var req = reqRes && reqRes.ok ? reqRes.data : [];
    var pp = ppRes && ppRes.ok ? ppRes.data : [];

    var result = {
      me: publicUser(me),
      todo: todo,
      badge: (pu || []).length + (req || []).length + (pp || []).length
    };

    // 物采视角：本月入库流水 + 预付额度
    if (purchase) {
      // 「本月」按北京时间：云函数跑在 UTC，每月 1 号 0–8 点用 new Date() 会算成上个月
      var bt = beijingToday();
      var y = bt.slice(0, 4);
      var m = bt.slice(5, 7);
      var [flowRes, cfgRes] = await Promise.all([
        actQFlow(me, { start: y + '-' + m + '-01', end: y + '-' + m + '-31', page: 0 }).catch(function () { return null; }),
        actGetConfig(me).catch(function () { return null; })
      ]);
      result.purchaseFlow = flowRes && flowRes.ok ? flowRes.data : null;
      result.config = cfgRes && cfgRes.ok ? cfgRes.data : null;
    }

    return done(result);
  }

  // ── add 页 ──
  if (page === 'add') {
    const sales = role === 'sales' || role === 'admin';

    const promises = [
      actQPlans(me, { status: 'approved' }).catch(function () { return { ok: true, data: [] }; }),
      sales ? actQPlans(me, { status: 'customer_submitted' }).catch(function () { return { ok: true, data: [] }; }) : Promise.resolve({ ok: true, data: [] })
    ];
    if (sales) {
      promises.push(actQTodo(me).catch(function () { return null; }));
    }

    const results = await Promise.all(promises);
    const approved = results[0] && results[0].ok ? results[0].data : [];
    const customerSubmitted = results[1] && results[1].ok ? results[1].data : [];

    var result = {
      me: publicUser(me),
      planExport: approved.filter(function (p) { return p.exported !== true; }).length,
      planPool: customerSubmitted.length
    };

    if (sales) {
      var todoRes2 = results[2];
      result.salesTodo = todoRes2 && todoRes2.ok ? todoRes2.data : null;

      // 本月全量流水——服务端分页循环拿完，算好 hero 统计值 + 最近 10 条
      var bt2 = beijingToday();   // 本月按北京时间（同上）
      var y = Number(bt2.slice(0, 4)), mo = Number(bt2.slice(5, 7));
      var start = y + '-' + String(mo).padStart(2, '0') + '-01';
      var lastDay = new Date(y, mo, 0).getDate();
      var end = y + '-' + String(mo).padStart(2, '0') + '-' + String(lastDay).padStart(2, '0');

      var allOrders = [];
      var pg = 0;
      while (true) {
        var flowRes = await actQFlow(me, { start: start, end: end, page: pg }).catch(function () { return null; });
        var list = flowRes && flowRes.ok ? flowRes.data : [];
        if (!list || !list.length) break;
        allOrders = allOrders.concat(list);
        if (list.length < 20) break;
        pg++;
        if (pg > 50) break; // 安全阀
      }

      // 服务端直接算好 hero 数字
      // 流水已不按人分，这组「我的本月」数字要自己筛回归自己的
      var outOrders = allOrders.filter(function (o) { return (o.mode === 'out' || o.mode === 'direct') && (!salesScope(me) || ownsSales(me, o)); });
      var heroTons = 0;
      outOrders.forEach(function (o) { heroTons += parseFloat(o.totalWeight || 0); });
      var parties = {};
      outOrders.forEach(function (o) { if (o.party) parties[o.party] = 1; });

      result.salesHero = {
        tons: heroTons.toFixed(3),
        cars: outOrders.length,
        clients: Object.keys(parties).length
      };

      // 最近 10 条流水（含入库）
      result.salesRecent = allOrders.slice(0, 10);
    }

    return done(result);
  }

  return fail('unknown page: ' + page);
}

// 2026-09-21 审核派：老计划的字段值和出库单写法不一样，比之前先归一。
// 规格复用落库那道 normSpecStr（西里尔 Ф→希腊 Φ、去空格、各种乘号→×），
// 再把「Φ16×12米 / Φ16×12M」这种按米写的长度转成毫米——落库入口不转，所以只在比对这里转。
function matchSpecKey(s) {
  return normSpecStr(s).replace(/×(\d{1,2}(?:\.\d+)?)(?:米|M)?$/, function (_m, n) {
    return '×' + Math.round(Number(n) * 1000);
  });
}
// 计划吨数：totalWeight 缺失或为 0 的老计划，用 rows 的 weight 求和
function planMatchWeight(plan) {
  var w = Number(plan.totalWeight || 0);
  if (w > 0) return w;
  return (plan.rows || []).reduce(function (a, r) { return a + (Number(r && r.weight) || 0); }, 0);
}
function matchPlanOrder(plan, order) {
  var planParty = String(plan.customerName || '').trim();
  var orderParty = String(order.party || '').trim();
  if (!planParty) return '计划 customerName 为空，无法核对客户';
  if (!orderParty) return '目标单 party 为空，无法核对客户';
  if (planParty !== orderParty) return '客户不一致：计划=' + planParty + '，目标单=' + orderParty;
  var pDate = String(plan.planDate || '').slice(0, 10);
  var oDate = String(order.date || '').slice(0, 10);
  if (!pDate) return '计划 planDate 为空，无法核对日期';
  if (!oDate) return '目标单 date 为空，无法核对日期';
  var pMs = new Date(pDate + 'T00:00:00+08:00').getTime();
  var oMs = new Date(oDate + 'T00:00:00+08:00').getTime();
  if (isNaN(pMs) || isNaN(oMs)) return '日期解析失败：计划=' + pDate + '，目标单=' + oDate;
  if (oMs < pMs || oMs > pMs + 7 * 86400000) return '日期不在窗口内：计划日期=' + pDate + '，发货日期=' + oDate;
  var planWeight = planMatchWeight(plan).toFixed(3);
  var orderWeight = Number((order.totalWeight || 0)).toFixed(3);
  if (planWeight === '0.000' && orderWeight === '0.000') return '双方吨数都为 0，无法核对';
  if (planWeight !== orderWeight) return '吨数不一致：计划=' + planWeight + '，目标单=' + orderWeight;
  // 比的是「规格集合」：先归一再去重，同一规格拆成两行不算不一致（总吨数上面已核过）
  var specSet = function (list) {
    var seen = {};
    (list || []).forEach(function (r) { var k = matchSpecKey(r && r.spec); if (k) seen[k] = 1; });
    return Object.keys(seen).sort().join(',');
  };
  var planSpecs = specSet(plan.rows);
  var orderSpecs = specSet(order.items);
  if (!planSpecs) return '计划规格为空，无法核对';
  if (!orderSpecs) return '目标单规格为空，无法核对';
  if (planSpecs !== orderSpecs) return '规格集合不一致：计划=[' + planSpecs + ']，目标单=[' + orderSpecs + ']';
  return null;
}

async function actRelinkPlan(me, e) {
  if (me.role !== 'admin' || !isActive(me)) return fail('仅运维可执行重挂');
  var planCode = String(e.plan || '').trim();
  var targetId = String(e.target || '').trim();
  if (!planCode || !targetId) return fail('缺 plan（计划号）或 target（目标单 _id）');
  var write = e.apply === 'RELINK-GO';

  var pr = await db.collection(PLANS).where({ schemeCode: planCode }).limit(2).get();
  var plans = pr.data || [];
  if (!plans.length) return fail('找不到计划 ' + planCode);
  if (plans.length > 1) return fail('计划号 ' + planCode + ' 匹配到多条，拒绝操作');
  var plan = plans[0];

  var curIds = planOrderIds(plan);
  if (!curIds.length) return fail('计划 ' + planCode + ' 没有 orderId，无需重挂');

  var orphanIds = [];
  for (var ci = 0; ci < curIds.length; ci += 100) {
    var part = curIds.slice(ci, ci + 100);
    var existR = await db.collection(ORDERS).where({ _id: _.in(part) }).field({ _id: true }).limit(100).get().catch(function () { return { data: [] }; });
    var existSet = {};
    (existR.data || []).forEach(function (o) { existSet[String(o._id)] = true; });
    part.forEach(function (id) { if (!existSet[id]) orphanIds.push(id); });
  }
  if (!orphanIds.length) return fail('计划 ' + planCode + ' 当前指向的出库单全部存在，不是孤儿，拒绝重挂');

  var targetR = await db.collection(ORDERS).where({ _id: targetId }).limit(1).get();
  var targetOrder = (targetR.data || [])[0];
  if (!targetOrder) return fail('目标出库单 ' + targetId + ' 不存在');

  var alreadyLinked = await db.collection(PLANS).where(_.or([{ orderId: targetId }, { orderIds: targetId }])).field({ _id: true, schemeCode: true }).limit(5).get().catch(function () { return { data: [] }; });
  var otherLinks = (alreadyLinked.data || []).filter(function (p) { return String(p._id) !== String(plan._id); });
  if (otherLinks.length) return fail('目标单已被计划 ' + (otherLinks[0].schemeCode || otherLinks[0]._id) + ' 挂着，拒绝重复挂接');

  var mismatch = matchPlanOrder(plan, targetOrder);
  if (mismatch) return fail(mismatch);

  var report = {
    plan: planCode, planId: String(plan._id),
    orphanIds: orphanIds, target: targetId,
    targetCode: showCode(targetOrder),
    // 这几个值的判定在 matchPlanOrder 里，那里的变量出不来；这里只取来展示，不再参与判断
    match: { party: String(targetOrder.party || '').trim(),
             planDate: String(plan.planDate || '').slice(0, 10), orderDate: String(targetOrder.date || '').slice(0, 10),
             weight: Number(targetOrder.totalWeight || 0).toFixed(3),
             specs: (targetOrder.items || []).map(function (r) { return String(r.spec || ''); }).filter(Boolean).sort().join(',') },
    dryRun: !write
  };

  if (!write) {
    report.msg = '试跑通过，带 apply:"RELINK-GO" 执行写入';
    return done(report);
  }

  var now = new Date();
  var logEntry = {
    action: 'relinkPlan', by: me.name || me._id, at: db.serverDate(),
    detail: '重挂：' + planCode + ' 孤儿=' + orphanIds.join(',') + ' → ' + targetId + '(' + showCode(targetOrder) + ')'
  };

  var planUpdate = {};
  if (plan.orderId && orphanIds.indexOf(String(plan.orderId)) >= 0) {
    planUpdate.orderId = targetId;
  }
  if (Array.isArray(plan.orderIds)) {
    var newOrderIds = plan.orderIds.map(function (oid) {
      return orphanIds.indexOf(String(oid)) >= 0 ? targetId : oid;
    });
    planUpdate.orderIds = newOrderIds;
  }
  if (Array.isArray(plan.codes)) {
    var newCodes = plan.codes.slice();
    if (plan.orderId && orphanIds.indexOf(String(plan.orderId)) >= 0) {
      newCodes[0] = showCode(targetOrder);
    }
    if (Array.isArray(plan.orderIds)) {
      plan.orderIds.forEach(function (oid, k) {
        if (orphanIds.indexOf(String(oid)) >= 0) newCodes[k] = showCode(targetOrder);
      });
    }
    planUpdate.codes = newCodes;
  }
  planUpdate.logs = _.push([logEntry]);

  await db.collection(PLANS).doc(String(plan._id)).update({ data: planUpdate });
  await db.collection(ORDERS).doc(targetId).update({ data: { logs: _.push([logEntry]) } }).catch(function () {});

  report.msg = '重挂完成';
  report.written = true;
  return done(report);
}

async function actAuditDupCode(me) {
  if (me.role !== 'admin' && me.role !== 'boss') return fail('仅运维/领导可用');
  var all = [], lastId = '';
  for (var i = 0; i < 20; i++) {
    var w = lastId ? { _id: _.gt(lastId) } : {};
    var r = await db.collection(ORDERS).where(w).orderBy('_id', 'asc').limit(1000)
      .field({ code: true, ticketNo: true, date: true, totalWeight: true, totalPieces: true,
        voided: true, todoSealed: true, mode: true, truck: true, party: true,
        saleSettleStatus: true, planId: true, wbConfirmed: true, wxStatus: true, items: true }).get();
    if (!r.data || !r.data.length) break;
    r.data.forEach(function (o) { all.push(o); });
    lastId = r.data[r.data.length - 1]._id;
    if (r.data.length < 1000) break;
  }
  var planAll = [], planLastId = '';
  for (var pi = 0; pi < 20; pi++) {
    var pw = planLastId ? { _id: _.gt(planLastId) } : {};
    var pr = await db.collection(PLANS).where(pw).orderBy('_id', 'asc').limit(1000)
      .field({ schemeCode: true, status: true, code: true, codes: true, orderId: true, orderIds: true, exported: true, exportBy: true, customerName: true, planDate: true, totalWeight: true, rows: true }).get();
    if (!pr.data || !pr.data.length) break;
    pr.data.forEach(function (p) { planAll.push(p); });
    planLastId = pr.data[pr.data.length - 1]._id;
    if (pr.data.length < 1000) break;
  }
  var planByOrderId = {};
  planAll.forEach(function (p) {
    if (p.orderId) planByOrderId[String(p.orderId)] = p;
    if (Array.isArray(p.orderIds)) p.orderIds.forEach(function (oid) { if (oid) planByOrderId[String(oid)] = p; });
  });
  var _sc = showCode;
  var rows = all.map(function (o) {
    var plan = planByOrderId[String(o._id)] || null;
    return {
      id: o._id, code: String(o.code || ''), ticketNo: String(o.ticketNo || ''),
      showCode: _sc(o), date: o.date || '', truck: String(o.truck || ''),
      party: String(o.party || ''), pieces: Number(o.totalPieces || 0),
      weight: Number(o.totalWeight || 0), mode: o.mode || '',
      voided: o.voided === true, sealed: o.todoSealed === true,
      settle: String(o.saleSettleStatus || ''),
      planId: String(o.planId || (plan ? plan._id : '') || ''),
      planCode: plan ? String(plan.schemeCode || '') : '',
      planOrderCode: plan ? (Array.isArray(plan.orderIds) && Array.isArray(plan.codes) ? String(plan.codes[plan.orderIds.indexOf(o._id)] || plan.code || '') : String(plan.code || '')) : ''
    };
  });
  var g1 = [], g2 = [], g3 = [], g4 = [];
  var codeMap = {}, ticketMap = {};
  rows.forEach(function (r) {
    if (r.code) { if (!codeMap[r.code]) codeMap[r.code] = []; codeMap[r.code].push(r); }
    var t = r.ticketNo;
    if (t) { if (!ticketMap[t]) ticketMap[t] = []; ticketMap[t].push(r); }
  });
  Object.keys(codeMap).forEach(function (k) { if (codeMap[k].length >= 2) g1.push({ tag: k, rows: codeMap[k] }); });
  Object.keys(ticketMap).forEach(function (k) { if (ticketMap[k].length >= 2) g2.push({ tag: k, rows: ticketMap[k] }); });
  rows.forEach(function (r) {
    if ((r.mode === 'out' || r.mode === 'direct') && r.code && r.ticketNo && r.code !== r.ticketNo) g3.push(r);
  });
  rows.forEach(function (r) {
    if (!r.planOrderCode) return;
    if (r.planOrderCode !== r.code && r.planOrderCode !== r.showCode) g4.push(r);
  });
  var planCodeMap2 = {};
  planAll.forEach(function (p) {
    var sc = String(p.schemeCode || '').trim();
    if (sc) { if (!planCodeMap2[sc]) planCodeMap2[sc] = []; planCodeMap2[sc].push(p); }
  });
  var dupPlanCodes = [];
  Object.keys(planCodeMap2).forEach(function (k) {
    if (planCodeMap2[k].length < 2) return;
    dupPlanCodes.push({ code: k, plans: planCodeMap2[k].map(function (p) {
      return { id: p._id, status: p.status, orderCode: p.code || '' };
    }) });
  });
  var countersInfo = null;
  var collectionExists = null;
  try {
    await db.collection(COUNTERS).doc('__audit_probe__').get();
    collectionExists = true;
  } catch (probeErr) {
    if (_looksAbsent(probeErr)) collectionExists = false;
    else collectionExists = true;
  }
  if (collectionExists === false) {
    countersInfo = { collection: false, keys: [] };
  } else {
    var _today = beijingToday();
    var _ym = _today.slice(0, 7).replace(/-/g, '');
    var _ymd = _today.replace(/-/g, '');
    var keys = [
      'SJTH-' + _ym,
      'RK-' + _ymd,
      'ZF-' + _ymd,
      'JH-' + _ym
    ];
    var cStatus = [];
    for (var ki = 0; ki < keys.length; ki++) {
      try {
        var cr = await db.collection(COUNTERS).doc(keys[ki]).get();
        cStatus.push({ key: keys[ki], seq: Number((cr.data && cr.data.seq) || 0), docExists: true });
      } catch (docErr) {
        cStatus.push({ key: keys[ki], seq: null, docExists: false });
      }
    }
    countersInfo = { collection: true, keys: cStatus };
  }
  var g5 = [];
  try {
    var exAll = [], exLastId = '';
    for (var ei = 0; ei < 20; ei++) {
      var ew = exLastId ? { _id: _.gt(exLastId) } : {};
      var er = await db.collection('exports').where(ew).orderBy('_id', 'asc').limit(1000)
        .field({ fileName: true, type: true, at: true, by: true }).get();
      if (!er.data || !er.data.length) break;
      er.data.forEach(function (x) { exAll.push(x); });
      exLastId = er.data[er.data.length - 1]._id;
      if (er.data.length < 1000) break;
    }
    var allCodes = {};
    rows.forEach(function (r) {
      if (r.code) allCodes[r.code] = true;
      if (r.ticketNo) allCodes[r.ticketNo] = true;
      if (r.showCode) allCodes[r.showCode] = true;
    });
    var sjtRe = /SJTH-\d{6}-\d{3}/g;
    exAll.forEach(function (ex) {
      var fn = String(ex.fileName || '');
      var m; sjtRe.lastIndex = 0;
      while ((m = sjtRe.exec(fn)) !== null) {
        if (!allCodes[m[0]]) {
          g5.push({ code: m[0], fileName: fn, type: ex.type || '', by: ex.by || '',
            at: ex.at ? String(ex.at) : '' });
        }
      }
    });
  } catch (exErr) {
    g5 = [{ error: 'exports 集合读取失败：' + String(exErr && exErr.message || exErr) }];
  }
  var g6 = rows.filter(function (r) {
    return r.mode === 'out' && !r.voided && !/^SJTH-\d{6}-\d{3}$/.test(r.showCode);
  });
  var g8 = [];
  var orderById = {};
  all.forEach(function (o) { orderById[String(o._id)] = o; });
  planAll.forEach(function (p) {
    if (p.status !== 'approved') return;
    var oids = [];
    if (p.orderId) oids.push(String(p.orderId));
    if (Array.isArray(p.orderIds)) p.orderIds.forEach(function (x) { if (x) oids.push(String(x)); });
    // (a) 没挂任何单据号
    if (oids.length === 0) {
      g8.push({
        planId: p._id, planCode: String(p.schemeCode || p.code || ''),
        orderId: '', orderExists: false, tag: 'noLink',
        orderCode: '', orderWeight: 0, orderStatus: null
      });
      return;
    }
    oids.forEach(function (oid) {
      var o = orderById[oid];
      // (b) 挂的单号在 orders 里不存在
      if (!o) {
        g8.push({
          planId: p._id, planCode: String(p.schemeCode || p.code || ''),
          orderId: oid, orderExists: false, tag: 'orphan',
          orderCode: '', orderWeight: 0, orderStatus: null
        });
        return;
      }
      // (c) 挂的单存在但没闭环，且是系统批量闭环导出的
      if (p.exported === true && p.exportBy === '系统批量闭环') {
        var closed = o.wbConfirmed === true || o.wxStatus === 'done' || o.saleSettleStatus === 'settled';
        if (!closed) {
          g8.push({
            planId: p._id, planCode: String(p.schemeCode || p.code || ''),
            orderId: oid, orderExists: true, tag: 'closeAllLeak',
            orderCode: String(o.code || ''), orderWeight: Number(o.totalWeight || 0),
            orderStatus: { wbConfirmed: !!o.wbConfirmed, wxStatus: o.wxStatus || '', settle: o.saleSettleStatus || '' }
          });
        }
      }
    });
  });
  var planByIdMap = {};
  planAll.forEach(function (p) { planByIdMap[String(p._id)] = p; });
  // 值记挂着它的计划号（真值），「最接近」那段要报「已被谁挂着」
  var linkedOrderIds = {};
  planAll.forEach(function (p) {
    planOrderIds(p).forEach(function (oid) { linkedOrderIds[oid] = String(p.schemeCode || p.code || p._id); });
  });
  g8.forEach(function (r) {
    if (r.orderExists) { r.relink = { status: 'skip', reason: '当前单存在，非孤儿' }; return; }
    var p = planByIdMap[String(r.planId)];
    if (!p) { r.relink = { status: 'error', reason: '计划对象未找到' }; return; }
    var candidates = [];
    all.forEach(function (o) {
      if (o.voided === true) return;
      if (linkedOrderIds[String(o._id)] && !planOrderIds(p).some(function (x) { return x === String(o._id); })) return;
      if (matchPlanOrder(p, o) === null) candidates.push(o);
    });
    if (candidates.length === 1) {
      r.relink = { status: 'auto', targetId: String(candidates[0]._id), targetCode: showCode(candidates[0]) };
    } else if (candidates.length === 0) {
      // 2026-09-21 审核派：配不上时把卡在哪个字写出来，不用人去翻库。
      // 同客户、或吨数相同的出库单取最多 3 笔（两样都对的排前，再按日期离计划近的排前），
      // 逐笔跑同一个 matchPlanOrder，失败原因原文带回。
      var pParty = String(p.customerName || '').trim();
      var pW = planMatchWeight(p).toFixed(3);
      var pMs = new Date(String(p.planDate || '').slice(0, 10) + 'T00:00:00+08:00').getTime();
      var near = all.filter(function (o) {
        if (o.voided === true || o.mode !== 'out') return false;
        return (pParty && String(o.party || '').trim() === pParty) || Number(o.totalWeight || 0).toFixed(3) === pW;
      }).map(function (o) {
        var both = (String(o.party || '').trim() === pParty ? 1 : 0) + (Number(o.totalWeight || 0).toFixed(3) === pW ? 1 : 0);
        var oMs = new Date(String(o.date || '').slice(0, 10) + 'T00:00:00+08:00').getTime();
        return { o: o, both: both, gap: (isNaN(pMs) || isNaN(oMs)) ? Infinity : Math.abs(oMs - pMs) };
      }).sort(function (a, b) { return (b.both - a.both) || (a.gap - b.gap); }).slice(0, 3).map(function (x) {
        var o = x.o;
        var why = matchPlanOrder(p, o);
        var owner = linkedOrderIds[String(o._id)];
        if (!why && owner && owner !== String(p.schemeCode || p.code || p._id)) why = '已被计划 ' + owner + ' 挂着';
        return { id: String(o._id), code: showCode(o), reason: why || '判据通过' };
      });
      r.relink = { status: 'manual', nearest: near,
        reason: near.length
          ? '未找到 · 最接近 ' + near.map(function (n) { return n.code + '：' + n.reason; }).join('；')
          : '未找到匹配的目标单（同客户或同吨数的出库单也没有）' };
    } else {
      r.relink = { status: 'manual', reason: '找到 ' + candidates.length + ' 笔候选，需人工选定',
        candidates: candidates.map(function (c) { return { id: String(c._id), code: showCode(c), weight: Number(c.totalWeight || 0) }; }) };
    }
  });
  return done({
    counters: countersInfo,
    totalOrders: all.length, totalPlans: planAll.length,
    allRows: rows,
    group1_dupCode: g1, group2_dupTicket: g2,
    group3_codeTicketMismatch: g3, group4_planOrderMismatch: g4,
    group5_exportOrphans: g5, group6_noPickupCode: g6,
    group8_closeAllLeak: g8,
    dupPlanCodes: dupPlanCodes
  });
}

exports.main = async (event) => {
  // action 必须声明在 try 之外：const 是块级作用域，写在 try 里的话
  // catch 里那句 console.error('[api]', action, err) 会自己抛 ReferenceError，
  // 结果既没有日志、也没有统一话术，整个云函数 reject，原始错误照样弹到用户手机上。
  let action = '';
  try {
    // 定时触发器（config.json 里的 lockSweep）：没有 OPENID，只做锁货到期退回
    if (event && event.Type === 'Timer' && !cloud.getWXContext().OPENID) {
      const n = await expireLocks(true);
      return done({ expired: n });
    }
    const openid = cloud.getWXContext().OPENID;
    action = event.action || '';

    if (action === 'register') return await actRegister(openid, event);
    if (action === 'bindPhone') return await actBindPhone(openid, event);

    const me = await findMe(openid);
    // 结算岗已并入库管：库里若还有老的 settle 账号，一律按库管认，
    // 权限门禁、页签、显示全部走库管，无需改动数据库那条记录。
    if (me && me.role === 'settle') me.role = 'keeper';
    if (action === 'me') return done({ user: publicUser(me) });
    // 公开现货一览：未登录也放行（只读、只回各规格结存）。其余动作仍须注册。
    if (action === 'qPublicStock') return await actPublicStock();
    if (!me) return fail('尚未注册');

    // 退出/登录（2026-09-17）：身份是微信 openid，本机清缓存挡不住——下次一问 me 服务端照样认人，
    // 等于没退。所以「已退出」记在服务端账号上，退出期间除 me/login 外一律不给数据。
    if (action === 'logout') {
      await db.collection(USERS).doc(me._id).update({ data: { loggedOut: true, logoutAt: db.serverDate() } });
      return done({ ok: true });
    }
    if (action === 'login') {
      if (me.status !== 'active') return fail('账号未启用');
      await db.collection(USERS).doc(me._id).update({ data: { loggedOut: false, loginAt: db.serverDate() } });
      return done({ user: publicUser(Object.assign({}, me, { loggedOut: false })) });
    }
    if (me.loggedOut === true) return fail('已退出登录，请重新登录');
    // 手机号没经微信核验的账号（运维除外）先去验证，其余一概不给（2026-09-17 账号唯一性）
    if (needPhone(me)) return fail(NEED_PHONE_MSG);
    // 顺手把锁满 3 天的锁货退回（节流：同实例 1 分钟一次；失败不影响本次请求）
    try { await expireLocks(false); } catch (err) { console.error('锁货到期检查失败', err && err.message); }

    // 客户角色门禁：只放行现货结存查询，钱/流水/明细/写操作全部挡在服务端
    if (me.role === 'guest' && GUEST_ALLOW.indexOf(action) < 0) {
      return fail('客户账号无权进行此操作');
    }
    if (me.role === 'wenxi' && WENXI_ALLOW.indexOf(action) < 0) {
      return fail('闻喜库账号仅可查看提货任务并上传凭证');
    }

    switch (action) {
      case 'qGuestStock':    return await actGuestStock(me);
      case 'qGuestQuotes':   return await actGuestQuotes(me);
      case 'qMillStock':     return await actMillStock(me);
      case 'saveMillStock':  return await actSaveMillStock(me, event);
      case 'getConfig':      return await actGetConfig(me);
      case 'setFundLimit':   return await actSetFundLimit(me, event);
      case 'addFundBatch':   return await actAddFundBatch(me, event);
      case 'delFundBatch':   return await actDelFundBatch(me, event);
      case 'qOrders':        return await actQOrders(me, event);
      case 'qPrices':        return await actQPrices(me);
      case 'qBoot':          return await actQBoot(me, event);
      case 'qStock':         return await actQStock(me, event);
      case 'qLedger':        return await actQLedger(me, event);
      case 'qFlow':          return await actQFlow(me, event);
      case 'qSettled':       return await actQSettled(me);
      case 'qLastIn':        return await actQLastIn(me);
      case 'qOrderDoc':      return await actQOrderDoc(me, event);
      case 'qTrace':         return await actQTrace(me, event);
      case 'qTodo':          return await actQTodo(me, event);
      case 'qBinder':        return await actQBinder(me, event);
      case 'markBinder':     return await actMarkBinder(me, event);
      case 'unmarkBinder':   return await actUnmarkBinder(me, event);
      case 'qPendingReq':    return await actQPendingReq(me, event);
      case 'fixOrderRows':   return await actFixOrderRows(me, event);
      case 'qPageBoot':     return await actQPageBoot(me, event);
      case 'qWenxiTasks':    return await actQWenxiTasks(me);
      case 'qWenxiStock':    return await actQWenxiStock(me);
      case 'applyPlanChange': return await actApplyPlanChange(me, event);
      case 'applyPlanWithdraw': return await actApplyPlanWithdraw(me, event);
      case 'updateMyPlan':   return await actUpdateMyPlan(me, event);
      case 'cancelMyPlan':   return await actCancelMyPlan(me, event);
      case 'confirmPlan':    return await actConfirmPlan(me, event);
      case 'rejectCustomerPlan': return await actRejectCustomerPlan(me, event);
      case 'uploadWenxiBill': return await actUploadWenxiBill(me, event);
      case 'pendingUsers':   return await actPendingUsers(me);
      case 'reviewUser':     return await actReviewUser(me, event);
      case 'activeUsers':    return await actActiveUsers(me);
      case 'qSalesNames':    return await actQSalesNames(me);
      case 'qPlanSuggest':   return await actQPlanSuggest(me);
      case 'setUserRole':    return await actSetUserRole(me, event);
      case 'removeUser':     return await actRemoveUser(me, event);
      case 'resetPwd':       return await actResetPwd(me, event);
      case 'retireUsers':   return await actRetireUsers(me, event);
      case 'addOrder':       return await actAddOrder(me, event);
      case 'applyRequest':   return await actApplyRequest(me, event);
      case 'cancelRequest':  return await actCancelRequest(me, event);
      case 'applyProfile':    return await actApplyProfile(me, event);
      case 'myProfileReq':    return await actMyProfileReq(me);
      case 'applyRetake':     return await actApplyRetake(me, event);
      case 'cancelRetake':    return await actCancelRetake(me, event);
      case 'reviewRetake':    return await actReviewRetake(me, event);
      case 'qEditedSince':    return await actQEditedSince(me, event);
      case 'ackActualAlert':  return await ackActualAlert(me, event);
      case 'resealOrder':    return await actResealOrder(me, event);
      case 'listRequests':   return await actListRequests(me, event);
      case 'reviewRequest':  return await actReviewRequest(me, event);
      case 'verifyOrder':    return await actVerifyOrder(me, event);
      // 封账关闭（2026-09-20）：只管"出不出现在待办里"，账上的字段一个不碰
      case 'waiveWb':        return await actWaiveWb(me, event);
      case 'unwaiveWb':      return await actUnwaiveWb(me, event);
      case 'sealTodo':       return await actSealTodo(me, event);
      case 'unsealTodo':     return await actUnsealTodo(me, event);
      case 'qSealable':      return await actQSealable(me, event);
      case 'savePrices':     return await actSavePrices(me, event);
      case 'settleItem':     return await actSettleItem(me, event);
      case 'deletePrices':   return await actDeletePrices(me, event);
      case 'unsettleOrder':  return await actUnsettleOrder(me, event);
      case 'submitPlan':     return await actSubmitPlan(me, event);
      case 'myPlans':        return await actMyPlans(me);
      case 'setCompany':     return await actSetCompany(me, event);
      case 'qPlans':         return await actQPlans(me, event);
      case 'reviewPlan':     return await actReviewPlan(me, event);
      case 'issuePickup':    return await actIssuePickup(me, event);
      case 'keeperConfirmBill': return await actKeeperConfirmBill(me, event);
      case 'markPlanExported': return await actMarkPlanExported(me, event);
      case 'savePlanTrucks': return await actSavePlanTrucks(me, event);
      case 'fillLockTrucks': return await actFillLockTrucks(me, event);
      case 'markSaleInvoice': return await actMarkSaleInvoice(me, event);
      case 'qSaleUninvoiced':   return await actQSaleUninvoiced(me);
      case 'markSaleInvoiceBatch': return await actMarkSaleInvoiceBatch(me, event);
      case 'uploadWarehouseBill': return await actUploadWarehouseBill(me, event);
      case 'carMedia':       return await actCarMedia(me, event);
      case 'issueSaleBill':  return await actIssueSaleBill(me, event);
      case 'settleSale':     return await actSettleSale(me, event);
      case 'settleSaleBatch': return await actSettleSaleBatch(me, event);
      case 'qSaleUnsettled': return await actQSaleUnsettled(me);
      case 'unsettleSale':   return await actUnsettleSale(me, event);
      case 'relinkPlan':     return await actRelinkPlan(me, event);
      case 'auditDupCode':   return await actAuditDupCode(me);
      default:               return fail('未知操作 ' + action);
    }
  } catch (err) {
    // 原来是把 err.message 原样返回：数据库报错里带集合名、errCode、文档 id，
    // 一路弹到用户手机上。业务错误走 fail() 正常返回，走到这里的都是意外，统一话术。
    console.error('[api]', action, err);
    return diagFail('操作没完成', err);
  }
};
