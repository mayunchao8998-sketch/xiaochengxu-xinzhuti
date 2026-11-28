// Mine direction C and wallet stack: preserve role gates while changing only presentation.
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
let bad = 0;
function ck(ok, msg) { console.log((ok ? '  ok ' : '  FAIL ') + msg); if (!ok) bad++; }
const w = read('miniprogram/pages/mine/index.wxml').replace(/<!--[^]*?-->/g, '');
const x = read('miniprogram/pages/mine/index.wxss');
const j = read('miniprogram/pages/mine/index.js');
const grid = require('../miniprogram/utils/mineGrid.js');
// 10-06 合并A：依方向三定稿（说明.md/build.js、对照表④、动效08）——两列账格面板 .tgcard/.tg/.tgi，钱包卡栈 .wstk/.wc；Codex 的 .tool-grid/.wallet-stack 已被取代
ck(/class="card tgcard"/.test(w) && /class="tg /.test(w), '业务工具使用单一两列账格面板（方向三 .tgcard）');
// 10-17 f82aa4ce（间距甲补交）：同一规则追加了 ,.rq（件数格 display:flex）；偶数位显示、默认 display:none 两头都要核
ck(/class="tgi tge"/.test(w) && /\.tgi\.tge:nth-child\(even\)(,\.rq)?\s*\{\s*display:flex/.test(x) && /\.tgi\.tge\s*\{\s*display:none/.test(x), '奇数工具格补一个轻斜纹空格（只在偶数位出现）');
// 问596：旧判据“选择器含 .setcard .mrow 的 width:50% 两列”→ 新判据“.tgi,.uscard .mrow 的 width:50% 两列，且样式里不再有 setcard”。
// 不算放宽：固定两列（width:50%）判据一字没松，只是选择器少了已撤的 .setcard；设置格本身是 .tgi，吃同一条两列规则；新增“无 setcard 残留”更严。
ck(/\.tgi,\.uscard \.mrow\s*\{\s*width:50%/.test(x) && x.indexOf('setcard') < 0, '业务工具面板固定两列（设置是末格，同吃 .tgi 两列规则，无 setcard 残留）');
ck(/toolOdd/.test(j) && /canPrice|canQuote|canSettle|canSaleBill|canCustStock|canAiTrade|canSfc/.test(j), '奇偶格数按现有岗位权限开关推导');
ck(!/class="tool-grid"|tool-grid-cell/.test(w), '旧 tool-grid 与四列宫格分组已撤');
ck(/class="wstk \{\{wOpen/.test(w) && /wOpen/.test(j) && /wFx/.test(j), '待办叠卡为钱包卡栈，展开状态由 wOpen 控制（动效08）');
ck(/520ms/.test(x) && /prefers-reduced-motion/.test(x), '叠卡动效约 520ms 且尊重减少动态效果');
ck(/bindtap="wTap"/.test(w) && /goTodo|goFix/.test(j), '待办卡点击仍走原跳转（wTap 展开后再跳）');
const addW = read('miniprogram/pages/add/index.wxml').replace(/<!--[^]*?-->/g, '');
const addJ = read('miniprogram/pages/add/index.js');
const addX = read('miniprogram/pages/add/index.wxss');
const addToolW = read('miniprogram/pages/add-tool/index.wxml').replace(/<!--[^]*?-->/g, '');
ck(/items-head-metrics/.test(addW) && /items-head-metrics/.test(addToolW), '入库与业务经理录入页货物标题采用独立数格，不再把件数和吨数串成句');
ck(!/荐批 <text class="nb">\{\{item\.rec\.code\}\}<\/text> ·/.test(addW) && /qrd-metrics/.test(addW), '荐批批次、日期、进价、余量分别落在独立标签格');
ck(/sOpen/.test(addW) && /sTap/.test(addW), '业务经理待办栈提供展开与收起入口（wfi s-stack）');
ck(/s-card-head/.test(addW) && /class="s-card-body"/.test(addW), '折叠态保留全部待办标题，卡体为 s-card-body');
ck(/s-card-count/.test(addW) && /\{\{item\.n\}\} 笔/.test(addW), '业务经理待办数字为「N 笔」，不串句');
ck(/sTap/.test(addJ) && /sOpen/.test(addJ), '展开状态由页面状态控制，不改待办路由');
ck(/sTap/.test(addToolW) && /s-stack/.test(addToolW), '同一入库逻辑的业务经理工具页同步使用待办卡栈');
// 问117：运维自己看也收到六格以内——指导价、出库定价、结算、智能体建议、预付额度、更多工具；开销售结算单、收发存、装订清单、月末试结、外部寄存收进「更多工具」
// 清红二1102 项5（审核授权 11-02）：运维有「寄存货」入口（mine/index.js _ownerShow：运维恒有），夹具补 canOwnerStock:true；期望 8 不变
const opsFlags = { isBoss: true, canPrice: true, canQuote: true, canSettle: true, canSaleBill: true, canAiTrade: true, isAdmin: true, canSfc: true, canFund: true, canExtAdmin: true, canOwnerStock: false };
const opsLay = require('../miniprogram/utils/mineTools.js').layout(opsFlags);
ck(opsLay.moreMode === 'ops' && opsLay.showMore === true && grid.toolCellCount(Object.assign({}, opsFlags, opsLay)) === 7, '运维视角逐个计算（问450 寄存货入口本版隐藏，_ownerShow 恒 false，故 7 格）');
ck(grid.toolCellCount(opsFlags) > 8, '反证：不走收纳（moreMode 空）时格子数超过六，说明收纳确实生效');
ck(grid.toolCellCount({ isBoss: true, bossOnly: true, canCustStock: true, canAiTrade: true, canFund: true, canSfc: true }) === 4, '领导视角入口数随本单位权限变化（单位寄存货入口 10-14 已收，不再计格）');
ck(grid.toolCellCount({ canPrice: true, canAiTrade: true }) === 3, '物采视角保留我的申请、指导价、AI三入口的既有条件');
if (bad) process.exit(1);
