// 进项发票核销 · 弹层业务组件（2026-09-19 弹层化第二页，照 saleinvoice-sheet 套路）。
// 逻辑原样从 pages/invoice 搬来（那条 page 路径保留不删）。
// 挂法：任何渲染待办卡的页面一行 <invoice-sheet show="{{ivOpen}}" can-write="{{isPurchase}}" bind:close="closeIv" bind:done="onIvDone" />
// 身份从宿主 properties 传（can-write=物采），组件不自查角色；核销/撤销是写操作，服务端只放库管/运维。
const { specShort } = require('../../../../utils/specs.js');
const { specSeg } = require('../../../../utils/specseg.js');   // 问1257-04：规格名拆段对齐，只改显示
const { complete } = require('../../../../utils/invoiceCheck.js');
const IS = require('../../../../utils/invoiceState.js');   // 问906：状态和文案一处出
const { okSize } = require('../../../../utils/filesize.js');
const { settleFlow } = require('../../../../utils/submitFlow.js');   // 2026-09-27 第 74 条：settle 写动作走编号（规格-74 §4）
const { money } = require('../../../../utils/fmt.js');
const { dropCache } = require('../../../../utils/api.js');
const AI = require('../../../../utils/ai.js');
const OM = require('../../../../utils/ocrmark.js');
const OF = require('../../../../utils/ocrflow.js');
const modal = require('../../../../utils/api.js').modal || (o => wx.showModal(o));

Component({
  options: { addGlobalClass: true },
  properties: {
    show: { type: Boolean, value: false },
    canWrite: { type: Boolean, value: false }   // 宿主传 isPurchase()
  },
  data: {
    fileName: '', loading: false, error: '',
    head: null, checks: null, invoices: [], rows: [], showRows: false,
    noSettleData: false, unsettled: 0,
    verdict: '', applying: false, applied: null,
    ocrSt: '', ocrTitle: '', ocrThumb: '', ocrCnt: {}, ocr: {}, ocrV: { no: '', date: '', inc: '', tax: '' }
  },
  observers: {
    show(v) { if (v) this.reset(); else this.ocrFlush(); }
  },
  methods: {
    onSheetClose() { this.ocrFlush(); this.triggerEvent('close'); },
    reset() {
      this._fileID = ''; this._ocrFile = ''; this._ocrAi = null; this._ocrH = null; this._touched = {};
      this.setData({ fileName: '', loading: false, error: '', head: null, checks: null,
        invoices: [], rows: [], showRows: false, noSettleData: false, unsettled: 0,
        verdict: '', applying: false, applied: null,
        ocrSt: '', ocrTitle: '', ocrThumb: '', ocrCnt: {}, ocr: {}, ocrV: { no: '', date: '', inc: '', tax: '' } });
    },

    okSign(text) {
      const c = this.selectComponent('#ok');
      if (c) c.play(text); else wx.showToast({ title: text, icon: 'success' });
    },

    choose() {
      if (!this.data.canWrite || this.data.loading || this.data.applying) return;
      wx.chooseMessageFile({
        count: 1, type: 'file', extension: ['zip'],
        success: res => {
          const f = res.tempFiles[0];
          if (!okSize(f, '发票压缩包')) return;
          if (!/\.zip$/i.test(f.name || '')) {
            this.setData({ error: '请选钢厂发来的整个压缩包（.zip），里面有发票移交单、开票数据和发票PDF。' });
            return;
          }
          this.setData({
            fileName: f.name, error: '', head: null, checks: null, invoices: [], rows: [],
            applied: null, applying: false, verdict: '', showRows: false, state: '', stateText: '', missing: []
          });
          this.upload(f);
        },
        fail: () => {}
      });
    },

    upload(f) {
      this.setData({ loading: true });
      wx.showLoading({ title: '上传中', mask: true });
      wx.cloud.uploadFile({ cloudPath: 'invoice/' + Date.now() + '.zip', filePath: f.path })
        .then(r => {
          this._fileID = r.fileID;
          wx.showLoading({ title: '对账中', mask: true });
          return wx.cloud.callFunction({ name: 'settle', data: { action: 'invoiceParse', fileID: r.fileID } });
        })
        .then(r => { wx.hideLoading(); this.render((r && r.result) || {}); })
        .catch(err => {
          wx.hideLoading();
          console.error('进项发票对账失败', err);
          this.setData({ loading: false, error: '没能解析这个发票压缩包（服务暂不可用或包不完整）。可重选压缩包，或把这句连同文件发管理员。' });
        });
    },

    // 没有结算记录时去导结算单：2026-09-20 起不再 reLaunch 去结算整页（reLaunch 清栈，回不来）。
    // 先关自己，再发事件让**宿主**就地开结算对账弹层——同一页里换一个弹层，人不动地方。
    // 宿主一律要接 bind:gosettle（四个宿主都接了，preflight 第二十三条钉住），所以这里不留兜底跳转。
    // ---- 问044 拍照识别（进项发票照片）----
    onOcrPick(e) {
      if (!this.data.canWrite || this.data.ocrSt === 'run') return;
      this.ocrFlush();
      OF.pick(e.detail.src, fp => this.ocrGo(fp));
    },
    ocrRetake() { this.onOcrPick({ detail: { src: 'camera' } }); },
    ocrCancel() {
      if (this._ocrH) { this._ocrH.cancel(); this._ocrH = null; }
      this.setData({ ocrSt: this._ocrFile ? 'done' : '', ocrThumb: this._ocrFile ? this.data.ocrThumb : '' });
    },
    ocrManual() { this.setData({ ocrSt: '' }); },
    ocrPreview(e) { wx.previewImage({ current: e.detail.src, urls: [e.detail.src] }); },
    ocrGo(fp) {
      if (this._ocrH) this._ocrH.cancel();
      this.setData({ ocrSt: 'run', ocrThumb: fp, ocrTitle: '识别中' });
      this._ocrH = OF.run('inInvoice', 'invphoto/', fp, (err, r) => {
        this._ocrH = null;
        if (err) { this.setData({ ocrSt: 'fail', ocrTitle: err.length <= 12 ? err : '没认出来' }); return; }
        this.ocrApply(r);
      });
    },
    ocrApply(r) {
      const ai = r.ai || {}, T = this._touched || (this._touched = {});
      const paths = ['no', 'date', 'inc', 'tax'];
      const fresh = OM.fresh(paths, ai, r.low || [], T, ai.blur || []);
      const marks = this._ocrFile ? OM.retake(this.data.ocr, fresh, T) : fresh;
      const v = Object.assign({}, this.data.ocrV);
      paths.forEach(k => {
        const m = fresh[k], old = this.data.ocr[k];
        if (m && m.st !== 'miss' && !T[k] && !(old && old.st === 'edit')) v[k] = OM.show(k, ai[k]);
      });
      this._ocrFile = r.fileID; this._ocrAi = ai;
      const c = OM.counts(marks), got = c.ai + c.low + c.edit;
      const patch = { ocr: marks, ocrCnt: c, ocrV: v, ocrThumb: this.data.ocrThumb };
      if (!got) { patch.ocrSt = 'fail'; patch.ocrTitle = '没认出来'; }
      else if (c.miss > got) { patch.ocrSt = 'fail'; patch.ocrTitle = '只认出 ' + got + ' 项'; }
      else { patch.ocrSt = 'done'; patch.ocrTitle = '已回填'; }
      this.setData(patch);
    },
    onOcrTap(e) {
      const ocr = OM.tap(this.data.ocr, e.currentTarget.dataset.k);
      if (ocr !== this.data.ocr) this.setData({ ocr, ocrCnt: OM.counts(ocr) });
    },
    // 留痕：重拍或关闭时把终值与识别值的差、未确认的数字格交给云端记（失败不拦）
    ocrFlush() {
      const f = this._ocrFile;
      if (!f) return;
      const v = this.data.ocrV;
      const un = OM.unconfirmed(this.data.ocr);
      this._ocrFile = '';
      try { AI.confirmDoc('inInvoice', f, { no: v.no, date: v.date, inc: v.inc, tax: v.tax }, [], un); } catch (e) {}
    },
    goSettle() { this.triggerEvent('close'); this.triggerEvent('gosettle'); },

    render(res) {
      if (!res.ok) { this.setData({ loading: false, error: res.msg || '没能解析这个发票压缩包。' }); return; }
      const rec = res.result || {};
      if (!complete(rec)) {
        this.setData({ loading: false, error: '没能解析这个发票压缩包。', head: null, checks: null, invoices: [], rows: [], verdict: '', applied: null });
        return;
      }
      const c = rec.checks || {};
      const t = rec.totals || {};
      const noMatch = c.invoiceNoMatch !== false;
      // 问894／问906：以后端 state 为准（整数分、零容差）；旧返回没有 state 时 IS.stateOf 照老规则兜底
      const state = IS.stateOf(rec, !!res.noSettleData);
      const internalOk = typeof rec.internalOk === 'boolean' ? rec.internalOk : (noMatch && Math.abs(c.lineVsMeta || 0) < 0.02 && Math.abs(c.lineTaxVsMeta || 0) < 0.02 && Math.abs(c.metaVsHandover || 0) < 0.02);
      const batchOk = typeof rec.batchOk === 'boolean' ? rec.batchOk : Math.abs(t.dInc || 0) < 0.02;
      const diffCount = rec.diffCount || 0;
      const verdict = state === 'balanced' ? 'ok' : 'warn';
      const okRows = (rec.rows || []).filter(r => r.status === 'ok').length;
      const canPartial = state === 'partial' && rec.internalOk === true && okRows > 0;

      const fmtI = money;
      const neg = n => String(n === undefined || n === null ? '' : n).replace(/^-/, '−');
      const t3 = n => (n === undefined || n === null || !isFinite(Number(n))) ? "" : neg(Number(n).toFixed(3));   // 问894：吨三位，没数留空
      const y2 = n => (n === undefined || n === null || !isFinite(Number(n))) ? "" : money(n);   // 元两位千分位
      const invoices = (rec.invoices || []).map(v => ({ no: v.no, date: v.date, inc: fmtI(v.inc), tax: fmtI(v.tax) }));
      const rows = (rec.rows || []).map(r => ({
        spec: r.spec, sshort: specShort(r.spec), sseg: specSeg(specShort(r.spec)),
        invQty: t3(r.invQty), stQty: t3(r.stQty), dQty: r.dQty,
        invInc: fmtI(r.invInc), stInc: fmtI(r.stInc), dInc: r.dInc,
        dQtyText: t3(r.dQty), dIncText: y2(r.dInc),
        status: r.status, bad: r.status !== 'ok',
        pairs: (r.pairs || []).map((x, k) => Object.assign({ idx: k, open: false }, x))   // 问088 L421：发票行与发货表行成对
      }));

      const p = res.period ? (res.period.start + ' ~ ' + res.period.end) : '（区间未识别）';
      this.setData({
        loading: false, error: '',
        head: { subject: res.subject || '—', period: p, invCount: invoices.length, totalInc: fmtI(t.invInc), pdfCount: res.pdfCount || 0 },
        checks: {
          internalOk: internalOk, noMatch: !noMatch,
          lineVsMeta: y2(c.lineVsMeta), metaVsHandover: y2(c.metaVsHandover),
          batchOk: batchOk, invInc: fmtI(t.invInc), stInc: fmtI(t.stInc), dInc: t.dInc || 0, dIncText: y2(t.dInc),
          diffCount: diffCount
        },
        invoices: invoices, rows: rows,
        noSettleData: !!res.noSettleData, unsettled: res.unsettledInPeriod || 0, verdict: verdict, canPartial: canPartial, okRows: okRows,
        state: state, stateText: IS.headline(state, rec), missing: IS.missingList(rec), okCount: rec.okCount || okRows
      });

      if (verdict === 'ok' && this.data.canWrite) this.doApply();
    },

    // 问906：只核销对上的规格（后端 state=partial 才有这个按钮）
    applyPartial() {
      if (!this.data.canWrite || this.data.state !== 'partial' || !this.data.canPartial || !this._fileID || this.data.applying) return;
      this.doApply(true);
    },

    apply() {
      if (!this.data.canWrite) return;
      if (this.data.verdict !== 'ok' || !this._fileID || this.data.applying) return;
      this.doApply();
    },

    unapply() {
      if (!this.data.canWrite) return;
      if (!this._fileID || this.data.applying) return;
      modal({
        title: '撤销这批核销',
        content: '把这批发票盖在采购单上的「已核」印记摘掉，结算金额和税额不动，撤完可以重新核销。确定撤销？',
        confirmText: '撤销', danger: true,
        success: m => {
          if (!m.confirm) return;
          this.setData({ applying: true });
          wx.showLoading({ title: '撤销中', mask: true });
          dropCache();
          settleFlow('invoiceUnapply', { fileID: this._fileID })
            .then(r => {
              wx.hideLoading();
              const res = (r && r.result) || {};
              if (res.unknown) { this.setData({ applying: false }); return; }   // 2026-09-27 74：结果未明已由共用层弹三条出路
              this.setData({ applying: false });
              if (!res.ok) { modal({ title: '没能撤销', content: res.msg || '请稍后重试', showCancel: false }); return; }
              const u = res.unapplied || {};
              this.setData({ applied: null });
              this.triggerEvent('done');
              modal({ title: '已撤销核销',
                content: u.cars + ' 张采购单的发票印记已摘掉，结算没动。' + (u.frozenKept ? '另有 ' + u.frozenKept + ' 行在封账单上，按规矩没撤。' : '') + (u.failed && u.failed.cars ? '另有 ' + u.failed.cars + ' 张写入失败，请再撤一次。' : '') + '要重新核销的话，回到这页再传一次这个压缩包。',
                showCancel: false });
            })
            .catch(err => {
              wx.hideLoading(); this.setData({ applying: false });
              modal({ title: '没能撤销', content: String((err && err.message) || err), showCancel: false });
            });
        }
      });
    },

    doApply(partial) {
      if (!this.data.canWrite || this.data.applying) return;
      this.setData({ applying: true });
      wx.showLoading({ title: '核销中', mask: true });
      dropCache();
      settleFlow('invoiceApply', partial === true ? { fileID: this._fileID, partial: true } : { fileID: this._fileID })
        .then(r => {
          wx.hideLoading();
          const res = (r && r.result) || {};
          if (res.unknown) { this.setData({ applying: false }); return; }   // 2026-09-27 74：结果未明已由共用层弹三条出路
          if (res.state === 'failed' || (!res.ok && res.applied)) {   // 问906：有写失败——不报成功，卡里写清几张没写进去
            const v = IS.appliedView(res);
            this.setData({ applying: false, applied: v });
            modal({ title: '没能核销完整', content: res.msg || '有采购单写入失败，请重传同一个压缩包再核销一次。', showCancel: false });
            this.triggerEvent('done');
            return;
          }
          if (!res.ok) { this.setData({ applying: false }); modal({ title: '没能核销', content: res.msg || '请稍后重试', showCancel: false }); return; }
          const v = IS.appliedView(res);   // 问906：标题、颜色、数格都由后端 state 定
          // 问894：没对平留住的规格列出来（后端 r.held），写失败由 IS.appliedView 的数格和点名出
          const tn = x => (x === null || x === undefined || x === '' || !isFinite(Number(x))) ? '' : Number(x).toFixed(3);
          v.held = (((res.applied || {}).held) || []).map(h => ({ spec: h.spec, tonsText: tn(h.tons), amountText: h.amount === null || h.amount === undefined ? '' : money(Math.abs(Number(h.amount) || 0)), reason: h.reason }));
          this.setData({ applying: false, applied: v });
          if (v.nothing) {
            modal({ title: '没有匹配到任何采购单', showCancel: false,
              content: '这批发票的发货日区间内，一张能对上的采购单都没有找到（规格或日期对不上）。没有盖上任何票号，请核对后重试。' });
          } else {
            this.okSign(v.state === 'already' ? '这批已核销过' : '已核销');
            this.triggerEvent('done');   // 核销改了单据，通知宿主刷新待办
          }
        })
        .catch(err => {
          wx.hideLoading();
          this.setData({ applying: false });
          modal({ title: '核销失败', content: String((err && (err.errMsg || err.message)) || err), showCancel: false });
        });
    },

    toggleRows() { this.setData({ showRows: !this.data.showRows }); },
    togglePair(e) {   // 问088 L421：点出处看原文两行
      const ri = Number(e.currentTarget.dataset.ri), i = Number(e.currentTarget.dataset.i), key = 'rows[' + ri + '].pairs[' + i + '].open';
      const r = (this.data.rows[ri] || {}).pairs; if (!r || !r[i]) return;
      this.setData({ [key]: !r[i].open });
    }
  }
});
