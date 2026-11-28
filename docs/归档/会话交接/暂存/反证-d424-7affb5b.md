# 反证清单 · d424（7affb5b T5④ 转人工出口 + E-4 补丁）

跑法：`bash $SP/revc.sh <文件> <演练> "原串" "坏串"`，改完跑演练、数红几条、还原。d424 共 41 条。

| # | 改了哪处 | 坏法 | 跑哪个 | 红几条 |
|---|---|---|---|---|
| 1 | api/index.js actResolveDiff `if (d.kind === DIFF_MANUAL_KIND) return await manualResolve(me, d, e);`（第 7 项：结案不解禁） | 改成 `if (false)`，转人工结案落回老路 | d424 | 6 |
| 2 | miniprogram/utils/api.js:257 `err.manualBiz === 'custstock'` | 删掉，出库单（biz=order）也弹转人工 | d424 | 1 |
| 3 | api/index.js reviewCustRetake 状态闸 `CS_RT_STATES.indexOf(j.status) < 0` | 整行删 | d424 / d153 | 0 / 10（d424 不测这处，d153 表与服务端对不上 10 格） |
| 4 | api/index.js 库管待办 `if (rq.length) mine.push(… '闻喜库申请重拍' …)` | 改成 `if (false)` | d424 | 1 |
| 5 | api/index.js endRetakeOrder `这张单没有在办的重拍` | 整行删 | d424 | 1 |
| 6 | api/index.js qOrderDoc `acts.push('cannotFixSales')` | 改成 `void 0` | d424 | 1 |
| 7 | miniprogram/utils/permtable.js order.endRetake `when: 'liveRetakeNoGap'` | 删掉 when | d424 | 1 |
| 8 | miniprogram/utils/permtable.js custstock.reviewRetake `when: 'csRetakePending'` | 删掉 when | d424 | 1（E4-1d，本件补的） |

注：
- 7、8 改云端那份 permtable.js 时 d153 仍绿（表和服务端同时放宽，两边一致）；靠 d424 前端那份的 PT.can 测。两份逐字一致，cmp 过。
- 5gv：t5_outscan 退出码那处桩里测不到，照旧不补测。
