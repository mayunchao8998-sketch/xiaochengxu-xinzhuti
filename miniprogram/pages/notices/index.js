// 2026-10-05 乙组 E14 前端：通知列表（分包 pages/notices，五页预览「通知-1列表」）
// 数据：qNotices（每页 20 条、复合游标 createdAt_id）；顶部两格：qNoticeCount{withTodo}。
// 点一行：走中央路由 route.open（权限由详情 _gate / resolveBiz 判）。
const { call } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-10-24 F2-01：标已读也走三态（幂等动作，结果未明静默，下次进来以服务端为准）
const fmt = require('../../utils/fmt.js');
const N = require('../../utils/notice.js');
const ROUTE = require('../../utils/route.js');
const TL = require('../../utils/todolocate.js');

const lite = require('../../utils/lite.js').lite;   // P084：降级判定全站一处
// 2026-10-05 E14 返修（Codex 协同闭环复核第一节）：
//   C1 点一行只登记「等这一项读成功」（N.expect），不先标已读；详情 / 审批页把那一项摆上屏后才请求 markNoticeRead，服务端回成功才灭红点。
//      标已读失败、详情没读成（无权 / 失效 / 断网）红点和数字都不动；两格读失败显示「未知」，不把上次的数当新数。
//   C6 顶部第二格只数「通知里环节自发送后没变的事项」，不是全部待办：字面「待办」改「通知待响应」，行上胶囊同口径「待响应」。
//   第 5 项 changed === true 只说明原环节变了，不出「已办」胶囊；null 出「未知」。
//   第 6 项 审批申请：挂着单的直达那张单（详情里就是这条申请），没挂单的落审批页按申请 _id 高亮；已不在待审批的明说。
//      返回：本页还在栈里的就地重取（原分类、原条数、原位置）；本页被切页签收掉的，下次进来按一次性钥匙恢复原分类、原条数、原位置。
//   N01 后端扫满一轮还不够一页时会带着游标回短页：只要游标不为 0 就接着取（自动续取有上限，余下的露「加载更多」），不当成到底。
const LOC_KEY = { '/pages/approve/index': 'approve' };   // 父页 → todolocate 钥匙名（只有审批页按申请高亮）
const PAGE = '/pages/notices/index', AUTO_MAX = 5;
function row(x) {
  // 问330 3：「未知」整词去掉；待办只留在优先块（未读且环节没变），已办写「已处理」（补3：照定稿字面，待办态写「待响应」），缺货信号没看过写「新」
  // 问330 7：已办的旧行不挂未读点
  const oos = x.kind === 'oos' || x.kind === 'oosOff';
  const st = oos ? (x.read ? '' : '新') : x.changed === true ? '已处理' : (x.changed === false && x.read ? '待响应' : '');
  const todo = !oos && x.changed === false && !x.read;
  return { id: x.id, bizType: x.bizType || '', bizId: x.bizId || '', title: x.title || '', read: !!x.read, st: st, todo: todo,
    dot: !x.read && x.changed !== true, sub: String(x.sub || ''), kind: String(x.kind || ''), ref: String(x.ref || ''), page: String(x.page || ''),
    cells: Array.isArray(x.cells) ? x.cells : [], at0: x.createdAt, td: isToday(x.createdAt), tm: tmOf(x.createdAt), day: dayOf(x.createdAt) };
}

// 问330 4：分组按日期（今天、10月29日…），不带条数；非今天的行时间留空（日期已在分组标题）
function isToday(v) { const c = fmt.cnParts(v), t = fmt.cnParts(); return !!(c && c.y === t.y && c.m === t.m && c.d === t.d); }
function tmOf(v) { const c = fmt.cnParts(v); if (!c) return ''; return isToday(v) ? fmt.pad(c.H) + ':' + fmt.pad(c.M) : ''; }
function dayOf(v) { const c = fmt.cnParts(v); if (!c) return '更早'; return isToday(v) ? '今天' : c.m + '月' + c.d + '日'; }
// 问330 2：压库提醒按标题每天合并，只留最新一条（列表是按时间倒序，先见的就是最新）
function dedupe(list) {
  const seen = {};
  return list.filter(r => {
    if (r.kind !== 'aged') return true;
    const k = r.title; if (seen[k]) return false; seen[k] = 1; return true;
  });
}
// 问330：优先块＝未读待办；其余按日期分组；优先块里的行不在分组里重复
function build(list) {
  const rows = dedupe(list), pri = [], groups = [], idx = {};
  rows.forEach((r, i) => {
    const o = Object.assign({}, r, { i: list.indexOf(r) });
    if (r.todo) { o.tm = r.tm || dayShort(r.at0); pri.push(o); return; }
    let g = idx[r.day];
    if (!g) { g = idx[r.day] = { sec: r.day, rows: [] }; groups.push(g); }
    g.rows.push(o);
  });
  return { pri: pri, groups: groups };
}
function dayShort(v) { const c = fmt.cnParts(v); return c ? c.m + '月' + c.d + '日' : ''; }

Page({
  data: { lite: false, only: '', list: [], pri: [], groups: [], unread: 0, todo: 0, cnt: '', ready: false, err: false, more: false,
    oosShow: false, oos: null, oosErr: '', oosOff: false },   // 问088 L423-2／3 缺货信号半屏

  show(list, extra) { this.setData(Object.assign({ list: list }, build(list), extra)); },

  onLoad() {
    this.setData({ lite: lite() });
    const c = ROUTE.takeCtx(PAGE);   // 本页被收掉后重进：一次性钥匙里的原分类、原条数、原位置
    if (c && c.filter && (c.filter.only === '' || c.filter.only === 'unread')) this.setData({ only: c.filter.only });
    this._restore = c ? { n: Math.max(0, Math.min(200, Number(c.filter && c.filter.n) || 0)), top: Number(c.scrollTop) || 0 } : null;
    this.reload();
  },
  // 问1192：页顶统一分段条（components/bookbar）切账后重取；读接口是否带账以 utils/curbook.FOLLOW 为准
  onBookChange() { this._cursor = 0; this.setData({ list: [], pri: [], groups: [], ready: false, more: false }); this.reload(); },
  onShow() {
    if (!this._back) return;
    this._back = false;
    N.cancel();
    this._markRead(N.takeAcked());
    this.refresh();
  },
  onPullDownRefresh() { this.reload().then(() => wx.stopPullDownRefresh(), () => wx.stopPullDownRefresh()); },
  onPageScroll(e) { this._top = (e && e.scrollTop) || 0; },
  onReachBottom() { if (this._cursor && !this._busy) this.page(false); },
  loadMore() { if (this._cursor && !this._busy) this.page(false); },

  reload() {
    this._cursor = 0;
    this.counts();
    const r = this._restore; this._restore = null;
    if (r && r.n) return this.fill(r.n).then(() => { if (r.top) setTimeout(() => { try { wx.pageScrollTo({ scrollTop: r.top, duration: 0 }); } catch (e) {} }, 50); });
    return this.page(true);
  },
  counts() {
    return call('qNoticeCount', { withTodo: true }).then(d => {
      const un = Math.max(0, Number(d && d.unread) || 0);
      this.setData({ cnt: 'ok', unread: un, todo: Math.min(un, Math.max(0, Number(d && d.todo) || 0)) });   // 问331：待办是未读里的一部分，M 不超 N
    }, () => { this.setData({ cnt: 'unk' }); });
  },
  _q(cursor, limit) {
    const arg = { limit: limit };
    if (cursor) arg.cursor = cursor;
    if (this.data.only) arg.only = this.data.only;
    return call('qNotices', arg);
  },
  page(first) {
    if (this._busy) return Promise.resolve();
    this._busy = true;
    const seq = this._seq = (this._seq || 0) + 1;
    let add = [], cur = first ? 0 : this._cursor, k = 0;
    const step = () => this._q(cur, 20).then(d => {
      add = add.concat(((d && d.list) || []).map(row)); cur = (d && d.cursor) || 0; k++;
      if (add.length < 20 && cur && k < AUTO_MAX) return step();   // 一轮被过滤得不够一页：接着取，不当成到底
    });
    return step().then(() => {
      this._busy = false;
      if (seq !== this._seq) return;
      this._cursor = cur;
      this.show(first ? add : this.data.list.concat(add), { ready: true, err: false, more: !!cur });
    }, () => {
      this._busy = false;
      if (seq !== this._seq) return;
      this.setData({ err: true, ready: true });
    });
  },
  // 按条数就地重取（复合游标不漏不重）；失败保留原列表
  fill(want) {
    const seq = this._seq = (this._seq || 0) + 1;
    this._busy = true;
    let acc = [], cur = 0;
    const step = () => this._q(cur, 30).then(d => {
      acc = acc.concat(((d && d.list) || []).map(row)); cur = (d && d.cursor) || 0;
      if (acc.length < want && cur) return step();
    });
    return step().then(() => {
      this._busy = false;
      if (seq !== this._seq) return;
      this._cursor = cur;
      this.show(acc, { ready: true, err: false, more: !!cur });
    }, () => {
      this._busy = false;
      if (seq !== this._seq) return;
      if (!this.data.list.length) this.setData({ err: true, ready: true });
    });
  },
  refresh() {
    this.counts();
    const want = this.data.list.length;
    return want ? this.fill(want) : this.page(true);
  },
  _markRead(ids) {
    if (!ids || !ids.length) return;
    let hit = false;
    const list = this.data.list.map(x => {
      if (ids.indexOf(x.id) < 0 || x.read) return x;
      hit = true;
      return Object.assign({}, x, { read: true, dot: false, todo: false, st: x.st === '新' ? '' : x.st });
    });
    if (hit) this.show(list, {});
  },
  // 问331：全部已读——服务端清本人全部未读（只清红点，不改业务状态），成功后列表点、优先块、未读数、底栏角标一起归零
  readAll() {
    if ((this.data.cnt === 'ok' && !this.data.unread) || this._readingAll) return Promise.resolve();
    this._readingAll = true;
    return submitFlow('markNoticeRead', { all: true }).then(() => {
      this._readingAll = false;
      N.dirty();
      this._markRead(this.data.list.map(x => x.id));
      this.setData({ unread: 0, cnt: 'ok' });
      this.counts();
    }, () => { this._readingAll = false; });
  },
  retry() { this.setData({ err: false, ready: false }); this.reload(); },
  pick(e) {
    const v = String(e.currentTarget.dataset.v || '');
    if (v === this.data.only) return;
    this._busy = false;
    this.setData({ only: v, list: [], pri: [], groups: [], ready: false, more: false });
    this._cursor = 0;
    this.page(true);
  },

  // 问088 L423-2／3：数由服务端现算（物采看全部客户、业务经理只看自己的客户），读成功才标已读
  oosOpen(it) {
    const seq = this._oosSeq = (this._oosSeq || 0) + 1;
    this.setData({ oosShow: true, oosOff: false, oos: null, oosErr: '' });
    return call('qOosSignal', { ref: it.ref }).then(d => {
      if (seq !== this._oosSeq) return;
      this.setData({ oos: d || null, oosErr: d ? '' : '没有可看的询价' });
      if (d && !it.read) submitFlow('markNoticeRead', { ids: [it.id] }).then(() => { this._markRead([it.id]); N.dirty(); this.counts(); }, () => {});
    }, err => {
      if (seq !== this._oosSeq) return;
      this.setData({ oosErr: (err && err.message) || '现在查不到，请稍后再试' });
    });
  },
  // 问088补 L402：缺货解除半屏（到货、在库可用、询价客户；只有本人名下客户），读成功才标已读
  offOpen(it) {
    const seq = this._oosSeq = (this._oosSeq || 0) + 1;
    this.setData({ oosShow: true, oosOff: true, oos: null, oosErr: '' });
    return call('qOosOff', { ref: it.ref }).then(d => {
      if (seq !== this._oosSeq) return;
      this.setData({ oos: d || null, oosErr: d ? '' : '没有可看的询价' });
      if (d && !it.read) submitFlow('markNoticeRead', { ids: [it.id] }).then(() => { this._markRead([it.id]); N.dirty(); this.counts(); }, () => {});
    }, err => {
      if (seq !== this._oosSeq) return;
      this.setData({ oosErr: (err && err.message) || '现在查不到，请稍后再试' });
    });
  },
  offGo(e) {
    const pid = String(e.detail && e.detail.pid || '');
    if (pid) require('../../utils/go.js').go('navigateTo', '/pages/detail/index?plan=' + encodeURIComponent(pid) + '&from=notices', { what: '计划' });
  },
  oosClose() { this._oosSeq = (this._oosSeq || 0) + 1; this.setData({ oosShow: false }); },

  open(e) {
    const i = Number(e.currentTarget.dataset.i), it = this.data.list[i];
    if (!it || this._opening) return Promise.resolve();
    this._opening = true;
    const end = () => { this._opening = false; };
    if (it.kind === 'oos') { end(); return this.oosOpen(it); }   // 问088 L423：缺货信号点开半屏
    if (it.kind === 'oosOff') { end(); return this.offOpen(it); }   // 问088补 L402：缺货解除点开半屏
    // J05 压库提醒：点开去查库存那一页（带规格），读成功才标已读
    if (it.kind === 'aged' && /^pages\/inventory\/index/.test(String(it.page || ''))) {
      const rd = it.read ? Promise.resolve() : submitFlow('markNoticeRead', { ids: [it.id] }).then(() => { this._markRead([it.id]); N.dirty(); this.counts(); }, () => {});
      return rd.then(() => { end(); require('../../utils/go.js').go('navigateTo', '/' + it.page, { what: '库存页' }); }, end);
    }
    // 没挂对象的（账号类）：正文就是这一行，服务端回成功才灭红点
    if (!it.bizType || !it.bizId) {
      if (it.read) { end(); return Promise.resolve(); }
      return submitFlow('markNoticeRead', { ids: [it.id] }).then(() => { this._markRead([it.id]); N.dirty(); this.counts(); }, () => {}).then(end, end);
    }
    const isReq = it.bizType === 'request';
    const ctx = { page: PAGE, filter: { only: this.data.only, n: this.data.list.length }, scrollTop: this._top || 0 };
    const pre = isReq ? call('resolveBiz', { bizType: 'request', bizId: it.bizId }).then(r => r || null, () => null) : Promise.resolve(null);
    return pre.then(rz => {
      let to = { bizType: it.bizType, bizId: it.bizId };
      const nid = it.read ? '' : it.id;
      if (!isReq) N.expect(nid, [it.bizType + '|' + it.bizId]);
      else if (rz && rz.ok) {
        const tg = rz.target && rz.target.bizType && rz.target.bizId ? rz.target : null;
        if (rz.pending === false) wx.showToast({ title: '这条申请已不在待审批', icon: 'none', duration: 2500 });
        if (tg) { to = { bizType: tg.bizType, bizId: tg.bizId }; N.expect(nid, [tg.bizType + '|' + tg.bizId]); }
        else if (rz.pending === false) {
          // 申请已读到（resolveBiz 读的就是这条申请）、已明说不在待审批：服务端回成功才标已读
          if (nid) submitFlow('markNoticeRead', { ids: [nid] }).then(() => { this._markRead([nid]); N.dirty(); this.counts(); }, () => {});
        } else if (LOC_KEY[rz.parent]) {
          // 审批页对领导 / 运维不是页签（领导的「审批」页签是计划审批）：按已知子页压栈进去（本页留在栈里，返回就地恢复），钥匙按申请 _id 落、不带 open
          TL.dropLocate(LOC_KEY[rz.parent], [{ code: it.bizId }], 1); N.expect(nid, ['request|' + it.bizId]);
          // 2026-10-05 wr1（返回恢复，审核定）：审批页已在栈里——栈顶就地重定位、栈下退回那一层，不再压一层（要按两次返回、落两份实例）
          if (require('../../utils/go.js').reuseInStack(rz.parent)) return;
          to = { route: rz.parent };
        }
      }
      this._back = true;
      return ROUTE.open(Object.assign(to.route ? { route: to.route } : { bizType: to.bizType, bizId: to.bizId }, { from: 'notice', what: '这一条', ctx: ctx })).then(r => {
        if (r && r.how === 'locked') { N.cancel(); this._back = false; return; }
        if (r && !r.ok && r.how === 'home') { N.cancel(); wx.showToast({ title: '没能打开这一条', icon: 'none', duration: 2500 }); }
      });
    }).then(end, end);
  }
});
