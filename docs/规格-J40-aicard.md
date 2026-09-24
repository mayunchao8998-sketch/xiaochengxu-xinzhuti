# 规格 · J40 ai-card 剩两小项（2026-09-19）

`ai-card` 组件（`components/ai-card/`）用在 prices「价格走势预判」、report「经营研判」、profit「定价参考」三处。

## 一、长标题 nowrap 截断

**先纠一个前提**：`ai-card` 的 `.aic-t` 现在**没有 nowrap**（`components/ai-card/index.wxss:8` 只有字号/字重/色）。J40 当初提的"nowrap 截断"——**在现在的组件版本里不成立了**，标题会自然换行。

三处实际标题都短（「价格走势预判」「经营研判」「定价参考」，≤6 字），**不会触发任何问题**。

**但组件要防未来**：`.aic-hd` 是 `display:flex; justify-content:space-between`，标题 `.aic-t` 和右侧 `tag`（「AI 研判」胶囊）在一行。**如果哪天标题变长**，flex 会挤压——tag 不该被压变形，标题该让位。

**规格（加固，不是修 bug）：**
```css
.aic-t{ flex:1; min-width:0; margin-right:16rpx;
        overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }  /* 长了才截，短的不受影响 */
.aic-hd .tag, .aic-hd .aic-tag{ flex-shrink:0; }   /* tag 不被压 */
```
判据：标题短时和现在完全一样；标题长时截断标题、保住 tag——**而不是反过来把「AI 研判」挤没**。

## 二、生成时间的位置

现状（`ai-card/index.wxml:7`）：`.aic-ft` 在卡片**底部**，「AI 研判，需人工确认 · 9 月 18 日 06:00」——note 和 date 挤在一行。

J40 原意：生成时间该在**标题下方**（让人一进卡就知道数据是什么时候的），而不是读到底才看到。

**规格：**
- 生成时间挪到 `.aic-hd` 下、`.aic-bd` 上，单独一行 `.aic-gen`：「9 月 18 日 06:00 生成」（22rpx `var(--gray)`）；
- 早于今天 06:00 的加「（非今日）」灰字提醒——数据隔夜了要让人知道（照 J40 原文）；
- 底部 `.aic-ft` 只留「AI 建议，需人工确认」（用户定的固定尾注，不动）。

排布：
```
┌ 经营研判            [AI 研判] ┐   ← 标题 + tag
│ 9 月 18 日 06:00 生成          │   ← 新 .aic-gen
│ ……正文……                    │
│ AI 建议，需人工确认            │   ← .aic-ft 保留
└──────────────────────────────┘
```

## 三、落地提醒
改的是 `ai-card` 组件本身，三处引用一起生效。`date` 字段已有（`prices` 传 `ai.gen` 等），把它从 `.aic-ft` 挪到 `.aic-gen` 即可，不用改页面。
