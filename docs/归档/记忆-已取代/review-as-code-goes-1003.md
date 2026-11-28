---
name: review-as-code-goes-1003
description: 10-03 14:40 用户令：审查员现在就派，代码干活审核负责随做随复核——取代「全部做完统一测」
metadata:
  node_type: memory
  type: feedback
  originSessionId: 34d632a4-557b-4ed5-bb0c-f8606fa3b22a
  modified: 2026-10-03T06:47:22.788Z
---

10-03 14:40 用户原话：「那就派出去，代码干活儿你负责复核检查」。

**Why:** 用户问清审查员归审核会话后，不愿再攒到最后；要求代码边做、审核边核。
**How to apply:** 代码每交一件，审核自己复核（读 diff、跑定向演练），同时派口径、隔离两审查员（限 diff＋点名处，省额度）；不再只登记。取代 [[test-all-at-end-1003]] 和 [[dispatch-reviewers-promptly]] 的「攒到最后」。最终全量 runall、快照仍在打勾前跑。
