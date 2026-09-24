// 进项发票核销 · 弹层业务组件（2026-09-19 弹层化第二页，照 saleinvoice-sheet 套路）。
// 逻辑原样从 pages/invoice 搬来（那条 page 路径保留不删）。
// 挂法：任何渲染待办卡的页面一行 <invoice-sheet show="{{ivOpen}}" can-write="{{isPurchase}}" bind:close="closeIv" bind:done="onIvDone" />
// 身份从宿主 properties 传（can-write=物采），组件不自查角色；核销/撤销是写操作，服务端只放库管/运维。
const { specShort } = require('../../utils/specs.js');
const { money } = require('../../utils/fmt.js');
const { dropCache } = require('../../utils/api.js');
const modal = require('../../utils/api.js').modal || (o => wx.showModal(o));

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
    verdict: '', applying: false, applied: null
  },
  observers: {
    show(v) { if (v) this.reset(); }
  },
  methods: {
    onSheetClose() { this.triggerEvent('close'); },
    reset() {
      this._fileID = '';
      this.setData({ fileName: '', loading: false, error: '', head: null, checks: null,
        invoices: [], rows: [], showRows: false, noSettleData: false, unsettled: 0,
        verdict: '', applying: false, applied: null });
    },

    okSign(text) {
      const c = this.selectComponent('#ok');
      if (c) c.play(text); else wx.showToast({ title: text, icon: 'success' });
    },

    choose() {
      wx.chooseMessageFile({
        count: 1, type: 'file', extension: ['zip'],
        success: res => {
          const f = res.tempFiles[0];
          if (!/\.zip$/i.test(f.name || '')) {
            this.setData({ error: '请选钢厂发来的整个压缩包（.zip），里面有发票移交单、开票数据和发票PDF。' });
            return;
          }
          this.setData({
            fileName: f.name, error: '', head: null, checks: null, invoices: [], rows: [],
            applied: null, applying: false, verdict: '', showRows: false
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
    goSettle() { this.triggerEvent('close'); this.triggerEvent('gosettle'); },

    render(res) {
      if (!res.ok) { this.setData({ loading: false, error: res.msg || '没能解析这个发票压缩包。' }); return; }
      const rec = res.result || {};
      const c = rec.checks || {};
      const t = rec.totals || {};
      const noMatch = c.invoiceNoMatch !== false;
      const internalOk = noMatch && Math.abs(c.lineVsMeta || 0) < 0.02 && Math.abs(c.lineTaxVsMeta || 0) < 0.02 && Math.abs(c.metaVsHandover || 0) < 0.02;
      const batchOk = Math.abs(t.dInc || 0) < 0.02;
      const diffCount = rec.diffCount || 0;
      const verdict = (internalOk && batchOk && diffCount === 0 && !res.noSettleData) ? 'ok' : 'warn';

      const fmtI = money;
      const neg = n => String(n === undefined || n === null ? '' : n).replace(/^-/, '−');
      const invoices = (rec.invoices || []).map(v => ({ no: v.no, date: v.date, inc: fmtI(v.inc), tax: fmtI(v.tax) }));
      const rows = (rec.rows || []).map(r => ({
        spec: r.spec, sshort: specShort(r.spec),
        invQty: r.invQty, stQty: r.stQty, dQty: r.dQty,
        invInc: fmtI(r.invInc), stInc: fmtI(r.stInc), dInc: r.dInc,
        dQtyText: neg(r.dQty), dIncText: neg(r.dInc),
        status: r.status, bad: r.status !== 'ok'
      }));

      const p = res.period ? (res.period.start + ' ~ ' + res.period.end) : '（区间未识别）';
      this.setData({
        loading: false, error: '',
        head: { subject: res.subject || '—', period: p, invCount: invoices.length, totalInc: fmtI(t.invInc), pdfCount: res.pdfCount || 0 },
        checks: {
          internalOk: internalOk, noMatch: !noMatch,
          lineVsMeta: neg(c.lineVsMeta || 0), metaVsHandover: neg(c.metaVsHandover || 0),
          batchOk: batchOk, invInc: fmtI(t.invInc), stInc: fmtI(t.stInc), dInc: t.dInc || 0, dIncText: neg(t.dInc || 0),
          diffCount: diffCount
        },
        invoices: invoices, rows: rows,
        noSettleData: !!res.noSettleData, unsettled: res.unsettledInPeriod || 0, verdict: verdict
      });

      if (verdict === 'ok' && this.data.canWrite) this.doApply();
    },

    apply() {
      if (this.data.verdict !== 'ok' || !this._fileID || this.data.applying) return;
      this.doApply();
    },

    unapply() {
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
          wx.cloud.callFunction({ name: 'settle', data: { action: 'invoiceUnapply', fileID: this._fileID } })
            .then(r => {
              wx.hideLoading();
              const res = (r && r.result) || {};
              this.setData({ applying: false });
              if (!res.ok) { modal({ title: '没能撤销', content: res.msg || '请稍后重试', showCancel: false }); return; }
              const u = res.unapplied || {};
              this.setData({ applied: null });
              this.triggerEvent('done');
              modal({ title: '已撤销核销',
                content: u.cars + ' 张采购单的发票印记已摘掉，结算没动。要重新核销的话，回到这页再传一次这个压缩包。',
                showCancel: false });
            })
            .catch(err => {
              wx.hideLoading(); this.setData({ applying: false });
              modal({ title: '没能撤销', content: String((err && err.message) || err), showCancel: false });
            });
        }
      });
    },

    doApply() {
      this.setData({ applying: true });
      wx.showLoading({ title: '核销中', mask: true });
      dropCache();
      wx.cloud.callFunction({ name: 'settle', data: { action: 'invoiceApply', fileID: this._fileID } })
        .then(r => {
          wx.hideLoading();
          const res = (r && r.result) || {};
          if (!res.ok) { this.setData({ applying: false }); modal({ title: '没能核销', content: res.msg || '请稍后重试', showCancel: false }); return; }
          const a = res.applied || { cars: 0, items: 0, amount: 0 };
          a.amountText = money(Math.abs(Number(a.amount) || 0));
          a.already = (a.cars === 0 && Number(a.items || 0) > 0);
          a.nothing = (a.cars === 0 && !(Number(a.items || 0) > 0));
          this.setData({ applying: false, applied: a });
          if (a.nothing) {
            modal({ title: '没有匹配到任何采购单', showCancel: false,
              content: '这批发票的发货日区间内，一张能对上的采购单都没有找到（规格或日期对不上）。没有盖上任何票号，请核对后重试。' });
          } else {
            this.okSign(a.already ? '本批已核销' : '已核销');
            this.triggerEvent('done');   // 核销改了单据，通知宿主刷新待办
          }
        })
        .catch(err => {
          wx.hideLoading();
          this.setData({ applying: false });
          modal({ title: '核销失败', content: String((err && (err.errMsg || err.message)) || err), showCancel: false });
        });
    },

    toggleRows() { this.setData({ showRows: !this.data.showRows }); }
  }
});
