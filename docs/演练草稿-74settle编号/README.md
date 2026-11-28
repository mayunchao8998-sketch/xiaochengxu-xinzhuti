# 演练草稿 · 代码 74 · F10 settle 写动作走编号（d337）

~~（d336）~~ **d337**：原编号 d336 和 57d 的 `lab/d336_57d_revert_guard.js` 撞号，审核 09-26 定（5dv）改 d337。文件已改名 `d337_settle_reqid.js`。

规格：`docs/规格-74-F10-settle五动作编号-20260926.md`。设计草稿，**只放在 docs 里，没进 lab**；代码落地时拷进 `lab/`，照实改常量。

## 怎么跑

照审核的临时目录跑，不跑 runall：

```
T=<临时目录>/T_74
mkdir -p $T && cp -R <仓库>/lab $T/lab
ln -sfn <仓库>/miniprogram $T/miniprogram && ln -sfn <仓库>/cloudfunctions $T/cloudfunctions
cp <仓库>/docs/演练草稿-74settle编号/d337_settle_reqid.js $T/lab/
cd $T/lab && node d337_settle_reqid.js
```

- 要用仓库外的厂边库样本：`/Users/machao/Desktop/厂边库/07-建龙发货表/2026-08`（8 月 13～16 日四张）、`02-钢厂结算单/2026-08/建龙结算单-20260810至20260816.xlsx`。路径不同就设环境变量 `KU`。
- 发票包由演练现造（两张票、号码金额都是编的，和底数里两张已结算入库单逐规格对平），打包用系统 `zip`（lab 的 adm-zip 是只读替身）。
- 故障注入不动 `lab/stubs`：照 d323 在演练文件里包一层 `db.collection`（第 n 次 `orders.add` 报超时；`counters` 取号文档报 -502005，单号占位 `shiptk_…` 不受影响）。每种注入先有「打中了」的前提断言。
- 不连线上，只用桩。

## 覆盖（审核 09-26 定（5dv）后，共 125 条）

走编号的四个动作（shipImport / apply / invoiceApply / invoiceUnapply）各 20 条：

| 组 | 测什么 | 断言 |
|---|---|---|
| 对照 | 带编号办一次真写了（防空过：后面「只一笔」「库不动」都以它为基数） | 1 |
| R | 回放只存数字：reqResults 这条的留存字段叶子只有数字（again / recovered 两个标记除外）（5dv ④） | 1 |
| A1 | 同编号先后两次只办一次；第二次回原结果（回放） | 2 |
| A2 | 同编号并发两次只办一次；其中一次回「正在处理」或回放 | 2 |
| B1 | 占位老化 10 分钟、完成点已落：同编号再来回原结果、不再办（前提：reqResults 有结果） | 2 |
| B2 | 占位老化、没完成点、单上留了本次编号：结果未明、不再办（前提：有占位和 reqTrail） | 2 |
| C | 新前端（_fv 2）缺编号：「这次提交缺编号，请重新提交」、库不动 | 1 |
| D1 | 旧前端 + 新门槛开关关：照旧办 | 1 |
| D2 | 旧前端 + 开关开：「请更新小程序后再试」、库不动 | 1 |
| E1 | reqResults 集合不存在：「暂时办不了，请稍后再试」、库不动（前提：注入真报 -502005） | 2 |
| E2 | 同编号已有占位、读它时出错：「还没确认是否提交上」、库不动（前提：注入真打中） | 2 |
| F | 再交一次（renewOf）旧编号写了一半：结果未明、不自动重办；新编号落别名指回旧的（前提：旧编号有占位） | 3 |

其余：

| 组 | 测什么 | 断言 |
|---|---|---|
| 底数 | 发货表入库单、结算单样本、发票包、对平的已结算单 2 张、撤销用的已核销单 | 5 |
| OFF | create、outImport 下线（5dv ①）：新前端带编号 / 新前端缺编号 / 旧前端开关关 / 旧前端开关开，四态都回「这个功能已停用」、任何库一笔不动（含 counters 取号、reqResults、oplogs）；另 1 条防空过（快照比对认得出多一条 counters） | 2 × 8 + 1 = 17 |
| G | 转运维核实接 settle 的编号、动作名是「导入建龙发货表」；G4 settle 编号 90 秒前开始、窗口 120 秒（记录带 pendMs）：转核实回「正在处理」、不开件（5dv ③） | 5 |
| I | shipImport 业务层：I1 两个编号并发导同一单号只建一张；I2 两车一批第二车出错 → 结果未明、不叫人重试（前提：注入打中、第一车已建）；I3 作废后同单号重导照旧能导；I4 counters 不在 → 单号占位做不了、失败关闭不建单 | 5 |
| J | api reqBegin 自己抛错（占位撞号后读它出错）：回「还没确认是否提交上」，和 58h 同口径（前提：注入打中） | 2 |
| H | H1 REQ_ACT_CN 四个中文名（逐字）；H2 settle 窗口 120000、≥ 超时 2 倍；H3 停止写库 90000；H4 settle 记录带 pendMs 120000；H5 SETTLE_REQ_MUST 恰好四个；H6 reqcore.js 两份都在、逐字一致、两边都 require；H7 preflight 有 reqcore 镜像闸；H8 api 不再直接比 REQ_PENDING_MS | 8 |
| K | settle 的 counters 热实例：一时判成「没有 counters」，61 秒后重查、回到原子取号（前提：注入打中、那车照样建了） | 2 |
| 总数 | 断言条数 = 124 | 1 |

「多写几笔」怎么数：shipImport 数新建的入库单；apply / invoiceApply / invoiceUnapply 按行盖值，重跑不多出单子，数操作日志（oplogs）加单上的回填 / 核销 / 撤销核销日志。

顺序：K 放在倒数第二、I4 放最后——现码一旦判成「没有 counters」会把整个实例永久带偏，放前面会让 K 的前提空过。

## 现码结果（仓库工作区，2026-09-26 设计跑，T_74）

**26 过 99 红**（共 125 条，含最后一条总数核对）。

- 过的 26：底数 5；四个动作各自的「对照」「D1 旧前端开关关照办」「E1 前提」（12）；shipImport A1「只写一笔」（靠单号查重碰巧挡住，回话是「已导过」不是回放）；invoiceUnapply A1、A2「只写一笔」（撤过一次就没得撤，回话是「没有可撤销的」不是回放）；OFF 防空过 1；I2 前提、I3 作废后重导、J 前提、K 前提；总数 1。
- 红的 99：settle 不认编号（同编号两次办两次、并发两次 shipImport / apply / invoiceApply 各写两笔、缺编号照办、开关开着旧前端照办、reqResults 坏了照办、没有回放留存）；create / outImport 八态全照办、写了 orders / counters / oplogs；api 转核实拿自己的 60 秒把 settle 编号当超时（G4）、REQ_ACT_CN 没有这四个；shipImport 两个编号并发导同一单号建了两张、中途出错回「处理失败，请稍后重试或换一份文件再试」、counters 不在照样建单；api reqBegin 抛错回「操作没完成·网络超时…」；H 静态 8 条全红（reqcore、SETTLE_REQ_MUST、窗口常量、preflight 闸都还没有）；K 热实例 61 秒后仍走 count()+1（RK-20260813 的 seq 11 → 11）。

## ~~要审核定的推论会改到的断言~~（审核 09-26 定（5dv），已按定夺改完，旧条留档）

- ~~接法选乙（settle 另写一套）：H 第二条的 `PENDING_MS` 在 settle/index.js 里找……选甲（抽 reqcore.js）时在 settle/reqcore.js 里找。两种都认。~~ → 定甲：reqcore.js 两份逐字一致（H6、H7），窗口常量在 settle/index.js 里作为工厂入参写字面量（H2、H3）。
- ~~`pendMs`（规格 §3.4）不认：G4 两条删掉……~~ → 定认 pendMs（G4、H4、H8）。
- ~~create / outImport 下线（规格 §2.3）：这两个动作的 19 条换成「回『不认识的操作』、库不动」各 2 条。~~ → 定下线，回「这个功能已停用」，四态各 2 条（OFF 组）。
- 数字要写成 `PENDING_MS = 120000` / `LATE_MS = 90000`（或工厂入参 `pendingMs: 120000` / `lateMs: 90000`）这种字面量（H 用正则取），写成乘式要一起改断言。
