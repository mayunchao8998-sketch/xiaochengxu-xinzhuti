// -*- coding: utf-8 -*-
// 问108-P 2：讲解半屏共用组件（中性玻璃半屏壳＋大数字＋等式条＋一句话／图形条／出处）。
// 数据由页面算好传入，组件只渲染；没传的部分不出，不写任何说明性提示语。
Component({
  properties: {
    show: { type: Boolean, value: false },
    title: { type: String, value: '' },
    val: { type: String, value: '' },
    unit: { type: String, value: '' },
    neg: { type: Boolean, value: false },
    ws: { type: String, value: '' },
    bar: { type: Object, value: null },
    src: { type: String, value: '' },
    tbl: { type: Object, value: null },   // 明细表：{ heads:[列名], rows:[[格]], foot:[格] }，首列靠左、其余靠右列对齐
    ranks: { type: Array, value: [] },    // 排名条：[{ k, neg, segs:[{lab,v,pct}] }]
    lite: { type: Boolean, value: false }
  },
  methods: {
    onClose() { this.triggerEvent('close'); }
  }
});
