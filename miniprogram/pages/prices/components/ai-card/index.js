// AI 结果卡（② 内容卡片）：预先算好的结果才用它，读不到就 status="off" 整块不渲染。
// 用法：<ai-card title="价格走势预判" tag="AI 研判" status="{{x ? 'ready' : 'off'}}" date="{{genAt}}">…内容…</ai-card>
Component({
  options: { multipleSlots: true },
  externalClasses: ['ext-class'],   // 所在页卡片尺寸不同时由页面覆盖（prices）
  properties: {
    title: { type: String, value: '' },
    tag: { type: String, value: 'AI 建议' },
    status: { type: String, value: 'ready' },   // ready | off
    date: { type: String, value: '' },          // 「9 月 17 日 06:00 生成」
    note: { type: String, value: 'AI 建议，需人工确认' },
    lite: { type: Boolean, value: false },   // 10-04 待办 T07：降级帧实色（profit 传入）
    stale: { type: Boolean, value: false }   // true → date 后加「（非今日）」；缺声明则组件内永远 undefined
  }
});
