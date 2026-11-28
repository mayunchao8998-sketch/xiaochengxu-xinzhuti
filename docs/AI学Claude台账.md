# AI 学 Claude 台账（问230/231 常驻轮次）

## 开关裁定
- 问088 本版不开，审核 10-31 裁。默认关的开关全部维持关闭，线上不开、代码默认值不动；可开各项登进下一版，待上线后有线上抽样通道再评。（有回归不开：pickIntent、qtpl、KB_LEX；桩上测不出差异不开：RAG_ROWS、RAG_MAP、clearTools。）评测见 docs/问088-默认关开关评测-20261031.md。

## 问259（10-31）
- A／B：d4500 红 1 句（题 52 口语「今天有哪些计划要提货」）；toolsel.js 加 PICKUP 词表接入 getPlanProgress，「要提货／待提／今天提／该提／能提货／等着提／排队提／来提」这一类共 28 种问法由 d4660 钉住（含已提走问法不展开的反向句，带撤修反证）。
- C：lab/ai_bank/score_money.js 在桩订单行上按 FIFO 独立算毛利、成本、在库货值，与 getMargin／getStockValue 实际回数零容差比对（d4670，带差 1 元、差 0.001 万元、平均成本、后进先出四个反证）。
- D：lab/ai_bank/backflow.js 把失败留痕（出口闸换句、核数不过、AIDOWN、点不对）脱敏去重追加进 real_wrong.json（d4672）。
