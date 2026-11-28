// 2026-10-16 N15 历史会话列表（定稿 N15-历史会话-v3 帧 b～e、g）：今天／昨天／更早分组，行内粗标题＋两行以内结论＋时间；
// 左滑露出「删除」，点删除弹居中小窗二次确认（取消／删除）；空态光球＋「暂无历史对话」。2026-10-18 问085 y2 照 AI页重做定稿：一组一块玻璃、圆形图标、无结论行。
// 只读本人的（服务端按 openid 隔离）；闻喜库没有 AI，误入直接退回。
// 2026-10-19 问088 L385／L387／L388（定稿 编号预览-20261019-问088）：内部岗位左滑出「另起一支」「导出」「分享」「删除」胶囊（导出给领导、运维、业务经理，分享只在领导和业务经理之间），
//   另起的一支并在父行下面缩进、父行带「分支（个）」数格；顶部「我的对话｜共享给我的」页签；点行进历史会话内页。客户岗照旧：只有删除，点行回问 AI 页续看。
const { askFull } = require('../../../utils/ai.js');
const { getRole } = require('../../../utils/role.js');
const { go } = require('../../../utils/go.js');
const X = require('./x088_hist.js');
const DL = require('../../../utils/dlfile.js');
const X6 = Object.assign({ P_CHAT: 0, P_ARCH: 2, P_SHARE: 3, segsOf: () => [], rowsOf: ls => ls || [], actOf: t => t === 2 ? 'del' : 'arch', partOf: () => 0 }, require('./x1024_l6.js'));   // 问088补 L175／L314：分区、搜索、先归档再删除
const toast = t => { try { wx.showToast({ title: t, icon: 'none' }); } catch (e) {} };
const GROUPS = [['today', '今天'], ['yest', '昨天'], ['old', '更早']];
const icOf = t => /票|款/.test(t) ? 'yen' : /批次|差/.test(t) ? 'list' : /毛利|利润|盈/.test(t) ? 'chart' : /提|计划|能提/.test(t) ? 'doc' : /存|剩|库/.test(t) ? 'box' : 'list';
const INNER = ['boss', 'admin', 'keeper', 'purchase', 'sales'], EX_ROLES = ['boss', 'admin', 'sales'], SH_ROLES = ['boss', 'sales', 'admin'];   // 10-29 用户令：运维全部功能可用
const OPEN_X = -140;   // 左滑露出删除的位移（rpx 由 wxml 的 style 用 px 比例换算，这里只记状态 0／1）
Page({
  data: { ready: false, groups: [], empty: false, err: false, lite: false, delShow: false, delTitle: '', delSid: '', busy: false, openSid: '', menuSid: '', menuStar: false, sheet: false, sheetKind: 'spec', sheetOpts: [], sheetPick: '', chips: [], filter: '', nStar: 0, clrArm: false,
    inner: false, canEx: false, canSh: false, tab: 0, segs: [], q: '', noHit: false, segNone: false, shared: [], shEmpty: false, shErr: false, exShow: false, ex: null, toastx: '', shShow: false, cands: [], pick: 0, mode: 0 },
  onLoad() {
    this.setData({ lite: require('../../../utils/lite.js').lite() });
    if (getRole() === 'wenxi') { this.setData({ ready: true, empty: true }); return; }
    const role = getRole();
    this.setData({ inner: INNER.indexOf(role) >= 0, canEx: EX_ROLES.indexOf(role) >= 0, canSh: SH_ROLES.indexOf(role) >= 0 });
    this.setData({ segs: X6.segsOf(this.data.inner, this.data.canSh) });
    this.load();
  },
  onShow() { if (this._shown && getRole() !== 'wenxi') this.load(); this._shown = true; },
  load() {
    if (this.data.tab === X6.P_SHARE && this._shown) this.loadShared();   // 停在「共享给我的」页签回来时，一并刷新共享列表
    askFull('histList').then(r => {
      if (!r || !r.ok || !r.data || !Array.isArray(r.data.list)) { this.setData({ ready: true, err: true, groups: [], empty: false }); return; }
      this._ls = r.data.list;
      this.render();
    });
  },
  // 按当前分区＋搜索词出列表：先在分区里筛，再分「今天／昨天／更早」；搜索中只留一组「找到」
  render() {
    const all = this._ls || [], q = String(this.data.q || '').trim();
    const ls = X6.rowsOf(all, this.data.tab === X6.P_SHARE ? X6.P_CHAT : this.data.tab, q);
    const row = (x, g) => ({ sid: x.sid, title: x.title, ic: icOf(x.title || ''), t: g === 'yest' ? '昨天 ' + x.t : x.t, sub: false, nb: 0, star: !!x.star, tag: x.tag || null, nm: x.nm === true, voice: x.voice === true });
    const groups = GROUPS.map(g => ({ key: g[0], label: g[1], rows: [] }));
    const sids = {}; ls.forEach(x => { sids[x.sid] = 1; });
    const kids = sid => this.data.inner ? ls.filter(c => c.from && c.from === sid && c.sid !== sid) : [];   // L385 另起的一支并到父行下面
    ls.forEach(x => {
      if (this.data.inner && x.from && sids[x.from] && x.from !== x.sid) return;
      const gi = GROUPS.findIndex(g => g[0] === x.g); if (gi < 0) return;
      const ks = kids(x.sid), r = row(x, x.g);
      r.nb = ks.length;
      groups[gi].rows.push(r);
      ks.forEach(c => groups[gi].rows.push(Object.assign(row(c, c.g), { sub: true })));
    });
    for (let i = groups.length - 1; i >= 0; i--) if (!groups[i].rows.length) groups.splice(i, 1);
    const shown = q ? (groups.length ? [{ key: 'hit', label: '找到', rows: groups.reduce((a, g) => a.concat(g.rows), []) }] : []) : groups;
    this._all = shown;
    const v = X.view(shown, this.data.filter);
    this.setData({ ready: true, err: false, groups: v.groups, chips: v.chips, nStar: v.nStar, empty: !all.length, noHit: !!q && !v.groups.length, segNone: !q && !!all.length && !(v.groups || []).length, openSid: '' });   // 2026-10-24 审查：有会话但本分区一条没有（如全归档了），出空态不留白
  },
  // L175 搜索：只在当前分区里找
  onSearch(e) { this.setData({ q: String(e.detail.value || '').slice(0, 40) }, () => this.render()); },
  noop() {},
  // 问088 L346／L347：长按弹菜单（星标／归到…／删除）；归到…半屏选客户或规格
  rowPress(e) { const sid = e.currentTarget.dataset.sid; const r = this._rowOf(sid); this.setData({ menuSid: sid, menuStar: !!(r && r.star) }); },
  _rowOf(sid) { let f = null; (this._all || []).forEach(g => g.rows.forEach(r => { if (r.sid === sid) f = r; })); return f; },
  menuClose() { this.setData({ menuSid: '' }); },
  menuStarTap() { const sid = this.data.menuSid, v = !this.data.menuStar; this.setData({ menuSid: '' }); askFull('histMark', { sid, star: v }).then(() => this.load()); },
  menuDelTap() {
    const sid = this.data.menuSid, r = this._rowOf(sid);
    if (X6.actOf(this.data.tab) === 'arch') { this.setData({ menuSid: '' }); this.archDo(sid); return; }   // 删除只在已归档里；其余分区先归档
    this.setData({ menuSid: '', delShow: true, delSid: sid, delTitle: (r && r.title) || '' });
  },
  menuUnarchTap() { const sid = this.data.menuSid; this.setData({ menuSid: '' }); this.archDo(sid, false); },
  // L314 归档：对话移走，提示「已归档 1 条」；取消归档回到原分区
  rowAct(e) {
    const sid = e.currentTarget.dataset.sid;
    if (X6.actOf(this.data.tab) === 'del') { this.askDel(e); return; }
    this.archDo(sid);
  },
  archDo(sid, on) {
    if (this.data.busy || !sid) return;
    this.setData({ busy: true, openSid: '' });
    return askFull('histArch', { sid, on: on !== false }).then(r => {
      this.setData({ busy: false });
      if (!r || !r.ok || !r.data || r.data.ok !== true) { toast(on === false ? '没取消，再点一次' : '没归档，再点一次'); return; }
      toast(on === false ? '已取消归档' : '已归档 1 条');
      this.load();
    });
  },
  menuFileTap() { this.setData({ sheet: true, sheetSid: this.data.menuSid, menuSid: '' }); this.sheetKind({ currentTarget: { dataset: { k: 'spec' } } }); },
  sheetKind(e) {
    const k = e.currentTarget.dataset.k;
    const rows = (this._all || []).reduce((a, g) => a.concat(g.rows), []);
    this.setData({ sheetKind: k, sheetPick: '', sheetOpts: k === 'cust' ? X.custOptions(rows) : X.specOptions() });
    // 问088 L346：客户候选以服务端给的本人可见名单为准（本地已用标签只作补充）
    if (k === 'cust') askFull('histCust', {}).then(r => { if (this.data.sheetKind === 'cust' && r && r.ok && Array.isArray(r.list)) this.setData({ sheetOpts: X.custOptions(rows, r.list) }); });
  },
  sheetSel(e) { this.setData({ sheetPick: e.currentTarget.dataset.v }); },
  sheetClose() { this.setData({ sheet: false }); },
  sheetOk() {
    const t = this.data.sheetPick; if (!t) return;
    const sid = this.data.sheetSid; this.setData({ sheet: false });
    askFull('histMark', { sid, tag: { kind: this.data.sheetKind, text: t } }).then(() => this.load());
  },
  sheetClear() { const sid = this.data.sheetSid; this.setData({ sheet: false }); askFull('histMark', { sid, tag: { kind: 'spec', text: '' } }).then(() => this.load()); },
  chipTap(e) { const f = e.currentTarget.dataset.f || ''; const v = X.view(this._all || [], f); this.setData({ filter: f, groups: v.groups, chips: v.chips }); },
  starTap(e) { const sid = e.currentTarget.dataset.sid, r = this._rowOf(sid); askFull('histMark', { sid, star: !(r && r.star) }).then(() => this.load()); },
  // 问088 L352：清空历史——第一次点变红并倒数 3 秒，3 秒内再点一次才清；不弹窗
  clearTap() { X.armTap(this, 'clrArm', () => this.clearDo()); },
  clearDo() {
    const sids = []; (this._all || []).forEach(g => g.rows.forEach(r => sids.push(r.sid)));
    Promise.all(sids.map(sid => askFull('histDel', { sid }))).then(() => this.load());
  },
  tStart(e) { this._x0 = e.touches[0].clientX; this._y0 = e.touches[0].clientY; this._sid = e.currentTarget.dataset.sid; },
  tEnd(e) {
    const t = e.changedTouches[0], dx = t.clientX - this._x0, dy = t.clientY - this._y0, sid = this._sid;
    if (Math.abs(dy) > Math.abs(dx)) return;
    if (dx < -40) this.setData({ openSid: sid });
    else if (dx > 40 && this.data.openSid === sid) this.setData({ openSid: '' });
  },
  openRow(e) {
    const sid = e.currentTarget.dataset.sid;
    if (this.data.openSid) { this.setData({ openSid: '' }); return; }   // 有行露着删除时，点任意行先收回
    if (this.data.inner) { go('navigateTo', '/pages/aiask/hist/sess/index?sid=' + encodeURIComponent(sid), { what: '会话', hard: true }); return; }   // 内部岗位进历史会话内页（分支、回退、压缩）
    go('navigateTo', '/pages/aiask/index?sid=' + encodeURIComponent(sid), { what: '会话', hard: true });
  },
  // 页签（问088补 L175，问1184-04 去寄存货）：对话｜已归档｜共享；切页签搜索词保留，只在新分区里再筛
  tabGo(e) {
    const t = Number(e.currentTarget.dataset.t), ok = this.data.segs.some(g => g.t === t);
    if (!ok || t === this.data.tab) return;
    this.setData({ tab: t, openSid: '', clrArm: false }, () => { if (t === X6.P_SHARE) this.loadShared(); else this.render(); });
  },
  loadShared() {
    return askFull('histShared').then(r => {
      if (!r || !r.ok || !r.data || !Array.isArray(r.data.list)) { this.setData({ shErr: true, shared: [], shEmpty: false }); return; }
      const shared = r.data.list.map(x => ({ key: x.key, title: x.title, ic: icOf(x.title || ''), t: x.t + (x.who ? '　来自 ' + x.who : ''), mode: x.mode === 'edit' ? '可编辑' : '仅看' }));
      this.setData({ shErr: false, shared, shEmpty: !shared.length });
    });
  },
  openShared(e) { const k = e.currentTarget.dataset.k; if (k) go('navigateTo', '/pages/aiask/hist/sess/index?k=' + encodeURIComponent(k), { what: '会话', hard: true }); },
  // L385 另起一支：复制成新会话，进内页接着问
  doFork(e) {
    const sid = e.currentTarget.dataset.sid;
    if (this.data.busy || !sid || !this.data.inner) return;
    this.setData({ busy: true });
    return askFull('histFork', { sid }).then(r => {
      this.setData({ busy: false, openSid: '' });
      if (!r || !r.ok || !r.data || !r.data.sid) { toast('没另起成，再点一次'); return; }
      go('navigateTo', '/pages/aiask/hist/sess/index?sid=' + encodeURIComponent(r.data.sid), { what: '会话', hard: true });
    });
  },
  // L387 导出整段对话：复制文本／存为文本文件（文字由服务端按岗位脱敏好）
  askEx(e) {
    const sid = e.currentTarget.dataset.sid;
    if (this.data.busy || !sid || !this.data.canEx) return;
    this.setData({ busy: true });
    return askFull('histExport', { sid, book: require('../../../utils/curbook.js').get() }).then(r => {
      this.setData({ busy: false });
      if (!r || !r.ok || !r.data || typeof r.data.text !== 'string') { toast('没导出来，再点一次'); return; }
      this._exText = r.data.text; this._exName = String(e.currentTarget.dataset.title || '对话').replace(/[\\/:*?"<>|\s]/g, '').slice(0, 20) || '对话';
      this._exRep = r.data.report && r.data.report.fileID ? r.data.report : null;   // 2026-10-29 问187：有数格或研判的对话，另附正式报告
      this.setData({ exShow: true, ex: { n: Number(r.data.n) || 0, chars: Number(r.data.chars) || 0, report: !!this._exRep } });
    });
  },
  exClose() { this.setData({ exShow: false }); },
  exCopy() {
    const text = this._exText || '';
    if (!text) return;
    try { wx.setClipboardData({ data: text, success: () => { this.setData({ exShow: false, openSid: '', toastx: '已复制到剪贴板' }); clearTimeout(this._tx); this._tx = setTimeout(() => this.setData({ toastx: '' }), 1800); } }); } catch (err) {}
  },
  exReport() {
    const f = this._exRep;
    if (!f || !f.fileID) return;
    if (this._rpBusy) return;   // 问870：下载中不重复起
    this._rpBusy = true;
    wx.showLoading({ title: '打开中', mask: false });
    DL.fetch(f.fileID).then(tmp => {
      let p = tmp;
      try { const dst = wx.env.USER_DATA_PATH + '/' + String(f.fileName || '').replace(/[\\/:*?"<>|]/g, '-'); wx.getFileSystemManager().copyFileSync(tmp, dst); p = dst; } catch (err) {}
      this._rpBusy = false;
      wx.hideLoading();
      wx.openDocument({ filePath: p, fileType: 'docx', showMenu: true, fail: () => toast('打不开，稍后再试') });
    }).catch(err => { this._rpBusy = false; wx.hideLoading(); toast(err && err.timeout ? '网络慢，稍后再试' : '没打开，稍后再试'); });
  },
  exFile() {
    const text = this._exText || '';
    if (!text) return;
    const name = this._exName + '.txt';
    try {
      const p = wx.env.USER_DATA_PATH + '/' + name;
      wx.getFileSystemManager().writeFileSync(p, text, 'utf8');
      this.setData({ exShow: false, openSid: '' });
      if (typeof wx.saveFileToDisk === 'function') { wx.saveFileToDisk({ filePath: p, success: () => toast('已保存'), fail: () => toast('没存上，稍后再试') }); return; }
      if (typeof wx.shareFileMessage === 'function') { wx.shareFileMessage({ filePath: p, fileName: name, fail: () => toast('没存上，稍后再试') }); return; }
    } catch (err) {}
    toast('没存上，稍后再试');
  },
  // L388 分享给同事：站内，仅看／可编辑
  askSh(e) {
    const sid = e.currentTarget.dataset.sid;
    if (this.data.busy || !sid || !this.data.canSh) return;
    this._shSid = sid;
    this.setData({ busy: true });
    return askFull('histShareCands').then(r => {
      this.setData({ busy: false });
      const cands = r && r.ok && r.data && Array.isArray(r.data.list) ? r.data.list.map(c => ({ id: c.id, name: c.name, tag: c.tag })) : null;
      if (!cands) { toast('没读出同事名单，再点一次'); return; }
      this.setData({ shShow: true, cands, pick: 0, mode: 0 });
    });
  },
  shClose() { if (!this.data.busy) this.setData({ shShow: false }); },
  shPick(e) { this.setData({ pick: Number(e.currentTarget.dataset.i) || 0 }); },
  shMode(e) { this.setData({ mode: Number(e.currentTarget.dataset.m) === 1 ? 1 : 0 }); },
  shDo() {
    const c = this.data.cands[this.data.pick];
    if (this.data.busy || !c || !this._shSid) return;
    this.setData({ busy: true });
    return askFull('histShare', { sid: this._shSid, to: c.id, mode: this.data.mode === 1 ? 'edit' : 'view' }).then(r => {
      this.setData({ busy: false });
      if (!r || !r.ok) { toast((r && r.msg) || '没分享成，再点一次'); return; }
      this.setData({ shShow: false, openSid: '' });
      toast('已分享');
    });
  },
  askDel(e) { this.setData({ delShow: true, delSid: e.currentTarget.dataset.sid, delTitle: e.currentTarget.dataset.title || '' }); },
  delClose() { if (!this.data.busy) this.setData({ delShow: false }); },
  delDo() {
    if (this.data.busy || !this.data.delSid) return;
    const sid = this.data.delSid;
    this.setData({ busy: true });
    askFull('histDel', { sid }).then(r => {
      this.setData({ busy: false, delShow: false, openSid: '' });
      if (!r || !r.ok) { try { wx.showToast({ title: '没删成，再点一次', icon: 'none' }); } catch (e) {} return; }
      this.load();
    });
  },
  goAsk() { try { wx.navigateBack({ fail: () => go('navigateTo', '/pages/aiask/index', { what: 'AI 助手', hard: true }) }); } catch (e) {} }
});
