// 结算单解析与对账
// action = 'parse'  上传的结算单拆开，和我方单据比对，只返回结果不写库
// action = 'apply'  把确认过的比对结果回填到我方单据
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const XLSX = require('xlsx');
const AdmZip = require('adm-zip');
// 封账线：与 miniprogram/utils/settlelock.js、api.settleFrozen 同口径（本文件是小程序那份的逐字镜像，preflight 第十二项盯着）
const { settleFrozen, SETTLE_LOCK_BEFORE } = require('./settlelock.js');
// 2026-09-25 审核 5g-8：金额到分引镜像正本 price.js 的 r2（原来本地抄一个 money2，审核不认）；名字 money2 留着，文件里 19 处调用不动
const money2 = require('./price.js').r2;
const CENTS = require('./cents.js');   // 问894-8：发票对账一律整数分、毫吨，容差写成整数常量
// 2026-10-03 A1 ③：清单对库存的规格归一用共享规格键（shared/speckey.js 生成的镜像，同 api/ai stockagg）
const { specKey } = require('./speckey.js');
const STMT = require('./stmtcheck.js');   // 问162-03 对账单逐行对（纯函数）
const WG = require('./writegate.js');   // 2026-10-10 T 路（Codex 终审 P1-2）：共同停写闸（shared/writegate.js 生成的镜像），和 api 同一口径
// 2026-09-27 第 74 条（规格-74 §3.1～§3.4，审核 5dv ②③）：F11 编号核心用 api 那份逐字镜像（reqcore.js），同一个 reqResults、同一套字段和加盐摘要。
// settle 云函数超时 60 秒：停写 90 秒、「处理中」窗口 120 秒（≥ 超时 2 倍），占位记录上写 pendMs，api 那边转核实等按它认；只有 orders 盖编号
const RC = require('./reqcore.js')({
  rawDb: cloud.database(),
  cleanArg: function (a) { return a; },
  fail: function (m) { return { ok: false, msg: m }; },
  isActive: function (u) { return !!u && u.status === 'active'; },
  lateMs: 90000,
  pendingMs: 120000,
  pendMsOnRecord: true,
  stampCols: function () { return ['orders']; },
  skipActs: function () { return []; },
  replayOk: function () { return []; },
  voidOk: function () { return []; },
  audit: async function (me, action, why, rid) {
    try { await cloud.database().collection('oplogs').add({ data: { t: new Date(), ymd: beijingYMD(), by: String((me && me.name) || ''), byRole: String((me && me.role) || ''), act: '提交编号被拒', note: why + '（' + String(action || '').replace(/[^A-Za-z]/g, '').slice(0, 30) + '）', kind: 'reqAudit', result: 'denied', reqId: String(rid || '') } }); }
    catch (err) { console.error('[74] 审计没记上', err && err.message); }
  },
  origOf: function () { return null; },
  kindOf: function () { return {}; },
  stateHook: function () { return {}; },
  stCol: function () { return ''; },
  invariant: function () { return {}; },
  keep: function (d) { return settleKeep(d); }
});
const db = RC.db;
const { REQ_CTX, REQ_ID_RE, reqBegin, reqEnd, reqUnknown } = RC;
// 规格 §3.4：写成字面量（d337 H2 / H3 用正则取）
const PENDING_MS = 120000, LATE_MS = 90000;
// 规格 §11.6：回放只存数字——按动作挑数字字段，字符串、名单、以原因文字为键的对象一律不存
function settleKeep(d) {
  if (!d || typeof d !== 'object') return null;
  const n = function (v) { return typeof v === 'number' && isFinite(v) ? v : undefined; };
  const pick = function (o, ks) { const r = {}; ks.forEach(function (k) { const v = n(o && o[k]); if (v !== undefined) r[k] = v; }); return r; };
  const act = d.__act;
  // 2026-09-27 T2：这四件都记审计，留 aud:1 当记号——api 定时对账只找带记号的完成点补审计，旧结果不碰
  const r = settleKeepBody(d, act, n, pick);
  if (['shipImport', 'apply', 'invoiceApply', 'invoiceUnapply'].indexOf(act) >= 0) r.aud = 1;
  return r;
}
function settleKeepBody(d, act, n, pick) {
  if (act === 'shipImport') return Object.assign(pick(d, ['created', 'skipped', 'weight']), { badDateN: Array.isArray(d.badDate) ? d.badDate.length : 0 });
  if (act === 'apply') return Object.assign(pick(d, ['matched']), { summary: pick(d.summary, ['okN', 'diffN', 'missN', 'redN', 'extraN']), applied: pick(d.applied, ['ok', 'fail', 'skipped', 'rejected', 'restated']) });
  // 问906 合入 q894：906 原把 state 字符串也存进回放，违反 §11.6（d337 R 断言只收数字），这里去掉字符串、数字字段照 906 多存 failedCars／heldSpecs
  if (act === 'invoiceApply') return { applied: pick(d.applied, ['cars', 'items', 'amount', 'skipped', 'ambiguous', 'alreadyCars', 'alreadyAmount', 'alreadyTons', 'unwrittenCars', 'failedCars', 'heldSpecs']) };   // 回放只存数字（§11.6）：名单和对象不存
  if (act === 'invoiceUnapply') return { unapplied: pick(d.unapplied, ['cars', 'items', 'amount']) };
  return {};
}
const _ = db.command;

const COUNTERS = 'counters';
// 与 api 保持同一套规则：出库单号 ＝ 提货单号 SJTH-YYYYMM-NNN（2026-08-27 用户定）。
// 两个云函数都会发号，规则不一致就会发出两种格式的号、还可能撞号。
const CODE_PREFIX = { in: 'RK', out: 'SJTH-', direct: 'ZF' };
const CODE_BY_MONTH = { out: true };
// 单据编号：独立 counters 集合 + 事务原子取号，杜绝并发撞号（口径同 api，见 api/index.js nextCode）。
// counters 存在 → 只走事务（失败重试；仍失败报错让用户重试，绝不退回 count()+1 以免发重号）；
// counters 确实不存在 → 全程 count()+1，各实例一致。只有「集合不存在」错误才切 count()+1。
let _countersExists = null;
// 2026-09-27 第 74 条（审核 5dv「跟上 55」）：判成「没有 counters」只记 60 秒，之后重查——原来热实例一旦判错就永久退回 count()+1（同 api 55 的 countersGone / countersKnownGone）
let _countersGoneAt = 0;
function countersGone() { _countersExists = false; _countersGoneAt = Date.now(); }
function countersKnownGone() { if (_countersExists === false && Date.now() - _countersGoneAt >= 60000) _countersExists = null; return _countersExists === false; }
function _looksAbsent(e) {
  const s = String((e && (e.errMsg || e.message)) || e || '');
  // counters 的 key 按天分，每天第一次取号那个「文档」必然不存在，而它的报错文案里也有 not exist。
  // 原来会被误判成「集合不存在」→ 热实例把 _countersExists 永久置 false → 这个实例从此走 count()+1，
  // 而 api 那边仍在用原子计数器：两套口径并行发号，必然撞号。只认集合级信号。
  if (/document|文档/i.test(s)) return false;
  return /collection.*not exist|502005|COLLECTION_NOT_EXIST|集合不存在/i.test(s);
}
async function nextCode(mode, dateYMD) {
  const prefix = CODE_PREFIX[mode] || 'DJ';
  const ymd = String(dateYMD);
  const byMonth = CODE_BY_MONTH[mode] === true;
  const day = byMonth ? ymd.slice(0, 7).replace(/-/g, '') : ymd.replace(/-/g, '');
  const key = prefix.replace(/-+$/, '') + '-' + day;
  // 与 api 的 nextCode 逐字同一套：按「本月前缀下已有的最大序号 +1」取号，
  // 不按日期区间 count——作废或手工补录过的单会让 count 小于实际号，一发就撞。
  const seqNow = async () => {
    const pre = prefix + day + '-';
    // 三样取最大，缺一不可：
    //   1) code 里已发的号——正常情况只看它就够；
    //   2) ticketNo 里的号——换号规则之前建的单，code 还是老的 CK…，
    //      但提货单号那栏填的已经是 SJTH-…，那些号在纸质单上真发出去了，不能再发一次；
    //   3) 本月出库单张数——兜底。上面两栏都没填的历史单同样占着「当月第几批」的位子，
    //      不数进来的话新单会从 001 重发，直接跟手里的纸质单撞号。
    // 只增不减：宁可跳号，也绝不重号。
    const r = await db.collection('orders').where({ mode: mode })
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
    : ((await db.collection('orders').where({ mode: mode, date: ymd }).count()).total || 0);
  const countWay = async () => {
    return prefix + day + '-' + String((await baseCount()) + 1).padStart(3, '0');
  };
  const raw = await _nextCodeRaw(key, prefix, day, baseCount, countWay);
  // settle nextCode 撞号查重：撞了就跳号重试，最多 5 次（2026-09-21 重号修复，同 api nextCode）
  // ⚠ 注意：settle 和 api 是两个独立云函数，各有各的 _countersExists 缓存，却写同一个 orders 集合。
  // counters 不存在时两边都走 count()+1 → 跨函数撞号窗口约秒级。本循环只能挡住「对方已写完」的情况，
  // 把窗口从秒级收到毫秒级。彻底根治要靠建好 counters 集合（事务原子取号，跨函数共享序号）。
  let code = raw;
  for (let dup = 0; dup < 5; dup++) {
    const hit = await db.collection('orders').where(_.or([{ code: code }, { ticketNo: code }]))
      .field({ _id: true }).limit(1).get().catch(function (err) { err.readDown = true; throw err; });   // 2026-09-27 71 ★：查重读失败照抛，不当不撞（可能发重号）
    if (!hit.data || !hit.data.length) return code;
    console.warn('nextCode 撞号 ' + code + '，跳号重试');
    var m = /-(\d{3,})$/.exec(code);
    var next = m ? Number(m[1]) + 1 : (await baseCount()) + 1;
    code = prefix + day + '-' + String(next).padStart(3, '0');
  }
  throw new Error('单号连续 5 次撞号（' + raw + '），请联系运维检查 counters 集合');
}
async function _nextCodeRaw(key, prefix, day, baseCount, countWay) {
  if (countersKnownGone()) return countWay();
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
      } catch (e) { lastErr = e; if (_looksAbsent(e)) { countersGone(); return countWay(); } }
    }
    console.error('取号事务多次失败', key, lastErr);
    throw new Error('系统繁忙，取号失败，请重试');
  } catch (e) {
    if (_looksAbsent(e)) { countersGone(); return countWay(); }
    throw e;
  }
}

// 到货通知单号 DH-YYYYMM-NNN：一批建龙发货表导入 = 一张到货通知单 = 一个号，
// 盖到这一批每张入库单上，导出通知单时按它归拢。规则同月度号：只增不减、事务防并发撞号。
// 它不是单据类型（不挂 mode），种子从入库单 noticeNo 里取本月最大值。
async function nextNoticeNo(dateYMD) {
  const mon = String(dateYMD).slice(0, 7).replace(/-/g, '');   // YYYYMM
  const pre = 'DH-' + mon + '-';
  const key = 'DH-' + mon;
  const seqNow = async () => {
    const r = await db.collection('orders').where({ mode: 'in' })
      .orderBy('createTime', 'desc').limit(500).field({ noticeNo: true }).get();
    let mx = 0;
    (r.data || []).forEach(x => {
      const c = String(x.noticeNo || '');
      if (c.indexOf(pre) === 0) { const n = Number(c.slice(pre.length)); if (n > mx) mx = n; }
    });
    return mx;
  };
  const countWay = async () => pre + String((await seqNow()) + 1).padStart(3, '0');
  var raw;
  if (countersKnownGone()) { raw = await countWay(); }
  else {
    try {
      const seed = await db.collection(COUNTERS).doc(key).get().catch(e => { if (_looksAbsent(e)) throw e; return null; });
      if (!seed || !seed.data) {
        await db.collection(COUNTERS).add({ data: { _id: key, seq: (await seqNow()) } }).catch(e => { if (_looksAbsent(e)) throw e; });
      }
      _countersExists = true;
      let lastErr; var got = null;
      for (let i = 0; i < 4; i++) {
        try {
          got = await db.runTransaction(async t => {
            const d = await t.collection(COUNTERS).doc(key).get();
            const curSeq = Number((d.data && d.data.seq) || 0);
            await t.collection(COUNTERS).doc(key).update({ data: { seq: curSeq + 1 } });
            return curSeq + 1;
          });
          break;
        } catch (e) { lastErr = e; if (_looksAbsent(e)) { countersGone(); got = null; break; } }
      }
      if (got) raw = pre + String(got).padStart(3, '0');
      else if (countersKnownGone()) raw = await countWay();
      else { console.error('到货通知单取号事务多次失败', key, lastErr); throw new Error('系统繁忙，取号失败，请重试'); }
    } catch (e) {
      if (_looksAbsent(e)) { countersGone(); raw = await countWay(); }
      else throw e;
    }
  }
  // 查重+跳号：同 nextCode（2026-09-21 重号修复）
  // ⚠ 跨函数残余风险同上——settle 和 api 各自查重能挡住大部分，彻底根治靠 counters 集合。
  var code = raw;
  for (var dup = 0; dup < 5; dup++) {
    var hit = await db.collection('orders').where({ noticeNo: code })
      .field({ _id: true }).limit(1).get();   // 2026-09-27 71 ★：发号后查重读失败照抛（原来当不撞，可能发重号）
    if (!hit.data || !hit.data.length) return code;
    console.warn('settle nextNoticeNo 撞号 ' + code + '，跳号重试');
    var m = /-(\d{3,})$/.exec(code);
    var next = m ? Number(m[1]) + 1 : (await seqNow()) + 1;
    code = pre + String(next).padStart(3, '0');
  }
  throw new Error('到货通知单号连续 5 次撞号（' + raw + '），请联系运维检查 counters 集合');
}

// 规格归一化：结算单里的Ф是西里尔字母，我们打的Φ是希腊字母，
// 长得一样编码不同，不统一一条都对不上
function normSpec(s) {
  if (s === null || s === undefined) return '';
  return String(s)
    // 全角→半角、西里尔 х 当乘号：与 miniprogram/utils/specs.js 同一套（2026-09-02 通篇查：
    // 前端加了这两条，服务端三份都没跟，「Φ３２×１２０００」「Φ32х12000」入库后看板/台账多一档）
    .replace(/[\uFF01-\uFF5E]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
    .replace(/[ФΦφфΦ⌀∅]/g, 'Φ')
    .replace(/[×xXхХ*]/g, '×')
    .replace(/\s/g, '')
    .replace(/mm$/i, '')
    .toUpperCase();
}

function pad(n) { return String(n).padStart(2, '0'); }

// 日期可能是 Date、'2026-08-09'、'2026/8/9'、或 Excel 的序列号
function toYMD(v) {
  if (v === null || v === undefined || v === '') return '';
  if (v instanceof Date) {
    return v.getFullYear() + '-' + pad(v.getMonth() + 1) + '-' + pad(v.getDate());
  }
  if (typeof v === 'number') {
    const d = new Date(Math.round((v - 25569) * 86400 * 1000));
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }
  const s = String(v).trim().replace(/\//g, '-');
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return s;
  // 真日期校验：2026-00-08、2026-13-45 这类形状合法的假日期一律不认，返回空串。
  // 下游的 ^\d{4}-\d{2}-\d{2}$ 闸门只查形状拦不住它们，写进 orders.date 后
  // 按日期区间的台账/流水/报表一条都查不到，库存却算得到——有货无账。
  const yy = Number(m[1]), mo = Number(m[2]), da = Number(m[3]);
  const d = new Date(Date.UTC(yy, mo - 1, da));
  if (d.getUTCFullYear() !== yy || d.getUTCMonth() !== mo - 1 || d.getUTCDate() !== da) return '';
  return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
}

// 问894-3：没取到不等于零。认不出（空、乱串、NaN）回 null，由调用方点名停下；num() 仍是「缺了就是 0」的老口径，只留给确实可以当 0 的地方
function numOrNull(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  let s = String(v);
  // 全角数字/逗号/句点/减号先归一，否则文本单元格里的全角字符会被当成 NaN→0（金额、数量凭空丢失）
  s = s.replace(/[０-９]/g, d => String.fromCharCode(d.charCodeAt(0) - 0xFEE0))
       .replace(/[，]/g, '')
       .replace(/[．。]/g, '.')
       .replace(/[－–—−]/g, '-')
       .replace(/[,\s]/g, '');
  if (s === '') return null;
  const n = Number(s);
  return isNaN(n) ? null : n;
}
function num(v) { const n = numOrNull(v); return n === null ? 0 : n; }

// 北京日期（云函数跑在 UTC，直接 new Date() 取日期在深夜会差一天）
function beijingYMD() {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}

// 没销售单价，不许出单（2026-09-02 用户定，硬口径）。
// 与 api/index.js 的 missingSalePrice 逐字一致——两份分叉就等于留了一扇后门，
// 从这条导入路进来的单照样能没有价（wbRequired 那个戳当初就漏过这条路）。
// 起因见 api 那份注释：山西立昂 8-31 那车 37.678 吨，发了货、系统里没有价。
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

function normTruck(s) {
  return String(s || '').replace(/\s/g, '').toUpperCase();
}

// 操作日志（2026-08-30 用户定：每一步操作都要留痕）。
// 批量导入、发票认领这类动作要么不落在某一张单上，要么一次动好几张，
// 挂不到单据的 logs 里，统一进 oplogs，跟 api 那边同一张表、同一套字段。
// 写失败一律吞掉——留痕重要，但不能因为它没写成就让人干不了活。
// 2026-09-27 第 73 条（规格-73 §二，审核 5er / 5ew）：回真 / 假——写成回 true；写失败记云日志全文、落一条 auditMiss（运维待办「审计没写上」），回 false，不抛、不挡主流程
// 2026-09-27 T2（Codex 第十轮 §73，落实单 T2）：审计和完成点绑定——每条带操作键 opKey（= 本次提交编号；没编号的 warehouseRecon 现生成）、
// 本次写过的单（全量不截，按条件批量改的记张数，找单按 reqTrail = 编号）、操作人 openid（oplogs 里打码，auditMiss 里全文）、版本 v:2。
// oplogs 用确定的 _id（op_ + opKey）：撞了算已有；写失败先按 _id 回查一次（落库成功但回包超时），查到算写上。
// 真没写上：落 auditMiss（am_ + opKey，原时刻、全文、全对象），回 'miss'；也没落上回 'lost'——带编号的由 api 定时对账按完成点补出这一件，没编号的调用方事前停
function maskOid(o) { o = String(o || ''); return o.length > 8 ? o.slice(0, 4) + '****' + o.slice(-4) : (o ? '****' : ''); }
function auditMeta() {
  const c = REQ_CTX.getStore(), objs = {};
  if (c && c.objs) Object.keys(c.objs).sort().forEach(function (k) { objs[k] = Object.keys(c.objs[k]).sort(); });
  const rid = (c && c.rid) || '';
  return { opKey: rid || ('wr' + Date.now().toString(36) + require('crypto').randomBytes(8).toString('hex')), reqId: rid, objs: objs, bulk: Object.assign({}, (c && c.bulk) || {}), byOpenid: String(cloud.getWXContext().OPENID || '') };
}
async function oplog(name, role, act, note) {
  const m = auditMeta(), t = new Date(), ymd = beijingYMD();
  const rec = { t: t, ymd: ymd, by: String(name || ''), byRole: String(role || ''), act: String(act || ''), note: String(note || ''),
    opKey: m.opKey, reqId: m.reqId, objs: m.objs, bulk: m.bulk, openid: maskOid(m.byOpenid), v: 2 };
  try {
    await db.collection('oplogs').add({ data: Object.assign({ _id: 'op_' + m.opKey }, rec) });
    return 'ok';
  } catch (err) {
    if (err && Number(err.errCode) === -502001) return 'ok';   // 同键已有：上一次其实写上了
    const g = await db.collection('oplogs').where({ _id: 'op_' + m.opKey }).limit(1).get().catch(function () { return null; });
    if (g && (g.data || [])[0]) return 'ok';
    console.error('[73] 审计没写上', m.opKey, act, note, err && (err.errCode + ' ' + (err.errMsg || err.message)));
    try {
      await db.collection('auditMiss').add({ data: { _id: 'am_' + m.opKey, opKey: m.opKey, reqId: m.reqId, act: String(act || ''), note: String(note || ''), objs: m.objs, bulk: m.bulk,
        by: String(name || ''), byRole: String(role || ''), byOpenid: m.byOpenid, at: t, ymd: ymd, src: 'settle', v: 2 } });
      return 'miss';
    } catch (e2) {
      if (e2 && Number(e2.errCode) === -502001) return 'miss';
      console.error('[73] auditMiss 也没写上（只剩云日志）', m.opKey, act, e2 && e2.message);
      return 'lost';
    }
  }
}

// 2026-10-04 文件类 R0 d730：读文件的动作只认「本页上传目录」下的云存储文件——
// 原来 event.fileID 原样交给 cloud.downloadFile，云函数有全环境读权限：拿到别人的 fileID（客户银行流水 payproof/、
// 闻喜库单据 wenxi/、导出的带成本表 export/）就能喂给识别/解析，ocrOutBill 失败时还把图上读到的字原样回出去。
// 目录取自小程序端 wx.cloud.uploadFile 的 cloudPath（同 ai 的 UPLOAD_DIRS 做法）。
// planParse / saleQuoteParse / ocrSaleQuote 目前没有页面调用（d68 仍演练）：先定目录 plan/、quote/，以后接页面照这个传
const SETTLE_FILE_DIRS = {
  lookupStock: ['lookup/'], ocrPrice: ['ocr/'], ocrMill: ['millocr/'],
  sniff: ['ship/', 'settle/'], parse: ['ship/', 'settle/'], apply: ['ship/', 'settle/'],
  priceParse: ['ship/', 'settle/'], shipParse: ['ship/', 'settle/'], warehouseRecon: ['ship/', 'settle/'], stmtSniff: ['ship/', 'settle/'], stmtExport: ['ship/', 'settle/'], stmtRecon: ['ship/', 'settle/'], stmtLog: ['ship/', 'settle/'],
  invoiceParse: ['invoice/'], invoiceApply: ['invoice/'], invoiceUnapply: ['invoice/'],
  saleInvoiceParse: ['saleinv/'], ocrSaleInvoice: ['saleinvocr/'], ocrOutBill: ['outbill/'], outParse: ['outdoc/'],
  planParse: ['plan/'], saleQuoteParse: ['quote/'], ocrSaleQuote: ['quote/']
};
// 2026-10-04 文件类 R2 d730：只认本环境的文件——cloud://<本环境号>.<桶>/路径；环境号取 getWXContext().ENV（取不到退回 TCB_ENV，都取不到一律不认）
function fileEnvId() {
  let env = '';
  try { env = String(((typeof cloud !== 'undefined' && cloud.getWXContext()) || {}).ENV || ''); } catch (err) { env = ''; }
  if (!env && typeof process !== 'undefined') env = String((process.env && process.env.TCB_ENV) || '');
  return /^[A-Za-z0-9-]{4,64}$/.test(env) ? env : '';
}
// 2026-10-04 文件类 R2/R3 d730：fileID 必须是字符串；带 % 的（%2e%2e 之类编码）、带 ..、?、#、反斜杠的一律不认；回路径（不认回空串）
function envFilePath(fileID) {
  if (typeof fileID !== 'string') return '';
  const env = fileEnvId();
  if (!env) return '';
  const m = /^cloud:\/\/([A-Za-z0-9-]+)\.[A-Za-z0-9-]+\/([^?#%\\]+)$/.exec(fileID);
  if (!m || m[1] !== env || m[2].indexOf('..') >= 0) return '';
  return m[2];
}
// 2026-10-23 C035 遗留（u1023-misc）：目录白名单只核前缀、不核上传人——别人（比如库管 k）AI 上传链路里的 fileID（outbill/<k 的本人段>/…）被另一个人拿到，
// 照样能喂给识别，ocrOutBill 失败还会把图上读到的字原样回出去。现在与 ai 的 fileOk 同一套本人段（sha256(openid) 前 12 位 hex，由 ai.upTicket 发路径）：
//  ① SETTLE_OWNER_STRICT（ocrOutBill）：出库单识别的三个上传页（detail／planexport／pickup-tool）已全走 AI.upPath 带本人段，文件必须在「outbill/ + 本人段 + /」下；AI 没开退回老路径时识别会提示重新上传；
//  ② 其余动作（目录里仍有页面不带本人段的老路径）：路径若是「目录 + 12 位 hex 段 + /」这种带本人段的形态，那一段必须是本人的；不带本人段的老路径照旧只核目录
const SETTLE_OWNER_STRICT = ['ocrOutBill'];
function settleOwnerSeg(openid) { return require('crypto').createHash('sha256').update(String(openid || '')).digest('hex').slice(0, 12); }
function settleFileOk(act, fileID, openid) {
  const p = envFilePath(fileID);   // 2026-10-04 文件类 R2 d730
  if (!p) return false;
  const dirs = Object.prototype.hasOwnProperty.call(SETTLE_FILE_DIRS, act) ? SETTLE_FILE_DIRS[act] : [];
  const seg = openid ? settleOwnerSeg(openid) : '';   // 没传 openid＝认不出人：严格动作一律拒、带本人段形态的一律拒（宁严勿松）
  const strict = SETTLE_OWNER_STRICT.indexOf(act) >= 0;
  return dirs.some(function (d) {
    if (p.indexOf(d) !== 0) return false;
    const rest = p.slice(d.length);
    if (strict) return !!seg && rest.indexOf(seg + '/') === 0 && rest.length > seg.length + 1;
    const m = /^([0-9a-f]{12})\//.exec(rest);
    return m ? (!!seg && m[1] === seg) : true;
  });
}
// 2026-10-04 文件类 R0 d730：超大文件不硬解析（云函数内存/超时会把人晾在「识别中」）；上限远高于建龙任何一张真表
const SHEET_MAX_BYTES = 20 * 1024 * 1024;
// 腾讯云通用印刷体识别：Base64 后不超过 10MB，原图约 7MB
const OCR_MAX_BYTES = 7 * 1024 * 1024;

// 上传的常常是图片/PDF。先看文件头几个字节，不是表格就当场返回中文提示，
// 别把图片喂给 xlsx——既避免英文报错泄露，也省掉那段白耗的解析时间。
function assertSpreadsheet(buf) {
  if (!buf || buf.length < 4) {
    throw new Error('文件为空或已损坏，请重新上传有效的表格文件（.xlsx/.xls）。');
  }
  if (buf.length > SHEET_MAX_BYTES) {
    throw new Error('文件太大（超过 20MB），请只导出需要的那张表再上传。');
  }
  const b = buf;
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) {
    throw new Error('上传的是图片文件（PNG），不是表格。请上传建龙导出的 Excel 表格（.xlsx/.xls）。');
  }
  if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) {
    throw new Error('上传的是图片文件（JPG），不是表格。请上传建龙导出的 Excel 表格（.xlsx/.xls）。');
  }
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) {
    throw new Error('上传的是图片文件（GIF），不是表格。请上传建龙导出的 Excel 表格（.xlsx/.xls）。');
  }
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) {
    throw new Error('上传的是 PDF 文件，不是表格。请上传建龙导出的 Excel 表格（.xlsx/.xls）。');
  }
  // xlsx/xlsm 是 zip（PK，0x50 0x4B）；老 xls 是 0xD0 0xCF；csv 是纯文本——都放行
}

// ---------- 解析 ----------
// 结算单列位置各版本会差一两列（建投版多了「厂家/单位」，序号在或不在），
// 所以不认死列号，改成按表头文字定位。表头行=同时出现「规格」「数量」「车牌/发货通知单号」的那一行。
function findHeaderRow(raw) {
  for (let i = 0; i < Math.min(raw.length, 15); i++) {
    const j = (raw[i] || []).join('|');
    if (j.indexOf('规格') >= 0 && j.indexOf('数量') >= 0 &&
        (j.indexOf('车牌') >= 0 || j.indexOf('发货通知单号') >= 0)) return i;
  }
  return -1;
}
// 「标准单价」「金额」各跨含税/不含税两列，用子表头行认哪列是不含税
function pairTaxCols(H, H2, baseCol) {
  if (baseCol < 0) return [-1, -1];
  // 「标准单价」「金额」各跨含税/不含税两列，判据只有一个：哪一列写了「不含税」三个字。
  // 这三个字可能写在真表头 H 里（单表头行的表），也可能写在子表头行 H2 里（合并单元格的表），
  // 所以两行都要看。不要去猜「H2 是不是子表头」——
  //   · 猜错一次就整体互换，一车差一个税点；
  //   · 判据不管怎么写都会被子表头里的税率数字、纯空格单元格之类打穿。
  // 数据行不会写「含税/不含税」这几个字，所以直接找字就够了，不需要任何启发式。
  const has = (c, kw) => {
    const a = String((H || [])[c] || ''), b = String((H2 || [])[c] || '');
    return a.indexOf(kw) >= 0 || b.indexOf(kw) >= 0;
  };
  let taxCol = baseCol, noTaxCol = baseCol + 1;
  if (has(baseCol, '不含税'))          { noTaxCol = baseCol; taxCol = baseCol + 1; }
  else if (has(baseCol + 1, '不含税')) { taxCol = baseCol; noTaxCol = baseCol + 1; }
  else if (has(baseCol, '含税'))       { taxCol = baseCol; noTaxCol = baseCol + 1; }
  else if (has(baseCol + 1, '含税'))   { noTaxCol = baseCol; taxCol = baseCol + 1; }
  return [taxCol, noTaxCol];
}

function parseSheetRows(raw) {
  const hr = findHeaderRow(raw);
  if (hr < 0) return [];
  const H = (raw[hr] || []).map(x => String(x || ''));
  const H2 = (raw[hr + 1] || []).map(x => String(x || ''));
  const specC = colIndex(H, ['规格']), qtyC = colIndex(H, ['数量']), truckC = colIndex(H, ['车牌']);
  const dateC = colIndex(H, ['发货日', '发货日期']), ticketC = colIndex(H, ['发货通知单号', '通知单号']);
  const productC = colIndex(H, ['产品名称', '品名', '产品']), gradeC = colIndex(H, ['材质']), projectC = colIndex(H, ['项目名称']);
  const baseC = colIndex(H, ['基准价']), stdC = colIndex(H, ['标准单价', '含税单价', '单价']), amtC = colIndex(H, ['金额']);
  const taxRateC = colIndex(H, ['税率']), taxC = colIndex(H, ['税额']);
  const [priceTaxC, priceNoTaxC] = pairTaxCols(H, H2, stdC);
  const [amtTaxC, amtNoTaxC] = pairTaxCols(H, H2, amtC);

  const rows = [];
  let lastProject = '';
  for (let i = hr + 1; i < raw.length; i++) {
    const r = raw[i] || [];
    const spec = normSpec(r[specC]);
    const qty = num(r[qtyC]);
    const truck = normTruck(r[truckC]);
    // 有规格、有数量、有车牌号，才当数据行；表头和小计自然被滤掉。
    // 数量判 ===0 而不是 <=0：结算单里的红冲/退货行是负数，
    // 原来一并丢掉，这批金额不参与对账、界面也不提示，跟钢厂总额永远差着。
    if (!spec || qty === 0 || !truck) continue;
    const pj = String(r[projectC] || '').trim();
    if (pj) lastProject = pj;
    rows.push({
      line: i + 1,
      project: lastProject,
      area: '',
      product: String(r[productC] || '').trim(),
      grade: String(r[gradeC] || '').trim(),
      spec: spec,
      qty: qty,
      ticket: String(r[ticketC] || '').trim(),
      basePrice: num(r[baseC]),
      priceTax: num(r[priceTaxC]),
      priceNoTax: num(r[priceNoTaxC]),
      amountTax: num(r[amtTaxC]),
      amountNoTax: num(r[amtNoTaxC]),
      taxRate: num(r[taxRateC]),
      tax: num(r[taxC]),
      date: toYMD(r[dateC]),
      truck: truck
    });
  }
  return rows;
}

async function parseFile(fileID) {
  const res = await cloud.downloadFile({ fileID });
  assertSpreadsheet(res.fileContent);
  let wb;
  try {
    wb = XLSX.read(res.fileContent, { type: 'buffer' });
  } catch (e) {
    throw new Error('文件解析失败，请确认上传的是有效的表格文件（.xlsx/.xls），而非图片或其他格式的文件。');
  }
  if (!wb.SheetNames || !wb.SheetNames.length) {
    throw new Error('文件内没有可读取的工作表，请确认上传的是有效的表格文件。');
  }
  // 建投结算单一个工作簿里放多家单位，我们只结自己这家。
  //
  // 2026-08-27 更正：原来过滤词写死「山晋国贸」，理由是"工作簿里另有山晋国际，那是兄弟公司"。
  // 这个前提是错的 —— 我方全称就是「山晋国际贸易（海南）有限公司」（见 export 的 BILL_ORG、
  // 发货表客户名列），结算单里我们这张 sheet 就叫「山晋国际」；「山晋国贸」四个字
  // 在任何一份结算单里都不存在。拿 2026-08 两份真件验过：
  //   建龙结算单-20260810至20260816：SheetNames = ["总表.", "山晋国际"]
  //   建龙结算单-20260821至20260822：SheetNames = ["山晋国际"]
  // 后一份只有「山晋国际」一张表，共 11 车，与台账 8-21/8-22 入库的 11 车
  // 逐车对车牌+规格 11/11 全中 —— 这张就是我们自己的。
  //
  // 写错的后果是实打实的：过滤恒空 → 退回 SheetNames[0] = 「总表.」（别家 63 个项目、
  // 294 行、含税 1647 万），于是我们自己 31 车 330 万的采购成本一直结不上、挂着暂估，
  // 而结算页给出 294 条「未登记」，照提示逐车补录就是把别家的成本记进自己账。
  const mine = wb.SheetNames.filter(n => String(n).indexOf('山晋') >= 0);
  const pick = mine.length ? mine : [wb.SheetNames[0]];

  const rows = [];
  const seen = {};
  // 去重只在真的取了多张 sheet 时才做。同一张表内「同单同规格分两捆开两行」是合法的，
  // 无条件去重会把第二捆静默吞掉，这一车就少算一笔钱，而且 stat 里也看不出少了行。
  const dedupe = pick.length > 1;
  const perSheet = [];   // 问088 L104：事实表用，去重前每页的行
  pick.forEach(sn => {
    const raw = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: '' });
    const pr = parseSheetRows(raw);
    perSheet.push({ idx: perSheet.length + 1, rows: pr });
    pr.forEach(r => {
      if (dedupe) {
        const k = (r.ticket || '') + '|' + r.spec + '|' + r.qty + '|' + r.truck;
        if (seen[k]) return;
        seen[k] = true;
      }
      rows.push(r);
    });
  });
  // 取了哪张 sheet 必须能被人看见：退回第一张（fallback）时多半就是认错了表，
  // 静默下去就是拿别家的单结自己的账。
  rows.sheets = pick.slice();
  rows.fallback = !mine.length;
  rows.allSheets = wb.SheetNames.slice();
  rows.facts = require('./facts.js').buildFacts(perSheet, rows.length, 3);   // 问088 L104
  return rows;
}

// ---------- 比对 ----------
// 结算单结算的是「我们向建龙买的货」= 采购(入库/直发)，绝不含对外销售(出库)。
// 归一化匹配键：品类|直径|定尺，这样结算单里「产品=盘螺, 规格=Φ6」和我方单据 '盘螺Φ6' 对得上。
function rowSpecKey(r) {
  const cat = catOf(String(r.product || '') + '|' + String(r.spec || ''));
  const s = normSpec(r.spec);
  return cat + '|' + diaOf(s) + '|' + lenOf(s);
}
function itemSpecKey(it) {
  const s = normSpec(it.spec);
  return catOf(String(it.spec || '')) + '|' + diaOf(s) + '|' + lenOf(s);
}
// 纯匹配（可单测）：两趟——先把数量精确的全部锁定，再给剩下的挑最接近的。
// 单趟贪心的老毛病：前面的行用「近似」抢走了本该留给后面某行做「精确」匹配的明细，
// 导致那一行反而报「缺失」，有人再补录一遍 → 重复入账。
function matchRowsPure(rows, orders) {
  const used = {};
  const results = new Array(rows.length).fill(null);
  const candOf = r => orders.filter(o => normTruck(o.truck) === r.truck && o.date === r.date);

  // ---- 红冲配对（必须在匹配之前做）----
  // 建龙的做法：红冲一行之后，在同一份结算单里补一条修正后的正数行
  //（同车、同日、同规格、数量相同符号相反）。有的单子还会把被冲掉的原行也一并列出来。
  // 这一组合起来的意思是「这一笔重新结一次」，所以：
  //   · 被冲掉的原行 → 整个退出匹配。不退出的话它会在第一趟先占住那条明细，
  //     修正行就只剩「未登记」可报，修正价一分钱写不进去。
  //   · 修正行 → 标 restate，允许覆盖已经结算过的那一行
  //     （否则回填只报「该行已结算，不覆盖」，账上挂的还是被冲掉的旧价）。
  //   · 只有原行没有修正行（纯红冲）→ 自动净掉这一对：原行不结、红冲行记已冲平。
  //   · 连原行都找不到的红冲 → 落单，交人工。
  // 判据是金额：和红冲绝对值一样的那条是原行，不一样的才是修正行；多条取最后一条。
  const redKey = r => normTruck(r.truck) + '|' + String(r.date || '') + '|' + rowSpecKey(r) + '|' + Math.abs(Number(r.qty)).toFixed(3);
  const reversed = new Array(rows.length).fill(false);
  const restated = new Array(rows.length).fill(false);
  const redPaired = new Array(rows.length).fill(false);
  const posIdx = {};
  rows.forEach((r, i) => { if (Number(r.qty) > 0) (posIdx[redKey(r)] = posIdx[redKey(r)] || []).push(i); });
  rows.forEach((r, i) => {
    if (!(Number(r.qty) < 0)) return;
    const cand = (posIdx[redKey(r)] || []).filter(j => !reversed[j] && !restated[j]);
    if (!cand.length) return;
    const redAmt = Math.abs(Number(r.amountTax || 0));
    const same = cand.filter(j => Math.abs(Math.abs(Number(rows[j].amountTax || 0)) - redAmt) < 0.005);
    const fix = cand.filter(j => Math.abs(Math.abs(Number(rows[j].amountTax || 0)) - redAmt) >= 0.005);
    if (!fix.length) {
      // 纯红冲（只冲不补开，整车退货式撤销）：原行与红冲行数量金额正好相反 → 自动净掉这一对。
      // 原行退出匹配（不再被自动结算入账），红冲行标已配对（统计归「已冲平」，不再当落单报人工）。
      // 原来这里直接 return：正数原行照常被结算，被撤销的成本会挂在账上，负数行只提示人工。（用户拍板：自动）
      if (same.length) { reversed[same[0]] = true; redPaired[i] = true; }
      return;
    }
    restated[fix[fix.length - 1]] = true;
    if (same.length) reversed[same[0]] = true;
    redPaired[i] = true;
  });

  // 第一趟：数量精确优先。用户拍板「吨数、日期必须卡死」：吨数完全一致才算核对通过，
  // 差一点都标差异（日期本就在 candOf 里 o.date===r.date 严格相等，天然卡死）。
  // 阈值取 0.0005（半公斤）纯为规避浮点误差，业务上等同「必须相等」。
  const EXACT = 0.0005;
  rows.forEach((r, idx) => {
    if (reversed[idx]) return;
    const rk = rowSpecKey(r);
    const cs = candOf(r);
    for (const o of cs) {
      const items = o.items || [];
      for (let i = 0; i < items.length; i++) {
        const key = o._id + '#' + i;
        if (used[key]) continue;
        if (itemSpecKey(items[i]) !== rk) continue;
        const w = Number(items[i].weight || 0);
        if (Math.abs(w - r.qty) < EXACT) {
          used[key] = true;
          results[idx] = { row: r, status: 'ok', orderId: o._id, code: o.code || '', mode: o.mode, itemIndex: i, ourQty: w, diff: 0, restate: restated[idx] };
          break;
        }
      }
      if (results[idx]) break;
    }
  });

  // 第二趟：剩下的挑数量最接近的（标 diff）
  rows.forEach((r, idx) => {
    if (results[idx]) return;
    // 被红冲掉的原行：它的钱已经被那条负数行抵掉了，不该再匹配、也不该报「未登记」。
    if (reversed[idx]) {
      results[idx] = { row: r, status: 'reversed', orderId: '', code: '', itemIndex: -1, ourQty: 0, diff: 0 };
      return;
    }
    // 红冲/退货行（负数）不参与就近匹配：它按 |w − qty| 会挑走一条毫不相干的明细，
    // 既造出一条假的「数量不符」，又因为占了 used 把那条明细从「我方多出」里吃掉。
    if (Number(r.qty) < 0) {
      // 判 missing 是错的：会混进「未登记」，页面给出「补录登记」按钮，
      // 而登记页对负重量是拒收的（重量必须 > 0），用户按提示一路走到死胡同。
      results[idx] = { row: r, status: 'redflush', orderId: '', code: '', itemIndex: -1, ourQty: 0, diff: 0, paired: redPaired[idx] };
      return;
    }
    const rk = rowSpecKey(r);
    const cs = candOf(r);
    let near = null;
    for (const o of cs) {
      const items = o.items || [];
      for (let i = 0; i < items.length; i++) {
        const key = o._id + '#' + i;
        if (used[key]) continue;
        if (itemSpecKey(items[i]) !== rk) continue;
        const w = Number(items[i].weight || 0);
        if (!near || Math.abs(w - r.qty) < Math.abs(near.w - r.qty)) near = { o: o, i: i, w: w };
      }
    }
    if (near) {
      used[near.o._id + '#' + near.i] = true;
      results[idx] = { row: r, status: 'diff', orderId: near.o._id, code: near.o.code || '', mode: near.o.mode, itemIndex: near.i, ourQty: near.w, diff: Number((r.qty - near.w).toFixed(3)), restate: restated[idx] };
    } else {
      results[idx] = { row: r, status: 'missing', orderId: '', code: '', itemIndex: -1, ourQty: 0, diff: 0 };
    }
  });

  // 我方有、结算单里没有的（只看采购单据）
  const matchedIds = {};
  results.forEach(x => { if (x.orderId) matchedIds[x.orderId + '#' + x.itemIndex] = true; });
  const extra = [];
  orders.forEach(o => {
    (o.items || []).forEach((it, i) => {
      if (!matchedIds[o._id + '#' + i]) {
        extra.push({
          orderId: o._id, code: o.code || '', mode: o.mode,
          truck: o.truck, date: o.date, spec: it.spec,
          qty: Number(it.weight || 0), itemIndex: i
        });
      }
    });
  });
  return { result: results, extra: extra };
}

// 问358：内部寄存单（货主单位寄存，非外部寄存）——不对建龙结算、不核进项发票
function isConsignDoc(o) { return !!(o && o.stockOwner && !o.stockHost); }
// 问524：集采结算、核发票照贸易开放——集采调用方（scope＝集采分公司）只算本单位寄存单，自营单与别家寄存单一概不进；其余调用方照旧不含寄存单
function docInScope(o, scope) { return scope ? !!(o && String(o.stockOwner || '') === scope && !o.stockHost) : !isConsignDoc(o); }
async function matchRows(rows, scope) {
  const trucks = Array.from(new Set(rows.map(r => r.truck)));
  const dates = Array.from(new Set(rows.map(r => r.date)));
  if (!trucks.length) return { result: [], extra: [] };

  // 服务端单次 .get() 上限 1000 条。一张月度结算单可能覆盖几十个业务日，累计非作废单据
  // 很容易超 1000——必须翻页取全，否则超出的单被静默丢弃 → 结算行匹配不到、漏结算、金额对不平。
  let all = [], skip = 0;
  for (;;) {
    const q = await db.collection('orders')
      .where({ voided: _.neq(true), date: _.in(dates) })
      .orderBy('_id', 'asc').skip(skip).limit(1000).get();
    all = all.concat(q.data || []);
    if (!q.data || q.data.length < 1000) break;
    skip += 1000;
  }
  // 只认采购单据：入库/直发。出库是对外销售，绝不能被结算单回填成本
  //（否则销售单被挂上采购价、真正的采购单又报「缺失」→ 有人再补录一遍 → 重复入账、金额全乱）。
  // 问358：内部寄存货入库不对建龙结算、不回填结算价，寄存单不进匹配（也就不会被当成「结算单里有、系统里缺」）
  const orders = all.filter(o => o.mode !== 'out' && docInScope(o, scope) && trucks.indexOf(normTruck(o.truck)) >= 0);
  return matchRowsPure(rows, orders);
}

// ---------- 回填 ----------
// list / reds 都由 exports.main 里的 apply 分支现算（parseFile → matchRows），不是前端传的。
// 所以 x.restate（红冲后的修正行，允许覆盖已结算行）可以直接信——它就是服务端自己配的对。
async function applyRows(list, operator, reds) {
  let restated = 0;
  let ok = 0, fail = 0, skipped = 0, rejected = 0;
  const why = {};   // 拒收原因计数，回给前端说清楚
  const note = k => { why[k] = (why[k] || 0) + 1; };
  const byOrder = {};
  const doneLines = [];   // 问600：这次真贴上价的行（单号、行号、结算单上的日期），给集采记「出入库单」批次用
  list.forEach(x => {
    if (!x.orderId || x.itemIndex < 0) return;
    x._restate = x.restate === true;
    (byOrder[x.orderId] = byOrder[x.orderId] || []).push(x);
  });

  for (const id of Object.keys(byOrder)) {
    let rej = 0, rst = 0, rwhy = null, dl = [];   // 每次事务尝试都重置；事务成功后才并入总数
    try {
      // 事务化：读整单→按行贴成本→重算→写回，与人工结算/撤销结算/改单落地串行，防丢更新。
      // 作废复检也放进事务里，杜绝「回填期间被作废」把成本写进作废单。
      await db.runTransaction(async tx => {
        const cur = await tx.collection('orders').doc(id).get();
        const order = cur && cur.data;
        if (!order || order.voided === true) throw { _skip: true };
        // list 是前端把 parse 结果原样回传的，服务端原来一个字都不校验。
        // 于是三件事都能发生：把采购成本写到销售单上（mode:'out'）；
        // parse 与 apply 之间若有改单审批落地、items 被重写，成本会贴到错误的规格上；
        // 已经人工结算过的行被静默覆盖。下面三道断言就是堵这三个口。
        if (order.mode === 'out') { throw { _reject: '销售单不接受成本回填' }; }
        rej = 0; rst = 0; rwhy = {}; dl = [];
        const rnote = k => { rwhy[k] = (rwhy[k] || 0) + 1; rej++; };
        const frozen = settleFrozen(order);   // 9-18 前结算的单：已结行一律不许再覆盖（红冲修正也不行）
        let changed = 0;
        const priceLogs = [];   // 问058-2：每个被覆盖/贴上的行记原入库价→新入库价（原来没有记「无」）
        const items = (order.items || []).slice();
        byOrder[id].forEach(x => {
          const it = items[x.itemIndex];
          if (!it) { rnote('行号已不存在'); return; }
          // 还是当初匹配上的那一行吗。比对必须用匹配时的同一套键：
          // 结算单的规格列不带品类（只写「Φ6」），单据里是「盘螺Φ6」，直接比字符串会全部误杀。
          if (x.row && rowSpecKey(x.row) !== itemSpecKey(it)) { rnote('规格与匹配时已不一致'); return; }
          const rq = Number((x.row && x.row.qty) || 0);
          // 比绝对值：红冲行 qty 是负的，对应的仍是那条正重量的明细。
          // 原来写 rq > 0，等于把负数行整个豁免掉，那恰恰是最该校验的一类。
          if (rq !== 0 && Math.abs(Number(it.weight || 0) - Math.abs(rq)) >= 0.005) { rnote('重量与匹配时已不一致'); return; }
          // 红冲后的修正行是唯一可以覆盖已结算行的情况：这一对合起来就是「重新结一次」。
          // 不放开的话，回填只会报「已结算不覆盖」，账上挂着的还是被冲掉的那个旧价。
          if (it.settled === true && !x._restate) { rnote('该行已结算，不覆盖'); return; }
          if (it.settled === true && frozen) { rnote('9 月 18 日之前结算的行已封账，不能红冲覆盖'); return; }
          // 结算单缺单价/金额列时这三个全是 0：不能把一行标成「已结算、成本 0」——
          // 导出那边会按指导价暂估却盖章「已结算」（2026-09-02 通篇查抓到）
          // 2026-09-24 定价技术修正 16（Y09）：只有不含税金额的行不再整行拒（按「有含税用含税、没有用不含税」取；含税 / 不含税口径本身是 Y08，等领导）
          if (!(Number(x.row.priceTax) > 0 || Number(x.row.priceNoTax) > 0 || Number(x.row.amountTax) !== 0 || Number(x.row.amountNoTax) !== 0)) {
            rnote('结算单这一行没有单价也没有金额，不回填'); return;
          }
          // 问894-10：costPrice／costAmount 是含税口径。只有不含税的单价或金额（含税单价、含税金额都没有）→ 不回填，不把不含税数写进含税字段
          if (!(Number(x.row.priceTax) > 0 || Number(x.row.amountTax) !== 0)) { rnote('结算单这一行只有不含税的单价或金额，含税口径没定，不回填'); return; }
          if (it.settled === true && x._restate) rst++;
          const oldAmt = Number(it.costAmount || 0), wasInvoiced = it.invoiced === true;
          const oldCost = (it.costPrice == null || it.costPrice === '' || isNaN(Number(it.costPrice))) ? '无' : Number(it.costPrice);
          // 钢厂结算单上的是采购成本，不是销售额，字段分开放。
          // costPrice 统一取含税单价：与 costAmount(含税)、人工结算口径一致，
          // 库存加权均价/货值才不会把「导入(不含税)」和「人工(含税)」两种价混在一起。
          const w0 = Math.abs(Number(it.weight || 0));
          it.costPrice = x.row.priceTax || (Number(x.row.amountTax) && w0 > 0 ? money2(Math.abs(Number(x.row.amountTax)) / w0) : 0);   // 问894-10：含税单价缺时只从含税金额反推，不取不含税单价
          it.costPriceTax = x.row.priceTax || 0;
          it.costAmount = x.row.amountTax || 0;
          // 2026-09-24 定价技术修正 16（Y09）：只回填这一次新贴上的行（历史行不走这里）。有单价、缺含税金额 → r2(吨 × 单价) 补、记 amountFilled；
          // 只有不含税金额 → 金额取不含税那份、单价 = |金额| ÷ 吨，同样记 amountFilled。红冲行（qty 为负）金额跟着负
          if (!Number(it.costAmount)) {
            const fw = Math.abs(Number(it.weight || 0)), sg = rq < 0 ? -1 : 1;
            if (Number(it.costPrice) > 0 && fw > 0) { it.costAmount = sg * money2(fw * Number(it.costPrice)); it.amountFilled = true; }
          }
          it.costAmountNoTax = x.row.amountNoTax || 0;
          it.tax = x.row.tax || 0;
          it.taxRate = x.row.taxRate || 0;
          it.taxPending = false;   // 问1082-03：结算单回填了税，清掉人工结算留下的「待补税率」标记
          it.settleQty = x.row.qty;
          it.settled = true;
          // 问894-13：重述改了金额，原来盖的发票核销印记就对不上新金额了——摘掉，回到「待核销」，日志里写明，invoiceStatus 下面按行重算
          if (wasInvoiced && Number(it.costAmount || 0) !== oldAmt) {
            it.invoiced = false; it.invoiceNo = ''; it.invoiceDate = ''; it.invoiceBatch = ''; it.invoiceNos = [];
            priceLogs.push((it.spec || ('第' + (x.itemIndex + 1) + '行')) + ' 金额由 ' + oldAmt + ' 改为 ' + Number(it.costAmount || 0) + '，原发票核销印记已摘除，待重新核销');
          }
          // 核对结论落库：这条路只回填数量精确匹配(ok)的行——车牌/日期/规格/吨数四要素全对上
          it.checkStatus = 'ok';
          it.checkDiff = 0;
          priceLogs.push((it.spec || ('第' + (x.itemIndex + 1) + '行')) + ' 原入库价 ' + oldCost + ' → 新入库价 ' + it.costPrice);
          // 问600②：重述（_restate）是按建龙结算单重新回填，来源改记 backfill、清掉人工标记，该行改进「建龙结算单 N 月」批；非重述且仍带人工标记的脏行保持人工、不进建龙登记（⑤）
          const keepManual = it.settleBy === 'manual' && !x._restate;
          if (it.settleBy === 'manual' && !keepManual) it.settleBy = 'backfill';
          if (!keepManual) dl.push({ orderId: id, itemIndex: x.itemIndex, date: String((x.row && x.row.date) || order.date || ''), w: Number(it.weight || 0), p: Number(it.costPrice || 0) });   // 问600（w/p：回填当时的重量、单价快照）
          changed++;
        });
        // 一行都没贴上：不写单、不追加「结算回填」日志（否则重导一次就多一条结算日志）
        if (!changed) return;
        const total = items.reduce((s, i) => s + Number(i.costAmount || 0), 0);
        const allSettled = items.every(i => i.settled === true);
        // 结算状态变了就必须同步重算开票状态：先部分结算→把已结算部分核销(invoiceStatus=invoiced)，
        // 再补结算新增未核销的行时，旧的 'invoiced' 会留成陈值，让整单从「待开票」口径里永久漏掉。
        // 用和 invoiceApply 同一套规则，对当前「已结算行」重算：新增未核销行会把整单降回 'part'/'none'。
        const settledNow = items.filter(i => i.settled === true);
        const allInv = settledNow.length > 0 && settledNow.every(i => i.invoiced === true);
        const someInv = settledNow.some(i => i.invoiced === true);
        const logs = (order.logs || []).concat([{ t: new Date(), by: operator || '结算', byRole: 'purchase',
          act: '结算回填', note: ((rst ? ('其中 ' + rst + ' 行为红冲后的修正，已覆盖原结算价；') : '') + priceLogs.join('；')).slice(0, 2000) }]);   // 2026-10-24 审查：明细再多，单条日志备注也封顶 2000 字
        await tx.collection('orders').doc(id).update({
          data: { items: items, totalCost: money2(total), settleStatus: allSettled ? 'settled' : 'part',
            invoiceStatus: allInv ? 'invoiced' : (someInv ? 'part' : 'none'), logs: logs }
        });
      });
      ok += byOrder[id].length - rej;
      dl.forEach(d => doneLines.push(d));   // 问600
      restated += rst;
      rejected += rej;
      if (rwhy) Object.keys(rwhy).forEach(k => { why[k] = (why[k] || 0) + rwhy[k]; });
    } catch (e) {
      if (e && e._skip) { skipped += byOrder[id].length; }        // 单据已作废/不存在：刻意跳过，不算失败
      else if (e && e._reject) { const n = byOrder[id].length; rejected += n; why[e._reject] = (why[e._reject] || 0) + n; }
      else { console.error('回填失败', id, e); fail += byOrder[id].length; }
    }
  }
  // ok 在每单里已经是净值（byOrder[id].length - rej），这里绝不能再减一次 rejected。
  // 整单拒收那条路根本没往 ok 里加过，重复扣会把别的单成功的行也扣掉、多了还会被夹成 0。
  return { ok: Math.max(0, ok), fail: fail, skipped: skipped, rejected: rejected, restated: restated, why: why, lines: doneLines };
}

// ---------- 从结算单补录单据 ----------
const PREFIX = { in: 'RK', out: 'SJTH-', direct: 'ZF' };

// 2026-09-27 第 74 条（审核 5dv ①）：createFromSettle（结算单补录）下线删掉——没有前端调用处、没有业务键、部分失败还回成功

// 操作人以云端认的为准，不认前端传上来的名字
// ---------- 需用计划表解析（客户导入用，与容器侧 planparse 同一套规则、已过断言） ----------
// 列定位：优先模板第 3 行英文键(breed/spec/weight...)；没有英文行退回中文表头「产品名称/规格」。
const PLAN_EN_KEYS = ['serial','breed','material','spec','length','weightType','weightUnit','weight',
  'factory','qualityDesc','subCompanyName','projectName','address','addressShort','contactor',
  'contactorPhone','cargoPlanReachDate','periodCycle','customerName','summaryDate','schemeCode','note'];
const PLANPAY = require('./planpay.js');
const PLAN_CN_MAP = { '序号':'serial','产品名称':'breed','材质':'material','规格':'spec','米数':'length',
  '计量方式':'weightType','计量单位':'weightUnit','数量':'weight','生产厂家':'factory',
  '项目名称':'projectName','项目联系人':'contactor','联系电话':'contactorPhone',
  '到货日期':'cargoPlanReachDate','账期周期':'periodCycle','所属公司':'customerName',
  '汇总日期':'summaryDate','编号':'schemeCode','备注':'note',
  '项目地址':'address','项目地点':'address','收货地址':'address','地址简称':'addressShort','项目地址简称':'addressShort' };   // 问1093-04：导入页取表内地址
// 品类：盘螺→盘螺；高线/线材/光圆/HPB→高线（用户拍板：热轧光圆钢筋 HPB300 记高线）；螺纹/HRB→螺纹钢
function planCatOf(breed, material) {
  const b = String(breed || ''), m = String(material || '');
  if (/盘螺/.test(b)) return '盘螺';
  if (/高线|线材|光圆/.test(b) || /^HPB/i.test(m)) return '高线';
  if (/螺纹/.test(b) || /^HRB/i.test(m)) return '螺纹钢';
  return '';
}
function parsePlanRaw(rows) {
  const s = v => (v == null ? '' : String(v).trim());
  let colIdx = null, headerRow = -1;
  for (let i = 0; i < Math.min(rows.length, 6); i++) {
    const r = rows[i] || [];
    if (r.indexOf('breed') >= 0 && r.indexOf('spec') >= 0) {
      colIdx = {}; r.forEach((v, c) => { if (PLAN_EN_KEYS.indexOf(s(v)) >= 0) colIdx[s(v)] = c; });
      headerRow = i; break;
    }
  }
  if (!colIdx) {
    for (let j = 0; j < Math.min(rows.length, 6); j++) {
      const rj = rows[j] || [];
      if (rj.indexOf('产品名称') >= 0 && rj.indexOf('规格') >= 0) {
        colIdx = {}; rj.forEach((v, c) => { const k = PLAN_CN_MAP[s(v)]; if (k) colIdx[k] = c; });
        headerRow = j; break;
      }
    }
  }
  if (!colIdx) return [];
  const hasCycleCol = colIdx.periodCycle != null;
  const pick = (r, key) => (colIdx[key] == null ? '' : r[colIdx[key]]);
  const out = [];
  for (let k = headerRow + 1; k < rows.length; k++) {
    const r = rows[k] || [];
    const breed = s(pick(r, 'breed'));
    if (!breed) continue;
    if (/合计|小计/.test(breed)) continue;
    const material = s(pick(r, 'material'));
    const cat = planCatOf(breed, material);
    const specText = normSpec(pick(r, 'spec'));
    const dm = specText.match(/(\d+(?:\.\d+)?)/);
    const dia = dm ? Number(dm[1]) : 0;
    const lengthM = Number(pick(r, 'length')) || 0;
    const weight = Number(pick(r, 'weight')) || 0;
    const flags = [];
    if (!cat) flags.push('品类认不出:' + breed);
    if (!dia) flags.push('规格认不出');
    if (cat === '螺纹钢' && !lengthM) flags.push('缺米数');
    if (!(weight > 0)) flags.push('缺数量');
    const periodCycle = s(pick(r, 'periodCycle')), payTerm = PLANPAY.payTermOf(periodCycle);   // 问1093-04：现金→cash，账期／N天→credit，认不出留空并标记
    if (colIdx.periodCycle != null && !payTerm) flags.push('付款方式认不出:' + (periodCycle || '空白'));
    // 规格串给到落库形态：螺纹钢 Φ16×12000(缺米数则留空待补)；盘螺/高线 Φ8(提交时加品类前缀)
    const spec = !dia ? '' : (cat === '螺纹钢' ? (lengthM ? ('Φ' + dia + '×' + (lengthM * 1000)) : '') : ('Φ' + dia));
    out.push({
      line: k + 1, breed: breed, material: material, cat: cat, dia: dia, lengthM: lengthM,
      spec: spec, grade: material,
      weightType: s(pick(r, 'weightType')), weight: weight,
      factory: s(pick(r, 'factory')),
      projectName: s(pick(r, 'projectName')), address: s(pick(r, 'address')), addressShort: s(pick(r, 'addressShort')),
      contactor: s(pick(r, 'contactor')), contactorPhone: s(pick(r, 'contactorPhone')),
      customerName: s(pick(r, 'customerName')),
      reachDate: toYMD(pick(r, 'cargoPlanReachDate')) || s(pick(r, 'cargoPlanReachDate')),
      periodCycle: periodCycle, payTerm: payTerm, schemeCode: s(pick(r, 'schemeCode')),
      note: s(pick(r, 'note')), flags: flags
    });
  }
  out.hasCycleCol = hasCycleCol;
  return out;
}

// 找人：先按 _openid，找不到再按 uid——换主体后老账号认领时新 openid 记在 uid 上
// （api/index.js 的 findMe 就是这么找的）。这里以前只认 _openid，认领过的物采在 api 各功能
// 都正常，一到导入发货表/回填结算单就被当成「账号未启用」（2026-09-02 通篇查抓到）。
async function findActive(openid) {
  if (!openid) return null;   // 没有 OPENID 不认人（where 条件里的 undefined 会命中没有 _openid 的搬家账号）
  const r = await db.collection('users').where({ _openid: openid, status: 'active' }).limit(1).get();
  let u = (r.data && r.data[0]) || null;
  if (!u) {
    const r2 = await db.collection('users').where({ uid: openid, status: 'active' }).limit(1).get();
    u = (r2.data && r2.data[0]) || null;
    if (u) u._openid = openid;   // 同 api.findMe：下游写单时拿 me._openid 当人的标识
  }
  // 与 api 同口径：已退出登录、手机号未经微信核验（运维除外）的一律当没启用（2026-09-17）
  if (u && ((u.loggedOut === true && u.role !== 'wenxi') || (u.role !== 'admin' && u.phoneVerified !== true))) return null;   // 2026-09-23 返修 B5：闻喜库不受退出标记影响（同 api）；2026-09-27 第 54 条：与 api loggedOutNow 同一判据，不读开关
  // 2026-10-02 待办 1.7 补丁乙（审核 10-02 隔离审：['admin'] 经 String() 能过岗位闸）：岗位只认字符串原值，'boss '、['admin'] 这类脏值当未启用（同 api findMe、ai findActive、export 门口，白名单逐字一致）
  if (u && !(typeof u.role === 'string' && ['keeper', 'purchase', 'sales', 'boss', 'admin', 'guest', 'wenxi', 'settle'].indexOf(u.role) >= 0)) return null;
  return u;
}

async function whoami() {
  try {
    const u = await findActive(cloud.getWXContext().OPENID);
    return (u && u.name) || '';
  } catch (e) {
    return '';
  }
}
// 注意 fail-closed：查不到或查询出错一律返回 'guest'。
// 原来返回 ''，而调用方是 `=== 'guest'` 才拦——数据库抖一下就等于把客户放进来了。
async function myRole() {
  try {
    const u = await findActive(cloud.getWXContext().OPENID);
    let role = u && u.role;
    // 结算岗已并入库管：库里若还有老的 settle 账号一律按库管认。
    // api/index.js 和 utils/role.js 都做了这道归一，这里漏了会把老账号锁在门外，
    // 而他前端还看得到完整的库管五个页签，提示词完全对不上。
    if (role === 'settle') role = 'keeper';
    return role || 'guest';   // 2026-10-02 待办 1.7 补丁乙：不再 String()——findActive 已只放字符串原值
  } catch (e) {
    console.error('[myRole]', e);
    return 'guest';
  }
}


// ==================== 建龙发货明细 → 一键入库 ====================
// 建龙给两份表，来的时点不同：发货当天给《产品销售综合报表》，只有量没有价；
// 结算时才给《结算单》，那里面才有价。所以这两张表走两条完全不同的路，
// 上传口只有一个，靠表头自己认。

// 发货明细列位（0-indexed，第 4 行是真正的表头）
const SH = {
  contract: 1, category: 2, grade: 3, date: 4, time: 5,
  spec: 8, truck: 9, handler: 10, pieces: 12, ticket: 13,
  weight: 14, recvAddr: 15
};

// 认表：扫前几行表头文字，看是发货明细还是结算单
function detectKind(raw) {
  const head = raw.slice(0, 8).map(r => (r || []).join('|')).join('|');
  // 收发存报表（2026-09-18）：标题带「收发存」，列头有期初库存 / 期末库存。它也有「产品名称」「入库」字样，要最先认
  if (head.indexOf('收发存') >= 0 || (head.indexOf('期初库存') >= 0 && head.indexOf('期末库存') >= 0)) return 'sfc';
  // 2026-10-15 新样表（20 列）兜底：标题行被删/另存丢了合并区时，第 4 行列头仍是「期末日期」+「库存数量」+「出库金额」+「入库金额」（旧样表没有「期末日期」列）
  if (head.indexOf('期末日期') >= 0 && head.indexOf('库存数量') >= 0
      && head.indexOf('出库金额') >= 0 && head.indexOf('入库金额') >= 0) return 'sfc';
  // 先认结算单：它也带「发货通知单号」列，但独有「结算单/标准单价/税额/金额」这些价税特征。
  // 必须先判，否则会被下面的「发货通知单号」规则误判成发货明细。
  // 客户的提货计划表要先认。它的「生产厂家」那一列填的就是「建龙」两个字，
  // 不先认就会被下面的报价规则捞走——2026-08-31 华欣创那张实测认成了 price，
  // 导到报价那条路上，报「表里找不到『建龙』这一列」，指错方向。
  // 认的是这张表独有的东西：标题里的「物资需用」、建投那套英文字段行、或「到货日期」列。
  if (head.indexOf('物资需用') >= 0 || head.indexOf('cargoPlanReachDate') >= 0
      || (head.indexOf('breed') >= 0 && head.indexOf('spec') >= 0)
      || (head.indexOf('产品名称') >= 0 && head.indexOf('到货日期') >= 0)) return 'plan';
  // 问162-03：对方对账单（日期、车号、规格、吨位四列都在、没有发货通知单号和结算单特征）要排在结算单前面认——它常带「含税单价」
  if (head.indexOf('发货通知单号') < 0 && head.indexOf('结算单') < 0 && head.indexOf('标准单价') < 0 && STMT.parseStatement(raw, { toYMD: toYMD, ledgerSpec: ledgerSpec, specKey: specKey }).ok) return 'stmt';
  if (head.indexOf('结算单') >= 0 || head.indexOf('标准单价') >= 0
      || head.indexOf('含税单价') >= 0 || head.indexOf('不含税金额') >= 0
      || head.indexOf('税额') >= 0) return 'settlement';
  if (head.indexOf('发货通知单号') >= 0) return 'shipment';
  // 报价表不能只看有没有「建龙」两个字——那是钢厂名，别的表的单元格里照样出现。
  // 直接问真正要处理它的那个函数：findPriceHeader 认的是「建龙」和「规格」在同一行做列头，
  // 它认得出就是报价表，认不出就不是。认表和解析用同一份判据，才不会一个说是、一个说不是。
  if (findPriceHeader(raw)) return 'price';
  return '';
}

async function readSheet(fileID) {
  const res = await cloud.downloadFile({ fileID: fileID });
  assertSpreadsheet(res.fileContent);
  let wb;
  try {
    wb = XLSX.read(res.fileContent, { type: 'buffer' });
  } catch (e) {
    throw new Error('文件解析失败，请确认上传的是有效的表格文件（.xlsx/.xls），而非图片或其他格式的文件。');
  }
  if (!wb.SheetNames || !wb.SheetNames.length) {
    throw new Error('文件内没有可读取的工作表，请确认上传的是有效的表格文件。');
  }
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
}

async function readSheets(fileID) {
  const res = await cloud.downloadFile({ fileID: fileID });
  assertSpreadsheet(res.fileContent);
  var wb;
  try { wb = XLSX.read(res.fileContent, { type: 'buffer' }); }
  catch (e) { throw new Error('文件解析失败'); }
  var out = {};
  (wb.SheetNames || []).forEach(function (name) {
    out[name] = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '' });
  });
  return out;
}

function ledgerSpec(rawSpec, product) {
  var s = String(rawSpec || '').trim();
  if (!s) return '';
  var cat = String(product || '');
  var m = s.match(/^\*?(\d+(?:\.\d+)?)\*?(\d+)?$/);
  if (!m) return normSpec(s);
  var dia = m[1];
  var len = m[2];
  if (/盘螺/.test(cat)) return '盘螺Φ' + dia;
  if (/高线|线材|光圆/.test(cat) || /HPB/i.test(cat)) return '高线Φ' + dia;
  if (!len) return 'Φ' + dia;
  return 'Φ' + dia + '×' + (Number(len) <= 20 ? Number(len) * 1000 : Number(len));
}

function parseWarehouseLedger(sheets) {
  var result = { out: [], inn: [] };
  var sheetMap = { '出库明细': 'out', '入库明细': 'inn' };
  Object.keys(sheetMap).forEach(function (sheetName) {
    var key = sheetMap[sheetName];
    var rows = sheets[sheetName];
    if (!rows || !rows.length) return;
    var hdrIdx = -1;
    var cols = {};
    for (var hi = 0; hi < Math.min(5, rows.length); hi++) {
      var row = rows[hi];
      if (!row) continue;
      var joined = row.map(function (c) { return String(c || '').trim(); });
      var dateCol = joined.indexOf('日期');
      var truckCol = joined.indexOf('车号');
      var specCol = joined.indexOf('规格');
      var piecesCol = joined.indexOf('件数');
      var weightCol = joined.indexOf('吨位');
      var productCol = joined.indexOf('货物名称');
      if (dateCol >= 0 && truckCol >= 0 && specCol >= 0 && weightCol >= 0) {
        hdrIdx = hi;
        cols = { date: dateCol, truck: truckCol, spec: specCol, pieces: piecesCol, weight: weightCol, product: productCol };
        break;
      }
    }
    if (hdrIdx < 0) return;
    var curDate = '', curTruck = '';
    for (var ri = hdrIdx + 1; ri < rows.length; ri++) {
      var r = rows[ri];
      if (!r || r.every(function (c) { return !c && c !== 0; })) continue;
      var rawDate = r[cols.date];
      var rawTruck = String(r[cols.truck] || '').trim();
      if (rawDate !== '' && rawDate !== null && rawDate !== undefined) curDate = toYMD(rawDate);
      if (rawTruck) curTruck = rawTruck;
      if (!curDate || !curTruck) continue;
      var rawSpec = String(r[cols.spec] || '').trim();
      var product = cols.product >= 0 ? String(r[cols.product] || '').trim() : '';
      var spec = ledgerSpec(rawSpec, product);
      if (!spec) continue;
      var weight = Number(r[cols.weight]) || 0;
      var pieces = cols.pieces >= 0 ? (Number(r[cols.pieces]) || 0) : 0;
      result[key].push({ date: curDate, truck: curTruck, spec: spec, pieces: pieces, weight: Number(weight.toFixed(3)) });
    }
  });
  return result;
}

// 2026-09-23 待办 4.9（L6）：台账里客户存货那几车单列（车号一致、方向一致、离客户存货业务的库房动作前后 3 天内）
function normTruckKey(t) { return String(t || '').replace(/[\s·.．\-]/g, '').toUpperCase(); }
function splitCustLedger(rows, jobs, dir) {
  var hit = [], rest = [];
  var cand = (jobs || []).filter(function (j) { return j && j.direction === dir; });
  var msOf = function (j) {
    var t = j.wxUploadTime || j.confirmTime || j.exportTime || (j.date ? j.date + 'T00:00:00+08:00' : null);
    var ms = t ? new Date(t).getTime() : NaN;
    return isNaN(ms) ? null : ms;
  };
  (rows || []).forEach(function (r) {
    var d = Date.parse(String(r.date || '') + 'T00:00:00+08:00'), tk = normTruckKey(r.truck);
    var j = tk ? cand.filter(function (x) { var m = msOf(x); return normTruckKey(x.truck) === tk && m !== null && !isNaN(d) && Math.abs(m - d) <= 3 * 86400000; })[0] : null;
    if (j) hit.push({ date: r.date, truck: r.truck, spec: r.spec, pieces: r.pieces, weight: r.weight, jobId: String(j._id), code: String(j.code || ''), company: String(j.company || '') });
    else rest.push(r);
  });
  return { hit: hit, rest: rest };
}
exports.__splitCustLedger = splitCustLedger;

// 2026-09-23 待办 4.3：对账差额 → 异常待办（集合 recon_exceptions；上线前先建集合，见交付包）
var RX_KINDS = { detailDiff: '台账和系统吨数 / 规格对不上', ledgerOnly: '台账有、系统没有', systemOnly: '系统有、台账没有', suspect: '疑似同一车（日期或车号差一点）' };
async function saveReconExceptions(pairs, by) {
  var made = 0;
  for (var pi = 0; pi < pairs.length; pi++) {
    var dir = pairs[pi][0], res = pairs[pi][1];
    if (!res) continue;
    var kinds = Object.keys(RX_KINDS);
    for (var ki = 0; ki < kinds.length; ki++) {
      var kind = kinds[ki];
      var list = res[kind] || [];
      for (var li = 0; li < list.length; li++) {
        var g = list[li];
        var lg = kind === 'suspect' ? g.ledger : (kind === 'systemOnly' ? null : (g.ledger ? { date: g.date, truck: g.truck, items: g.ledger } : g));
        var sg = kind === 'suspect' ? g.system : (kind === 'ledgerOnly' ? null : (g.system ? { date: g.date, truck: g.truck, items: g.system } : g));
        var date = String((lg && lg.date) || (sg && sg.date) || ''), truck = String((lg && lg.truck) || (sg && sg.truck) || '');
        var id = ('rx_' + dir + '_' + kind + '_' + date + '_' + truck).replace(/[^A-Za-z0-9_\u4e00-\u9fff-]/g, '');
        // 2026-09-27 71 ★（5cj）：只有「确实不存在」才新建；读失败照抛（原来当没有 → set 覆盖，已销号的被重开），外层记错日志、本次对账结果照回
        var old = await db.collection('recon_exceptions').doc(id).get().catch(function (err) { if (/document.*(not exist|does not exist)|文档不存在/i.test(String((err && (err.errMsg || err.message)) || err || ''))) return null; return { readErr: err }; });
        // 2026-09-27 71（审核 5fz 不阻塞 2）：这一条读失败只跳过这一条（不 set 覆盖已销号的），接着跑后面的，不整批中断
        if (old && old.readErr) { console.error('[71] 对账异常读失败，这一条跳过（下一轮补扫）', id, old.readErr && old.readErr.message); continue; }
        if (old && old.data) {
          await db.collection('recon_exceptions').doc(id).update({ data: { lastSeenAt: db.serverDate() } }).catch(function () {});
          continue;
        }
        var w = function (items) { return Number((items || []).reduce(function (a, x) { return a + Number(x.weight || 0); }, 0).toFixed(3)); };
        var orderIds = (kind === 'suspect' ? (g.system && g.system.orderIds) : (kind === 'ledgerOnly' ? [] : g.orderIds)) || [];
        await db.collection('recon_exceptions').doc(id).set({ data: {
          dir: dir, kind: kind, kindText: RX_KINDS[kind], date: date, truck: truck,
          ledger: (lg && lg.items) || [], system: (sg && sg.items) || [], ledgerW: w(lg && lg.items), systemW: w(sg && sg.items),
          orderIds: orderIds, owner: 'keeper', status: 'open', createdBy: by, createdAt: db.serverDate(), lastSeenAt: db.serverDate()
        } });
        made++;
      }
    }
  }
  return made;
}

// 问162-03：对账单逐行对。公司领导只认公司级（同 3035 行口径），业务经理只看 salesOpenid 是自己的单，库管只看吨（不取系统单价）。
// 认出对方对账单后给识别卡的数格：只数上传文件自己的行数和日期起止，不碰系统数据
function stmtPeek(raw) {
  const st = STMT.parseStatement(raw, { toYMD: toYMD, ledgerSpec: ledgerSpec, specKey: specKey });
  return st.ok ? { ok: true, kind: 'stmt', stmtN: st.rows.length, dateMin: st.dateMin, dateMax: st.dateMax, priceCol: !!st.priceFound } : null;
}
// 问524／问1297-05：集采、本部都照贸易开放对账（含领导），数据范围在 stmtRun／warehouseRecon 里锁到各自本单位
// 问499-G：公司领导／贸易分公司／空单位一律走 orgunits.isFullUnit，不再手写单位名；集采、本部的区分暂无配置字段，仍写名（回报待裁）
function stmtFull(u) { return !!u && ((u.role === 'boss' && (require('./orgunits.js').isFullUnit(u.orgUnit) || require('./orgunits.js').isConsignUnit(String(u.orgUnit || '')))) || u.role === 'admin' || u.role === 'keeper' || u.role === 'sales'); }
async function stmtOrders(dMin, dMax) {
  var all = [], last = '';
  for (var i = 0; ; i++) {
    if (i >= 200) return null;
    var w = { mode: 'out', voided: _.neq(true), date: _.and(_.gte(dMin), _.lte(dMax)) };
    if (last) w = _.and([w, { _id: _.gt(last) }]);
    var r = await db.collection('orders').where(w).orderBy('_id', 'asc')
      .field({ _id: true, code: true, showCode: true, date: true, truck: true, mode: true, voided: true, stockOwner: true, party: true, company: true, customerName: true, salesOpenid: true, items: true, warehouseBills: true })
      .limit(1000).get().catch(function () { return null; });
    if (!r) return null;
    (r.data || []).forEach(function (x) { all.push(x); });
    if ((r.data || []).length < 1000) break;
    last = r.data[r.data.length - 1]._id;
  }
  return all;
}
function stmtParty(o) { return String(o.party || o.company || o.customerName || '').trim(); }
async function stmtRun(event, act, role, who) {
  const me = await findActive(cloud.getWXContext().OPENID);
  if (!me || !stmtFull(me)) return { ok: false, msg: '这项对账只给公司级账号' };
  const seePrice = role !== 'keeper';
  let raw;
  try { raw = await readSheet(event.fileID); } catch (e) { return { ok: false, msg: String((e && e.message) || '文件读不出来').slice(0, 80) }; }
  const st = STMT.parseStatement(raw, { toYMD: toYMD, ledgerSpec: ledgerSpec, specKey: specKey });
  if (!st.ok) return { ok: false, msg: st.reason };
  const all = await stmtOrders(st.dateMin, st.dateMax);
  if (!all) return { ok: false, msg: '暂时办不了，请稍后再试' };
  let pool = all;
  // 问524：集采分公司对账单照贸易开放，只对本单位的出库单；别的账号（运维除外）不读集采寄存单——三家各自一本账
  const csOwnS = me.role !== 'admin' && require('./orgunits.js').isConsignUnit(String(me.orgUnit || '')) ? String(me.orgUnit) : '';   // 问753（问524／526 本部同集采）：集采、本部各锁本单位的账
  // 问1004-36：公司领导、bookAll 档（杨晓锋）可按 event.book 只读对账集采／本部账：只看差异、可导出，不许「记入差异」（写 recon_exceptions 仍只在自家账）
  const bkWant = String(event.book || '');
  const bkRead = !csOwnS && me.role === 'boss' && (String(me.orgUnit || '') === require('./orgunits.js').TOP_UNIT || me.bookAll === true) && CONSIGN_UNITS_X.indexOf(bkWant) >= 0 ? bkWant : '';
  if (bkRead && act === 'stmtLog') return { ok: false, msg: '集采、本部的对账单只读，不能记入差异' };
  // 问1025：贸易分公司的人（boss／库管／业务经理）对账可传 book＝物资贸易总部，池＝本部寄存单；记入差异允许（本部账是其运营账）；集采一律不给
  const tbRead = !csOwnS && !bkRead && require('./twobooks.js').hqOk(me, bkWant) ? bkWant : '';
  if (tbRead) pool = all.filter(function (o) { return String(o.stockOwner || '') === tbRead; });
  else if (bkRead) pool = all.filter(function (o) { return String(o.stockOwner || '') === bkRead; });
  else if (csOwnS) pool = all.filter(function (o) { return String(o.stockOwner || '') === csOwnS; });
  else if (me.role !== 'admin') pool = all.filter(function (o) { return CONSIGN_UNITS_X.indexOf(String(o.stockOwner || '')) < 0; });   // 问499 复查8：自营人员的池不含任何寄存单（集采、本部都不进）
  if (role === 'sales') { const mine = String(me._openid || cloud.getWXContext().OPENID || ''); pool = pool.filter(function (o) { return mine && String(o.salesOpenid || '') === mine; }); }
  // 对方是谁：调用方传 customer 优先；否则在表头文字和文件名里找本人可见的客户名（取最长的一个）
  let customer = typeof event.customer === 'string' ? event.customer.trim().slice(0, 60) : '';
  const hay = String(st.head || '') + ' ' + String(event.name || '');
  if (!customer) {
    pool.forEach(function (o) { const n = stmtParty(o); if (n.length >= 2 && hay.indexOf(n) >= 0 && n.length > customer.length) customer = n; });
  }
  if (!customer) return { ok: false, msg: '没认出这份对账单是哪家客户的' };
  const mineOrders = pool.filter(function (o) { const n = stmtParty(o); return n && (n === customer || (customer.length >= 4 && n.indexOf(customer) >= 0) || (n.length >= 4 && customer.indexOf(n) >= 0)); });   // 2026-11-01 两审：子串匹配要求名字至少 4 字，短名不再串到别家客户
  if (!mineOrders.length) return { ok: false, msg: '这家客户在对账期间没有出库单' };
  const res = STMT.compare(st.rows, mineOrders, { seePrice: seePrice, priceFound: st.priceFound, specKey: specKey, dateMin: st.dateMin, dateMax: st.dateMax, owner: csOwnS || bkRead || tbRead });
  if (act === 'stmtLog') {
    // 只认服务端现算的差异；「记入差异」只记录，状态 logged，不进待办，不改任何单据
    const want = Array.isArray(event.ids) ? event.ids.map(String).slice(0, 500) : null;
    let n = 0;
    for (let i = 0; i < res.rows.length; i++) {
      const x = res.rows[i];
      if (x.status === 'ok') continue;   // 一致的行不记
      const id = ('rx_stmt_' + customer + '_' + x.date + '_' + x.truck + '_' + x.spec).replace(/[^A-Za-z0-9_\u4e00-\u9fff-]/g, '');
      if (want && want.indexOf(x.date + '|' + x.truck + '|' + x.spec) < 0) continue;
      const old = await db.collection('recon_exceptions').doc(id).get().catch(function (err) { if (/not exist|不存在/i.test(String((err && (err.errMsg || err.message)) || ''))) return null; return { readErr: err }; });
      if (old && old.readErr) continue;
      if (old && old.data) { await db.collection('recon_exceptions').doc(id).update({ data: { lastSeenAt: db.serverDate() } }).catch(function () {}); continue; }
      await db.collection('recon_exceptions').doc(id).set({ data: { status: 'logged', kind: 'stmtDiff', kindText: '对账单逐行对', dir: 'out', date: x.date, truck: x.truck, spec: x.spec, party: customer,
        stmtStatus: x.status, stmtT: x.stmtT, sysT: x.sysT, diffT: x.diffT, code: x.code, orderIds: x.orderId ? [x.orderId] : [], stmtLine: x.line, loggedBy: who, loggedAt: db.serverDate(), createdAt: db.serverDate(), lastSeenAt: db.serverDate() } });
      n++;
    }
    const lg = await oplog(who, role, '记入对账单差异', customer + ' ' + st.dateMin + ' 至 ' + st.dateMax + ' 共 ' + n + ' 行');
    if (lg === 'lost') return { ok: false, msg: '暂时办不了，请稍后再试' };
    return { ok: true, n: n };
  }
  if (act === 'stmtExport') {
    // 导出差异表：只导服务端现算的差异行；库管没有价差列
    const hd = ['日期', '车号', '规格', '状态', '对方吨位（吨）', '系统吨位（吨）', '吨差（吨）'].concat(seePrice && res.priceCol ? ['价差（元/吨）'] : []).concat(['出库单', '对方表行号']);
    const aoa = [[customer + '　对账差异　' + st.dateMin + ' 至 ' + st.dateMax], hd].concat(res.rows.map(function (x) {
      return [x.date, x.truck, x.spec, STMT.STATUS_TEXT[x.status], x.stmtT, x.sysT, x.diffT].concat(seePrice && res.priceCol ? [x.diffP] : []).concat([x.label, x.line || '']);
    }));
    const wb2 = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb2, XLSX.utils.aoa_to_sheet(aoa), '差异');
    const buf2 = writeXlsx(wb2);
    let up2; try { up2 = await cloud.uploadFile({ cloudPath: 'exports/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.xlsx', fileContent: buf2 }); } catch (e) { return { ok: false, msg: '暂时办不了，请稍后再试' }; }
    return { ok: true, fileID: up2.fileID, fileName: customer + '对账差异.xlsx' };
  }
  return { ok: true, party: customer, dateMin: st.dateMin, dateMax: st.dateMax, priceCol: res.priceCol, seePrice: seePrice, cells: STMT.view(res, { seePrice: seePrice }),
    rows: res.rows.map(function (x) { return { key: x.date + '|' + x.truck + '|' + x.spec, status: x.status, tag: STMT.STATUS_TEXT[x.status], label: x.label, date: x.date, truck: x.truck, spec: x.spec, stmtT: x.stmtT, sysT: x.sysT, diffT: x.diffT, diffP: seePrice ? x.diffP : undefined,
      prov: { order: x.code, billDate: x.billDate, line: x.line, billNo: x.billNo } }; }),
    sum: STMT.sentence(customer, res.cells, res.priceCol) };
}

// 问698-4（问701 同款）公式注入防护：文本格以 = + - @ 开头，Excel 会当公式执行；落盘前统一补前导单引号（只动文本格，数字格和带公式的格不碰）
function safeCellText(v) { return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v; }
function writeXlsx(wb) {
  Object.keys(wb.Sheets || {}).forEach(function (n) {
    const ws = wb.Sheets[n] || {};
    Object.keys(ws).forEach(function (k) {
      if (k.charAt(0) === '!') return;
      const c = ws[k];
      if (!c || c.t !== 's' || c.f || typeof c.v !== 'string') return;
      const nv = safeCellText(c.v);
      if (nv !== c.v) { c.v = nv; if (typeof c.w === 'string') c.w = safeCellText(c.w); }
    });
  });
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

function reconCompare(ledgerRows, orders, mode) {
  var dateMin = '', dateMax = '';
  ledgerRows.forEach(function (r) {
    if (!dateMin || r.date < dateMin) dateMin = r.date;
    if (!dateMax || r.date > dateMax) dateMax = r.date;
  });
  if (!dateMin) return { dateMin: '', dateMax: '', matched: [], ledgerOnly: [], systemOnly: [], detailDiff: [], suspect: [], summary: {} };

  var sysRows = orders.filter(function (o) {
    if (o.voided === true) return false;
    if (mode === 'out' && (o.mode === 'direct' || o.mode === 'in')) return false;
    if (mode === 'inn' && o.mode !== 'in') return false;
    var d = String(o.date || '').slice(0, 10);
    return d >= dateMin && d <= dateMax;
  });

  var groupBy = function (arr, dateKey, truckKey, specKey, weightKey, piecesKey) {
    var map = {};
    arr.forEach(function (r) {
      var k = (r[dateKey] || '') + '|' + (r[truckKey] || '');
      if (!map[k]) map[k] = { date: r[dateKey], truck: r[truckKey], items: [], orderIds: [] };
      map[k].items.push({ spec: r[specKey], weight: Number(r[weightKey] || 0), pieces: Number(r[piecesKey] || 0) });
      if (r.orderId && map[k].orderIds.indexOf(String(r.orderId)) < 0) map[k].orderIds.push(String(r.orderId));   // 2026-09-23 待办 4.3：异常待办要能点回那张单
    });
    return map;
  };

  var ledgerGroups = groupBy(ledgerRows, 'date', 'truck', 'spec', 'weight', 'pieces');

  var sysFlat = [];
  sysRows.forEach(function (o) {
    var d = String(o.date || '').slice(0, 10);
    var t = String(o.truck || '').trim();
    (o.items || []).forEach(function (it) {
      sysFlat.push({ date: d, truck: t, spec: String(it.spec || ''), weight: Number(it.weight || 0), pieces: Number(it.pieces || 0), orderId: o._id, code: String(o.code || ''), ticketNo: String(o.ticketNo || '') });
    });
  });
  var sysGroups = groupBy(sysFlat, 'date', 'truck', 'spec', 'weight', 'pieces');

  var itemsKey = function (items) {
    return items.map(function (it) { return it.spec + ':' + it.weight.toFixed(3); }).sort().join('|');
  };
  var totalWeight = function (items) {
    return Number(items.reduce(function (s, it) { return s + it.weight; }, 0).toFixed(3));
  };

  var matched = [], detailDiff = [];
  var ledgerUsed = {}, sysUsed = {};

  Object.keys(ledgerGroups).forEach(function (k) {
    if (!sysGroups[k]) return;
    var lg = ledgerGroups[k], sg = sysGroups[k];
    var lk = itemsKey(lg.items), sk = itemsKey(sg.items);
    ledgerUsed[k] = true; sysUsed[k] = true;
    if (lk === sk) {
      matched.push({ date: lg.date, truck: lg.truck, items: lg.items });
    } else {
      detailDiff.push({ date: lg.date, truck: lg.truck, ledger: lg.items, system: sg.items, orderIds: sg.orderIds || [] });
    }
  });

  var ledgerOnly = [], systemOnly = [];
  Object.keys(ledgerGroups).forEach(function (k) { if (!ledgerUsed[k]) ledgerOnly.push(ledgerGroups[k]); });
  Object.keys(sysGroups).forEach(function (k) { if (!sysUsed[k]) systemOnly.push(sysGroups[k]); });

  var suspect = [];
  var loUsed = {}, soUsed = {};
  ledgerOnly.forEach(function (lg, li) {
    if (loUsed[li]) return;
    var lk = itemsKey(lg.items);
    var lw = totalWeight(lg.items);
    systemOnly.forEach(function (sg, si) {
      if (soUsed[si] || loUsed[li]) return;
      var sk = itemsKey(sg.items);
      if (lk !== sk) return;
      var dateDiff = Math.abs(new Date(lg.date).getTime() - new Date(sg.date).getTime()) / 86400000;
      if (dateDiff > 3) return;
      suspect.push({ ledger: { date: lg.date, truck: lg.truck, items: lg.items }, system: { date: sg.date, truck: sg.truck, items: sg.items, orderIds: sg.orderIds || [] } });
      loUsed[li] = true; soUsed[si] = true;
    });
  });

  var finalLedgerOnly = ledgerOnly.filter(function (_, i) { return !loUsed[i]; });
  var finalSystemOnly = systemOnly.filter(function (_, i) { return !soUsed[i]; });

  var ledgerTotal = Number(ledgerRows.reduce(function (s, r) { return s + r.weight; }, 0).toFixed(3));
  var sysTotal = Number(sysFlat.reduce(function (s, r) { return s + r.weight; }, 0).toFixed(3));

  return {
    dateMin: dateMin, dateMax: dateMax,
    matched: matched, ledgerOnly: finalLedgerOnly, systemOnly: finalSystemOnly,
    detailDiff: detailDiff, suspect: suspect,
    summary: { ledgerTotal: ledgerTotal, systemTotal: sysTotal, diff: Number((sysTotal - ledgerTotal).toFixed(3)) }
  };
}

// 盘螺/高线只有直径没有定尺，写法要跟库存台账对上
function shipSpec(raw, category) {
  let s = normSpec(raw);
  if (!s) return '';
  // 定尺「米」写法展开成毫米（Φ25×9米→Φ25×9000），与 matchSpec/库存归堆同一存储形态。
  // 不展开的话，这条路径进来的货和 Φ25×9000 各算一档，库存分家、先进先出扣不到一起。
  s = s.replace(/×(\d{1,2})米$/, function (_, n) { return '×' + (Number(n) * 1000); });
  // 盘螺/高线无定尺（没有 ×），规范成「品类Φ直径」，与库存台账 / 手工录入 / 出库匹配口径完全一致
  // （盘螺Φ6、高线Φ8）。以前写成「Φ6（盘螺）」会和 '盘螺Φ6' 各算一格：库存重复计、结算永远对不上。
  if (s.indexOf('×') < 0) {
    const m = s.match(/(\d+(?:\.\d+)?)/);
    const dia = m ? m[1] : '';
    const cat = String(category || '');
    if (cat.indexOf('盘螺') >= 0 || /HRB/i.test(cat)) return dia ? ('盘螺Φ' + dia) : s;
    // 建龙的品类栏还写「线材」「光圆」「HPB300」，都是高线（2026-09-18 审查：
    // 写「线材」时落成裸「Φ8」，而出库那头是「高线Φ8」，进得来扣不掉，结存虚高还按螺纹钢取价）
    if (cat.indexOf('高线') >= 0 || cat.indexOf('线材') >= 0 || cat.indexOf('光圆') >= 0 || /HPB/i.test(cat)) return dia ? ('高线Φ' + dia) : s;
    // 品类栏空着或认不出：没有定尺的只可能是盘卷，按高线归堆，别留个裸规格进库存
  }
  return s;
}

function parseShipment(raw) {
  const rows = [];
  raw.forEach((r, ri) => {
    if (!r) return;
    const ticket = String(r[SH.ticket] || '').trim();
    const first = String(r[0] || '');
    if (first.indexOf('合计') >= 0) return;      // 总合计行，算进去吨位就翻倍
    if (!ticket) return;
    const weight = num(r[SH.weight]);
    const category = String(r[SH.category] || '').trim();
    const spec = shipSpec(r[SH.spec], category);
    if (!spec || !(weight > 0)) return;
    const t = String(r[SH.time] || '');
    rows.push({
      srcRow: ri + 1,   // 问088 L429：原表行号
      ticketNo: ticket,
      contractNo: String(r[SH.contract] || '').trim(),
      category: category,
      grade: String(r[SH.grade] || '').trim() || 'HRB400E',
      date: toYMD(r[SH.date]),
      shipTime: t.length >= 16 ? t.slice(11, 16) : '',
      spec: spec,
      truck: normTruck(r[SH.truck]),
      handler: String(r[SH.handler] || '').trim(),
      pieces: Math.round(num(r[SH.pieces])),
      weight: Number(weight.toFixed(3)),
      recvAddr: String(r[SH.recvAddr] || '').trim()
    });
  });
  return rows;
}


// 周六/周日的发货日，价格基准日归到当周周五（死规则：周末延用周五报价）
function priceBaseDate(d) {
  const t = new Date(d + 'T00:00:00Z');
  if (isNaN(t.getTime())) return d;
  const dow = t.getUTCDay();
  if (dow === 6) t.setUTCDate(t.getUTCDate() - 1);        // 周六 → 周五
  else if (dow === 0) t.setUTCDate(t.getUTCDate() - 2);   // 周日 → 周五
  return t.toISOString().slice(0, 10);
}

// 定价规则：就近沿用 + 周末归周五。
// 发货日先归到基准日（周六日→周五），再看有没有「生效日期 ≤ 基准日」的报价，
// 有就能沿用最近那期（返回该期日期），空串表示真缺、要补。
async function priceCoverage(dates) {
  const out = {};
  for (const d of dates) {
    const base = priceBaseDate(d);
    const r = await db.collection('prices')
      .where({ date: _.lte(base) }).orderBy('date', 'desc').limit(1).get();
    out[d] = (r.data || []).length ? String(r.data[0].date) : '';
  }
  return out;
}

// 已经入过账的不能再入一次，用发货通知单号查重——这是唯一可靠的键，
// 车牌号会重复（同一辆车一天拉好几趟），时间也不保险
async function findDup(tickets, keep) {   // 2026-11-12 问1004 W4-2：keep 给了就只认通过它的单（按账本收口），不给照旧全库
  const hit = {};
  for (let i = 0; i < tickets.length; i += 20) {
    const part = tickets.slice(i, i + 20);
    const r = await db.collection('orders')
      .where({ ticketNo: _.in(part), voided: _.neq(true) })
      .field({ ticketNo: true, code: true, stockOwner: true, stockHost: true })   // 问1004 W4-2：keep 要看货主
      .limit(100).get();
    (r.data || []).forEach(o => { if (!keep || keep(o)) hit[String(o.ticketNo)] = o.code || '已入账'; });
  }
  return hit;
}

// 问088 L353：同 findDup 的查法，回整张已有入库单（判定是否已审批、覆盖前留原值用）
const OVR = require('./x088_overwrite.js');
async function findExisting(tickets, keep) {   // 2026-11-12 问1004 W4-2：同 findDup 的 keep
  const hit = {};
  for (let i = 0; i < tickets.length; i += 20) {
    const r = await db.collection('orders').where({ ticketNo: _.in(tickets.slice(i, i + 20)), voided: _.neq(true) }).limit(100).get();
    (r.data || []).forEach(o => { if (!keep || keep(o)) hit[String(o.ticketNo)] = o; });
  }
  return hit;
}

// 一张发货通知单 = 一车 = 一张入库单；同一单号多行明细合并进同一张单
function groupByTicket(rows) {
  const map = {};
  const order = [];
  rows.forEach(r => {
    if (!map[r.ticketNo]) { map[r.ticketNo] = { head: r, items: [] }; order.push(r.ticketNo); }
    map[r.ticketNo].items.push(r);
  });
  return order.map(t => map[t]);
}

// 2026-09-27 第 74 条（规格-74 §3.7，审核 5dv）：单号原子占位——counters 里 _id = 'shiptk_' + 单号，事务里抢；抢到的车用预分配的入库单 _id 建单
// （同一 _id 第二次建报 -502001，天然只一张）。回 { claimed } | { skip }；counters 读写出错抛 { _down }（调用处失败关闭）
const SHIP_TK_MS = 120000;
async function claimTicket(ticketNo, oid) {
  const tk = 'shiptk_' + String(ticketNo || '').replace(/\s/g, '');
  const now = Date.now();
  const absent = function (e) { return /does not exist|not exist/i.test(String((e && (e.errMsg || e.message)) || '')) && Number(e && e.errCode) !== -502005; };
  try {
    return await db.runTransaction(async function (tx) {
      let cur = null;
      try { const g = await tx.collection('counters').doc(tk).get(); cur = g && g.data; } catch (e) { if (!absent(e)) throw e; }
      if (!cur) { await tx.collection('counters').add({ data: { _id: tk, orderId: oid, at: new Date(), atMs: now } }); return { claimed: true }; }
      let og = null;
      if (cur.orderId) { try { const o = await tx.collection('orders').doc(String(cur.orderId)).get(); og = o && o.data; } catch (e) { if (!absent(e)) throw e; } }
      if (og && og.voided !== true) return { skip: true };   // 这车已导过
      if (!og && now - Number(cur.atMs || 0) < SHIP_TK_MS) return { skip: true };   // 这车正在别处导
      // 那张已作废（作废后重导照旧能导），或占位过了 120 秒那次早已停写：覆盖占位
      await tx.collection('counters').doc(tk).set({ data: { orderId: oid, at: new Date(), atMs: now } });
      return { claimed: true };
    });
  } catch (e) {
    if (e && e._down) throw e;
    console.error('[74] 单号占位没做成', tk, e && (e.errCode + ' ' + (e.errMsg || e.message)));
    const d = new Error('单号占位没做成'); d._down = true; throw d;
  }
}
// 问941：shipImport 回传行的服务端校验（前端 parseShipment 出的行必然满足；不满足的是篡改或脏数据）
function shipRowOk(r) {
  return typeof r === 'object' && typeof r.weight === 'number' && isFinite(r.weight) && r.weight > 0 && r.weight <= 100
    && Number.isInteger(r.pieces) && r.pieces >= 0 && r.pieces < 5000
    && /^(盘螺|高线)?Φ\d+(\.\d+)?(×\d{3,6})?$/.test(String(r.spec || ''))
    && typeof r.ticketNo === 'string' && r.ticketNo.trim() !== '';
}
async function importShipment(groups, warehouse, supplier, operator, stockOwner, stockHost) {   // 2026-10-17 stockHost：外部货主的对接单位（内部单位寄存不传）   // 2026-10-14 stockOwner：货源归属，空＝自营
  const created = [];
  let claimedAny = false, skippedClaim = 0;
  let noticeNo = '';   // 这一批共用一个到货通知单号，第一张有效单时取一次
  const badDate = [];   // 日期认不出被跳过的车，必须回报——原来只 console.warn，
                        // 用户看到「已导入 N 单」不会发现少了车，货和账就此对不上
  for (const g of groups) {
    const h = g.head;
    // 日期不是标准 YYYY-MM-DD 就别写脏 date（会导致按日期范围的台账/流水漏掉这单）
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(h.date || ''))) {
      badDate.push(String(h.ticketNo || '(无单号)') + '：' + (h.date || '空'));
      continue;
    }
    // 74 §3.7：先抢单号占位；第一车之前抢不到（counters 不可用）失败关闭，一车不建；抢到过一车以后任何一步出错都回结果未明（不叫人重试）
    const oid = 'imp' + require('crypto').randomBytes(12).toString('hex');
    let cl;
    try { cl = await claimTicket(h.ticketNo, oid); }
    catch (e) { if (claimedAny) e._partial = true; throw e; }
    if (cl.skip) { skippedClaim++; continue; }
    claimedAny = true;
    let code;
    try { code = await nextCode('in', h.date); }   // 原子取号，防并发撞号
    catch (e) { e._partial = true; throw e; }
    if (!noticeNo) { try { noticeNo = await nextNoticeNo(h.date); } catch (e) { e._partial = true; throw e; } }   // 全批共用，只在第一张有效单时取

    const items = g.items.map(r => ({
      heat: '', grade: r.grade, spec: r.spec,
      pieces: r.pieces, weight: r.weight,
      // 发货明细没有价，价等结算单来了再回填；在那之前库存页按指导价暂估
      costPrice: 0, costAmount: 0, salePrice: 0, saleAmount: 0,
      settled: false,
      srcRow: Number.isInteger(r.srcRow) ? r.srcRow : null   // 问088 L421：发货表原行号，对账差异成对引原文用
    }));
    const totalW = Number(items.reduce((s, i) => s + i.weight, 0).toFixed(3));
    const totalP = items.reduce((s, i) => s + i.pieces, 0);

    let res;
    try { res = await db.collection('orders').add({
      data: {
        _id: oid,   // 74 §3.7：预分配的 _id，和单号占位里记的是同一个
        code: code, mode: 'in', channel: '',
        // 2026-10-14 寄存货并进主流程：stockOwner＝寄存单位全称，orgUnit 同值（按单位隔开）；自营不写这两项，老行为不变
        ...(stockOwner ? { stockOwner: stockOwner, orgUnit: stockHost || stockOwner, ...(stockHost ? { stockHost: stockHost } : {}) } : {}),   // 2026-10-17 外部货主：orgUnit＝stockHost＝对接单位
        source: 'import',                 // 导入的，不是现场登记
        noticeNo: noticeNo,               // 到货通知单号 DH-…，同批同号，导出通知单按它归拢
        ticketNo: h.ticketNo,
        contractNo: h.contractNo,
        truck: h.truck, driver: '',
        party: supplier, warehouse: warehouse,
        grade: h.grade, date: h.date, opTime: h.shipTime,
        remark: '建龙发货表导入；提货经办人' + h.handler + '；收货地原文：' + h.recvAddr,
        items: items,
        totalWeight: totalW, totalPieces: totalP,
        totalSale: 0, totalCost: 0,
        payStatus: 'unpaid',
        photos: [],
        // 导入只代表账上有，实物到没到要有人拍小票认一次
        verified: false, verifyBy: '', verifyTime: null,
        operator: operator || '导入',
        voided: false, settleStatus: 'none',
        // byRole 不能少：人员统计按「姓名|岗位」归集，缺了它同一个物采会被拆成两行、
        // 其中一行岗位空白（2026-08-30 巡检抓到，三处都漏了）
        logs: [{ t: new Date(), by: operator || '导入', byRole: 'purchase',
                 act: '建龙发货表导入' }],
        createTime: db.serverDate()
      }
    }); } catch (e) { e._partial = true; throw e; }
    created.push({ id: res._id || oid, code: code, ticketNo: h.ticketNo, weight: totalW });
  }
  created.badDate = badDate;
  created.skippedClaim = skippedClaim;
  created.noticeNo = noticeNo;
  return created;
}


// ==================== 每日报价 → 建龙入库价 ====================
// 报价表的列位置不固定（网价/建龙/长钢的顺序可能变、可能多一列少一列），
// 所以不写死列号：先在前 10 行里找到含「建龙」的那一行当表头，
// 再按表头文字定位「建龙价」和「规格材质」两列。列挪了也不会取错。


// 报价表自己带着日期（标题行通常写「2026年8月13日 建投物贸太原建筑钢材工程采购指导价」）。
// 不把它抠出来、默认填今天的话，昨天入库的货就会因为「生效日期>入库日期」取不到价，
// 整批变成待定价——这是最容易踩、又最不容易发现的坑。
// 从一段文字里认「报价单生效日期」——**全项目唯一一份**，Excel 路和图片路都走它。
// 2026-09-02 合成：以前 Excel 一份正则、图片另一份，图片那份在「整图 OCR 文字拼成的长串」
// 上匹配，腾讯 OCR 一旦把标题切成「2026」「年8月28日」两格，拼接后中间多一个空格，
// 正则就断了 —— 日期读不出来，上游拿今天顶上直接存，那份报价就挂在错的日子上，
// 而页面照样显示「已存 16 条」，谁也发现不了。所以这里先去掉全部空白再认「年月日」。
// 带分隔符的写法（2026-08-28 / 2026.8.28）仍在原串上认：去空白会把相邻的数字粘成假日期。
// 认出来还要过一遍真伪（2026-00-08、2026-02-30 都能过形状），假的当没认出来。
function pickPriceDate(text) {
  const s = String(text || '');
  const okYMD = (y, m, d) => {
    y = Number(y); m = Number(m); d = Number(d);
    if (!(y >= 2000 && y <= 2099)) return '';
    if (!(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) return '';
    const t = new Date(Date.UTC(y, m - 1, d));
    if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return '';
    return y + '-' + pad(m) + '-' + pad(d);
  };
  let m = s.replace(/\s+/g, '').match(/(20\d{2})年(\d{1,2})月(\d{1,2})日?/);
  if (m) { const v = okYMD(m[1], m[2], m[3]); if (v) return v; }
  m = s.match(/(20\d{2})\s*[.\-\/]\s*(\d{1,2})\s*[.\-\/]\s*(\d{1,2})/);
  if (m) { const v = okYMD(m[1], m[2], m[3]); if (v) return v; }
  return '';
}

function findPriceDate(raw) {
  for (let r = 0; r < Math.min(raw.length, 10); r++) {
    const v = pickPriceDate((raw[r] || []).join(' '));
    if (v) return v;
  }
  return '';
}

function findPriceHeader(raw) {
  for (let r = 0; r < Math.min(raw.length, 10); r++) {
    const row = raw[r] || [];
    let mill = -1, spec = -1, specAlt = -1, name = -1;
    for (let c = 0; c < row.length; c++) {
      const t = String(row[c] || '');
      if (mill < 0 && t.indexOf('建龙') >= 0) mill = c;
      // 直径列优先认「规格/型号」；「材质」只作兜底——材质列常是 HRB400E 牌号，
      // 里面的 400 会被 priceDiameters 当成直径，绝不能盖过真正的规格列。
      if (spec < 0 && (t.indexOf('规格') >= 0 || t.indexOf('型号') >= 0)) spec = c;
      if (specAlt < 0 && t.indexOf('材质') >= 0) specAlt = c;
      if (name < 0 && (t.indexOf('品名') >= 0 || t.indexOf('名称') >= 0)) name = c;
    }
    if (spec < 0) spec = specAlt;
    if (mill >= 0 && spec >= 0) {
      return { row: r, mill: mill, spec: spec, name: name >= 0 ? name : 0 };
    }
  }
  return null;
}

// 品名决定品类：高线 / 盘螺 / 螺纹钢。Φ6 三种都可能有，靠这个区分
function priceCategory(nameText, specText) {
  const t = String(nameText || '') + String(specText || '');
  if (t.indexOf('盘螺') >= 0) return '盘螺';
  // 「线材」是高线在报价单/发票上的常见写法，和 catOf 保持一致，三处都得认
  if (t.indexOf('高线') >= 0 || t.indexOf('线材') >= 0 || t.indexOf('光圆') >= 0 || t.indexOf('HPB') >= 0) return '高线';
  return '螺纹钢';
}

// 「14mmHRB400E」→[14]；「8-10mm」→[8,10]；一档管两个直径的必须拆开，
// 不拆的话 Φ10 永远匹配不到价
function priceDiameters(specText) {
  const t = String(specText || '');
  const VALID = [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 32];
  const range = t.match(/(\d+)\s*[-~～〜－—–‐]\s*(\d+)/);   // 含全角波浪号 ～〜（中文报价表常用，如「8～10mm」）
  if (range) {
    const a = Number(range[1]), b = Number(range[2]);
    // 只有两端都是合法直径、且跨度不大，才当范围展开（8-10）；
    // 否则当单值（如 Φ20-12000 是拿连字符连定尺，不是 20~12000 范围）。
    if (VALID.indexOf(a) >= 0 && VALID.indexOf(b) >= 0 && b > a && b - a <= 4) {
      const out = [];
      for (let d = a; d <= b; d++) if (VALID.indexOf(d) >= 0) out.push(d);
      return out;
    }
    return [a];
  }
  const one = t.match(/(\d+(?:\.\d+)?)/);
  return one ? [Number(one[1])] : [];
}

function parsePriceSheet(raw, spread) {
  const h = findPriceHeader(raw);
  if (!h) return { rows: [], reason: '表里找不到「建龙」这一列，确认传的是每日报价表' };

  const rows = [];
  let lastName = '';
  for (let r = h.row + 1; r < raw.length; r++) {
    const row = raw[r] || [];
    const specText = String(row[h.spec] || '').trim();
    // 品名列常用合并单元格（一个「盘螺」标签管一组），子行读出来是空——向下沿用上一个品名，
    // 否则子行会被 priceCategory 落到「螺纹钢」，把盘螺/高线的价认错品类。
    let nameText = String(row[h.name] || '').trim();
    if (nameText) lastName = nameText; else nameText = lastName;
    const mill = num(row[h.mill]);
    if (!specText || !(mill > 0)) continue;
    // 表尾的注释行（"注：以上为..."）没有规格也没有价，上面那条已经滤掉
    const cat = priceCategory(nameText, specText);
    const dias = priceDiameters(specText);
    if (!dias.length) continue;
    dias.forEach(d => {
      rows.push({
        category: cat,
        label: (nameText ? nameText + ' ' : '') + specText,
        diameter: d,
        mill: mill,
        spread: spread,
        price: Math.max(0, money2(mill - spread))
      });
    });
  }
  return { rows: rows };
}

// ---------- 图片报价识别 ----------
// 报价表常常是群里转发的截图。用腾讯云通用印刷体识别把图上的字连坐标读出来，
// 再按坐标拼成行、挑出建龙那一列的价。认得再准也不直接入库——前端逐条给人核对。
//
// 腾讯云 API 密钥：只从云函数「环境变量」读，源码里不留任何兜底值。
// 这是账号级凭证（不只管 OCR），写进源码等于随代码包一起发出去。
// 配置位置：云开发控制台 → 云函数 settle → 版本与配置 → 环境变量，
// 加 TENCENT_SECRET_ID / TENCENT_SECRET_KEY 两项，保存后重新部署即可。
const OCR_SECRET_ID  = process.env.TENCENT_SECRET_ID  || '';
const OCR_SECRET_KEY = process.env.TENCENT_SECRET_KEY || '';
const OCR_REGION     = process.env.TENCENT_OCR_REGION || 'ap-guangzhou';

async function ocrImage(fileID) {
  if (!OCR_SECRET_ID || !OCR_SECRET_KEY) {
    throw new Error('图片识别未配置密钥：请到云开发控制台 → 云函数 settle → 环境变量，添加 TENCENT_SECRET_ID 与 TENCENT_SECRET_KEY 后重新部署。');
  }
  const res = await cloud.downloadFile({ fileID });
  // 2026-10-04 文件类 R0 d730：空图、超大图先说清楚，不白调一次付费识别、不回「图片识别失败：<英文原话>」
  const img = res && res.fileContent;
  if (!img || !img.length) throw new Error('图片是空的或没传完整，请重新拍一张上传。');
  if (img.length > OCR_MAX_BYTES) throw new Error('图片太大（超过 7MB），请用压缩图或截图后重传。');
  const b64 = img.toString('base64');
  let resp;
  try {
    // 只加载 OCR 这一个模块，别整包引。
    // `require('tencentcloud-sdk-nodejs')` 会把腾讯云**所有产品**的 SDK 都加载一遍——
    // 那个包几十兆，而我们只用文字识别。云函数每次冷启动都要吃这个量，
    // 扫指导价、扫厂库存、扫发票、扫出库单，第一次点都得干等（2026-08-30 查卡顿时发现）。
    // 路径万一在新版包里变了就退回整包，宁可慢也不能让识别整个废掉。
    let OcrClient;
    try {
      OcrClient = require('tencentcloud-sdk-nodejs/tencentcloud/services/ocr/v20181119/ocr_client').Client;
    } catch (e) {
      OcrClient = require('tencentcloud-sdk-nodejs').ocr.v20181119.Client;
    }
    const client = new OcrClient({
      credential: { secretId: OCR_SECRET_ID, secretKey: OCR_SECRET_KEY },
      region: OCR_REGION,
      profile: { httpProfile: { endpoint: 'ocr.tencentcloudapi.com', reqTimeout: 15 } }
    });
    resp = await client.GeneralBasicOCR({ ImageBase64: b64 });
  } catch (e) {
    const code = String((e && e.code) || '');
    const msg = String((e && e.message) || e);
    const all = code + ' ' + msg;
    if (/AuthFailure|SecretId|Signature|Token|password/i.test(all)) {
      throw new Error('腾讯云密钥无效或未授权，请核对 SecretId / SecretKey 后重试。');
    }
    if (/UnauthorizedOperation|NonProductUser|NotOpen|ResourceNotFound|AccountArrears|Balance|Arrears/i.test(all)) {
      throw new Error('腾讯云「文字识别」服务尚未开通或账户异常。请到 console.cloud.tencent.com/ocr 开通通用印刷体识别后重试。');
    }
    if (/LimitExceeded|Quota|FreqLimit|RequestLimit/i.test(all)) {
      throw new Error('图片识别调用超出免费额度或过于频繁，请稍后再试。');
    }
    throw new Error('图片识别失败：' + (code || msg || '未知错误').slice(0, 120));
  }
  const dets = (resp && resp.TextDetections) || [];
  return dets.map(d => {
    const p = d.ItemPolygon || {};
    const x = Number(p.X || 0), y = Number(p.Y || 0), w = Number(p.Width || 0), h = Number(p.Height || 0);
    return { text: String(d.DetectedText || '').trim(), cx: x + w / 2, cy: y + h / 2, h: h || 14 };
  }).filter(c => c.text);
}

function ocrNum(s) {
  // 和 num() 用同一套全角归一：OCR 出「３５５０」这种全角数字时，
  // 不归一的话整行会因为取不到数被静默丢掉。
  const t = String(s)
    .replace(/[０-９]/g, d => String.fromCharCode(d.charCodeAt(0) - 0xFEE0))
    .replace(/[．。]/g, '.')
    .replace(/[,，\s]/g, '');
  const m = t.match(/\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : NaN;
}

// ---------- 销项发票识别 ----------
// 增值税发票（纸质/全电）版式是国标，票号、开票日期、价税合计三项抽得稳；
// 购买方名称靠位置猜，只用来给挑单列表做过滤，认错了人工改，不影响回填。
// 铁律照旧：识别只做预填，勾选确认过才回填单据。
// 按 y 坐标聚行。锚点用**本行已收字块的滑动均值**，不是第一格的 cy——
// 恒定锚点会让误差沿着一行累积：横版单手持拍一张，倾斜一度、每格漂个几像素，
// 走到第四列就超出阈值，一行被劈成两半，重量掉到下一行去
// （同文件的指导价、厂库存识别用的就是滑动均值，这里原来漏了；2026-08-30 巡检抓到）。
// 阈值也从 0.7 字高放宽到 0.9：横版四列跨度大，太紧比太松更容易出事。
function ocrLines(cells) {
  const cs = (cells || []).filter(c => c && c.text).slice()
    .sort(function (a, b) { return (a.cy - b.cy) || (a.cx - b.cx); });
  const lines = []; let cur = null;
  cs.forEach(function (c) {
    if (!cur || Math.abs(c.cy - cur.cy) > (c.h || 14) * 0.9) {
      cur = { cy: c.cy, n: 1, parts: [c] }; lines.push(cur);
    } else {
      cur.parts.push(c);
      cur.n++;
      cur.cy = cur.cy + (c.cy - cur.cy) / cur.n;   // 滑动均值，跟着这一行的实际走向漂
    }
  });
  return lines.map(function (l) {
    return l.parts.sort(function (a, b) { return a.cx - b.cx; })
      .map(function (x) { return x.text; }).join(' ');
  });
}
function halfWidth(t) {
  return String(t || '').replace(/[０-９]/g, function (d) { return String.fromCharCode(d.charCodeAt(0) - 0xFEE0); });
}
function parseSaleInvoiceImage(cells) {
  const lines = ocrLines(cells).map(halfWidth);
  const all = lines.join('\n');
  const flat = all.replace(/\s+/g, '');
  // 先判这是不是一张发票。不判的话，拿一张提货单去识别也会凑出个金额
  // （行里的「Φ28/12」和「19.472」连起来能被金额正则捞成 12819.47），
  // 票号又是空的，等于给单据盖了个没有号的章。
  if (!/发票|价税合计|税额|开票日期/.test(flat)) {
    return { no: '', date: '', inc: 0, buyer: '', lines: lines.length };
  }

  // 票号：优先跟在「发票号码」后面；否则取全图最长的一串数字（全电 20 位、纸质 8 位）
  let no = '';
  let m = flat.match(/发票号码[:：]?(\d{8,24})/);
  if (m) no = m[1];
  if (!no) {
    const cand = (flat.match(/\d{8,24}/g) || []).filter(function (x) { return x.length === 20 || x.length === 8; });
    cand.sort(function (a, b) { return b.length - a.length; });
    no = cand[0] || '';
  }

  // 开票日期
  let date = '';
  m = flat.match(/开票日期[:：]?(\d{4})年(\d{1,2})月(\d{1,2})日/) || flat.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
  if (m) date = m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  if (!date) { m = flat.match(/(20\d{2})-(\d{2})-(\d{2})/); if (m) date = m[1] + '-' + m[2] + '-' + m[3]; }

  // 价税合计（小写）：取「价税合计」后面的金额；取不到就退而取全图最大的一个两位小数金额
  let inc = 0;
  m = flat.match(/价税合计[^\d]{0,40}?([\d,]+\.\d{2})/);
  if (m) inc = Number(String(m[1]).replace(/,/g, ''));
  if (!inc) {
    const nums = (flat.match(/[\d,]+\.\d{2}/g) || []).map(function (x) { return Number(String(x).replace(/,/g, '')); });
    nums.sort(function (a, b) { return b - a; });
    inc = nums[0] || 0;
  }

  // 购买方名称：版式上购方在前，取第一个「名称:」后面的中文串
  let buyer = '';
  m = all.match(/名\s*称[:：]\s*([^\n]{2,40})/);
  if (m) buyer = String(m[1]).replace(/\s/g, '').replace(/(纳税人识别号|统一社会信用代码).*$/, '');

  return { no: no, date: date, inc: inc, buyer: buyer, lines: lines.length };
}

// ---------- 定价单识别（销售结算价的来源）----------
// 版式：甲方=我方，乙方=客户，表格「品名/材质/规格/含税单价（元/吨）/产地」。
// 规格只给直径（Φ28），定尺不给——所以回填时按直径配价，同直径不同定尺同价。
function quoteRowsFromLines(lines) {
  const rows = [];
  lines.forEach(function (L) {
    // 先归一：千分位逗号去掉、OCR 把「3 260」拆开的空格补上；
    // 再把牌号里的 400 抹掉，否则 HRB400E 的 400 会被当成价
    const t = String(L).replace(/\s+/g, ' ')
      .replace(/(\d)[,\uff0c](\d{3})(?!\d)/g, '$1$2')
      .replace(/(\d)\s(\d{3})(?!\d)/g, '$1$2');
    const dm = t.match(/[\u03a6\u03c6\u0424\u2300]\s*(\d{1,2}(?:\.\d)?)/);
    if (!dm) return;
    const dia = Number(dm[1]);
    if (!(dia >= 5 && dia <= 40)) return;
    const clean = t.replace(/HRB\s*\d{3}\s*E?/ig, ' ').replace(dm[0], ' ');
    const nums = (clean.match(/\d+(?:\.\d+)?/g) || []).map(Number)
      .filter(function (x) { return x >= 500 && x <= 20000; });
    if (!nums.length) return;
    const gm = t.match(/HRB\s*(\d{3})\s*(E?)/i);
    rows.push({
      cat: catOf(t), dia: dia,
      grade: gm ? ('HRB' + gm[1] + (gm[2] ? 'E' : '')) : '',
      price: nums[0]
    });
  });
  return rows;
}
// ---------- 库房盖章出库单识别（2026-08-30 用户定）----------
//
// 版式见用户 2026-08-30 发的实物照片《山晋国际·闻喜库出库明细》：
//   抬头 单据编号 / 发货时间 / 车号 / 司机签字，表体 产品名称|规格|件数|重量，末行合计。
//
// 三件事要先说清楚，不然照抄版式会翻车：
// 一、**抬头「发货单位」「收货单位」两栏是填反的**（发货单位写的是客户，收货单位写的是地址），
//     所以认客户绝不能靠这两栏，只认单据编号——它跟提货申请单是同一套号，对得死死的。
// 二、**司机签字和电话是手写**，通用印刷体认不准，干脆不认，留空让库管自己填。
// 三、**重量是这张单上唯一要紧的数**，认错了后果最重，所以识别完必须过两道校验：
//     明细加总要等于单上合计；再跟系统里的计划吨数比一比，差得离谱要人确认。
// 只归一 Φ，**别删空格、也别动 x**：
//   删空格会把「15 37.485」粘成「1537.485」，件数和重量一起废掉；
//   把整行的 x/X 换成 × 会毁掉车牌——「晋MX8866」变成「晋M×8866」，车牌正则再也认不出。
// 规格里的空格和乘号由下面的正则自己吃（它本来就接受 * x X × ／ 五种分隔符）。
function normOutSpec(t) {
  return String(t || '').replace(/[ФΦφ]/g, 'Φ');
}

function outBillRows(lines) {
  const rows = [];
  lines.forEach(function (L) {
    if (/[合总共小]\s*计/.test(L)) return;
    // 规格有三种写法，都得认（2026-08-30 拿归档里的实物单核出来的）：
    //   新版螺纹 Φ32*12000      —— 定尺用毫米
    //   旧版螺纹 HRB400E/Φ28/12 —— 定尺用米，牌号在前，分隔符是斜杠
    //   盘螺高线 盘螺 Φ8 / 高线 Φ6 —— **没有定尺**，库存里的写法就是「盘螺Φ8」
    // 只认头两种的话，出库单上但凡有一行盘螺，那行就整个丢掉，而合计自校验只会报
    // 「合计和明细对不上」，提示指错方向，库管照着核半天核不出问题在哪。
    let spec = '';
    const coil = /盘螺|高线/.test(L) ? (/盘螺/.test(L) ? '盘螺' : '高线') : '';
    let m = L.match(/[ФΦφ]\s*(\d{1,2})\s*[*xX×╳\/]\s*(\d{1,6})/);
    // Φ 这个字符 OCR 常认丢（认成 中／巾／0／Ø 都见过）。行里明写着品名的，
    // 就不强求这个符号，认「直径 * 定尺」的形状即可（2026-08-31 实物单上抓到）。
    if (!m && /螺纹钢|盘螺|高线/.test(L)) {
      m = L.match(/(?:^|[^\d.])(\d{1,2})\s*[*xX×╳]\s*(\d{3,6})/);
    }
    let after = '';
    if (m) {
      let len = Number(m[2]);
      if (len > 0 && len < 100) len = len * 1000;    // 12 米 → 12000
      // 库房那本连打纸的模板把 9000 打成了 90000（2026-08-31 实物单上抓到，五个零）。
      // 定尺只可能是 6~12 米，多打一位零的除以 10 落回合理区间就按合理的算——
      // 不纠的话这一行永远对不上台账里的 Φ12×9000，库管照着核也核不出问题在哪。
      // 定尺只能是 5~13 米。多打的零一位一位地退，直到落回合理区间：
      // 90000→9000（8-31 那张单）、120000→12000（SJTH-202608-002 那张）。
      // 位数也必须放到 6 位才抓得住 120000——只认 5 位的话，正则只吃掉「12000」，
      // 剩一个 0 留在后面，跟件数、重量排成三个数，于是「15 件 37.485 吨」被读成
      // 「0 件 15 吨」。这种错最毒：不报错、数字看着合理，货凭空少 22 吨。
      while (len > 13000 && len % 10 === 0 && len / 10 >= 5000) len = len / 10;
      spec = 'Φ' + m[1] + '×' + len;
      after = L.slice(L.indexOf(m[0]) + m[0].length);
    } else if (coil) {
      const c = L.match(/[ФΦφ]\s*(\d{1,2})(?!\s*[*xX×╳\/]\s*\d)/);
      if (!c) return;
      spec = coil + 'Φ' + c[1];                      // 盘螺Φ8：跟库存清单里的写法对齐
      after = L.slice(L.indexOf(c[0]) + c[0].length);
    } else { return; }

    const nums = (after.match(/\d+(?:\.\d+)?/g) || []).map(Number);
    let pieces = 0, weight = 0;
    if (nums.length >= 2) { pieces = nums[0]; weight = nums[1]; }
    else if (nums.length === 1) {
      // 只认出一个数就**不猜**。原来一律当重量，结果「螺纹钢 Φ32*12000 15」
      // （重量那格被印章压住或 OCR 漏掉）会把 15 件读成 15.000 吨，
      // 单上没有合计行时连自校验都不报（2026-08-30 巡检抓到）。
      // 带小数的几乎一定是重量；整数太可能是件数，宁可整行不认、让库管手填。
      if (!Number.isInteger(nums[0])) weight = nums[0];
    }
    // 版式是「件数 重量」，但 OCR 偶尔把两格并成一格或者顺序错位。
    // 件数一定是整数、重量几乎一定带小数，据此纠一次；纠不了就原样带回去让库管改。
    if (pieces > 0 && weight > 0 && Number.isInteger(weight) && !Number.isInteger(pieces)) {
      const t = pieces; pieces = weight; weight = t;
    }
    if (!(weight > 0)) return;
    rows.push({
      spec: spec,
      pieces: (pieces > 0 && pieces < 500) ? Math.round(pieces) : 0,
      weight: Number(Number(weight).toFixed(3))
    });
  });
  return rows;
}

function parseOutBillImage(cells) {
  const lines = ocrLines(cells).map(halfWidth).map(normOutSpec);
  const all = lines.join('\n');
  // 认表：不是出库单就别往下走。
  // 原来只要出现「发货单位/收货单位」就认——**磅单印的正好也是这两栏**，
  // 于是误传一张磅单会把「皮重 13.7」当成实发吨数认下来，净重 37.5 反而丢掉，
  // 而磅单没有合计行、sumOk 判「通过」，页面一句提示都没有（2026-08-30 巡检抓到）。
  // 现在要么标题里明写「出库」，要么表体有「件数」这一列——磅单是毛重/皮重/净重，没有件数。
  // 另外见到磅单的三件套就直接拒，别猜。
  if (/毛\s*重|皮\s*重|净\s*重/.test(all)) {
    return { billNo: '', rows: [], lines: lines, notOutBill: '这看着是一张磅单（有毛重/皮重/净重），不是库房出库单。' };
  }
  const looksOut = /出\s*库/.test(all) || (/件\s*数/.test(all) && /重\s*量/.test(all));
  if (!looksOut) {
    return { billNo: '', rows: [], lines: lines };
  }
  let billNo = '';
  // 两套编号都要认（2026-08-30 核归档实物单发现）：
  //   SJTH-YYYYMM-NNN  —— 提货申请单那套，新版出库单跟着用
  //   CK+8位日期+3位序 —— 库房那本连打纸的老规则，单子底下就印着这行说明
  // 认不出编号不猜，让库管从待传清单里自己选，宁可多点一下也不能把货记到别人单上。
  let m = all.match(/SJTH[-\s]?(\d{6})[-\s]?(\d{3})/i);
  if (m) billNo = 'SJTH-' + m[1] + '-' + m[2];
  if (!billNo) {
    m = all.match(/CK[-\s]?(\d{8})[-\s]?(\d{3})/i);
    if (m) billNo = 'CK' + m[1] + '-' + m[2];
  }
  let shipDate = '';
  m = all.match(/(20\d{2})\s*[-年\/.]\s*(\d{1,2})\s*[-月\/.]\s*(\d{1,2})/);
  if (m) {
    const mm = ('0' + m[2]).slice(-2), dd = ('0' + m[3]).slice(-2);
    shipDate = m[1] + '-' + mm + '-' + dd;
  }
  let truck = '';
  m = all.match(/[\u4e00-\u9fa5][A-Z][A-Z0-9]{4,6}/);
  if (m) truck = m[0];
  const rows = outBillRows(lines);
  // 单上的合计，用来跟明细加总对一遍。
  // 「合计」只是最常见的写法，同一个文件里 Excel 出库清单那条路认的是 合计|小计|总计|共计，
  // 这里原来只认「合计」——单上写「总计」就等于把这道自校验静默关掉（2026-08-30 巡检抓到）。
  let total = 0;
  const tl = lines.filter(function (L) { return /[合总共小]\s*计/.test(L); }).pop();
  if (tl) {
    const nums = (tl.match(/\d+(?:\.\d+)?/g) || []).map(Number);
    const dec = nums.filter(function (n) { return !Number.isInteger(n); });
    total = dec.length ? dec[dec.length - 1] : (nums.length ? nums[nums.length - 1] : 0);
  }
  const sum = Number(rows.reduce(function (a, r) { return a + r.weight; }, 0).toFixed(3));
  return {
    billNo: billNo, shipDate: shipDate, truck: truck, rows: rows, lines: lines,
    total: Number(Number(total).toFixed(3)), sum: sum,
    // 合计对不上就让前端拦住：这是挡「看错一位数」最有效的一道
    sumOk: !(total > 0) || Math.abs(total - sum) <= 0.02,
    // 单上压根没找到合计行 —— 这时候 sumOk 只是「没得校验」，不是「校验通过」。
    // 前端要据此提醒人多看一眼，别让它变成前面几道判断的放大器。
    noTotal: !(total > 0)
  };
}

function parseQuoteImage(cells) {
  const lines = ocrLines(cells).map(halfWidth);
  const all = lines.join('\n');
  // 每日指导价表也是「直径 + 价格」两列，不判一下会被当成定价单导进来，
  // 回填的就是钢厂指导价而不是给客户的售价
  if (!/定价单|含税单价|乙\s*方|采购方/.test(all)) return { party: '', rows: [], deliver: '' };
  let party = '';
  let m = all.match(/(?:乙\s*方|采购方|购货方|需\s*方|买\s*方)[:：]\s*([^\n]{4,40})/);
  if (m) party = String(m[1]).replace(/\s/g, '').replace(/[（(]?签[字章].*$/, '');
  const rows = quoteRowsFromLines(lines);
  // 自提/配送：勾选框 OCR 不稳，只把原话带回去让人看，不参与回填
  const deliver = /自提/.test(all) ? 'self' : (/配送/.test(all) ? 'ship' : '');
  return { party: party, rows: rows, deliver: deliver };
}
// 2026-09 起的定价单把「乙方：」改成了「采购方：」，只认乙方的话客户名整个丢掉（d68 用真表抓到）
const QUOTE_PARTY_RE = /(?:乙\s*方|采购方|购货方|需\s*方|买\s*方)[:：]\s*(\S{4,40})/;
function parseQuoteSheet(raw) {
  let hr = -1;
  for (let i = 0; i < Math.min(raw.length, 12); i++) {
    const j = (raw[i] || []).join('|');
    if (j.indexOf('规格') >= 0 && (j.indexOf('单价') >= 0 || j.indexOf('含税') >= 0)) { hr = i; break; }
  }
  let party = '';
  for (let i = 0; i < Math.min(raw.length, 12); i++) {
    const j = (raw[i] || []).join(' ');
    const m = j.match(QUOTE_PARTY_RE);
    if (m) { party = m[1]; break; }
  }
  if (hr < 0) return { party: party, rows: [] };
  const lines = [];
  for (let i = hr + 1; i < raw.length; i++) {
    const r = (raw[i] || []).map(function (x) { return String(x === null || x === undefined ? '' : x); });
    const j = r.join(' ').trim();
    if (j) lines.push(j);
  }
  return { party: party, rows: quoteRowsFromLines(lines) };
}

// 税控系统导出的开票文件（zip 或 xlsx）：只取票面级信息，一张票一条
function parseSaleInvoiceFile(buf, isZip) {
  const out = [];
  const pushInv = function (v) {
    if (!v || !v.no) return;
    if (v.inc === null || v.inc === undefined) throw new Error('销项发票 ' + v.no + ' 的含税金额取不到，已停止，不按 0 记');
    out.push({ no: String(v.no), date: v.date || '', inc: Number(v.inc), buyer: String(v.buyer || v.seller || '').trim() });
  };
  if (isZip) {
    const r = parseInvoiceZip(buf, { sale: true });
    ((r && r.handover && r.handover.invoices) || []).forEach(pushInv);
    if (!out.length && r && r.linesData) {
      const meta = r.linesData.invMeta || {};
      Object.keys(meta).forEach(function (k) { pushInv({ no: k, inc: meta[k].inc }); });
    }
    return out;
  }
  let wb;
  try { wb = XLSX.read(buf, { type: 'buffer' }); } catch (e) { return out; }
  (wb.SheetNames || []).forEach(function (sn) {
    let raw;
    try { raw = sheetRaw1(wb.Sheets[sn]); } catch (e) { return; }
    const h = parseHandover(raw);
    if (h.invoices.length) { h.invoices.forEach(pushInv); return; }
    const d = parseInvLines(raw, { sale: true });
    const meta = d.invMeta || {};
    const head = invHeadInfo(raw);
    Object.keys(meta).forEach(function (k) {
      const hh = head[k] || {};
      pushInv({ no: k, inc: meta[k].inc, date: hh.date, buyer: hh.buyer });
    });
  });
  return out;
}
// 税控导出的开票数据表：票头行上有「开票日期」「购买方名称」。原来只取发票号和金额，
// 日期、购方都是空——销项票页靠购方去配出库单、靠日期回填，空着就配不上、日期被记成当天（2026-09-17 d68）
function invHeadInfo(raw) {
  const out = {};
  let hr = -1;
  for (let i = 0; i < Math.min(raw.length, 10); i++) {
    if ((raw[i] || []).some(function (c) { return String(c || '').trim() === '发票号码'; })) { hr = i; break; }
  }
  if (hr < 0) return out;
  const H = (raw[hr] || []).map(function (c) { return String(c || '').trim(); });
  const iNo = H.indexOf('发票号码'), iDate = H.indexOf('开票日期'), iBuyer = H.indexOf('购买方名称');
  for (let i = hr + 1; i < raw.length; i++) {
    const r = raw[i] || [];
    const no = String(r[iNo] || '').trim();
    if (!no) continue;
    let dv = iDate >= 0 ? r[iDate] : '';
    if (typeof dv === 'number' && dv > 20000) {   // 单元格是日期格式时读出来是序号
      const pc = XLSX.SSF.parse_date_code(dv);
      dv = pc ? pc.y + '-' + pc.m + '-' + pc.d : '';
    }
    const dm = String(dv || '').match(/(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
    out[no] = {
      date: dm ? dm[1] + '-' + ('0' + dm[2]).slice(-2) + '-' + ('0' + dm[3]).slice(-2) : '',
      buyer: iBuyer >= 0 ? String(r[iBuyer] || '').trim() : ''
    };
  }
  return out;
}

// 问143：给报价表的每个数据行定品类。
// 品类字格（盘螺／高线／线材／螺纹，短文本、不带价）在表里是合并单元格，字落在合并格竖向的中间一行。
// 以数据行序号为尺：第一块从第 0 行起，品类字落在第 a 行，则这一块往下对称延伸同样多行（end = 2a − 起点），
// 下一块从 end+1 起。行内自带品类字的行以行内为准。品类字全在第一个数据行或更上（顶对齐写法）时，退回
// 「品类字之后到下一个品类字之前都归它」。没有任何品类字格时沿用旧默认「螺纹钢」。
function assignPriceCats(rows, dataRows, TOL) {
  const n = dataRows.length;
  const res = new Array(n).fill('螺纹钢');
  if (!n) return res;
  const catOf = t => /盘螺/.test(t) ? '盘螺' : (/高线|线材/.test(t) ? '高线' : (/螺纹/.test(t) ? '螺纹钢' : ''));
  const rowCy = dataRows.map(d => d.r.cy);
  const top = rowCy[0] - TOL, bot = rowCy[n - 1] + TOL;
  // 品类字格 → 在数据行序号轴上的位置（落在某数据行上＝整数；落在两行之间＝x.5）
  const anchors = [];
  rows.forEach(r => r.cells.forEach(c => {
    const t = String(c.text).replace(/\s/g, '');
    const cat = catOf(t);
    if (!cat || t.length > 14 || /过磅|检尺|注/.test(t) || !(c.cy >= top && c.cy <= bot)) return;
    let pos = null;
    for (let i = 0; i < n; i++) if (Math.abs(rowCy[i] - c.cy) <= TOL) { pos = i; break; }
    if (pos === null) {
      let k = 0;
      while (k < n && rowCy[k] < c.cy) k++;
      pos = k - 0.5;
    }
    anchors.push({ cat: cat, pos: pos, cy: c.cy });
  }));
  anchors.sort((a, b) => a.cy - b.cy);
  const an = [];
  anchors.forEach(a => { if (!an.length || an[an.length - 1].cat !== a.cat) an.push(a); });
  const forced = dataRows.map(d => /盘螺/.test(d.rowText) ? '盘螺' : (/高线|线材/.test(d.rowText) ? '高线' : (/螺纹/.test(d.rowText) ? '螺纹钢' : '')));
  if (an.length) {
    const topAligned = an[0].pos <= 0;
    let start = 0;
    an.forEach((a, k) => {
      const next = an[k + 1];
      let end = n - 1;
      if (next) {
        if (topAligned) end = Math.ceil(next.pos - 0.5) - 1;
        else end = Math.min(2 * a.pos - start, Math.ceil(next.pos - 0.5) - 1);
      }
      end = Math.max(end, Math.min(n - 1, Math.floor(a.pos)));
      for (let i = start; i <= end && i < n; i++) res[i] = a.cat;
      start = end + 1;
    });
  }
  for (let i = 0; i < n; i++) if (forced[i]) res[i] = forced[i];
  return res;
}

// 把 OCR 的文字块（已带 cx/cy/h）按 y 坐标拼成行，再抽出「直径 + 建龙价」
function parsePriceImage(cells) {
  cells = (cells || []).filter(c => c && c.text);
  if (!cells.length) return { rows: [], noHeader: true, sheetDate: '' };

  const hs = cells.map(c => c.h).sort((a, b) => a - b);
  const TOL = (hs[Math.floor(hs.length / 2)] || 14) * 0.7;

  const sorted = cells.slice().sort((a, b) => a.cy - b.cy || a.cx - b.cx);
  const rows = [];
  sorted.forEach(c => {
    const last = rows[rows.length - 1];
    if (last && Math.abs(c.cy - last.cy) <= TOL) {
      last.cells.push(c);
      last.cy = (last.cy * (last.cells.length - 1) + c.cy) / last.cells.length;
    } else {
      rows.push({ cy: c.cy, cells: [c] });
    }
  });
  rows.forEach(r => r.cells.sort((a, b) => a.cx - b.cx));

  // 建龙那一列的 x：表头里「建龙」两个字的位置
  let jlX = null;
  for (const r of rows) {
    for (const c of r.cells) {
      if (c.text.indexOf('建龙') >= 0) { jlX = c.cx; break; }
    }
    if (jlX !== null) break;
  }

  // 网价那一列的 x：表头里「网价」两个字的位置（销售参考价，进货仍用建龙价）
  let netX = null;
  for (const r of rows) {
    for (const c of r.cells) {
      if (c.text.replace(/\s/g, '').indexOf('网价') >= 0) { netX = c.cx; break; }
    }
    if (netX !== null) break;
  }

  // 日期走公共的 pickPriceDate（与 Excel 路同一份实现）。先只在最上面三行里找 ——
  // 报价单的日期只会在标题区，扫整图容易被别处的数字串顶掉；三行里没有再退回整图。
  let sheetDate = '';
  for (let r = 0; r < Math.min(rows.length, 3) && !sheetDate; r++) {
    sheetDate = pickPriceDate((rows[r].cells || []).map(c => c.text).join(' '));
  }
  if (!sheetDate) sheetDate = pickPriceDate(cells.map(c => c.text).join(' '));

  // 问143：品类不再靠「上一行沿用」。官方报价表的品类列是合并单元格，品类字只出现在合并格竖向的中间一行，
  // 沿用会把紧跟在盘螺 12 后面的螺纹 12 判成盘螺、再被 seen 静默丢掉。
  // 做法分两趟：先把所有数据行收齐（含直径、价），再按品类字格的竖向位置给每个数据行定品类。
  const out = [];
  const seen = {};
  const dataRows = [];
  rows.forEach(r => {
    const rowText = r.cells.map(c => c.text).join('');

    // 直径：单格内「8-10」按范围展开成 8、10；否则取价格列左侧、最靠近价格的那个直径。
    // 这样最左的序号列（1,2,3…）、价格右侧的涨跌列（+30/-20）里的数字不会被误当直径或范围。
    const VALID = [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 32];
    const diaCand = [];
    const prices = [];
    let rangeDias = null;
    r.cells.forEach(c => {
      if (/[年月日期]/.test(c.text)) return;
      const rg = c.text.replace(/\s/g, '').match(/(\d+)\s*[-~～〜－—–‐]\s*(\d+)/);   // 单格内的范围 8-10（含全角波浪号）
      if (rg) {
        const a = Number(rg[1]), b = Number(rg[2]);
        // 与表格路径 priceDiameters 同款护栏：两端都是合法直径、跨度≤4 才展开；
        // 否则（如 OCR 误并的 8-16、或跨档标题）当噪声丢弃，不把一个价复制到一堆直径。
        if (VALID.indexOf(a) >= 0 && VALID.indexOf(b) >= 0 && b > a && b - a <= 4) {
          rangeDias = [];
          for (let d = a; d <= b; d++) if (VALID.indexOf(d) >= 0) rangeDias.push(d);
        }
        return;
      }
      const n = ocrNum(c.text);
      if (isNaN(n)) return;
      if (n >= 4 && n <= 60) diaCand.push({ v: n, cx: c.cx });                    // 小数=直径候选
      else if (n >= 1500 && n <= 9000) prices.push({ v: Math.round(n), cx: c.cx });  // 大数=价
    });
    let dias = [];
    if (rangeDias && rangeDias.length) {
      dias = rangeDias;
    } else if (diaCand.length && prices.length) {
      const pminx = Math.min.apply(null, prices.map(p => p.cx));
      const left = diaCand.filter(d => d.cx < pminx);          // 只认价格列左边的
      const pool = left.length ? left : diaCand;
      const inv = pool.filter(d => VALID.indexOf(d.v) >= 0);
      dias = [(inv.length ? inv : pool).sort((a, b) => b.cx - a.cx)[0].v];  // 最靠近价格的那个
    }
    if (!dias.length || !prices.length) return;                // 不是数据行

    dataRows.push({ r: r, rowText: rowText, dias: dias, prices: prices });
  });

  const catByRow = assignPriceCats(rows, dataRows, TOL);

  dataRows.forEach((dr, ri) => {
    const r = dr.r, dias = dr.dias, prices = dr.prices;
    const cat = catByRow[ri];

    // 取建龙价：选离「建龙」表头最近的那个数。必须加距离上限——原来没有上限，
    // 某行建龙格为空时会静默拿隔壁长钢/网价当建龙价（实测差 260 元/吨），
    // 而且 noHeader 为 false，前端那条警告根本不会出现。宁可留空让人补。
    const COLW = TOL * 4.5;
    let mill = '', millCx = null;
    if (jlX !== null) {
      let best = null, bd = Infinity;
      prices.forEach(p => { const d = Math.abs(p.cx - jlX); if (d < bd) { bd = d; best = p; } });
      if (best && bd <= COLW) { mill = best.v; millCx = best.cx; }
    } else if (prices.length === 1) {
      mill = prices[0].v; millCx = prices[0].cx;
    }

    let net = '';
    if (netX !== null && prices.length) {
      let bn = null, bnd = Infinity;
      prices.forEach(p => { const d = Math.abs(p.cx - netX); if (d < bnd) { bnd = d; bn = p; } });
      // 判重要比坐标不能比数值：网价和建龙价数值相同是常事，比数值会把好好的网价判没
      if (bn && bnd <= COLW && bn.cx !== millCx) net = bn.v;
    }

    dias.forEach(dia => {
      let useCat = cat, warn = '';
      let key = useCat + '|' + dia;
      if (seen[key]) {
        // 同品类同直径第二次出现：价相同＝OCR 重复读，丢；价不同＝品类多半判错，绝不静默丢
        const prev = seen[key];
        if (prev.mill === mill && prev.net === net) return;
        const alt = (useCat !== '螺纹钢' && dia >= 12 && !seen['螺纹钢|' + dia]) ? '螺纹钢' : '';
        if (alt) { useCat = alt; key = useCat + '|' + dia; warn = '品类按位置改归' + alt; }
        else warn = '与已识别的 ' + useCat + ' Φ' + dia + ' 价格不同';
      }
      const item = {
        diameter: dia,
        category: useCat,
        label: useCat === '螺纹钢' ? ('Φ' + dia) : ('Φ' + dia + '（' + useCat + '）'),
        mill: mill,
        net: net,
        candidates: prices.map(p => p.v)
      };
      if (warn) item.warn = warn;
      if (!seen[key]) seen[key] = { mill: mill, net: net };
      out.push(item);
    });
  });

  return { rows: out, noHeader: jlX === null, sheetDate: sheetDate };
}

// 建龙库存图片识别：OCR文字块 → 各规格库存行。建龙表结构复杂(多材质多库区)，
// 靠表头「库存」定位其列 x，取每行库存数；螺纹取三列(厂内400E/厂内500E/太原)，盘螺/高线取一列。
// 识别不准的由前端逐条核对再入库(和指导价一个思路)。
function parseMillImage(cells){
  cells=(cells||[]).filter(c=>c&&c.text);
  if(!cells.length) return {rows:[],sheetDate:''};
  const hs=cells.map(c=>c.h).sort((a,b)=>a-b);
  const TOL=(hs[Math.floor(hs.length/2)]||14)*0.7;
  const sorted=cells.slice().sort((a,b)=>a.cy-b.cy||a.cx-b.cx);
  const rows=[];
  sorted.forEach(c=>{ const last=rows[rows.length-1];
    if(last&&Math.abs(c.cy-last.cy)<=TOL){ last.cells.push(c); last.cy=(last.cy*(last.cells.length-1)+c.cy)/last.cells.length; }
    else rows.push({cy:c.cy,cells:[c]}); });
  rows.forEach(r=>r.cells.sort((a,b)=>a.cx-b.cx));

  // 「库存」列 x —— 只能从表头那一行取。
  // 原来是全表扫：标题「建龙厂库存表」、表尾「库存合计」都各贡献一个假列 x，
  // 实测会让三列库存整体串一格（第一列取到规格列的直径，最后一列被丢掉）。
  const hasKu = c => c.text.replace(/\s/g,'').indexOf('库存') >= 0;
  let hdr = null, hdrN = 0;
  rows.forEach(r => {
    const n = r.cells.filter(hasKu).length;
    // 同时出现「规格」的那行就是表头，优先；否则取「库存」出现次数最多的那行
    const isSpecRow = r.cells.some(c => c.text.replace(/\s/g,'').indexOf('规格') >= 0);
    if (n && isSpecRow) { hdr = r; hdrN = 99; }
    else if (n > hdrN) { hdrN = n; hdr = r; }
  });
  const stockX = hdr ? hdr.cells.filter(hasKu).map(c => c.cx) : [];
  stockX.sort((a,b)=>a-b);
  const colW=TOL*4.5;
  const specRight = stockX.length ? (stockX[0]-colW*0.6) : Infinity;  // 库存区左界

  // 规格列 x（表头"规格"）
  let specX=null;
  rows.forEach(r=>r.cells.forEach(c=>{ if(specX===null && c.text.replace(/\s/g,'').indexOf('规格')>=0) specX=c.cx; }));
  const specWin = colW*1.3;

  // 日期
  let sheetDate=''; const allText=cells.map(c=>c.text).join(' ');
  let dm=allText.match(/(20\d{2})[年.\-\/](\d{1,2})[月.\-\/](\d{1,2})/);
  if(dm) sheetDate=String(Number(dm[2]))+'.'+String(Number(dm[3]));
  else{ dm=allText.match(/(\d{1,2})[.．](\d{1,2})/); if(dm) sheetDate=String(Number(dm[1]))+'.'+String(Number(dm[2])); }

  const VALID=[6,8,10,12,14,16,18,20,22,25,28,32];

  // 每行：定尺 len、规格列内直径 ownDia
  rows.forEach(r=>{
    const rt=r.cells.map(c=>c.text).join('');
    r.len = /12\s*[米mM]/.test(rt)?'12米':(/9\s*[米mM]/.test(rt)?'9米':'');
    let d=null;
    for(const c of r.cells){
      if(/[米mM]/.test(c.text)) continue;                 // 排除定尺"12米"→12 的污染
      if(specX!==null){ if(Math.abs(c.cx-specX)>specWin) continue; }   // 只认规格列
      else { if(c.cx>=specRight) break; }                 // 无表头时退回：库存区左侧
      const n=ocrNum(c.text);
      if(!isNaN(n)&&VALID.indexOf(n)>=0){ d=n; break; }
    }
    r.ownDia=d; r.rt=rt;
  });

  // 直径标记（规格列里的直径，带 cy）——给定尺行按最近标记派直径
  const markers=rows.filter(r=>r.ownDia!==null).map(r=>({dia:r.ownDia,cy:r.cy}));

  function stocksOf(r){
    return stockX.map(sx=>{ let best=null,bd=Infinity;
      r.cells.forEach(c=>{ if(c.cx<specRight) return;
        const n=ocrNum(c.text); if(!isNaN(n)&&n>=0&&n<1000000){ const dd=Math.abs(c.cx-sx); if(dd<bd&&dd<colW){bd=dd;best=n;} } });
      return best!==null?Math.round(best):0; });
  }

  // 牌号标签 cy：高线/盘螺是两个相邻小带，用最近标签区分（忽略螺纹标签——螺纹靠定尺判）
  let hiCy=null, pgCy=null;
  rows.forEach(r=>{ if(hiCy===null && /高[线線]/.test(r.rt)) hiCy=r.cy; if(pgCy===null && /盘螺/.test(r.rt)) pgCy=r.cy; });

  const out=[]; let enteredLuo=false;
  rows.forEach(r=>{
    if(r.len){                                    // 定尺行 → 螺纹
      enteredLuo=true;
      let dia=r.ownDia;
      if(dia===null && markers.length){ let bd=Infinity; markers.forEach(m=>{const dd=Math.abs(m.cy-r.cy); if(dd<bd){bd=dd;dia=m.dia;}}); }
      if(dia===null) return;
      const s=stocksOf(r);
      out.push({cat:'螺纹钢',name:'Φ'+dia+'×'+r.len,e4:s[0]||0,e5:s[1]||0,ty:s[2]||0,multi:true});
      return;
    }
    if(enteredLuo) return;                         // 螺纹之后的无定尺行（合并标记等）忽略
    if(r.ownDia===null) return;                    // 非数据行
    let c2;                                        // 高线 / 盘螺
    if(hiCy!==null && pgCy!==null) c2 = (Math.abs(r.cy-hiCy)<=Math.abs(r.cy-pgCy))?'高线':'盘螺';
    else if(pgCy!==null) c2='盘螺'; else c2='高线';
    const s=stocksOf(r);
    out.push({cat:c2,name:c2+'Φ'+r.ownDia,stock:s[0]||0,multi:false});
  });
  return {rows:out, sheetDate:sheetDate};
}

// ==================== 查库存：清单（Excel/图片）比对当前结存 ====================
function diaOf(s) { const m = String(s || '').match(/(\d+(?:\.\d+)?)/); return m ? Number(m[1]) : 0; }
// 高线在发票开票项目名里常写作「线材」——认它，否则同一批高线在发票侧被归成螺纹钢、
// 与订单侧「高线」键分叉，逐规格假差异导致核销打不开。线材=高线是钢材标准叫法，
// 订单侧存的都是「高线」字面、不含「线材」，多认这一词只会帮上忙、不会错认既有数据。
function catOf(s) { s = String(s || ''); if (s.indexOf('盘螺') >= 0) return '盘螺'; if (s.indexOf('高线') >= 0 || s.indexOf('线材') >= 0) return '高线'; return '螺纹钢'; }
// 定尺长度：优先认标准标记 ×（normSpec 已把 x* 归一到 ×），保证「Φ20×12000」永远读到 12000，
// 不受规格串里杂散 -NNNN/‌/NNNN 干扰；没有 × 时才退而认 - 和 /（覆盖「Φ14-9000」「Φ14/9000」这类9米写法）。
function lenOf(s) {
  s = String(s || '');
  let m = s.match(/[×xX*]\s*(\d{3,6})/);
  if (m) return Number(m[1]);
  m = s.match(/[\/\-]\s*(\d{3,6})/);
  return m ? Number(m[1]) : 0;
}

// ==================== 出库清单导入：通用表头识别 + 规格匹配 ====================
// 系统在库规格就这 13 个（和 miniprogram/utils/specs.js 一致）。出库导入必须把
// 客户五花八门的写法归到这里面的某一个，否则库存对不上。
// 必须与 miniprogram/utils/specs.js 的 SPEC_NAMES 完全一致
const OUT_SPEC_NAMES = [
  'Φ12×9000', 'Φ12×12000', 'Φ14×9000', 'Φ14×12000',
  'Φ16×9000', 'Φ16×12000', 'Φ18×9000', 'Φ18×12000',
  'Φ20×9000', 'Φ20×12000', 'Φ22×12000', 'Φ25×9000', 'Φ25×12000',
  'Φ28×9000', 'Φ28×12000', 'Φ32×9000', 'Φ32×12000',
  '盘螺Φ6', '盘螺Φ8', '盘螺Φ10', '盘螺Φ12',
  '高线Φ6', '高线Φ8', '高线Φ10'
];
// 9 米、12 米都常备的直径(库里两种都有实货)；其余(仅 22)只有 12 米。
// Φ18、Φ25 于 2026-08 据建龙发货明细补入 9 米（原以为只有 12 米）。
const DUAL_LEN_DIAS = [12, 14, 16, 18, 20, 25, 28, 32];

// 取直径：优先 Φ 后紧跟的 1-2 位；否则剥掉 HRB400E/Q355B 这类牌号再取。
// 不这么做的话「HRB400E」里的 400 会被当成直径。
function diaFrom(s) {
  // normSpec 会把空格全删掉，「Φ22 12米」变成「Φ2212米」——这时直接取 Φ 后 1-2 位
  // 拿到的是定尺里的 12，而 12 恰好是合法直径，于是 Φ14/16/20/22/25/28/32 全被静默
  // 认成 Φ12（实测 31 例里错 18 例）。所以先认「Φ+直径+定尺(9|12)+米/M」这种粘连写法。
  let m = s.match(/Φ(\d{1,2})(?:9|12)(?:米|M)/i);
  if (m) return Number(m[1]);
  m = s.match(/Φ(\d{1,2})(?!\d)/);
  if (m) return Number(m[1]);
  const cleaned = s.replace(/[A-Z]+\d+[A-Z]?/g, '');
  // 清单不写 Φ 时（表头退到「品名/材质」列的情况）同样要先认粘连写法：
  // 「22 12米」归一成「2212米」，直接取 1-2 位会读到定尺 12，
  // 而 Φ12×12000 是合法 SKU，会被标成「已匹配」一路放行到库存，白名单也拦不住。
  m = cleaned.match(/(?:^|[^\d])(\d{1,2})(?:9|12)(?:米|M)/i);
  if (m) return Number(m[1]);
  m = cleaned.match(/(\d{1,2})(?!\d)/);
  return m ? Number(m[1]) : 0;
}

// 把一段规格文本匹配到系统规格；匹配不上返回 ''（让人在预览里手选）
function matchSpec(text) {
  const s = normSpec(text);
  if (!s) return '';
  const cat = catOf(text);
  const dia = diaFrom(s);
  const len = lenOf(s);
  if (cat === '盘螺') return [6, 8, 10, 12].indexOf(dia) >= 0 ? ('盘螺Φ' + dia) : '';
  // 高线原来在这里被一刀切掉（注释写「系统无高线在库规格」），
  // 而入库那条路（shipSpec）却会正常产出「高线Φ8」——于是高线进得来、出不去、
  // 永远取不到价，成为卡死的零金额库存。现在规格表和指导价目录都补齐了，放行。
  if (cat === '高线') return [6, 8, 10].indexOf(dia) >= 0 ? ('高线Φ' + dia) : '';
  if ([12, 14, 16, 18, 20, 22, 25, 28, 32].indexOf(dia) < 0) return '';
  const wants9 = (len === 9000) || /[×/\-]\s*9(?!\d)|9米|9M/i.test(s);
  const wants12 = (len === 12000) || /[×/\-]\s*12(?!\d)|12米|12M/i.test(s);
  if (DUAL_LEN_DIAS.indexOf(dia) >= 0) {
    // 这些直径 9 米、12 米都在库，必须看清定尺，拿不准绝不猜（红标交人工）——
    // 猜错会把 9 米货算进 12 米结存、库存长期对不上。清单写清 ×9000/×12000 即自动匹配。
    if (wants9) return 'Φ' + dia + '×9000';
    if (wants12) return 'Φ' + dia + '×12000';
    return '';
  }
  // 只有 12 米 SKU 的直径（18/22/25）：明确写 9 米则红标（系统无此 SKU），否则按 12 米
  if (wants9) return '';
  return 'Φ' + dia + '×12000';
}

// 前 10 行里找表头：既有「规格/品名」，又有「件数/重量」这类量的列
function findOutHeader(raw) {
  for (let r = 0; r < Math.min(raw.length, 10); r++) {
    const joined = (raw[r] || []).map(c => String(c || '')).join('');
    if (/规格|品名|型号|材质/.test(joined) && /(件|根|支|数量|重量|吨|净重)/.test(joined)) return r;
  }
  return -1;
}
function colIndex(H, keys) {
  // 外层必须扫关键词、内层扫列：反过来的话谁在左边谁先中——真实提货申请单表头是
  // 「序号|项目名称|项目地址|提货单位名称|品名|材质|规格|…」，找单号时「提货单位名称」
  // 含「提货单」先命中，ticketNo 就被填成客户公司全名；之后同一客户每次再导，
  // 单号查重都会报「已存在，可能已经导过了」，这条路彻底堵死。找客户时同理，
  // 「项目名称」含「项目」会抢在「提货单位名称」前面。
  for (const k of keys) {
    for (let i = 0; i < H.length; i++) {
      if (String(H[i] || '').indexOf(k) >= 0) return i;
    }
  }
  return -1;
}

// 出库清单里没有材质列。按品类给默认值：螺纹钢 HRB400E、盘螺/高线（光圆）HPB300。
function gradeOfSpec(spec) {
  const c = catOf(spec);
  return (c === '盘螺' || c === '高线') ? 'HPB300' : 'HRB400E';
}

function parseOutSheet(raw) {
  const hr = findOutHeader(raw);
  if (hr < 0) return { rows: [], reason: '没认出表头。表里得有「规格」列，加上「件数」或「重量」列。' };
  const H = (raw[hr] || []).map(c => String(c || ''));
  // 规格列优先精确「规格/规格型号/型号」，找不到再退化到「品名/材质/名称」——
  // 否则品名列排在规格列左边时会抢占，把整表规格读错。
  let specCol = colIndex(H, ['规格型号', '规格', '型号']);
  if (specCol < 0) specCol = colIndex(H, ['品名', '名称', '材质']);
  const ci = {
    spec: specCol,
    pieces: colIndex(H, ['件数', '根数', '支数', '件']),
    // 重量优先「重量/理论重量/净重/吨位」，不用裸「吨」——避免命中「单价(元/吨)」列
    weight: colIndex(H, ['理论重量', '重量', '净重', '吨位']),
    heat: colIndex(H, ['炉号', '炉批', '批号']),
    truck: colIndex(H, ['车牌', '车号']),
    // 关键词得写准，光调扫描顺序不管用：真实提货申请单的表头是
    // 「序号|项目名称|项目地址|提货单位名称|品名|材质|规格|…」——
    // 裸「提货单」会命中「提货单位名称」，单号就被填成客户公司全名，
    // 之后同一客户每次再导都撞单号查重、报「已经导过了」，路堵死；
    // 裸「项目」会让客户列取到「项目名称」。所以：客户认「提货单位/收货单位」这类
    // 完整词，「项目」放到最后兜底；单号一律要求带「号」或「通知单」。
    party: colIndex(H, ['提货单位', '收货单位', '购货单位', '客户', '往来', '项目名称', '工程']),
    date: colIndex(H, ['日期']),
    ticket: colIndex(H, ['提货单号', '通知单号', '发货单号', '销售单号', '订单号', '单号', '通知单'])
  };
  if (ci.spec < 0) return { rows: [], reason: '没找到「规格」列。' };
  const rows = [];
  for (let r = hr + 1; r < raw.length; r++) {
    const row = raw[r] || [];
    // 合计/小计/总计/共计行整行跳过（标签可能不在规格列），否则汇总吨数会被当成一车重复计入
    if (/合计|小计|总计|共计/.test(row.map(x => String(x || '')).join(''))) continue;
    const specText = String(row[ci.spec] || '').trim();
    if (!specText) continue;
    const weight = ci.weight >= 0 ? num(row[ci.weight]) : 0;
    const pieces = ci.pieces >= 0 ? Math.round(num(row[ci.pieces])) : 0;
    if (!(weight > 0) && !(pieces > 0)) continue;
    const matched = matchSpec(specText);
    rows.push({
      raw: specText,
      spec: matched || specText,
      matched: !!matched,
      pieces: pieces,
      weight: Number(weight.toFixed(3)),
      heat: ci.heat >= 0 ? String(row[ci.heat] || '').trim() : '',
      truck: ci.truck >= 0 ? normTruck(row[ci.truck]) : '',
      party: ci.party >= 0 ? String(row[ci.party] || '').trim() : '',
      date: ci.date >= 0 ? toYMD(row[ci.date]) : '',
      ticket: ci.ticket >= 0 ? String(row[ci.ticket] || '').trim() : ''
    });
  }
  return { rows: rows };
}

// 从一堆文本块（Excel 单元格或 OCR 文字）里抽出钢筋规格：Φ14×12000 / Φ25×9000 / Φ12（盘螺）
function reqSpecTokens(texts) {
  const out = [];
  const seen = {};
  (texts || []).forEach(t => {
    const str = String(t || '');
    // 定尺分隔符除 ×x* 外也认 - 和 /（「Φ20-9000」「Φ20/9000」），和库存端 lenOf 对齐，
    // 否则清单用连字符写 9 米时定尺读成 0、明明有货却报「无货」。Φ 前缀已锚定，杂散 -NNNN 不会误入。
    // 字符类要跟 normSpec 那份对齐：漏了西里尔小写 ф，写成「高线ф8」的行会**静默消失**
    // —— 不报「认不出」，直接不出现在结果里，人以为没这一档。乘号同理补上西里尔 х。
    const re = /[ΦФφф⌀∅]\s*(\d+(?:\.\d+)?)(?:\s*[×xXхХ*/\-]\s*(\d{3,6}))?/g;
    let m;
    while ((m = re.exec(str))) {
      const dia = Number(m[1]);
      if (!(dia >= 4 && dia <= 60)) continue;         // 钢筋直径范围，滤掉电话/单号里的杂数
      const len = m[2] ? Number(m[2]) : 0;
      let cat = '螺纹钢';
      if (/盘螺/.test(str)) cat = '盘螺';
      else if (/高线|光圆|HPB/i.test(str)) cat = '高线';
      const key = cat + '|' + dia + '|' + len;
      if (seen[key]) continue; seen[key] = true;
      const label = 'Φ' + dia + (len ? ('×' + len) : '') + (cat !== '螺纹钢' ? ('（' + cat + '）') : '');
      out.push({ label: label, dia: dia, len: len, cat: cat });
    }
  });
  return out;
}

// 当前结存（实物账面：入库 − 出库，不扣占用——锁着的货仍在库里，A1 ③ 审核定）。
// 2026-10-03 A1 ③（审核定）：
//   ① 规格先过共享规格键 specKey（shared/speckey.js 镜像，同 api/ai stockagg）——「Φ25×9米」「Ф25х9000」都归成「Φ25×9000」；
//      原来 normSpec 不认「米」，lenOf 读成定尺 0，清单写 9 米的明明有货报无货。品类 / 直径 / 定尺从规格键上取，桶仍按 品类|直径|定尺（查表方式不变）。
//   ② 读加上限：按 _id 游标每页 1000，读到 STOCK_READ_MAX 条还有就照实抛 tooMany（调用方回失败，不给半截结存）；
//      原来 skip 翻页没有上限，量大超时，翻页中途有人写单还会页界错位。
const STOCK_READ_MAX = 20000;
// 问452 第 7 条（用户 11-02「各自的库存各自的账」）：owner 不传＝库房全部（库管，照问452 第 6 条「库管用的一个」）；''＝只算自营（stockOwner 为空）；单位全称＝只算那家寄存
async function stockBySpec(owner) {
  const stockToday = require('./bjday.js').bjDay(Date.now());
  const all = [];
  let last = '';
  while (true) {
    // 2026-10-10 用户令「未来单不算在库」：只计业务日 ≤ 今天北京日的单（没有日期的照旧算）
    const w = { voided: _.neq(true), mode: _.in(['in', 'out']) };
    if (last) w._id = _.gt(last);
    const r = await db.collection('orders').where(_.and([w, _.or([{ date: _.lte(stockToday) }, { date: _.exists(false) }, { date: _.in(['', null]) }])])).orderBy('_id', 'asc').limit(1000).get();
    const d = r.data || [];
    all.push.apply(all, d);
    if (all.length > STOCK_READ_MAX) { const e = new Error('单据超过 ' + STOCK_READ_MAX + ' 条，没读全'); e.tooMany = true; throw e; }
    if (d.length < 1000) break;
    last = String(d[d.length - 1]._id);
  }
  const map = {};
  all.forEach(o => {
    if (owner !== undefined && String(o.stockOwner || '') !== owner) return;   // 问452：三本账不相加
    const sign = o.mode === 'in' ? 1 : -1;
    (o.items || []).forEach(it => {
      const s = specKey(it.spec);
      if (!s) return;
      const key = catOf(s) + '|' + diaOf(s) + '|' + lenOf(s);
      if (!map[key]) map[key] = { cat: catOf(s), dia: diaOf(s), len: lenOf(s), spec: it.spec, weight: 0 };
      map[key].weight += sign * Number(it.weight || 0);
    });
  });
  return map;
}

// ==================== 发票包对账（只读，不写库） ====================
// 钢厂结算后发来 zip：内含 发票移交单.xlsx(票面级) + 开票数据.xlsx(规格明细级) + 若干发票PDF。
// 这里只做三方勾稽（发票内部自洽 + 发票↔我方已结算记录逐规格对平），绝不改任何单据。
// 含税金额列：indexOf('含税金额') 会误命中「不含税金额」，必须排除
function colIncTax(H) {
  for (let i = 0; i < H.length; i++) {
    const h = String(H[i] || '');
    if (h.indexOf('含税金额') >= 0 && h.indexOf('不含税') < 0) return i;
  }
  return -1;
}
// 发票侧规格键：与结算 rowSpecKey 同构（品类|直径|定尺）。product 传开票项目名帮助判品类
function invSpecKey(product, spec) {
  const s = normSpec(spec);
  return catOf(String(product || '') + '|' + String(spec || '')) + '|' + diaOf(s) + '|' + lenOf(s);
}
function sheetRaw1(ws) {
  const raw = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
  // 问894-4：数电票号 20 位超过 2^53，数值格读出来已失真；改取单元格显示文本，取不到完整数字就留原值，由解析处点名停下
  const ref = ws && ws['!ref'];
  if (ref) {
    const rg = XLSX.utils.decode_range(ref);
    Object.keys(ws).forEach(a => {
      if (a[0] === '!') return;
      const cell = ws[a];
      if (!cell || cell.t !== 'n' || !(Math.abs(cell.v) >= 1e15)) return;
      const rc = XLSX.utils.decode_cell(a), row = raw[rc.r - rg.s.r];
      if (!row) return;
      const w = String(cell.w === null || cell.w === undefined ? '' : cell.w).replace(/\s/g, '');
      row[rc.c - rg.s.c] = /^\d+$/.test(w) ? w : (w || cell.v.toExponential());   // 显示成科学计数就原样留着，由解析处点名停下
    });
  }
  return raw;
}
// 票号格像数字（长串数字、带 e+ 的科学计数）却不是完整整数串：数值格读失真，不当「不是发票行」悄悄丢掉
function bigNoText(v) { if (typeof v === 'number' && !Number.isSafeInteger(v)) return true; const t = String(v === null || v === undefined ? '' : v).trim(); return /^\d[\d.eE+\-]{5,}$/.test(t) && !/^\d+$/.test(t); }
// 认表：明细表(开票数据) vs 移交单
function classifyInvSheet(raw) {
  const head = raw.slice(0, 6).map(r => (r || []).join('|')).join('|');
  if (head.indexOf('开票项目名称') >= 0 || head.indexOf('规格型号') >= 0 || head.indexOf('价税合计') >= 0) return 'lines';
  if (head.indexOf('交接发票登记表') >= 0 || (head.indexOf('发票号码') >= 0 && head.indexOf('含税金额') >= 0)) return 'handover';
  if (head.indexOf('发票号码') >= 0) return 'lines';
  return '';
}
// 移交单：每行一张发票（票面级），末尾一行合计
// 问894：金额／税额格子空着或认不出记 null（不记 0）；票号读失真直接停下点名
function parseHandover(raw) {
  let hr = -1;
  for (let i = 0; i < Math.min(raw.length, 10); i++) {
    const j = (raw[i] || []).join('|');
    if (j.indexOf('发票号码') >= 0 && j.indexOf('含税金额') >= 0) { hr = i; break; }
  }
  if (hr < 0) return { invoices: [], total: null };
  const H = (raw[hr] || []).map(x => String(x || ''));
  const cNo = colIndex(H, ['发票号码']), cDate = colIndex(H, ['开票日期']), cSeller = colIndex(H, ['开票方名称', '销售方']);
  const cNoTax = colIndex(H, ['不含税金额']), cTax = colIndex(H, ['税额']), cInc = colIncTax(H);
  const cRate = colIndex(H, ['税率']), cRemark = colIndex(H, ['备注']), cPeriod = colIndex(H, ['结算日期', '结算日']);
  const at = (r, c) => (c < 0 ? null : numOrNull(r[c]));
  const invoices = []; let total = null;
  for (let i = hr + 1; i < raw.length; i++) {
    const r = raw[i] || [];
    const joined = r.join('|');
    const no = String(r[cNo] || '').trim();
    if (bigNoText(no) || bigNoText(r[cNo])) throw new Error('移交单第 ' + (i + 1) + ' 行发票号码「' + no + '」被读成科学计数或被截断，请把该列设成文本后重新导出');
    if (joined.indexOf('合计') >= 0 && !/^\d{6,}$/.test(no)) { total = { noTax: at(r, cNoTax), tax: at(r, cTax), inc: at(r, cInc) }; continue; }
    if (!/^\d{6,}$/.test(no)) continue;
    invoices.push({
      no: no, date: toYMD(r[cDate]), seller: String(r[cSeller] || '').trim(),
      noTax: at(r, cNoTax), tax: at(r, cTax), inc: at(r, cInc), rate: at(r, cRate),
      subject: String(r[cRemark] || '').trim(), period: String(r[cPeriod] || '').trim(), srcRow: i + 1
    });
  }
  return { invoices: invoices, total: total };
}
// 问888：票头金额／税额格子空着记 null，不记 0；问894：认不出的文字同样记 null
function blankNum(r, c) { if (c < 0) return null; return numOrNull(r[c]); }
// 开票数据：每张票一行票头(有发票号码)，下接若干明细行(有规格型号，发票号空)
// opts.sale：销项发票导入走宽松（缺的数当 0，沿用旧行为）；采购对账一律严格——必需列缺了、必需格空着，点名列、行、票号后停下
function parseInvLines(raw, opts) {
  const lenient = !!(opts && opts.sale);
  let hr = 0;
  for (let i = 0; i < Math.min(raw.length, 10); i++) {
    const j = (raw[i] || []).join('|');
    if (j.indexOf('规格型号') >= 0 && (j.indexOf('数量') >= 0 || j.indexOf('金额') >= 0)) { hr = i; break; }
  }
  const H = (raw[hr] || []).map(x => String(x || ''));
  const cNo = colIndex(H, ['发票号码']), cInc = colIndex(H, ['价税合计']), cAmt = colIndex(H, ['金额合计']), cTaxSum = colIndex(H, ['税额合计']);
  const cItem = colIndex(H, ['开票项目名称']), cSpec = colIndex(H, ['规格型号']), cQty = colIndex(H, ['数量']);
  if (cSpec < 0) return { invMeta: {}, lines: [] };
  // 「金额」「税额」表头各出现两次(合计列+明细列)，明细取最后一个、且不是「…合计」的列
  function lastCol(key) { let idx = -1; for (let i = 0; i < H.length; i++) if (String(H[i] || '').indexOf(key) >= 0 && String(H[i] || '').indexOf('合计') < 0) idx = i; return idx; }
  const cLineAmt = lastCol('金额'), cLineTax = lastCol('税额'), cLineRate = lastCol('税率');
  if (!lenient) {
    [['发票号码', cNo], ['数量', cQty], ['价税合计', cInc], ['明细金额', cLineAmt], ['明细税额', cLineTax]].forEach(p => {
      if (p[1] < 0) throw new Error('开票明细表缺少「' + p[0] + '」列，无法对账，请补全后重新上传');
    });
  }
  const need = (v, col, no, row) => {
    if (lenient) return num(v);
    const n = numOrNull(v);
    if (n === null) throw new Error('发票 ' + (no || '（无票号）') + ' 开票明细第 ' + row + ' 行「' + col + '」是空的或不是数字，无法对账');
    return n;
  };
  const invMeta = {}; const lines = []; let cur = null;
  for (let i = hr + 1; i < raw.length; i++) {
    const r = raw[i] || [];
    const no = String(r[cNo] || '').trim();
    if (bigNoText(no) || bigNoText(r[cNo])) throw new Error('开票明细第 ' + (i + 1) + ' 行发票号码「' + no + '」被读成科学计数或被截断，请把该列设成文本后重新导出');
    const spec = r[cSpec];
    const hasSpec = spec !== '' && spec !== null && spec !== undefined;
    if (/^\d{6,}$/.test(no)) {
      cur = no;
      if (hasSpec) {
        // 问905：数电「已开票明细」每行都带发票号和规格，价税合计是该行的、不是整票的：同号再现按行累加（整数分）；票头金额／税额留 null 由票头表／移交单／明细合计补
        const q = invMeta[no] || (invMeta[no] = { inc: 0, amt: null, tax: null, incC: 0 });
        const v = numOrNull(r[cInc]);   // 问894：销项也一样，价税合计空着记 null，不按 0
        if (v === null) q.inc = null;
        else if (q.inc !== null) { q.incC += CENTS.toCents(v); q.inc = CENTS.yuanOf(q.incC); }
      } else {
        // 数电票导出的明细表没有「金额合计／税额合计」列时，记 null，由 parseInvoiceZip 用票头表／移交单／明细合计补
        invMeta[no] = { inc: numOrNull(r[cInc]), amt: blankNum(r, cAmt), tax: blankNum(r, cTaxSum) };
      }
    }
    if (hasSpec) {
      lines.push({
        invoiceNo: cur, srcRow: i + 1, item: String(r[cItem] || '').trim(), spec: String(spec).trim(),   // srcRow：原表第几行（问088 L421）
        qty: need(r[cQty], '数量', cur, i + 1), amtNoTax: need(r[cLineAmt], '金额', cur, i + 1), tax: need(r[cLineTax], '税额', cur, i + 1),
        rate: cLineRate < 0 ? null : numOrNull(r[cLineRate])
      });
    }
  }
  return { invMeta: invMeta, lines: lines };
}
// 数电票导出的「已开票」票头表：每张票一行，有 发票号码／金额／税额／价税合计，没有规格型号。返回 发票号→{amt,tax,inc}（认不出的记 null）
function parseInvHead(raw) {
  let hr = -1;
  for (let i = 0; i < Math.min(raw.length, 10); i++) {
    const j = (raw[i] || []).join('|');
    if (j.indexOf('发票号码') >= 0 && j.indexOf('价税合计') >= 0 && j.indexOf('规格型号') < 0) { hr = i; break; }
  }
  const out = {};
  if (hr < 0) return out;
  const H = (raw[hr] || []).map(x => String(x || ''));
  const cNo = colIndex(H, ['发票号码']), cInc = colIndex(H, ['价税合计']);
  const cAmt = H.indexOf('金额'), cTax = H.indexOf('税额');
  if (cNo < 0 || cInc < 0 || cAmt < 0 || cTax < 0) return out;
  for (let i = hr + 1; i < raw.length; i++) {
    const r = raw[i] || [];
    const no = String(r[cNo] || '').trim();
    if (bigNoText(no) || bigNoText(r[cNo])) throw new Error('票头表第 ' + (i + 1) + ' 行发票号码「' + no + '」被读成科学计数或被截断，请把该列设成文本后重新导出');
    if (/^\d{6,}$/.test(no)) out[no] = { inc: numOrNull(r[cInc]), amt: numOrNull(r[cAmt]), tax: numOrNull(r[cTax]) };
  }
  return out;
}
function parseInvoiceZip(buf, opts) {
  const zip = new AdmZip(buf);
  const entries = zip.getEntries().filter(e => !e.isDirectory);
  const xls = entries.filter(e => /\.xlsx$/i.test(e.entryName));
  const pdfs = entries.filter(e => /\.pdf$/i.test(e.entryName));
  // 一个 xlsx 可能有多个工作表——移交单文件常把历史多批各存一个 sheet。遍历每个 xlsx 的每个 sheet，
  // 移交单收成候选集，最后选发票号与开票数据对得上的那一批。问894：开票明细也不再只取第一张，全部合并；同一张票在两张明细表重复就停下。
  const handovers = [];
  const headMeta = {};
  let linesData = null;
  const addLines = d => {
    if (!d.lines.length) return;
    if (!linesData) { linesData = { invMeta: {}, lines: [] }; }
    Object.keys(d.invMeta).forEach(no => {
      if (linesData.invMeta[no]) throw new Error('发票 ' + no + ' 在多张开票明细表里重复出现，不能合并对账，请确认包内只留一份');
      linesData.invMeta[no] = d.invMeta[no];
    });
    linesData.lines = linesData.lines.concat(d.lines);
  };
  for (const e of xls) {
    let wb;
    try { wb = XLSX.read(e.getData(), { type: 'buffer' }); } catch (err) { continue; }
    for (const sn of (wb.SheetNames || [])) {
      let raw;
      try { raw = sheetRaw1(wb.Sheets[sn]); } catch (err) { continue; }
      const kind = classifyInvSheet(raw);
      if (kind === 'lines') {
        addLines(parseInvLines(raw, opts));
        Object.assign(headMeta, parseInvHead(raw));
      } else if (kind === 'handover') {
        const h = parseHandover(raw); if (h.invoices.length) handovers.push(h);
      } else {
        // 认不出：两种都试一下，哪种解出东西算哪种
        const h = parseHandover(raw);
        if (h.invoices.length) { handovers.push(h); continue; }
        addLines(parseInvLines(raw, opts));
      }
    }
  }
  // 选移交单：与开票数据发票号交集最多的那个 sheet（对不上的历史批次自动丢掉）
  let handover = null;
  if (handovers.length === 1) handover = handovers[0];
  else if (handovers.length > 1) {
    const lineNos = {};
    if (linesData) Object.keys(linesData.invMeta || {}).forEach(no => { lineNos[String(no)] = true; });
    let best = null, bestHit = -1;
    handovers.forEach(h => {
      const hit = h.invoices.filter(iv => lineNos[String(iv.no)]).length;
      if (hit > bestHit) { bestHit = hit; best = h; }
    });
    handover = best || handovers[0];
  }
  // 票头金额／税额补进 invMeta（问888）：票头自带的、「已开票」票头表的、移交单同号行的、该票明细行合计，
  // 哪一份「不含税＋税额＝含税」按整数分一分不差用哪一份（问894：去掉 0.02 容差和「取第一个候选」的兜底）；补不上的记进 unknown.meta，由调用方停下点名
  const unknown = { meta: [], handover: [] };
  if (linesData) {
    const hv = {}; ((handover && handover.invoices) || []).forEach(v => { hv[String(v.no)] = v; });
    const lsum = {}; linesData.lines.forEach(l => { const x = lsum[l.invoiceNo] || (lsum[l.invoiceNo] = { amtC: 0, taxC: 0 }); x.amtC += CENTS.toCents(l.amtNoTax) || 0; x.taxC += CENTS.toCents(l.tax) || 0; });
    const fits = (amt, tax, inc) => { const a = CENTS.toCents(amt), t = CENTS.toCents(tax), c = CENTS.toCents(inc); return a !== null && t !== null && c !== null && a + t === c; };
    Object.keys(linesData.invMeta).forEach(no => {
      const m = linesData.invMeta[no];
      delete m.incC;
      // 问906：每个数都记来源（head＝「已开票」票头表／lines＝开票明细（票头列或行合计）／handover＝移交单），取不到的保持 null，由对账报「缺哪张票哪一列」，不兜底、不当 0
      m.src = (m.amt === null || m.amt === undefined || m.tax === null || m.tax === undefined) ? null : 'lines';
      if (m.inc !== null && !fits(m.amt, m.tax, m.inc)) {
        const h = headMeta[no], v = hv[no], l = lsum[no];
        const cands = [];
        if (h) cands.push({ amt: h.amt, tax: h.tax, src: 'head' });
        if (v) cands.push({ amt: v.noTax, tax: v.tax, src: 'handover' });
        if (l) cands.push({ amt: CENTS.yuanOf(l.amtC), tax: CENTS.yuanOf(l.taxC), src: 'lines' });
        const hit = cands.find(c => fits(c.amt, c.tax, m.inc));
        if (hit) { m.amt = hit.amt; m.tax = hit.tax; m.src = hit.src; }
      }
      const miss = [];
      if (m.inc === null) miss.push('价税合计');
      if (m.amt === null || m.amt === undefined) miss.push('不含税金额');
      if (m.tax === null || m.tax === undefined) miss.push('税额');
      if (miss.length) unknown.meta.push({ no: no, miss: miss });
    });
  }
  ((handover && handover.invoices) || []).forEach(v => { if (v.inc === null) unknown.handover.push({ no: v.no, miss: ['含税金额'] }); });
  return { handover: handover, linesData: linesData, pdfCount: pdfs.length, unknown: unknown };
}
// 问894-7：取不到的数就停，点名缺哪列、哪张票；不当 0 比，不加兜底来源
function unknownMsg(pkg) {
  const u = (pkg && pkg.unknown) || { meta: [], handover: [] };
  const one = x => '发票 ' + x.no + ' 缺「' + x.miss.join('、') + '」';
  const all = u.meta.map(one).concat(u.handover.map(x => '移交单' + one(x)));
  if (!all.length) return '';
  return '有数取不到，已停止，不按 0 比对：' + all.slice(0, 8).join('；') + (all.length > 8 ? '……共 ' + all.length + ' 处' : '') + '。请补全发票表后重新上传。';
}
// 问894-3：一个包里各张票的结算区间可能不同——取并集（最早起日～最晚止日）；年份取各自票的开票年，区间月份晚于开票月且没写年就算上一年。
// 有一张区间非空却认不出就返回 null，调用方停下点名
function pkgPeriod(pkg) {
  const invs = (pkg && pkg.handover && pkg.handover.invoices) || [];
  let start = '', end = '', bad = '';
  const list = [];
  invs.forEach(iv => {
    const str = String(iv.period || '').trim();
    if (!str) return;
    const y = Number(String(iv.date || '').slice(0, 4)) || new Date().getFullYear();
    const m = Number(String(iv.date || '').slice(5, 7)) || 0;
    let p = parsePeriod(str, y);
    if (p && m && !/\d{4}/.test(str) && Number(p.start.slice(5, 7)) > m) p = parsePeriod(str, y - 1);
    if (!p) { bad = bad || (iv.no + '「' + str + '」'); return; }
    if (!start || p.start < start) start = p.start;
    if (!end || p.end > end) end = p.end;
    if (list.indexOf(p.start + '~' + p.end) < 0) list.push(p.start + '~' + p.end);
  });
  if (bad) return { bad: bad };
  if (!start) return null;
  return { start: start, end: end, periods: list, multi: list.length > 1 };
}
// 移交单结算区间 "8.10-8.16" → [起,止] YMD；年份取自发票开票日期
function parsePeriod(periodStr, year) {
  const s = String(periodStr || '').replace(/\s/g, '').replace(/[—–―−~～至到]/g, '-');
  if (!s) return null;
  // 兼容 "8.10-8.16"、"2026.8.10-2026.8.16"、以及单日 "8.16"（起止同一天）
  let a, b;
  const parts = s.split('-');
  const one = t => { const p = t.split(/[.\/]/).map(Number); if (p.length === 3) return { y: p[0], mo: p[1], d: p[2] }; if (p.length === 2) return { y: year, mo: p[0], d: p[1] }; return null; };
  a = one(parts[0]); b = parts[1] ? one(parts[1]) : a;
  if (!a || !b) return null;
  const fmt = o => o.y + '-' + pad(o.mo) + '-' + pad(o.d);
  // 跨年那一周（如「12.28-1.3」）两端套的是同一个年份，解出来 end 比 start 还早，
  // 区间查询直接查空，发票核销报「这批发货日区间内没有已结算的采购记录」，
  // 每年年底必踩一次，而且提示把人往完全错误的方向引。
  if (fmt(b) < fmt(a) && !parts[1].match(/^\d{4}[.\/]/)) b = { y: b.y + 1, mo: b.mo, d: b.d };
  return { start: fmt(a), end: fmt(b) };
}
// 结算侧聚合：这批发货日区间内、已结算的采购(入库/直发)明细，按规格键汇总
// 问894-8：累加用整数（毫吨、分），不再累加浮点元；同时仍给出 qty／inc／tax（吨、元）供旧调用方读
// 问894 条14：按开票方分开比，已盖别批票号的行不进下一包合计。opt={parties:[开票方], ownNos:[本包票号], pkgId}；不传 opt 行为同旧
const partyNorm = v => String(v || '').replace(/[\s()（）]/g, '');
function aggOptOf(pkg) {
  const inv = (pkg && pkg.handover && pkg.handover.invoices) || [];
  const nos = Array.from(new Set(Object.keys((pkg && pkg.linesData && pkg.linesData.invMeta) || {}).concat(inv.map(v => String(v.no)))));
  return { parties: Array.from(new Set(inv.map(v => partyNorm(v.seller)).filter(Boolean))), ownNos: nos, pkgId: buildKeyInvoiceMap(pkg).pkgId };
}
function aggSkipOrder(o, opt) { return !!(opt && opt.parties && opt.parties.length && partyNorm(o.party) && opt.parties.indexOf(partyNorm(o.party)) < 0); }
function aggSkipItem(it, opt) { return !!(opt && it.invoiced === true && (it.invoiceNo || it.invoiceBatch) && !((opt.ownNos || []).indexOf(String(it.invoiceNo || '')) >= 0 || (it.invoiceBatch && it.invoiceBatch === opt.pkgId))); }
async function settleAggInPeriod(start, end, scope, opt) {
  let all = [], skip = 0;
  for (;;) {
    const q = await db.collection('orders')
      .where({ voided: _.neq(true), date: _.and(_.gte(start), _.lte(end)) })
      .orderBy('_id', 'asc').skip(skip).limit(1000).get();
    all = all.concat(q.data || []);
    if (!q.data || q.data.length < 1000) break;
    skip += 1000;
  }
  const agg = {};
  let unsettledM = 0;
  const M = v => CENTS.toMilli(v) || 0, C = v => CENTS.toCents(v) || 0;
  all.forEach(o => {
    if (o.mode === 'out') return;                    // 出库是对外销售，不参与采购发票核销
    if (!docInScope(o, scope)) return;               // 问358：内部寄存货不核进项发票；问524：集采只核本单位寄存单
    if (aggSkipOrder(o, opt)) return;   // 条14：别家开票方的货不进本包
    (o.items || []).forEach(it => {
      if (aggSkipItem(it, opt)) return;   // 条14：已盖别批票号，不进下一包合计
      if (it.settled !== true) { unsettledM += M(it.weight); return; }
      const k = itemSpecKey(it);
      const a = agg[k] || (agg[k] = { spec: it.spec, qtyM: 0, incC: 0, taxC: 0, qty: 0, inc: 0, tax: 0 });
      const qm = M(it.settleQty || it.weight), ic = C(it.costAmount);
      a.qtyM += qm; a.incC += ic; a.taxC += C(it.tax);
      a.qty = a.qtyM / 1000; a.inc = CENTS.yuanOf(a.incC); a.tax = CENTS.yuanOf(a.taxC);
      if (!a.refs) a.refs = [];
      if (a.refs.length < 20) a.refs.push({ ticketNo: String(o.ticketNo || ''), code: String(o.code || ''), srcRow: Number.isInteger(it.srcRow) ? it.srcRow : null, qty: Number(it.settleQty || it.weight || 0), inc: Number(it.costAmount || 0) });   // 问088 L421：差异成对引原文用
    });
  });
  return { agg: agg, unsettled: unsettledM / 1000 };
}
// 对账容差写成整数常量：批次含税 0.02 元、逐规格含税与税额 0.10 元（同规格跨多张发货单，两边舍入聚合会差几分，非真差异）、数量 0.001 吨
const INVTOL = { batchC: 2, specC: 10, qtyM: 1 };
function reconcileInvoice(pkg, settleAgg) {
  const C = v => CENTS.toCents(v) || 0, M = v => CENTS.toMilli(v) || 0, Y = CENTS.yuanOf;
  const linesData = pkg.linesData || { lines: [], invMeta: {} };
  const handover = pkg.handover || { invoices: [], total: null };
  const invAgg = {}, lineSum = {};
  linesData.lines.forEach(l => {
    const k = invSpecKey(l.item, l.spec);
    const a = invAgg[k] || (invAgg[k] = { spec: l.spec, qtyM: 0, incC: 0, taxC: 0, refs: [] });
    const ac = C(l.amtNoTax), tc = C(l.tax);
    a.qtyM += M(l.qty); a.incC += ac + tc; a.taxC += tc;
    a.refs.push({ no: l.invoiceNo, srcRow: Number.isInteger(l.srcRow) ? l.srcRow : null, qty: M(l.qty) / 1000, inc: Y(ac + tc) });
    const x = lineSum[l.invoiceNo] || (lineSum[l.invoiceNo] = { amtC: 0, taxC: 0 }); x.amtC += ac; x.taxC += tc;
  });
  // 发票内部自洽：逐张票比，零容差，差额不互相抵消（问894-5）
  const badInvoices = []; let gAmtC = 0, gTaxC = 0, mAmtC = 0, mTaxC = 0, mIncC = 0;
  Object.keys(linesData.invMeta).forEach(no => {
    const m = linesData.invMeta[no], ls = lineSum[no] || { amtC: 0, taxC: 0 };
    const a = CENTS.toCents(m.amt), t = CENTS.toCents(m.tax), c = CENTS.toCents(m.inc);
    if (a === null || t === null || c === null) { badInvoices.push({ no: no, kind: '票头缺数', gap: null }); return; }
    mAmtC += a; mTaxC += t; mIncC += c;
    if (a + t !== c) badInvoices.push({ no: no, kind: '不含税加税额不等于价税合计', gap: Y(a + t - c) });
    if (ls.amtC !== a) { badInvoices.push({ no: no, kind: '明细金额合计与票头不符', gap: Y(ls.amtC - a) }); gAmtC += Math.abs(ls.amtC - a); }
    if (ls.taxC !== t) { badInvoices.push({ no: no, kind: '明细税额合计与票头不符', gap: Y(ls.taxC - t) }); gTaxC += Math.abs(ls.taxC - t); }
  });
  Object.keys(lineSum).forEach(no => { if (!linesData.invMeta[no]) badInvoices.push({ no: no === 'null' ? '（无票号）' : no, kind: '明细行找不到票头', gap: Y(lineSum[no].amtC + lineSum[no].taxC) }); });   // 明细行没挂到任何票头，不能静默不算
  // 票头对移交单：含税、不含税、税额分三个字段各报各的（问894-6）；移交单没填的（null）不比
  const hv = handover.invoices || [];
  const tot = handover.total;
  let hoIncC;
  if (tot && CENTS.toCents(tot.inc) !== null) hoIncC = CENTS.toCents(tot.inc);
  else { hoIncC = 0; hv.forEach(v => { hoIncC += C(v.inc); }); }
  const hoIncGap = Y(mIncC - hoIncC);
  const sumF = f => { let n = 0, s = 0; hv.forEach(v => { const c = CENTS.toCents(v[f]); if (c !== null) { n++; s += c; } }); return { n: n, s: s }; };
  const sn = sumF('noTax'), sx = sumF('tax');
  const hoNoTaxGap = sn.n === hv.length && sn.s > 0 ? Y(mAmtC - sn.s) : null;
  const hoTaxGap = sx.n === hv.length && sx.s > 0 ? Y(mTaxC - sx.s) : null;
  const handoverDiffs = [];
  hv.forEach(v => {
    const m = linesData.invMeta[v.no]; if (!m) return;
    const d = { no: v.no };
    const cmp = (key, a, b) => { const x = CENTS.toCents(a), y = CENTS.toCents(b); if (x !== null && y !== null && x !== y) d[key] = Y(x - y); };
    cmp('inc', m.inc, v.inc);
    if (hoNoTaxGap !== null) cmp('noTax', m.amt, v.noTax);
    if (hoTaxGap !== null) cmp('tax', m.tax, v.tax);
    if (d.inc !== undefined || d.noTax !== undefined || d.tax !== undefined) handoverDiffs.push(d);
  });
  let hoGap = 0;
  if (hoIncGap !== 0) hoGap = hoIncGap;
  else if (hoNoTaxGap) hoGap = hoNoTaxGap;
  else if (hoTaxGap) hoGap = hoTaxGap;
  else if (handoverDiffs.length) { const d = handoverDiffs[0]; hoGap = d.inc || d.noTax || d.tax || 0; }
  // 问906：取不到的数逐票逐列点名（有就不核销）；每张票的不含税／税额取自哪份表（head／lines／handover）
  const nul = x => CENTS.toCents(x) === null;
  const missing = [], sources = {};
  Object.keys(linesData.invMeta).sort().forEach(no => {
    const m = linesData.invMeta[no];
    if (nul(m.inc)) missing.push({ invoiceNo: no, column: '价税合计' });
    if (nul(m.amt)) missing.push({ invoiceNo: no, column: '不含税金额' });
    if (nul(m.tax)) missing.push({ invoiceNo: no, column: '税额' });
    sources[no] = m.src || null;
  });
  hv.forEach(v => { if (nul(v.inc)) missing.push({ invoiceNo: String(v.no), column: '移交单含税金额' }); });
  // 问906：票头对移交单三项差拆开报（不被互相抵消）；移交单没填的那项记 0、不比（是否对平由上面逐票零容差定）
  const hoGapObj = { inc: hoIncGap, noTax: hoNoTaxGap === null ? 0 : hoNoTaxGap, tax: hoTaxGap === null ? 0 : hoTaxGap };
  // 两张表发票号集合一致性：抓「移交单和开票数据不是同一批」这种拼错文件的情况
  const noHandover = hv.map(v => v.no).sort().join(',');
  const noLines = Object.keys(linesData.invMeta).sort().join(',');
  const invoiceNoMatch = noHandover.length > 0 && noHandover === noLines;
  // 逐规格（整数分、毫吨）
  const keys = Array.from(new Set(Object.keys(invAgg).concat(Object.keys(settleAgg)))).sort();
  let okDriftC = 0;
  const rows = keys.map(k => {
    const iv = invAgg[k] || { spec: '', qtyM: 0, incC: 0, taxC: 0 };
    const st = settleAgg[k] || { spec: '' };
    const sv = { spec: st.spec, qtyM: st.qtyM !== undefined ? st.qtyM : M(st.qty), incC: st.incC !== undefined ? st.incC : C(st.inc), taxC: st.taxC !== undefined ? st.taxC : C(st.tax) };
    const dQtyM = iv.qtyM - sv.qtyM, dIncC = iv.incC - sv.incC, dTaxC = iv.taxC - sv.taxC;
    let status = 'ok';
    if (!invAgg[k]) status = 'settleOnly';
    else if (!settleAgg[k]) status = 'invoiceOnly';
    else if (Math.abs(dQtyM) >= INVTOL.qtyM || Math.abs(dIncC) >= INVTOL.specC) status = 'diff';
    // 税额：账上没税额（0）而发票有税 = 账上未记，标「未知」不拦；两边都有税才比，差 ≥0.10 元算差异
    let taxState = 'ok';
    if (status === 'ok' || status === 'diff') {
      if (sv.taxC === 0 && iv.taxC > 0) taxState = 'unknown';   // 条9：账上无税额，单列提醒，不算对平
      else if (Math.abs(dTaxC) >= INVTOL.specC) taxState = 'diff';   // 条9：税额不符只记不拦，不改行状态、不挡核销
    } else taxState = 'na';
    if (status === 'ok') okDriftC += dIncC;
    return {
      key: k, spec: iv.spec || sv.spec,
      invQty: iv.qtyM / 1000, stQty: sv.qtyM / 1000, dQty: dQtyM / 1000,
      invInc: Y(iv.incC), stInc: Y(sv.incC), dInc: Y(dIncC),
      invTax: Y(iv.taxC), stTax: Y(sv.taxC), dTax: Y(dTaxC), taxState: taxState,
      status: status,
      pairs: status === 'diff' ? require('./pairs.js').make(iv.refs, st.refs) : []   // 问088 L421：发票行与发货表行成对，带原表行号
    };
  });
  const invTotC = Object.keys(invAgg).reduce((s, k) => s + invAgg[k].incC, 0);
  const stTotC = Object.keys(settleAgg).reduce((s, k) => { const a = settleAgg[k]; return s + (a.incC !== undefined ? a.incC : C(a.inc)); }, 0);
  const diffCount = rows.filter(r => r.status !== 'ok').length;
  const okCount = rows.filter(r => r.status === 'ok').length;
  // 条9：税额核对汇总。matched＝两边都有税且在容差内；unknown＝账上无税额（不算对平）；diff＝税额不符（只记）
  const taxSum = { matched: rows.filter(r => r.taxState === 'ok').length, unknown: rows.filter(r => r.taxState === 'unknown').length, diff: rows.filter(r => r.taxState === 'diff').length,
    unknownSpecs: rows.filter(r => r.taxState === 'unknown').map(r => r.spec), diffSpecs: rows.filter(r => r.taxState === 'diff').map(r => r.spec) };
  const internalOk = badInvoices.length === 0 && gAmtC === 0 && gTaxC === 0 && hoGap === 0 && invoiceNoMatch === true;
  const batchOk = Math.abs(invTotC - stTotC) < INVTOL.batchC;
  const verdict = !invoiceNoMatch ? 'mismatch' : !internalOk ? 'internal' : (!batchOk || diffCount > 0) ? 'diff' : 'ok';
  return {
    invoices: handover.invoices,
    checks: {
      lineVsMeta: Y(gAmtC),
      lineTaxVsMeta: Y(gTaxC),
      metaVsHandover: hoGap,
      hoGap: hoGapObj,
      hoIncGap: hoIncGap, hoNoTaxGap: hoNoTaxGap, hoTaxGap: hoTaxGap,
      handoverDiffs: handoverDiffs, badInvoices: badInvoices,
      invoiceNoMatch: invoiceNoMatch
    },
    totals: {
      invInc: Y(invTotC), stInc: Y(stTotC),
      dInc: Y(invTotC - stTotC), handoverInc: Y(hoIncC), okDrift: Y(okDriftC)
    },
    rows: rows,
    tax: taxSum,
    diffCount: diffCount,
    okCount: okCount,
    missing: missing,       // 问906：取不到的数（哪张票哪一列），有就不核销
    sources: sources,       // 问906：每张票的不含税／税额取自哪份表（head／lines／handover）
    internalOk: internalOk, batchOk: batchOk, verdict: verdict,
    // 问906 五态里对账阶段能定的四个（已核销／写入失败由核销结果定）：balanced 全平／partial 内部自洽、部分规格对上／unbalanced 内部不平或一个规格都没对上／unobtainable 有数取不到
    state: missing.length ? 'unobtainable' : (!internalOk ? 'unbalanced' : ((batchOk && diffCount === 0) ? 'balanced' : (okCount > 0 ? 'partial' : 'unbalanced')))
  };
}

// 从开票明细建 规格键→发票号/开票日期 映射。
// 问894-1：一个规格跨多张票时不再算歧义拒盖，改盖「批次标识」——包号（本包全部票号的摘要）＋该规格涉及的全部票号，不按数量分票；
// 单票规格照旧只写 invoiceNo。ambiguous 现在只装「被留住不盖」的规格（值是原因），由调用方（部分核销）填
function buildKeyInvoiceMap(pkg) {
  const invDate = {}; (pkg.handover.invoices || []).forEach(v => { invDate[v.no] = v.date; });
  const allNos = Array.from(new Set(Object.keys(pkg.linesData.invMeta || {}).concat((pkg.handover.invoices || []).map(v => String(v.no))))).sort();
  const pkgId = 'PK' + require('crypto').createHash('sha1').update(allNos.join(',')).digest('hex').slice(0, 10);
  const sets = {};
  (pkg.linesData.lines || []).forEach(l => {
    const k = invSpecKey(l.item, l.spec);
    const s = sets[k] || (sets[k] = []);
    if (s.indexOf(l.invoiceNo) < 0) s.push(l.invoiceNo);
  });
  const keyInv = {}, ambiguous = {};
  Object.keys(sets).forEach(k => {
    const nos = sets[k].slice().sort();
    const dates = nos.map(n => invDate[n] || '').filter(Boolean).sort();
    keyInv[k] = { no: nos[0], date: dates.length ? dates[dates.length - 1] : '', nos: nos, multi: nos.length > 1, batch: pkgId };
  });
  return { keyInv: keyInv, ambiguous: ambiguous, pkgId: pkgId };
}
// 同一规格这批票盖过没有：跨票规格认批次标识，单票规格认票号
function sameStamp(it, kv) { return kv.multi ? it.invoiceBatch === kv.batch : (it.invoiceNo === kv.no && !it.invoiceBatch); }
// 纯函数：给一张单的 items 盖票号，返回是否有改动 + 计数（可单测，事务体调用它）
function planStampItems(items, keyInv, ambiguous, held) {
  held = held || {};
  let changed = false, n = 0, amt = 0, amb = 0, hold = 0, alN = 0, alAmt = 0, alTons = 0; const alNos = {};
  (items || []).forEach(it => {
    if (it.settled !== true) return;              // 只给已结算的采购盖票
    const k = itemSpecKey(it);
    const kv = keyInv[k];
    if (!kv) return;                               // 这批发票没覆盖此规格
    if (ambiguous[k]) { amb++; return; }           // 被留住不盖的规格（没对平），留人工
    if (held[k]) { hold++; return; }               // 问906：该规格发票与结算对不上，只核销对上的时不盖
    if (it.invoiced === true && sameStamp(it, kv)) { alN++; alAmt += Number(it.costAmount || 0); alTons += Number(it.settleQty || it.weight || 0); alNos[String(it.invoiceNo)] = true; return; }  // 幂等（问891：数出「已核销过」的）
    if (it.invoiced === true && (it.invoiceNo || it.invoiceBatch)) { amb++; return; }   // 已盖了别的票号／别的批：不覆盖，留人工
    it.invoiced = true; it.invoiceNo = kv.no; it.invoiceDate = kv.date;
    if (kv.multi) { it.invoiceBatch = kv.batch; it.invoiceNos = kv.nos.slice(); }
    changed = true; n++; amt += Number(it.costAmount || 0);
  });
  return { changed: changed, items: n, amount: amt, ambiguous: amb, held: hold, alreadyItems: alN, alreadyAmount: alAmt, alreadyTons: alTons, alreadyNos: Object.keys(alNos) };
}
// 问889：核销后一单的回写现状（纯函数）。只看已结算行：盖了票号＝已回写；没盖＝未回写，并说原因
function invoiceWriteState(items, keyInv, ambiguous, held) {
  held = held || {};
  let wN = 0, wTons = 0, wAmt = 0, uN = 0, uTons = 0, uAmt = 0, reason = '';
  (items || []).forEach(it => {
    if (it.settled !== true) return;
    const t = Number(it.settleQty || it.weight || 0), a = Number(it.costAmount || 0);
    if (it.invoiced === true) { wN++; wTons += t; wAmt += a; return; }
    uN++; uTons += t; uAmt += a;
    const k = itemSpecKey(it);
    if (!reason) reason = !keyInv[k] ? '这批发票没有这个规格' : (held[k] ? (typeof held[k] === 'string' ? held[k] : '这个规格发票与结算对不上，未核销') : (typeof ambiguous[k] === 'string' ? ambiguous[k] : (ambiguous[k] ? '这个规格没对平，已留人工确认' : '未盖上票号')));
  });
  return { wN: wN, wTons: wTons, wAmt: wAmt, uN: uN, uTons: uTons, uAmt: uAmt, reason: reason };
}
// 读区间内（本范围）全部采购单
async function ordersInPeriod(period, scope) {
  let all = [], skip = 0;
  for (;;) {
    const q = await db.collection('orders')
      .where({ voided: _.neq(true), date: _.and(_.gte(period.start), _.lte(period.end)) })
      .orderBy('_id', 'asc').skip(skip).limit(1000).get();
    all = all.concat(q.data || []);
    if (!q.data || q.data.length < 1000) break;
    skip += 1000;
  }
  return all.filter(o => o.mode !== 'out' && docInScope(o, scope));
}
// 撤销核销：把这批发票盖过的印记摘掉，成本、结算、税额一概不动。
// 认「这一批」靠压缩包里的发票号集合和包号——和核销用的是同一份东西，天然对称，
// 不会误撤到别批的票。已结算状态原样保留，所以撤了还能重新核销。
// 问894-20：返回 failed（事务失败的单）和 frozenKept（封账单上旧核销按规矩不撤、被跳过的行数），不再只写日志
async function unapplyInvoice(pkg, period, operator, scope) {
  const { keyInv, pkgId } = buildKeyInvoiceMap(pkg);
  const noSet = {};
  Object.keys(keyInv).forEach(k => { (keyInv[k].nos || []).forEach(n => { noSet[String(n)] = true; }); });
  const empty = { cars: 0, items: 0, amount: 0, failed: { cars: 0, codes: [], list: [] }, frozenKept: 0, state: 'nothing' };
  if (!Object.keys(noSet).length) return empty;
  const targets = await ordersInPeriod(period, scope);
  let cars = 0, items = 0, amt = 0, frozen = 0;
  const failed = { cars: 0, codes: [], list: [] };   // 问906：撤销写失败的单（逐单记，不吞）
  for (const o of targets) {
    let plan = null;
    try {
      await db.runTransaction(async tx => {
        plan = null;
        const cur = await tx.collection('orders').doc(o._id).get();
        const order = cur && cur.data;
        if (!order || order.voided === true) throw { _skip: true };
        const its = (order.items || []).slice();
        const mine = it => it.invoiced === true && (noSet[String(it.invoiceNo || '')] || (it.invoiceBatch && it.invoiceBatch === pkgId));
        // 封账单上 9-18 之前做的核销不撤（封账前的票账一并闭环）
        const oldInv = (order.logs || []).some(l => l && l.act === '发票核销' && (new Date(l.t && l.t.$date !== undefined ? l.t.$date : l.t).getTime() || 0) < SETTLE_LOCK_BEFORE);
        if (oldInv && settleFrozen(order)) throw { _frozen: its.filter(mine).length };
        let n = 0, a = 0;
        its.forEach(it => {
          if (!mine(it)) return;   // 不是这批票盖的，不碰
          it.invoiced = false; it.invoiceNo = ''; it.invoiceDate = ''; it.invoiceBatch = ''; it.invoiceNos = [];
          n++; a += Number(it.costAmount || 0);
        });
        if (!n) throw { _noop: true };
        const settledItems = its.filter(i => i.settled === true);
        const allInv = settledItems.length > 0 && settledItems.every(i => i.invoiced === true);
        const someInv = settledItems.some(i => i.invoiced === true);
        const logs = (order.logs || []).concat([{ t: new Date(), by: operator || '撤销核销', byRole: 'purchase', act: '撤销发票核销' }]);
        await tx.collection('orders').doc(o._id).update({
          data: { items: its, invoiceStatus: allInv ? 'invoiced' : (someInv ? 'part' : 'none'), logs: logs }
        });
        plan = { items: n, amount: a };
      });
      if (plan) { cars++; items += plan.items; amt += plan.amount; }
    } catch (e) {
      if (e && e._frozen !== undefined) { frozen += e._frozen; }
      else if (e && (e._skip || e._noop)) { /* 这单没这批票的印记，跳过 */ }
      else { console.error('撤销核销失败', o._id, e); failed.cars++; if (failed.codes.length < 30) failed.codes.push(String(o.code || o.ticketNo || o._id)); if (failed.list.length < 30) failed.list.push({ no: String(o.ticketNo || o.code || o._id), date: String(o.date || ''), reason: String((e && (e.message || e.errMsg)) || e).slice(0, 80) }); }
    }
  }
  const state = failed.cars > 0 || (frozen > 0 && items > 0) ? 'partial' : (items > 0 ? 'unapplied' : (frozen > 0 ? 'frozenOnly' : 'nothing'));
  return { cars: cars, items: items, amount: money2(amt), failed: failed, frozenKept: frozen, state: state };
}

// 问906 ⑤：结算超过 N 天（默认 15）仍没核上票的采购单，按供应商归拢，进每日线上核数告警。纯函数，只读。
// 结算时间取该单最近一条「结算回填」日志；没有这条日志的不判（不猜）。
function invoiceOverdueScan(orders, nowMs, days) {
  const lim = (days || 15) * 86400000;
  const by = {};
  (orders || []).forEach(o => {
    if (!o || o.voided === true || o.mode === 'out') return;
    if (o.invoiceStatus === 'invoiced') return;
    let t = 0;
    (o.logs || []).forEach(l => { if (l && l.act === '结算回填') { const x = new Date(l.t && l.t.$date !== undefined ? l.t.$date : l.t).getTime() || 0; if (x > t) t = x; } });
    if (!t || nowMs - t <= lim) return;
    const open = (o.items || []).filter(i => i.settled === true && i.invoiced !== true);
    if (!open.length) return;
    const sup = String(o.party || '（供应商空）');
    const g = by[sup] || (by[sup] = { supplier: sup, cars: 0, tons: 0, amount: 0, oldestDays: 0, list: [] });
    let tons = 0, amt = 0; open.forEach(i => { tons += Number(i.settleQty || i.weight || 0); amt += Number(i.costAmount || 0); });
    const d = Math.floor((nowMs - t) / 86400000);
    g.cars++; g.tons += tons; g.amount += amt; if (d > g.oldestDays) g.oldestDays = d;
    if (g.list.length < 30) g.list.push({ no: String(o.ticketNo || o.code || o._id), date: String(o.date || ''), tons: Number(tons.toFixed(3)), days: d });
  });
  const groups = Object.keys(by).sort().map(k => { const g = by[k]; g.tons = Number(g.tons.toFixed(3)); g.amount = money2(g.amount); return g; });
  return { days: days || 15, alarm: groups.length > 0, cars: groups.reduce((a, g) => a + g.cars, 0), groups: groups };
}

async function applyInvoice(pkg, period, operator, scope, holds) {
  const { keyInv, ambiguous, pkgId } = buildKeyInvoiceMap(pkg);
  // 问894／问906：部分核销时没对平的规格留住不盖（值是原因），与「跨票／已盖别批」的 ambiguous 分开记
  const held = {};
  Object.keys(holds || {}).forEach(k => { if (keyInv[k]) held[k] = holds[k]; });
  const targets = await ordersInPeriod(period, scope);
  let cars = 0, items = 0, amt = 0, skipped = 0;
  const failed = { cars: 0, codes: [] };
  const AL = { cars: 0, items: 0, tons: 0, amount: 0, nos: {} };   // 问891：这批票早已盖过的
  const WR = { cars: 0, tons: 0, amount: 0 }, UW = { cars: 0, tons: 0, amount: 0, list: [] };   // 问889：区间回写现状
  const FL = { cars: 0, list: [] }, ST = { cars: 0, tons: 0, amount: 0, list: [] };   // 问906：写失败的单／本次盖上章的单（逐单明细）
  for (const o of targets) {
    let snap = null;
    // 计数放事务外累加：runTransaction 冲突会自动重试、回调可能重跑，
    // 在回调里累加会重复计数。只保留最后一次(即提交那次)的 plan，事务成功后再加。
    let plan = null;
    try {
      await db.runTransaction(async tx => {
        plan = null;
        const cur = await tx.collection('orders').doc(o._id).get();
        const order = cur && cur.data;
        if (!order || order.voided === true) throw { _skip: true };
        const its = (order.items || []).slice();
        const p = planStampItems(its, keyInv, ambiguous, held);
        snap = { items: its, p: p };
        if (!p.changed) throw { _noop: true };
        const settledItems = its.filter(i => i.settled === true);
        const allInv = settledItems.length > 0 && settledItems.every(i => i.invoiced === true);
        const someInv = settledItems.some(i => i.invoiced === true);
        const logs = (order.logs || []).concat([{ t: new Date(), by: operator || '核销', byRole: 'purchase', act: '发票核销' }]);
        await tx.collection('orders').doc(o._id).update({
          data: { items: its, invoiceStatus: allInv ? 'invoiced' : (someInv ? 'part' : 'none'), logs: logs }
        });
        plan = p;
      });
      if (plan) {
        cars++; items += plan.items; amt += plan.amount;
        ST.cars++; ST.amount += plan.amount;
        if (ST.list.length < 60) ST.list.push({ no: String(o.ticketNo || o.code || o._id), date: String(o.date || ''), items: plan.items, amount: money2(plan.amount) });
      }
    } catch (e) {
      if (e && e._skip) { skipped++; }
      else if (e && e._noop) { /* 这单无可盖，正常跳过 */ }
      else {
        // 问894-2／问906：事务失败不能只写日志还报成功——逐单记单号和原因，整批回报「失败」；内存里改过的 items 不算已回写
        console.error('核销失败', o._id, e); failed.cars++; if (failed.codes.length < 30) failed.codes.push(String(o.code || o.ticketNo || o._id));
        FL.cars++; if (FL.list.length < 30) FL.list.push({ no: String(o.ticketNo || o.code || o._id), date: String(o.date || ''), reason: String((e && (e.message || e.errMsg)) || e).slice(0, 80) });
        snap = null;
      }
    }
    if (snap) {
      const p = snap.p;
      if (p.alreadyItems) { AL.cars++; AL.items += p.alreadyItems; AL.tons += p.alreadyTons; AL.amount += p.alreadyAmount; p.alreadyNos.forEach(n => { AL.nos[n] = true; }); }
      const w = invoiceWriteState(snap.items, keyInv, ambiguous, held);
      if (w.wN) { WR.cars++; WR.tons += w.wTons; WR.amount += w.wAmt; }
      if (w.uN) { UW.cars++; UW.tons += w.uTons; UW.amount += w.uAmt; if (UW.list.length < 30) UW.list.push({ no: String(o.ticketNo || o.code || o._id), date: String(o.date || ''), tons: Number(w.uTons.toFixed(3)), reason: w.reason }); }
    }
  }
  // 问894-2：写完重读一遍区间，盖章的行数必须等于回执（本次盖的＋早已盖过的），对不上就按「部分写入」回
  let verified = true;
  if (items > 0) {
    const after = await ordersInPeriod(period, scope);
    let vN = 0;
    after.forEach(o => (o.items || []).forEach(it => {
      if (it.settled !== true || it.invoiced !== true) return;
      const kv = keyInv[itemSpecKey(it)];
      if (kv && !ambiguous[itemSpecKey(it)] && !held[itemSpecKey(it)] && sameStamp(it, kv)) vN++;
    }));
    verified = vN === items + AL.items;
  }
  const state = failed.cars > 0 || !verified ? 'partial' : (cars === 0 ? (AL.cars > 0 ? 'alreadyApplied' : 'nothingMatched') : 'applied');
  const heldN = Object.keys(held).length;
  // 问906：核销结果的明确状态——failed 有写失败或写后复读不符／already 全是早已盖过／partial 还有没盖上的单或对不上的规格／nothing 一张没盖／applied 全盖上
  const outcome = (FL.cars > 0 || !verified) ? 'failed'
    : (cars === 0 && AL.cars > 0 && UW.cars === 0 ? 'already'
    : (cars === 0 && AL.cars === 0 ? 'nothing'
    : ((UW.cars > 0 || heldN > 0 || Object.keys(ambiguous).length > 0) ? 'partial' : 'applied')));
  return {
    // state 是问894 的写入态（applied／partial／alreadyApplied／nothingMatched）；outcome 是问906 的结果态，settleWrite 顶层 state 取它
    state: state, outcome: outcome,
    detail: { stamped: { cars: ST.cars, amount: money2(ST.amount), list: ST.list }, failed: { cars: FL.cars, list: FL.list } },
    failedCars: failed.cars, heldSpecs: heldN,
    cars: cars, items: items, amount: money2(amt), skipped: skipped, ambiguous: Object.keys(ambiguous).length,
    expected: cars + failed.cars, failed: { cars: failed.cars, codes: failed.codes, list: FL.list }, verified: verified, partial: state === 'partial', pkgId: pkgId,
    already: cars === 0 && AL.cars > 0, alreadyCars: AL.cars, alreadyAmount: money2(AL.amount), alreadyTons: Number(AL.tons.toFixed(3)), unwrittenCars: UW.cars,
    alreadyDone: { cars: AL.cars, items: AL.items, tons: Number(AL.tons.toFixed(3)), amount: money2(AL.amount), invoiceNos: Object.keys(AL.nos).sort() },
    written: { cars: WR.cars, tons: Number(WR.tons.toFixed(3)), amount: money2(WR.amount) },
    unwritten: { cars: UW.cars, tons: Number(UW.tons.toFixed(3)), amount: money2(UW.amount), list: UW.list }
  };
}

// 出库单解析单独导出，供 lab 演练直接喂假 OCR 结果验证版式，不用真去调腾讯云。
// 云函数运行时不受影响——多挂一个 exports 而已。
exports.__parseOutBillImage = parseOutBillImage;
exports.__parseWarehouseLedger = parseWarehouseLedger;
exports.__reconCompare = reconCompare;
exports.__ledgerSpec = ledgerSpec;
exports.__toYMD = toYMD;
exports.__saveReconExceptions = saveReconExceptions;   // 2026-09-23 待办 4.3：演练用
exports.__docInScope = docInScope;   // 问524：演练用（lab/d5740）
exports.__invoiceOverdueScan = invoiceOverdueScan;   // 问906 ⑤：演练用（lab/d6906）
exports.__invoiceWriteState = invoiceWriteState;   // 问889：演练用（lab/d6888）
exports.__stockBySpec = stockBySpec;   // 2026-10-03 A1 ③：演练用（lab/d507）

// 2026-09-27 第 82 条②：旧前端窗口期停的 settle 写动作（规格-82 表三；74 落地后并进 SETTLE_REQ_MUST）
// 2026-09-27 第 74 条（审核 5dv，§2.1）：settle 自己的必带编号清单——写钱写库存的四个；create、outImport 下线，warehouseRecon 不写钱不写库存不进
const SETTLE_REQ_MUST = ['shipImport', 'apply', 'invoiceApply', 'invoiceUnapply'];
const SETTLE_OLD_STOP = SETTLE_REQ_MUST;   // 82：旧前端这四个开关开「请更新」、关「系统维护中」
// 问499 修补二：寄存货主授权判断抽成一份，占 reqId 之前（settleRun 预检）和导入本体共用；deny 为真＝没有这个单位寄存货的导入权限
async function shipOwnerAuth(event) {
  // 10-29 用户令：运维可导任一内部单位寄存货——清单与 api/orgunits.js 的 US_UNITS（ORG_UNITS 去掉「公司领导」「建投物贸用户」）同文，改一边要改另一边
  const ADMIN_CONSIGN_UNITS = (function () { const OU_ = require('./orgunits.js'); return OU_.ORG_UNITS.filter(function (u) { return u !== OU_.TOP_UNIT && u !== OU_.WUMAO_UNIT && OU_.ORG_CANCELLED.indexOf(u) < 0 && !(OU_.ORG_ALIAS && OU_.ORG_ALIAS[u]); }); })();   // 问499-G／问1029-01：走 orgunits 配置（ORG_UNITS 去掉公司领导、建投物贸用户、已取消科室），与原手写 26 项逐项同序
  // 2026-10-14 货源归属：空＝自营；寄存单位须在本人授权内（自己的单位 ∪ unitStockSubmitUnits，去掉「公司领导」），与 api 的 UNIT_RUNTIME.granted 同口径
  let wantOwner = String(event.stockOwner || '').trim();
  if (wantOwner === '贸易分公司') wantOwner = '';   // 问1004-30：贸易分公司是自营主体，界面选它＝自营（同 api MANUAL_SELF），落单 stockOwner 空，不被当寄存单
  let wantHost = '';
  if (wantOwner) {
    const meDoc = await findActive(cloud.getWXContext().OPENID);
    const okUnits = meDoc && meDoc.role === 'admin' ? ADMIN_CONSIGN_UNITS : meDoc ? [meDoc.orgUnit].concat(require('./twobooks.js').tradeTwo(meDoc) ? [require('./twobooks.js').HQ_UNIT] : []).concat(Array.isArray(meDoc.unitStockSubmitUnits) ? meDoc.unitStockSubmitUnits : []).filter(x => typeof x === 'string' && x && x !== '公司领导') : [];
    // 2026-10-17 外部单位寄存：名字在外部名册里的，一律按外部货主走（先于内部单位的点名放行，点名授权也不能把 orgUnit 写成货主自己）；
    //   对接单位的人、公司级领导、点名授权的人可导（与 api/extconsign.js 的 extGranted('submit') 同一条规则，改一边要改另一边）；停用的不能导
    // 2026-10-30 用户令「外部寄存货先关闭」：与 api/extconsign.js 同一个开关 EXT_CONSIGN_OPEN，关着时不认外部名册，外部全称落到下面内部单位校验被拒
    const xr = process.env.EXT_CONSIGN_OPEN === '1' ? await db.collection('ext_consignors').where({ name: wantOwner }).limit(1).get().catch(() => ({ data: [] })) : { data: [] };
    const xoAny = (xr.data || [])[0];
    if (xoAny) {
      const xo = xoAny.status === 'active' ? xoAny : null;
      const full = !!meDoc && ((meDoc.role === 'boss' && (meDoc.orgUnit === '' || meDoc.orgUnit === '公司领导' || meDoc.orgUnit === '贸易分公司')) || meDoc.role === 'admin');   // 10-29 用户令：运维同公司级领导可导外部寄存
      const staffOk = !!meDoc && ['sales', 'keeper', 'boss', 'purchase'].indexOf(meDoc.role) >= 0 && !!xo && String(meDoc.orgUnit || '') === String(xo.hostUnit);   // 导入本是物采的活，对接单位的物采也算（内部寄存同样不限岗位）
      const named = !!meDoc && Array.isArray(meDoc.unitStockSubmitUnits) && meDoc.unitStockSubmitUnits.indexOf(wantOwner) >= 0;
      if (!xo || !(full || staffOk || named)) return { deny: true };
      wantHost = String(xo.hostUnit);
    } else if (okUnits.indexOf(wantOwner) < 0 || require('./orgunits.js').ORG_UNITS.indexOf(wantOwner) < 0 || require('./orgunits.js').ORG_CANCELLED.indexOf(wantOwner) >= 0) return { deny: true };   /* 问1029-01 返修：本人单位、点名授权单位同样扣除已撤单位（与上面 ADMIN_CONSIGN_UNITS、api/unitstock.js US_UNITS 同一份 ORG_CANCELLED） */   // 问1004-96：外部寄存没开（或名册里没有）时，外部全称不在内部单位名单里，点名授权（unitStockSubmitUnits）也放不进
  }
  return { deny: false, wantOwner: wantOwner, wantHost: wantHost };
}
// 74 §3.2：带编号跑一次写动作——占位（同编号回原结果 / 正在处理 / 结果未明）→ 在编号上下文里跑 → 落完成点；出错一律回结果未明，内部信息只进日志
async function settleRun(act, event, _who, _role, _csScope) {   // 问589 d68：_csScope 由 main 算好当参数传下，settleWrite 里四个写动作用
  const me = await findActive(cloud.getWXContext().OPENID);
  // 问499 修补二：先判权限再占编号——没启用、货主没授权的调用在这里就回，不占 reqId（库里不留这个编号的记录）；本体里原判断照留（第二道）
  if (!me || !me.name) return { ok: false, msg: { shipImport: '账号未启用，不能导入', apply: '账号未启用，不能回填', invoiceApply: '账号未启用，不能核销', invoiceUnapply: '账号未启用，不能撤销核销' }[act] || '账号未启用' };
  if (act === 'shipImport') {
    if (['sales', 'purchase', 'keeper', 'boss'].indexOf(me.role) >= 0 && require('./orgunits.js').CONSIGN_UNITS.indexOf(String(me.orgUnit || '')) >= 0 && String(event.stockOwner || '').trim() !== String(me.orgUnit)) return { ok: false, msg: '货源只能选本单位寄存' };
    if ((await shipOwnerAuth(event)).deny) return { ok: false, msg: '没有这个单位寄存货的导入权限' };
  }
  const rq = await reqBegin(me, act, event);
  if (rq && rq.reply) {
    const r = rq.reply;
    return r.ok && r.data ? Object.assign({ ok: true, again: true }, r.data) : r;   // settle 的回话是平铺的：回放把留存字段摊平
  }
  const rc = { rid: (rq && rq.id) || '', cols: {}, hits: {}, t0: Date.now() };
  let res;
  try { res = await REQ_CTX.run(rc, function () { return settleWrite(act, event, _who, _role, _csScope); }); }
  catch (err) {
    console.error('[settle]', act, err && err.message);
    if (rq && rq.id) { try { await reqEnd(rq, null, err); } catch (e2) { console.error('[74] 结果没记上', e2 && e2.message); } }
    return reqUnknown();
  }
  if (rq && rq.id) {
    try { await reqEnd(rq, { ok: !!(res && res.ok), msg: res && res.msg, data: Object.assign({ __act: act }, res || {}) }, null, rc); }
    catch (err) { console.error('[settle] 完成点没落上', act, err && err.message); try { await reqEnd(rq, null, err); } catch (e2) {} return reqUnknown(); }
  }
  return res;
}
// 2026-09-27 第 74 条（规格-74 §3.2）：四个写钱写库存的动作（原来 main 里内联的四个分支，原样挪进来）——在编号上下文里跑，写库盖编号、跑完落完成点
async function settleWrite(_act, event, _who, _role, _csScope) {   // 2026-10-04 文件类 R1 d730：参数名同入口 _act（tools/gen_lists.py 按 _act === 列 action）
  if (_act === 'shipImport') {
    const who = await whoami();
    if (!who) return { ok: false, msg: '账号未启用，不能导入' };
    // 2026-10-30 问199 乙4：集采分公司、建投物贸本部（物资贸易总部）的业务经理、物采、库管、领导导入，货主强制本单位——留空（自营）或别家一律拒；清单与 orgunits.js 的 CONSIGN_UNITS 同文，改一边要改另一边
    { const CONSIGN_UNITS_S = require('./orgunits.js').CONSIGN_UNITS;   // 问499-G：走 orgunits 配置，不再手写
      const me0 = await findActive(cloud.getWXContext().OPENID);
      if (me0 && ['sales', 'purchase', 'keeper', 'boss'].indexOf(me0.role) >= 0 && CONSIGN_UNITS_S.indexOf(String(me0.orgUnit || '')) >= 0 && String(event.stockOwner || '').trim() !== String(me0.orgUnit)) return { ok: false, msg: '货源只能选本单位寄存' }; }
    // 问941：行数据来自前端回传，服务端不信——吨数须为 (0,100] 的数字、件数非负整数、规格须是标准写法、单号非空，任何一行不合就整批拒收（不落脏数、不崩成「未确认」）
    { const bad = (Array.isArray(event.rows) ? event.rows : []).map((r, i) => ({ r: r, i: i })).filter(x => x.r && !shipRowOk(x.r))[0];
      if (bad) return { ok: false, msg: '第 ' + (Number.isInteger(bad.r.srcRow) ? bad.r.srcRow : bad.i + 1) + ' 行数据不合规（吨数、件数、规格或单号），请重新上传发货表' }; }
    const rows = (Array.isArray(event.rows) ? event.rows : []).filter(r => r && !r.dupCode);
    if (!rows.length && event.overwrite !== true) return { ok: false, msg: '没有可导入的行，可能都已经入过账了' };
    // 服务端再查一次重，防止两个人同时点导入
    const dup = await findDup(rows.map(r => r.ticketNo));
    const left = rows.filter(r => !dup[r.ticketNo]);
    // 问088 L353：确认覆盖时，客户端回传带 dupCode 的行里「未审批」的才覆盖（服务端重判，已审批的一律跳过）
    let ovrDone = [], ovrApproved = [];
    const ovrRowsOf = ts => (Array.isArray(event.rows) ? event.rows : []).filter(r => r && ts.indexOf(String(r.ticketNo)) >= 0).length;
    if (event.overwrite === true) {
      const cand = (Array.isArray(event.rows) ? event.rows : []).filter(r => r && r.dupCode && r.ticketNo);
      // 2026-11-12 问1004 D：覆盖只许在同一本账内——先核货源授权，再只留货主＝本次导入货主（集采、本部人强制本单位）的既有入库单，别账同号的单当「不存在」，不改一个字
      const _oaO = await shipOwnerAuth(event);
      if (_oaO.deny) return { ok: false, msg: '没有这个单位寄存货的导入权限' };
      const _wantO = _csScope || _oaO.wantOwner, _wantH = _csScope ? '' : _oaO.wantHost;
      const ex0 = await findExisting(Array.from(new Set(cand.map(r => String(r.ticketNo)))));
      const ex = {};
      Object.keys(ex0 || {}).forEach(k => { const d0 = ex0[k] || {}; if (String(d0.stockOwner || '') === _wantO && String(d0.stockHost || '') === _wantH) ex[k] = d0; });
      const cl = OVR.classify(cand, ex);
      ovrApproved = cl.approved.map(x => x.ticketNo);
      for (const g of groupByTicket(cand.filter(r => cl.overwrite.some(x => x.ticketNo === String(r.ticketNo))))) {
        const t = String(g.head.ticketNo);
        const items = g.items.map(r => ({ heat: '', grade: r.grade, spec: r.spec, pieces: r.pieces, weight: r.weight, costPrice: 0, costAmount: 0, salePrice: 0, saleAmount: 0, settled: false }));
        const totals = { totalWeight: Number(items.reduce((s, i) => s + i.weight, 0).toFixed(3)), totalPieces: items.reduce((s, i) => s + i.pieces, 0) };
        try {
          await db.runTransaction(async tx => {
            const cur = await tx.collection('orders').doc(ex[t]._id).get();
            const o = cur && cur.data;
            if (!o || o.voided === true || OVR.approvedOf(o)) throw { _skip: true };   // 事务里再判一次：这一刻已审批就不覆盖
            const logs = (Array.isArray(o.logs) ? o.logs : []).concat([OVR.logEntry(o, who, 'purchase', totals)]);
            await tx.collection('orders').doc(o._id).update({ data: Object.assign({ items: items, logs: logs }, totals) });
          });
          ovrDone.push(t);
        } catch (e) { if (e && e._skip) ovrApproved.push(t); else throw e; }
      }
    }
    if (!left.length && !ovrDone.length) return { ok: false, msg: ovrApproved.length ? '这些单据已审批，不能覆盖' : '这些单据刚刚已被导入过了' };
    if (!left.length) {
      const lo0 = await oplog(_who, _role, '导入建龙发货表', '覆盖 ' + ovrDone.length + ' 车（留原值）');
      return Object.assign({ ok: true, created: 0, noticeNo: '', skipped: ovrApproved.length, badDate: [], weight: 0, list: [], overwritten: ovrDone.length, approvedSkipped: ovrApproved.length, overwrittenRows: ovrRowsOf(ovrDone), freshRows: 0 }, lo0 === 'ok' ? {} : { auditMiss: true });
    }
    const _oa = await shipOwnerAuth(event);
    if (_oa.deny) return { ok: false, msg: '没有这个单位寄存货的导入权限' };
    const wantOwner = _oa.wantOwner, wantHost = _oa.wantHost;
    let created;
    try {
      created = await importShipment(
        groupByTicket(left),
        String(event.warehouse || '闻喜承岳库'),
        String(event.supplier || '山西建龙实业有限公司'),
        who, wantOwner, wantHost);
    } catch (e) {
      // 74 §3.7：一车还没抢到就 counters 不可用——失败关闭；抢到过一车以后出错交外层回结果未明
      if (e && e._down && !e._partial) return { ok: false, msg: '暂时办不了，请稍后再试' };
      throw e;
    }
    const ret = {
      ok: true,
      created: created.length,
      noticeNo: created.noticeNo || '',   // 到货通知单号，前端导入完成页显示并可据此导出
      // 跳过的也按车算，跟预览页口径一致（原来是明细行数，一张 3 行的单会报「跳过 3 车」）
      skipped: new Set(rows.filter(r => dup[r.ticketNo]).map(r => String(r.ticketNo || ''))).size + (created.skippedClaim || 0),   // 74：单号占位跳过的也算
      badDate: created.badDate || [],
      weight: Number(created.reduce((s, c) => s + c.weight, 0).toFixed(3)),
      list: created,
      overwritten: ovrDone.length,
      approvedSkipped: ovrApproved.length,
      overwrittenRows: ovrRowsOf(ovrDone),
      freshRows: left.length
    };
    const lo = await oplog(_who, _role, '导入建龙发货表',
      '入账 ' + created.length + ' 车　' + ret.weight + ' 吨'
      + (ret.skipped ? '　跳过重复 ' + ret.skipped + ' 车' : '') + (ovrDone.length ? '　覆盖 ' + ovrDone.length + ' 车（留原值）' : ''));
    if (lo !== 'ok') ret.auditMiss = true;   // 2026-09-27 73：结果已成、留痕没写上（T2：没写上的由完成点对账补件）
    return ret;
  }
  if (_act === 'apply') {
    const who = await whoami();
    if (!who) return { ok: false, msg: '账号未启用，不能回填' };
    // 服务端自己把那张结算单重新解析、重新匹配一遍，前端只负责给出是哪个文件。
    // 原来是前端把 parse 的结果原样回传、服务端照着写：
    //   · 单价/金额/税额全部来自前端，服务端一分钱都没校验；
    //   · 「红冲修正行可以覆盖已结算行」这道开关也由前端传的 reds 决定，
    //     手搓一条负数行就能绕过「该行已结算，不覆盖」，把已核销的成本改成任意值。
    // 重新解析还顺带解决了另一个问题：parse 与 apply 之间单据可能被改过/作废，
    // 现在匹配用的是提交这一刻的库，不是几分钟前的快照。
    if (!event.fileID) return { ok: false, msg: '请重新上传结算单后再回填' };
    const rows = await parseFile(event.fileID);
    if (!rows.length) return { ok: false, msg: '没有从表里读出数据行，请确认上传的是结算单' };
    const m = await matchRows(rows, _csScope);
    const list = m.result.filter(x => x.status === 'ok');
    const reds = m.result.filter(x => x.status === 'redflush').map(x => x.row);
    const r = await applyRows(list, who, reds);
    const _lines = r.lines || []; delete r.lines;   // 问600：行清单不回给前端
    // 问600：这次回填真贴上价的行记成一批「出入库单」（问1299-06：三本账都记，各记各的；记不上不影响回填结果，回 ioMiss）
    let _ioMiss = false;
    if (_lines.length) {
      try { await ioBatchSave(_csScope || IOB_SELF, _lines, who, (REQ_CTX.getStore() || {}).rid || ''); }
      catch (err) { _ioMiss = true; console.error('[问600] 批次没记上', err && err.message); }
    }
    // 「有差异」的行不回填成本，但把核对结论(量差)落到对应明细上，结算页能看到差在哪
    const diffs = m.result.filter(x => x.status === 'diff' && x.orderId && x.itemIndex >= 0);
    const byO = {};
    diffs.forEach(x => { (byO[x.orderId] = byO[x.orderId] || []).push(x); });
    for (const oid of Object.keys(byO)) {
      try {
        await db.runTransaction(async tx => {
          const cur = await tx.collection('orders').doc(oid).get();
          const o = cur && cur.data;
          if (!o || o.voided === true) throw { _skip: true };
          const its = (o.items || []).slice();
          let dirty = false;
          byO[oid].forEach(x => {
            const it = its[x.itemIndex];
            if (!it) return;
            if (x.row && rowSpecKey(x.row) !== itemSpecKey(it)) return;
            if (it.settled === true) return;   // 已结算的行不盖差异标
            it.checkStatus = 'diff'; it.checkDiff = Number(x.diff || 0); dirty = true;
          });
          if (!dirty) throw { _skip: true };
          await tx.collection('orders').doc(oid).update({ data: { items: its } });
        });
      } catch (e) { if (!(e && e._skip)) console.error('差异标记失败', oid, e); }
    }
    // 汇总：一致 / 差异 / 未匹配 / 红冲，结算页回填完成后一屏给结论
    const summary = {
      okN: m.result.filter(x => x.status === 'ok').length,
      diffN: m.result.filter(x => x.status === 'diff').length,
      missN: m.result.filter(x => x.status === 'missing').length,
      redN: m.result.filter(x => x.status === 'redflush' || x.status === 'reversed').length,
      extraN: (m.extra || []).length
    };
    const lo = await oplog(_who, _role, '回填建龙结算单',
      '对上 ' + list.length + ' 行　一致 ' + summary.okN + '　有差 ' + summary.diffN
      + '　缺 ' + summary.missN);
    return Object.assign({ ok: true, applied: r, matched: list.length, summary: summary }, lo === 'ok' ? {} : { auditMiss: true }, _ioMiss ? { ioMiss: true } : {});   // 2026-09-27 73
  }
  if (_act === 'invoiceApply') {
    const who = await whoami();
    if (!who) return { ok: false, msg: '账号未启用，不能核销' };
    let buf;
    try { const d = await cloud.downloadFile({ fileID: event.fileID }); buf = d.fileContent; }
    catch (e) { return { ok: false, msg: '下载文件失败，请重新上传发票压缩包。' }; }
    if (!buf || buf.length < 4 || !(buf[0] === 0x50 && buf[1] === 0x4B)) {
      return { ok: false, msg: '这不是压缩包，无法核销。' };
    }
    let pkg;
    try { pkg = parseInvoiceZip(buf); } catch (e) { return { ok: false, msg: '压缩包解不开：' + String(e.message || e) }; }
    if (!pkg.linesData || !pkg.linesData.lines.length || !pkg.handover || !pkg.handover.invoices.length) {
      return { ok: false, msg: '发票内容不完整，无法核销。' };
    }
    const um = unknownMsg(pkg);
    if (um) return { ok: false, state: 'unobtainable', needConfirm: false, msg: um };   // 问906：取不到的数＝unobtainable，一单不盖
    const period = pkgPeriod(pkg);
    if (!period || period.bad) return { ok: false, msg: period ? '结算区间「' + period.bad + '」认不出，无法核销。' : '没识别到结算区间，无法核销。' };
    const sa = await settleAggInPeriod(period.start, period.end, _csScope, aggOptOf(pkg));
    if (!Object.keys(sa.agg).length) return { ok: false, msg: '这批发货日区间内没有已结算的采购记录，先导入对应结算单再核销。' };
    const rec = reconcileInvoice(pkg, sa.agg);
    // 问906：状态由对账一处定死（rec.state），前端只照状态出文案和按钮
    // 问894-1：partial＝只盖对平的规格，没对平的列「未回填」留人工确认；不带 partial 仍要求三方全平
    const partial = event.partial === true;
    if (rec.state === 'unobtainable') {
      const miss = rec.missing.slice(0, 6).map(m => '发票 ' + m.invoiceNo + ' 缺「' + m.column + '」').join('；');
      return { ok: false, state: 'unobtainable', needConfirm: false, msg: '有数取不到，不能核销：' + miss + (rec.missing.length > 6 ? ' 等 ' + rec.missing.length + ' 处' : '') + '。请钢厂补全这些列后重发压缩包。', result: rec, verdict: rec.verdict };
    }
    if (rec.state === 'unbalanced') {
      const msg = rec.checks.invoiceNoMatch === false
        ? '移交单和开票数据不是同一批发票（发票号对不上），无法核销。请确认压缩包里的两张表是配套的。'
        : '发票自身对不平（票头、明细、移交单对不上）或没有一个规格能对上，连部分核销也不能做。请先在对账页核对差异。';
      return { ok: false, state: 'unbalanced', needConfirm: true, msg: msg, result: rec, verdict: rec.verdict };
    }
    if (rec.state === 'partial' && !partial) {
      return { ok: false, state: 'partial', needConfirm: true, msg: '三方对账没全平，不能核销。可改用「只核销对平的」，其余留人工。', result: rec, verdict: rec.verdict };
    }
    if (rec.state !== 'balanced' && rec.state !== 'partial') return { ok: false, state: rec.state || 'unbalanced', needConfirm: true, msg: '三方对账没全平，不能核销。', result: rec, verdict: rec.verdict };   // 认不出的状态一律不核销
    const holds = {}, heldList = [];
    if (rec.state === 'partial') {
      rec.rows.forEach(r => {
        if (r.status === 'ok') return;   // 只核销对上的：对不上的规格一律不盖
        const why = r.status === 'diff' ? '数量或金额对不平' : (r.status === 'settleOnly' ? '发票里没有这个规格' : '账上没有已结算的这个规格');
        holds[r.key] = '没对平：' + why;
        heldList.push({ spec: r.spec, tons: r.invQty || r.stQty, amount: r.invInc || r.stInc, reason: why });
      });
    }
    const r = await applyInvoice(pkg, period, who, _csScope, holds);
    r.held = heldList;
    const lo = await oplog(who, _role, '认领进项发票', '结算区间 ' + (period.start || '') + ' 至 ' + (period.end || '') + '；状态 ' + r.outcome + '；盖章 ' + r.cars + ' 单' + (r.failed && r.failed.cars ? '；写失败 ' + r.failed.cars + ' 单' : ''));
    const base = r.outcome === 'failed'
      ? { ok: false, state: 'failed', msg: (r.failed.cars ? '有 ' + r.failed.cars + ' 张单写入失败' : '写后复读盖章行数与回执对不上') + '，已盖上 ' + r.cars + ' 单，请重传同一个压缩包再核销一次（已盖的不会重复盖）。' }
      : { ok: true, state: r.outcome };
    return Object.assign(base, { applied: r, verdict: rec.verdict }, lo === 'ok' ? {} : { auditMiss: true });   // 2026-09-27 73
  }
  if (_act === 'invoiceUnapply') {
    const who = await whoami();
    if (!who) return { ok: false, msg: '账号未启用，不能撤销核销' };
    let buf;
    try { const d = await cloud.downloadFile({ fileID: event.fileID }); buf = d.fileContent; }
    catch (e) { return { ok: false, msg: '下载文件失败，请重新上传这批发票压缩包。' }; }
    if (!buf || buf.length < 4 || !(buf[0] === 0x50 && buf[1] === 0x4B)) {
      return { ok: false, msg: '这不是压缩包，无法撤销。' };
    }
    let pkg;
    try { pkg = parseInvoiceZip(buf); } catch (e) { return { ok: false, msg: '压缩包解不开：' + String(e.message || e) }; }
    if (!pkg.linesData || !pkg.linesData.lines.length || !pkg.handover || !pkg.handover.invoices.length) {
      return { ok: false, msg: '发票内容不完整，认不出是哪一批。请上传当初核销用的那个完整压缩包。' };
    }
    const period2 = pkgPeriod(pkg);
    if (!period2 || period2.bad) return { ok: false, msg: period2 ? '结算区间「' + period2.bad + '」认不出，无法撤销。' : '没识别到结算区间，无法撤销。' };
    // 撤销不做三方对账校验：对不平恰恰是要撤的常见原因
    const r2 = await unapplyInvoice(pkg, period2, who, _csScope);
    if (r2.failed && r2.failed.cars > 0) return { ok: false, state: 'failed', unapplied: r2, frozenKept: r2.frozenKept, failed: r2.failed, msg: '有 ' + r2.failed.cars + ' 张单撤销写入失败，已撤 ' + r2.cars + ' 单，请重传同一个压缩包再撤一次。' };
    if (!r2.items) return { ok: false, state: r2.state, frozenKept: r2.frozenKept, failed: r2.failed, msg: r2.frozenKept ? '这批发票剩下的核销记录在封账单上，按规矩不撤（' + r2.frozenKept + ' 行）。' : (r2.failed.cars ? '撤销没成功：' + r2.failed.cars + ' 张单写入失败，请重试。' : '这批发票没有可撤销的核销记录（可能已经撤过，或核销的是另一批）。') };
    const lo = await oplog(who, _role, '撤销进项发票认领',
      '结算区间 ' + (period2.start || '') + ' 至 ' + (period2.end || ''));
    return Object.assign({ ok: true, unapplied: r2 }, lo === 'ok' ? {} : { auditMiss: true });   // 2026-09-27 73
  }
  return { ok: false, msg: '不认识的操作：' + _act };
}
// 2026-10-30 202-服2、202-服3：集采分公司、建投物贸本部（物资贸易总部）的业务经理、物采、库管、领导（运维除外）
//   与 api/index.js 的 consignUnitOf 同口径；清单与 orgunits.js 的 CONSIGN_UNITS 同文，改一边要改另一边
const CONSIGN_UNITS_X = require('./orgunits.js').CONSIGN_UNITS;   // 问499-G：走 orgunits 配置，不再手写
// ---------- 问600：集采「出入库单」按批导出（入库单、实提出库单）----------
//   批次存 settle_batches（只云函数读写，客户端不直读）：每次集采回填建龙结算单、真贴上价的行记成一批；上线前已回填的行第一次查批时按导入补建一次。
//   出入库单的入库行只认批里记下的行；出库行从本单位库房已填完数的出库单里（wxStatus 为 kconfirm／done 或 wbConfirmed），按炉批号、对不上按先进先出落到入库行（iobill.allocate）。
const IOB = require('./iobill.js');
const IOB_COL = 'settle_batches';
const ECOL = require('./ensurecol.js');   // 问686-③：settle_batches 首次使用不存在就自动建；建不成抛中文错
const iobCol = function (fn) { return ECOL.withCol(db, IOB_COL, fn); };
const IOB_ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
const IOB_NOPE = '出入库单只给物采和运维';
const IOB_SELF = '山晋自营';   // 问1299-06：三本账各记各的出入库单，自营一本用这个名当 unit；货主库里是空
function iobStockOwner(scope) { return scope === IOB_SELF ? '' : scope; }
// 问1299-06：入库单号前缀各账各一套，不让三本账的单号撞在一起
function iobNoPrefix(scope) { return scope === IOB_SELF ? 'SJ' : (scope === require('./twobooks.js').HQ_UNIT ? 'BB' : 'JC'); }
const IOB_MISS = '没有这一批，或无权查看';
function iobUnitKey(unit) { return require('crypto').createHash('md5').update(String(unit || '')).digest('hex').slice(0, 8); }
function iobDates(lines) { return Array.from(new Set((lines || []).map(l => String((l && l.date) || '')).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)))).sort(); }
function iobYmdOf(t) {
  const ms = t instanceof Date ? t.getTime() : (t && t.$date ? Number(t.$date) : Date.parse(String(t || '')));
  if (!isFinite(ms)) return '';
  const d = new Date(ms + 8 * 3600 * 1000);
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}
function iobMs(t) { const ms = t instanceof Date ? t.getTime() : (t && t.$date ? Number(t.$date) : Date.parse(String(t || ''))); return isFinite(ms) ? ms : 0; }
async function iobAdd(doc) {
  try { await iobCol(function () { return db.collection(IOB_COL).add({ data: doc }); }); return 'ok'; }
  catch (err) { if (err && Number(err.errCode) === -502001) return 'dup'; throw err; }   // 同键已有＝上一次已记上
}
// 记一批：_id 取这次请求编号，重放不重记
async function ioBatchSave(unit, lines, who, rid) {
  const seen = {}, ls = [];
  (lines || []).forEach(l => {
    const k = String(l.orderId) + '#' + Number(l.itemIndex);
    if (seen[k] || !l.orderId || !(Number(l.itemIndex) >= 0)) return;
    seen[k] = 1; ls.push({ orderId: String(l.orderId), itemIndex: Number(l.itemIndex), date: String(l.date || ''), w: Number(l.w || 0), p: Number(l.p || 0) });   // 问600 第二批裁 3：存回填当时的重量、单价快照
  });
  if (!ls.length) return 'none';
  const id = 'iob_' + (IOB_ID_RE.test(String(rid || '')) && String(rid).length <= 60 ? String(rid) : ('t' + Date.now().toString(36) + require('crypto').randomBytes(4).toString('hex')));
  const dates = iobDates(ls);
  return await iobAdd({ _id: id, unit: String(unit), kind: 'import', at: new Date(), ymd: beijingYMD(), title: IOB.batchTitle(dates), dates: dates.length ? [dates[0], dates[dates.length - 1]] : [],
    lines: ls, by: String(who || ''), byOpenid: maskOid(cloud.getWXContext().OPENID), reqId: String(rid || '') });
}
// 本单位单据池：入库单全部；出库单只要库房已填完数的（问363：数量以库房填的数为准）；直发单不进；别家、对接单位寄存（stockHost）不进
async function ioPool(scope) {
  const ins = [], outs = [];
  let last = '';
  for (let guard = 0; guard < 200; guard++) {
    const cond = { voided: _.neq(true), mode: _.in(['in', 'out']) };
    if (iobStockOwner(scope)) cond.stockOwner = scope;   // 自营货主是空（有的单没这个字段），不按等值查，靠 docInScope 滤
    if (last) cond._id = _.gt(last);
    const r = await db.collection('orders').where(cond).orderBy('_id', 'asc').limit(1000).get();
    const rows = (r && r.data) || [];
    rows.forEach(o => {
      if (!docInScope(o, iobStockOwner(scope))) return;   // 问1299-06：自营名换成空再判
      if (o.mode === 'in') ins.push(o);
      else if (o.mode === 'out' && (['kconfirm', 'done'].indexOf(String(o.wxStatus || '')) >= 0 || o.wbConfirmed === true)) outs.push(o);
    });
    if (rows.length < 1000) break;
    last = String(rows[rows.length - 1]._id);
  }
  return { ins: ins, outs: outs };
}
async function ioBatchList(scope) {
  const out = [];
  for (let skip = 0; skip < 5000; skip += 100) {
    const r = await iobCol(function () { return db.collection(IOB_COL).where({ unit: scope, kind: _.in(['import', 'legacy']) }).orderBy('at', 'desc').orderBy('_id', 'desc').skip(skip).limit(100).get(); });
    const rows = (r && r.data) || [];
    rows.forEach(x => out.push(x));
    if (rows.length < 100) break;
  }
  return out;
}
// 编号：JC-RK-年月＋上半月 A／下半月 B；同一编号前缀第二次起按导入先后加序（2、3…）保唯一（审核裁 1）
function ioNoMap(list) {
  const groups = {};
  list.slice().sort((a, b) => iobMs(a.at) - iobMs(b.at) || (String(a._id) < String(b._id) ? -1 : 1)).forEach(b => {
    const base = String(b._id).indexOf('iobm_') === 0 ? IOB.manualNoBase(b.dates || []) : IOB.inNoBase(b.dates || []);
    (groups[base] = groups[base] || []).push(b._id);
  });
  const map = {};
  Object.keys(groups).forEach(base => groups[base].forEach((id, k) => { map[id] = k ? base + (k + 1) : base; }));
  return map;
}
// 上线前已回填的行补建批次（审核裁 5）：每单位只补一次（标记 iobf_）；按导入（单上 reqTrail 对上「回填建龙结算单」操作日志的编号）分批，分不出的按业务日期半月成一批
//   第二批裁 4：只对上一次回填的归那一次；对上多次（分不出是哪次）的按半月分批，不许全归最晚一次
async function ioBackfill(scope, pool, list) {
  const mk = 'iobf_' + iobUnitKey(scope);
  const got = await iobCol(function () { return db.collection(IOB_COL).where({ _id: mk }).limit(1).get(); });
  const marked = ((got && got.data) || []).length > 0;   // 已做过一次：仍可重跑，只补还没进任何批的行（批次没记上的漏网行）
  const covered = {};
  list.forEach(b => (b.lines || []).forEach(l => { const k = String(l.orderId) + '#' + Number(l.itemIndex); (covered[k] = covered[k] || []).push({ b: b, l: l }); }));
  const todo = [];
  pool.ins.forEach(o => (o.items || []).forEach((it, i) => {
    if (!it || it.settled !== true || !(Number(it.costPrice) > 0)) return;
    const cs = covered[String(o._id) + '#' + i];
    if (cs) {
      // 问698-3：已进过批的行，只有「撤销结算后改成人工结算」的才要进新批——旧批照快照列、不跟着改（batchView 见下一批就取快照，备注「已红冲，重结见 X 批」）。
      //   判据：现在是人工结算，且最近一次含这行的批不是人工批，或是人工批但快照的吨数、单价跟现在不同。建龙回填重结的走 ioBatchSave，不在这里。
      if (it.settleBy !== 'manual') return;
      const last = cs.slice().sort((a, b) => iobMs(a.b.at) - iobMs(b.b.at) || (String(a.b._id) < String(b.b._id) ? -1 : 1)).pop();
      const sameSnap = Math.round(Number(last.l.w) * 1000) === Math.round(Number(it.weight) * 1000) && Number(last.l.p) === Number(it.costPrice);
      if (String(last.b._id).indexOf('iobm_') === 0 && sameSnap) return;
    }
    todo.push({ o: o, i: i });
  }));
  const rids = Array.from(new Set([].concat.apply([], todo.map(x => Array.isArray(x.o.reqTrail) ? x.o.reqTrail.map(String) : []))));
  const ops = {};
  for (let k = 0; k < rids.length; k += 100) {
    const r = await db.collection('oplogs').where({ act: '回填建龙结算单', reqId: _.in(rids.slice(k, k + 100)) }).limit(100).get();
    ((r && r.data) || []).forEach(x => { ops[String(x.reqId)] = x; });
  }
  const bat = {};
  todo.forEach(x => {
    // 问600：人工结算行（settleBy 为 manual）不是建龙结算单回填，不进「建龙结算单 N 月」批，单独成「采购人工结算 N 月」批（按月，批号前缀 iobm_；判据只看 settleBy）
    if (x.o.items[x.i].settleBy === 'manual') {
      const md = String(x.o.date || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(md)) return;
      const mid = 'iobm_' + iobUnitKey(scope) + '_' + md.slice(0, 4) + md.slice(5, 7);
      const ml = (x.o.logs || []).filter(g => g && g.act === '采购人工结算').map(g => iobMs(g.t)).sort().pop();
      const mb = bat[mid] = bat[mid] || { _id: mid, lines: [], at: null };
      const mat = ml ? new Date(ml) : null;
      if (!mb.at || (mat && iobMs(mat) > iobMs(mb.at))) mb.at = mat;
      mb.lines.push({ orderId: String(x.o._id), itemIndex: x.i, date: md, w: Number(x.o.items[x.i].weight || 0), p: Number(x.o.items[x.i].costPrice || 0) });
      return;
    }
    const hit = [];
    (Array.isArray(x.o.reqTrail) ? x.o.reqTrail : []).forEach(rid => { const c = ops[String(rid)]; if (c && hit.indexOf(c) < 0) hit.push(c); });
    const op = hit.length === 1 ? hit[0] : null;
    const date = String(x.o.date || '');
    let id, at;
    if (op && IOB_ID_RE.test(String(op.reqId)) && String(op.reqId).length <= 60) { id = 'iob_' + op.reqId; at = op.t; }
    else {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;   // 没有业务日期的行分不进任何一批，不编
      id = 'iobh_' + iobUnitKey(scope)   // 独立前缀：回填批是 iob_＋请求编号，请求编号不能占掉补建批号（隔离审查存疑 1）
         + '_' + date.slice(0, 4) + date.slice(5, 7) + (Number(date.slice(8)) <= 15 ? 'A' : 'B');
      const lg = (x.o.logs || []).filter(g => g && g.act === '结算回填').map(g => iobMs(g.t)).sort().pop();
      at = lg ? new Date(lg) : null;
    }
    const b = bat[id] = bat[id] || { _id: id, lines: [], at: at };
    if (!b.at || (at && iobMs(at) > iobMs(b.at))) b.at = at;
    const it0 = (x.o.items || [])[x.i] || {};
    b.lines.push({ orderId: String(x.o._id), itemIndex: x.i, date: date, w: Number(it0.weight || 0), p: Number(it0.costPrice || 0) });
  });
  if (marked && !todo.length) return false;
  if (marked && !Object.keys(bat).length) return false;
  // 问658：已生成的批（编号、批名、日期区间、行）一字不动；漏网行只进「新追加的批」，按导入序追加编号（补建批号加 _2、_3…，at 取当下，排在已有批之后，已有批的 A／B／B2 编号不后移）
  const have = {};
  list.forEach(b => { have[String(b._id)] = 1; });
  const jobs = [];
  Object.keys(bat).forEach(id => {
    if (!have[id]) { jobs.push(bat[id]); return; }
    if (id.indexOf('iobm_') === 0) { let n = 2; while (have[id + '_' + n]) n++; const nid = id + '_' + n; have[nid] = 1; jobs.push({ _id: nid, lines: bat[id].lines, at: new Date() }); return; }   // 问600：人工批同理只追加新批
    const half = {};
    bat[id].lines.forEach(l => { const d = String(l.date); const k = d.slice(0, 4) + d.slice(5, 7) + (Number(d.slice(8)) <= 15 ? 'A' : 'B'); (half[k] = half[k] || []).push(l); });
    Object.keys(half).sort().forEach(k => {
      const root = 'iobh_' + iobUnitKey(scope) + '_' + k;
      let n = 2; while (have[root + '_' + n]) n++;
      const nid = root + '_' + n; have[nid] = 1;
      jobs.push({ _id: nid, lines: half[k], at: new Date() });
    });
  });
  // 问698-5：补建的批 at 一律取当前时间（本次内按原发生先后错开 1 毫秒，保持先后次序）——批号（ioNoMap）按 at 排，补建批带历史时间会插到已发批的前面，把已发批号往后顶。
  //   ymd（制单日期显示）仍取历史时刻，不影响显示。
  const histOf = b => { const dts = iobDates(b.lines); return b.at ? (b.at instanceof Date ? b.at : new Date(iobMs(b.at))) : new Date(Date.parse(dts[dts.length - 1] + 'T12:00:00+08:00')); };
  jobs.sort((a, b) => (iobMs(histOf(a)) - iobMs(histOf(b))) || (String(a._id) < String(b._id) ? -1 : 1));
  const nowMs = Date.now();
  let jobK = 0;
  for (const b of jobs) {
    const id = b._id, dates = iobDates(b.lines);
    const hist = histOf(b), at = new Date(nowMs + (jobK++));
    await iobAdd({ _id: id, unit: scope, kind: 'legacy', at: at, ymd: iobYmdOf(hist), title: id.indexOf('iobm_') === 0 ? IOB.manualTitle(dates) : IOB.batchTitle(dates), dates: dates.length ? [dates[0], dates[dates.length - 1]] : [],
      lines: b.lines, by: '补建', byOpenid: '', reqId: (id.indexOf('iobh_') === 0 || id.indexOf('iobm_') === 0) ? '' : id.slice(4) });   // 并发撞号回 dup：不并入，下次重跑再补
  }
  if (!marked) await iobAdd({ _id: mk, unit: scope, kind: 'mark', at: new Date(), n: Object.keys(bat).length });
  return true;
}
async function ioRun(act, event, scope, me) {
  const pool = await ioPool(scope);
  let list = await ioBatchList(scope);
  if (await ioBackfill(scope, pool, list)) list = await ioBatchList(scope);
  const alloc = IOB.allocate(pool.ins, pool.outs);
  const noMap = ioNoMap(list);
  Object.keys(noMap).forEach(k => { noMap[k] = String(noMap[k]).replace(/^JC-RK/, iobNoPrefix(scope) + '-RK'); });   // 问1299-06
  // 第二批裁 3：同一行进过多批（红冲后重结）——前面的批照回填当时快照列、备注「已红冲，重结见 X 批」，X＝下一次含这行的批
  const ctx = { next: {}, noOf: noMap };
  const seq = {};
  list.slice().sort((a, b) => iobMs(a.at) - iobMs(b.at) || (String(a._id) < String(b._id) ? -1 : 1)).forEach(b => {
    (b.lines || []).forEach(l => { const k = String(l.orderId) + '#' + Number(l.itemIndex); (seq[k] = seq[k] || []).push(String(b._id)); });
  });
  Object.keys(seq).forEach(k => seq[k].forEach((id, i) => { if (i + 1 < seq[k].length && seq[k][i + 1] !== id) ctx.next[id + '|' + k] = seq[k][i + 1]; }));
  if (act === 'ioBatches') {
    const rows = [];
    list.forEach(b => {
      const v = IOB.batchView(b, pool.ins, alloc, ctx);
      if (!v.inRows.length) return;
      rows.push({ id: String(b._id), title: String(b.title || IOB.batchTitle(b.dates || [])), ymd: String(b.ymd || ''), no: noMap[b._id] || '',
        inT: Math.round(v.inT * 1000) / 1000, outT: Math.round(v.outT * 1000) / 1000, amountWan: v.amountWan, inN: v.inRows.length, outN: v.outs.length });
    });
    return { ok: true, total: rows.length, batches: rows };
  }
  // ioExport
  const bid = String((event && event.batchId) || ''), kind = String((event && event.kind) || '');
  if (!IOB_ID_RE.test(bid) || (kind !== 'in' && kind !== 'out')) return { ok: false, msg: IOB_MISS };
  const b = list.find(x => String(x._id) === bid && String(x.unit) === scope);
  if (!b) return { ok: false, msg: IOB_MISS };
  const view = IOB.batchView(b, pool.ins, alloc, ctx);
  if (!view.inRows.length) return { ok: false, msg: IOB_MISS };
  const whs = [];
  view.inRows.forEach(r => { const w = String(r.o.warehouse || '').trim(); if (w && whs.indexOf(w) < 0) whs.push(w); });
  // 问907 裁定①：集采出入库单一律表2 样式（iobill907.js、模板 iobill-tpl907.xlsx，只填数据），不带 tpl 也是表2，不留老模板入口；老 iobill.js 只剩取数、拆包、FIFO 配对等纯函数被引用
  const tpl = require('fs').readFileSync(require('path').join(__dirname, 'iobill-tpl907.xlsx'));
  const meta = { owner: scope, dates: b.dates || [], noBase: noMap[b._id] || '', warehouse: whs.join('、'), maker: String((me && me.name) || '') };
  const book = require('./iobill907.js').buildBook907(tpl, kind, view, meta);
  let up; try { up = await cloud.uploadFile({ cloudPath: 'exports/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.xlsx', fileContent: book.buf }); } catch (e) { return { ok: false, msg: '暂时办不了，请稍后再试' }; }
  await oplog(String((me && me.name) || ''), String((me && me.role) || ''), kind === 'in' ? '导出入库单' : '导出实提出库单', String(b.title || '') + ' ' + (noMap[b._id] || ''));
  const fname = (kind === 'in' ? '入库单' : '实提出库单') + '-' + String(b.title || '建龙结算单').replace(/\s+/g, '') + (noMap[b._id] ? '-' + noMap[b._id] : '') + '.xlsx';
  return { ok: true, fileID: up.fileID, fileName: fname };
}
async function csUnitOfCaller() {
  try {
    const u = await findActive(cloud.getWXContext().OPENID);
    return u && ['sales', 'purchase', 'keeper', 'boss'].indexOf(u.role) >= 0 && CONSIGN_UNITS_X.indexOf(String(u.orgUnit || '')) >= 0 ? String(u.orgUnit) : '';
  } catch (e) { throw new Error('暂时读不到账号信息，请稍后再试'); }   // 2026-11-02 问452：读人失败即关，不回落成看三家
}
exports.main = async (event) => {
  try {
    // 2026-10-04 文件类 R1 d730：action 只认字符串（没传按 parse）——原来 String(['lookupStock']) 过了岗位闸和目录闸，后面 === 一个不中，掉进默认 parse 拿走采购单价
    if (!event || typeof event !== 'object') return { ok: false, msg: '不认识的操作' };
    if (event.action !== undefined && event.action !== null && typeof event.action !== 'string') return { ok: false, msg: '不认识的操作' };
    // 统一门禁：所有动作（查库存 / 识别 / 解析 / 导入）都要求已启用账号。
    // 否则任何拿到 openid 的人都能调 parse 拖走全部采购单，或反复调 OCR 烧钱。
    // 写操作下面各自还留着 whoami 判断，冗余但无害，作双保险。
    const _who = await whoami();
    if (!_who) return { ok: false, msg: '账号未启用，无权操作' };
    // 客户角色：结算/发票/识别一律无权，直接挡死（前端也不给入口，这是服务端兜底）
    const _role = await myRole();
    if (_role === 'guest') return { ok: false, msg: '客户账号无权访问结算与发票功能' };
    // 2026-08-30 拆岗：每个动作归哪个岗，一张表说清，和 api 那边一条线。
    // 识别/解析这类只读动作也按岗收——业务经理去识别建龙指导价没有意义，
    // 而且识别完页面会引导他往下走，走到写库那步才被拦，白费一次 OCR 调用。
    // 没列进来的（sniff、lookupStock）三个业务岗都能用。
    const ACTION_ROLE = {
      // 物采：对建龙那一头
      ocrPrice: 'purchase', priceParse: 'purchase', ocrMill: 'purchase',
      shipParse: 'purchase', shipImport: 'purchase',
      apply: 'purchase',   // 2026-09-27 74：create 下线
      invoiceParse: 'purchase', invoiceApply: 'purchase', invoiceUnapply: 'purchase', invoiceOverdue: 'purchase',
      // parse 是解析建龙结算单/发货表的默认分支，返回里带全部采购车牌、含税单价、金额、税额。
      // 漏进这张表的话，库管和业务经理构造一次调用就能把采购成本全拉走（2026-08-30 巡检抓到）。
      parse: 'purchase',
      // 业务经理：对客户那一头
      planParse: 'sales', outParse: 'sales',   // 2026-09-27 74：outImport 下线（outParse 识别留着）
      ocrSaleQuote: 'sales', saleQuoteParse: 'sales',
      ocrSaleInvoice: 'sales', saleInvoiceParse: 'sales',
      // 库管：实物凭证
      ocrOutBill: 'keeper', warehouseRecon: 'keeper',
      stmtSniff: 'keeper', stmtExport: 'keeper', stmtRecon: 'keeper', stmtLog: 'keeper',   // 问162-03：对账单逐行对；岗位见下面 ROLE_MULTI（库管、业务经理自己客户、公司领导、运维）
      ioBatches: 'purchase', ioExport: 'purchase',   // 问600：集采出入库单（只集采物采；运维以「集采」为当前单位时可用，见下面单位闸）
      // 三个业务岗都能用的只读动作。必须列进来——下面是 fail-closed，不在表里的一律拒
      sniff: '*', lookupStock: '*'
    };
    const ROLE_MSG = {
      purchase: '此操作仅限物采',
      sales:    '此操作仅限业务经理',
      keeper:   '此操作仅限库管和运维'
    };
    // 三个岗各干各的，互不兼任（2026-08-30 用户定：「库管还是干库管的活儿」）。
    // 临时顶班走运维账号，不靠让某个岗兼别人的活来解决。
    // fail-closed：不在归岗表里的 action 一律拒。以前 _need 为 undefined 就跳过检查，
    // 传个乱写的 action 会一路落到文件末尾的默认 parse 分支，把采购单价、金额全拉走
    // （2026-09-02 通篇查抓到；2326 行那句「堵上了」只堵了 action==='parse' 这一种写法）。
    const _act = event.action || 'parse';
    // 2026-09-27 第 74 条（审核 5dv ①）：结算单补录 create、导入出库清单 outImport 下线——不查编号、不读开关、不取号、不写任何库，各态同一句
    if (_act === 'create' || _act === 'outImport') return { ok: false, msg: '这个功能已停用' };
    // hasOwnProperty：action 传 constructor 之类时别摸到对象原型上去（否则运维会一路落到默认 parse 分支）
    const _need = Object.prototype.hasOwnProperty.call(ACTION_ROLE, _act) ? ACTION_ROLE[_act] : '';
    if (!_need) return { ok: false, msg: '不认识的操作：' + _act };
    // '*' 只放三个业务岗和运维（闻喜库、领导不用这些）
    if (_need === '*' && ['purchase', 'sales', 'keeper', 'admin'].indexOf(_role) < 0) return { ok: false, msg: '此操作仅限业务岗' };
    // 问162-03：对账两个动作多岗可用——库管（吨）、业务经理（只看自己客户，价差列才给）、公司领导（boss，单位范围的不给）、运维；warehouseRecon 台账对账只对公司领导放开，业务经理不开（台账不分客户）
    const ROLE_MULTI = { warehouseRecon: ['boss'], stmtSniff: ['boss', 'sales'], stmtExport: ['boss', 'sales'], stmtRecon: ['boss', 'sales'], stmtLog: ['boss', 'sales'] };
    if (_need !== '*' && _role !== _need && _role !== 'admin' && !((ROLE_MULTI[_act] || []).indexOf(_role) >= 0)) {
      return { ok: false, msg: ROLE_MSG[_need] };
    }
    // 问358（已被问524／753／1025 取代，问1052-18 只改注释）：本部物采原先不做回填核销；现在集采、本部都照贸易开放，只在本单位寄存单范围内算（见下一条），寄存单在 matchRows／settleAggInPeriod 里按范围滤
    // 问524：集采分公司照贸易开放结算单回填、发票核销，只在本单位寄存单范围内算（_csScope），本部现状不动
    let _csScope = '';
    if (['parse', 'apply', 'invoiceParse', 'invoiceApply', 'invoiceUnapply', 'invoiceOverdue', 'shipParse'].indexOf(_act) >= 0) {   // 2026-11-12 问1004 W4-1／W4-2：超期未开票、发货表预览也按本账范围算
      const _csu = await csUnitOfCaller();
      if (_csu) _csScope = _csu;
      else { const _tu = await findActive(cloud.getWXContext().OPENID).catch(function () { return null; }); if (_tu && require('./twobooks.js').hqOk(_tu, String(event.book || ''))) _csScope = require('./twobooks.js').HQ_UNIT; else if (_tu && _tu.role === 'admin' && CONSIGN_UNITS_X.indexOf(String(event.book || '')) >= 0) _csScope = String(event.book); }   // 问1299-08：运维点名集采／本部，读写（回填、核销、撤销、发货表）一律落在那本账，不再静默落自营   // 问1025：贸易的人点名 book＝本部才算本部一本（一次一本，不合计）；点集采照旧只算自营；问1004-36：运维点集采／本部，只读 parse 按那本账算（写动作不放）
      //   问753（问524／526 本部同集采）：集采、本部都照贸易开放，只在本单位寄存单范围内算
    }
    // 2026-10-10 T 路（Codex 终审 P1-2）：共同停写闸——switches/entry 全停、或 pause.<动作名> 单停；识别、解析、查库存这类读照常；
    // 在占编号、读文件、写库之前回「系统维护中」，零业务副作用。开关读不到按停；newGate 只管旧前端那一道，不等于全停
    if (await WG.stopped(cloud.database(), 'settle', _act)) return { ok: false, msg: WG.MSG };
    // 2026-09-27 审核 5ev 第 82 条②（选甲）：settle 四个写钱写库存的动作，旧前端（没带 _fv 2）——新门槛开关开着回「请更新」，关着窗口期停回「系统维护中」
    if (SETTLE_OLD_STOP.indexOf(_act) >= 0 && !(Number(event._fv) >= 2)) {
      let gateOn = false;
      try { const g = await db.collection('switches').where({ _id: 'newGate' }).limit(1).get(); gateOn = (((g && g.data) || [])[0] || {}).open === true; } catch (err) { gateOn = false; }
      return { ok: false, msg: gateOn ? '请更新小程序后再试' : '系统维护中，稍后再试' };
    }
    // 2026-09-27 第 74 条（规格-74 §3.2、§4）：新前端这四个必带编号，缺了拒；带了走编号（占位、回放、完成点）
    // 2026-10-04 文件类 R0 d730：读文件的动作只认本页上传目录下的文件（见 SETTLE_FILE_DIRS）；不读库、不下载、不调识别
    const _fileBad = Object.prototype.hasOwnProperty.call(SETTLE_FILE_DIRS, _act) && !settleFileOk(_act, event.fileID, cloud.getWXContext().OPENID);
    if (SETTLE_REQ_MUST.indexOf(_act) >= 0) {
      if (event.reqId === undefined || event.reqId === null || event.reqId === '') return { ok: false, msg: '这次提交缺编号，请重新提交' };
      if (_fileBad) return { ok: false, msg: '只能处理本页刚上传的文件，请重新上传' };
      return await settleRun(_act, event, _who, _role, _csScope);
    }
    if (_fileBad) return { ok: false, msg: '只能处理本页刚上传的文件，请重新上传' };
    // 问600／问1299-06：出入库单三本账都开、各记各的——物采按本人所属账（集采、本部的物采只本单位；贸易分公司物采自营，点名本部才是本部）；运维（问353）按当前选的账（event.unit，山晋自营／集采分公司／物资贸易总部）；别的岗一律拒
    if (_act === 'ioBatches' || _act === 'ioExport') {
      const me = await findActive(cloud.getWXContext().OPENID);
      if (!me) return { ok: false, msg: '账号未启用，无权操作' };
      let scope = '';
      const evU = typeof event.unit === 'string' ? event.unit : '';
      if (me.role === 'admin') scope = (CONSIGN_UNITS_X.indexOf(evU) >= 0 || evU === IOB_SELF) ? evU : '';
      else if (me.role === 'purchase') {
        const cu = await csUnitOfCaller();
        if (cu) scope = (String(me.orgUnit || '') === cu && (!evU || evU === cu)) ? cu : '';   // 点名别账一律拒
        else if (require('./twobooks.js').hqOk(me, evU)) scope = evU;
        else scope = (!evU || evU === IOB_SELF) ? IOB_SELF : '';   // 自营：点名别账（集采、本部）一律拒，不静默落回自营
      }
      if (!scope) return { ok: false, msg: IOB_NOPE };
      return await ioRun(_act, event, scope, me);
    }
    // 查库存：清单里的规格逐条对当前结存，只报有无 / 在库多少吨
    if (_act === 'lookupStock') {
      const isImg = !!event.isImage;
      let texts = [];
      const unknownRows = [];   // 2026-10-17 N23：表里有数、却没认出规格的行（第几行从 1 数）；图片按识别块没有行号，不算
      const qtyByLabel = {};    // 2026-10-17 N23：清单自带的吨数，只对 Excel 取、只认表头含「吨／重」（吨数、重量、净重）的那一列；同规格多行相加；取不到就不给，不拿别的列凑
      if (isImg) {
        const cells = await ocrImage(event.fileID);
        texts = cells.map(c => c.text);
      } else {
        const raw = await readSheet(event.fileID);
        let qCol = -1, qHead = -1;
        for (let hi = 0; hi < raw.length && qCol < 0; hi++) {
          (raw[hi] || []).forEach((c, ci) => {
            if (qCol < 0 && c !== null && c !== undefined && /吨|重/.test(String(c)) && !reqSpecTokens([String(c)]).length) { qCol = ci; qHead = hi; }
          });
        }
        raw.forEach((row, ri) => {
          if (qCol >= 0 && ri > qHead) {
            const rt = reqSpecTokens((row || []).map(c => String(c === null || c === undefined ? '' : c)));
            const qv = row[qCol];
            if (rt.length === 1 && qv !== '' && qv !== null && qv !== undefined && Number.isFinite(Number(qv))) {
              qtyByLabel[rt[0].label] = (qtyByLabel[rt[0].label] || 0) + Number(qv);
            }
          }
          const cellsOf = [];
          (row || []).forEach(c => { if (c !== '' && c !== null && c !== undefined) { texts.push(String(c)); cellsOf.push(String(c)); } });
          if (cellsOf.some(t => /\d/.test(t)) && !reqSpecTokens(cellsOf).length) unknownRows.push({ row: ri + 1 });
        });
      }
      const reqs = reqSpecTokens(texts);
      if (!reqs.length) {
        return { ok: false, msg: isImg
          ? '没从图片里认出钢筋规格（形如 Φ14×12000）。换张更清楚的，或改传 Excel 清单。'
          : '没从表里认出钢筋规格（形如 Φ14×12000）。确认清单里有「规格」这一列。' };
      }
      let stock;
      try { const csuL = await csUnitOfCaller(); stock = await stockBySpec(csuL ? csuL : (_role === 'keeper' || _role === 'admin' ? undefined : '')); }   // 问452：集采、本部只算本单位寄存；自营人员只算自营；库管看库房全部；问454：运维看三家
      catch (err) { if (err && err.tooMany) return { ok: false, msg: '库存单据太多，这次没读全，请联系管理员' }; throw err; }   // A1 ③：超限失败关闭，不给半截结存
      const rows = reqs.map(q => {
        const exact = stock[q.cat + '|' + q.dia + '|' + q.len] ? stock[q.cat + '|' + q.dia + '|' + q.len].weight : 0;
        const others = [];
        let diaTotal = 0;
        Object.keys(stock).forEach(k => {
          const s = stock[k];
          if (s.cat === q.cat && s.dia === q.dia) {
            diaTotal += s.weight;
            if (s.len !== q.len && s.weight > 0.0005) {
              others.push({ spec: s.spec, weight: Number(s.weight.toFixed(3)) });
            }
          }
        });
        const out = {
          label: q.label,
          has: exact > 0.0005,
          stock: Number(Math.max(0, exact).toFixed(3)),
          others: others,
          hasOther: others.length > 0 && exact <= 0.0005
        };
        if (Object.prototype.hasOwnProperty.call(qtyByLabel, q.label)) out.qty = Number(qtyByLabel[q.label].toFixed(3));
        return out;
      });
      return { ok: true, rows: rows, total: rows.length, hit: rows.filter(r => r.has).length, unknown: unknownRows.length, unknownRows: unknownRows.slice(0, 200) };
    }

    // 上传口只有一个：先认这是哪张表，再走对应的路
    if (_act === 'ocrPrice') {
      const items = await ocrImage(event.fileID);
      const r = parsePriceImage(items);
      if (!r.rows.length) {
        return { ok: false, msg: '没能从图片里认出报价行。请确认这是每日指导价表、拍全拍清；也可以在「指导价」页手动录入。' };
      }
      return {
        ok: true,
        rows: r.rows,
        noHeader: r.noHeader,
        sheetDate: r.sheetDate,
        stat: {
          total: r.rows.length,
          cats: ['螺纹钢', '盘螺', '高线'].map(c => ({
            cat: c, n: r.rows.filter(x => x.category === c).length
          })).filter(x => x.n)
        }
      };
    }

    if (_act === 'ocrMill') {
      const items = await ocrImage(event.fileID);
      const r = parseMillImage(items);
      if (!r.rows.length) {
        return { ok: false, msg: '没能从图片认出库存行。请确认这是建龙库存表、拍全拍清；也可在库存页手动更新。' };
      }
      return { ok: true, rows: r.rows, sheetDate: r.sheetDate };
    }

    if (_act === 'ocrSaleInvoice') {
      const cells = await ocrImage(event.fileID);
      const r = parseSaleInvoiceImage(cells);
      if (!r.no) {
        return { ok: false, msg: '没能从这张图上认出发票号码。回填到单据上的就是票号，认不出就不能往下走——请把整张发票拍全拍正（发票号码那一行要清楚），或改用税控系统导出的开票文件。' };
      }
      return { ok: true, invoices: [r] };
    }

    if (_act === 'saleInvoiceParse') {
      const res = await cloud.downloadFile({ fileID: event.fileID });
      const buf = res.fileContent;
      const isZip = buf.length > 2 && buf[0] === 0x50 && buf[1] === 0x4B && /\.zip$/i.test(String(event.fileName || ''));
      let invoices;
      try { invoices = parseSaleInvoiceFile(buf, isZip); } catch (e) { return { ok: false, msg: String(e.message || e) }; }   // 问894：取不到的数停下点名，不按 0 记
      if (!invoices.length) {
        return { ok: false, msg: '未识别到发票，请上传税控系统导出的开票数据表（含「发票号码」列）或发票照片' };
      }
      return { ok: true, invoices: invoices };
    }

    if (_act === 'ocrOutBill') {
      const cells = await ocrImage(event.fileID);
      const r = parseOutBillImage(cells);
      if (!r.rows.length) {
        // 原来这里一律回「这张单是横的，竖着拍会认不准」。用户拍得又正又清楚照样报这句，
        // 等于把人往错的方向支（2026-08-31）。现在把图上真读到的字带回去，
        // 认不出是因为什么，看一眼提示条就知道，不用猜。
        const seen = (r.lines || []).filter(function (x) { return /\d/.test(x); }).slice(0, 4);
        return { ok: false,
          msg: r.notOutBill
            || ('没认出明细，下面几行手工填一样能传。'
                + (seen.length ? '图上读到：' + seen.join(' ／ ') : '图上一个数字都没读到，可能是反光或太糊，重拍一张试试。')),
          lines: (r.lines || []).slice(0, 12) };
      }
      return { ok: true, bill: r };
    }

    if (_act === 'ocrSaleQuote') {
      const cells = await ocrImage(event.fileID);
      const r = parseQuoteImage(cells);
      if (!r.rows.length) {
        return { ok: false, msg: '没能从这张图上认出定价行。请确认这是给客户的定价单（不是钢厂每日指导价表），拍全拍正、看清规格与含税单价两列，或改传定价单表格。' };
      }
      return { ok: true, party: r.party, rows: r.rows, deliver: r.deliver };
    }

    if (_act === 'saleQuoteParse') {
      const raw = await readSheet(event.fileID);
      const r = parseQuoteSheet(raw);
      if (!r.rows.length) {
        return { ok: false, msg: '未识别到定价行，定价单须包含「规格」与「含税单价」两列' };
      }
      return { ok: true, party: r.party, rows: r.rows, deliver: '' };
    }

    if (_act === 'sniff') {
      var sheets = await readSheets(event.fileID);
      var sheetNames = Object.keys(sheets);
      if (sheetNames.indexOf('出库明细') >= 0 || sheetNames.indexOf('入库明细') >= 0) {
        return { ok: true, kind: 'warehouseRecon' };
      }
      var raw = sheets[sheetNames[0]] || [];
      const kind = detectKind(raw);
      if (!kind) return { ok: false, msg: '这张表我认不出来。发货明细要有「发货通知单号」列，结算单要有「含税单价」列，每日报价要有「建龙」列。' };
      return kind === 'stmt' ? (stmtPeek(raw) || { ok: true, kind: kind }) : { ok: true, kind: kind };
    }

    if (_act === 'priceParse') {
      const raw = await readSheet(event.fileID);
      const spread = Number(event.spread === undefined ? 103 : event.spread);
      const r = parsePriceSheet(raw, spread);
      if (!r.rows.length) return { ok: false, msg: r.reason || '没解析出任何价格行' };
      const sheetDate = findPriceDate(raw);
      return {
        ok: true,
        spread: spread,
        sheetDate: sheetDate,
        rows: r.rows,
        stat: {
          total: r.rows.length,
          cats: ['螺纹钢', '盘螺', '高线'].map(c => ({
            cat: c, n: r.rows.filter(x => x.category === c).length
          })).filter(x => x.n)
        }
      };
    }

    if (_act === 'stmtSniff') {
      // 领导不走通用 sniff（那条只给业务岗）：这里只回「是不是对方对账单」，不读订单、不回任何数
      const me0 = await findActive(cloud.getWXContext().OPENID);
      if (!me0 || !stmtFull(me0)) return { ok: false, msg: '这项对账只给公司级账号' };
      let sh0; try { sh0 = await readSheets(event.fileID); } catch (e) { return { ok: false, msg: String((e && e.message) || '文件读不出来').slice(0, 80) }; }
      const nm0 = Object.keys(sh0);
      if (nm0.indexOf('出库明细') >= 0 || nm0.indexOf('入库明细') >= 0) return { ok: true, kind: 'warehouseRecon' };   // 台账对账对公司领导放开，页面要能认出来
      return stmtPeek(sh0[nm0[0]] || []) || { ok: false, msg: '这张表我认不出来' };
    }
    if (_act === 'stmtRecon' || _act === 'stmtLog' || _act === 'stmtExport') return await stmtRun(event, _act, _role, _who);

    if (_act === 'warehouseRecon') {
      // 问162-03：公司领导可调，单位范围的领导不给（台账是全公司的）
      if (_role === 'boss') { const bu = await findActive(cloud.getWXContext().OPENID); if (!bu || !stmtFull(bu)) return { ok: false, msg: ROLE_MSG.keeper }; }
      var sheets = await readSheets(event.fileID);
      var ledger = parseWarehouseLedger(sheets);
      if (!ledger.out.length && !ledger.inn.length) return { ok: false, msg: '没从台账里解析出有效行。确认表有「出库明细」或「入库明细」sheet，且表头有日期/车号/规格/吨位列。' };
      var allOrders = [];
      var lastId = '';
      var csuR = await csUnitOfCaller();   // 2026-10-30 202-服2：集采、本部的库管对账只跟本单位寄存单比，自营单不进来
      for (var oi = 0; ; oi++) {
        if (oi >= 200) {   // 2026-10-03 A2-4：原来翻 50 页（五万条）后静默截断、多出来的单全报「系统没有」；读满二十万条再探一条，还有就整次明确失败
          var op1 = await db.collection('orders').where({ _id: _.gt(lastId) }).limit(1).get().catch(function () { return null; });
          if (!op1 || (op1.data || []).length) return { ok: false, msg: '暂时办不了，请稍后再试' };
          break;
        }
        var ow = lastId ? { _id: _.gt(lastId) } : {};
        var or = await db.collection('orders').where(ow).orderBy('_id', 'asc')
          .field({ _id: true, code: true, ticketNo: true, date: true, truck: true, mode: true, voided: true, items: true, totalWeight: true, stockOwner: true })
          .limit(1000).get().catch(function () { return null; });
        if (!or) return { ok: false, msg: '暂时办不了，请稍后再试' };   // 2026-09-27 71 ★：系统单读失败整次对账回系统忙（原来当空，台账全报「系统没有」、落一批假异常待办）
        if (!or.data || !or.data.length) break;
        or.data.forEach(function (o) { allOrders.push(o); });
        lastId = or.data[or.data.length - 1]._id;
        if (or.data.length < 1000) break;
      }
      if (csuR) allOrders = allOrders.filter(function (o) { return String(o.stockOwner || '') === csuR; });
      else if (_role !== 'admin') allOrders = allOrders.filter(function (o) { return CONSIGN_UNITS_X.indexOf(String(o.stockOwner || '')) < 0; });   // 问499 复查8：自营人员台账对账不跟集采、本部寄存单比（三家互不进对方池）
      // 2026-09-23 待办 4.9（L6）：客户存货的车库房台账里也有、公司单据里没有——先按车号 + 方向 + 前后 3 天认出来单列，
      // 不进差额（否则每一车客户货都被报成「台账有、系统没有」，还会落成异常待办）
      // 2026-10-03 A2-4：原来 limit 1000，过千车客户货认不出、被报成「台账有、系统没有」；改 _id 游标读全，到二十万条还没读完整次明确失败
      var custJobs = [], cjLast = '';
      for (var ci = 0; ; ci++) {
        var cjw = { status: _.in(['keeper_confirm', 'completed']) };
        if (ci >= 200) {   // 读满二十万条再探一条，还有就整次明确失败
          var cp1 = await db.collection('customer_stock_jobs').where(_.and([cjw, { _id: _.gt(cjLast) }])).limit(1).get().catch(function () { return null; });
          if (!cp1 || (cp1.data || []).length) return { ok: false, msg: '暂时办不了，请稍后再试' };
          break;
        }
        var cjr = await db.collection('customer_stock_jobs').where(cjLast ? _.and([cjw, { _id: _.gt(cjLast) }]) : cjw).orderBy('_id', 'asc').limit(1000).get().catch(function () { return null; });
        if (!cjr) return { ok: false, msg: '暂时办不了，请稍后再试' };   // 2026-09-27 71 ★：客户存货车读失败同上
        var cjd = cjr.data || [];
        cjd.forEach(function (j) { custJobs.push(j); });
        if (cjd.length < 1000) break;
        cjLast = cjd[cjd.length - 1]._id;
      }
      var outSplit = splitCustLedger(ledger.out, custJobs, 'out'), inSplit = splitCustLedger(ledger.inn, custJobs, 'in');
      var outResult = ledger.out.length ? reconCompare(outSplit.rest, allOrders, 'out') : null;
      var inResult = ledger.inn.length ? reconCompare(inSplit.rest, allOrders, 'inn') : null;
      if (outResult) outResult.cust = outSplit.hit;
      if (inResult) inResult.cust = inSplit.hit;
      // 2026-09-27 第 73 条（规格-73 §2.1）：原来写到单数 oplog 又吞错——改走本文件 oplog()（写 oplogs，失败落 auditMiss、回话带 auditMiss）
      var rsum = function (x) { return x ? (x.dateMin || '') + '—' + (x.dateMax || '') + ' 对上 ' + x.matched.length + ' · 台账有 ' + x.ledgerOnly.length + ' · 系统有 ' + x.systemOnly.length + ' · 明细不同 ' + x.detailDiff.length + ' · 疑似 ' + ((x.suspect || []).length) : '无'; };
      var reconLogged = await oplog(_who, _role, '库房台账对账', '出库 ' + rsum(outResult) + '；入库 ' + rsum(inResult));
      // 2026-09-23 待办 4.3：对出来的差额落成「异常待办」，派给库管（库房台账归他对），处理完留痕。
      // ★ 事后只能记：一张单都不改、不拦；只是把「对不上」变成一条有人负责、能销号的记录。
      // 同一处差异（方向 + 类型 + 日期 + 车号）再对一次不重复建；已销号的不重新打开。
      // 2026-09-27 T2：没编号、完成点对账补不出来——两处都没写上就事前停，异常待办也不落（Codex：不能补建的事前禁用）
      if (reconLogged === 'lost') return { ok: false, msg: '暂时办不了，请稍后再试' };
      var rxNew = 0;
      // 2026-09-27 T3（D28-3）：建单人取服务端身份，不认调用参数里带的 userInfo
      try { rxNew = await saveReconExceptions([['out', outResult], ['inn', inResult]], cloud.getWXContext().OPENID || ''); }
      catch (rxErr) { console.error('异常待办没落成', rxErr); }
      return Object.assign({ ok: true, out: outResult, inn: inResult, exceptionsNew: rxNew }, reconLogged === 'ok' ? {} : { auditMiss: true });   // 2026-09-27 73
    }

    // 需用计划表(物资需用周计划表-钢材)解析：客户一键导入用。只解析不落库。
    if (_act === 'planParse') {
      // 问1093-04（问601）：只给集采分公司（运维可用）；先判单位再读表；识别不了付款方式的行带标记（payTerm 空），不归任何一边
      if (_role !== 'admin' && (await csUnitOfCaller()) !== require('./orgunits.js').CS_UNIT) return { ok: false, msg: '导入需用计划表只给集采分公司' };
      const raw = await readSheet(event.fileID);
      const rows = parsePlanRaw(raw);
      if (!rows.length) {
        return { ok: false, msg: '没读出数据行。确认传的是《物资需用周计划表-钢材》。' };
      }
      return { ok: true, rows: rows, hasCycleCol: !!rows.hasCycleCol,
        stat: { total: rows.length, bad: rows.filter(r => r.flags.length).length,
          weight: Number(rows.reduce((s, r) => s + (Number(r.weight) || 0), 0).toFixed(3)) } };
    }

    if (_act === 'shipParse') {
      const raw = await readSheet(event.fileID);
      const rows = parseShipment(raw);
      const checkup = require('./checkup.js').scan(raw, { SH: SH, shipSpec: shipSpec, num: num });   // 问088 L429 导入前体检
      if (!rows.length) {
        return { ok: false, msg: '没读出数据行。确认传的是建龙《产品销售综合报表》发货明细。' };
      }
      const _keepP = _role === 'admin' ? null : (o => docInScope(o, _csScope));   // 2026-11-12 问1004 W4-2：非运维只认本账的既有入库单，别账同号不回显单号
      const dup = await findDup(rows.map(r => r.ticketNo), _keepP);
      // 问1150-02：预览与 shipImport 同一判据——入库时 findDup 是全库认磅单号（别账已入的也不会再入），预览若只认本账会显示「新增」、入库却被静默跳过；
      // 这里再全库查一次，本账没有而别账有的标「这车已在别的账入过」，只给提示、不回显别账的单号和内容
      const dupAll = _role === 'admin' ? dup : await findDup(rows.map(r => r.ticketNo));
      const exist = await findExisting(Array.from(new Set(rows.map(r => String(r.ticketNo || '')).filter(t => dup[t]))), _keepP);   // 问088 L353
      const cls = OVR.classify(rows.filter(r => dup[r.ticketNo]), exist);
      const ovrSet = {}; cls.overwrite.forEach(x => { ovrSet[x.ticketNo] = x; });
      const marked = rows.map(r => { const t = String(r.ticketNo); const other = !dup[t] && !!dupAll[t]; return Object.assign({}, r, { dupCode: dup[t] || (other ? '别账已入' : ''), canOvr: !!ovrSet[t], otherBook: other, dupMsg: other ? '这车已在别的账入过' : '' }); });
      const fresh = marked.filter(r => !r.dupCode);

      // 按出厂日期查当期报价有没有
      const dates = Array.from(new Set(fresh.map(r => r.date))).filter(Boolean);
      const cov = await priceCoverage(dates);
      const missDates = dates.filter(d => !cov[d]);

      // 一张发货通知单可能有 2-3 个规格 = 2-3 行明细，但业务上是「一车」。
      // 原来 stat 全是行级，前端却按「车」渲染，预览写「共 30 车」、导入完写「12 车」，
      // 同一批货前后两个数对不上。这里另给车级计数，吨数仍按行合计。
      const tset = a => new Set(a.map(r => String(r.ticketNo || '')).filter(Boolean)).size;
      return {
        ok: true,
        rows: marked,
        checkup: checkup,
        priceCov: cov,
        missPriceDates: missDates,
        stat: {
          total: tset(rows),
          dup: tset(marked.filter(r => r.dupCode)),
          ovr: cls.overwrite.length,
          ovrApproved: cls.approved.length,
          ovrList: cls.overwrite.slice(0, 50),
          fresh: tset(fresh),
          lines: rows.length,
          weight: Number(fresh.reduce((s, r) => s + r.weight, 0).toFixed(3)),
          pieces: fresh.reduce((s, r) => s + r.pieces, 0),
          allWeight: Number(rows.reduce((s, r) => s + r.weight, 0).toFixed(3))
        }
      };
    }

    if (_act === 'outParse') {
      const raw = await readSheet(event.fileID);
      const p = parseOutSheet(raw);
      if (!p.rows.length) return { ok: false, msg: p.reason || '没读出出库明细行' };
      const first = k => { for (const r of p.rows) if (r[k]) return r[k]; return ''; };
      const matched = p.rows.filter(r => r.matched).length;
      // 一张清单里可能混着好几辆车。建单只写 head 里那一个车牌，
      // 后面几辆车的货就全记在第一辆名下了。这里把车牌集合回给前端，多于一个就提示分单。
      const trucks = [];
      p.rows.forEach(r => { if (r.truck && trucks.indexOf(r.truck) < 0) trucks.push(r.truck); });
      // 有件数没重量的行导入时会被静默过滤，预览里得先说清楚
      const noWeight = p.rows.filter(r => !(Number(r.weight) > 0)).length;
      return {
        ok: true,
        rows: p.rows,
        trucks: trucks,
        head: { truck: first('truck'), party: first('party'), date: first('date'), ticket: first('ticket') },
        stat: {
          total: p.rows.length, matched: matched, unmatched: p.rows.length - matched,
          trucks: trucks.length, noWeight: noWeight,
          weight: Number(p.rows.reduce((s, r) => s + r.weight, 0).toFixed(3)),
          pieces: p.rows.reduce((s, r) => s + r.pieces, 0)
        }
      };
    }

    // 发票包对账（只读）：解压 zip → 解析发票 → 拉这批发货日内已结算记录 → 三方勾稽
    if (_act === 'invoiceOverdue') {   // 问906 ⑤：只读，每日线上核数调用；超 15 天未开票的采购单按供应商告警
      const who = await whoami();
      if (!who) return { ok: false, msg: '账号未启用' };
      const nowMs = Date.now();
      const from = new Date(nowMs + 8 * 3600 * 1000 - 400 * 86400000).toISOString().slice(0, 10);
      let all = [], skip = 0;
      for (;;) {
        const q = await db.collection('orders').where({ voided: _.neq(true), date: _.gte(from) }).orderBy('_id', 'asc').skip(skip).limit(1000).get();
        all = all.concat(q.data || []);
        if (!q.data || q.data.length < 1000) break;
        skip += 1000;
      }
      const r = invoiceOverdueScan(all.filter(o => docInScope(o, _csScope)), nowMs, 15);
      return Object.assign({ ok: true }, r);
    }

    if (_act === 'invoiceParse') {
      let buf;
      try { const d = await cloud.downloadFile({ fileID: event.fileID }); buf = d.fileContent; }
      catch (e) { return { ok: false, msg: '下载文件失败，请重新上传发票压缩包。' }; }
      if (!buf || buf.length < 4 || !(buf[0] === 0x50 && buf[1] === 0x4B)) {
        return { ok: false, msg: '这不是压缩包。请把钢厂发来的整个发票 zip 上传（内含发票移交单、开票数据两个表和发票PDF）。' };
      }
      let pkg;
      try { pkg = parseInvoiceZip(buf); }
      catch (e) { return { ok: false, msg: '压缩包解不开或内容不对：' + String(e.message || e) }; }
      if (!pkg.linesData || !pkg.linesData.lines.length) {
        return { ok: false, msg: '压缩包里没找到「开票数据」明细表（要有「规格型号/数量/金额/税额」这些列）。' };
      }
      if (!pkg.handover || !pkg.handover.invoices.length) {
        return { ok: false, msg: '压缩包里没找到「发票移交单」（要有「发票号码/含税金额」这些列）。' };
      }
      // 问894-7／问906：取不到的数照样停（不当 0 比、不核销），但把对账结果带回去——result.state＝unobtainable、result.missing 点名哪张票哪一列
      const um = unknownMsg(pkg);
      const period = pkgPeriod(pkg);
      if (period && period.bad) return { ok: false, msg: '结算区间「' + period.bad + '」认不出，无法对账。' };
      let sa = { agg: {}, unsettled: 0 };
      let periodUsed = period;
      if (period) sa = await settleAggInPeriod(period.start, period.end, _csScope, aggOptOf(pkg));
      const rec = reconcileInvoice(pkg, sa.agg);
      return {
        ok: true,
        period: periodUsed,
        subject: pkg.handover.invoices[0].subject || '',
        pdfCount: pkg.pdfCount,
        unsettledInPeriod: sa.unsettled,
        noSettleData: !period || Object.keys(sa.agg).length === 0,
        verdict: rec.verdict,
        result: rec,
        stopMsg: um || ''
      };
    }

    // 发票核销（写）：重新解析+重新对账，三方全平才允许把发票号盖到已结算发货单上
    if (_act !== 'parse') return { ok: false, msg: '不认识的操作：' + _act };   // 2026-10-04 文件类 R1 d730：默认分支只认 parse，别的一律不落进来
    const rows = await parseFile(event.fileID);
    if (!rows.length) return { ok: false, msg: '未读取到数据行，请确认是否为结算单模板' };
    const m = await matchRows(rows, _csScope);
    return {
      ok: true,
      total: rows.length,
      sheetUsed: (rows.sheets || []).join('、'),
      sheetAll: (rows.allSheets || []).join('、'),
      sheetFallback: rows.fallback === true,
      facts: rows.facts,   // 问088 L104
      result: m.result,
      extra: m.extra,
      stat: {
        matched: m.result.filter(x => x.status === 'ok').length,
        diff: m.result.filter(x => x.status === 'diff').length,
        missing: m.result.filter(x => x.status === 'missing').length,
        redflush: m.result.filter(x => x.status === 'redflush').length,
        redPaired: m.result.filter(x => (x.status === 'redflush' && x.paired) || x.status === 'reversed').length,
        redAlone: m.result.filter(x => x.status === 'redflush' && !x.paired).length,
        restate: m.result.filter(x => x.restate).length,
        redflushAmount: Number(m.result.filter(x => x.status === 'redflush')
          .reduce((a, x) => a + Number((x.row && x.row.amountTax) || 0), 0).toFixed(2)),
        extra: m.extra.length
      }
    };
  } catch (e) {
    // 业务错误一律走上面的 return { ok:false, msg:'人话' }；走到这里的都是意外。
    // 原来把 e.message 原样回给前端：数据库报错里带集合名、errCode、文档 id，一路弹到用户手机上。
    console.error('[settle]', (event && event.action) || '', e);
    // 2026-09-27 第 74 条（§11.7，58h 同口径）：带合法编号的写动作出错一律回结果未明，不回库报错原话
    if (event && SETTLE_REQ_MUST.indexOf(String(event.action || '')) >= 0 && REQ_ID_RE.test(String(event.reqId || ''))) return reqUnknown();
    const m = String((e && e.message) || e || '');
    // parseFile / assertSpreadsheet 这类是我们自己 throw 的人话，保留
    return { ok: false, msg: /[\u4e00-\u9fa5]/.test(m) ? m : '处理失败，请稍后重试或换一份文件再试' };
  }
};
// 便于本地单测的纯函数导出（云端 exports.main 不受影响）
if (typeof module !== 'undefined' && module.exports) {
  Object.assign(module.exports, {
    SETTLE_FILE_DIRS, SETTLE_OWNER_STRICT, settleFileOk, settleOwnerSeg,
    matchRowsPure, matchRows, shipSpec, matchSpec, normSpec, num, lenOf, diaOf, catOf,
    detectKind, reqSpecTokens, parseShipment, parseOutSheet, parsePriceSheet, priceDiameters, beijingYMD,
    pickPriceDate, findPriceDate,
    parsePriceImage, OUT_SPEC_NAMES,
    parseInvoiceZip, parseHandover, parseInvLines, classifyInvSheet, invSpecKey, colIncTax,
    parsePeriod, reconcileInvoice, aggSkipOrder, aggSkipItem, aggOptOf, itemSpecKey, buildKeyInvoiceMap, planStampItems,
    parsePlanRaw, planCatOf, applyRows,
    // 本次新增：销项票与定价单识别，本地可单测
    ocrLines, halfWidth, parseSaleInvoiceImage, parseSaleInvoiceFile,
    quoteRowsFromLines, parseQuoteImage, parseQuoteSheet, sheetRaw1
  });
}
