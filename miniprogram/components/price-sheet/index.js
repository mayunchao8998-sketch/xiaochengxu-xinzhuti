// 问734：补价半屏（待定价的锁货单，提交人或对应业务经理按规格补单价）。
// 只管输入和合计，提交由宿主调 fillPlanPrice；中性玻璃，不加色。
// 接口：show / code / rows（[{ spec, disp, w }]，w 吨数文本）/ busy；事件 submit（detail.prices：{ 规格: 单价 }）、close。
const CENTS = require('../../utils/cents.js');
function money(n) { return Number(n || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
Component({
  properties: {
    show: { type: Boolean, value: false },
    code: { type: String, value: '' },
    rows: { type: Array, value: [] },
    busy: { type: Boolean, value: false },
    lite: { type: Boolean, value: false }
  },
  data: { list: [], sumW: '0.000', sumAmt: '0.00', ready: false, dirty: false },
  observers: {
    show(v) { if (v) this.build(); }
  },
  methods: {
    build() {
      const list = (this.properties.rows || []).map(r => ({ spec: r.spec, disp: r.disp || r.spec, w: r.w, wn: Number(r.w) || 0, price: '' }));
      this.setData({ list: list, dirty: false }, () => this.calc());
    },
    onInput(e) {
      const i = Number(e.currentTarget.dataset.i);
      const v = String((e.detail && e.detail.value) || '').replace(/[^\d.]/g, '');
      this.setData({ ['list[' + i + '].price']: v, dirty: true }, () => this.calc());
    },
    calc() {
      let w = 0, amt = 0, ok = (this.data.list || []).length > 0;
      (this.data.list || []).forEach(r => {
        w += r.wn;
        const q = Number(r.price);
        if (q > 0) { const lc = CENTS.lineCents(r.wn, q); if (lc === null) ok = false; else amt += lc / 100; } else ok = false;
      });
      this.setData({ sumW: w.toFixed(3), sumAmt: ok ? money(amt) : '', ready: ok });
    },
    onSubmit() {
      if (!this.data.ready || this.properties.busy) return;
      const prices = {};
      (this.data.list || []).forEach(r => { prices[r.spec] = Number(r.price); });
      this.triggerEvent('submit', { prices: prices });
    },
    onClose() { this.triggerEvent('close'); },
    noop() {}
  }
});
