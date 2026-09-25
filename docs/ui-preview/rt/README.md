# 渲染复核工具 rt/

用小程序**真实的 wxml / wxss** 生成网页预览，用来做视觉复核。结构、拟物件、字号、颜色全照原样，只在上面叠一层 iOS 27 的层次（`ios27.css`）。

> **2026-09-18 从会话临时目录（scratchpad）搬进项目。**
> 原来它在 `/private/tmp/claude-501/<项目>/<会话ID>/scratchpad/rt/`——**那是会话级临时目录，换会话就没了，`/private/tmp` 也随时可能被系统清掉**。交接清单里让接手人用这个工具，工具却不在项目里，换个会话就断了。现在搬进项目，路径也改成了相对路径。

## 怎么跑

```bash
cd docs/ui-preview/rt && node render2.js ../20260918-我的预览.html ./flow10.js
```

- **第一个参数**：输出的 HTML 路径（建议直接输出到 `docs/ui-preview/`）
- **第二个参数**：数据配置文件（`flowN.js` 之一，或自己新建）
- **依赖**：只要 `node`，没有 npm 依赖

出图（可选，用 headless Chrome 截图）：

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --disable-gpu --hide-scrollbars --window-size=1900,3400 --screenshot=out.png --virtual-time-budget=3000 "file:///绝对路径/你的预览.html"
```

窗口高度要够（手机框高 874px + 标题），**不够的话手机会被截断，看起来像内容掉出屏幕**——这个坑踩过一次。

## 文件是什么

| 文件 | 作用 |
|---|---|
| `render2.js` | **主程序**。解析 wxml、求值 `{{}}`、套用 wxss，输出带手机框的 HTML。支持自定义组件（`ai-*`、`nodecard` 等）、悬浮页签条、按角色配置 |
| `render.js` | 上一代，保留备查 |
| `frame.css` | 手机外框、灵动岛、状态栏、微信胶囊 |
| `ios27.css` | 叠在页面上的 iOS 27 层次 |
| `intro.html` | 预览页顶部的说明块（可被配置里的 `intro` 覆盖） |
| `static.css` / `real.css` | 备用覆盖层 |
| `data.js` / `data2.js` | **基础数据**。`data.js` 是第一批（库管、领导），`data2.js` 是第二批（物采、业务经理、客户、闻喜库），都导出 `lib` / `lib2` 供其他配置复用 |
| `flow1.js` … `flow15.js` | **各批次的数据配置**，见下表 |
| `cfg5p.js` / `pubcfg.js` / `pubrun.sh` | 公众号文章配图用的配置与脚本 |

## flowN.js 各是哪一批

| 文件 | 批次 |
|---|---|
| `flow1.js` / `flow2.js` | 视觉演练 ①、②–⑥（按角色走一遍主要页面） |
| `flow3.js` | wxtask 按吨行 |
| `flow4.js` – `flow8.js` | 各专项批次 |
| `flow9.js` | **空态与错误态**（所有页面的加载 / 出错两态） |
| `flow10.js` | binder 装订清单 + sfc 收发存报表，各状态（2026-09-18） |
| `flow11.js` | wxtask 去 AI 后的间距复核 |
| `flow12.js` | 漏走查四页：browse / agreement / lookup |
| `flow13.js` | stock 看板撤掉「今日要点」卡后的收口 |
| `flow14.js` / `flow15.js` | welcome 开屏各态 |
| `flow16.js` | AI 欢迎页 3 张卡 vs 5 张卡（宽度参差实测） |
| `flow17.js` | aistats 岗位额度卡加 token 后装不装得下 |
| `flow18.js` | **落地后复核五处**（settle 重排 / 提货进 tabBar 的页签条 / customer、myplan 缓存先画 / wxtask 锁定车卡） |
| `flow19.js` | **36 页 × 四态终版出图**（第九项）。每页的 `READY` 门控字段在文件里，给了之后仍空的才是真的没有空态 |

> **搬家时删掉了 `_img.js`**（53KB 的 base64 缩略图），`flow11.js` 原来依赖它，已改成内联 1×1 占位图。以后配置里要图，用 `/images/...` 项目路径或内联小图，**别再往 rt/ 里放大的 base64 文件**。

## 配置怎么写

```js
module.exports = {
  title: '标题',
  intro: '<div class="x-intro"><h1>说明</h1></div>',
  rows: [
    ['分组标题', '副标题', '角色键', [['页面名', '这一屏的说明'], …]],
  ],
  角色键: {
    todo: 0,                                   // 页签条待办角标
    页面名: { nav: '导航栏标题', data: { …页面的 data… } },
    '页面名#状态': { nav: '…', data: { … } },   // 同一页多个状态用 # 区分
  },
};
```

`data` 就是那个页面 `Page({ data })` 的内容，照着页面的 `index.js` 填。角色键可以是 `keeper` / `boss` / `wenxi` 等真实角色（会带出对应页签条），也可以是任意自定义键（不带页签条）。

## 空态组件怎么画（2026-09-18 改）

`<emptydraw>` 原来在 `SKIP` 里整个不画，导致空态**只有**这一个组件的页（planexport / planapprove / dayin）在四态图里成空壳。现在改成：`show` 为真就画「虚线圆占位 + 文案」。**文案和位置能验，描线本身验不了**（它是 js 逐帧拼的 SVG）。

## 基线对比怎么做

落地前先渲一版存成 `docs/ui-preview/2026MMDD-xxx-基线.html`，落地后再渲一版，逐屏对比 HTML（去掉 `data-scroll` 之类动态属性后 diff）——**能精确看出哪些屏变了、有没有改坏别的**，比肉眼过 109 屏靠谱。2026-09-18 已存两份基线：`20260918-36页四态-基线.html`、`20260918-落地复核-基线.html`。

## 已知限制（重要，别拿画不准的图当结论）

1. **SVG data URI 做的 CSS background 画不出来。** `welcome` 开屏的大白塔和「山晋国贸」艺术字就是这么做的，渲染出来是空白——**页面本身没问题，真机能显示**，是工具的限制。
2. **复现不了自定义 tabBar 的独立层行为。** 微信里 `custom-tab-bar` 是独立层，页面内 `z-index` 再高也未必压得住它；这个工具里它就是个普通元素。**所以弹层被页签条遮挡这类问题，图上看不出来。**
3. **图片要能被读到。** `<image src="/images/x.png">` 走的是项目内路径；外部 `file://` 图片在 headless 截图时可能不加载，必要时内联成 base64。
4. **动画只能截到某一时刻。** `--virtual-time-budget` 控制等多久，循环动画截到哪一帧不确定。

**结论：这个工具适合核结构、间距、文案、颜色、各种状态的版面；不适合核动效、拟物件的真机观感、以及任何和 tabBar 层级有关的问题。那些只能真机。**

## ⚠ 预览层 `ios27.css` 会盖掉 wxss —— 判「改这个值有没有用」之前先读这条

**2026-09-20 设计 1 查出，已让一组「改前/改后」对比图变成假凭据。**

`ios27.css` 是**只有预览里才有的一层**（小程序里没有它）。它的选择器比 wxss 转出来的多一个类，**同名属性一律是它赢**：

| 预览层（`ios27.css`） | wxss（真正上线的） | 结果 |
|---|---|---|
| `.x-phone .tb .bar`（3 类） | `.tb .bar`（2 类） | **页签条的 `backdrop-filter` 以预览层为准** |

**实例**：`custom-tab-bar/index.wxss` 写的是 `blur(16px)`，预览里实际生效的是 `url(#lg) blur(1px)`。
**把 wxss 里的 16px 改成 2px 再渲一次，两张图字节完全一样** —— 不是脚本坏了，是这个属性**根本不由 wxss 决定**。

**规矩（照 skill「闸要双向」）**：
1. **要验的属性，先确认它没被 `ios27.css` 盖掉**：`grep -n "该属性" ios27.css`，命中就说明图上看到的不是代码里的那个值；
2. **被盖掉时**，在输出 HTML 的 `</head>` 前注入一条 `!important` 把预览层中和掉，再出图（做法见 `docs/ui-preview/20260920-页签条压字-改前2px.html` 的第一条 `<style>`）；
3. **每组「改前/改后」出图后先比 md5**：`md5 -q a.png b.png`。**两张相同就是没生效，当场作废，不许拿去并排。**

**受这条影响的不只页签条** —— `ios27.css` 里带 `!important` 的还有：内容卡 `.card` 等一串（`blur(30px)`）、分段控件、卡内提示、`.bottom-entry`。**动这些元素的玻璃/底色/阴影时，图都不可信，照第 2 步中和后再看。**

### 已核：今晚（2026-09-20）已下的图上结论，有没有哪条依赖被盖掉的属性

**结论：一条都没有被推翻。下一个人不用重核这三条。**

| 结论 | 它依赖什么 | 受不受覆盖影响 |
|---|---|---|
| **第 6 组 核实到货「三件全过」**（点开就是这一张单 / 货摆出来能核 / 按钮深浅） | 按钮是 `.vfsub`、`.vfsub.off{opacity:.55}`，卡是 `.vfg`/`.vfrow` 等 | **不受**。`verify-sheet` 用到的 class 逐个比过（`vfg vfimg vfk vfleft vfload vfmeta vfpv vfre vfrow vfs vfshot vfsub vft vferr vfv`），**没有一个出现在 `ios27.css` 里**。「没拍照浅、拍了深绿」那条按原样成立 |
| **第 1-2 组 客户底部不压字** | 页签条的模糊——**正是被盖掉的那个**（预览 `blur(1px)`，代码 16px） | **方向上安全，结论成立。** 预览里的页签条**比代码里的差**（1px vs 16px），**更差的都不压字，真机只会更好**。这个推理成立的前提是「只会更模糊、不会更清楚」——已用三栏对比图实测确认（1px 那栏底下的字最清楚、16px 最干净） |
| **第 4 组帧② 返回箭头在 / 页签条退场 /「问AI」圆不在** | **「在不在」，不是「长什么样」** | **不受**。`ios27.css` 全部是 `background` / `backdrop-filter` / `box-shadow` / `border` 类的外观覆盖，**没有一条改 `display` 或结构**（唯一一条 `display:none` 是 `.mp .mp-tabbar`，旧版页内底栏，与这三件无关） |

**顺带查出两处「预览和代码不一致」**（不影响上面任何结论，已进 `docs/待办-明天-20260921.md`）：
`pages/customer` 的 `.searchbar` 和 `pages/plan` 的 `.cbin` 在代码里是玻璃，`ios27.css` 按设计基准 L3「卡内控件用浅灰底、不用玻璃」把它们压平了；`pages/salesplan` 的 `.bottom-entry` 代码是 `blur(16px)` 暖白，预览是 `url(#lg) blur(1px)` 液态玻璃胶囊。
**方向是「预览按设计基准画、代码没跟上」**，所以图上一直看不出这处不一致。

**已比过、确认是空操作（页面自己的值和预览层强制的值一样）**：`.card`（`pages/customer`、`pages/plan` 都是标准配方 `blur(30px) saturate(1.5)`）、`.pg-list .seg`、`.pg-stock .hbadge/.pbell`、`.pg-wxtask .wt-tabs`。
**`pages/myplan` 一处都不受影响** —— 它用的是 `.mp-card`，不是 `.card`（**这是子串误报，差点算成命中：`\bcard\b` 会命中 `mp-card`**）。

### 补一句：中和预览层是为了「看见代码真正的样子」，不是为了「把代码改成预览的样子」

**2026-09-20 设计 1 自己栽过一次**：按「`ios27.css` 盖住了哪些选择器」去找页面里对应的规则，**看到注释就下结论**，报了三处「代码没跟上基准」——**逐条核实际值之后三条全错**（一处根本不是玻璃、一处的玻璃是有意用来区分 picker 和输入框、一处是预览层比代码还薄）。

**`ios27.css` 是预览时的一层近似，有几处比上线的代码还粗**（例如 `.bottom-entry`：预览 `blur(1px)`，代码 `blur(16px)`；而同一天的压字实测证明 **1px 会压字、16px 不会**）。

**规矩**：
1. **中和之后要比的是「图上这个值」和「wxss 里这个值」，不是「代码」和「基准」**；
2. **两边不一致时，先问哪一边有依据**（走查条目、实测、用户定过的话）；
3. **判一处样式，读值，不读它上面那行注释** —— 注释可能是改之前留下的。

### 再补两条（2026-09-20 傍晚，都会制造假象）

**(1) `vw` / `vh` 在这个渲染器里一律是错的。**
预览里 vw/vh 是**浏览器窗口**的宽高（出图时可能是 3600×2500），不是手机的 402×874。
已知两处：`components/sheet`（`88vh`）、`pages/welcome`（`100vw` / `100vh` / `12vh`）。
`pages/welcome` 那次的后果是：`.wrap` 被撑成 3600px 宽 → 那块文字被 `align-items:center` 推到 **x = −232、宽 94px、高 476px（一个字一行）**，**整块落在手机框外面** ——
**图上看着就是「这一页一个字都没有」，而那正是那一组要验的结论本身。**
**规矩：动一个新页面之前，先 `grep -n "vh\|vw" 那一页的 wxss`。** 命中就先在 `frame.css` 里按 402×874 折算。

**(2) ★ 组件样式原来是串页的 —— 它会凭空造出一个不存在的 bug（已修）。**
微信里**组件样式默认隔离**；这个渲染器原来把所有组件的 wxss 都挂在 `.mp` 下，**一个组件里的类名会打到任何页面上**。
**实例**：`components/settle-sheet` 的 `.rd{width:140rpx}` 把**注册页**四个岗位的描述挤成 75px 宽的一列窄条 —— **看着完全像一个真的排版缺陷**。
**修法**：组件输出包一层 `<div class="cmp-<标签>" style="display:contents">`，组件 CSS 改挂 `.cmp-<标签>`。
**`display:contents` 不生成盒子、不影响任何 flex/grid 布局**，只给 CSS 一个作用域钩子。（页面之间本来就已按 `.pg-<页名>` 隔开，漏的只有组件这一层。）

**这两条和前面那几条方向不同**：前面几条是**把真问题藏起来**，**这两条是凭空造一个假问题**。
**所以判一处「看起来不对」之前，先量一下**（`getBoundingClientRect` / 比对同类元素），**别直接报。**

## 云会话怎么跑（2026-09-25 云设计跑通）

云上以前跑不通，是因为 flow93～96、flow100 用的 `mockD` 假页只在本机、没进仓库。**用真页面的配置在云上照常能出。**

```bash
S=<scratchpad>; git archive origin/claude/cloud-code | tar -x -C $S/小程序-新主体    # 代码快照
cd docs/ui-preview/rt
MP_ROOT=$S/小程序-新主体/miniprogram node render2.js $S/out.html ./flowNN.js
NODE_PATH=$(npm root -g) node shot-云.js $S/out.html      # 用预装 Chromium（Playwright）截图，出 out.png
md5sum $S/*.png                                            # 改前 / 改后先比 md5
```

- 规格里还没做的东西要出「改后」：写一个 `proto-*.js` 在快照副本上打补丁（锚点找不到就报错），`MP_ROOT` 指到副本。样板：`proto-三处入口.js` + `flow102-预览三处入口.js`（`PHASE=before|after`）。
- `flow64-wrap-docchain.js` 里写死了本机路径，云上用它要改 `RT`。
