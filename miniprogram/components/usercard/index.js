// 工牌卡 + 面板（2026-09-23 待办 1.11 / 1.12，规格-我的页用户卡与业务工具 §二～§四、G8）。
// 「我的」页顶（内部岗）和「我的计划」页顶（客户）共用这一份——样式只一份，两边不各长各的。
// 接口：name 姓名、roleText 岗位胶囊（运维预览写「库管 · 预览中」）、org 单位 / 公司（空就不出那一行，最多两行）、
//       phone 本人手机号（已打码）、title 面板标题（「本月经手」/「我的计划」）、stats [{ k: 标签（单位写进标签）, v: 数 }]。
//       stats 为空 / null → 三格整块不出（取不到数不显示 0，规矩 15）。面板底部用 slot="foot"（资料状态、员工管理）。
//       点卡身 → bind:tapcard（宿主去账号资料）。
// 三格防贴（G2 补，审核核图）：任一格数字字符数（含千分位逗号、小数点）≥ 8 → 三格一起降一档（.tight）。
Component({
  options: { multipleSlots: true },
  properties: {
    name: { type: String, value: '' },
    roleText: { type: String, value: '' },
    org: { type: String, value: '' },
    phone: { type: String, value: '' },
    title: { type: String, value: '' },
    stats: { type: Array, value: [] }
  },
  data: { tight: false, initial: '', lite: false },
  lifetimes: {
    // V2：降级帧（低端机 / Android 恒 .lite）——纯色深灰，无模糊无光
    attached() {
      this.setData({ lite: require('../../utils/lite.js').lite() });
    }
  },
  observers: {
    stats(v) { this.setData({ tight: (v || []).some(function (x) { return String((x && x.v) == null ? '' : x.v).length >= 8; }) }); },
    name(v) { this.setData({ initial: String(v || '').slice(0, 1) }); }
  },
  methods: {
    onCard() { this.triggerEvent('tapcard'); }
  }
});
