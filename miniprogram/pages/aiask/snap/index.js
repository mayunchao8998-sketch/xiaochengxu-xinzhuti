// 2026-10-17 P84 拍单据（定稿 拍单据流程.png 帧 ③④④b⑤）：选图 → 识别中（边缘彩光＋取消）→ 识别结果（AI 读法｜规则值，不一致格标黄，点「出处」看原图）→ 带进导入页。
// 识别：规则值来自销项发票页原有识别（settle.ocrSaleInvoice），AI 读法走 ai 云函数现有 docShadow／qDoc（doc.js），判定口径不动。
// 只有 sales／admin 能走销项发票；别的岗位、别的类型进不来。
const AS = require('../aisnap.js');
const AI = require('../../../utils/ai.js');
const UP = require('../../../utils/upimg.js');
const Q = require('../imgq.js');   // 问088 L088／L101：质量门、裁剪
const { getRole } = require('../../../utils/role.js');
const XM = Object.assign({ memo: () => 'n', remember() {}, locate: () => Promise.resolve(null), view: () => null, pick: () => ({}) }, require('./x088c_meta.js'));   // 问088补 L082 拍照时间、日期差、位置
const CARRY_KEY = 'aisnap_carry';
Page({
  data: { lite: false, step: 'pick', box: { l: 0, t: 0, r: 1, b: 1 }, cw: 0, ch: 0, q: null, bill: null, title: '拍单据', img: '', rows: [], n: 0, err: '', srcOn: false, srcRow: null, locAsk: false, meta: null, gx: 0, gy: 0 },
  onLoad(o) {
    const t = AS.typeOf(String((o && o.kind) || ''));
    const ok = t && t.photo && AS.typesOf(getRole()).some(x => x.k === t.k);
    try { this.setData({ lite: require('../../../utils/lite.js').lite() }); } catch (e) {}
    if (!ok) { this.setData({ step: 'fail', err: '这一类单据你这个岗位用不了' }); return; }
    this._t = t;
    this.setData({ title: '拍' + t.t });
    try { wx.setNavigationBarTitle({ title: '拍' + t.t }); } catch (e) {}
    this.choose();
  },
  onUnload() { this._seq = (this._seq || 0) + 1; },
  // ① 选图（拍照或相册）；不选就回上一页
  choose() {
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sizeType: ['original', 'compressed'],
      success: res => { UP.prep(res.tempFiles[0].tempFilePath).then(fp => { if (fp) this.toCrop(fp); else this.leave(); }); },
      fail: () => { if (!this.data.img) this.leave(); }
    });
  },
  leave() {
    let n = 0; try { n = (getCurrentPages() || []).length; } catch (e) {}
    if (n > 1) wx.navigateBack({ fail: () => require('../../../utils/go.js').goHome() });
    else require('../../../utils/go.js').goHome();
  },
  // ③ 识别中
  start(fp, located) {
    // L082 位置授权：没问过先问（不允许＝不传坐标）；允许才取一次坐标随识别请求传
    if (!located) {
      const m = XM.memo();
      if (!m) { this._pend = fp; this.setData({ locAsk: true }); return; }
      this._loc = null;
      if (m === 'y') { XM.locate().then(l => { this._loc = l; this.start(fp, true); }); return; }
    }
    const seq = this._seq = (this._seq || 0) + 1;
    this.setData({ step: 'run', img: fp, rows: [], err: '' });
    const bad = msg => { if (seq === this._seq) this.setData({ step: 'fail', err: msg }); };
    if (this._t.bill) return this.startBill(fp, seq, bad);   // 问088 L102
    AI.upPath('saleinvocr/', 'png').then(cp => wx.cloud.uploadFile({ cloudPath: cp, filePath: fp })).then(r => {
      if (seq !== this._seq) return null;
      this._file = r.fileID;
      return wx.cloud.callFunction({ name: 'settle', data: { action: 'ocrSaleInvoice', fileID: r.fileID } });
    }).then(r => {
      if (!r || seq !== this._seq) return;
      const res = (r && r.result) || {}, iv = res.ok && (res.invoices || [])[0];
      if (!iv || (res.invoices || []).length !== 1) return bad(res.msg || '没能认出这张发票，请重拍');
      const rule = { no: iv.no || '', date: iv.date || '', inc: Number(iv.inc || 0) || 0, buyer: iv.buyer || '' };
      this._rule = rule;
      return AI.on().then(on => {
        if (seq !== this._seq) return;
        if (!on) return this.result(null);      // AI 没开：只有规则值，AI 读法列留空格并标黄，人看原图
        AI.fire('docShadow', Object.assign({ kind: this._t.kind, fileID: this._file, rule }, this._loc ? { loc: this._loc } : {}));
        let n = 0;
        const tick = () => {
          n++;
          AI.ask('qDoc', { kind: this._t.kind, fileID: this._file }).then(d => {
            if (seq !== this._seq) return;
            if (d && d.status === 'done') return this.result(d.ai || null, d);
            if ((d && d.status === 'failed') || n >= 20) return this.result(null);
            setTimeout(tick, 3000);
          }, () => { if (seq === this._seq) this.result(null); });
        };
        setTimeout(tick, 2000);
      });
    }).catch(() => bad('没连上，请重拍一次'));
  },
  // ④ 识别结果
  result(ai, d) {
    const rows = AS.rows(this._t.kind, ai, this._rule);
    this.setData({ step: 'result', rows, n: rows.filter(x => !x.diff).length, meta: XM.view(XM.pick(d)) });
  },
  // L082 位置授权半屏：允许／不允许
  locChoose(e) {
    const allow = e.currentTarget.dataset.y === '1', fp = this._pend;
    XM.remember(allow);
    this.setData({ locAsk: false });
    this._pend = '';
    if (fp) this.start(fp);
  },
  // ---- 问088 L101：裁剪（默认框含整张单据，抬头和编号都在里面）----
  toCrop(fp) {
    wx.getImageInfo({
      src: fp,
      success: info => {
        this._info = info; this._cfp = fp;
        const mw = 686, mh = 840, k = Math.min(mw / info.width, mh / info.height);
        this.setData({ step: 'crop', img: fp, box: Q.defaultBox(), cw: Math.round(info.width * k), ch: Math.round(info.height * k), err: '' }, () => this.cropRect());
        try { wx.setNavigationBarTitle({ title: '裁剪' }); } catch (e) {}
      },
      fail: () => this.gate(fp, null)   // 读不到图片信息：跳过裁剪，原图进质量门
    });
  },
  cropRect() { wx.createSelectorQuery().select('#cropw').boundingClientRect(r => { if (r) this._rect = r; }).exec(); },
  cropStart(e) {
    const t = e.touches && e.touches[0], r = this._rect, b = this.data.box;
    this._drag = '';
    if (!t || !r || !r.width) return;
    const hot = r.width / this.data.cw * 88, x = t.clientX - r.left, y = t.clientY - r.top;
    const cs = { lt: [b.l, b.t], rt: [b.r, b.t], lb: [b.l, b.b], rb: [b.r, b.b] };
    let best = '', bd = 1e9;
    Object.keys(cs).forEach(k => { const d = Math.hypot(cs[k][0] * r.width - x, cs[k][1] * r.height - y); if (d < bd) { bd = d; best = k; } });
    if (bd <= hot) this._drag = best;
  },
  cropMove(e) {
    const t = e.touches && e.touches[0], r = this._rect;
    if (!this._drag || !t || !r) return;
    this.setData({ box: Q.dragBox(this.data.box, this._drag, (t.clientX - r.left) / r.width, (t.clientY - r.top) / r.height, 0.2) });
  },
  cropEnd() { this._drag = ''; },
  cropOk() {
    const fp = this._cfp, info = this._info, box = this.data.box;
    if (Q.isDefaultBox(box) || !info) { this.gate(fp, info); return; }   // 框没动：直接用原图，不重新压缩
    wx.showLoading({ title: '处理中', mask: true });
    Q.cropTo(fp, info, box).then(p => UP.prep(p)).then(p => { wx.hideLoading(); if (p) this.gate(p, null); else this.setData({ step: 'fail', err: '裁剪没成功，请重拍' }); })
      .catch(() => { wx.hideLoading(); this.setData({ step: 'fail', err: '裁剪没成功，请重拍' }); });
  },
  // ---- 问088 L088：图像质量门（太糊、太小、歪斜不上传，让重拍；读不出像素一律放行）----
  gate(fp, info0) {
    const go = info => {
      Q.analyze(fp, info).then(px => {
        const q = Q.gate(info, px);
        if (!q) { try { wx.setNavigationBarTitle({ title: '拍' + this._t.t }); } catch (e) {} this.start(fp); return; }
        this.setData({ step: 'qual', img: fp, q });
        try { wx.setNavigationBarTitle({ title: '拍' + this._t.t }); } catch (e) {}
      });
    };
    if (info0 && info0.width) { go(info0); return; }
    wx.getImageInfo({ src: fp, success: go, fail: () => this.start(fp) });
  },
  // ---- 问088 L102：入库单／到货单（走 inbill/ 目录，带合计核对）----
  startBill(fp, seq, bad) {
    AI.upPath(this._t.dir, 'jpg').then(cp => wx.cloud.uploadFile({ cloudPath: cp, filePath: fp })).then(r => {
      if (seq !== this._seq) return;
      this._file = r.fileID;
      this._rec = AI.recognize(this._t.kind, r.fileID, (err, res) => {
        if (seq !== this._seq) return;
        if (err) return bad(err.length <= 12 ? err : '没认出来，请重拍');
        this._ai = res;
        this.setData({ step: 'result', bill: AS.billView(this._t.t, res.ai), meta: XM.view(XM.pick(res.meta)) });
      }, Object.assign({ sumCheck: true }, this._loc ? { loc: this._loc } : {}));
    }).catch(() => bad('没连上，请重拍一次'));
  },
  // 带进入库登记：入库页是页签页，不能带参数，走缓存
  goAdd() {
    if (!this._t || !this._ai) return;
    const rt = require('../aitoday.js').routeFrom(require('../../../utils/role.js').getRole(), this._t.url, require('../../../utils/role.js').isTabBarPage);   // 问552：业务经理走 add-tool 能返回；真页签才 switchTab
    if (!rt || !rt.url) return;   // 问584-①6：目标地址为空不跳、不写带入缓存（原先 routeFrom 回 null 时 rt.fn 直接崩）
    try { wx.setStorageSync(CARRY_KEY, { kind: 'inBill', at: Date.now(), fileID: this._file, ai: this._ai.ai, low: this._ai.low || [], note: this._ai.note || '' }); } catch (e) {}
    require('../../../utils/go.js').go(rt.fn, rt.url, { what: this._t.what, hard: true });
  },
  cancel() { this._seq = (this._seq || 0) + 1; this.leave(); },
  retake() { this._seq = (this._seq || 0) + 1; this.choose(); },
  // ④b 出处：看原图
  srcTap(e) { const x = this.data.rows[Number(e.currentTarget.dataset.i)]; if (x) this.setData({ srcOn: true, srcRow: x }); },
  srcClose() { this.setData({ srcOn: false }); },
  // ⑤ 带进导入页：一致格带入，不一致格留空
  goImport() {
    if (!this._t) return;   // 审核 10-19：岗位用不了时 onLoad 不设 _t，失败态点了不能再往下走（x_tapfuzz）
    const c = AS.carry(this.data.rows);
    try { wx.setStorageSync(CARRY_KEY, { kind: this._t.k, at: Date.now(), vals: c.vals, n: c.n }); } catch (e) {}
    require('../../../utils/go.js').go('redirectTo', this._t.url + '?from=aisnap', { what: this._t.what, hard: true });
  }
});
