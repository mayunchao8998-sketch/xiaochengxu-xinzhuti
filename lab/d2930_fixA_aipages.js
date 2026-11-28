// d2930 补修A（AI 页相关）：C02／C07／P051／N15-v3 空态／重做-23b／23c／G06／G08／G13／G16／G20／问066-1
// 每条：正例照预览图的结构；反证＝把关键一处改回去，检查必须变红
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0, n = 0;
const ok = (name, c) => { n++; if (!c) { console.log('✗ ' + name); bad++; } };
const red = (name, fn, src, a, b) => { const t = src.replace(a, b); n++; if (t === src) { console.log('✗ 反证找不到：' + name); bad++; return; } if (fn(t)) { console.log('✗ 反证没变红：' + name); bad++; } };
const AW = rd('miniprogram/pages/aiask/index.wxss'), AJ = rd('miniprogram/pages/aiask/index.js'), AX = rd('miniprogram/pages/aiask/index.wxml');
// C07 行高与字号
const c07 = s => /\.atx\{[^}]*line-height:1\.73/.test(s) && /\.att\{[^}]*font-size:32rpx[^}]*line-height:48rpx/.test(s);
ok('C07 .atx 行高 1.73、.att 32rpx/48rpx', c07(AW)); red('C07', c07, AW, 'line-height:1.73', 'line-height:1.5');
// C02 plain 卡现码已落地（锚点）
ok('C02 .acard.plain 已存在', /\.acard\.plain\{/.test(AW));
// 问066-1 回底钮已落地（锚点）
ok('问066-1 回底钮 .toend/.toar 已存在', /\.toend\{/.test(AW) && /\.toar\{/.test(AW));
// P051 结果未明
const p051 = s => /if \(err && err\.unknown\) \{[^}]*apiAlert\('', err, \{ form: true \}\)/.test(s);
ok('P051 提交计划结果未明走共用三条出路（带填的内容都还在）', p051(AJ)); red('P051', p051, AJ, "apiAlert('', err, { form: true })", "void 0");
// 23b／23c
['aimem', 'remindcfg'].forEach(pg => { const w = rd('miniprogram/pages/' + pg + '/index.wxml'), s = rd('miniprogram/pages/' + pg + '/index.wxss'), j = rd('miniprogram/pages/' + pg + '/index.js');
  const f = x => /class="ric \{\{item\.ic\}\}"/.test(x);
  ok(pg + ' 行首圆形图标', f(w) && /\.ric\{[^}]*border-radius:50%/.test(s) && /ic:/.test(j)); red(pg, f, w, 'class="ric {{item.ic}}"', 'class="x"'); });
// N15-v3 空态
const hw = rd('miniprogram/pages/aiask/hist/index.wxml');
const n15 = s => /还没有聊过/.test(s) && /去问一个/.test(s);
ok('N15-v3 空态：还没有聊过＋去问一个', n15(hw) && !/暂无历史对话/.test(hw)); red('N15', n15, hw, '去问一个', '知道了');
// G06
const PL = require('../cloudfunctions/api/planpl.js');
const pl4 = { status: 'ok', saleFen: 1000000, fifoGrossFen: -20000, cogsFen: 1020000, specs: [{ avg: 984.8, fen: 590880, pM: 6000 }, { avg: 984.8, fen: 393920, pM: 4000 }] };   // 问894-12：整规格成本按「总分×本单毫吨÷有价毫吨」，规格要带 fen／pM
const g = PL.calcG06(pl4, { rows: [{ weight: 6 }, { weight: 4 }] }, {});
ok('G06 calcG06 出六格所需：吨数 10.000、整规格成本、金额', g.status === 'ok' && g.tons === 10 && g.saleFen === 1000000 && g.wholeCostFen === Math.round(984.8 * 6 * 100) + Math.round(984.8 * 4 * 100) && g.conflict === true);
ok('G06 分公司领导不给', PL.calcG06(pl4, { rows: [{ weight: 10 }] }, { unit: true }).status === 'unavailable');
const DJ = rd('miniprogram/pages/detail/index.js'), DX = rd('miniprogram/pages/detail/index.wxml'), DS = rd('miniprogram/pages/detail/index.wxss');
// 问770：整规格那边只说方向、不报数，六格去掉「整规格毛利」「加权成本」，剩四格；它们不得回头
const g06 = s => /cells\.push\(\{ k: '本单毛利'[\s\S]*k: '销售单价'[\s\S]*k: '吨数'[\s\S]*k: '金额'/.test(s) && /t\.toFixed\(3\)/.test(s) && !/k: '整规格毛利'/.test(s) && !/k: '加权成本'/.test(s);
ok('G06 四格（问770 起不报整规格数）：本单毛利、销售单价、吨数、金额；吨 3 位；整规格毛利、加权成本不得回头', g06(DJ)); red('G06', g06, DJ, "k: '销售单价'", "k: '单价'");
red('G06 反证：整规格毛利格加回应变红', g06, DJ, "cells.push({ k: '吨数'", "cells.push({ k: '整规格毛利' }); cells.push({ k: '吨数'");
red('G06 反证：加权成本格加回应变红', g06, DJ, "cells.push({ k: '吨数'", "cells.push({ k: '加权成本' }); cells.push({ k: '吨数'");
const g06x = s => /class="g06g"[^>]*wx:if="\{\{plan\.review\.g06\.cells\.length\}\}"/.test(s) && /class="g06k"[^>]*>\{\{item\.k\}\}<\/text><text class="g06v/.test(s);
ok('G06 wxml 标签在上数字在下', g06x(DX)); red('G06x', g06x, DX, 'class="g06k"', 'class="zz"');
const g06s = s => /\.v2 \.g06al\{[^}]*backdrop-filter:blur\(48rpx\)/.test(s) && /\.lite\.v2 \.g06al\{[^}]*backdrop-filter:none/.test(s);
ok('G06 琥珀玻璃条＋lite 降级', g06s(DS)); red('G06s', g06s, DS, '.lite.v2 .g06al{', '.lite.v2 .zzz{');
// G08
const LW = rd('miniprogram/pages/losspending/index.wxml'), LJ = rd('miniprogram/pages/losspending/index.js'), LS = rd('miniprogram/pages/losspending/index.wxss');
// 问108-P 1（P1 定稿：整句「亏损结算」的三个数全部落成数格，整句去掉不丢信息）：改钉对象＝整句 → 数格；出处、灰字已删的判据不变
const g08 = s => !/class="lossal"/.test(s) && /出处 <text class="zf"><\/text>/.test(s) &&   // 出处右侧箭头现为 .zf 图标字（原「›」字符已换），出处入口仍须在
    !/低于保本价，出账后这单按亏记账/.test(s) && /wx:for="\{\{item\.cells\}\}"/.test(s);
ok('G08 帧②（P1 定稿）：整句已落成数格，「出处 ›」保留；灰字已删', g08(LW)); red('G08', g08, LW, '出处 <text class="zf"></text>', '');
red('G08 反证：把整句红条放回去应变红', g08, LW, '<view class="nmg">', '<view class="lossal"></view><view class="nmg">');
// 问770：整体盈亏不再显示，数格剩 结算毛利／每吨／保本价，「整体盈亏」不得回头
const g08c = s => /k: '每吨（元\/吨）'/.test(s) && /k: '保本价（元\/吨）'/.test(s) && !/k: '整体盈亏/.test(s);
red('G08 反证：整体盈亏格加回应变红', g08c, LJ, "{ k: '保本价（元/吨）'", "{ k: '整体盈亏（元）' }, { k: '保本价（元/吨）'");
ok('G08 数格（问770 后）：结算毛利／每吨／保本价，单位进标签，无整体盈亏', g08c(LJ) && !/k: '整单'/.test(LJ) && !/保本价 元\/吨/.test(LJ));
// 2026-10-28 问150：问108-P P1（a8839241）已把红玻璃整句条落成数格、页面不再有 .lossal，其样式成死样式删除（f18900a2）。本条改钉到替代物：.lossal 在 wxml／wxss 都不许残留，讲解半屏 xsheet 必须带 lite 降级；反证两条。
const g08l = (w, c) => !/lossal/.test(w) && !/\.lossal/.test(c) && /<xsheet [^>]*lite="\{\{lite\}\}"/.test(w);
ok('G08 红条已落成数格：.lossal 无残留，讲解半屏带 lite 降级', g08l(LW, LS));
red('G08l 反证：xsheet 去掉 lite 应变红', w => g08l(w, LS), LW, ' lite="{{lite}}" bind:close="closeEx"', ' bind:close="closeEx"');
red('G08l 反证：wxss 留 .lossal 死样式应变红', c => g08l(LW, c), LS, '.nmx{', '.lossal{ }\n.nmx{');
ok('G08 出处点击进原单', /goSrc\(e\)[^}]*pages\/detail\/index\?id=/.test(LJ));
// G13
const g13 = s => /oid = os\.length \? String\(os\[0\]/.test(s) && /if \(oid\) \{ go\('navigateTo', '\/pages\/detail\/index\?id=' \+ oid/.test(s);
ok('G13 去原单：有出库单就跳那张，没出单才回本页顶部', g13(DJ)); red('G13', g13, DJ, "'/pages/detail/index?id=' + oid", "''");
// G16 现码已落地：分公司领导出库龄档
const RS = require('../cloudfunctions/ai/remind_stock.js');
const b = RS.build({ todayNo: 100, specs: [{ spec: 'Φ12×9', specKey: 'Φ12×9', layers: [] }] }, 'unit', {});
ok('G16 分公司领导路径走 unit（只给库龄档、不含批次）', b.role === 'unit' && Array.isArray(b.items));
ok('G16 问AI页对 boss 角色（含分公司领导）发 qRemind', /\['boss', 'admin', 'purchase', 'sales'\]\.indexOf\(r\) < 0/.test(AJ));
// G20
const g20 = s => /rspec: x\.restockSpec/.test(s) && /'\?spec=' \+ encodeURIComponent\(ds\.spec\)/.test(s);
ok('G20 去补货带规格和吨数', g20(AJ) && /data-spec="\{\{r\.rspec\}\}"/.test(AX)); red('G20', g20, AJ, "'?spec=' + encodeURIComponent(ds.spec)", "''");
const TL = rd('miniprogram/pages/aitrade/list.js');
ok('G20 列表把对得上规格的建议排最前', /_wantSpec/.test(TL) && /hit\(a\.x\) - hit\(b\.x\)/.test(TL));
console.log(bad ? '失败 ' + bad + ' / ' + n : '全部通过 ' + n);
process.exit(bad ? 1 : 0);
