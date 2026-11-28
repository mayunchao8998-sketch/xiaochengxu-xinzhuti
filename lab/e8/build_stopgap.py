# E8 批 1.5 · 最小 I8 止血包构建脚本（2026-09-24，代码）
# 底版：_备份/api-index.js.before-20260921-代码2修复003（09-21 19:41，见 docs/E8-止血包说明-20260924.md 选底版的理由）
# 只加两道闸 + 入口开关，别的一行不动；每处补丁都断言命中恰好一次。输出到 _E8止血包/api/
import os, io, shutil, hashlib, json
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# 2026-09-27 72b ②（审核 5de）：底版改读 lab/e8/_base/api/index.js（git 里那份，原是 _备份 那份逐字拷贝；这一版去掉了 expireLocks 两处调用——用户令取消锁货 3 天期限）
BASE = os.path.join(ROOT, 'lab', 'e8', '_base', 'api', 'index.js')
OUT = os.path.join(ROOT, '_E8止血包', 'api')
src = io.open(BASE, encoding='utf-8').read()
def sub(o, n):
    global src
    c = src.count(o)
    assert c == 1, ('补丁锚点没命中恰好一次', c, o[:80])
    src = src.replace(o, n)

TAG = '// ★ E8 止血包（2026-09-24）'
# ── 公共：两道闸要用的小函数 + 入口开关 ──
sub("function normCompanyKey(str) {", TAG + """：闸一 / 闸二 / 入口开关用到的小函数（只加，不改原有函数）
// 名下有没有单（计划 / 出库单，按 openid）
async function e8RecordCount(ids) {
  ids = (ids || []).filter(Boolean).map(String);
  if (!ids.length) return 0;
  const z = function () { return { total: 0 }; };
  const a = await db.collection(PLANS).where({ _openid: _.in(ids) }).count().catch(z);
  const b = await db.collection(ORDERS).where({ _openid: _.in(ids) }).count().catch(z);
  return (a.total || 0) + (b.total || 0);
}
// 单上记的公司（客户提的计划 customerName＝提交时的公司全称）和这个客户现在的公司核一遍；单上没记公司的按原口径（本人 openid）
function e8CoOk(me, p) {
  if (!me || me.role !== 'guest' || !p) return true;
  const rec = normCompanyKey(p.customerName || p.company || '');
  if (!rec) return true;
  // 隔离审查（审核定 2）：companyKey 和 company 不一致的老账号，两个任一对上就算自己的
  const k1 = String(me.companyKey || ''), k2 = normCompanyKey(me.company || '');
  return (!!k1 && rec === k1) || (!!k2 && rec === k2);
}
// 入口开关：switches 集合 _id 'entry'，{ paused: true } 全停，或 { pause: { submitPlan: true, ... } } 单停；集合 / 文档不存在＝不停。
// 不缓存：只有那几个写入口才读它（写得少），关 / 开当场生效
// 隔离审查（审核定 5）：只有「集合或那条记录不存在」才算不停；读超时、没权限这类别的错一律按停处理，并留日志
// 隔离审查（审核定 3）：「不存在」只认错误码——按 _id 查条件（记录不在是空数组、不报错）；只有集合不存在 -502005 算没建，别的错一律按停
async function e8SwitchDoc(id) {
  try { const r = await db.collection('switches').where({ _id: id }).limit(1).get(); return { v: ((r && r.data) || [])[0] || {} }; }
  catch (err) { if (err && Number(err.errCode) === -502005) return { v: {} }; console.error('[E8] 开关读不到，按停处理', id, err && (err.errCode + ' ' + (err.errMsg || err.message))); return { v: {}, err: true }; }
}
async function e8Switch() {
  const s = await e8SwitchDoc('entry');
  return s.err ? { paused: true } : s.v;
}
const E8_PAUSABLE = ['register', 'submitPlan', 'addOrder', 'setUserRole', 'submitCustStock', 'issueSaleBill'];   // 审核 09-24 加 issueSaleBill；addOrder 能停，但迁移窗口默认配置不停它（入库是事后记录）
// 读开关（审核 09-24）：switches._id 'guestRead' { open: false } 时客户的全部查询回维护中，内部岗不受影响；平时开着，只在发现越权要紧急止损时关；文档不存在＝开
async function e8GuestReadClosed() {
  const s = await e8SwitchDoc('guestRead');
  return s.err || s.v.open === false;
}
function e8IsRead(action) { return /^(q[A-Z]|my[A-Z]|list[A-Z])/.test(action) || action === 'custStockList'; }
async function e8Paused(action) {
  if (E8_PAUSABLE.indexOf(action) < 0) return false;
  const s = await e8Switch();
  return s.paused === true || !!(s.pause && s.pause[action] === true);
}
function normCompanyKey(str) {""")
# ── 入口开关：注册（在认人之前）+ 其他写入口 ──
sub("""    if (action === 'register') return await actRegister(openid, event);""", """    """ + TAG + """：入口开关——迁移窗口里暂停写新单的入口（注册、提计划、入库登记、改岗）；只挡写，读照常
    if (await e8Paused(action)) return fail('系统维护中，稍后再试');
    if (action === 'register') return await actRegister(openid, event);""")
# ── 闸一：被移除 / 驳回的人重新注册，名下有单的不许换公司、不许在客户和内部之间换岗 ──
sub("""  // 手机号：本系统已取消账号密码，改用一键手机号登记（2026-09-16 马超定）。""", TAG + """ 闸一：重新注册（原记录被驳回，或原账号已被删掉、这次没有记录）而这个微信名下有单——
  // 换公司（客户：名下客户计划记的公司≠这次填的公司）或在客户和内部之间换岗 → 拒。回原公司原岗位照旧
  if (await e8RecordCount([openid]) > 0) {
    // 这个微信名下的单是以什么岗位建的：底版每张单的第一条操作记录带 byRole（logOf）；认不出的不当客户单（线上 30 张提交人查不到的计划就是这种）
    const pz = await db.collection(PLANS).where({ _openid: openid }).field({ customerName: true, logs: true, status: true, confirmBy: true }).limit(200).get().catch(function () { return { data: [] }; });
    const oz = await db.collection(ORDERS).where({ _openid: openid }).field({ logs: true }).limit(200).get().catch(function () { return { data: [] }; });
    // 隔离审查（审核定 2）兜底：logs 里没有 byRole 的计划，status 是 customer_submitted、或有 confirmBy（业务经理确认过客户计划）的，按客户单
    const roleAt = function (d) { const l = (Array.isArray(d.logs) ? d.logs : [])[0]; const r0 = String((l && l.byRole) || ''); if (r0) return r0; return (d.status === 'customer_submitted' || d.confirmBy) ? 'guest' : ''; };
    const docs0 = (pz.data || []).concat(oz.data || []);
    const custPlans = (pz.data || []).filter(function (p) { return roleAt(p) === 'guest'; });
    const wasRoles = docs0.map(roleAt).filter(Boolean);
    const wasGuest = exist ? exist.role === 'guest' : custPlans.length > 0;
    const wasInternal = exist ? exist.role !== 'guest' : wasRoles.some(function (r) { return r !== 'guest'; });
    // 客户 ↔ 内部换边：一律统一话术
    if ((role === 'guest' && wasInternal) || (role !== 'guest' && wasGuest)) return fail('无权限或不存在');   // 旧前端兼容：越权只回这一句
    // 客户换公司：名下客户计划记的公司≠这次填的
    if (role === 'guest' && custPlans.some(function (p) { const k = normCompanyKey(p.customerName || ''); return k && k !== companyKey; })) return fail('无权限或不存在');
    // 被删的内部员工换岗重新申请（隔离审查 3，审核定）：按原岗位照常放行；换岗明确提示走交接
    const prevRole = exist ? exist.role : (wasRoles.filter(function (r) { return r !== 'guest'; })[0] || '');
    if (role !== 'guest' && prevRole && prevRole !== 'guest' && prevRole !== role) return fail('请先走交接');
  }

  // 手机号：本系统已取消账号密码，改用一键手机号登记（2026-09-16 马超定）。""")
# 闸一（改岗）：名下有单的不许在客户和内部之间改
sub("""  if (u.role === role) return fail('岗位没有变化');
  const r = await db.collection(USERS).doc(id).update({""", """  if (u.role === role) return fail('岗位没有变化');
  """ + TAG + """ 闸一：名下有单的不许在客户和内部之间改岗
  if ((u.role === 'guest') !== (role === 'guest') && await e8RecordCount([u._openid, u.uid, u.oldOpenid]) > 0) return fail('无权限或不存在');
  const r = await db.collection(USERS).doc(id).update({""")
# ── 闸二：拦跨公司读写（客户按单上记的公司核，核不上就当不存在）──
sub("""    const r = await db.collection(PLANS).where({ _openid: meIds(me) })
      .orderBy('createTime', 'desc').limit(50).get();
    const list = r.data || [];""", """    const r = await db.collection(PLANS).where({ _openid: meIds(me) })
      .orderBy('createTime', 'desc').limit(50).get();
    const list = (r.data || []).filter(function (p) { return e8CoOk(me, p); });   """ + TAG + """ 闸二：单上记的公司≠现在的公司，不给""")
sub("""  const pr = await pq.orderBy('createTime', 'desc').limit(300).get().catch(function () { return { data: [] }; });
  let outs = [];""", """  const pr0 = await pq.orderBy('createTime', 'desc').limit(300).get().catch(function () { return { data: [] }; });
  const pr = { data: (pr0.data || []).filter(function (p) { return e8CoOk(me, p); }) };   """ + TAG + """ 闸二
  let outs = [];""")
sub("""    if (!me) return fail('尚未注册');""", """    if (!me) return fail('尚未注册');
    """ + TAG + """：客户读开关（紧急止损用）
    if (me.role === 'guest' && e8IsRead(action) && await e8GuestReadClosed()) return fail('系统维护中，稍后再试');""")
sub("""    switch (action) {
      case 'qGuestStock':""", """    """ + TAG + """ 闸二：客户按计划 id 读写（改 / 撤 / 补车 / 出提货单 / 申请撤回）先核单上记的公司，核不上回统一话术
    // 隔离审查（审核定 1）：planId 和 id 都核，任何一个不过就拦（issuePickup 只认 id，原来只核 planId||id，塞一个诱饵 planId 就绕过去了）
    if (me.role === 'guest' && ['updateMyPlan', 'cancelMyPlan', 'fillLockTrucks', 'issuePickup', 'applyPlanWithdraw'].indexOf(action) >= 0) {
      const pids = [event.planId, event.id].filter(function (x) { return x !== undefined && x !== null && String(x) !== ''; }).map(String);
      for (let i = 0; i < pids.length; i++) {
        const pg0 = await db.collection(PLANS).doc(pids[i]).get().catch(function () { return null; });
        if (pg0 && pg0.data && !e8CoOk(me, pg0.data)) return fail('无权限或不存在');
      }
    }
    // 隔离审查（审核定 4）：cancelRequest 也过闸二——申请挂的计划核不上公司就当不存在
    if (me.role === 'guest' && action === 'cancelRequest' && event.id) {
      const rq0 = await db.collection(REQUESTS).doc(String(event.id)).get().catch(function () { return null; });
      const pid0 = rq0 && rq0.data && (rq0.data.planId || '');
      if (pid0) { const pg1 = await db.collection(PLANS).doc(String(pid0)).get().catch(function () { return null; }); if (pg1 && pg1.data && !e8CoOk(me, pg1.data)) return fail('无权限或不存在'); }
    }
    switch (action) {
      case 'qGuestStock':""")
os.makedirs(OUT, exist_ok=True)
io.open(os.path.join(OUT, 'index.js'), 'w', encoding='utf-8').write(src)
for f in ('holiday.js', 'package.json', 'config.json'):
    shutil.copy(os.path.join(ROOT, 'cloudfunctions', 'api', f), os.path.join(OUT, f))
print('ok', hashlib.sha1(src.encode('utf-8')).hexdigest()[:12], len(src.split('\n')), '行')
