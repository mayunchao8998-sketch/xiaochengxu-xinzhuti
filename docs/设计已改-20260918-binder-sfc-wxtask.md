# 设计会话 9-18 直接改动同步单（binder / sfc / wxtask）

**性质：已经改进代码了，这份是同步，不是待办。** 请「小程序」会话核对、纳入你们的改动记录；审核会话据此判定。

## 为什么是设计会话动的手
2026-09-18 用户在设计会话里当面说「你自己改」，我据此直接改了下面这些。同一天稍后用户又说「不改代码」，分工恢复原样——**这批是一次性例外，此后设计会话仍然只出清单、不碰代码**。`.claude/skills/设计/SKILL.md` 第 0 节不改，仍然有效。

## 改动文件全量清单（非 git 仓库，这是唯一凭据）

| 文件 | 改了什么 |
|---|---|
| `miniprogram/pages/binder/index.json` | 加 `"enablePullDownRefresh": true` |
| `miniprogram/pages/binder/index.wxml` | 5 处，见下表 B1 / B2 / B3 / B4 / B5 |
| `miniprogram/pages/binder/index.wxss` | 加 `.hn.bad`、`.errcard:active` / `.golink:active`；回形针尺寸 |
| `miniprogram/pages/binder/index.js` | 出错文案；`goSfc` 传 `?ym=` |
| `miniprogram/pages/sfc/index.wxml` | 头卡加 `.clip`、`.card` → `.card arch`；3 处文案 |
| `miniprogram/pages/sfc/index.wxss` | 文件末尾追加 `.arch` / `.clip` / `.golink:active` |
| `miniprogram/pages/sfc/index.js` | `onLoad` 接 `?ym=` 参数 |
| `miniprogram/pages/wxtask/index.wxml` | 删掉 `.wt-ai` 整块（ai-status / ai-note） |
| `miniprogram/pages/wxtask/index.wxss` | 删掉 `.wt-ai` / `.wt-ai-re` / `.wt-ai-re::after`；改一处注释 |
| `miniprogram/pages/wxtask/index.js` | 删掉 `aiDecorate()` 整个方法、`load()` 里的调用、上传后的 `_aiWait` / `_aiTries` 记账；`AI.fire('plateCheck')` 保留 |
| `miniprogram/pages/wxtask/index.json` | `usingComponents` 去掉 `ai-status`、`ai-note` |

## 逐条

### binder 装订清单

| 编号 | 问题（用户会看到什么） | 改法 |
|---|---|---|
| B1 | 出错卡写「下拉刷新重试」，但 `index.json` 没开 `enablePullDownRefresh`，下拉不动。js 里的 `onPullDownRefresh` 是死代码 | json 加 `"enablePullDownRefresh": true`；出错文案统一成全 app 口径「没加载出来，点此重试」；错误卡加 `bindtap="load"` 与 `errcard` 类 |
| B2 | 这个月没有出库单时，「导出装订清单」仍是亮绿可点，点了导出一张空表 | `.save` 的类改 `{{busy \|\| (stat && !stat.n) ? 'off' : ''}}` |
| B3 | 「缺盖章件 0 / 缺闻喜库照片 0」和「已齐」同为近黑，有缺件时看不出是警示 | `.hn` 加条件类 `{{stat.missStamp ? 'bad' : ''}}`；wxss 加 `.hn.bad{ color:var(--warnfg); }`。0 保持近黑 |
| B4 | 概况文案「有 N 张还缺盖章件」，但 `stat.miss` 含缺照片，和上面三个数对不上 | 改「有 N 张还没传齐，清单里会标出来，补齐后再装订」 |
| B5 | 页底「导出本月收发存报表」——选了 8 月时这句是错的；跳过去 sfc 还是本月，要再选一遍 | 文案改 `导出{{ymText}}的收发存报表`；`goSfc` 改 `wx.navigateTo({ url: '/pages/sfc/index?ym=' + this.data.ym })` |
| B6 | 回形针在真机尺寸下糊成一根白条，看不出是回形针 | 外圈 40×92 / 4rpx，内圈 22×66 / 3rpx 且色加深到 `#9A9286`，整体 44×96、`top:-16rpx` |
| B7 | 出错卡和页底链接可点但没有按压反馈（§9） | wxss 加 `.errcard:active,.golink:active{ transform:scale(.99); ... }` |

### sfc 收发存报表

| 编号 | 问题 | 改法 |
|---|---|---|
| S1 | 交接清单要求「头卡要加同一枚回形针」，一直没加 | 头卡 `class="card"` → `class="card arch"`，内加 `<view class="clip"></view>`；wxss 末尾补 `.arch` / `.clip`（与 binder 逐字一致） |
| S2 | 导入识别跳进来的提示条 42 字，超 40 字规矩 | 去掉句末「即可」→ 36 字 |
| S3 | 「报表怎么算」第二条 48 字，超规矩 | 拆两条：「出库按先进先出扣到每一车，出库单价就是那一车的进价，不是销售价。」＋「一车一行；这一车本期出掉的合起来填一个数。」 |
| S4 | 页底「导出本月装订清单」——sfc 的期间可跨月，「本月」不准 | 改「去导装订清单」；另 `onLoad` 接 `?ym=`，从 binder 跳过来时自动对上同一个月（含 quick 段选中态） |

### wxtask 闻喜库提货任务

| 编号 | 问题 | 改法 |
|---|---|---|
| W1 | 闻喜库师傅能在自己页面上看到 AI 车牌核对提示条，与「闻喜库不用 AI」（§18）冲突。**用户 2026-09-18 当面选定：页面上去掉，后台照核** | wxml 删 `.wt-ai` 整块；json 去掉两个组件注册；wxss 删三条样式；js 删 `aiDecorate()`、`load()` 里的调用、上传后的 `_aiWait`/`_aiTries` 记账与 4 秒轮询。**`AI.fire('plateCheck', ...)` 保留**——上传后仍在后台核对，结果只在库管那边显示 |
| W2 | `.page` 的底部留白注释写着「左下角『问AI』圆按钮」，闻喜库没有这个按钮 | 注释改「悬浮页签条 + 安全区（§11；闻喜库没有「问AI」按钮）」，数值不动 |

## 验证状态
- 用 `render2.js` 拿真实 wxml/wxss 渲染：binder 7 个状态（都齐 / 缺件 / 上月 / 空月 / 出错 / 生成中 / 无权限）、sfc 4 个状态（本月 / 从导入进来 / 生成中 / 无权限），共 11 屏出图核过。图在 `docs/ui-preview/img/20260918-binder-sfc-复核.png`，可播放的对照页 `docs/ui-preview/20260918-binder-sfc-复核.html`。
- `node --check` 过了三个 js，三个 json 解析过了。
- wxtask 也出图核过了（已传齐 · 未锁定 / 已锁定 两屏，图见 `docs/ui-preview/img/20260918-wxtask-去AI后.png`）：缩略图 → 「补传 / 更换」、→ 「库管已确认，凭证已锁定」两处间距都正常，**没有留下空洞**。
  原理上也不会有：被删的 `.wt-ai` 本来就带 `wx:if="{{tr.ai}}"`，AI 关闭时它根本不渲染——所以删掉它等于页面永远处于"AI 关闭态"，而 §19 要求的就是"AI 关闭时页面和原来完全一致"。
- 没跑真机演练。

## 已知未修 / 风险
1. `binder` 的「月末最后 3 天出待办和日报提醒」还没做，要服务端加。
2. `aistats` 里闻喜库那一行要去掉，服务端 `aiStats` 下发 `roles` 后才能复核。
3. `cloudfunctions/ai/index.js:48-49` 里 `plateCheck`、`qChecks` 仍含 `wenxi`——这是故意留的（后台照核），不要当残留删掉。
4. binder 的 `qBinder` 云函数接口我没读，`stat` 的字段名（`n / ok / missStamp / missPhoto / miss`）是照 wxml 反推的，请「小程序」核对服务端是不是这几个名字。
