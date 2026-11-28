// 销项发票导入：税控导出文件 或 发票照片 → 识别票面 → 勾选这张票覆盖的提货单 → 回填票号
// 一张票对一单、一张票对多单两种都有，所以回填按 id 数组走，默认按金额凑够预勾，人工可改。
// 铁律：识别只做预填，勾选确认了才回填单据。
const { isSales } = require('../../utils/role.js');
const UP = require('../../utils/upimg.js');   // 选图后先压缩、超 7MB 不传
const { okSize } = require('../../utils/filesize.js');   // 选文件后、上传前的大小闸
const { call, modal, alert } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const AI = require('../../utils/ai.js');
const OM = require('../../utils/ocrmark.js');   // 问044 拍照识别标记

// 走查 W6：金额格式统一走 fmt.money（手写千分位，负号 U+2212）
const fmtMoney = require('../../utils/fmt.js').money;
const money = v => fmtMoney(Number(v) || 0);   // 识别不出的数照旧显示 0.00

Page({
  onBookChange() { if (this.loadDone) this.loadDone(); },   // 问1192：全站切换条换了所选账，本页重取
  // 2026-10-15 E04：列表导出（一律走 export 云函数的 listx，范围由服务端按本人身份划）
  exportListX(e) {
    const k = e.currentTarget.dataset.k;
    const ex = { type: 'listx', kind: k };
    if (k === 'inv_todo' && this.data.narrowed && this.data.cur && this.data.cur.buyer) ex.buyer = String(this.data.cur.buyer);   // 与屏上列表同一收窄
    require('../../utils/xls.js').exportXls(ex);
  },

  data: {
    // 光斑跟手机倾斜（L7），由 app.js 的 Page 包装统一喂
    gx: 0, gy: 0,
    lite: false,

    canWrite: false,
    step: 'pick',          // pick 选来源 | list 票面列表 | match 挑单 | done
    busy: false, error: '',
    invoices: [], cur: null,
    orders: [],            // 当前票可选的提货单
    selN: 0, selAmt: '0.00', diff: '', diffBad: false,
    doneN: 0, doneNo: '',
    ocr: {}, ocrSt: '', ocrTitle: '', ocrThumb: '', ocrCnt: {},
    doneList: [], doneErr: false, noPerm: false, doneLoading: false   // 2026-09-24：不能回填的岗位看的只读列表（qSaleInvoiceDone）；取失败出重试
  },

  onLoad(o) {
    this.setData({ lite: require('../../utils/lite.js').lite() });   // 降级帧，同 aitrade/list
    this.setData({ canWrite: isSales() });
    // 2026-09-24 口径审查 1（审核定）：不能回填的岗位看已回填过的销项发票（服务端按本人 / 本单位范围汇总）
    // 口径审查 6（审核定）：库管、物采这类不给看销项发票的岗位（权限表 READS 里没有）——不说「还没有识别过的发票」，说「这一页你看不到」
    const role = require('../../utils/role.js').getRole();
    if (!isSales() && !require('../../utils/permtable.js').readRoleOk({ role: role }, 'qSaleInvoiceDone')) { this.setData({ noPerm: true }); return; }
    if (!isSales()) this.loadDone();
    else if (o && o.from === 'aisnap') this.takeSnap();
  },
  // 2026-10-17 P84-5 拍单据带入：一致格带入，不一致格留空（页面上显示「未识别」并标黄）；「已带入 N 项」与带入格数一致
  takeSnap() {
    let c = null;
    try { c = wx.getStorageSync('aisnap_carry'); wx.removeStorageSync('aisnap_carry'); } catch (e) {}
    if (!c || c.kind !== 'saleInvoice' || !c.vals || Date.now() - Number(c.at || 0) > 600000) return;
    const v = c.vals, inc = Number(v.inc || 0) || 0;
    const iv = { no: v.no || '', date: v.date || '', buyer: v.buyer || '', inc, incText: money(inc) };
    const miss = ['no', 'buyer', 'inc', 'date'].filter(k => !v[k]);
    this.setData({ carryN: 4 - miss.length, miss: { no: !iv.no, buyer: !iv.buyer, inc: !(inc > 0), date: !iv.date }, invoices: [iv] }, () => this.load(iv));
  },
  // 2026-09-24 渲染复核第五批 5-1：取不到时不说「还没有识别过的发票」（那是没有数据），出「没加载出来，点此重试」，同其他页
  loadDone() {
    const seq = this._doneSeq = (this._doneSeq || 0) + 1;
    this.setData({ doneErr: false, doneLoading: true });   // §98 复核 3：没回来之前不说「还没有识别过的发票」
    // 设计第六批 ③：金额千分位（同页别处，走 fmt.money）
    call('qSaleInvoiceDone').then(list => {
      if (seq !== this._doneSeq) return;
      if (!Array.isArray(list)) throw new Error('销项发票读数不完整');
      this.setData({ doneList: list.map(x => Object.assign({}, x, { incText: money(x.inc) })), doneLoading: false });
    }).catch(err => {
      if (seq !== this._doneSeq) return;
      // 设计 §100 复查 3：服务端回「无权限」→ 这一页你看不到（不是出错，也不是没数据）
      if (/无权限/.test(String(err && err.message || err))) this.setData({ doneList: [], noPerm: true, doneLoading: false });
      else this.setData({ doneList: [], doneErr: true, doneLoading: false });
    });
  },

  // ---- 来源一：税控系统导出的开票文件（zip / xlsx）----
  // 换票 / 重来：丢掉上一张照片的 AI 校对，免得它的结果落到新票上
  dropAi() { this._ai = null; this._imgFile = ''; this._aiAdopted = []; if (this.data.cfShow) this.setData({ cfShow: false }); },

  // 2026-10-19 问088 L407：起草开票申请（草稿页在本分包 draft/）
  goDraft() { require('../../utils/go.js').go('navigateTo', '/pages/saleinvoice/draft/index', { what: '开票申请草稿' }); },

  chooseFile() {
    this.dropAi();
    wx.chooseMessageFile({
      count: 1, type: 'file', extension: ['zip', 'xlsx', 'xls'],
      success: res => {
        const f = res.tempFiles[0];
        if (!okSize(f, '开票清单')) return;   // 大小闸（2026-09-20，utils/filesize.js 全项目一份）
        const ext = (f.name || '').split('.').pop().toLowerCase();
        this.setData({ error: '', invoices: [], cur: null });
        this.setData({ busy: true });
        wx.showLoading({ title: '上传中', mask: true });
        wx.cloud.uploadFile({ cloudPath: 'saleinv/' + Date.now() + '.' + ext, filePath: f.path })
          .then(r => {
            wx.showLoading({ title: '识别中', mask: true });
            return wx.cloud.callFunction({
              name: 'settle',
              data: { action: 'saleInvoiceParse', fileID: r.fileID, fileName: f.name }
            });
          })
          .then(r => { wx.hideLoading(); this.onParsed((r && r.result) || {}); })
          .catch(err => this.fail(err));
      },
      fail: () => {}
    });
  },

  // ---- 来源二：拍发票 / 相册选发票 ----
  chooseImage(src) {
    this.dropAi();
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sizeType: ['original', 'compressed'],
      sourceType: src === 'album' ? ['album'] : (src === 'camera' ? ['camera'] : ['camera', 'album']),
      success: res => {
        UP.prep(res.tempFiles[0].tempFilePath).then(fp => { if (!fp) return;
        const f = { tempFilePath: fp };
        this.setData({ error: '', invoices: [], cur: null, busy: true, ocr: {}, ocrSt: 'run', ocrTitle: '识别中', ocrThumb: f.tempFilePath, ocrCnt: {} });
        wx.showLoading({ title: '上传中', mask: true });
        AI.upPath('saleinvocr/', 'png').then(cp => wx.cloud.uploadFile({ cloudPath: cp, filePath: f.tempFilePath }))
          .then(r => {
            wx.showLoading({ title: '识别中', mask: true });
            this._imgFile = r.fileID;
            return wx.cloud.callFunction({ name: 'settle', data: { action: 'ocrSaleInvoice', fileID: r.fileID } });
          })
          .then(r => { wx.hideLoading(); const res = (r && r.result) || {}; this.onParsed(res); this.aiShadow(res); })
          .catch(err => this.fail(err));
        });
      },
      fail: () => {}
    });
  },

  // ---- 问044 拍照识别（销项发票照片）：入口与标记。识别（ocrSaleInvoice）逻辑不动 ----
  onSiPick(e) { this.chooseImage(e.detail && e.detail.src); },
  ocrRetake() { this.chooseImage('camera'); },
  ocrManual() { this.again(); },
  ocrPreview(e) { wx.previewImage({ current: e.detail.src, urls: [e.detail.src] }); },
  _ocrSale(iv) {
    const ai = { no: iv.no, date: iv.date, buyer: iv.buyer, inc: iv.inc > 0 ? iv.inc : null };
    const ocr = OM.fresh(['no', 'date', 'buyer', 'inc'], ai, [], {});
    const c = OM.counts(ocr), got = c.ai + c.low + c.edit;
    this.setData({ ocr, ocrCnt: c, ocrSt: got ? (c.miss > got ? 'fail' : 'done') : 'fail', ocrTitle: got ? (c.miss > got ? '只认出 ' + got + ' 项' : '已回填') : '没认出来' });
  },
  // 票面是只读的：点一下价税合计算核过
  onOcrTap(e) {
    const o = this.data.ocr, k = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.k;
    if (!k || !o || !o[k]) return;
    const ocr = OM.tap(o, k);
    if (ocr !== o) this.setData({ ocr, ocrCnt: OM.counts(ocr) });
  },

  // ---- AI 校对发票照片（只提建议；有分歧才弹，采纳了才改）----
  aiShadow(res) {
    this._ai = null; this._aiAdopted = [];
    const iv = res && res.ok && (res.invoices || [])[0];
    if (!iv || (res.invoices || []).length !== 1 || !this._imgFile) return;
    const fileID = this._imgFile;
    const rule = { no: iv.no || '', date: iv.date || '', inc: Number(iv.inc || 0) || 0, buyer: iv.buyer || '' };
    this._ai = { fileID: fileID, rule: rule };
    AI.shadow('saleInvoice', fileID, rule, () => {
      if (!this._ai || this._ai.fileID !== fileID || this.data.step === 'done') return;
      this.setData({ cfShow: true, cfFields: AI.shadowFields('saleInvoice', rule), cfFile: fileID });
    });
  },
  onCfConfirm(e) {
    const v = (e.detail && e.detail.values) || {};
    this._aiAdopted = (e.detail && e.detail.adopted) || [];
    this.setData({ cfShow: false });
    const a = this._ai;
    if (!a || !this._aiAdopted.length || this.data.step === 'done' || this.data.invoices.length !== 1) return;
    const n = AI.applyValues(a.rule, v);
    const old = this.data.invoices[0];
    const inc = Number(n.inc) > 0 ? Number(n.inc) : old.inc;
    const iv = { no: String(n.no || old.no), date: /^\d{4}-\d{2}-\d{2}$/.test(String(n.date)) ? n.date : old.date,
      buyer: String(n.buyer || old.buyer), inc: inc, incText: money(inc) };
    // 购买方或金额变了要重新筛单、重新预勾
    this.setData({ invoices: [iv] });
    this.load(iv);
  },
  onCfClose() { this.setData({ cfShow: false }); },

  fail(err) {
    wx.hideLoading();
    const msg = String((err && (err.message || err.errMsg)) || err);
    console.error('销项发票失败', msg);   // 原始错误只打日志
    // 2026-09-24 F11 话术②（审核定）：服务端业务原话照显示；结果未明说「还没确认是否提交上」；只有部署类错才说「服务暂不可用」
    if (err && err.unknown) alert('', err);   // 问085-e3：照 24 预览帧6，结果未明弹层不带「填的内容都还在」（按钮类）；2026-10-05 wsf ⑥补：结果未明，弹层里原字照留，另接共用三条出路，同结果未明共用提示（10-09 审核：87b2ad96 合并丢了 form 标记，照 87b2ad96^1 原文恢复）
    const isSetup = /FUNCTION_NOT_FOUND|-404011|collection not exists|not found|cloud\.callFunction:fail/i.test(msg);
    const isBiz = !isSetup && /[\u4e00-\u9fa5]/.test(msg) && msg.length <= 80;
    this.setData({ busy: false, error: err && err.unknown ? '还没确认是否提交上' : (isBiz ? msg : '服务暂不可用，请稍后再试或联系管理员') });
  },

  onParsed(res) {
    if (!res.ok) { this.setData({ busy: false, error: res.msg || '没能识别这份发票。', ocrSt: this._imgFile ? 'fail' : '', ocrTitle: '没认出来' }); return; }
    const invoices = (res.invoices || []).map(v => ({
      no: v.no || '', date: v.date || '', buyer: v.buyer || '',
      inc: Number(v.inc || 0) || 0, incText: money(v.inc)
    }));
    // 只有一张票就直接进挑单，省一步；invoices 先落进 data，back() 才知道该退到哪
    if (invoices.length === 1) { this.setData({ busy: false, invoices: invoices }, () => this.load(invoices[0])); return; }
    this.setData({ busy: false, invoices: invoices, step: 'list', ocrSt: this._imgFile ? 'done' : '', ocrTitle: '已回填' });
  },

  // ---- 选一张票 → 拉未开票提货单 → 按购买方过滤 → 按金额凑够预勾 ----
  pick(e) { this.load(this.data.invoices[Number(e.currentTarget.dataset.i)]); },

  load(iv) {
    if (!iv) return;
    const seq = this._invoiceSeq = (this._invoiceSeq || 0) + 1;
    this.setData({ busy: true, error: '' });
    wx.showLoading({ title: '取待开票单据', mask: true });
    call('qSaleUninvoiced')
      .then(data => {
        if (seq !== this._invoiceSeq) return;
        if (!Array.isArray(data)) throw new Error('待开票单据没加载出来，请重试');
        wx.hideLoading();
        const key = String(iv.buyer || '').replace(/[（）()]/g, '');
        let list = (data || []).map(o => ({
          id: o.id, code: o.code, date: o.date, party: o.party || '',
          weight: o.weight, amount: Number(o.amount || 0) || 0, amountText: money(o.amount), on: false
        }));
        let narrowed = false;   // 真的按购买方筛下来了才算，筛不到还是全量
        // 购买方认出来了就先按它过滤；一条都不剩说明名字没认准，退回全量让人自己挑
        if (key.length >= 4) {
          const hit = list.filter(o => {
            const p = o.party.replace(/[（）()]/g, '');
            return !!p && (p.indexOf(key) >= 0 || key.indexOf(p) >= 0);
          });
          if (hit.length) { list = hit; narrowed = true; }
        }
        // 已按购买方筛过就不再逐行重复公司名——单位名一长，一行就折成两行，勾选框跟着错位
        const one = narrowed && list.length && list.every(o => o.party === list[0].party);
        list.forEach(o => { o.partyShow = one ? '' : o.party; });
        // 预勾：日期由近及远累加，够票面金额为止。只是预填，人工可改。
        // 购买方没认出来时不预勾——那时列表是全量的，替客户勾上别家的单据比不勾更危险。
        let acc = 0;
        if (narrowed) list.forEach(o => { if (iv.inc > 0 && acc < iv.inc - 0.01) { o.on = true; acc += o.amount; } });
        this.setData({ busy: false, cur: iv, orders: list, narrowed: narrowed, step: 'match' }, this.calc);   // 走查 L15
        if (this._imgFile) this._ocrSale(iv);
      })
      .catch(err => { if (seq === this._invoiceSeq) this.fail(err); });
  },

  toggle(e) {
    const i = Number(e.currentTarget.dataset.i);
    const list = this.data.orders.slice();
    if (!list[i]) return;
    list[i].on = !list[i].on;
    this.setData({ orders: list }, this.calc);
  },

  calc() {
    const iv = this.data.cur || { inc: 0 };
    const sel = this.data.orders.filter(o => o.on);
    const amt = sel.reduce((s, o) => s + o.amount, 0);
    const d = amt - (iv.inc || 0);
    // 一张没勾时不报差额（2026-09-20，与 components/saleinvoice-sheet 同一处改动）：
    // 差 = 票面 − 0 ＝ 整张票的钱，屏幕会红字说「有 40 万对不上」，而真相是他还没开始。
    // **这一页是弹层的兜底路**（todonav PAGE_OF.saleinvoice，宿主没接住时走这儿），
    // 只改弹层不改这里，就是「做了主路、漏了另一半」——降级之后那句假话又回来了。
    const started = sel.length > 0;
    this.setData({
      selN: sel.length, selAmt: money(amt),
      diff: (started && iv.inc > 0) ? (d >= 0 ? '+' : '−') + money(Math.abs(d)) : '',   // 走查 W5
      diffBad: started && iv.inc > 0 && Math.abs(d) > 0.01
    });
  },

  confirm() {
    if (this.data.busy) return;   // 快速双击会排出两个确认框（走查）：busy 要在弹窗之前就置上
    if (!this.data.canWrite) { modal({ title: '无权回填', content: '销项发票由业务经理回填。', showCancel: false }); return; }
    const iv = this.data.cur;
    const ids = this.data.orders.filter(o => o.on).map(o => o.id);
    if (!iv || !ids.length) { wx.showToast({ title: '先选单据', icon: 'none' }); return; }
    const tip = this.data.diffBad
      ? '所选单据合计 ' + this.data.selAmt + ' 元，与票面 ' + iv.incText + ' 元差 ' + this.data.diff + ' 元。仍要回填？'
      : '把发票 ' + iv.no + ' 回填到 ' + ids.length + ' 张提货申请单上？';
    this.setData({ busy: true });
    modal({
      title: '回填销项发票', content: tip, confirmText: '回填',
      success: m => {
        if (!m.confirm) { this.setData({ busy: false }); return; }
        this.setData({ busy: true });
        wx.showLoading({ title: '回填中', mask: true });
        submitFlow('markSaleInvoiceBatch', { ids: ids, no: iv.no, date: iv.date, amount: iv.inc })
          .then(d => {
            wx.hideLoading();
            // 同票号同日期再回填一次，服务端记进 same 不记进 n；两个加起来才是「这张票记到了几张单上」
            this.setData({ busy: false, step: 'done', doneN: ((d && d.n) || 0) + ((d && d.same) || 0), doneNo: iv.no });
            // 已回填过别的票号的单没动，要说出来（换票请在单据详情先取消再标）
            if (d && d.conflict && d.conflict.length) {
              modal({ title: '有 ' + d.conflict.length + ' 张没回填', showCancel: false,
                content: d.conflict.join('、') + ' 已经记着别的发票号，没有覆盖。确要换票，请在单据详情先取消开票标记再回填。' });
            }
            if (this._ai) { AI.confirmDoc('saleInvoice', this._ai.fileID, { no: iv.no, date: iv.date, inc: iv.inc, buyer: iv.buyer }, this._aiAdopted,
          OM.unconfirmed(this.data.ocr).filter(k => !(k === 'inc' && !this.data.diffBad && iv.inc > 0))); this._ai = null; }
          })
          .catch(err => { this.setData({ busy: false }); this.fail(err); });
      },
      fail: () => this.setData({ busy: false })
    });
  },

  again() {
    this._invoiceSeq = (this._invoiceSeq || 0) + 1;
    this.dropAi();
    this.setData({ step: 'pick', busy: false, invoices: [], cur: null, orders: [], error: '', selN: 0, selAmt: '0.00', diff: '', diffBad: false,
      ocr: {}, ocrSt: '', ocrCnt: {}, ocrThumb: '' });
  },

  back() {
    this._invoiceSeq = (this._invoiceSeq || 0) + 1;
    if (this.data.step === 'match' && this.data.invoices.length > 1) { this.setData({ step: 'list', cur: null, orders: [] }); return; }
    this.again();
  }
});
