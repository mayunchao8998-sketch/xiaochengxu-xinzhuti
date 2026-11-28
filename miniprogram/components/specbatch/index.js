// 问805：规格批次半屏。看板「规格结存」点规格行就弹它：这个规格在库每一批的入库日、剩余（吨）、库龄（天），
// 有权看成本的岗位多一列采购价（元/吨），底部只出剩余吨合计。数据由宿主页用 utils/specbatch.js 算好传进来，本组件只画。
Component({
  properties: {
    show: { type: Boolean, value: false },
    title: { type: String, value: '' },
    rows: { type: Array, value: [] },
    total: { type: String, value: '' },
    seeMoney: { type: Boolean, value: false },
    lite: { type: Boolean, value: false }
  },
  methods: {
    onClose() { this.triggerEvent('close'); },
    noop() {}
  }
});
