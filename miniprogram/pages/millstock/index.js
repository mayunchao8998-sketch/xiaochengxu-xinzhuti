// 建龙厂库存余量（内部采购参考）。单位：件。数据来自建龙每日库存图，
// 由「我读图 → 你粘贴更新」录入（粘贴导入接口随后接）。当前为 8.21 实录数据。
const { call, modal } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const AI = require('../../utils/ai.js');
const { isPurchase } = require('../../utils/role.js');
Page({
  // 更新建龙库存是写操作，服务端只放库管/运维。领导能看（采购参考），但扫描/确认入库入口对他隐藏，
  // 否则识别完点「确认入库」会被服务端拒（死胡同）。
  data: {
    // 2026-08-30 巡检抓到：这一行原来是
    //   stale: false,   // 云端没拉到… loading: false, canWrite: false, asOf: '8.21', …
    // 写注释时顺手把下一批字段接在了 `//` 后面，全在同一行 —— 那 11 个字段压根没进 data，
    // wxml 里的 {{calM}} {{groups}} {{canWrite}} 首帧全是 undefined，先闪一次「没有匹配的规格」。
    gx: 0, gy: 0,          // 光斑跟手机倾斜的位移（L7，由 utils/motion.js 写）
    stale: false,          // 云端没拉到，页面显示的是内置旧数据
    loading: false, canWrite: false,
    asOf: '8.21', calM: '8', calD: '21',
    kw: '', groups: [],
    impOpen: false, impText: '', impErr: '', importing: false,
    step: 'view', ocrRows: [], ocrDate: '', ocrBusy: false, ocrErr: '' },
  // 日历拟物：把 asOf('8.21') 拆成月/日，js 预算好交给 wxml（不依赖 wxs）
  setAsOf(v) {
    const s = String(v || '');
    // 粘贴导入认得「8.22」「8-22」「8/22」三种写法，拆的时候三种分隔都要认（原来只拆「.」，8-22 显示成「8-22 月」）。
    // 走查 J7：还要认「2026-09-18」这种带年份的——原来照 [年,月,日] 顺位取前两段，
    // 日历牌上显示成「2026 月 / 09」，没人看得懂那是几号。
    const a = s.split(/[.\-\/]/).filter(Boolean);
    const p3 = (a.length >= 3 && a[0].length === 4) ? a.slice(1) : a;   // 带年份的丢掉年
    const mm = String(p3[0] || '').replace(/^0+(?=\d)/, '');            // 「09」显示成「9」
    const dd = String(p3[1] || '').replace(/^0+(?=\d)/, '');
    this.setData({ asOf: s, calM: mm, calD: dd });
  },

  onLoad() {
    this.setData({ canWrite: isPurchase() });
    this.build(); this.pull();
  },

  // 拉云端最新一期，覆盖内置兜底数据
  pull() {
    call('qMillStock').then(d => {
      if (d && d.rows && d.rows.length) {
        this._rows = d.rows; this.setAsOf(d.asOf || this.data.asOf); this.regroup(this._rows);
        this.setData({ stale: false });
      } else {
        // 云端没数据：页面显示的是 build() 里写死的那套旧数字，必须说出来
        this.setData({ stale: true });
      }
    }).catch(() => {
      // 原来是 .catch(() => {}) 静默吞掉，页面照常展示内置的旧库存，
      // 只有右上角一个日历角标暗示数据是旧的 —— 采购照着下单就出事。
      this.setData({ stale: true });
    });
  },

  build() {
    const L = [
      ['Φ12×12米',2149,1449,7],   ['Φ12×9米',1348,1044,470],
      ['Φ14×12米',7,1303,279],    ['Φ14×9米',567,1216,286],
      ['Φ16×12米',182,1516,1477], ['Φ16×9米',302,1480,451],
      ['Φ18×12米',1771,1661,60],  ['Φ18×9米',1058,1822,398],
      ['Φ20×12米',1045,872,33],   ['Φ20×9米',258,1876,141],
      ['Φ22×12米',30,127,262],    ['Φ22×9米',0,342,242],
      ['Φ25×12米',3690,569,8],    ['Φ25×9米',1574,449,300],
      ['Φ28×12米',2505,1733,139], ['Φ28×9米',3252,934,144],
      ['Φ32×12米',5428,587,212],  ['Φ32×9米',4698,1684,187]
    ].map(a => ({ cat: '螺纹钢', name: a[0], e4: a[1], e5: a[2], ty: a[3], multi: true }));
    const P = [['盘螺Φ6',304],['盘螺Φ8',0],['盘螺Φ10',0],['盘螺Φ12',3770]]
      .map(a => ({ cat: '盘螺', name: a[0], stock: a[1], multi: false }));
    const G = [['高线Φ6',0],['高线Φ8',0],['高线Φ10',0],['高线Φ12',0]]
      .map(a => ({ cat: '高线', name: a[0], stock: a[1], multi: false }));
    this._rows = L.concat(P).concat(G);
    this.regroup(this._rows);
  },

  regroup(rows) {
    const order = ['螺纹钢', '盘螺', '高线'];
    const gm = {};
    rows.forEach(r => { (gm[r.cat] = gm[r.cat] || []).push(r); });
    this.setData({ groups: order.filter(c => gm[c]).map(c => ({ cat: c, rows: gm[c] })) });
  },

  onSearch(e) {
    const kw = String(e.detail.value || '').trim().replace(/[ФΦфΦ]/g, 'Φ').replace(/[×xX*]/g, '×').toUpperCase();
    this.setData({ kw: e.detail.value });
    if (!kw) { this.regroup(this._rows); return; }
    this.regroup(this._rows.filter(r => r.name.toUpperCase().indexOf(kw) >= 0));
  },
  clearKw() { this.setData({ kw: '' }); this.regroup(this._rows); },

  // ---- 粘贴更新（我读图 → 你粘贴一键导入）----
  openImport() { this.setData({ impOpen: true, impErr: '', impText: '' }); },
  closeImport() { this.setData({ impOpen: false }); },
  onImpText(e) { this.setData({ impText: e.detail.value }); },
  noop() {},

  // 每行「规格 数字…」：螺纹 3 个数(400E 500E 太原)，盘螺/高线 1 个数
  parseText(txt) {
    const rows = [];
    String(txt || '').split('\n').forEach(line => {
      const t = line.trim(); if (!t) return;
      const parts = t.split(/[\s,，]+/);
      const name = parts[0];
      const nums = parts.slice(1).map(x => Number(String(x).replace(/[^\d.-]/g, ''))).filter(n => !isNaN(n));
      if (!name || !nums.length) return;
      const cat = name.indexOf('盘螺') >= 0 ? '盘螺' : (name.indexOf('高线') >= 0 ? '高线' : '螺纹钢');
      if (cat === '螺纹钢') { if (nums.length >= 3) rows.push({ cat: cat, name: name, e4: nums[0], e5: nums[1], ty: nums[2], multi: true }); }
      else rows.push({ cat: cat, name: name, stock: nums[0], multi: false });
    });
    return rows;
  },

  doImport() {
    if (this.data.importing) return;   // 走查 V10：防连点重复写入
    const rows = this.parseText(this.data.impText);
    if (!rows.length) { this.setData({ impErr: '没解析到数据，格式：每行「规格 数字…」' }); return; }
    // 走查 J7：粘来的内容里没有日期时，原来**默默沿用上一次的日期**——
    // 新到的一批库存被记在旧日子上，之后谁也看不出来记错了。没有日期就不让导，让人补一个。
    const m = String(this.data.impText).match(/(\d{4}[.\-\/]\d{1,2}[.\-\/]\d{1,2}|\d{1,2}[.\-\/]\d{1,2})/);
    if (!m) {
      this.setData({ impErr: '这段里没有日期。请在任意一行写上更新日（如 9.18），免得记到上一次的日子上。' });
      return;
    }
    const asOf = m[1];
    this.setData({ importing: true, impErr: '' });
    submitFlow('saveMillStock', { asOf: asOf, rows: rows }).then(() => {
      this._rows = rows; this.regroup(rows);
      this.setData({ importing: false, impOpen: false }); this.setAsOf(asOf);
      wx.showToast({ title: '已更新 ' + rows.length + ' 条', icon: 'none' });
    }).catch(e => this.setData({ importing: false, impErr: String((e && (e.errMsg || e.message)) || e) }));
  },

  // ---- 图片识别导入（拍照/相册 → settle ocrMill → 逐条核对 → 入库）----
  choosePic() {
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sourceType: ['album', 'camera'], sizeType: ['original'],
      success: res => {
        const f = res.tempFiles[0];
        // 换图：上一张的 AI 校对作废（上传期间它的结果回来也不许弹）
        this._ai = null; this._upFile = '';
        if (this.data.cfShow) this.setData({ cfShow: false });
        wx.showLoading({ title: '上传中', mask: true });
        wx.cloud.uploadFile({ cloudPath: 'millocr/' + Date.now() + '.png', filePath: f.tempFilePath })
          .then(r => {
            wx.showLoading({ title: '识别图片中', mask: true });
            this._upFile = r.fileID;
            return wx.cloud.callFunction({ name: 'settle', data: { action: 'ocrMill', fileID: r.fileID } });
          })
          .then(r => {
            wx.hideLoading();
            const res = r.result || {};
            if (!res.ok) { modal({ title: '识别失败', content: res.msg || '未认出库存行', showCancel: false }); return; }
            const rows = (res.rows || []).map((x, i) => Object.assign({ uid: 'm' + i }, x));
            this.setData({ step: 'ocrConfirm', ocrRows: rows, ocrDate: res.sheetDate || this.data.asOf, ocrErr: '' });
            this.aiShadow(this._upFile);
          })
          .catch(e => { wx.hideLoading(); modal({ title: '识别失败', content: String((e && (e.errMsg || e.message)) || e), showCancel: false }); });
      }
    });
  },
  onOcrNum(e) {
    const i = Number(e.currentTarget.dataset.i), f = e.currentTarget.dataset.f;
    const rows = this.data.ocrRows.slice();
    rows[i] = Object.assign({}, rows[i], { [f]: Number(String(e.detail.value).replace(/[^\d]/g, '')) || 0 });
    this.setData({ ocrRows: rows });
  },
  delOcrRow(e) {
    const i = Number(e.currentTarget.dataset.i);
    const rows = this.data.ocrRows.slice(); rows.splice(i, 1);
    this.setData({ ocrRows: rows });
  },
  cancelOcr() { this._ai = null; this.setData({ step: 'view', ocrRows: [], ocrErr: '', cfShow: false }); },
  // ---- AI 校对（只提建议；有分歧才弹，采纳了才改）----
  aiRule() {
    return { sheetDate: this.data.ocrDate, rows: this.data.ocrRows.map(r => (r.multi
      ? { cat: r.cat, name: r.name, multi: true, e4: r.e4 || 0, e5: r.e5 || 0, ty: r.ty || 0 }
      : { cat: r.cat, name: r.name, multi: false, stock: r.stock || 0 })) };
  },
  aiShadow(fileID) {
    this._ai = null; this._aiAdopted = [];
    if (this.data.cfShow) this.setData({ cfShow: false });
    if (!fileID || !this.data.ocrRows.length) return;
    const rule = this.aiRule();
    this._ai = { fileID: fileID, rule: rule };
    AI.shadow('mill', fileID, rule, () => {
      if (!this._ai || this._ai.fileID !== fileID || this.data.step !== 'ocrConfirm') return;
      this.setData({ cfShow: true, cfFields: AI.shadowFields('mill', rule), cfFile: fileID });
    });
  },
  onCfConfirm(e) {
    const v = (e.detail && e.detail.values) || {};
    this._aiAdopted = (e.detail && e.detail.adopted) || [];
    this.setData({ cfShow: false });
    const a = this._ai;
    if (!a || !this._aiAdopted.length || this.data.step !== 'ocrConfirm') return;
    const next = AI.applyValues(a.rule, v);
    const rows = this.data.ocrRows.map(r => {
      const j = a.rule.rows.findIndex(x => x.name === r.name);
      if (j < 0) return r;
      const o = Object.assign({}, r);
      // 只动被改了的那一格：人在弹层出来前自己改过的数不能被识别原值盖回去
      (r.multi ? ['e4', 'e5', 'ty'] : ['stock']).forEach(k => {
        if (String(next.rows[j][k]) === String(a.rule.rows[j][k])) return;
        const n = Number(next.rows[j][k]); if (next.rows[j][k] !== '' && isFinite(n) && n >= 0) o[k] = Math.round(n);
      });
      return o;
    });
    const upd = { ocrRows: rows };
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(next.sheetDate))) upd.ocrDate = next.sheetDate;
    this.setData(upd);
  },
  onCfClose() { this.setData({ cfShow: false }); },
  confirmMill() {
    if (this.data.ocrBusy) return;   // 走查 V10
    const src = this.data.ocrRows;
    if (!src.length) { this.setData({ ocrErr: '没有可入库的数据' }); return; }
    const asOf = this.data.ocrDate || this.data.asOf;
    const rows = src.map(r => {
      const o = { cat: r.cat, name: r.name, multi: !!r.multi };
      if (r.multi) { o.e4 = r.e4 || 0; o.e5 = r.e5 || 0; o.ty = r.ty || 0; } else { o.stock = r.stock || 0; }
      return o;
    });
    this.setData({ ocrBusy: true, ocrErr: '' });
    submitFlow('saveMillStock', { asOf: asOf, rows: rows }).then(() => {
      this._rows = rows; this.regroup(rows);
      if (this._ai) { AI.confirmDoc('mill', this._ai.fileID, Object.assign(this.aiRule(), { sheetDate: asOf }), this._aiAdopted); this._ai = null; }
      this.setData({ ocrBusy: false, step: 'view', ocrRows: [], cfShow: false }); this.setAsOf(asOf);
      wx.showToast({ title: '已更新 ' + rows.length + ' 条', icon: 'none' });
    }).catch(e => this.setData({ ocrBusy: false, ocrErr: String((e && (e.errMsg || e.message)) || e) }));
  }
});
