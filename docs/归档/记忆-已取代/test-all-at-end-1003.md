---
name: test-all-at-end-1003
description: 10-03 用户令：检查和测试不逐件做，全部做完后统一跑、统一测（覆盖逐件两道核、审查员及时派）
metadata:
  type: feedback
---
10-03 用户原话：「检查，测试，不要一项完了就测一项，都做完以后统一跑统一测。」

**Why：** 逐件核、逐件派审查员、逐件跑测试拖慢进度、耗额度；任务书已定稿（[[task-book-final-1003]]），用户要一口气做完。
**How to apply：** 代码每件照常提交并写好对应演练（交付物），但审核不再逐件快照重跑、不逐件派审查员；代码也不逐件跑大范围回归。定稿全部做完后，审核一次性：对照任务书逐条核、派口径/隔离审查员看全量 diff、快照跑全量 runall、preflight、镜像；红的统一返修再统一跑。取代 [[every-result-double-checked]]、[[dispatch-reviewers-promptly]] 的逐件做法；两道核本身仍要，只是挪到最后一次做。
