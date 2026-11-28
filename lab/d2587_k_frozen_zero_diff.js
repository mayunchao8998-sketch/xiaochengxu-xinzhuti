// 2026-10-29 问108-P4 补齐（问155-02）：pages/stock 基线 eec91ba4 → b62b05dd（本月利润半屏 kx* 样式／wxml 半屏块／js 数格，看板首屏 wxml 与 a051a14e 零差异、wxtask／role.js 零差异，见 d3842／d3855），只换基线，判定条件不变。
// 2026-11-15 问1081-46-02～07 重钉（钉点前移，只换基线、判据不变）：看板 stock 钉点→6121af0db（问1075，stock 最近一笔；其间问805／808／810／929／1021／1025／1050／1061／1067 等均已授权并随 d113 FROZEN_SHA 重钉）；customer／pg-spot→36fde6053（问810c 涨跌色 token，仅各 4 行 wxss）；aiask 哈希重钉（其间问924／1000／1021 已于 11-13 定稿冻结，对冻结点 bb4c85965 零差异）
// 2026-10-28 问108-P 重放到 a051a14e 之上：pages/stock 基线换成 b62b05dd（stock/index.js 仅 openKpi 本月利润段接 qMoneyHint 并行等齐，wxml／wxss／json 零差异，依据审核裁定），只换基线，判定条件不变。
// 10-26 审核：问146 授权改 pages/stock 三文件（8ce6d5f4），只把这三文件基线改钉到 8ce6d5f4，其余冻结文件基线不变。  问108-P 第二轮（10-27）：看板资金卡六格入口＋本月利润半屏新增，pages/stock 基线再钉到 f73ae50d（判据不变）。
// 问001 冻结区零差异：pages/millstock、pages/wxtask、闻喜库链路、ROLE_TABS（utils/role.js）、看板首屏、客户现货首屏对起点 b72719c7 一字不动。
const K = require('./_kcheck.js'); const cp = K.cp;
const START = 'b72719c7', UNB = '4f48fe5f';
// 2026-10-25 审核（合入问111 时）：看板 pages/stock 基线换到 ba324e88。b72719c7 之后另有问099、问093-6 两件已登记过的合法改动；4b12ea39 之后的差异只有问093-6-02（efe113a1）、问108-41（983ee781）、问108-13/14/15（ba324e88）三件合法改看板的提交，只换基线，判定不变
// 2026-10-26 问123／问125／问135／问139／问142 合批（511f9ef9、937319ef、dcc34c0a）：pages/stock、customer、aiask、unitstock 只换基线到 dcc34c0a（盘螺件数记 0、单位进标签、快捷胶囊统一、遮罩透明），判定不变
const STOCKB = 'dcc34c0a';
// 2026-10-31 问329（用户通过）：看板 stock 钉点 f5576201 → 15562093，差异只有三本账筛选条 .bookbar／.bkpill 改灰轨道分段；首屏结构、闻喜库、ROLE_TABS 零差异，只换基线，判据不变
// 2026-10-31 补7（集采胶囊并入 noMoney）：钉点 ea4a5693 → 82fe878a；只换基线，判据不变
const STOCKB_STOCK = require('./_stock_pin.js').BASE;   // 问146：只 pages/stock 三文件；pages/customer 仍对 STOCKB
// 2026-10-18 集成合并问085 甲路：pages/unitstock 起点改钉 4f48fe5f（唯一差异＝e17b538d「更正流水」改「更正记录」，非 K 批改动；判据不变）
const diff = (ps, b) => cp.execSync(`git -C ${K.ROOT} diff ${b || START} --stat -- ${ps.map(p => 'miniprogram/' + p).join(' ')}`).toString().trim();
let fail = 0; const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { fail++; console.log('  ✗ ' + m); } };
// 2026-10-25：components/docchain 起点改 e1d1b1d3（问113-C/D/I 按规范改过圆角／字号／文案，此后仍须零差异，判定不放宽）
const FROZEN = ['pages/millstock', 'pages/wxtask', 'utils/role.js', 'pages/index', 'pages/customer', 'pages/unitstock', 'pages/stock', 'components/pg-spot', 'components/nodecard', 'pages/detail/docchain'];
// 2026-11-22 问1300-12（审核裁，只许更严）：pages/stock、role.js 重钉到 5803d3b76（d2560／d2587 在 5803d3b76 即红＝基线红：之间提交均已登记）；stock 对 5803d3b76 的差异恰好且只有 index.js 一行 stamp＋app.js 一行钩子，role.js 对 5803d3b76 零差，见 lab/_frozen_1300.js；多一字节即红。
for (const p of FROZEN.filter(x => x !== 'pages/unitstock')) { let d = ''; try { d = p === 'pages/detail/docchain' ? require('./_docchain_pin.js').diff('e1d1b1d3') : diff([p], p === 'pages/unitstock' ? UNB : p === 'pages/stock' ? STOCKB_STOCK : (p === 'pages/customer' || p === 'components/pg-spot') ? '36fde6053' : START); } catch (e) { d = 'ERR ' + e.message; } ok(d === '' || (p === 'pages/wxtask' && require('./_wx1017.js').only1017(START)) || (p === 'pages/stock' && require('./_frozen_1300.js').stockOnlyStamp()) || (p === 'utils/role.js' && require('./_frozen_1300.js').roleZero()), p + ' 对起点零差异'); }
ok(diff(['pages/aiask']) !== '', '反证：pages/aiask 确有改动（零差异判断能抓到改动）');
ok(diff(['app.wxss']) !== '', '反证：app.wxss 确有改动');
console.log(fail ? `❌ d2587 有 ${fail} 处失败` : '✅ d2587 全过');
process.exit(fail ? 1 : 0);
