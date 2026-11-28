---
name: dispatch-reviewers-promptly
description: 审查员必须及时派——代码每落一件就派，不攒到整批报审核再派
metadata:
  node_type: memory
  type: feedback
  originSessionId: 0ad0a237-0777-4317-9a64-d89991a7b875
  modified: 2026-09-25T14:53:09.875Z
---

口径审核员、隔离审查员要及时派：代码报一件做完（哪怕还没 commit、还没报整节），就拿当时的树做独立快照，马上派两个审查员核这一件，不等攒齐一批。

**Why:** 09-25 我以为「口径审核员云上核过 7a10288、等第七节再派」，只派了隔离审查员，用户说「审核员必须及时派，记住」。
**How to apply:** 收到代码「X 做完」→ 当轮就派；两个审查员各用一份快照；觉得重复也派，别自己判断省掉。配合 [[every-result-double-checked]]、[[no-concurrent-runall]]。
