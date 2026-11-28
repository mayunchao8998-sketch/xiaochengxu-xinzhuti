// 发票对账（第一步：只读三方勾稽，不改任何单据）
const { specShort } = require('../../utils/specs.js');
const { specSeg } = require('../../utils/specseg.js');   // 问1257-04：规格名拆段对齐，只改显示
const { complete } = require('../../utils/invoiceCheck.js');
const IS = require('../../utils/invoiceState.js');   // 问906：状态和文案一处出
const { settleFlow } = require('../../utils/submitFlow.js');   // 2026-09-27 第 74 条：settle 写动作走编号（规格-74 §4）
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const { okSize } = require('../../utils/filesize.js');   // 选文件后、上传前的大小闸
const { isPurchase } = require('../../utils/role.js');
const { money } = require('../../utils/fmt.js');   // 走查 W6：金额格式化用全项目那一份
const { dropCache } = require('../../utils/api.js');
const modal = require('../../utils/api.js').modal || (o => wx.showModal(o));   // 走查 E7（桩里没有 modal 时退回系统弹窗）
Page({
  data: {
    // 光斑跟手机倾斜（L7），由 app.js 的 Page 包装统一喂
    gx: 0, gy: 0, lite: false,

    // 核销是写操作，服务端只放库管/运维。领导能看对账（只读），但不自动核销、也不显示核销按钮，
    // 否则对平后会自动触发一次必被服务端拒的核销、弹「没能核销」（死胡同）。
    canWrite: false,
    fileName: '', loading: false, error: '',
    head: null,        // { subject, period, invCount, totalInc }
    checks: null,      // { internalOk, lineVsMeta, metaVsHandover, batchOk, dInc, diffCount }
    invoices: [],      // 票面列表
    rows: [],          // 逐规格
    showRows: false,
    noSettleData: false, unsettled: 0,
    verdict: '',       // 'ok' | 'warn'
    applying: false, applied: null   // 核销结果 { cars, items, amount }
  },

  // T3 提交成功：把系统那个灰底小方块换成本页玻璃上描出来的对勾。
  // 组件没挂上（旧版基础库、或页面还没渲染完）就退回 toast，不能因为动效丢了反馈。
  okSign(text) {
    const c = this.selectComponent('#ok');
    if (c) c.play(text); else wx.showToast({ title: text, icon: 'success' });
  },

  askAiDiff() {   // 2026-10-16 J08b：只有有差异时出按钮；byButton=1 是「用户点了按钮」，服务端才加载对账做法
    const q = encodeURIComponent('这批发票和结算差在哪');
    require('../../utils/go.js').go('navigateTo', '/pages/aiask/index?q=' + q + '&skill=reconcile&byButton=1', { what: '问 AI' });
  },
  onLoad() {
    this.setData({ lite: require('../../utils/lite.js').lite() });   // 降级帧，同 aitrade/list
    this.setData({ canWrite: isPurchase(), aiAsk: ['purchase', 'boss', 'admin'].indexOf(require('../../utils/role.js').getRole()) >= 0 });   // J08b：与 ai/skills.js reconcile 岗位一致
  },

  choose() {
    if (!this.data.canWrite || this.data.loading || this.data.applying) return;
    wx.chooseMessageFile({
      count: 1, type: 'file', extension: ['zip'],
      success: res => {
        const f = res.tempFiles[0];
        if (!/\.zip$/i.test(f.name || '')) {
          this.setData({ error: '请选钢厂发来的整个压缩包（.zip），里面有发票移交单、开票数据和发票PDF。' });
          return;
        }
        // 大小闸放在格式判断**之后**：选错类型是更根本的错，先说那个（2026-09-20）
        if (!okSize(f, '发票压缩包')) return;   // utils/filesize.js 全项目一份
        // 换包必须清掉上一批的核销结果/状态，否则新包会残留旧「已核销」卡、并把核销入口藏掉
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
        console.error(err);
        // 走查 L22：原始报错和部署说明只进日志，不给用户看
        this.setData({ loading: false, error: '服务暂不可用，请稍后再试或联系管理员' });
      });
  },

  // 走查 L17：没有结算记录时去结算页导入结算单（从结算页进来的就退回去）
  goSettle() {
    const ps = getCurrentPages();
    const prev = ps.length > 1 ? ps[ps.length - 2] : null;
    if (prev && prev.route === 'pages/settle/index') wx.navigateBack();
    else go('navigateTo', '/pages/settle/index', { what: '结算页', hard: true });
  },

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
    // 问906：对账状态只认后端 state（balanced/partial/unbalanced/unobtainable），前端不再自己拿阈值重算
    const state = IS.stateOf(rec, !!res.noSettleData);
    const internalOk = typeof rec.internalOk === 'boolean' ? rec.internalOk : (noMatch && Math.abs(c.lineVsMeta || 0) < 0.02 && Math.abs(c.lineTaxVsMeta || 0) < 0.02 && Math.abs(c.metaVsHandover || 0) < 0.02);
    const batchOk = typeof rec.batchOk === 'boolean' ? rec.batchOk : Math.abs(t.dInc || 0) < 0.02;
    const diffCount = rec.diffCount || 0;
    // 问894／问906：以后端 state 为准（整数分、零容差）；旧返回没有 state 时 IS.stateOf 照老规则兜底
    const verdict = state === 'balanced' ? 'ok' : 'warn';
    const okRows = (rec.rows || []).filter(r => r.status === 'ok').length;
    const canPartial = state === 'partial' && rec.internalOk === true && okRows > 0;

    // 千分位 + 两位小数：用 utils/fmt.js 的 money（手写千分位，负号 U+2212）
    const fmtI = money;
    // 走查 W5：差额只换显示用的负号，原值留给判断
    const neg = n => String(n === undefined || n === null ? '' : n).replace(/^-/, '−');
      const t3 = n => (n === undefined || n === null || !isFinite(Number(n))) ? "" : neg(Number(n).toFixed(3));   // 问894：吨三位，没数留空
      const y2 = n => (n === undefined || n === null || !isFinite(Number(n))) ? "" : money(n);   // 元两位千分位
    const invoices = (rec.invoices || []).map(v => ({
      no: v.no, date: v.date, inc: fmtI(v.inc), tax: fmtI(v.tax)
    }));
    const rows = (rec.rows || []).map(r => ({
      spec: r.spec,
      sshort: specShort(r.spec), sseg: specSeg(specShort(r.spec)),
      invQty: t3(r.invQty), stQty: t3(r.stQty), dQty: r.dQty,
      invInc: fmtI(r.invInc), stInc: fmtI(r.stInc), dInc: r.dInc,
      dQtyText: t3(r.dQty), dIncText: y2(r.dInc),
      status: r.status,
      bad: r.status !== 'ok'
    }));

    const p = res.period ? (res.period.start + ' ~ ' + res.period.end) : '（区间未识别）';
    this.setData({
      loading: false, error: '',
      head: {
        subject: res.subject || '—',
        period: p,
        invCount: invoices.length,
        totalInc: fmtI(t.invInc),
        pdfCount: res.pdfCount || 0
      },
      checks: {
        internalOk: internalOk,
        noMatch: !noMatch,
        lineVsMeta: y2(c.lineVsMeta),
        metaVsHandover: y2(c.metaVsHandover),
        batchOk: batchOk,
        invInc: fmtI(t.invInc), stInc: fmtI(t.stInc), dInc: t.dInc || 0, dIncText: y2(t.dInc),
        diffCount: diffCount
      },
      invoices: invoices,
      rows: rows,
      noSettleData: !!res.noSettleData,
      unsettled: res.unsettledInPeriod || 0,
      verdict: verdict, canPartial: canPartial, okRows: okRows,
      state: state, stateText: IS.headline(state, rec), missing: IS.missingList(rec), okCount: rec.okCount || okRows
    });

    // 三方对平就直接核销，一步到位，不再让人手动点第二下；
    // 对不平才停下让人看差异、不动任何单据。
    // 敢自动是因为撤得回来：核销结果下面有「撤销核销」，只摘发票印记、不碰结算。
    // 只有能写的岗（库管/运维）才自动核销；领导看到的是只读对账结果。
    if (verdict === 'ok' && this.data.canWrite) this.doApply();
  },

  // 手动兜底：自动核销失败时按钮才出现，点它重试一次
  // 问894／问906：只核销对平的规格（后端 state=partial 才有这个按钮），没对平的列「未回填」留给人工
  applyPartial() {
    if (!this.data.canWrite || this.data.state !== 'partial' || !this.data.canPartial || !this._fileID || this.data.applying) return;
    this.doApply(true);
  },

  apply() {
    if (!this.data.canWrite) return;
    if (this.data.verdict !== 'ok' || !this._fileID || this.data.applying) return;
    this.doApply();
  },

  // 一键撤销核销：只把这批发票盖上的印记摘掉，成本、结算、税额一概不动，撤完还能重新核销。
  // 认「这一批」靠的是同一个压缩包里的发票号，不会误撤别批。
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
        dropCache();   // 核销会改单据，但它不走 api 的 call()，缓存得自己清
        settleFlow('invoiceUnapply', { fileID: this._fileID })
          .then(r => {
            wx.hideLoading();
            const res = (r && r.result) || {};
            if (res.unknown) { this.setData({ applying: false }); return; }   // 2026-09-27 74：结果未明已由共用层弹三条出路
            this.setData({ applying: false });
            if (!res.ok) { modal({ title: '没能撤销', content: res.msg || '请稍后重试', showCancel: false }); return; }
            const u = res.unapplied || {};
            this.setData({ applied: null });
            modal({
              title: '已撤销核销',
              content: u.cars + ' 张采购单的发票印记已摘掉，结算没动。' + (u.frozenKept ? '另有 ' + u.frozenKept + ' 行在封账单上，按规矩没撤。' : '') + (u.failed && u.failed.cars ? '另有 ' + u.failed.cars + ' 张写入失败，请再撤一次。' : '') + '要重新核销的话，回到这页再传一次这个压缩包。',
              showCancel: false
            });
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
    dropCache();   // 同上：核销改动单据，先把查询缓存作废
    settleFlow('invoiceApply', partial === true ? { fileID: this._fileID, partial: true } : { fileID: this._fileID })
      .then(r => {
        wx.hideLoading();
        const res = (r && r.result) || {};
        if (res.unknown) { this.setData({ applying: false }); return; }   // 2026-09-27 74：结果未明已由共用层弹三条出路
        if (res.state === 'failed' || (!res.ok && res.applied)) {   // 问906：有写失败——不报成功，卡里写清几张没写进去
          const v = IS.appliedView(res);
          this.setData({ applying: false, applied: v });
          modal({ title: '没能核销完整', content: res.msg || '有采购单写入失败，请重传同一个压缩包再核销一次。', showCancel: false });
          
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
          
        }
      })
      .catch(err => {
        wx.hideLoading();
        this.setData({ applying: false });
        modal({ title: '核销失败', content: String((err && (err.errMsg || err.message)) || err), showCancel: false });
      });
  },

  toggleRows() { this.setData({ showRows: !this.data.showRows }); }
});
