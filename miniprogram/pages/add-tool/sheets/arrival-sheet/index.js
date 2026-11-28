// 到货通知单就地导出 · 弹层业务组件（2026-09-20）。
// 内容原样来自 pages/add 上那个弹层（规格 docs/规格-到货通知单就地弹层-20260919.md，一个字不改）。
// **为什么抽**：同一件事原来有两个界面——在 add 页点是弹层，从待办点却被 switchTab 甩到流水页
// 再靠一把本地钥匙帮他把「按日导单」面板展开。"靠辅助机制帮用户找回位置"，说明那条路本来就不该走。
// 依据：微信官方《设计指南》四·统一稳定「在不同的页面尽量使用一致的控件和交互方式」。
// 挂法：宿主一行 <arrival-sheet show can-use from to bind:close bind:done />；身份由宿主传，组件不自查角色。
const { exportXls } = require('../../../../utils/xls.js');
const { today } = require('../../../../utils/fmt.js');

Component({
  options: { addGlobalClass: true },
  properties: {
    show: { type: Boolean, value: false },
    // 这批入库单的日期跨度（马超 2026-09-13 定的口径：带得到就对准这批单，带不到退回今天）。
    // 待办卡点进来时由宿主把 ds.from/ds.to 喂进来；在 add 页手点入口时为空。
    from: { type: String, value: '' },
    to: { type: String, value: '' }
  },
  data: { start: '', end: '', err: '', busy: false },
  observers: {
    show(v) {
      if (!v) return;
      const t = today();
      // 每次打开都按当前 from/to 重算，不带上次残留（同 saleinvoice-sheet 的 reset 口径）
      this.setData({ start: this.data.from || this.data.to || t, end: this.data.to || this.data.from || t, err: '', busy: false });
    }
  },
  methods: {
    onSheetClose() { if (this.data.busy) return; this.triggerEvent('close'); },
    onStart(e) {
      const v = e.detail.value;
      // 开始晚于结束时把结束一并顺到开始，避免空区间（同流水页 onDocStart）
      const end = (this.data.end && v > this.data.end) ? v : this.data.end;
      this.setData({ start: v, end: end, err: '' });
    },
    onEnd(e) {
      const v = e.detail.value;
      if (this.data.start && v < this.data.start) { this.setData({ err: '结束日期不能早于开始日期' }); return; }
      this.setData({ end: v, err: '' });
    },
    doExport() {
      if (this.data.busy) return;
      const { start, end } = this.data;
      if (!start || !end) { this.setData({ err: '请选择日期区间' }); return; }
      if (end < start) { this.setData({ err: '结束日期不能早于开始日期' }); return; }
      this.setData({ busy: true, err: '' });
      // 服务端与流水页那条路同一个调用（export 云函数 type=arrival），一个字不改
      exportXls({ type: 'arrival', start: start, end: end })
        .catch(() => {})                       // 失败提示 xls.js 里已弹，这里只负责收尾
        .then(() => {
          this.setData({ busy: false });
          this.triggerEvent('done');           // 宿主据此刷新待办；关不关弹层由宿主定
        });
    }
  }
});
