// 问088补 A 组 · 问 AI 页输入栏：L312 草稿找回、L339 次数用完留草稿、L355 登录失效后恢复、L398 长按暂存。
// 页面事件入口在 index.js 里转手（预检要在 Page 里找到同名方法）；存取走 utils/x088a_local.js（只存本机）。
const L = require('../../utils/x088a_local.js');

function viewPark(pg) { pg.setData({ qaParkN: L.parkList().length }); }

const methods = {
  // 进页：有草稿就在输入栏上方出「草稿」条（L312）；登录失效回来（qr=1）直接把草稿放回输入框（L355）
  qaInit(options) {
    const qr = !!(options && String(options.qr) === '1');
    this.setData({ qaParkN: L.parkList().length });
    if (qr) {
      const s = L.takeStash();
      if (s && s.text) { this.setData({ input: s.text, qaDraft: '' }); L.draftClear(); }
      return;
    }
    const t = L.draftLoad();
    this.setData({ qaDraft: t ? t.slice(0, 80) : '' });
  },
  qaOnInput(v) {
    if (this.data.qaMenu) this.setData({ qaMenu: false });
    if (this._qaSaveT) clearTimeout(this._qaSaveT);   // 10-25 本机审查第 9 条：计时器挂在页面实例上
    const t = String(v || '');
    if (!t.trim()) return;                    // 清空不删草稿：清空后重进正是要找回的场景
    this._qaSaveT = setTimeout(() => { this._qaSaveT = null; L.draftSave(t); }, 400);
  },
  qaAfterSend() { if (this._qaSaveT) { clearTimeout(this._qaSaveT); this._qaSaveT = null; } L.draftClear(); this.setData({ qaDraft: '' }); },
  qaFind() {
    const t = L.draftLoad(); if (!t) { this.setData({ qaDraft: '' }); return; }
    const cur = String(this.data.input || '').trim();
    if (cur && cur !== t) L.parkAdd(cur);     // 框里已有字：先暂存，不覆盖
    this.setData({ input: t, qaDraft: '', focusIn: true }); viewPark(this);   // 10-25 本机审查第 6 条：找回后不清草稿（不改字就离开不丢），发送时 qaAfterSend 才清
  },
  qaDrop() { L.draftClear(); this.setData({ qaDraft: '' }); },
  // L355：登录失效那一刻由 api.js 调 L.onKick，要的就是这两样
  qaSnap() { return { sid: this._sid || '', text: String(this.data.input || '').trim() }; },
  // L398
  qaLong() { if (String(this.data.input || '').trim() && !this.data.usedUp) this.setData({ qaMenu: true }); },
  qaMenuOff() { if (this.data.qaMenu) this.setData({ qaMenu: false }); },
  qaPark() {
    const t = String(this.data.input || '').trim(); if (!t) return;
    L.parkAdd(t);
    if (this._qaSaveT) { clearTimeout(this._qaSaveT); this._qaSaveT = null; }
    this.setData({ input: '', qaMenu: false }); viewPark(this); this.measureFoot();
  },
  qaSelAll() { const n = String(this.data.input || '').length; this.setData({ qaMenu: false, focusIn: true, qaSs: 0, qaSe: n }); },
  qaOpenPark() { this.setData({ qaSheet: true, qaList: L.parkView() }); },
  qaClose() { this.setData({ qaSheet: false }); },
  qaRestore(e) {
    const id = String(e.currentTarget.dataset.id || ''), t = L.parkTake(id); if (!t) return;
    const cur = String(this.data.input || '').trim();
    if (cur && cur !== t) L.parkAdd(cur);
    this.setData({ input: t, qaSheet: false, focusIn: true }); viewPark(this);
  },
  qaDel(e) {
    L.parkDel(String(e.currentTarget.dataset.id || ''));
    const list = L.parkView(); this.setData({ qaList: list, qaSheet: list.length > 0 }); viewPark(this);
  },
};

module.exports = { methods };
