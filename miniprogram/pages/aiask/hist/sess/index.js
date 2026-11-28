// 2026-10-19 问088 历史会话内页（定稿 L381 改问生成分支、L383 长按回退菜单、L384 已压缩分隔线、L385 另起一支的「来自」胶囊，L388 共享给我的打开）。
// 只读本人、本身份的会话（服务端 histx.js 按 openid＋身份指纹隔离）；共享来的按接收人岗位脱敏，「仅看」不出输入栏，「可编辑」先复制到自己名下再接着问。
// 只给五个内部岗位（名单外一律空着、不发请求）；客户岗不进这里，历史列表对客户仍走原来的续看。
const { askFull } = require('../../../../utils/ai.js');
const { getRole } = require('../../../../utils/role.js');
const { go } = require('../../../../utils/go.js');
const aiText = require('../../aiText.js');
const X6 = Object.assign({ roundStart: (t, i) => i, roundEnd: (t, i) => i, isCheckpoint: () => true, cleanFocus: v => String(v == null ? '' : v) }, require('./x1024_l6.js'));   // 问088补 L343／L386：检查点只认一轮开头、压缩前补重点
const TOOL_NAME = { getStock: '库存', stock: '库存', getMyPlans: '我的计划', myPlans: '我的计划', getBizSummary: '经营', bizSummary: '经营', getMySales: '我的销售', mySales: '我的销售',
  getArrivals: '到货', arrivals: '到货', getPrices: '价格', guidePrice: '价格', getCustOverview: '客户全貌', custOverview: '客户全貌',
  getPlanProgress: '计划进度', planProgress: '计划进度', queryMetric: '指标表', getPriceCheck: '成交价对比', priceCheck: '成交价对比', getProfitRemind: '盈利提醒', profitRemind: '盈利提醒' };
const INNER = ['boss', 'admin', 'keeper', 'purchase', 'sales'];
const SID_RE = /^[A-Za-z0-9_-]{8,40}$/;
const XB = Object.assign({ BACK_LBL: '回到这里', backText: () => '' }, require('../x088c_back.js'));   // 问088补 L313：回到这里并回填
const XJ = Object.assign({ qList: () => [], step: c => c, view: () => null }, require('../x088c_jump.js'));   // 问088补 L326：按提问上下跳转
const toast = t => { try { wx.showToast({ title: t, icon: 'none' }); } catch (e) {} };
Page({
  data: { ready: false, err: false, lite: false, items: [], from: '', ro: false, canAsk: true, editIdx: -1, editText: '', busy: false,
    hl: '', menu: false, menuOn: 0, menuCopy: false, focusShow: false, focusDir: '', focusText: '', rest: null, jmp: null, jhl: '', packShow: false, pack: null, input: '' },
  onLoad(o) {
    this.setData({ lite: require('../../../../utils/lite.js').lite() });
    const role = getRole();
    if (INNER.indexOf(role) < 0) { this.setData({ ready: true, err: true, canAsk: false }); return; }
    if (o && o.k) { this._key = String(o.k).slice(0, 40); this.setData({ ro: true }); this.loadShared(); return; }
    this._sid = o && SID_RE.test(String(o.sid || '')) ? String(o.sid) : '';
    this.load();
  },
  load() {
    if (!this._sid) { this.setData({ ready: true, err: true }); return Promise.resolve(); }
    return askFull('histOpen', { sid: this._sid }).then(r => {
      if (!r || !r.ok || !r.data || !Array.isArray(r.data.turns)) { this.setData({ ready: true, err: true }); return; }
      this.show(r.data);
    });
  },
  loadShared() {
    return askFull('histSharedGet', { key: this._key }).then(r => {
      if (!r || !r.ok || !r.data || !Array.isArray(r.data.turns)) { this.setData({ ready: true, err: true, canAsk: false }); return; }
      this._mode = r.data.mode;
      this.setData({ canAsk: r.data.mode === 'edit' });
      this.show(Object.assign({ base: 0, from: null }, r.data));
    });
  },
  // 回合 → 屏上的条：压缩处一道分隔线；另起一支继承的上文不再摆出来，头部只留「来自」胶囊
  show(d) {
    this._turns = d.turns;
    const base = Math.min(Number(d.base) || 0, d.turns.length), packs = Array.isArray(d.packs) ? d.packs : [], items = [];
    const div = p => items.push({ id: 'p' + items.length, k: 'p', n: p.n, at: p.at, qs: p.qs });
    packs.filter(p => p.pos <= base).forEach(div);
    d.turns.forEach((t, i) => {
      if (i < base) return;
      if (i > base) packs.filter(p => p.pos === i).forEach(div);
      const br = t.br && t.br.n > 1 ? { cur: t.br.c + 1, tot: t.br.n, c: t.br.c } : null;
      items.push({ id: 'q' + i, k: 'q', i, text: t.q, br, fu: t.fu === true });
      const used = Array.from(new Set((t.steps || []).filter(x => x && !x.denied).map(x => TOOL_NAME[x.tool]).filter(Boolean)));
      items.push({ id: 'a' + i, k: 'a', i, blocks: aiText.parse(String(t.text || '')).blocks, cells: (t.cells || []).slice(0, 6), used: used.join('、') });
    });
    packs.filter(p => p.pos >= d.turns.length && p.pos > base).forEach(div);
    this.setData({ ready: true, err: false, items, from: d.from && d.from.title ? d.from.title : '', editIdx: -1, hl: '', rest: null });
    this._jc = 0; this.jumpSet(0);
  },
  // L326 顶部提问跳转：cur＝当前第几条提问（1 起，0＝最后一条）
  jumpSet(cur) { this._jq = XJ.qList(this.data.items); this._jc = cur || this._jq.length; this.setData({ jmp: XJ.view(this._jc, this._jq.length) }); },
  jumpGo(e) {
    const dir = Number(e.currentTarget.dataset.d) < 0 ? -1 : 1, q = this._jq || [], n = XJ.step(this._jc, dir, q.length);
    if (!q.length || n === this._jc) return;
    this.jumpSet(n);
    const it = q[n - 1];
    this.setData({ jhl: it.id });
    try { wx.pageScrollTo({ selector: '#' + it.id, offsetTop: -160, duration: 240 }); } catch (err) {}
    clearTimeout(this._jt); this._jt = setTimeout(() => this.setData({ jhl: '' }), 1600);
  },
  onUnload() { clearTimeout(this._jt); },
  noop() {},
  // L381 点自己的问题进编辑态
  editQ(e) {
    if (this.data.ro || this.data.busy) return;
    const i = Number(e.currentTarget.dataset.i), t = (this._turns || [])[i];
    if (!t) return;
    this.setData({ editIdx: i, editText: t.q });
  },
  editInput(e) { this.setData({ editText: e.detail.value }); },
  editCancel() { this.setData({ editIdx: -1, editText: '' }); },
  reask() {
    const q = String(this.data.editText || '').trim(), i = this.data.editIdx;
    if (!q || this.data.busy || i < 0) return;
    this.setData({ busy: true });
    return askFull('histBranch', { sid: this._sid, idx: i, question: q }).then(r => {
      this.setData({ busy: false });
      if (!r || !r.ok) { toast((r && r.msg && r.msg !== 'timeout' && r.msg) || '没问成，再点一次'); return; }
      return this.load();
    });
  },
  brGo(e) {
    const i = Number(e.currentTarget.dataset.i), k = Number(e.currentTarget.dataset.k), it = this.data.items.find(x => x.id === 'q' + i);
    if (!it || !it.br || k < 0 || k >= it.br.tot || k === it.br.c || this.data.busy || this.data.ro) return;
    this.setData({ busy: true });
    return askFull('histPick', { sid: this._sid, idx: i, k }).then(r => { this.setData({ busy: false }); if (r && r.ok) return this.load(); toast('没切过去，再点一次'); });
  },
  // L383／L386 长按任一条：青瓷描边＋底部半屏。只有「以此提问开始一轮」才算检查点：追问胶囊发的问话只留「复制」；
  //   其余（一轮的开头、这一轮里的回答）都回到这一轮的开头，菜单第一项标「同一轮」
  hold(e) {
    if (this.data.ro || this.data.busy) return;
    const part = e.currentTarget.dataset.part === 'q' ? 'q' : 'a', i = Number(e.currentTarget.dataset.i);
    this._hold = { id: e.currentTarget.dataset.id, i, part, rs: X6.roundStart(this._turns, i), re: X6.roundEnd(this._turns, i) };
    this.setData({ hl: this._hold.id, menu: true, menuOn: 0, menuCopy: !X6.isCheckpoint(this._turns, i, part), rl0: this._hold.rs, rl1: this._hold.re });   // L386-1 整轮（roundStart～roundEnd）青瓷竖线
  },
  menuClose() { if (!this.data.busy) this.setData({ menu: false, hl: '', focusShow: false }); },
  menuCopyDo() {
    const h = this._hold, t = h && (this._turns || [])[h.i];
    this.menuClose();
    if (!t) return;
    try { wx.setClipboardData({ data: String(t.q || ''), success: () => toast('已复制') }); } catch (err) {}
  },
  menuDo(e) {
    const op = e.currentTarget.dataset.op, h = this._hold;
    if (!h || this.data.busy) return;
    if (op === 'no') { this.menuClose(); return; }
    if (op === 'before' || op === 'after') { this.setData({ menu: false, focusShow: true, focusDir: op, focusText: '' }); return; }   // L343 压缩前先弹半屏补重点
    this.setData({ busy: true, menuOn: 0 });
    const done = r => { this.setData({ busy: false, menu: false }); if (!r || !r.ok) { this.setData({ hl: '' }); toast('没办成，再试一次'); return null; } return r; };
    const q = ((this._turns || [])[h.rs] || {}).q || '';
    return askFull('histRewind', { sid: this._sid, idx: h.rs, part: 'q' }).then(r => {   // 恢复到这一轮开头：保留到这一轮开头那句之前，这句仍摆着
      if (!done(r)) return;
      return this.load().then(() => {
        const items = this.data.items.slice();
        items.push({ id: 'qx', k: 'q', i: -1, text: q, br: null });
        this.setData({ items, hl: 'qx', rest: { n: Number(r.data.removed) || 0, lbl: XB.BACK_LBL } });
        if (this.data.canAsk) this.setData({ input: XB.backText(this._turns, h.rs) || q });   // L313 原提问放回输入栏
      });
    });
  },
  focusInput(e) { this.setData({ focusText: String(e.detail.value == null ? '' : e.detail.value).slice(0, X6.FOCUS_MAX || 40) }); },   // 2026-10-24 审查：输入时只截长，清洗留到点「压缩」再做，免得打不出空格
  focusCancel() { if (!this.data.busy) this.setData({ focusShow: false, hl: '' }); },
  // L343 点「压缩」：把填的重点一起交给压缩（留空＝照旧压）
  focusOk() {
    const h = this._hold, dir = this.data.focusDir;
    if (!h || this.data.busy || (dir !== 'before' && dir !== 'after')) return;
    this.setData({ busy: true });
    return askFull('histPack', { sid: this._sid, idx: dir === 'before' ? h.rs : h.re, dir, focus: X6.cleanFocus(this.data.focusText) }).then(r => {
      this.setData({ busy: false });
      if (!r || !r.ok) { this.setData({ hl: '' }); toast('没办成，再试一次'); return; }
      this.setData({ focusShow: false, focusText: '' });
      return this.load();
    });
  },
  // L384 点分隔线看被压缩的原问题
  packOpen(e) { const it = this.data.items.find(x => x.id === e.currentTarget.dataset.id); if (it) this.setData({ packShow: true, pack: it }); },
  packClose() { this.setData({ packShow: false }); },
  onInput(e) { this.setData({ input: e.detail.value }); },
  hist() {
    return (this._turns || []).slice(-5).reduce((a, t) => a.concat([{ role: 'user', content: String(t.q || '').trim().slice(0, 800), sig: String(t.qs || '') }, { role: 'assistant', content: String(t.text || '').slice(0, 800), sig: String(t.hs || '') }]), []);
  },
  send() {
    const q = String(this.data.input || '').trim();
    if (!q || this.data.busy || !this.data.canAsk) return;
    this.setData({ busy: true });
    const pre = this._key && !this._sid
      ? askFull('histSharedFork', { key: this._key }).then(r => {   // 共享来的「可编辑」：先复制到自己名下
        if (!r || !r.ok || !r.data || !SID_RE.test(String(r.data.sid || ''))) return false;
        this._sid = r.data.sid; this._key = ''; this.setData({ ro: false });
        return this.load().then(() => true);
      })
      : Promise.resolve(true);
    return pre.then(ok => {
      if (!ok) { this.setData({ busy: false }); toast('这条共享只能看'); return; }
      return askFull('assistant', { question: q, sid: this._sid, history: this.hist() }).then(r => {
        this.setData({ busy: false });
        if (!r || !r.ok) { toast((r && r.msg && r.msg !== 'timeout' && r.msg) || '没问成，再发一次'); return; }
        this.setData({ input: '' });
        return this.load();
      });
    });
  },
  snap() { if (this._sid) go('navigateTo', '/pages/aiask/index?sid=' + encodeURIComponent(this._sid), { what: '会话', hard: true }); }
});
