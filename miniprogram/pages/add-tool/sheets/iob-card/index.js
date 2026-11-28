// 问600／问1299-06：结算页（三本账各记各的）「出入库单」一组——最近两批，每批三格数（入库（吨）、出库（吨）、金额（万元））＋两个下载钮。
//   放 add-tool 分包做结算页的异步组件（照问576 主包瘦身先例），主包只留取数一句。
//   组件自己按当前身份判集采并取 settle ioBatches（物采按本人单位；运维按代办单位，问353；不是集采不发请求）；页面只传 rev（回填后 +1 重取）和 lite。数、权限都以服务端 settle ioBatches／ioExport 为准。
const modal = require('../../../../utils/api.js').modal || (o => wx.showModal(o));   // 同结算页
function f3(n) { const x = Number(n); return isFinite(x) ? x.toFixed(3) : '0.000'; }
// 批名旁的日期：导入那天的「月-日」
function md(ymd) { const m = String(ymd || '').match(/^\d{4}-(\d{2})-(\d{2})$/); return m ? m[1] + '-' + m[2] : ''; }
function view(res) {
  const list = (res && Array.isArray(res.batches) ? res.batches : []).map(b => ({
    id: String(b.id || ''), title: String(b.title || ''), md: md(b.ymd),
    cells: [{ k: '入库（吨）', v: f3(b.inT) }, { k: '出库（吨）', v: f3(b.outT) }, { k: '金额（万元）', v: f3(b.amountWan) }]
  })).filter(b => b.id);
  return { top: list.slice(0, 2), total: list.length };
}
Component({
  options: { addGlobalClass: true },   // 结算页、app.wxss 的玻璃块和数格样式作用到本组件
  properties: { rev: { type: Number, value: 0 }, lite: { type: Boolean, value: false }, bk: { type: String, value: '' } },
  data: { iob: null, unit: '' },
  lifetimes: { attached() { this.load(); this._on = 1; } },
  pageLifetimes: { show() { if (this._on) this.load(); } },
  observers: { rev(v) { if (v) this.load(); }, bk() { if (this._on) { this._ld = 0; this.load(); } } },
  methods: {
    load() {
      let me = null, as = null;
      try { me = require('../../../../utils/user.js').peekMe(); } catch (e) {}
      try { as = require('../../../../utils/proxy.js').get(); } catch (e) {}
      let cur = 'self'; try { cur = require('../../../../utils/curbook.js').get(); } catch (e) {}
      const unit = require('../../../../utils/bookunits.js').ioUnitOf(me, as, cur);   // 问1299-06：三本账都开，当前看哪本取哪本
      if (!unit) { if (this.data.iob) this.setData({ iob: null, unit: '' }); return; }
      if (unit !== this.data.unit && this.data.iob) this.setData({ iob: null });   // 换账立刻清掉上一本的批次
      if (this._ld) return;
      this._ld = 1;
      wx.cloud.callFunction({ name: 'settle', data: { action: 'ioBatches', unit: unit, _fv: 2 } })
        .then(r => { const res = (r && r.result) || {}; this.setData({ iob: res.ok ? view(res) : this.failView(), unit: unit }); })
        .catch(() => this.setData({ iob: this.failView(), unit: unit }))
        .then(() => { this._ld = 0; });
    },
    // 问698-7：取数失败不让整块消失——已有上次的批就留着，没有就显示「暂时取不到」占位（点一下重取）
    failView() { const o = this.data.iob; return o && o.total ? o : { fail: true, top: [], total: 0 }; },
    ioDl(e) {
      const d = (e && e.currentTarget && e.currentTarget.dataset) || {};
      const unit = this.data.unit;
      if (!unit || !d.id || this._busy) return;
      this._busy = true;
      wx.showLoading({ title: '生成中', mask: true });
      wx.cloud.callFunction({ name: 'settle', data: { action: 'ioExport', unit: unit, batchId: d.id, kind: d.k === 'out' ? 'out' : 'in', tpl: 'q907', _fv: 2 } })
        .then(r => {
          const res = (r && r.result) || {};
          if (!res.ok) throw new Error(res.msg || '暂时办不了，请稍后再试');
          return require('../../../../utils/xls.js').openFile(res, 'xlsx');
        })
        .catch(err => { wx.hideLoading(); modal({ title: '导出失败', content: String((err && (err.message || err.errMsg)) || err), showCancel: false }); })
        .then(() => { this._busy = false; });
    }
  }
});
