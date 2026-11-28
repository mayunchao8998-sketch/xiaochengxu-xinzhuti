// 问1015／问1027 入库「单位」分段按钮：2～3 项整行分段；只有 1 项（集采分公司人员）只显示文字，不画选中的整行按钮。
// 宿主传 items（[{ i, label }]）、idx（选中项在 owners 里的下标）、lite；收 pick（detail.i）。
Component({
  options: { addGlobalClass: true },
  properties: {
    items: { type: Array, value: [] },
    idx: { type: Number, value: 0 },
    lite: { type: Boolean, value: false }
  },
  methods: {
    onTap(e) { this.triggerEvent('pick', { i: Number(e.currentTarget.dataset.i) || 0 }); }
  }
});
