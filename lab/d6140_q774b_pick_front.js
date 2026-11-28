// -*- coding: utf-8 -*-
// 2026-11-08 问774b：逐批取批前端（pickview 整理 + 审批页组件 + 提计划页带出）静态与算例演练
const fs = require('fs'), path = require('path');
const R = p => path.join(__dirname, '..', 'miniprogram', p);
const rd = p => fs.readFileSync(R(p), 'utf8');
const PV = require(R('utils/pickview.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\n【d6140】问774b 逐批取批前端');

// 一、格式：元 2 位千分位、吨 3 位、负数用「−」
ok(PV.m2(750250) === '7,502.50', 'm2 750250 分 → 7,502.50');
ok(PV.m2(-98500) === '−985.00', 'm2 负数 → −985.00');
ok(PV.m2(0) === '0.00' && PV.m2(5) === '0.05', 'm2 零与不足一元');
ok(PV.m2(null) === '' && PV.m2('x') === '', 'm2 算不出回空（反例：不输出 NaN）');
ok(PV.t3(25000) === '25.000' && PV.t3(1) === '0.001', 't3 毫吨 → 3 位吨');

// 二、整理：预览数 7,502.50 / 672.75 / 2,779.75
const al = (code, d, unit, milli, days, gross, int, net) => ({ code, inDate: d, unitFen: unit, milli, days, grossFen: gross, interestFen: int, netFen: net,
  grossFormula: { milli, priceFen: 345000, unitFen: unit }, interestFormula: { milli, days, rateFen: 45 } });
const pick = { rateFen: 45, specs: [{ spec: 'Φ18', qtyMilli: 50000, priceFen: 345000, verdict: 'ok', same: false,
  fifo: { grossFen: 750250, interestFen: 67275, netFen: 277975, allocs: [al('RK-A001', '2026-10-01', 331000, 25000, 27, 350000, 30375, 319625), al('RK-A002', '2026-10-05', 340000, 25000, 23, 400250, 36900, 363350)] },
  profit: { grossFen: 100, interestFen: 50, netFen: 50, allocs: [al('RK-A002', '2026-10-05', 340000, 25000, 23, 100, 50, 50)] },
  breakeven: { grossFen: 90, interestFen: 50, netFen: 40, allocs: [al('RK-A001', '2026-10-01', 331000, 25000, 27, 90, 50, 40)] } }] };
const B = PV.buildBoard(pick, null, { 'Φ18': '螺纹钢 HRB400E Φ18×9000' });
ok(B.ok && B.cells.length === 3, '盈亏对照三格');
ok(B.cells[0].v === '7,502.50' && B.cells[1].v === '672.75' && B.cells[2].v === '2,779.75', '三格数＝7,502.50 / 672.75 / 2,779.75');
ok(B.cells[2].tap === false && B.cells[0].tap === true && B.cells[1].tap === true, '前两格可点、扣运费利息后不可点');
ok(B.specs[0].name === '螺纹钢 HRB400E Φ18×9000' && B.specs[0].rows.length === 2, '规格全名按前缀补、逐批行 2 条');
ok(B.sheets.gross.rows[0].f === '25.000 吨 × （3,450.00 − 3,310.00）', '毛利算式逐批：吨 × （售价 − 采购价）');
ok(B.sheets.fund.rows[0].f === '25.000 吨 × 27 天 × 0.45 元/吨/天', '利息算式逐批：吨 × 天 × 元/吨/天');
ok(B.plans[0].mode === 'cards' && B.plans[0].cards.length === 2 && B.plans[0].cards[0].on, '两案并排默认选盈利方案');
ok(B.plans[0].kou.length === 2 && /先进先出/.test(B.plans[0].kou[1].t), '两个口径：决策方案＋先进先出');
// 亏损档、选用保本方案
const lp = JSON.parse(JSON.stringify(pick)); lp.specs[0].verdict = 'bothLoss'; lp.specs[0].profit.netFen = -98500; lp.specs[0].profit.allocs[0].netFen = -98500;
const L = PV.buildBoard(lp, null, {});
ok(L.plans[0].mode === 'loss' && L.plans[0].banner.pn === '−985.00', '两案都亏损：红条 + 净盈亏 −985.00');
ok(L.plans[0].rows[0].neg === true && L.plans[0].rows[0].toneText === '亏损', '亏损批标亏损（反例：不标盈利）');
const C = PV.buildBoard(pick, { chosen: 'breakeven' }, {});
ok(C.plans[0].cards.filter(c => c.on).length === 1 && C.plans[0].cards[1].on, '领导已选保本方案时只亮保本一张');
// 没数据不渲染（反例）
ok(PV.buildBoard({ specs: [] }, null, {}).ok === false && PV.buildBoard(null, null, {}).ok === false, '无 pick 不出块');

// 三、提计划页：默认保本方案，可换盈利方案
const D = PV.buildDraftCards({ rateFen: 45, specs: [Object.assign({}, pick.specs[0], { firstBatch: { code: 'RK-A001' } })] }, {}, {});
ok(D.length === 1 && D[0].plan === 'breakeven' && D[0].canSwap && D[0].swapText === '换盈利方案', '提计划默认带保本方案并可换盈利方案');
ok(PV.buildDraftCards(pick, { 'Φ18': 'profit' }, {})[0].plan === 'profit', '换方案后切到盈利方案');
ok(PV.buildDraftCards({ specs: [{ spec: 'x', verdict: 'unavailable' }] }, {}, {}).length === 0, '不可算的规格不带出（反例）');

// 四、静态：不出均价；数格；不用「·」串数字；岗位闸；冻结区不动
const files = ['utils/pickview.js', 'pages/detail/pickboard/index.wxml', 'pages/detail/pickboard/index.js', 'pages/detail/pickboard/index.wxss'];
files.forEach(f => { const s = rd(f).replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, ''); ok(!/均价|平均|avg/i.test(s), f + ' 无均价／平均'); });
ok(!/·/.test(rd('pages/detail/pickboard/index.wxml')), 'pickboard wxml 无「·」串数字');
ok(/class="pk-k"/.test(rd('pages/detail/pickboard/index.wxml')) && /pk-rg/.test(rd('pages/detail/pickboard/index.wxml')) && /grid-template-columns|flex:\s*1/.test(rd('pages/detail/pickboard/index.wxss')), 'pickboard 用数格（标签在上、数字在下、列对齐）');
ok(!/prefers-color-scheme|dark/i.test(rd('pages/detail/pickboard/index.wxss')), 'pickboard 无深色模式');
const dj = rd('pages/detail/index.js');
ok(/function pickOf[\s\S]{0,200}\['admin', 'boss', 'sales'\]\.indexOf\(getRole\(\)\) < 0\) return null/.test(dj), '审批页只给 admin／boss／sales 渲染 pick（客户／库管／采购不渲染）');
ok(/wx:if="\{\{pickOn\}\}"/.test(rd('pages/detail/index.wxml')) && !/noMoney/.test(rd('pages/detail/index.wxml')), '审批页块只受 pickOn 闸，不再按单位 noMoney 去钱（问1184-03）');
ok(/role !== 'sales' && role !== 'admin' && role !== 'boss'/.test(rd('pages/plan/index.js').split('pickRefresh()')[1] || ''), '提计划页只有 sales／admin／boss 去问');
ok(/wx:if="\{\{pickCards\.length\}\}"/.test(rd('pages/plan/index.wxml')) && !/noMoney/.test(rd('pages/plan/index.wxml')), '提计划块只受 pickCards 闸，不再按单位 noMoney 去钱（问1184-03）');
ok(/bothLoss/.test(dj) && /提交领导确认/.test(dj), '两案都亏损：非领导主按钮「提交领导确认」');
ok(/args\.chosen = opts\.chosen/.test(rd('utils/planActs.js')), '批准带上选用方案 chosen');
// 问774b 渲染核退回四项的静态钉
{
  const pw = rd('pages/detail/pickboard/index.wxml'), ps = rd('pages/detail/pickboard/index.wxss');
  ok(/<text class="pk-sel" wx:if="\{\{c\.same\}\}">两案相同<\/text>/.test(pw) && /<text class="pk-sel" wx:if="\{\{c\.on\}\}">选用<\/text>/.test(pw), '两案相同与选用各自独立 wx:if，不互斥');
  ok(!/wx:elif="\{\{c\.same\}\}"/.test(pw), '反例：不再有 same 挂在 on 的 elif 上');
  ok(/\.pk-pnn\{[^}]*text-overflow:ellipsis[^}]*white-space:nowrap/.test(ps) && /\.pk-pnq\{[^}]*white-space:nowrap/.test(ps) && /\.pk-ph\{[^}]*flex-wrap:nowrap/.test(ps), '方案标题行：规格名省略号、吨数不换行、整行不换');
  ok(/\.pk-c\{[^}]*padding:8rpx 16rpx/.test(ps), '数格左右内距 16rpx，标签不贴分隔线');
  const pj = rd('pages/plan/index.wxss'), pjx = rd('pages/plan/index.wxml');
  const blk = pjx.slice(pjx.indexOf('问775：提计划自动带出'), pjx.indexOf('问597（预览 7、8）'));
  ok(blk.length > 200 && blk.length < 4000 && blk.indexOf('class="pkd"') >= 0, '问775：截取的带批块范围有效（终点锚点不丢）');
  ok(/class="pkdt"[\s\S]*pc\.name[\s\S]*pc\.qty[\s\S]*class="pkdk /.test(blk), '问775：规格名与吨数在卡外标题行，卡在其后');
  ok(/class="pkdh"[\s\S]*已带出该先出的批[\s\S]*class="pkdp /.test(blk), '问775：卡头 粗体标题 ＋ 右上方案胶囊');
  ok(/class="pkdc"><text class="pkdl">批次[\s\S]*入库日期[\s\S]*吨数（吨）/.test(blk) && !/<table|表头/.test(blk), '问775：每批一行三格数格（标签在上数字在下），无表头表格');
  ok(/class="pkdi"[\s\S]*class="pkds"/.test(blk) && /class="pkdf"/.test(blk), '问775：底行提示在左、按钮在右同一行');
  ok(!/class="card/.test(blk), '问775：带批块不套 card');
  ok(/\.pkdn\{[^}]*flex:1[^}]*\}/.test(pj) && !/\.pkdn\{[^}]*text-overflow/.test(pj), '问775：规格名不用省略号');
  ok(/\.pkdi\{[^}]*flex:1[^}]*min-width:0/.test(pj) && /\.pkds\{[^}]*flex-shrink:0[^}]*min-height:88rpx/.test(pj) && /\.pkdf\{[^}]*display:flex/.test(pj) && !/\.pkdf\{[^}]*flex-direction:column/.test(pj), '问775：提示 flex:1＋min-width:0 可换行、按钮不缩且热区 ≥88rpx、底行不拆两行');
  ok(/\.pkdc \+ \.pkdc\{[^}]*border-left/.test(pj), '问775：数格列用竖线对齐');
  ok(/\.pkdp\{[^}]*border-radius:999rpx/.test(pj) && !/\.pkdp(\.[a-z]+)?\{[^}]*background:#/.test(pj), '问775：胶囊染色玻璃、无实心色');
  // 作图复核退回五条（落地值取 8 的倍数）
  ok(/\.pkdp\{[^}]*padding:0 16rpx[^}]*height:40rpx[^}]*font-weight:600/.test(pj) && /\.pkdp\.breakeven\{[^}]*--pk-fg:#96601F[^}]*--pk-bg:#E5D5B8[^}]*color:var\(--pk-fg\)[^}]*background:var\(--pk-bg\)/.test(pj) && !/\.pkdp\.breakeven\{[^}]*color:var\(--(warnfg|amber)/.test(pj), '胶囊：高 40rpx、内距 16rpx、字重 600；保本方案字色 #96601F、底 #E5D5B8 取预览定稿值，写成本卡局部变量（全局 --warnfg 被 .v 版覆盖成灰橄榄，不取）');
  ok(/\.pkdk\{[^}]*padding:16rpx 32rpx 16rpx/.test(pj) && /\.pkdh\{[^}]*margin-bottom:0/.test(pj), '卡内左右 32rpx、上下 16rpx（卡头到卡顶、到首行各收 8rpx；卡底按钮距底取预览约 24rpx，含热区 12rpx 余量）');
  // 问1081-26：行距收紧后的现行写法——批次块下距 8rpx（.pkdb），格内上下 8rpx、左右 16rpx（.pkdc），行本身不再带 padding
  ok(/\.pkdb\{padding:0 0 8rpx;\}/.test(pj) && /\.pkdc\{[^}]*padding:8rpx 16rpx;/.test(pj) && !/\.pkdr\{[^}]*padding/.test(pj), '批次行距收紧（块下距 8rpx、格内上下 8rpx 左右 16rpx，行不带内距）');
  ok(/\.pkds\{[^}]*min-height:88rpx[^}]*\}/.test(pj) && !/\.pkds\{[^}]*background/.test(pj), '热区外层 ≥88rpx 且不上色');
  ok(/\.pkdsb\{[^}]*height:64rpx[^}]*padding:0 32rpx[^}]*font-weight:600[^}]*color:var\(--cel-ink\)[^}]*--pk-b1:#A9D0C6;\s*--pk-b2:#8FB5AB;\s*background:linear-gradient\(180deg,var\(--pk-b1\),var\(--pk-b2\)\)/.test(pj) && !/\.pkdsb\{[^}]*(box-shadow|border(?!-radius)|backdrop|width:\d|rgba|--kbp|--khp|--krh)/.test(pj), '换方案钮：视觉 64rpx、内距 32rpx、字 600 青底深灰 --cel-ink（问1061-02：青底字一律深灰，不再近黑绿）、偏灰青瓷平面渐变（#A9D0C6→#8FB5AB 卡内局部变量），无描边环无外阴影，不写死宽度、无新造色、不再用近白 --kbp');
  ok(/class="pkds"[^>]*><view class="pkdsb">\{\{pc\.swapText\}\}<\/view><\/view>/.test(blk), '换方案钮外层热区＋内层视觉胶囊');
  // 距保本天数：只在 ≤7 天出「该出了」
  const dr = (tier, mg) => PV.buildDraftCards({ rateFen: 45, specs: [{ spec: 'x', verdict: 'ok', same: false, qtyMilli: 1000, firstBatch: { code: 'RK-A002' },
    profit: { grossFen: 1, interestFen: 1, netFen: 1, allocs: [al('RK-A002', '2026-10-28', 1, 1000, 1, 1, 1, 1)] },
    breakeven: { grossFen: 1, interestFen: 1, netFen: 1, allocs: [Object.assign(al('RK-A002', '2026-10-28', 1, 1000, 1, 1, 1, 1), { tier, marginFen: mg })] } }] }, {}, {})[0].hint;
  ok(dr('near', 207) === 'RK-A002 距保本 4.6 天，该出了', '距保本 4.6 天（≤7）出「该出了」');
  ok(dr('near', 315) === 'RK-A002 距保本 7.0 天，该出了', '恰 7.0 天仍出（边界）');
  ok(dr('near', 20000) === '', '反例：余量折 444.4 天即使服务端标 near 也不出「该出了」');
  ok(dr('near', 316) === '', '反例：7.02 天不出');
  ok(PV.buildDraftCards({ rateFen: 45, specs: [{ spec: 'x', verdict: 'ok', same: false, qtyMilli: 1000, firstBatch: { code: 'RK-A002' }, profit: { grossFen: 1, interestFen: 1, netFen: 1, allocs: [al('RK-A002', '2026-10-28', 1, 1000, 1, 1, 1, 1)] }, breakeven: { grossFen: 1, interestFen: 1, netFen: 1, allocs: [Object.assign(al('RK-A002', '2026-10-28', 1, 1000, 1, 1, 1, 1), { tier: 'profit', marginFen: 20000 })] } }] }, {}, {})[0].canSwap === true, '盈利档不出提示语但「换盈利方案」仍在（底行只留右侧胶囊）');
  ok(dr('profit', 20000) === '' && dr('profit', 207) === '', '反例：盈利档（如 444 天）不出提示语');
  ok(dr('at', 0) === 'RK-A002 已到保本线，该出了' && dr('below', -5) === 'RK-A002 已低于保本线，该出了', 'G30 四档：已到保本线／已低于保本线照出');
}
// 闻喜库一字不动：本分支相对基线 42f57d4ef 在 pages/wxtask 无差异
const { execSync } = require('child_process');
// 2026-11-14 问1081-26 重钉（同 d3720 问1081-13 做法）：基线 42f57d4ef 之后 pages/wxtask 只准有问1017「闻喜库出货单位」两个提交（b1a54d8ea、9361c6ecf），
//   差异恰为 index.js +4、index.wxml +2、index.wxss +4，且必须逐字等于 9361c6ecf 时的差异；多出任何提交或改动判红。
const gitO = a => { try { return execSync('git ' + a, { cwd: path.join(__dirname, '..'), maxBuffer: 1 << 26 }).toString(); } catch (e) { return 'ERR'; } };
{ const W = 'miniprogram/pages/wxtask', now = gitO('diff 42f57d4ef -- ' + W), allow = gitO('diff 42f57d4ef 9361c6ecf -- ' + W);
  const logs = gitO('log --format=%h 42f57d4ef..HEAD -- ' + W).trim().split('\n').filter(Boolean).map(x => x.slice(0, 9)).sort().join(',');
  const ns = gitO('diff --numstat 42f57d4ef -- ' + W).trim().split('\n').sort().join('|');
  ok(now !== '' && now === allow && logs === ['9361c6ecf', 'b1a54d8ea'].sort().join(',') && gitO('status --short -- ' + W).trim() === '', 'pages/wxtask 相对基线只有问1017 出货单位两个提交（b1a54d8ea、9361c6ecf）');
  ok(ns === ['4\t0\t' + W + '/index.js', '2\t0\t' + W + '/index.wxml', '4\t0\t' + W + '/index.wxss'].sort().join('|'), 'pages/wxtask 差异行数恰为 js +4、wxml +2、wxss +4'); }
console.log(bad ? '\n❌ 有 ' + bad + ' 项不过' : '\n✓ d6140 全过');
process.exit(bad ? 1 : 0);
