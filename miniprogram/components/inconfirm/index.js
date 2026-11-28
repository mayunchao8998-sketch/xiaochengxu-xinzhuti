// 问1015／问1027 入库提交前确认：单位大块＋规格｜吨数格＋两键。放在宿主的半屏（sheet）里，各入口共用。
// 宿主传 unit（单位名）、rows（[{ spec, tons }]，tons 已是 3 位字符串）、busy；收 back（返回修改）、ok（确认入库）。
Component({
  options: { addGlobalClass: true },
  properties: {
    kind: { type: String, value: 'in' },
    unit: { type: String, value: '' },
    rows: { type: Array, value: [] },
    busy: { type: Boolean, value: false },
    lite: { type: Boolean, value: false }
  },
  methods: {
    onBack() { this.triggerEvent('back'); },
    onOk() { if (this.data.busy) return; this.triggerEvent('ok'); }
  }
});
