---
name: model-allocation-by-task
description: 10-02 用户令「fable 全线停用」——任何会话、子代理都不许用 Fable；Opus 做钱账/路由/权限，Sonnet 做审查/样式迁移/日常，Haiku 做机械查找
metadata:
  node_type: memory
  type: feedback
  originSessionId: 34d632a4-557b-4ed5-bb0c-f8606fa3b22a
  modified: 2026-10-02T12:16:50.107Z
---

**10-02 20:35 用户原话：「fable 全线停用」。**会话模型不切 Fable，派 Agent 也不传 model=fable，「Fable 独立额度」这个池子不再列入方案。原因用户没说。我的理解是用户不想再用这个池子，不是一时的。

**现行分配：**
- 钱账核心（FIFO、预付、金额、分页）、中央路由、权限、AI → Opus 5.5
- 重审计（FIFO 独立重审、最终全量重审）→ 审核用 Opus 5.5 做
- 口径/隔离审查员（只看 diff + 点名处）、页面样式迁移、跑演练、设计出规格 → Sonnet 5.5
- grep 调用点、镜像哈希、覆盖清单导出 → Haiku 4.5

**How to apply:** 每周开工前读一次 get_usage，按 docs/新版改版-任务书研读与分板块-20261002.md 4.5 的做法给每块设上限，每天 20:00 对账。全模型池到 65% 时，主链以外的活停派（沿用 [[save-weekly-quota]]）。.claude/agents frontmatter 里的模型属于配置，要改须用户本人说。

**10-09 用户定「用第一个」：API 额度做后备算力。**订阅额度仍是主力。订阅撞 429 或周额度到 90% 时，才把未完的修件路转到 API 会话。API 会话的启动脚本在 scratchpad/api-claude.sh，密钥由用户本人在终端输入。API 会话规矩：只用 Sonnet 和 Haiku，不用 Opus；同时最多 2 路；不跑全量 runall；花费上限由用户在 console 设。
分配明细见 scratchpad/模型分配-1009.md。

**10-10 重新分配（用户令）**：修复走订阅（钱账/权限/路由/AI 用 Opus，样式动效用 Sonnet）；P 路修复按用户点名走 API Opus；渲染比图、两审走 API Sonnet（两审只读）；机械抽取用 Haiku。订阅 5 小时到 70% 新活转 API Sonnet；周 65% 主链外停派。在跑的不中途换模型。全表见 docs/上线总清单-20261010.md 末节。

**10-10 02:45 用户令（取代上面 10-10 分配）**：除审核本会话用 Opus 5.5 普通外，其余代理全部 Sonnet 5.5 普通（effort medium），在跑的 Opus 也停下换 Sonnet 续做；订阅和 API 按次日 07:00 上线倒排分配（API 封顶约 40 美元，订阅窗口留 06:00 后给审核收尾）。

**10-10 夜用户再次重申「全部改用 sonnet，只有你用 opus 审核」**：终审修复我又给钱账/权限三路派了 Opus，被他纠正，停掉重派。这条是长期规矩，不是只管 07:00 上线那一晚：派 Agent 一律 model=sonnet，不因「钱账/权限」破例。

10-23 用户查子代理模型，查出 GH 组一、组三、EF 两组跑成了 Opus（派活时没写 model）。以后每次派 Agent 都显式传 model: "sonnet"；被额度打断的代理按原任务换 Sonnet 续做。

**10-24 深夜用户批准一次例外**：上线前最终审，派 Fable 5.1（Agent model: "fable"）。没有 Fable 5.5。只审一次，只读、只报不改。时间在整轮全量跑绿后、交部署清单前。范围三块：权限与隔离、写入闸与钱账（预付、FIFO）、部署清单漏项。其余子代理照旧一律 Sonnet。用户原话：「可以。」

**10-24 深夜续**：用户令「要我订的，问 fable」（拍板项派 Fable 裁）和「再看看需要 fable 查的重点是否有遗漏，包括操作逻辑、用户体感」——第二轮 Fable 补查已派（操作逻辑按 Codex 原文、本版五优先、按岗位体感）。Fable 只读只报；其余子代理仍一律 Sonnet。

**10-24 用户令「各代理模型情况复查」**：按 tasks/*.output 的 requestedModel 实核。在跑的 Fable×2（第三轮补查、裁 CX-05/17）、Sonnet×1 合规。翻出旧账：10-12 Fable 审查员 1 个、10-18 Opus 预览核查 5 个、10-19 Opus 2 个（另 Haiku 1 个），此前未报，已如实报。核法：`grep -o '"requestedModel":"claude-[a-z]*' 文件 | sort -u`，不看派活参数看实际。

**10-24 用户令「fable 只做裁定，除非我通知你让 fable」**：Fable 只用于拍板裁定；查找、审查、核 diff 一律不派 Fable，除非用户本人明说让 Fable 做某件事（如「让 fable 自己看看还需要查什么」那次）。适用现行规矩（如冻结名单）就能定的，审核自己定，不当拍板项送 Fable。

**10-31 用户令「确保按照既定方案模型执行」**：查出代码、作图、AI 系三个 code 会话都默认跑在 Opus 5.5 上，已用 set_session_model 切到 Sonnet 5.5，先打断当前轮让切换生效。以后每开一个新会话，先 get_session 核 model，不对就当场切。用户说「改」后，~/.claude/agents/worker.md 的 model 已从 opus 改成 sonnet。
