---
name: wenxi-only-photo-and-qty
description: 10-03 用户定：闻喜库不管寄存货还是自营出入库，功能只有一个——收任务、拍四张单据、填数量，现有操作逻辑不动
metadata:
  node_type: memory
  type: feedback
  originSessionId: 34d632a4-557b-4ed5-bb0c-f8606fa3b22a
  modified: 2026-10-02T17:49:39.129Z
---

用户 10-03 原话：「闻喜库不管公司内部寄存还是我们正常出入库，你记住它的功能只有一个，收到任务，拍照四个单据，填数量。就是现有的操作逻辑不动。」

**Why:** 寄存货改造和 V2 换材质都碰到闻喜库，用户怕又给闻喜库加流程、加字段、加分支。

**How to apply:**
- 核任何涉及闻喜库（wxtask）的预览、规格、代码时，只认三件事：收任务、拍四张单据（盖章提货单、盖章出库单、车头、车尾）、填数量。
- 新增步骤、新增字段、新增页签、按寄存或自营分叉，一律退。
- 页签照现有：待上传 / 已完成 / 库存。
- 寄存货在闻喜库只是一张普通提货任务，最多带现有的任务标识。
- 现有的「异常说明」选填栏（wxtask:147，客户存货任务才有）属于现有逻辑，原样保留，不扩不删。
- 闻喜库不加 AI。

相关：[[wenxi-no-ai]]、[[wenxi-is-exception-not-template]]、[[cust-stock-to-internal-consign]]。
