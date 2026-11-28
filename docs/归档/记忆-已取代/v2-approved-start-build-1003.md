---
name: v2-approved-start-build-1003
description: 10-03 用户：V2 预览「其他的没问题」→ 着手落地；以后只发有问题/改过的预览，没问题的不发
metadata:
  node_type: memory
  type: feedback
  originSessionId: 34d632a4-557b-4ed5-bb0c-f8606fa3b22a
  modified: 2026-10-02T17:09:40.770Z
---

10-03 凌晨，用户看完 V2 全套预览（含胶囊新高光）后，只指出了 01 斜章文案错、01/02/05 深色顶块圆角外露方框两处问题。原话：「其他的没问题，以后发预览，没问题的就不要发了。还有，没问题的就着手开始做」。

**Why：** 用户嫌整套重发、重复看太费时间；看过没问题的就该进入落地，不要再等。

**How to apply：**
- 以后发预览：只发用户指出过问题、后来改过的那几张（最好裁出改动处），没变的、没问题的不重发。
- V2 01～09、11、12、14A＋坞、16A、17 胶囊视为用户通过，派代码按定稿图落地（严格照图，见 [[strict-follow-approved-preview]]）。01、02、05 用 01:06 修过方角和章的版本。
- 核图要对线上 wxml 的文案和 wx:if，不只看样式（10-03 斜章「待审批」就是漏了这一步）；深色块用 scratchpad/sqscan_keep.js 无界面 Chrome 扫方角。

关联：[[v2-single-preview-gate]]、[[previews-go-through-review]]
