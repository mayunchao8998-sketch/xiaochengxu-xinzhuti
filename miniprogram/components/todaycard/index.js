// 2026-10-05 甲-2 D09：「今天要处理」卡（定稿 各岗首屏化.png / settle跨岗一致.png）。只画，不取数：
// cells [{label, n}]（页面按 utils/todaycard.js 算好，n>0 才进来）；row {title, sub, tag}（可空）。
// 没有格 → 整句「今天没有要处理的事」（问835）。点格 bind:cell（detail.i），点行 bind:row。
Component({
  properties: {
    greet: { type: String, value: '' },   // 问112-L01：问候句（只说人，数字留在数格）；有它时数格改左对齐、无竖线，无分段时整块不套玻璃
    tight: { type: Boolean, value: false },   // 问841：下面紧跟智能体一格，招呼语与它只隔 32rpx
    quiet: { type: Boolean, value: false },   // 问841：本期尚无业务的一句话已在下方，数格区不再重复说「今天没有要处理的事」
    card: { type: Boolean, value: false },   // 问1004-69：领导审批页、业务经理计划页——整块一张液态玻璃面，数格 3 列换行，账本小圆点、亏损红圈
    cells: { type: Array, value: [], observer: 'build' },
    row: { type: Object, value: null },
    seg: { type: Array, value: [] }, on: { type: Number, value: 0 }, ok: { type: Boolean, value: true }   // 10-06 wfk：库管出入库——卡内分段替标题（定稿 送用户-库管出入库A）；ok=false 只画分段
  },
  data: { cs: [] },
  methods: {
    // 问1004-69：格名「需用计划（集采）」拆成主名＋账本小圆点；待批金额各成一格（标签＋（万元）、数字 3 位），紧跟在需用计划之后；亏损待放行带红圈
    build(cells) {
      const list = [], amts = []; let last = -1;
      (Array.isArray(cells) ? cells : []).forEach(function (c, i) {
        const m = /^(.*?)（(集采|本部)）$/.exec(String(c.label || ''));
        const main = m ? m[1] : String(c.label || ''), unit = m ? m[2] : '';
        list.push({ i: i, main: main, unit: unit, ucls: unit === '集采' ? 'jc' : (unit ? 'bb' : ''), n: c.n, bad: !!c.bad, ring: /^亏损/.test(main) });
        if (c.amt) { amts.push({ i: i, main: unit + '待批金额', sub: '（万元）', n: c.amt, unit: '', ucls: '', amtCell: true }); last = list.length - 1; }
      });
      if (amts.length) Array.prototype.splice.apply(list, [last + 1, 0].concat(amts));
      list.forEach(function (x, k) { x.d = (k * 100) + 'ms'; });   // 逐格升起的延时
      this.setData({ cs: list });
    },
    onCell(e) { this.triggerEvent('cell', { i: Number(e.currentTarget.dataset.i) }); },
    onSeg(e) { const i = Number(e.currentTarget.dataset.i); if (i !== this.data.on) this.triggerEvent('seg', { i: i }); },
    onRow() { this.triggerEvent('row', {}); }
  }
});
