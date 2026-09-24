// 待办来源条（2026-09-19）：两型，同视觉。样式与出口在这，数据/筛选在页面 js（代码线）。
//   mode='filter'（默认）：有一列单据、能定位——「来自待办 · N 笔」+「看全部 ›」，吸顶（看全部是唯一退路，不能被滚走）。
//   mode='note'：工具页没有"全部"可看（saleinvoice/settle/invoice 进去就是上传核对）——只说明来源「来自待办 · {label}」，
//     无出口、不吸顶（没有退路要留，随内容滚走即可，既不占顶又不用逼用户点「知道了」）。
Component({
  properties: {
    mode: { type: String, value: 'filter' },
    n: { type: Number, value: 0 },       // filter 型：来自待办的笔数
    label: { type: String, value: '' }   // note 型：直接带待办卡原话（如「已结算，销项发票还没开 · 3 笔」）
  },
  methods: {
    onAll() { this.triggerEvent('all'); }   // 仅 filter 型：撤筛选 + 清 focus
  }
});
