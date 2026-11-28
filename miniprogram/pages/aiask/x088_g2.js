// 2026-10-19 问088 G2 组（回答下的动作与回答内容）：
//   L334 回答动作流转（设提醒、交任务中心）　L358 存入口径库（领导确认才生效）　L359 分享快照　L370 点数跳原行
//   L373 回答内小图表（序列只取服务端程序算好的 chart）　L356 断线续答　L365 放到后台　L345 回退只回退对话
// 纯函数＋一个 extend（把方法并进页面对象、包住 run／push／onShow）；页面本体只留最小挂钩。
// 不调模型：全部走 aiAct（云端只写 ai_memory 的 kind:'act' 与本人会话截断）。
'use strict';
const aiText = require('./aiText.js');

// ---------- 纯函数 ----------
const pad = n => (n < 10 ? '0' : '') + n;
function thou(s) { const p = String(s).split('.'); return p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (p.length > 1 ? '.' + p[1] : ''); }
const yuan = n => thou(Number(n).toFixed(2));            // 元：2 位加千分位
const ton = n => Number(n).toFixed(3);                   // 吨：3 位
const ROLE_N = { boss: '领导', admin: '运维', sales: '业务经理', purchase: '物采', keeper: '库管' };
const md = d => String(d || '').slice(5).replace('-', '–');   // 2026-10-13 → 10–13

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function b64(s) {   // 只用于纯 ASCII 的 SVG（小程序没有 btoa／Buffer）
  let o = '';
  for (let i = 0; i < s.length; i += 3) {
    const a = s.charCodeAt(i), b = i + 1 < s.length ? s.charCodeAt(i + 1) : NaN, c = i + 2 < s.length ? s.charCodeAt(i + 2) : NaN;
    o += B64[a >> 2] + B64[((a & 3) << 4) | ((b || 0) >> 4)] + (isNaN(b) ? '=' : B64[((b & 15) << 2) | ((c || 0) >> 6)]) + (isNaN(c) ? '=' : B64[c & 63]);
  }
  return o;
}
// 小图表：服务端 chart＝{kind,title,unit,pts:[{d,v}],hi,lo,last}；前端只排版，一个数不改
function chartView(c) {
  if (!c || !Array.isArray(c.pts) || c.pts.length < 3) return null;
  const W = 640, H = 200, px = 24, py = 28, n = c.pts.length;
  const vs = c.pts.map(p => Number(p.v));
  const hi = Math.max.apply(null, vs), lo = Math.min.apply(null, vs), span = hi - lo || 1;
  const xy = vs.map((v, i) => [Math.round(px + (W - 2 * px) * i / (n - 1)), Math.round(py + (H - 2 * py) * (1 - (v - lo) / span))]);
  const line = xy.map(p => p.join(',')).join(' ');
  const area = xy[0][0] + ',' + (H - 4) + ' ' + line + ' ' + xy[n - 1][0] + ',' + (H - 4);
  const e = xy[n - 1];
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3F8F94" stop-opacity=".30"/><stop offset="1" stop-color="#3F8F94" stop-opacity="0"/></linearGradient></defs>'
    + '<polygon points="' + area + '" fill="url(#g)"/><polyline points="' + line + '" fill="none" stroke="#2A251C" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>'
    + '<circle cx="' + e[0] + '" cy="' + e[1] + '" r="9" fill="#2A251C" stroke="#fff" stroke-width="4"/></svg>';   // PURE-OK 落点描边白，照问811 预览
  const t = c.unit === '吨' ? ton : yuan;
  const pt = { l: (e[0] * 100 / W).toFixed(2) + '%', t: (e[1] * 100 / H).toFixed(2) + '%', txt: md(c.pts[n - 1].d) + ' ' + t(vs[n - 1]) + ' ' + c.unit };
  return { pt: pt, title: String(c.title || ''), uri: 'data:image/svg+xml;base64,' + b64(svg), from: md(c.pts[0].d), to: md(c.pts[n - 1].d), unit: c.unit,
    cells: [{ k: '最高（' + c.unit + '）', v: t(hi) }, { k: '最低（' + c.unit + '）', v: t(lo) }, { k: '今日（' + c.unit + '）', v: t(vs[n - 1]) }] };
}

// 点数跳原行：回答文字里的三位小数（吨）若同时出现在本次工具结果的数格或表里、且文里点名了规格，就染成可点；其余数不动
function tagSegs(segs, spec, ok) {
  const out = [];
  (Array.isArray(segs) ? segs : []).forEach(g => {
    if (!g || g.n || typeof g.s !== 'string') { out.push(g); return; }
    const re = /\d+\.\d{3}/g; let last = 0, m, hit = false;
    while ((m = re.exec(g.s))) {
      if (!ok(m[0])) continue;
      hit = true;
      if (m.index > last) out.push(Object.assign({}, g, { s: g.s.slice(last, m.index) }));
      out.push(Object.assign({}, g, { s: m[0], n: spec }));
      last = m.index + m[0].length;
    }
    if (!hit) { out.push(g); return; }
    if (last < g.s.length) out.push(Object.assign({}, g, { s: g.s.slice(last) }));
  });
  return out;
}
function specIn(text) {
  let names = [];
  try { names = require('../../utils/specs.js').SPEC_NAMES || []; } catch (e) { names = []; }
  const t = String(text || '');
  let best = '', at = 1e9;
  names.forEach(n => { const i = t.indexOf(n); if (i >= 0 && (i < at || (i === at && n.length > best.length))) { best = n; at = i; } });
  return best;
}
function tagZ(z, spec, ok) {
  if (!z) return z;
  const mp = b => Object.assign({}, b, { segs: tagSegs(b.segs, spec, ok) });
  return { c: (z.c || []).map(mp), p: (z.p || []).map(mp), g: (z.g || []).map(s => Object.assign({}, s, { ps: (s.ps || []).map(mp) })) };
}
function numOk(d) {   // 数必须在本次程序给的数格或表里（去千分位、去单位后相等）
  const pool = {};
  const eat = v => { const m = String(v === undefined || v === null ? '' : v).replace(/,/g, '').match(/-?\d+\.\d{3}/g); (m || []).forEach(x => { pool[x] = 1; }); };
  (Array.isArray(d && d.cells) ? d.cells : []).forEach(c => eat(c && c.v));
  (Array.isArray(d && d.table) ? d.table : []).forEach(r => { if (r && typeof r === 'object') Object.keys(r).forEach(k => eat(r[k])); });
  return x => pool[x] === 1;
}

// 回到这里：目标消息及其前面的留下，后面的是「回退对话（条）」
function rollbackOf(msgs, id) {
  const i = (msgs || []).findIndex(m => m && m.id === id);
  if (i < 0) return null;
  const rest = msgs.slice(i + 1).filter(m => m && (m.who === 'me' || m.who === 'ai') && m.vis !== false);
  const keep = msgs.slice(0, i + 1);
  const keepAns = keep.filter(m => m && m.who === 'ai' && m.kind === 'answer').length;
  return { i, cnt: rest.length, keep, keepAns, at: String((msgs[i] && msgs[i].text) || '').slice(0, 60) };
}
// 口径：数格拆成 标签（单位）＋ 数
function calibCells(cells) {
  return (Array.isArray(cells) ? cells : []).slice(0, 6).map(c => {
    const m = String(c.v === undefined ? '' : c.v).match(/^(.*?)\s*(吨|万元|元|车|条|天)?$/);
    return { k: String(c.k), v: m ? m[1] : String(c.v), u: m && m[2] ? m[2] : '' };
  });
}
const calibKey = (title, cells) => String(title).slice(0, 24) + '|' + calibCells(cells).map(c => c.k + '=' + c.v).join(';');
const calibView = cells => calibCells(cells).map(c => ({ k: c.u ? c.k + '（' + c.u + '）' : c.k, v: c.v }));
const hm = t => { const d = new Date(Number(t) + 8 * 3600000); return pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) + ' ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()); };
function shareView(d) {
  if (!d || d.state === 'none') return { state: 'none', n: 0, added: 0, at: '' };
  return { state: d.state, token: d.token, n: d.n * 2, added: d.added * 2, at: hm(d.at) };
}
function atOf(date, time) { const t = new Date(String(date) + 'T' + String(time) + ':00+08:00').getTime(); return Number.isFinite(t) ? t : 0; }
const questionOf = (msgs, id) => {
  const i = msgs.findIndex(m => m.id === id);
  for (let k = i - 1; k >= 0; k--) if (msgs[k].who === 'me') return String(msgs[k].text || '');
  return '';
};

// ---------- 页面方法 ----------
function methods() {
  const ai = () => require('../../utils/ai.js');
  const toast = t => { try { wx.showToast({ title: String(t).slice(0, 14), icon: 'none' }); } catch (e) {} };
  const act = (op, p) => ai().askFull('aiAct', Object.assign({ op }, p || {}));
  const idx = (pg, id) => pg.data.msgs.findIndex(x => x.id === id);
  const setMsg = (pg, id, o) => pg.setData({ msgs: pg.data.msgs.map(m => (m.id === id ? Object.assign({}, m, o) : m)) });
  const roleOk = () => { try { const r = require('../../utils/role.js').getRole(); return r && r !== 'guest' && r !== 'wenxi'; } catch (e) { return false; } };
  return {
    // ---- L334 交任务中心／设提醒 ----
    g2Task(e) {
      const id = e.currentTarget.dataset.id, m = this.data.msgs.find(x => x.id === id);
      if (!this.mine(m) || m.g2tBusy || m.g2t) return;
      setMsg(this, id, { g2tBusy: true });
      act('task', { title: questionOf(this.data.msgs, id) || String(m.text || '').slice(0, 40) }).then(r => {
        if (!r || !r.ok) { setMsg(this, id, { g2tBusy: false }); toast((r && r.msg) || '没交成，稍后再试'); return; }
        setMsg(this, id, { g2tBusy: false, g2t: { no: r.data.no, label: r.data.label || '待办' } });
      }).catch(() => { setMsg(this, id, { g2tBusy: false }); toast('没交成，稍后再试'); });
    },
    g2TcGo() { require('../../utils/go.js').go('navigateTo', '/pages/taskcenter/index', { what: '任务中心' }); },
    g2RmOpen(e) { this.setData({ g2rm: { id: e.currentTarget.dataset.id, when: 'am830', date: '', time: '09:00' } }); },
    g2RmWhen(e) { this.setData({ ['g2rm.when']: e.currentTarget.dataset.w }); },
    g2RmDate(e) { this.setData({ ['g2rm.date']: e.detail.value, ['g2rm.when']: 'at' }); },
    g2RmTime(e) { this.setData({ ['g2rm.time']: e.detail.value, ['g2rm.when']: 'at' }); },
    g2RmClose() { this.setData({ g2rm: null }); },
    g2RmOk() {
      const s = this.data.g2rm; if (!s || s.busy) return;
      const p = { title: questionOf(this.data.msgs, s.id) || '问 AI 的结论', when: s.when };
      if (s.when === 'at') { p.at = atOf(s.date, s.time); if (!p.at) { toast('先选日期'); return; } }
      this.setData({ ['g2rm.busy']: true });
      act('remind', p).then(r => {
        if (!r || !r.ok) { this.setData({ ['g2rm.busy']: false }); toast((r && r.msg) || '没设成，稍后再试'); return; }
        this.setData({ g2rm: null }); setMsg(this, s.id, { g2r: String(r.data.label || '') });
      }).catch(() => { this.setData({ ['g2rm.busy']: false }); toast('没设成，稍后再试'); });
    },
    // ---- L358 存入口径库 ----
    g2Calib(e) {
      const id = e.currentTarget.dataset.id, m = this.data.msgs.find(x => x.id === id);
      if (!this.mine(m) || m.g2k || !Array.isArray(m.cells) || !m.cells.length) return;
      const title = (questionOf(this.data.msgs, id) || '口径').slice(0, 24);
      setMsg(this, id, { g2k: 'busy' });
      act('calibAdd', { title, mk: calibKey(title, m.cells), cells: calibCells(m.cells) }).then(r => {
        if (!r || !r.ok) { setMsg(this, id, { g2k: '' }); toast((r && r.msg) || '没存成，稍后再试'); return; }
        setMsg(this, id, { g2k: r.data.state === 'live' ? 'live' : 'pending' });
        this.g2CalibLoad();
      }).catch(() => { setMsg(this, id, { g2k: '' }); toast('没存成，稍后再试'); });
    },
    g2CalibLoad() {
      let role = ''; try { role = require('../../utils/role.js').getRole(); } catch (e) {}
      if (role !== 'boss' && role !== 'admin') return;
      act('calibList').then(r => {
        const pend = r && r.ok && r.data && Array.isArray(r.data.pend) ? r.data.pend : [];
        this.setData({ g2kn: pend.length, g2kl: pend.map(x => ({ id: x.id, title: x.title, grid: calibView(x.cells), who: x.who, role: ROLE_N[x.role] || '' })) });
      }).catch(() => {});
    },
    g2CalibOpen() { if (this.data.g2kl && this.data.g2kl.length) this.setData({ g2kOpen: true }); },
    g2CalibClose() { this.setData({ g2kOpen: false }); },
    g2CalibDecide(e) {
      const it = (this.data.g2kl || [])[0]; if (!it || this._g2kb) return;
      this._g2kb = true;
      act('calibDecide', { id: it.id, ok: e.currentTarget.dataset.ok === '1' }).then(r => {
        this._g2kb = false;
        if (!r || !r.ok) { toast((r && r.msg) || '没处理成，稍后再试'); this.g2CalibLoad(); return; }
        const rest = (this.data.g2kl || []).slice(1);
        this.setData({ g2kl: rest, g2kn: rest.length, g2kOpen: rest.length > 0 });
      }).catch(() => { this._g2kb = false; toast('没处理成，稍后再试'); });
    },
    // ---- L359 分享快照 ----
    g2ShareOpen(e) {
      if (!this._sid || this.data.incog) return;
      this.setData({ g2sh: { id: e.currentTarget.dataset.id, state: 'load' } });
      act('shareState', { sid: this._sid }).then(r => { if (r && r.ok) this.setData({ g2sh: Object.assign({ id: this.data.g2sh && this.data.g2sh.id }, shareView(r.data)) }); else { this.setData({ g2sh: null }); toast((r && r.msg) || '稍后再试'); } }).catch(() => { this.setData({ g2sh: null }); toast('稍后再试'); });
    },
    g2ShareClose() { this.setData({ g2sh: null }); },
    g2ShareDo(e) {
      const s = this.data.g2sh; if (!s || s.busy || !this._sid) return;
      const op = e.currentTarget.dataset.op;   // make：第一次／重新分享　update：更新分享　revoke：撤回
      this.setData({ ['g2sh.busy']: true });
      act(op === 'revoke' ? 'shareRevoke' : op === 'update' ? 'shareUpdate' : 'shareMake', { sid: this._sid }).then(r => {
        if (!r || !r.ok) { this.setData({ ['g2sh.busy']: false }); toast((r && r.msg) || '稍后再试'); return; }
        if (op === 'revoke') { this.setData({ ['g2sh.busy']: false, ['g2sh.state']: 'off' }); return; }
        this.setData({ g2sh: Object.assign({ id: s.id }, shareView(r.data)) });
      }).catch(() => { this.setData({ ['g2sh.busy']: false }); toast('稍后再试'); });
    },
    g2ShareCopy() {
      const s = this.data.g2sh; if (!s || !s.token) return;
      try { wx.setClipboardData({ data: '/pages/aiask/index?share=' + s.token, success: () => toast('已复制') }); } catch (e) {}
    },
    // ---- L370 点数跳原行 ----
    g2Num(e) {
      const spec = e.currentTarget.dataset.n; if (!spec) return;
      require('../../utils/go.js').go('navigateTo', '/pages/inventory/index?hl=' + encodeURIComponent(String(spec)), { what: '库存页' });
    },
    // ---- L345 回退只回退对话 ----
    g2Press(e) { const id = e.currentTarget.dataset.id, m = this.data.msgs.find(x => x.id === id); if (!m || m.kind !== 'answer' || !m.done || this.data.thinking || this.data.typing) return; this.setData({ g2pop: id }); },
    g2PopClose() { this.setData({ g2pop: '' }); },
    g2PopCopy(e) { this.setData({ g2pop: '' }); this.copyMsg(e); },
    g2RbOpen(e) {
      const id = e.currentTarget.dataset.id, r = rollbackOf(this.data.msgs, id);
      this.setData({ g2pop: '' });
      if (!r || !r.cnt) { toast('已经是最后一条'); return; }
      this.setData({ g2rb: { id, cnt: r.cnt } });
    },
    g2RbClose() { this.setData({ g2rb: null }); },
    g2RbOk() {
      const s = this.data.g2rb; if (!s) return;
      const r = rollbackOf(this.data.msgs, s.id);
      this.setData({ g2rb: null });
      if (!r || !r.cnt) return;
      this.setData({ msgs: r.keep, actsId: s.id, rbMark: s.id, rigId: '', g2bg: this.data.g2bg || null });
      if (this._sid && !this.data.incog) act('trunc', { sid: this._sid, keep: Math.max(1, r.keepAns), at: r.at }).catch(() => {});
    },
    // ---- L356 断线续答：没有已出的字可留，继续＝按原请求再接一次 ----
    g2Resume(e) { this.retry(e); },
    // ---- L365 放到后台 ----
    g2Bg() {
      if (!this.data.thinking || this.data.incog || !roleOk()) return;
      const q = String((this._g2cur && this._g2cur.question) || '').trim();
      const title = (q || '长任务').slice(0, 10);
      this._g2bg = { q, title, id: '' };
      this.stopThink();
      this.setData({ thinking: false, g2bg: { title } });
      act('bgAdd', { title }).then(r => { if (r && r.ok && this._g2bg && this._g2bg.title === title) { this._g2bg.id = r.data.id; if (this._g2bg.end !== undefined) this.g2BgEnd(this._g2bg.end); } }).catch(() => {});
    },
    g2BgEnd(okFlag) {
      const b = this._g2bg; if (!b) return;
      if (!b.id) { b.end = okFlag; return; }
      this._g2bg = null; this.setData({ g2bg: null });
      act('bgDone', { id: b.id, fail: !okFlag }).catch(() => {});
      toast(okFlag ? '已完成' : '没有完成');
    }
  };
}

// 并进页面对象，并包住 run／push／onShow：页面本体只留最小挂钩
function extend(obj) {
  const m = methods();
  Object.keys(m).forEach(k => { if (!Object.prototype.hasOwnProperty.call(obj, k)) obj[k] = m[k]; });
  const run0 = obj.run;
  obj.run = function (req, userText) {
    if (this._g2bg && this.data.thinking) { try { wx.showToast({ title: '前一个还在回答', icon: 'none' }); } catch (e) {} return; }
    this._g2cur = req || null;
    return run0.apply(this, arguments);
  };
  const push0 = obj.push;
  obj.push = function (mm) {
    const id = push0.apply(this, arguments);
    if (mm && mm.who === 'ai' && mm.kind === 'fail' && this._g2bg && mm.req && String(mm.req.question || '').trim() === this._g2bg.q) this.g2BgEnd(false);
    return id;
  };
  const show0 = obj.onShow;
  obj.onShow = function () {
    const r = show0 ? show0.apply(this, arguments) : undefined;
    try { this.setData({ g2ok: roleOk() }); this.g2CalibLoad(); } catch (e) {}
    return r;
  };
  return obj;
}

// 回答落页后的挂钩：小图表、点数染色、分享入口、后台完成
function afterAnswer(pg, id, d, req) {
  const o = {};
  const cv = chartView(d && d.chart); if (cv) o.g2c = cv;
  try {
    const origin = aiText.originOf(d && d.steps, d && d.intent);
    const spec = specIn(d && d.text);
    if (origin && origin.url === '/pages/inventory/index' && spec) {
      const ok = numOk(d), m = pg.data.msgs.find(x => x.id === id);
      if (m && m.z) o.z = tagZ(m.z, spec, ok);
      if (m && m.blocks) o.blocks = m.blocks.map(b => (b && b.segs ? Object.assign({}, b, { segs: tagSegs(b.segs, spec, ok) }) : b));
    }
  } catch (e) { /* 染色失败当没染 */ }
  if (pg._sid && !pg.data.incog) o.g2sh = true;
  if (Object.keys(o).length) pg.setData({ msgs: pg.data.msgs.map(m => (m.id === id ? Object.assign({}, m, o) : m)) });
  if (pg._g2bg && req && String(req.question || '').trim() === pg._g2bg.q) pg.g2BgEnd(true);
}
// 打开别人分享的快照（只读：复制成两边对话，不接着写进对方的会话）
function openShare(pg, token) {
  require('../../utils/ai.js').askFull('aiAct', { op: 'shareGet', token }).then(r => {
    if (!r || !r.ok || !r.data || !Array.isArray(r.data.turns) || !r.data.turns.length) { try { wx.showToast({ title: '这条分享不存在或已撤回', icon: 'none' }); } catch (e) {} return; }
    const idk = pg._idk, msgs = [];
    r.data.turns.forEach((t, i) => {
      const pr = aiText.parse(String(t.text || ''));
      msgs.push({ id: 'sh' + i + 'q', idk, who: 'me', text: String(t.q || '') });
      msgs.push({ id: 'sh' + i + 'a', idk, who: 'ai', kind: 'answer', nl: false, text: String(t.text || ''), blocks: pr.blocks, options: [], cands: [], used: '', usedL: [], usedR: [], fups: [], done: true, foot: false, stamp: i === 0 ? '分享快照' + (r.data.from ? '　' + r.data.from : '') : '' });
    });
    pg._sid = '';
    pg.setData({ msgs, actsId: '', rigId: '' });
  }).catch(() => {});
}

module.exports = { m: methods(), extend, afterAnswer, openShare, chartView, tagSegs, tagZ, specIn, numOk, rollbackOf, calibCells, calibKey, calibView, shareView, atOf, remindLabel: null, yuan, ton, b64, hm };
