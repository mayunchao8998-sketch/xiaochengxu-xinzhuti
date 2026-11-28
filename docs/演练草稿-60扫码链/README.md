# 演练草稿 · 60 扫码链接通（d326）

规格：`docs/规格-60-扫码链-补充-20260926.md`
来源：审核 5y 第 60 条；5ax 二（1.11 / 1.14 / 1.17 页顶一条、1.22 分公司领导）；真机走查单 X11 第一节。

## 怎么跑

不在仓库里跑：

```
T=<scratchpad>/T_60
mkdir -p $T && cp -R 仓库/lab $T/lab
ln -s 仓库/miniprogram $T/miniprogram; ln -s 仓库/cloudfunctions $T/cloudfunctions
cp d326_scan_chain.js $T/lab/ && cd $T/lab && node d326_scan_chain.js < /dev/null 2>/dev/null
```

代码落地时挪进 `lab/`，编号用 d326。开工前先 `ls lab | grep ^d32`（09-26 lab 里只有 d32；草稿有 d320～d325）。

## 现状（2026-09-26，HEAD eb6daee 加工作区）

65 条，**28 过、37 红**。

| 红 | 原因（一句） |
|---|---|
| 2-1～2-4 | 通知单不调小程序码接口，xlsx 里没有图 |
| 2-5 | `export/config.json` 的 openapi 是空的 |
| 2-6 | 前提红：现状根本不调接口，故障打不进去（落地后应转绿） |
| 2-7～2-9 | 同上连带：拿不到码也照样生成、上传、记车 |
| 3-1、3-3～3-6、3-9 | `resolveBiz` 不认 `scene` 这一类，谁扫都回无权、父列表空 |
| 3-8 ×3 | 分公司领导、业务经理、物采没有 `home` |
| 4-5 | `noticeVoid` 里的旧码查不到（等 59 §6） |
| 4-7 | 窗口外的当前码照样回 found，没有「不在当前列表」 |
| 5-1 | 闻喜库扫码：welcome 清掉意图、进 wxtask 不带码 |
| 5-4、5-5、5-11 | 24 位裸码按 `k=v` 拆成空，意图不记，库管 / 客户落首页签 |
| 5-6、5-8 | 分公司领导落「审批」、没有那一句 |
| 6-2 | 已退出状态扫码，刚记的意图和旧的一起清掉 |
| 6-3 | 登录完 `register.enter` 直接进看板，不看意图 |
| 7-1～7-3 | 详情不认 `scene` 意图 |
| 8-1～8-4 | wxtask 出的是 toast，没有页顶一条（冻结页，改动待审核报用户定） |
| 9-1、9-2 | welcome 不带 `scene` 进 wxtask；意图类型里没有 `scene` |

**过了但偏弱、要知道的**：5-2、5-7、7-4 现在过是因为什么都没做（意图没记、没开详情、没取数），落地后仍要过；它们守的是「做了以后别多做」。

**桩核对**：把 ⑦ 的意图换成现成的 `cs / j1`，同一套桩走通 `resolveBiz:cs/j1 → qCustStockDoc:j1`，说明 ⑦ 的红是代码不认 `scene`，不是桩坏了。⑤ 的 5-9（`cs=c1` 形式）、⑧ 的 8-0 / 8-6 过，说明 welcome、wxtask 两套桩也是通的。

## 故障桩 / 记录（都在本文件里，不改 lab/stubs）

| 桩 | 模拟什么 |
|---|---|
| `stub.openapi` 换掉 | `wxacode.getUnlimited` 记下每次的参数、回一张 1×1 的 png；`F.qrFail = true` 时抛超时 |
| `zipNames()` | 不靠 jszip，从 xlsx 的中央目录读文件名，数 `xl/media/` 下几张图 |
| 100 张更新的已转车 | 让第 101 张落到 `qWenxiTasks` 窗口外（4-6 前提断言核过） |
| welcome：`wx.cloud.callFunction`、`setTimeout` | 同 d230：身份直接回、1.2 秒不真等 |
| wxtask：`mkPage` 只读加载 | 冻结页不改，只看它现在出 toast 还是页顶一条 |

前提断言：2-6、4-6、6-0、8-0。

## 段落

① 码的格式（护栏）
② 通知单印码
③ `resolveBiz` 解扫码码（非闻喜库）
④ `qWenxiLocate` 四种回话
⑤ welcome 保留意图
⑥ 退出登录时扫码（X11-1.23）
⑦ 详情认扫码意图
⑧ wxtask 页顶一条（冻结例外，待审核）
⑨ 参数名

## 和别的演练

- 59 的 d325 管「换码、沿用、未转」；本件 4-5 只借一条 `noticeVoid`，未转那一句（59 §6）不重复测。
- d230 的二维码 `cs=c1` 那条照旧，本件 5-9 只做护栏。
- wxtask 改了以后，`lab/_快照/wxtask-20260924.wxml` 按 preflight【五十四】只重生成页顶这一行。
