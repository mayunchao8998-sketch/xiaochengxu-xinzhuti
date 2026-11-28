// reqcore.js · 2026-09-27 第 74 条（规格-74 §3.1，审核 5dv ②）：F11 编号核心——请求上下文、写库盖编号（stampReq / reqHit / wrapWrites）、
// 摘要与对象、占位 / 回放 / 找根 / 别名、查痕迹、完成点（reqBegin / reqBizLookup / reqEnd）。
// **cloudfunctions/api/reqcore.js 是正本，cloudfunctions/settle/reqcore.js 逐字镜像**（preflight【十二】按字节比、两边都要 require）；改一处必须两处一起改。
// 各云函数特有的东西（写哪些集合盖编号、哪些动作不走编号、审计怎么记、首次结果拍照、完成前不变量、回放留存、停写 / 处理中时长）一律作工厂入参传进来。
// 下面函数体是从 api/index.js 原样搬来的，只把依赖改成入参（O.xxx），行为不变。
const { AsyncLocalStorage } = require('async_hooks');
const crypto = require('crypto');
module.exports = function (O) {
  const fail = O.fail, isActive = O.isActive;
  const _ = O.rawDb.command;
  // 2026-10-12 同 api/index.js 的 setWhole：reqResults 的 data / orig 被清理定时转墓碑后是 null，再写对象会被拍平成点路径、父字段为 null 时报 -502001；整体写用 _.set。null / 数组 / 日期 / 标量原样
  function setWhole(v) { return v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) ? _.set(O.cleanArg({ data: v }).data) : v; }
  const REQ_RESULTS = 'reqResults';
  // 2026-09-27 74（5dv ③）：「处理中」窗口按记录自带的 pendMs 算（settle 的记录写 120 秒），没带的用本云函数的默认（api 60 秒）
  function reqPendMs(x) { return Number(x && x.pendMs) || O.pendingMs; }
  // 2026-09-24 F11 返修（审核①）：本次请求的 reqId 按请求带（AsyncLocalStorage，不放模块级——并发会串）。
  // 业务单（下面四个集合）写库时顺手记上：新建的记 reqId（动作自己记了就不覆盖），改的记 lastReqId。
  // 这样「业务写成功、结果没来得及落（占位还是 pending / error）」时，同键再来能按 reqId 查到业务单，回原单，不重跑
  const REQ_CTX = new AsyncLocalStorage();
  // 2026-09-24 F11 二次返修（隔离审查 1/2）：凡写动作会写的集合都记（额度 millstock、台账等也在内——查「有没有写过」要全），
  // 只有 reqResults 自己、计数 / 锁（counters）、日志、开关不记。这次请求碰过哪些集合记在 ctx.cols，reqEnd 据此写完成标记
  // O.stampCols() 在集合名常量后面定义（用常量，不写字面量——d181 闸）
  // F11 三次返修 B③（隔离审查）：这次请求跑了 45 秒以上还要写——云函数实际超时 20 秒，走到这里只能是晚到的写（别的请求可能已按「没有受理」换新键重交），
  // 直接抛，不让它落进任何集合（reqResults 除外，reqEnd 另有条件更新）
  const REQ_LATE_MS = O.lateMs;   // api 45 秒（超时 20 秒）；settle 90 秒（超时 60 秒）——工厂入参
  function stampReq(colName, prop, a) {
    const c = REQ_CTX.getStore();
    if (c && c.rid && c.t0 && colName !== REQ_RESULTS && Date.now() - c.t0 > REQ_LATE_MS) {
      const e = new Error('本次请求已超时，停止写库'); e.errCode = -504099; throw e;
    }
    const rid = c && c.rid;
    if (!rid || O.stampCols().indexOf(colName) < 0 || !a || typeof a !== 'object' || !a.data || typeof a.data !== 'object') return a;
    if (c.cols) c.cols[colName] = 1;
    const d = Object.assign({}, a.data);
    if (prop === 'add') { if (!d.reqId) d.reqId = rid; }
    else d.lastReqId = rid;
    // 2026-09-25 审核 5bb 第 58 条：单上只有一个 lastReqId，两个请求并发写同一张会互相盖掉，先写完的那个 reqEnd 找不到自己 → 办成了却报结果未明。
    // 另追加到 reqTrail（只留最近 20 个），reqEnd 按这次写过的每张单逐个核 reqTrail 里有本次编号；整篇 set 的直接写成只有本次
    d.reqTrail = prop === 'update' ? _.push({ each: [rid], slice: -20 }) : [rid];
    return Object.assign({}, a, { data: d });
  }
  // 2026-09-25 审核 5v 第 50 条：这次请求在各业务集合上真写上了几条（add 成功算 1；update / set 按 stats.updated）——reqEnd 核预期命中数用
  // 2026-09-25 审核 5bb 第 58 条：还记下写上的是哪几张（objs：add 回的 _id、doc(id) / where({_id}) 的 id）；按条件批量改、认不出是哪张的记 bulk
  function reqHit(colName, prop, x, docId) {
    const c = REQ_CTX.getStore();
    if (!c || !c.rid || !c.hits || O.stampCols().indexOf(colName) < 0) return;
    const n = prop === 'add' ? 1 : (Number(x && x.stats && x.stats.updated) || 0) + (x && x._id ? 1 : 0);
    c.hits[colName] = (c.hits[colName] || 0) + n;
    if (!n) return;
    const id = prop === 'add' ? String((x && (x._id || x.id)) || '') : String(docId || '');
    if (id) { c.objs = c.objs || {}; (c.objs[colName] = c.objs[colName] || {})[id] = 1; }
    else { c.bulk = c.bulk || {}; c.bulk[colName] = (c.bulk[colName] || 0) + n; }
  }
  // 把集合链上的对象包一层：add/update/set 调用前净化入参；链式返回的对象继续包，Promise 原样放行
  // 2026-09-25 审核 5bb 58：docId 是这条链落到哪张单——按单号取的那张，或按单号字符串条件改的那张
  function wrapChain(target, colName, docId) {
    if (!target || (typeof target !== 'object' && typeof target !== 'function')) return target;
    return new Proxy(target, {
      get: function (t, prop, recv) {
        const val = Reflect.get(t, prop, recv);
        if (typeof val !== 'function') return val;
        return function () {
          const args = Array.prototype.slice.call(arguments);
          const wr = (prop === 'add' || prop === 'update' || prop === 'set') && args.length;
          if (wr) args[0] = O.cleanArg(stampReq(colName, prop, args[0]));
          const r = val.apply(t, args);
          // 2026-09-25 审核 5v 第 50 条：带编号的写真写上了几条记下来（reqHits），reqEnd 按它核完成标记的命中数
          if (r && typeof r.then === 'function') return wr ? r.then(function (x) { reqHit(colName, prop, x, docId); return x; }) : r;   // Promise：await 出来的是数据，不包
          const did = prop === 'doc' ? String(args[0] || '') : (prop === 'where' && args[0] && typeof args[0] === 'object' && typeof args[0]._id === 'string' ? args[0]._id : docId);
          if (r && (typeof r === 'object' || typeof r === 'function')) return wrapChain(r, colName, did);
          return r;
        };
      }
    });
  }
  // db 只在 collection / runTransaction 两处进链；command、serverDate 等原样透出
  function wrapWrites(rawDb) {
    return new Proxy(rawDb, {
      get: function (t, prop, recv) {
        if (prop === 'collection') return function (n) { return wrapChain(t.collection(n), n); };
        if (prop === 'runTransaction') return function (fn) {
          return t.runTransaction(function (tx) {
            return fn(new Proxy(tx, { get: function (tt, p, rr) {
              if (p === 'collection') return function (n) { return wrapChain(tt.collection(n), n); };
              return Reflect.get(tt, p, rr);
            } }));
          });
        };
        return Reflect.get(t, prop, recv);
      }
    });
  }

  const REQ_ID_RE = /^[A-Za-z0-9_-]{16,64}$/;
  function stableJson(v) {
    if (Array.isArray(v)) return '[' + v.map(stableJson).join(',') + ']';
    if (v && typeof v === 'object' && !(v instanceof Date)) return '{' + Object.keys(v).sort().filter(function (k) { return v[k] !== undefined; }).map(function (k) { return JSON.stringify(k) + ':' + stableJson(v[k]); }).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  }
  // 本次内容摘要：整个 event 去掉 reqId 本身（seenRev 在 event 里，一并算进去——所见版本变了就是另一次提交）
  // F11 ⑥（Codex 第六轮第 4 条）：reqId 绑五样——提交人、动作、对象、所见版本、内容摘要，逐项比对，哪项对不上都拒并记审计
  // 对象 = 单号（+ 车牌：闻喜库上传、补拍换车是同一单不同车——换车要记成「对象对不上」，不是「内容对不上」）
  function reqObj(e) {
    const id = String((e && (e.planId || e.id || e.orderId || e.jobId || e.oid)) || '').slice(0, 64);
    // 隔离复查 ④：truck 是数组（多车）时也按对象比——排序后拼起来
    const tr = e && e.truck;
    const tk = (Array.isArray(tr) ? tr.map(function (x) { return String(x == null ? '' : x).trim(); }).filter(Boolean).sort().join(',') : String((typeof tr === 'string' ? tr : '') || '').trim()).slice(0, 60);
    // 2026-09-24 返修 28（审核 5e-28）：墓碑里只留单号，不留车牌——车牌换成加盐摘要（同一车同一串，照样认得出「换车」），原文不落库
    return id && tk ? id + '|t' + reqSalted(tk).slice(0, 16) : id;   // 没有单号的（新建类，如客户存货申请）车牌是内容，不算对象
  }
  // 返修 28：摘要加盐——盐在云函数环境变量 REQ_DIGEST_SALT（上线前在控制台配，见报审核第五节上线前清单）；没配时用代码里的兜底值
  function reqSalted(t) { return crypto.createHash('sha256').update(String(process.env.REQ_DIGEST_SALT || 'sjgm-req-2026') + '|' + String(t)).digest('hex'); }
  function reqDigest(e) {
    const o = Object.assign({}, e || {}); delete o.reqId; delete o._fv; delete o.renewOf; delete o.intentId;   // 2026-09-24 返修 13：「再交一次」带的旧编号不算内容；2026-09-27 64：业务意图 ID 也是编号不是内容（归属由意图层单独核）
    return reqSalted(stableJson(o)).slice(0, 40);   // 返修 28：整个事件（含司机手机号、证件号）的摘要加盐，墓碑里的摘要反推不出号码
  }
  // 2026-09-25 返修 38（审核 5k）：摘要改加盐以后给老编号做兼容——新落的记录带 dv:2；没有 dv 的是上线前按不加盐算法记的，
  // 30 天内摘要 / 对象对不上时再按旧算法（摘要不加盐、对象里车牌原文）比一次，对上了就当同一次（回放原结果），不引人换编号重交
  const REQ_OLD_KEEP_MS = 30 * 86400000;
  function reqDigestOld(e) {
    const o = Object.assign({}, e || {}); delete o.reqId; delete o._fv; delete o.renewOf; delete o.intentId;
    return crypto.createHash('sha256').update(stableJson(o)).digest('hex').slice(0, 40);
  }
  function reqObjOld(e) {
    const id = String((e && (e.planId || e.id || e.orderId || e.jobId || e.oid)) || '').slice(0, 64);
    const tr = e && e.truck;
    const tk = (Array.isArray(tr) ? tr.map(function (x) { return String(x == null ? '' : x).trim(); }).filter(Boolean).sort().join(',') : String((typeof tr === 'string' ? tr : '') || '').trim()).slice(0, 60);
    return id && tk ? id + '|' + tk : id;
  }
  function reqOldFmt(x) { return !!x && x.dv === undefined && Date.now() - (Number(x.atMs) || new Date(x.at || 0).getTime() || 0) < REQ_OLD_KEEP_MS; }
  function reqDigestOk(x, e, digest) { return x.digest === digest || (reqOldFmt(x) && x.digest === reqDigestOld(e)); }
  function reqObjOk(x, e, obj) { const o = x.obj === undefined ? obj : String(x.obj); return o === obj || (reqOldFmt(x) && o === reqObjOld(e)); }
  // 2026-09-25 返修 39（审核 5l）：「再交一次」连点——顺着链找到真正办事的那一条：别名（aliasOf）指回根；void 了且有 renewedTo 的指到接着办的那条。
  // 返回 { id, x }（x 为 null：这个编号服务端没见过）｜ { err:true }（查询出错 / 链太长 / renewedTo 指到的那条不见了）
  async function reqRoot(rid) {
    let cur = String(rid || '');
    for (let i = 0; i < 12; i++) {
      const r = await db.collection(REQ_RESULTS).where({ _id: cur }).limit(1).get().catch(function () { return null; });
      if (!r) return { err: true };
      const x = ((r && r.data) || [])[0] || null;
      if (!x) return i === 0 ? { id: cur, x: null } : { err: true, broken: true };   // 2026-09-25 5bi 50e ⑥：链断了（指向的那条不在）另标 broken，和查询出错分开
      if (x.code === 'alias' && x.aliasOf) { cur = String(x.aliasOf); continue; }
      if (x.code === 'void' && x.renewedTo) { cur = String(x.renewedTo); continue; }
      return { id: cur, x: x };
    }
    return { err: true };
  }
  // 根那条现在该回什么：办成 / 明确拒 → 原结果；还在处理 → 正在处理；有完成标记 → 已办成；写了一半 / 查不准 → 结果未明；一点痕迹没有 → none（由调用处决定）
  async function reqRootReply(root) {
    const x = root.x;
    if (x.code === 'verify') return { reply: reqVerifyWait() };   // 2026-09-25 5ak 50b：在等运维核实，不查业务单、不办
    if (x.code === 'ok' || x.code === 'rejected') return { reply: reqReplay(x) };
    const age = Date.now() - (Number(x.atMs) || new Date(x.at || 0).getTime() || 0);
    if (x.code === 'pending' && age < reqPendMs(x)) return { reply: { ok: false, pending: true, msg: '正在处理，请稍候' } };
    if (x.code === 'void') return { none: true };   // 没受理（且没人接着办）：调用处决定——再交一次就接着办，同编号再来回「没有受理」
    const look = await reqBizLookup(root.id, x);
    if (look.state === 'done') return { reply: { ok: true, data: { again: true, recovered: true }, again: true } };
    if (look.state !== 'none') return { reply: reqUnknown() };
    return { none: true };
  }
  // 不办、只回话的新编号落一条别名（aliasOf 根），以后 renewOf 指到它、或同一编号再来，都顺着链回根的结果；已有同编号记录的不覆盖
  // 2026-09-25 返修 44（审核 5l 第三轮）：失败不许静默吞掉——同编号已有记录（-502001）是正常的，别的错至少记一笔日志
  // 2026-09-25 审核 5v 第 50 条：别名落不上也失败关闭——回 false，调用处一律回「结果未明」，不当链已安全（同编号已有记录 -502001 算落上）
  async function reqAlias(id, doc, rootId) {
    try { await db.collection(REQ_RESULTS).add({ data: Object.assign({ _id: id }, doc, { code: 'alias', aliasOf: String(rootId) }) }); return true; }
    catch (err) {
      if (err && Number(err.errCode) === -502001) return true;
      console.error('[F11] 别名没落上', id, '→', rootId, err && err.message);
      return false;
    }
  }
  function reqBizId(d) {
    if (!d || typeof d !== 'object') return '';
    return String(d._id || d.id || d.planId || d.orderId || d.jobId || d.code || '').slice(0, 64);
  }
  // 2026-09-25 审核 5ak 50b：结果未明转运维核实期间，同一条链（同编号、别名、renewOf 指到它）一律不办，回这一句（普通业务回话，不进「结果未明」）
  function reqVerifyWait() { return { ok: false, verify: true, msg: '这一次在等运维核实' }; }
  function reqReplay(x) {
    if (x.code === 'verify') return reqVerifyWait();
    if (x.code === 'ok') return { ok: true, data: Object.assign({}, x.data || {}, x.orig ? { orig: x.orig } : {}), again: true };
    if (x.code === 'rejected') return { ok: false, msg: x.msg || '操作失败', again: true };
    if (x.code === 'void') return reqNotAccepted();
    return { ok: false, pending: true, msg: '上一次提交还在处理，请稍后刷新看看' };
  }

  function byOf(me) { return { byUid: String((me && (me.uid || me._id)) || ''), byName: String((me && me.name) || ''), byRole: String((me && me.role) || '') }; }
  function reqNotAccepted() { return { ok: false, notAccepted: true, msg: '没有受理，请重新提交' }; }
  function reqUnknown() { return { ok: false, unknown: true, msg: '还没确认是否提交上' }; }
  async function reqBegin(me, action, e) {
    if (!e || e.reqId === undefined || e.reqId === null || e.reqId === '') return null;
    if (!isActive(me) || O.skipActs().indexOf(action) >= 0) return null;
    const id = String(e.reqId);
    if (!REQ_ID_RE.test(id)) return { reply: fail('提交编号不对，请重新提交') };
    const digest = reqDigest(e);
    const doc = { openid: String(me._openid || ''), action: action, obj: reqObj(e), digest: digest, seenRev: e.seenRev === undefined ? null : e.seenRev, code: 'pending', at: new Date(), atMs: Date.now(), dv: 2 };   // dv:2 返修 38：加盐摘要记的
    // 2026-09-27 U4（第十一轮落实单；Codex E4）：完成点落单时就存操作者稳定 ID 和当时姓名、岗位；补审计用事发时的，不回查现在的账号
    Object.assign(doc, byOf(me));
    if (O.pendMsOnRecord) doc.pendMs = O.pendingMs;   // 2026-09-27 第 74 条（5dv ③）：settle 的记录带自己的「处理中」窗口，api 那边转核实等按它认
    // 2026-09-24 返修 13（审核 5c-2、5d-13）：「再交一次」是新一轮（新编号、内容不动），带 renewOf = 结果未明的那个旧编号——先核旧的那次：
    //   办成了 / 明确拒了 → 回它的结果，不再办；还在处理 → 正在处理；写了一半或查不准 → 仍结果未明（不重办，钱、库存不重复）；
    //   一点痕迹都没有（或旧编号根本没到服务端）→ 旧的记 void（renewedTo 新编号，以后旧编号再来回「没有受理」），按新编号照常办
    // 2026-09-25 返修 39（审核 5l）：旧编号先顺着链找到根（别名 → 根；void 且有 renewedTo → 接着办的那条）；凡是不办、只回话的，给新编号落一条别名 aliasOf 根；
    //   旧编号服务端从没见过的，也给它落一条 void（renewedTo 新编号）——以后再拿它 renewOf 也顺到新编号，不再放行
    if (e.renewOf !== undefined && e.renewOf !== null && e.renewOf !== '') {
      const old = String(e.renewOf);
      if (!REQ_ID_RE.test(old) || old === id) return { reply: fail('提交编号不对，请重新提交') };
      const rt = await reqRoot(old);
      // 2026-09-25 返修 44：查链出错也先给新编号落别名（指旧编号），不然下一次再交一次查不到它，又当新的办（审查员复现一）
      if (rt.err) { await reqAlias(id, doc, old); return { reply: reqUnknown() }; }
      // 2026-09-25 审核 5v 第 50 条（Codex 第九轮第 3 项，更正 5k-33 的放行条件）：再交一次和普通重试同一标准——
      // 旧请求一点痕迹没有（none）、或旧编号服务端没见过的，不再自动 void 重办；只有 O.voidOk() 里逐动作证明过不可能再写的才放行，其余回「结果未明」，转有权人核实。
      // 已经判过 void 的（没受理，且没人接着办）照旧接着办
      const voidOk = O.voidOk().indexOf(action) >= 0;
      const x0 = rt.x;
      if (x0) {
        const why0 = String(x0.openid) !== doc.openid ? '提交人对不上' : x0.action !== action ? '动作对不上' : !reqDigestOk(x0, e, digest) ? '内容对不上' : '';
        if (why0) { await O.audit(me, action, '再交一次：' + why0, id); return { reply: fail('提交编号冲突，请重新提交') }; }
        if (rt.id === id) return { reply: reqReplay(x0) };   // 链已经指到这个新编号（它办过了）：回它的结果
        const rr = await reqRootReply(rt);
        if (rr.reply) { return (await reqAlias(id, doc, rt.id)) ? rr : { reply: reqUnknown() }; }
        if (x0.code !== 'void' && !voidOk) { await reqAlias(id, doc, rt.id); return { reply: reqUnknown() }; }   // 5v-50：none 不自动重办
        const v0 = await db.collection(REQ_RESULTS).where({ _id: rt.id, code: x0.code, atMs: x0.atMs }).update({ data: { code: 'void', msg: '没有受理，请重新提交', renewedTo: id, at: new Date(), atMs: Date.now() } }).catch(function () { return null; });
        if (!(v0 && v0.stats && v0.stats.updated)) { await reqAlias(id, doc, rt.id); return { reply: reqUnknown() }; }   // 旧的那条这时被别的请求改过：不抢（返修 44：抢输的也落别名，审查员复现二）
      } else {
        if (!voidOk) { await reqAlias(id, doc, old); return { reply: reqUnknown() }; }   // 5v-50：旧编号没见过也不自动重办
        try { await db.collection(REQ_RESULTS).add({ data: Object.assign({ _id: old }, doc, { code: 'void', msg: '没有受理，请重新提交', renewedTo: id }) }); } catch (err) { await reqAlias(id, doc, old); return { reply: reqUnknown() }; }   // 返修 44：补 void 失败也落别名
      }
    }
    try {
      await db.collection(REQ_RESULTS).add({ data: Object.assign({ _id: id }, doc) });
      return { id: id, atMs: doc.atMs, action: action, e: e };
    } catch (err) {
      // 2026-09-25 审核 5v 第 50 条：集合不存在不再「本次不做幂等」照办——失败关闭。哪些算钱和库存不好穷举（同墓碑那条的口径），带编号的写动作一律拒
      if (err && Number(err.errCode) === -502005) { console.error('[F11] reqResults 集合还没建，写动作失败关闭', action); return { reply: fail('暂时办不了，请稍后再试') }; }
      if (!(err && Number(err.errCode) === -502001)) throw err;
    }
    const r = await db.collection(REQ_RESULTS).where({ _id: id }).limit(1).get();
    const x = ((r && r.data) || [])[0];
    if (!x) throw new Error('reqResults 占位冲突但读不到');
    const why = String(x.openid) !== doc.openid ? '提交人对不上' : x.action !== action ? '动作对不上'
      : !reqObjOk(x, e, doc.obj) ? '对象对不上'
      : JSON.stringify(x.seenRev === undefined ? null : x.seenRev) !== JSON.stringify(doc.seenRev) ? '版本对不上'
      : !reqDigestOk(x, e, digest) ? '内容对不上' : '';
    if (why) {
      await O.audit(me, action, why, id);
      return { reply: fail(why === '内容对不上' ? '这次提交的内容和上次不一样，请重新提交' : '提交编号冲突，请重新提交') };
    }
    // 2026-09-25 返修 39 / D28：别名、或 void 了但已由新编号接着办的——顺着链回那一条的结果（原来 void 一律回「没有受理」，其实新编号已经办成了）
    if (x.code === 'alias' || (x.code === 'void' && x.renewedTo)) {
      const rt = await reqRoot(id);
      if (rt.err || !rt.x) return { reply: reqUnknown() };
      // 2026-09-25 审核 5ad 50c（隔离审查员）：回放前核根那条是不是本人、同一个动作（同 qReqResult）——别家拿到编号、碰上一次读库出错落了别名，
      // 原来顺着链就能回放出对方的单号、状态、吨数；对不上一律结果未明，不说对方有没有
      if (String(rt.x.openid) !== String(doc.openid) || String(rt.x.action) !== String(action)) { await O.audit(me, action, '别名链的根不是本人', id); return { reply: reqUnknown() }; }
      const rr = await reqRootReply(rt);
      return rr.reply ? rr : { reply: rt.x.code === 'void' ? reqNotAccepted() : reqUnknown() };
    }
    if (x.code === 'ok' || x.code === 'rejected' || x.code === 'void' || x.code === 'verify') return { reply: reqReplay(x) };   // 2026-09-25 5ak 50b：verify
    const age = Date.now() - (Number(x.atMs) || new Date(x.at || 0).getTime() || 0);
    if (x.code === 'pending' && age < reqPendMs(x)) return { reply: { ok: false, pending: true, msg: '正在处理，请稍候' } };
    // pending 超时 / error：先查业务单
    // 2026-09-24 F11 ⑦（Codex 第七八轮正式回复）：唯一权威完成点——reqResults 这一条上的 done，只在动作返回成功、这次碰过的业务单全写上完成标记之后才落（reqEnd）。
    // 业务单上有 doneReqId 不再算完成（几处里写上一处、另一处失败，或后来别的请求把它盖掉，都会把半截流程报成成功）
    const look = await reqBizLookup(id, x);
    if (look.state === 'done') {
      // F11 ⑥：当时的状态从状态历史里找这个键那一条；找不到只回单号 +「已完成」+「当时状态未记下」，不拿现在的状态冒充
      const d = look.doc || {}, kind = O.kindOf()[look.col];
      const h = (Array.isArray(d.stHist) ? d.stHist : []).filter(function (x) { return x && x.reqId === id; }).pop();
      const orig = h && kind ? O.origOf(kind, d, h) : { no: String(d.code || d.schemeCode || ''), stLabel: '已完成', note: '当时状态未记下' };
      const data = { again: true, recovered: true, orig: orig };
      if (O.onRecovered) await O.onRecovered(action, id, data);   // api：多车申请由完成点补出来的成功带整张申请号、车数（56）
      await db.collection(REQ_RESULTS).doc(id).update({ data: { code: 'ok', bizId: look.bizId || '', data: setWhole({ again: true, recovered: true }), orig: setWhole(orig), at: new Date(), atMs: Date.now() } }).catch(function () {});
      return { reply: { ok: true, data: data, again: true } };
    }
    if (look.state === 'unsure') return { reply: reqUnknown() };
    if (O.replayOk().indexOf(action) >= 0) {
      const nowMs = Date.now();
      const u = await db.collection(REQ_RESULTS).where({ _id: id, code: x.code, atMs: x.atMs }).update({ data: Object.assign({ code: 'pending', at: new Date(), atMs: nowMs }, byOf(me)) });
      if (u && u.stats && u.stats.updated) return { id: id, atMs: nowMs, action: action, e: e };
      return { reply: { ok: false, pending: true, msg: '正在处理，请稍候' } };
    }
    // 没有任何痕迹：pending 已超时，或 error
    // 2026-09-24 F11 ⑧（Codex 第七八轮正式回复）：「业务单查不到」不等于锁、额度、库存、通知、台账都没发生——只有逐动作证明过「原执行不可能再写、关键副作用都查得到」的
    // （O.voidOk()）才回「没有受理」、记 void；其余一律结果未明、待人工核。查询本身出错是 unsure，上面已回结果未明
    if (look.state === 'none' && O.voidOk().indexOf(action) >= 0) {
      await db.collection(REQ_RESULTS).doc(id).update({ data: { code: 'void', msg: '没有受理，请重新提交', at: new Date(), atMs: Date.now() } }).catch(function () {});
      return { reply: reqNotAccepted() };
    }
    return { reply: reqUnknown() };   // error，或写了一半（有痕迹没完成标记）：结果未明，不重跑
  }
  // 按 reqId 找这次提交留的痕迹。2026-09-24 F11 ⑦：完成只认 reqResults 上的 done（唯一权威完成点，x 是占位那一条）；
  // done 了再按 doneReqId 找主单（只为回当时的单号和状态，找不到也照回完成）。没有 done：业务单上有 doneReqId / reqId / lastReqId 任一 → 写了一半（partial）；
  // 都没有 → none；任何一次查询出错 → unsure（不当查不到）
  async function reqBizLookup(id, x) {
    if (x && x.done === true) {
      const cols = (Array.isArray(x.doneCols) ? x.doneCols : []).filter(function (c) { return O.stampCols().indexOf(c) >= 0; });
      // 2026-09-25 审核 5bb 58：完成标记是数组、几张单都留着本次编号（原来单字段会被后面的请求盖掉，碰巧只剩一张）——
      // 先挑状态历史里记着本次编号那一张（F11 ⑥「当时的状态」从它来），没有再取第一张
      let first = null;
      for (let i = 0; i < cols.length; i++) {
        const r = await db.collection(cols[i]).where(_.or([{ doneReqs: id }, { doneReqId: id }])).limit(20).get().catch(function () { return null; });   // doneReqs 数组；老单的 doneReqId 照认
        const ds = (r && r.data) || [];
        const hit = ds.filter(function (d) { return Array.isArray(d.stHist) && d.stHist.some(function (h) { return h && h.reqId === id; }); })[0];
        if (hit) return { state: 'done', col: cols[i], bizId: String(hit._id || ''), doc: hit };
        if (!first && ds[0]) first = { state: 'done', col: cols[i], bizId: String(ds[0]._id || ''), doc: ds[0] };
      }
      if (first) return first;
      return { state: 'done', col: '', bizId: String(x.bizId || ''), doc: null };
    }
    let partial = false;
    // 2026-09-27 64：查「写了一半」只看业务集合（traceCols，默认同 stampCols）——意图这类记账记录不算业务痕迹
    const tcols = O.traceCols ? O.traceCols() : O.stampCols();
    for (let i = 0; i < tcols.length; i++) {
      for (const f of ['doneReqs', 'reqTrail', 'doneReqId', 'reqId', 'lastReqId']) {   // 2026-09-25 5bb 58：数组字段等值 = 含本次编号
        const w = {}; w[f] = id;
        let r;
        try { r = await db.collection(tcols[i]).where(w).limit(1).get(); }
        catch (err) {
          if (err && Number(err.errCode) === -502005) continue;   // 线上没这个集合：它上面不可能有痕迹
          console.error('[F11] 查业务单出错，按不确定', tcols[i], err && (err.errMsg || err.message));
          return { state: 'unsure' };
        }
        if (((r && r.data) || [])[0]) partial = true;
      }
    }
    return { state: partial ? 'partial' : 'none' };
  }
  // 2026-09-25 审核 5bf 58c ④：reqEnd 核不齐抛的错带内部单 id 和编号——只进日志；总 catch 对带编号的写动作不看是哪种错一律回「还没确认是否提交上」（reqEnd 标记只方便查日志）〔5bl 改准〕
  function reqEndErr(m) { const e = new Error('[F11] ' + m); e.reqEnd = true; return e; }
  // 动作整个跑完才写：先在这次碰过的业务单上逐张核本次编号、打完成标记 doneReqs（核不齐或写不上就抛——当作没落结果，走总 catch 记 error），再落 reqResults〔5bl 改准：58 起是 doneReqs 数组〕
  async function reqEnd(rq, res, err, rc) {
    if (!rq || !rq.id) return;
    // F11 ⑥：首次提交的原始结果——动作跑完、状态补记（stampAfter）之后，读这次动作的主对象（O.stateHook() 第一项）拍一张
    if (!err && res && res.ok && rq.action && O.stateHook()[rq.action] && rq.e) {
      try {
        const it = O.stateHook()[rq.action][0], oid0 = it[1](rq.e || {}, res || {}), oid = Array.isArray(oid0) ? oid0[0] : oid0;   // 2026-09-26 56：多车回的是一组，拍第一车
        const g = oid ? await db.collection(O.stCol(it[0])).doc(String(oid)).get().catch(function () { return null; }) : null;
        rq.orig = O.origOf(it[0], g && g.data);
      } catch (e3) { rq.orig = null; }
    }
    // 隔离审查收尾建议：请求已跑过 45 秒（晚到）就不写完成标记（别的请求可能已判「没有受理」）
    const late = !!(rc && rc.t0 && Date.now() - rc.t0 > REQ_LATE_MS);
    // 2026-09-26 56（规格 §1.3）：动作不变量——登记了的动作落完成点前先核（多车申请：主记录已受理、逐车齐、通知处理完），不过就抛，记 error
    if (!err && res && res.ok && rc && !late && O.invariant()[rq.action]) await O.invariant()[rq.action](rq, res);
    if (!err && res && res.ok && rc && rc.cols && !late) {
      const cols = Object.keys(rc.cols).sort();
      // 2026-09-25 审核 5bb 第 58 条：按这次写过的每张单逐个核（不按集合命中数）——单上 reqTrail 里有本次编号才算写上了，再打完成标记 doneReqs（数组，只留最近 20 个，不互相盖）。
      // 哪一张没核到（写没落、被整篇覆盖）→ 抛，走总 catch 回结果未明。按条件批量改、认不出是哪张的（bulk）：按 reqTrail 数，张数要 ≥ 批量命中数（58b）〔5bl 改准〕
      // 先把这次写过的每张都核一遍（一张没核到就一张都不打标记），全过了再逐张打
      const mark = { doneReqs: _.push({ each: [rq.id], slice: -20 }) };
      for (let i = 0; i < cols.length; i++) {
        const col = cols[i], ids = Object.keys((rc.objs && rc.objs[col]) || {});
        for (let k = 0; k < ids.length; k++) {
          const g = await db.collection(col).doc(ids[k]).get().catch(function () { return null; });
          const d = g && g.data;
          if (!d || !(Array.isArray(d.reqTrail) && d.reqTrail.indexOf(rq.id) >= 0)) throw reqEndErr('这张单上没有本次编号 ' + col + ' ' + ids[k] + ' ' + rq.id);
        }
        // 2026-09-25 审核 5bd 58b（Codex 第 6 条「不能只按集合命中一条」）：批量改的——带本次编号的张数（不算上面按单号核过的）≥ 这次批量实际命中数
        const want = Number(rc.bulk && rc.bulk[col]) || 0;
        if (want > 0) {
          const n = await db.collection(col).where(ids.length ? { reqTrail: rq.id, _id: _.nin(ids) } : { reqTrail: rq.id }).count().catch(function () { return null; });
          if (!(n && n.total >= want)) throw reqEndErr('批量改的单上本次编号不齐 ' + col + ' ' + rq.id + ' ' + (n ? n.total : '?') + '/' + want);
        }
      }
      for (let i = 0; i < cols.length; i++) {
        const col = cols[i], ids = Object.keys((rc.objs && rc.objs[col]) || {});
        for (let k = 0; k < ids.length; k++) {
          const u = await db.collection(col).where({ _id: ids[k], reqTrail: rq.id }).update({ data: mark });
          if (!(u && u.stats && u.stats.updated)) throw reqEndErr('完成标记没打上 ' + col + ' ' + ids[k] + ' ' + rq.id);
        }
        if ((Number(rc.bulk && rc.bulk[col]) || 0) > 0) {
          const u = await db.collection(col).where({ reqTrail: rq.id }).update({ data: mark });
          if (!(u && u.stats && u.stats.updated)) throw reqEndErr('完成标记没打上 ' + col + ' ' + rq.id);
        }
      }
      // 2026-09-24 F11 ⑦：完成标记全写上了才落唯一权威完成点 done（写不上就抛，走总 catch 记 error——结果未明，不当成功）
      const dn = await db.collection(REQ_RESULTS).where({ _id: rq.id, code: 'pending', atMs: rq.atMs }).update({ data: { done: true, doneCols: cols } });
      // 返修 19（审核 5d-19，注释和代码二选一 → 真抛）：完成点写不上不能报完成——抛出去，总 catch 回「结果未明」
      if (!(dn && dn.stats && dn.stats.updated)) throw new Error('[F11] 占位已被改过，完成点没落上 ' + rq.id);
    }
    const up = err ? { code: 'error', msg: '', at: new Date(), atMs: Date.now() }
      : res && res.ok ? { code: 'ok', bizId: reqBizId(res.data), data: setWhole(O.keep(res.data)), orig: setWhole(rq.orig || null), at: new Date(), atMs: Date.now() }
      : { code: 'rejected', msg: String((res && res.msg) || '操作失败').slice(0, 200), at: new Date(), atMs: Date.now() };
    // F11 三次返修 B②：只在占位还是本次的 pending（code、atMs 都对得上）时才落——不许把别的请求判的 void / 重跑落的结果盖掉
    try {
      const w = await db.collection(REQ_RESULTS).where({ _id: rq.id, code: 'pending', atMs: rq.atMs }).update({ data: up });
      if (!(w && w.stats && w.stats.updated)) console.error('[F11] 占位已被改过，本次结果不落', rq.id, up.code);
    } catch (e2) { console.error('[F11] 结果没记上', rq.id, e2 && e2.message); }
  }
  const db = wrapWrites(O.rawDb);
  return { db: db, REQ_CTX: REQ_CTX, REQ_RESULTS: REQ_RESULTS, REQ_ID_RE: REQ_ID_RE, REQ_LATE_MS: REQ_LATE_MS, reqPendMs: reqPendMs,
    stampReq: stampReq, reqHit: reqHit, wrapChain: wrapChain, wrapWrites: wrapWrites, stableJson: stableJson, reqObj: reqObj, reqSalted: reqSalted, reqDigest: reqDigest,
    reqDigestOld: reqDigestOld, reqObjOld: reqObjOld, reqOldFmt: reqOldFmt, reqDigestOk: reqDigestOk, reqObjOk: reqObjOk, reqRoot: reqRoot, reqRootReply: reqRootReply,
    reqAlias: reqAlias, reqBizId: reqBizId, reqVerifyWait: reqVerifyWait, reqReplay: reqReplay, reqNotAccepted: reqNotAccepted, reqUnknown: reqUnknown,
    reqBegin: reqBegin, reqBizLookup: reqBizLookup, reqEndErr: reqEndErr, reqEnd: reqEnd };
};
