---
name: no-push-github
description: 本机提交不推 GitHub（09-25 用户原话「不要推 github」）
metadata:
  node_type: memory
  type: feedback
  originSessionId: 0ad0a237-0777-4317-9a64-d89991a7b875
  modified: 2026-09-25T14:41:14.068Z
---

本机 local-20260925 等分支的提交只留本机，不 push 到 origin（mayunchao8998-sketch/xiaochengxu-xinzhuti），也不让代码/设计会话推。

**Why:** 09-25 云会话全关转本机后，用户明说「不要推 github」。
**How to apply:** 派活时写明只本机 commit；要推必须用户再说。云分支只 fetch 读，见 [[review-session-is-sole-gate]]。

09-25 用户又说「把所有要推 github 的全部停了」：已把本仓库 origin 的 push 地址改成 `no-push:用户09-25停推github`，并去掉了 local-20260925 的上游；代码、设计两个会话都确认没推过。要恢复推送，必须用户明说。

09-27 用户指着应用里「Create PR」那条栏说「永久关闭」：审核已 `git remote remove origin`（删前核过：云分支没有本机缺的提交）。现在仓库没有远端，不 fetch、不推、不开 PR。原地址 https://github.com/mayunchao8998-sketch/xiaochengxu-xinzhuti.git ，恢复要用户明说，谁都不许自己加回。
