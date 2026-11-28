// 2026-11-08 问774b（问769／774 审批页）：盈亏对照逐批明细 ＋ 本单毛利／压库利息逐批算式半屏 ＋ 出库批次方案（两案并排／两案都亏损）。
// 只排版：数全部来自服务端 plan.pick／plan.decision（utils/pickview.js 做千分位），这里不算数、不出均价。
// 选用哪案：点方案卡，抛 choose 给宿主页，批准时随 reviewPlan 带上（只有能批的人 canPick 才可点）。
const PV = require('../../../utils/pickview.js');
Component({
  properties: {
    pick: { type: Object, value: null },
    decision: { type: Object, value: null },
    names: { type: Object, value: {} },
    canPick: { type: Boolean, value: false },
    chosen: { type: String, value: '' },
    lite: { type: Boolean, value: false }
  },
  data: { vm: { ok: false, cells: [], specs: [], plans: [], sheets: {} }, folded: {}, sheetKey: '', sheetOn: false, sheetD: null },
  observers: {
    'pick, decision, names, chosen': function (pick, decision, names, chosen) {
      const d = Object.assign({}, decision || {});
      if (chosen && !(decision && decision.chosen)) d.chosen = chosen;
      this.setData({ vm: PV.buildBoard(pick, d, names) });
    }
  },
  methods: {
    onFold: function (e) {
      const i = Number(e.currentTarget.dataset.i), vm = this.data.vm, k = 'vm.specs[' + i + '].open';
      if (!vm.specs[i]) return;
      this.setData({ [k]: !vm.specs[i].open });
    },
    onCell: function (e) {
      const k = String(e.currentTarget.dataset.k || ''), sh = this.data.vm.sheets[k];
      if (!sh) return;
      this.setData({ sheetKey: k, sheetD: sh, sheetOn: true });
    },
    onSheetClose: function () { this.setData({ sheetOn: false }); },
    onChoose: function (e) {
      if (!this.data.canPick) return;
      const k = String(e.currentTarget.dataset.k || '');
      if (k === 'profit' || k === 'breakeven') this.triggerEvent('choose', { chosen: k });
    }
  }
});
