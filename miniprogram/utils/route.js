// 中央路由（2026-10-04 乙组 E10，方案-E10-E13-E14 §一）：通知直达、任务点击、深链、已知 route 的唯一入口。
// open({ bizType, bizId, route, from, ctx, what }) → Promise<{ ok, how }>
//   · 闻喜库：一律回提货任务页（go.goTab），不问 resolveBiz、不认 route（与 welcome / go.js 现状一致）；
//   · 带单据（order / plan / cs / settle）：进详情，详情 _gate 先问 resolveBiz 再取数，无权与不存在同一块；
//   · 审批申请（request）：先问 resolveBiz，能看落父页（backToParent），不能看 / 断网进详情出无权块或网络不通块；
//   · 只带 route：本岗页签 → goTab；本岗允许的非页签父页、已知子页 → navigateTo；不认识的一律回本岗首页（保守 A-2）；
//   · 重复点击：800ms 内、或上一跳还没结束（最多等 3 秒）一律丢弃；
//   · 跳转失败：交给 go.js（栈满 redirectTo，失败出弹框）。
// 返回恢复（保守 A-3）：ctx = { page, filter, scrollTop, locate:{ go, code } } 离开前存本机一次性钥匙 routeCtx（按父页逻辑路径分键，TTL 同 intent），
// 父页 onShow 开头调 restoreCtx(this, 逻辑路径)：取一次就删；只在这个页面实例第一次 onShow 时恢复（还在栈里的实例 navigateBack 本身就保留了）。
const G = require('./go.js');
const CTX_KEY = 'routeCtx';
const LOCK_MS = 800, BUSY_MAX = 3000;
const DETAIL_ARG = { order: 'id', plan: 'plan', cs: 'cs', settle: 'settle' };
// 已知非页签子页：待办落点（todonav.PAGE_OF）以外再加详情页；闻喜库两页不在这里
const CHILD = ['/pages/detail/index', '/pages/plan/index', '/pages/planexport/index', '/pages/planapprove/index', '/pages/approve/index', '/pages/settle/index',
  '/pages/saleinvoice/index', '/pages/invoice/index', '/pages/binder/index', '/pages/list/index', '/pages/import/index',
  '/pages/request/index', '/pages/mine/index', '/pages/reqverify/index', '/pages/pickup-tool/index', '/pages/myplan/index', '/pages/salesplan/index',
  '/pages/opsfix/health', '/pages/opsfix/invcheck', '/pages/opsfix/patrol'];   // 2026-10-16 N01：运维超期卡的落点
let lockAt = 0, busy = false;

function role_() { return require('./role.js').getRole(); }
function locked_() {
  const now = Date.now();
  if (now - lockAt < LOCK_MS) return true;
  if (busy && now - lockAt < BUSY_MAX) return true;
  lockAt = now; busy = true;
  return false;
}
function free_() { busy = false; }
function norm_(p) {
  let s = String(p || '').split('?')[0].trim();
  if (!s) return '';
  if (s.charAt(0) !== '/') s = '/' + s;
  return s.replace(/\/+$/, '');
}
function query_(p) { const s = String(p || ''), i = s.indexOf('?'); return i >= 0 ? s.slice(i) : ''; }

// 只带 route：本岗可进才去，不认识的回本岗首页
function byRoute_(route, what, done) {
  const R = require('./role.js'), S = require('./slot.js'), role = R.getRole(), p = norm_(route);
  if (!p) { G.goHome(); done('home', false); return; }
  const inTabs = R.tabsOf(role).some(function (t) { return t.path === p || S.slotOf(t.path, role) === S.slotOf(p, role); });
  if (inTabs) { G.goTab(p); done('tab', true); return; }
  if ((G.EXTRA_PARENT[role] || []).indexOf(p) >= 0 || CHILD.indexOf(p) >= 0) {
    G.go('navigateTo', p + query_(route), { what: what || '这一页', hard: true, ok: function () { done('navigateTo', true); } });
    setTimeout(function () { done('timeout', false); }, BUSY_MAX);
    return;
  }
  G.goHome(); done('home', false);
}

function detailUrl_(bizType, bizId, from) {
  return '/pages/detail/index?' + DETAIL_ARG[bizType] + '=' + encodeURIComponent(bizId) + '&from=' + encodeURIComponent(from || 'route');
}

function open(o) {
  o = o || {};
  if (locked_()) return Promise.resolve({ ok: false, how: 'locked' });
  return new Promise(function (resolve) {
    let settled = false;
    const done = function (how, ok) { if (settled) return; settled = true; free_(); resolve({ ok: ok !== false, how: how }); };
    // 2026-10-05 wr1（本版五优先·直达）：已接入的类型（单据四类、审批申请）出错——缺号、跳转前抛错——明说「没能打开这一条」、留在原页，
    //   不静默回首页；无效号 / 无权 / 已失效照旧由详情 _gate、resolveBiz 出同一句无权块。未知类型、什么都没带的仍回本岗首页（兼容，未改）
    const known = !!(DETAIL_ARG[String(o.bizType || '')] || String(o.bizType || '') === 'request');
    const bad = function (how) { try { wx.showToast({ title: '没能打开这一条', icon: 'none', duration: 2500 }); } catch (e) {} done(how, false); };
    try {
      if (role_() === 'wenxi') { G.goTab('/pages/wxtask/index'); done('wenxi'); return; }
      if (o.ctx && o.ctx.page) saveCtx(o.ctx.page, o.ctx);
      const t = String(o.bizType || ''), id = String(o.bizId || '').trim();
      if (DETAIL_ARG[t] && id) {
        G.go('navigateTo', detailUrl_(t, id, o.from), { what: o.what || '这一单', hard: true, ok: function () { done('detail'); } });
        setTimeout(function () { done('timeout', false); }, BUSY_MAX);
        return;
      }
      if (t === 'request' && id) {
        require('./api.js').call('resolveBiz', { bizType: 'request', bizId: id }).then(function (r) {
          if (r && r.ok) {
            // 2026-10-05 wr1：落审批页时定位到那一条申请；从列表（通知页）点进来按已知父页压栈（同 byRoute_），不用 backToParent——
            //   backToParent 是给无权详情退场用的，第 4 步 redirectTo 会把通知页替掉，返回就回不到原处
            if (r.parent === '/pages/approve/index') require('./todolocate.js').dropLocate('approve', [{ code: 'req:' + id }], 1);
            const reused = r.parent ? G.reuseInStack(r.parent) : '';   // 审批页已在栈顶 / 栈下：不重复压栈
            if (reused) { done(reused === 'top' ? 'here' : 'back', true); return; }
            if (r.parent) { byRoute_(r.parent, o.what, function (how, ok) { done(how === 'home' ? 'home' : 'parent', ok); }); return; }
            G.backToParent('request', { parent: '' }); done('parent'); return;
          }
          G.go('navigateTo', '/pages/detail/index?req=' + encodeURIComponent(id) + '&from=' + encodeURIComponent(o.from || 'route'), { what: '这一单', hard: true });
          done('denied', false);
        }, function () {
          G.go('navigateTo', '/pages/detail/index?req=' + encodeURIComponent(id) + '&from=' + encodeURIComponent(o.from || 'route'), { what: '这一单', hard: true });
          done('net', false);
        });
        return;
      }
      if (known) { bad('noid'); return; }   // 2026-10-05 wr1：已接入类型缺号
      if (o.route) { byRoute_(o.route, o.what, done); return; }
      G.goHome(); done('home', false);   // 未知类型：兼容行为，回本岗首页
    } catch (e) { console.error('[route] open 失败', e); if (known) { bad('error'); return; } G.goHome(); done('home', false); }
  });
}

// ── 返回恢复：一次性钥匙 routeCtx ──
function ctxAll_() { try { const v = wx.getStorageSync(CTX_KEY); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } }
function ctxSave_(a) { try { wx.setStorageSync(CTX_KEY, a); } catch (e) {} }
function saveCtx(page, ctx) {
  const p = norm_(page);
  if (!p || !ctx) return;
  const a = ctxAll_(), c = { at: Date.now() };
  if (ctx.filter && typeof ctx.filter === 'object') c.filter = ctx.filter;
  if (typeof ctx.scrollTop === 'number' && ctx.scrollTop > 0) c.scrollTop = ctx.scrollTop;
  if (ctx.locate && ctx.locate.go && ctx.locate.code) c.locate = { go: String(ctx.locate.go), code: String(ctx.locate.code) };
  a[p] = c; ctxSave_(a);
}
function takeCtx(page) {
  const p = norm_(page), a = ctxAll_(), c = a[p];
  if (!c) return null;
  delete a[p]; ctxSave_(a);
  const TTL = require('./intent.js').TTL;
  return Date.now() - (c.at || 0) <= TTL ? c : null;
}
// 父页 onShow 开头调：取一次就删；不是这个实例第一次 onShow 的只删不恢复
function restoreCtx(pg, page) {
  if (!pg) return false;
  const first = !pg._routeCtxSeen; pg._routeCtxSeen = true;
  const c = takeCtx(page);
  if (!c || !first) return false;
  const d = pg.data || {}, up = {};
  if (c.filter) Object.keys(c.filter).forEach(function (k) { if (Object.prototype.hasOwnProperty.call(d, k)) up[k] = c.filter[k]; });
  if (Object.keys(up).length && typeof pg.setData === 'function') pg.setData(up);
  if (c.locate) require('./todolocate.js').dropLocate(c.locate.go, [{ code: c.locate.code }], 1);
  if (c.scrollTop) setTimeout(function () { try { wx.pageScrollTo({ scrollTop: c.scrollTop, duration: 0 }); } catch (e) {} }, 300);
  return true;
}

module.exports = { open: open, saveCtx: saveCtx, takeCtx: takeCtx, restoreCtx: restoreCtx, CTX_KEY: CTX_KEY };
