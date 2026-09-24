# 方案 · AI 保本价工具 getBreakeven（⑤.2，审核已批，进解冻批）

**要解决的**：业务经理问"客户报价 12×9 自提，赔还是赚"——现在只回价格表、算不出赔赚。
**根因**：算保本价的积木在 ai 云函数里（`core.stockBySpec` 的 `even ＝ 均价 avg + 0.45×库龄 age`，和盈亏页同口径），但**没做成 AI 工具**；模型自己推的利润又被数字核验闸拦掉——既不给查、又不许猜，必然只回价格表。

## 一、运费边界：送货一并做（判据满足）

`utils/freight.js` 的 `FREIGHT` 是**扁平查表**：`{label, city, region, v}`，v 是直接的运费数，**没有按距离推算、没有条件分支**——只按地区名查一个数。符合审核判据（15–30 行内、不引入推断）。所以**这版支持送货**：工具按地区名（contains 匹配）查运费。
- 云函数侧要**镜像一份 FREIGHT**到 `cloudfunctions/ai/`（同 specs/price 的镜像做法，preflight 第 12 项会盯一致性）。
- 匹配不到地区 → 运费 0（当自提），并允许用户在问题里直接给运费（"送货运费 80"）。

## 二、工具定义

`getBreakeven(spec, region?)`：
- 服务端复用 `core.stockBySpec(orders, prices, today)[spec]` 取 `{avg 均价, age 库龄, even 保本价}`；
- region 给了就查镜像 FREIGHT（contains 匹配 city/region）得 `freight`，没给或匹配不到则 `freight:0`；
- 返回 `{ 规格, 均价, 库龄天, 库龄成本: r2(0.45*age), 保本价: even, 运费: freight, 送货保本: even>0 ? r2(even+freight) : 0 }`。
- 挂进 TOOLS/INTENTS，`roles: ['sales','boss','admin','purchase']`。

## 三、审核四条要求，逐条落法

1. **只给 sales/boss/admin/purchase，不给客户/闻喜库**（红线二延伸：保本价是成本、客户拿到就知道底）。
   - **两道都卡**：`TOOLS.getBreakeven.roles` 不含 guest/wenxi；**且 `runTool` 服务端再校验一次**（现在 runTool 已有 `allowed.indexOf(name)<0` 那道，确认它对 getBreakeven 生效）。演练里专门验客户/闻喜库调不到。
2. **回答要讲算法**（领导业务要能验算）。system 提示加一句：算赔赚时**必须列出**「保本价 X（均价 A ＋ 库龄成本 B）、客户报价 Y、运费 Z（自提 0）→ 每吨赚/赔 (Y−X−Z)」。不能只甩一个"赚 50"。
3. **过得了核验闸**。保本价等数来自工具结果 → `unverifiedNumbers` 认工具结果里的数就放行。**风险点**：`even`/`avg` 是 r2 两位小数，回答里若模型改写成整数或换算，可能对不上池子——所以工具返回时**把要展示的数都算好放进结果**（均价、库龄成本、保本价、运费、送货保本、以及"每吨赚 X"用不了预算就让模型算，但赚 X 的两个加数都在结果里）。**专门一条演练断言**：问赔赚 → 回答里的保本价/运费等数都能在 getBreakeven 结果里找到、不被闸拦。
4. **0.45 系数展开说**：回答里写「库龄 100 天 × 0.45 ＝ 45 元/吨」。工具已返回 `库龄天` 和 `库龄成本`，提示里要求模型把这步写出来。

## 四、工作量与影响面

- **cloudfunctions/ai/core.js**：stockBySpec 已有 even，无需改；加一个薄封装取单规格。
- **cloudfunctions/ai/assistant.js**：TOOLS/INTENTS 加 getBreakeven + roles；system 提示加"算赔赚的格式要求"。
- **cloudfunctions/ai/index.js**：runTool 分支接 getBreakeven（调 core + 查 freight 镜像）；确认 roles 二次校验。
- **cloudfunctions/ai/freight.js（新，镜像）** + preflight 第 12 项镜像清单加它。
- **演练**：新 d 号 `d98_ai_breakeven`：自提赔赚算对、送货带运费算对、回答列了算法（均价+库龄成本+运费）、客户/闻喜库调不到（越权）、数字过核验闸不被拦、无该规格库存时说"没有在库不好算"。
- **工时估**：约 1.5–2 小时（工具+提示+镜像+演练）。

## 五、写进交接清单的一类教训

**能力在服务端、但没做成 AI 工具 ＝ 对用户等于没有。** 保本价的算法早就有（盈亏页、report、core 都在用），只是没给 AI 一把钥匙；用户体验到的和"根本没做"一样，而且数字闸还把模型自己的推算拦了。**以后加任何服务端能力，同时问一句"AI 要不要能用它"。**

**方案已细化，等你最终点头（尤其送货这版做/不做），和 ④ 一起进解冻批。代码仍冻结。**
