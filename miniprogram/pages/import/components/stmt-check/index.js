// 2026-10-31 问162-03（问205-17/18，预览 162-03a/03b）：对方对账单逐行对。
// 本件只展示 stmtRecon 回包，不算数、不猜数、不调模型；「记入差异」只记录（stmtLog），不进待办、不改任何单据。
// 宿主：pages/import，识别出 kind==='stmt' 之后。
const f3 = function (v) { const n = Number(v); if (v === '' || v === null || v === undefined || isNaN(n)) return '—'; return (n < 0 ? '−' : '') + Math.abs(n).toFixed(3); };
const yuan = function (v) { const n = Number(v); if (v === '' || v === null || v === undefined || isNaN(n)) return '—'; return (n < 0 ? '−' : '') + Math.abs(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); };
// 问1004-36：看板切到集采／本部时，三个动作都带 book，服务端按那本账收窄；选自营不带
function callSettle(data) {
  const bk = require('../../../../utils/curbook.js').get();
  return wx.cloud.callFunction({ name: 'settle', data: Object.assign({}, data, bk !== 'self' ? { book: bk } : {}, { _fv: 2 }) }).then(function (r) {
    const res = (r && r.result) || {};
    if (!res.ok) return Promise.reject(new Error(res.msg || '操作失败'));
    return res;
  });
}
Component({
  properties: {
    fid: { type: String, value: '' },
    fileName: { type: String, value: '' },
    peek: { type: Object, value: null },
    lite: { type: Boolean, value: false }
  },
  data: { bk: 'self', inBook: false, busy: false, err: '', res: null, head: [], rows: [], groups: [], shOn: false, shLogged: false, sh: null, logged: false, logBusy: false, outBusy: false },
  observers: {
    fid: function () { this.setData({ res: null, rows: [], groups: [], head: [], err: '', logged: false, shOn: false, shLogged: false }); }
  },
  lifetimes: {
    attached: function () {
      // 问1300-12：对账核对只跟看板当前账，不另给分段（换账只在看板切）
      const cb = require('../../../../utils/curbook.js');
      this.setData({ bk: cb.get(), inBook: cb.get() !== 'self' });
    }
  },
  methods: {
    run() {
      if (this.data.busy || !this.properties.fid) return;
      this.setData({ busy: true, err: '', inBook: require('../../../../utils/curbook.js').get() !== 'self' });
      callSettle({ action: 'stmtRecon', fileID: this.properties.fid, name: this.properties.fileName }).then((r) => {
        const pc = !!r.priceCol, see = !!r.seePrice;
        const rows = (r.rows || []).map(function (x, i) {
          return { i: i, key: x.key, status: x.status, tag: x.tag, date: String(x.date || '').slice(5), truck: x.truck, spec: x.spec, stmtT: x.status === 'less' ? '—' : f3(x.stmtT), sysT: x.status === 'more' ? '—' : f3(x.sysT), diffT: x.status === 'ok' ? '' : f3(x.diffT),
            diffP: see ? (pc && x.diffP !== undefined && x.diffP !== null ? yuan(x.diffP) : '—') : '', order: (x.prov && x.prov.order) || '', bad: x.status === 'ton' || x.status === 'price', warn: x.status === 'more' || x.status === 'less', ok: x.status === 'ok' };
        });
        // 按出库单分组（对方多的行没有出库单，归「无出库单」）；组内顺序照回包，不在前端算数
        const groups = [], idx = {};
        rows.forEach(function (x) {
          const g = x.order || '无出库单';
          if (idx[g] === undefined) { idx[g] = groups.length; groups.push({ order: g, rows: [] }); }
          groups[idx[g]].rows.push(x);
        });
        this.setData({ busy: false, res: r, head: r.cells || [], rows: rows, groups: groups, logged: false });
      }).catch((e) => { this.setData({ busy: false, err: String((e && e.message) || e).slice(0, 80) }); });
    },
    openRow(e) {
      const r = this.data.rows[Number(e.currentTarget.dataset.i)], raw = (this.data.res && this.data.res.rows[Number(e.currentTarget.dataset.i)]) || {};
      if (!r) return;
      const p = raw.prov || {};
      this.setData({ shOn: true, shLogged: false, sh: { key: r.key, truck: r.truck, no: p.order || '无出库单', showP: !!(this.data.res && this.data.res.seePrice), title: (r.truck || '—') + '　' + (p.order || '无出库单'), tag: r.tag, order: p.order || '—', billNo: p.billNo || '—', billDate: p.billDate || '—', line: p.line ? ('第 ' + p.line + ' 行') : '—',
        stmtT: r.stmtT, sysT: r.sysT, diffT: r.diffT || '—', diffP: r.diffP, label: raw.label || '' } });
    },
    closeSh() { this.setData({ shOn: false }); },
    // 半屏里的「记入差异」：只记这一行（服务端按 key 现算后记录），不进待办、不改单据
    logOne() {
      if (this.data.inBook || this.data.logBusy || this.data.shLogged || !this.data.sh) return;
      this.setData({ logBusy: true });
      callSettle({ action: 'stmtLog', fileID: this.properties.fid, name: this.properties.fileName, customer: (this.data.res || {}).party, ids: [this.data.sh.key] }).then((r) => {
        this.setData({ logBusy: false, shLogged: true });
        wx.showToast({ title: r.n ? ('已记入 ' + r.n + ' 行') : '已记过', icon: 'none' });
      }).catch((e) => { this.setData({ logBusy: false }); wx.showToast({ title: String((e && e.message) || '没记上').slice(0, 20), icon: 'none' }); });
    },
    // 记入差异：只把服务端现算出的差异行记下来，一致的行不记
    logDiff() {
      if (this.data.inBook || this.data.logBusy || this.data.logged) return;
      this.setData({ logBusy: true });
      const ids = this.data.rows.map(function (x) { return x.key; });
      callSettle({ action: 'stmtLog', fileID: this.properties.fid, name: this.properties.fileName, customer: (this.data.res || {}).party, ids: ids }).then((r) => {
        this.setData({ logBusy: false, logged: true });
        wx.showToast({ title: r.n ? ('已记入 ' + r.n + ' 行') : '已记过', icon: 'none' });
      }).catch((e) => { this.setData({ logBusy: false }); wx.showToast({ title: String((e && e.message) || '没记上').slice(0, 20), icon: 'none' }); });
    },
    exportDiff() {
      if (this.data.outBusy) return;
      this.setData({ outBusy: true });
      wx.showLoading({ title: '生成中', mask: true });
      callSettle({ action: 'stmtExport', fileID: this.properties.fid, name: this.properties.fileName, customer: (this.data.res || {}).party }).then((r) => {
        return require('../../../../utils/xls.js').openFile(r, 'xlsx');
      }).catch((e) => { wx.showToast({ title: String((e && (e.message || e.errMsg)) || '没导出来').slice(0, 20), icon: 'none' }); })
        .then(() => { wx.hideLoading(); this.setData({ outBusy: false }); });
    }
  }
});
