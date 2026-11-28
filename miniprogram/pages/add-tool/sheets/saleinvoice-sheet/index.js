// 销项发票导入 · 弹层业务组件（2026-09-19 弹层化：三页工具复用通用壳 components/sheet）。
// 逻辑原样从 pages/saleinvoice 搬来（那条 page 路径保留不删，弹层跑通前老路照走）。
// 挂法：任何宿主页一行 <saleinvoice-sheet show="{{siOpen}}" can-write="{{isSales}}" bind:close="closeSi" />
//   —— 用户在哪个页触发就在哪个页弹，一次跳转都不用（审核 2026-09-19 定：不并进 settle，做成组件）。
// 身份从宿主 properties 传进来（can-write=业务经理），组件不自己再查一遍角色。
const { call, modal, alert } = require('../../../../utils/api.js');
const { okSize } = require('../../../../utils/filesize.js');
const UP = require('../../../../utils/upimg.js');   // 选图后先压缩、超 7MB 不传
const { submitFlow } = require('../../../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const AI = require('../../../../utils/ai.js');
const OM = require('../../../../utils/ocrmark.js');   // 问044 拍照识别标记
const fmtMoney = require('../../../../utils/fmt.js').money;
const money = v => fmtMoney(Number(v) || 0);   // 识别不出的数照旧显示 0.00

Component({
  options: { addGlobalClass: true },   // app.wxss 的全局样式/变量能作用到本组件（内容样式仍在本组件 wxss）
  properties: {
    show: { type: Boolean, value: false },
    canWrite: { type: Boolean, value: false }   // 宿主传 isSales()，组件不自查
  },
  data: {
    step: 'pick',          // pick 选来源 | list 票面列表 | match 挑单 | done
    busy: false, error: '',
    invoices: [], cur: null,
    orders: [],            // 当前票可选的提货单
    selN: 0, selAmt: '0.00', diff: '', diffBad: false,
    doneN: 0, doneNo: '',
    cfShow: false, cfFields: [], cfFile: '',
    ocr: {}, ocrSt: '', ocrTitle: '', ocrThumb: '', ocrCnt: {}
  },
  observers: {
    // 每次打开都回到初始步（上一次的残留状态不能带到新一次导入）
    show(v) { if (v) this.reset(); }
  },
  methods: {
    // 壳 bind:close（点 ✕ 或点遮罩）→ 通知宿主关闭。maskClose={{!busy}} 已在壳上防了"上传中点遮罩误关"。
    onSheetClose() { this.triggerEvent('close'); },
    reset() {
      this._invoiceSeq = (this._invoiceSeq || 0) + 1;
      this.dropAi();
      this.setData({ step: 'pick', busy: false, invoices: [], cur: null, orders: [], error: '',
        selN: 0, selAmt: '0.00', diff: '', diffBad: false, cfShow: false, doneN: 0, doneNo: '',
        ocr: {}, ocrSt: '', ocrCnt: {}, ocrThumb: '' });
    },

    // 换票 / 重来：丢掉上一张照片的 AI 校对，免得它的结果落到新票上
    dropAi() { this._ai = null; this._imgFile = ''; this._aiAdopted = []; if (this.data.cfShow) this.setData({ cfShow: false }); },

    // ---- 来源一：税控系统导出的开票文件（zip / xlsx）----
    chooseFile() {
      this.dropAi();
      wx.chooseMessageFile({
        count: 1, type: 'file', extension: ['zip', 'xlsx', 'xls'],
        success: res => {
          const f = res.tempFiles[0];
          if (!okSize(f, '开票清单')) return;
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
      this.setData({ invoices: [iv] });
      this.load(iv);
    },
    onCfClose() { this.setData({ cfShow: false }); },

    fail(err) {
      wx.hideLoading();
      const msg = String((err && (err.message || err.errMsg)) || err);
      console.error('销项发票失败', msg);   // 原始错误只打日志
      // 2026-09-24 F11 话术②（审核定）：服务端业务原话照显示；结果未明说「还没确认是否提交上」；只有部署类错才说「服务暂不可用」
      if (err && err.unknown) alert('', err, { form: true });   // 2026-10-05 wsf ⑥补：结果未明，弹层里原字照留，另接共用三条出路，同结果未明共用提示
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
          let narrowed = false;
          if (key.length >= 4) {
            const hit = list.filter(o => {
              const p = o.party.replace(/[（）()]/g, '');
              return !!p && (p.indexOf(key) >= 0 || key.indexOf(p) >= 0);
            });
            if (hit.length) { list = hit; narrowed = true; }
          }
          const one = narrowed && list.length && list.every(o => o.party === list[0].party);
          list.forEach(o => { o.partyShow = one ? '' : o.party; });   // P024：日期、吨数排数格（同 pages/saleinvoice），不再「日期 · 公司 · 吨」串
          let acc = 0;
          if (narrowed) list.forEach(o => { if (iv.inc > 0 && acc < iv.inc - 0.01) { o.on = true; acc += o.amount; } });
          this.setData({ busy: false, cur: iv, orders: list, narrowed: narrowed, step: 'match' }, this.calc);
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
      // 一张没勾时不报差额（2026-09-20 审核插队）：差 = 票面 − 0 = 整张票的钱，
      // 算术没错，但屏幕在陈述一件假事实——它说「有 40 万对不上」，真相是「他还没开始」。
      // 而这是业务经理每次打开这个弹层看到的第一眼，红的、四十万。
      // 他要么以为账出了问题，要么下次看见红字就不当真了——两种都伤「让人信这些数」。
      // 判据：视觉错 ＝ 数据错（skill §0.3，用户原话「用户不会去看你计算得多准确，他只是看到他看到的」）。
      // 已选 > 0 时逻辑一个字没改。
      const started = sel.length > 0;
      this.setData({
        selN: sel.length, selAmt: money(amt),
        diff: (started && iv.inc > 0) ? (d >= 0 ? '+' : '−') + money(Math.abs(d)) : '',
        diffBad: started && iv.inc > 0 && Math.abs(d) > 0.01
      });
    },

    confirm() {
      if (this.data.busy) return;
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
              this.setData({ busy: false, step: 'done', doneN: ((d && d.n) || 0) + ((d && d.same) || 0), doneNo: iv.no });
              if (d && d.conflict && d.conflict.length) {
                modal({ title: '有 ' + d.conflict.length + ' 张没回填', showCancel: false,
                  content: d.conflict.join('、') + ' 已经记着别的发票号，没有覆盖。确要换票，请在单据详情先取消开票标记再回填。' });
              }
              if (this._ai) { AI.confirmDoc('saleInvoice', this._ai.fileID, { no: iv.no, date: iv.date, inc: iv.inc, buyer: iv.buyer }, this._aiAdopted,
                    OM.unconfirmed(this.data.ocr).filter(k => !(k === 'inc' && !this.data.diffBad && iv.inc > 0))); this._ai = null; }
              // 成功回填后通知宿主刷新它的待办/列表（宿主自己决定要不要用）
              this.triggerEvent('done', { n: this.data.doneN, no: iv.no });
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
  }
});
