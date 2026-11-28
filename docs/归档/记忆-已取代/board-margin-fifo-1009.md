---
name: board-margin-fifo-1009
description: 10-09 用户定看板毛利统一 FIFO（与报告/日报/AI/周报同源），库存均价仍逐笔移动加权
metadata:
  node_type: memory
  type: project
  originSessionId: 34d632a4-557b-4ed5-bb0c-f8606fa3b22a
  modified: 2026-10-11T03:36:54.664Z
---

10-09 夜用户原话「统一 FIFO」：看板本月毛利/出库成本改为与报告、日报、AI、周报同一 FIFO 结转（fifoWin.cogs），不动看板布局。库存均价/在库货值仍按用户已授权的逐笔移动加权（movingPool）。

**10-11 用户终定（选项 1）：库存也要 FIFO。** 经过：他先说「领导的库存和周报严格按照 FIFO」，我翻出 10-02 Codex 任务书「只改盈亏项」误报成「原定分两半」，他追问「你确定是领导定的吧」，我查到 09-29 他本人原话是「在库成本改先进先出，全小程序含 AI」，10-02 的收窄找不到他的原话；他选 1。在库货值、库存均价（看板/周报/库存页/日报/导出/AI）全改 FIFO 剩余层；fundUsed 额度占用仍是累计采购额（08-28 硬口径，未改）。教训：Codex 或我文档里的「已由用户确定」不等于他的原话，报「原定」前先找原话。

**Why:** Codex 20261009-0001 指出看板用期末价/移动加权与 FIFO 报告不一致，建议统一 FIFO，用户采纳。
**How to apply:** d751 G1 应变为一致项；版本元数据仍区分盈亏 FIFO 与库存计价版本。关联 [[board-first-screen-frozen]] [[leader-weekly-report-redo]]
