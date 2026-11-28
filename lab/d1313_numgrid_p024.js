// 问499 用户令改看板，审核 11-03 准重钉：P5 已定名单加 b8412abe3、P6 基线 07847c9f → b8412abe3（并把 P6 的路径改成 :(top) 顶层写法，原相对路径在 miniprogram 目录下取空、判据只更严）
// 2026-10-28 问108-P 重放到 a051a14e 之上：pages/stock 基线换成 eec91ba4（stock/index.js 仅 openKpi 本月利润段接 qMoneyHint 并行等齐，wxml／wxss／json 零差异，依据审核裁定），只换基线，判定条件不变。
// d1313（Pb 路，Codex 0003 §二第 11 项 P024）：非冻结页多数字串改数格；系统弹框排不了格，一数一行。冻结页（看板 / 客户现货）只报不改。
// 跑法：node lab/d1313_numgrid_p024.js
//  P1 utils/planpl.js specPrices 件、吨分字段（pcs / wt），不再给「件 · 吨」串；云函数两份镜像一致
//  P2 计划详情领导审批规格三价：规格行件数 / 吨数是数格（nmg），不渲 item.pw
//  P3 销项发票导入弹层：候选单日期 / 吨数是数格，不渲「日期 · 公司 · 吨」串（同页面版）
//  P4 系统弹框：超卖提示、结算回填核对一数一行，不用「·」串数（出库页、结算页、结算弹层三处）
//  P5 冻结页没动：pages/stock、pages/customer、components/pg-spot 与改前指纹一致
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const REPO = path.join(__dirname, '..'), ROOT = path.join(REPO, 'miniprogram');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const FP = '810c43fb9614988900528d116dc0af71';   // 2026-10-11 用户令只换指纹 b10754b3→810c43fb（用户 10-11 令删看板涨跌胶囊：wxml 3 行＋wxss 死样式，pages/stock 其余零差异；pages/customer、components/pg-spot 相对 dd5c277c 零差异）。前一次： 2026-10-11 真机反馈只换指纹 de3bc9fc→b10754b3：唯一差为 pages/stock/index.wxml 乔家、平遥三处图 src .webp→.png 并去 webp 属性。前一次： 冻结页三目录指纹；2026-10-11 审核（终审复核 P1-X1/X2）只换指纹 71e40936→de3bc9fc：唯一差为 pages/stock/index.js 的 _renderKpi（先进先出不可靠写待核、负待核收入出行），wxml／wxss 零差异（git diff 155b4ed3 -- miniprogram 只有 stock/index.js、utils/brief.js、utils/kpi.js 三个文件），判定条件不变；10-10 审核合并 K 路后换：e6a92a12→71e40936，唯一差为 K-4 看板对账明细行（diag 折叠区，非首屏）用 item.line 写有价吨／未计价吨（Codex 0003 §一 K-4）；前次 a6fa9440→e6a92a12 为 Pe 路看板动效
let bad = 0; const ng = (k, m) => { bad++; console.log('  ✗ ' + k + ' ' + m); }, ok = (k, m) => console.log('  ✓ ' + k + ' ' + m);

// P1
(function () {
  let PL; try { PL = require(path.join(ROOT, 'utils/planpl.js')); } catch (e) { return ng('P1', '加载失败 ' + e.message); }
  const sp = PL.specPrices([{ cat: '螺纹钢', spec: 'Φ20×12000', weight: 20, pieces: 10, quotePrice: 3300 }, { cat: '螺纹钢', spec: 'Φ16×12000', weight: 5.5, quotePrice: 3000 }, { cat: '螺纹钢', spec: 'Φ18×12000', weight: 0, pieces: 3, quotePrice: 3000 }], [], '2026-10-10');
  const [a, b, c] = sp;
  const m1 = fs.readFileSync(path.join(ROOT, 'utils/planpl.js'), 'utf8');
  const mir = ['cloudfunctions/ai/planpl.js', 'cloudfunctions/api/planpl.js'].filter(f => fs.readFileSync(path.join(REPO, f), 'utf8') !== m1);
  const good = a && a.pcs === '10' && a.wt === '20.000' && b.pcs === '' && b.wt === '5.500' && c.pcs === '3' && c.wt === '' && sp.every(x => !('pw' in x) && !/·/.test(JSON.stringify([x.pcs, x.wt])));
  (good && !mir.length) ? ok('P1', 'specPrices 件 / 吨分字段（10 件 20.000 吨；无件 5.500 吨；吨未填 3 件）；两份镜像一致') : ng('P1', '字段=' + JSON.stringify(sp.map(x => [x.pw, x.pcs, x.wt])) + ' 镜像不一致=' + mir.join(' '));
})();

// P2
(function () {
  const s = rd('pages/detail/index.wxml');
  const row = (s.match(/<view class="s3sh">[\s\S]*?<\/view>\s*<view class="s3p3">/) || [''])[0];
  const good = /class="nmg[^"]*"/.test(row) && /<text class="nmk">件数<\/text><text class="nmv">\{\{item\.pcs\}\}/.test(row) && /<text class="nmk">吨数<\/text><text class="nmv">\{\{item\.wt/.test(row) && !/item\.pw/.test(s);
  // 2026-10-17：2263807d A14 照 G01 预览把详情页 09-29 旧规格三价块（.sp3／s3sh 行）整块删了，规格行不存在也就不会是串；块回来了仍按数格判
  const gone = !/class="s3sh"/.test(s) && !/class="sp3/.test(s) && !/item\.pw/.test(s);
  good || gone ? ok('P2', gone ? '规格三价块已按 A14 删掉，不再有串' : '规格三价行件数 / 吨数排数格') : ng('P2', '规格行还是串：' + row.slice(0, 160).replace(/\s+/g, ' '));
})();

// P3
(function () {
  const w = rd('pages/add-tool/sheets/saleinvoice-sheet/index.wxml'), j = rd('pages/add-tool/sheets/saleinvoice-sheet/index.js');
  const blk = (w.match(/<view class="o1">[\s\S]*?<view class="oamt">/) || [''])[0];
  const good = /class="nmg[^"]*"/.test(blk) && /<text class="nmk">日期<\/text><text class="nmv">\{\{item\.date\}\}/.test(blk) && /<text class="nmk">吨数<\/text><text class="nmv">\{\{item\.weight\}\}/.test(blk)
    && !/item\.sub\b/.test(blk) && !/o\.sub\s*=/.test(j);
  good ? ok('P3', '销项发票弹层候选单日期 / 吨数排数格（公司名单列一行）') : ng('P3', '还是「日期 · 公司 · 吨」串');
})();

// P4
(function () {
  const bads = [];
  for (const f of ['pages/add/index.js', 'pages/settle/index.js', 'pages/add-tool/sheets/settle-sheet/index.js']) {
    const s = rd(f);
    if (/' · 结存 '|' · 本次出 '|' · 超 '/.test(s)) bads.push(f + ' 超卖串');
    if (/核对：一致 '|' · 差异 '|' · 未匹配 '|' · 红冲 '|' · 我方多出 '/.test(s)) bads.push(f + ' 核对串');
  }
  if (!/'\\n结存 ' \+ have\.toFixed\(3\) \+ ' 吨\\n本次出 '/.test(rd('pages/add/index.js'))) bads.push('pages/add/index.js 超卖没改成一数一行');
  for (const f of ['pages/settle/index.js', 'pages/add-tool/sheets/settle-sheet/index.js']) if (!/'\\n核对\\n一致 '/.test(rd(f))) bads.push(f + ' 核对没改成一数一行');
  bads.length ? ng('P4', bads.join('；')) : ok('P4', '超卖提示、结算回填核对三处一数一行');
})();

// P5
(function () {
  const files = [];
  for (const d of ['pages/stock', 'pages/customer', 'components/pg-spot']) for (const n of fs.readdirSync(path.join(ROOT, d)).sort()) files.push(d + '/' + n);
  // 用户 10-12 令「看板和客户也加渐进模糊」授权的唯一差异：客户页与 pg-spot 各一行挂载 + 一行 json 注册；先断言恰好各一处再剔除，其余字节仍按改前指纹
  const MNT = '<fade-blur bar="{{true}}" anchor="156" after="120" />\n', REG = '    "fade-blur": "/components/fade-blur/index",\n';
  // 2026-10-16 红清零：看板 stock 的 js／wxml 里 c4d42546（10-15 用户令：业务经理库存入口只给贸易分公司，salesInv）那几处原文，逐处倒回改前再算指纹；其余字节仍按改前指纹
  const SALESINV = { 'pages/stock/index.js': [['isSalesV: false, salesInv: false, dpRole: false,', 'isSalesV: false, dpRole: false,'], ["      // 2026-10-15 用户令：业务经理的库存功能开了，仅限贸易分公司的业务经理（单位取本机缓存的我，同上 scopeTag）；别的单位、没填单位的一律不开\n      salesInv: r === 'sales' && !!_me && _me.role === 'sales' && String(_me.orgUnit || '') === '贸易分公司',\n", '']], 'pages/stock/index.wxml': [['<view class="grid" wx:if="{{!isSalesV || salesInv}}"><!-- 2026-10-15 用户令：业务经理的库存入口只给贸易分公司的业务经理；格子里其余（进货价、经营周报）业务经理仍不看 -->', '<view class="grid" wx:if="{{!isSalesV}}">'], ['<view class="gi" wx:if="{{priceReady && !bossOnly && !isKeeperV && !isSalesV}}" bindtap="togglePrice">', '<view class="gi" wx:if="{{priceReady && !bossOnly && !isKeeperV}}" bindtap="togglePrice">']] };
  const norm0 = (f, t) => { (SALESINV[f] || []).forEach(([n, o]) => { if (t.split(n).length !== 2) throw new Error(f + ' salesInv 原文不是恰好一处'); t = t.replace(n, () => o); }); return norm1(f, t); };
  const norm1 = (f, t) => { if (f === 'pages/customer/index.wxml' || f === 'components/pg-spot/index.wxml') { if (t.split(MNT).length !== 2) throw new Error(f + ' 挂载不是恰好一处'); return t.replace(MNT, ''); } if (f === 'pages/customer/index.json' || f === 'components/pg-spot/index.json') { if (t.split(REG).length !== 2) throw new Error(f + ' 注册不是恰好一处'); return t.replace(REG, ''); } return t; };
  // 2026-10-17：c4d42546 之后冻结页又有已定或用户令的提交（下面 OKC 七个）。改判三段：
  //   ① c4d42546 那一版的冻结页文件按原归一算指纹仍＝FP（钉住起点）；② c4d42546..HEAD 动过这三处的提交只能是 OKC 里的；③ 工作区与 HEAD 零差异（没提交的改动照旧红）
  const OKC = { '56fc9646': '看板删车流块（用户 10-16 令）', '60f4c53a': 'R14 白屏重载', '748b8901': '看板 K1/K2（用户令）', 'aab144ed': 'B 组库存 S1～S5（客户 logic.js）',
    'eac6b153': '加载提速', 'bf76075c': '看板 d186 回归修复', 'e1f22abc': '死样式收尾 d720',
    // 2026-10-25 问107-06 只登记已定提交（判定条件不变，指纹、工作区零差异、文件清单三条照旧）：d792d88d 问099 用户令「库存是 0 的不显示」、6db513b0 问093-6 用户令「预览通过，带编号写代码」
    'd792d88d': '问099 看板规格结存零库存不显示（用户令）', '6db513b0': '问093-6 看板资金卡用价对账展开区（用户令）',
    // 2026-10-25 问108-20 只登记已定提交（判定条件不变）：983ee781 问108-41 用价对账入口改 fund.rc（问093-6-01 裁定）、efe113a1 问093-6-02 展开区间距与库龄按定稿修正
    '983ee781': '问108-41 用价对账入口公司领导可见（裁定）', 'efe113a1': '问093-6-02 用价对账展开区按定稿修正',
    // 2026-10-25 问108-13/14/15 只登记已定提交（判定条件不变）：8651d34b Fable 裁定——index.wxml 三处条件（fbcard 条件整句改为 fbReady && fundSee、进货价格格与趋势块撤 !bossOnly）＋KPI 副标数格，index.js 加 fundSee，index.wxss 加 .kbgrid 等四条；hero、grid 结构零差异
    '8651d34b': '问108-13/14/15 看板 KPI 副标数格、额度卡按 fundSee、进货价格格撤 !bossOnly（Fable 裁定）',
    // 2026-10-25 问108-16／问108-18 只登记已定提交（判定条件不变）：ba324e88 规格结存点开五格、公司领导运维未结算四格（用户看过预览说开工）；hero、grid 结构零差异
    'ba324e88': '问108-16／18 规格结存点开五格、未结算四格（用户令）',
    '511f9ef9': '问123 看板未结算四格单位进标签（用户报排版错误）', 'dcc34c0a': '问139 盘螺件数记 0／问142 .kmask 透明（用户令）',
    // 2026-10-28 问150 补登（判定条件不变）：8ce6d5f4 问146 全站万元精简（授权改看板三文件，ae85cfb1 已改钉别处守卫）、f73ae50d 问108-P 第二轮资金卡六格半屏（用户看过预览开工）
    '8ce6d5f4': '问146 万元精简（授权改看板）', 'f73ae50d': '问108-P 资金卡六格半屏与本月利润半屏（用户令）',
    '9043bf07': '问108-P 本月利润半屏混元句接 qMoneyHint（审核裁定，只加调用 5 行，wxml／wxss 零差异；eec91ba4 的前一提交）',
    'eec91ba4': '问108-P 本月利润半屏混元句并修竞态（审核裁定，stock/index.js 仅 openKpi 利润段，wxml／wxss 零差异）',
    // 2026-11-03 问495 Fable 裁：看板后续提交均有用户定稿——问426 乙、问431/432、问445「用这个，但是数字间距不对。要上下左右居中」、问447「方案一」、问416／418；只登记已定提交（判定条件不变，下面另加定稿点检查）
    'b0548f24': '问416／418 看板代办按被代办人判单位筛选（用户令）', '75956c17': '问431/432 未结算条中性白玻璃四列（用户定稿）', 'c7ba817d': '问445 未结算条上下左右居中（用户令）',
    'abb04ffe': '问426 乙 预付额度两块合一（用户定稿）', '4f3a96a2': '问447 方案一 月进出去翻牌（用户定稿）', '8643e5f2': '问426 乙续 各批一行定稿原文', 'ab0b72d7': '合并 q426', 'cac49466': '合并 q447', 'ee5d61f8': '合并 q431',
    '6d5efe38': '二轮修1102 项4 问426 乙资金块照定稿', 'c82c1a55': '二轮修1102 项5 问447 方案一照整屏', '277fb52f': '二轮修1102 项6 未结算条待核 N', '3147fda6': '二轮补1102 项4 资金块两条线', '07847c9f': '二轮补1102 项4 下排三格 36rpx／600',
    // 2026-10-29 问155-02 补齐问108-P4 定稿（判定条件不变）：只登记已定提交；看板首屏 wxml 与 a051a14e 零差异（d3842／d3855 逐行核）
    '55538a5d': '问108-P4 本月利润半屏三格公式＋2×2 数格＋混元玻璃块＋合计（用户看过预览的定稿，只动 kmask 半屏）',
    'b62b05dd': '问108-P4 补回利润公式待核格负值标签（d1754 口径）',
    // 2026-10-29 问108-P 补三（判定条件不变）：单号下客户名在云函数；stock 仅 wxss 公式三格 320pt 单行
    'a8e71caf': '问108-P 补三 公式三格 320pt 单行（仅 .kxeq／.kxop／.kxel 三处样式，看板首屏零差异）',
    '760f3b64': '10-29 用户令 看板未结算四格居中（仅 .ust 四条样式，首屏 wxml 零差异）',
    // 2026-10-30 10-30 用户令：寄存货进智能体（问200-10）；集采分公司关于资金的任何东西不再显示、本部留着带钱（只动 cloudfunctions/aitrade 与 lab，miniprogram 零差异）
    'cc0fbd85': '10-30 用户令：寄存货进智能体（问200-10）；集采分公司关于资金的任何东西不再显示、本部留着带钱（只动 cloudfunctions/aitrade 与 lab，miniprogram 零差异）',
    // 2026-10-31 问199-己 登记（判定条件不变）：看板按人换数，用户 10-30「问199-己 看板按人换数」预览 v4 通过；首屏结构不动，只加三本账筛选条与 !noMoney 条件
    'f5576201': '问199-己 看板按人换数（用户 10-30 看过预览 v4 通过；首屏结构不动，加三本账筛选条、资金模块按 noMoney 不渲染）',
    '15562093': '问329 三本账筛选条改灰轨道分段（用户通过；仅 .bookbar／.bkpill，首屏结构不动）',
    '82fe878a': '补7 集采看板未结算／未核发票胶囊并入 noMoney（只加 !noMoney 三处，用户通过，审核令）',
    'ea4a5693': '问335 看板利润块三数格、周转两卡各两格、去进度条（用户通过，审核令；首屏利润块结构按预览重做）',
    // 问499 用户令改看板，审核 11-03 准重钉：只登记 b8412abe3（问499 看板丙甲），判定条件不变
    'b8412abe': '问499 看板丙甲（用户令；审核 11-03 准重钉）',
    // 问583：重钉，P5 已定名单加四个看板 stock 提交（用户点名改看板 stock 页），判据（起点指纹、工作区零差异、文件清单）不变
    '0a989821': '问548 价格走势半屏行距（用户点名；首屏 dp-row 只报不改）0a989821d',
    'adaeb4d2': '问549 月进出三格居中、侧距对齐卡片（用户点名）adaeb4d29',
    '56035a3f': '问550 所选账跟到读接口（stock/index.js 加 CURBOOK 三行，首屏结构不动）56035a3ff',
    '694f4568': '问564 三本账都给每日指导价·报价与进货价趋势（用户点名）694f45689',
    // 问595②：P5 已定名单加 0d738caae（用户令去账本均价列），判据不变
    '0d738caa': '问595② 看板规格结存展开区去「账本均价」列（用户「不要均价，还是先进先出」）0d738caae',
    // 问1098／审核 11-16 令：照问583／595 先例，P5 已定名单逐个对台账用户原话后登记（下列），判据不变；c02eb65e1（问1082-08 盘螺出超入）台账只有「审核定 A、攒到用户醒后发」，无用户看过预览说通过的原话，不登记，P5 仍红
    'ddd88acc': '问770 去成本类加权均价与保本价显示（用户 11-08 真机图原话「保本价那块儿，不要显示，因为现在不能说加权均价」）',
    '637abb07': '问770 审核追加：规格展开区去「差额」格（同问770 用户令的加权口径，找全同类）',
    'cf2257c4': '问795 半屏开着藏浮动问AI（用户原话「为什么半屏弹窗的情况下，还有圈住的那个小人」；同批 796／797 随问795 落地）',
    '91e916b1': '问808 库存页库龄分档标签（用户 11-08 真机截图原话「全是乱的」）',
    '055d38d0': '问805 看板规格结存点行弹批次半屏（用户 11-08 原话「不是要把哪一批进的直接半屏显示吗？」）',
    '8ac55a20': '问805 合并前补做（同问805）',
    'bcca786f': '问805 退回修列位（同问805）',
    'fa44e793': '问810 全站涨跌色统一（用户 11-08 原话「为什么颜色不一样？」）',
    '36fde605': '问810c 涨跌 token（同问810）',
    '357ff85f': '合并 m1108-q808（问808，只合并）',
    '7e655b5b': '合并 m1108-q810c（问810，只合并）',
    '91212766': '问806 全站半屏右上关闭钮（用户原话「所有半屏显示右上角都加个关闭半屏的按钮图标」，11-08 看预览答「可以」）',
    '05265862': '问806 返工：关闭钮按定稿预览对齐（同问806）',
    '82c7f5bf': '问806 二次返工（同问806）',
    '9cff72d3': '问820 看板待核只算缺的部分（用户 11-08 原话「为什么没有进价？查这个问题」）',
    '4b3a33de': '问821 看板删「未核发票」胶囊（用户原话「去掉」）',
    'd7fedcfa': '问837 补做：库存页返回链（用户 11-09 原话「那个对应的页面应该有个返回的」）',
    '49776675': '问879 领导库存也得导出（用户令「领导库存也得导出」）',
    '4e516807': '问929-01／03 看板材质与数格（用户 11-11 真机原话「完全没有设计的效果」）',
    '5cdec09d': '问971 分享菜单只关朋友圈（用户原话「这个功能怎么又不能用了？」）',
    '02f0dbcd': '问1021-10 看板最近单据入库行数格（用户看过 渲染/问1021 预览）',
    'a8220644': '问1021-12 看板最近单据数格（同问1021）',
    'a382cf83': '问1021-13 看板日历票内边距 8rpx（同问1021）',
    'e4374318': '问1021-14 看板日历票内边距 8rpx（同问1021）',
    'bd5c6958': '问1021-12 返修（同问1021）',
    '8a8393e1': '问1004-35 前端半：单位名取自 orgunits（用户 11-12 令三家单位数据隔离）',
    '77a4a353': '问1025／问1026 前端半：账本清单按岗位＋单位（用户 11-13 原话）',
    'b149b6f6': '问1025 收尾：主包余量压缩（同问1025）',
    '922ce6fa': '问1030／问1045 库存导出图抬头按账写（用户 11-13 原话「要写清楚是哪个分公司的库存」）',
    '071e364c': '问1050 看板 bookTabs 恢复按被代办人岗位（审核查出 b149b6f68 压缩不同义，恢复问1025 用户口径；d6520 STOCK_OK 已登记同一提交）',
    'b191a08b': '问1061-03 青底字收尾（用户 11-13 原话「为什么还是青底配青字？」）',
    '1ec40640': '问1024-13／问1061-03 补（用户 11-13 看 Claude 真截图令、问1061）',
    'f35c17b0': '问1067／1070／1071／1076／1077 看板指导价卡加行情分析滚动条（用户 11-14 原话「行情分析塞到这块儿，滚动播放，点开再去对应的页面」）',
    '27a6dcab': '问1067 退回五处（同问1067）',
    '6121af0d': '问1075 观点条方向词与标题同源（问1067 返修，审核本机代码审查；d6520 STOCK_OK 已登记）',
    '74d6e5a0': '问1094-01～06、问1095-01 看板空白修复（用户 11-16 真机截图「看板显示不出来」）',
    'c02eb65e': '问1082-08 库存-盘螺-320／375 渲染（引问1089：11-15 问1089-01 作图停掉16张预览重出、问1088-01／02 改为不出预览；问1089-03 终渲 ea16a521e 已发用户）',
    '16c4e298': '问1096-01/02 页签页 onShow 刷底栏高亮（用户 11-16 原话「再检查其他页面有无操作类问题」）',
    // 2026-11-20 问1169⑨：d1313 登记 11-11～11-17 已合并、已有问号的看板提交（审核已合；只登记已定提交，判据不变）
    '32fcbeef': '问909续：看板 load 参数不是函数时不再调用', 'a4fb1e04': '问1104-01～08：青底字改深灰 #4A4F4E',
    '767be72a': '问1093-12（问972）：看板灰字改可点短标半屏', '63f58ebf': '问1125：库管看板三卡',
    '624eed7a': '问1147：盘螺磅差取数两行', 'b7a60d4f': '问1153：贸易分公司物采、业务经理看板自营／本部两段', 'b88c39a3': '问1166：全站不显待核／磅差／‰',
    // 2026-11-21 问1189-04：登记行情滚动条独立一条（预览已批）；b8dff728／2c25ab28 是问1196-05 先落后撤的一对，净差零
    // 2026-11-22 问1167-01／问1293-02：P5 已定名单加三个看板 stock 提交（逐个对台账：问1300-06 用户令换账立即刷新、问1257 看板规格结存对齐、问1253 新闻半屏）；名单外提交仍红
    '856c6f6c': '问1300-06/08/10：换账立即刷新（账本世代＋页面 onShow）', '4441cd9d': '问1257：看板规格结存、流水台账规格名拆段对齐', '8fa81d73': '问1253：热点／政策新闻半屏大卡片＋详情页',
    '2d4b0006': '问1189-04：行情滚动条挪出指导价卡独立一条黄玻璃', 'b8dff728': '问1196-05/06（已整笔撤回）', '2c25ab28': '问1169：撤回 b8dff7280'
  };
  const C0 = 'c4d42546', DIRS = ['pages/stock', 'pages/customer', 'components/pg-spot'].map(d => ':(top)miniprogram/' + d);
  const gx = a => require('child_process').execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
  const h = crypto.createHash('md5'); files.forEach(f => h.update(f + '\0' + norm0(f, gx(['show', C0 + ':miniprogram/' + f])) + '\0'));
  const fp = h.digest('hex');
  const later = gx(['log', '--format=%h', '--abbrev=8', C0 + '..HEAD', '--'].concat(DIRS)).split('\n').filter(Boolean), stray = later.filter(c => !OKC[c.slice(0, 8)]);
  const dirty = gx(['status', '--porcelain', '--'].concat(DIRS)).trim();
  const listSame = gx(['ls-tree', '--full-tree', '--name-only', 'HEAD'].concat(DIRS.map(d => d.replace(':(top)', '') + '/'))).split('\n').filter(Boolean).map(x => x.replace(/^miniprogram\//, '')).sort().join() === files.slice().sort().join();
  fp === FP && !stray.length && !dirty && listSame ? ok('P5', '冻结页 ' + files.length + ' 个文件：起点指纹一致（' + fp.slice(0, 8) + '），之后只有已定提交 ' + later.length + ' 个，工作区零差异')
    : ng('P5', '冻结页文件变了：起点指纹 ' + fp + '；不在已定名单的提交 ' + (stray.join(',') || '无') + '；工作区 ' + (dirty || '干净') + '；文件清单' + (listSame ? '同' : '不同'));
})();

// 11-03 问495 Fable 裁：定稿点检查（比起点指纹更严，只加不减）——问445 未结算条数字居中、问447 方案一三列等分左对齐、问426 乙数格 36rpx／600
(function () {
  const w = fs.readFileSync(path.join(ROOT, 'pages/stock/index.wxss'), 'utf8');
  const has = (re, m) => re.test(w) ? ok('P6', m) : ng('P6', m + '：不成立');
  has(/\.ust\{[^}]*justify-content:center;[^}]*align-content:center;[^}]*padding:24rpx 0/, '问445 未结算条内容上下左右居中（justify/align center、对称内距）');
  has(/\.ust \.uc\{[^}]*text-align:center/, '问445 未结算四格数字居中');
  has(/\.fbare\{[^}]*font-size:36rpx;[^}]*font-weight:600/, '问426 乙 资金块下排数字 36rpx／600');
  const bad2 = (w.match(/(?:margin|padding)[a-z-]*:[^;}]*\d+\.\d+rpx/g) || []).length;
  bad2 === 0 ? ok('P6', '看板 wxss 间距无小数 rpx（非 8 倍数＝0）') : ng('P6', '看板 wxss 间距含小数 rpx ' + bad2 + ' 处');
  const z = require('child_process').execSync('git diff 856c6f6cd -- ":(top)miniprogram/utils/role.js" ":(top)miniprogram/pages/stock"', { cwd: ROOT, encoding: 'utf8' });
  // 问1167-01／问1293-02：基线 2d4b00066 → 856c6f6cd（含问1300-06／1257／1253 三个已定 stock 提交）；role.js 从旧基线到新基线只许少 custstock 一条（问1184-02 删寄存货入口），其他任何差异仍红
  const rl = require('child_process').execSync('git diff -U0 2d4b00066 856c6f6cd -- ":(top)miniprogram/utils/role.js"', { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(x => /^[-+]/.test(x) && !/^(---|\+\+\+)/.test(x));
  const roleOk = rl.length === 1 && /^-  custstock: \{ path: '\/pages\/unitstock\/index',\s+text: '单位寄存货', icon: 'spot' \},$/.test(rl[0]);
  z === '' && roleOk ? ok('P6', '看板整页与 ROLE_TABS 对 856c6f6cd 零差异、role.js 较旧基线只少 custstock 一条（问1167-01／1293-02；前钉 2d4b00066；问1169⑨：重钉，前钉 16c4e2987，改为已登记名单里最新一个 b88c39a3d 问1166，只换基线、判据不变；问1098：重钉，前钉 0d738caae，改为已定名单里最新一个 16c4e2987 问1096-01/02，只换基线、判据不变；问595②：重钉，前钉 694f45689，因用户令「不要均价，还是先进先出」去看板规格结存展开区「账本均价」列改 stock 页（提交 0d738caae），只换基线，判据不变；问583：重钉，前钉 b8412abe3，因问548/549/550/564 用户点名改 stock 页，提交 0a989821d adaeb4d29 56035a3ff 694f45689）') : ng('P6', '看板或 role.js 对 856c6f6cd 有差异或 role.js 不止少 custstock 一条');
})();

console.log(bad ? `❌ d1313 ${bad} 项不通过` : '✅ d1313 全部通过');
process.exit(bad ? 1 : 0);
