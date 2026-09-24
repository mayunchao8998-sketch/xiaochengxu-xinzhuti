# lab · 本地演练台

跑之前先装依赖（只需一次）：

```bash
cd <这个目录>
npm init -y >/dev/null 2>&1
npm install xlsx-js-style
mkdir -p node_modules/wx-server-sdk
echo '{"name":"wx-server-sdk","version":"0.0.0","main":"index.js"}' > node_modules/wx-server-sdk/package.json
echo "module.exports = require('../../stubs/wx-server-sdk.js');" > node_modules/wx-server-sdk/index.js
```

**桩放在 `stubs/` 不放 `node_modules/`**：npm install 会把 node_modules 里
没在 package.json 声明过的包当孤儿删掉（2026-08-28 踩过，装 xlsx-js-style 顺手把桩删了）。
上面那三行就是把 node_modules 里的入口指回 stubs。

## 铁律：只认设备真本

所有脚本都用 `load.js` / `mpload.js` 以 vm 方式加载
`小程序-新主体/` 下的真本，**绝不拷副本**。
副本会停在拷贝那一刻——2026-08-28 drill 加载的是几小时前的副本，
当天改的单号规则和售价口径一个都没验到，白跑。

## 各脚本

| 脚本 | 演练什么 |
|---|---|
| `drill.js` | **端到端**：拿真实的 8-27 计划表，走完 解析→提交→审批→建单→归车→导出→比对提货申请单 |
| `d1_sign.js` | 审批留痕（会签/驳回/运维越权/计划批准建单） |
| `d2_export.js` | 确认导出提货申请单的留痕、重复点不累加 |
| `d3_fund.js` | 预付额度口径：进货/卖货/直发三步，销售额不进额度，恒等式 |
| `d4_cross.js` | 看板 ↔ 库存两页额度是同一个数；超额边界 |
| `d5_limit.js` | 预付额度页权限与即时跟随 |
| `d6_directtext.js` | 直发说明取的是全额还是未回款 |
| `d7_code.js` | 单号 SJTH-YYYYMM-NNN ＋ 售价只认库管填的 |
| `d8_settle_code.js` | settle 与 api 两处发号逻辑逐字一致 |
| `d9_mixcode.js` | 新旧单号混存时怎么发号 |
| `d10_nocollide.js` | **拿线上真实现状**验证不跟纸质单撞号 |
| `x_reconcile.js` | 把大表数据喂进小程序算法，逐规格核对 |

跑全套：

```bash
for f in d*.js drill.js; do echo "== $f"; node $f | tail -3; done
```

## 新门槛开关（E8 §十五，2026-09-24）

- **桩默认按开着**：`switches` 里没有 `newGate` 记录时，桩当它 `{ open: true }`（上线结束的样子）；**生产默认关**。
- `load.js` 默认给每个事件补 `_fv: 2`（按新前端调）；事件里显式写了 `_fv`（哪怕 `undefined`）就不补——模拟旧前端就写 `_fv: undefined`。
- 模拟等审核期间：`S.__newGate = 'off'`（没记录按关），或 `S.switches = [{ _id: 'newGate', open: false }]`；`S.__newGate = 'error'` 只让读这一条超时。
- `node offrun.js dXXX.js`：整份演练在开关关着的世界里跑。`runall.sh` 对隔离、注册、个人信息这几类演练自动再跑一遍关着的（结果里标「(关)」）；钉新门槛行为的 6 份除外，它们关着那一面由 `d234` 逐项核。
