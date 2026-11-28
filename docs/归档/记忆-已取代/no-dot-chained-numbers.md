---
name: no-dot-chained-numbers
description: 两个以上的数不许用「·」串成一句；10-03 用户定 18 批次明细的数格样式为全站标准
metadata:
  node_type: memory
  type: feedback
  originSessionId: 34d632a4-557b-4ed5-bb0c-f8606fa3b22a
  modified: 2026-10-02T17:34:45.444Z
---

10-03 用户截 18 周报批次行「09-15→09-29 · 进价 4,700 · 售价 4,840 · 毛利 +140」，原话「这些细节的地方，很乱。没有设计感」，又令「检查其他地方有没有这种情况」；看了重排版后说「可以其他的也照这个改」。

标准样式（预览 docs/设计/逐页规格-20261002/预览/18-批次明细-单帧.png）：头部左主信息、右大号主数；单号等次要信息降小字；数值分固定列，小标签在上、等宽数字在下，列线上下对齐；附加涨跌做玻璃小胶囊。

**Why:** 点号串数长短不一、无层级，用户认为没有设计感。

**How to apply:** 核任何预览/代码时，见到一段里「·」串两个以上带数字的字段就退；排查清单在审核 scratchpad dotscan.txt（预览 14/06/08/05，线上约 50 处 A 数量串/B 对象·日期·吨/C 汇总串/D 标题带数）。闻喜库 wxtask 不动（[[wenxi-is-exception-not-template]]）。相关 [[no-explanatory-hints]]。
