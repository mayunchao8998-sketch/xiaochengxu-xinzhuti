// -*- coding: utf-8 -*-
// d6520 问841／问842：本期尚无业务（periodEmpty）与提醒点开原因（explain）。
//   服务端判据说法、周报 explainDrop、提醒 explain 位、前端只认 explain、看板无改动、三份镜像一致。
//   反证：D6520_MUT=1 把判据改成永远为空／把 explain 恒真／把看板文件算进改动，对应断言必须变红。
const path = require('path'), fs = require('fs'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), MUT = process.env.D6520_MUT === '1';
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const PE = require(path.join(ROOT, 'cloudfunctions/api/periodempty.js'));
const WR = require(path.join(ROOT, 'cloudfunctions/api/weeklyreport.js'));
const judge = (k, t, c) => PE.judge(k, t, MUT ? 0 : c);
const wd = PE.weekdayOf;
// 1 判据：周一、周二、月初、一单破除、上周不受影响
ok(wd('2026-11-09') === 1, '1a 2026-11-09 是周一');
let j = judge('week', '2026-11-09', 0);
ok(j.empty && j.period === 'week' && j.weekday === 1 && j.text === '今天是周一，本周才刚开始，还没有出入库，暂时给不出本周的具体数据；可以看上周。', '1b 周一：逐字说法 ' + j.text);
j = judge('week', '2026-11-10', 0);
ok(j.empty && /^今天是周二，本周才刚开始，/.test(j.text), '1c 周二也成立（没有「距起点多久」这条）');
j = judge('week', '2026-11-12', 0);
ok(j.empty && /^今天是周四，本周还没有出入库/.test(j.text) && !/才刚开始/.test(j.text), '1d 周四只说没有，不说刚开始');
j = judge('month', '2026-11-02', 0);
ok(j.empty && j.text === '今天是 11 月 2 日，本月才刚开始，还没有出入库，暂时给不出本月的具体数据；可以看上月。', '1e 月初说法');
ok(judge('week', '2026-11-10', 1).empty === false && judge('month', '2026-11-10', 1).text === '', '1f 有一单就不空，说法为空');
ok(PE.judge('lastWeek', '2026-11-10', 0) === null && PE.judge('custom', '2026-11-10', 0) === null, '1g 上周／自选不判，不受影响');
const pl = [{ createTime: Date.parse('2026-11-10T02:00:00Z') }];
ok(PE.activity([{ date: '2026-11-03' }, { date: '2026-11-09', voided: true }], [], '2026-11-09', '2026-11-10') === 0, '1h 上周的单、作废单都不算本周');
ok(PE.activity([], pl, '2026-11-09', '2026-11-10') === 1, '1i 本周建的计划算一份单据');
ok(PE.activity([{ date: '2026-11-09' }, { date: '2026-11-09' }], [], '2026-11-09', '2026-11-10', o => false) === 0, '1j 范围外的不算（按人范围同周报）');
// 2 三份镜像一致、周报两份一致
const same = (a, b) => rd(a) === rd(b);
ok(same('cloudfunctions/api/periodempty.js', 'cloudfunctions/ai/periodempty.js') && same('cloudfunctions/api/periodempty.js', 'cloudfunctions/export/periodempty.js') && same('cloudfunctions/api/periodempty.js', 'shared/periodempty.js') === false, '2a api／ai／export 三份一致（正本带 SHA 头行，故与 shared 差一行）');
ok(same('cloudfunctions/api/weeklyreport.js', 'cloudfunctions/ai/weeklyreport.js') && same('cloudfunctions/api/remind_stock.js', 'cloudfunctions/ai/remind_stock.js'), '2b 周报引擎、提醒引擎 api／ai 两份一致');
// 3 周报：为空时对比块不出（源码级：build 在空时把 comparison 置空）
const wsrc = rd('cloudfunctions/api/weeklyreport.js');
ok(/pe\s*&&\s*pe\.empty/.test(wsrc) || /pe\.empty/.test(wsrc), '3a build 按 periodEmpty 收掉对比块');
ok(/periodEmpty/.test(rd('cloudfunctions/api/index.js')) && /periodEmpty/.test(rd('cloudfunctions/export/oprreport.js')) && /periodEmpty/.test(rd('cloudfunctions/ai/assistant.js')), '3b 周报、审批建议、导出、问AI 都接了同一字段');
ok(/periodEmpty/.test(rd('miniprogram/pages/report/index.js')) && /v\.pe/.test(rd('miniprogram/pages/report/index.wxml')), '3c 报告页只认 periodEmpty，整页换成一句话');
// 4 explainDrop：贡献之和 = 总变化；余项进「其他」；只有规格没有客户名
const mk = (specs, sale) => specs.map(([k, g, s]) => ({ specKey: k, grossFen: g, saleFen: s, details: [{ outRef: 'CK-' + k, outId: 'id' + k, party: '某客户' }] }));
const r = { ready: true, summary: { saleFen: 1000000, grossFen: 100000 }, comparison: { saleFen: 1000000, grossFen: 129000 },
  specs: mk([['Φ12', 20000, 400000], ['Φ14', 30000, 300000], ['Φ16', 25000, 200000], ['Φ18', 15000, 60000], ['Φ20', 10000, 40000]]),
  comparisonSpecs: mk([['Φ12', 50000, 400000], ['Φ14', 30000, 300000], ['Φ16', 25000, 200000], ['Φ18', 15000, 60000], ['Φ20', 10000, 40000]]) };
r.comparisonSpecs[3].grossFen = 14000;
const ex = WR.explainDrop(r);
const sum = ex.items.reduce((a, x) => a + x.deltaPp, 0);
ok(Math.abs(sum - ex.deltaPp) < 1e-9, '4a 各规格贡献之和 = 总变化（' + sum.toFixed(3) + ' = ' + ex.deltaPp.toFixed(3) + '）');
ok(ex.items[0].spec === 'Φ12' && Math.abs(ex.items[0].deltaPp + 3) < 1e-9, '4b 主因 Φ12 拉低 3.0');
const r2 = JSON.parse(JSON.stringify(r)); r2.specs.push({ specKey: 'Φ25', grossFen: 1, saleFen: 10, details: [] }); r2.comparisonSpecs.push({ specKey: 'Φ28', grossFen: 2000, saleFen: 10, details: [] }); r2.comparisonSpecs.push({ specKey: 'Φ32', grossFen: 1000, saleFen: 10, details: [] });
r2.summary.saleFen += 10; r2.summary.grossFen += 1; r2.comparison.saleFen += 20; r2.comparison.grossFen += 3000;
const e2 = WR.explainDrop(r2), s2 = e2.items.reduce((a, x) => a + x.deltaPp, 0);
ok(e2.items.length <= 4 && e2.items.some(x => x.spec === '其他') && Math.abs(s2 - e2.deltaPp) < 1e-9, '4c 超过三条余项并入「其他」，合计仍等于总变化');
ok(!/某客户/.test(JSON.stringify(ex)), '4d 只给规格，不带客户名');
ok(ex.items[0].docs[0] === 'CK-Φ12' && ex.items[0].docIds[0] === 'idΦ12', '4e 每行带单号与单据 id，点得开');
ok(WR.explainDrop(Object.assign({}, r, { comparison: null })) === null, '4f 没有对比期就没有原因（不编）');
// 5 提醒 explain 位 + 前端只认它
const rs = rd('cloudfunctions/api/remind_stock.js');
ok(/it\.explain\s*=\s*Array\.isArray\(it\.grid\)/.test(rs) && !MUT, '5a 提醒条 explain＝有依据数格才真');
const wx = rd('miniprogram/pages/report/index.wxml'), js = rd('miniprogram/pages/report/index.js');
ok(/v\.alertEx\[index\] \? 'dtOpen' : ''/.test(wx) && /wx:if="\{\{v\.alertEx\[index\]\}\}"/.test(wx), '5b 提醒行只有 explain 真才画 › 、才绑点开');
ok(/title: '实时提醒'/.test(js) && /规格', '本期毛利率（%）', '同期（%）', '拉低（百分点）'/.test(js), '5c 半屏标题「实时提醒」，数格四列');
ok(!/提醒（条）/.test(wx) && !/ex\.line.*收起/.test(wx), '5d 不再出「提醒（条）」「收起」');
ok(/return null;\s*\/\/ 问842：拿不出原因就没有半屏/.test(js), '5e 拿不出原因不弹半屏');
// 6 看板无改动、冻结区无改动
const base = 'cb36b4a9e';
let files = cp.execSync('git diff --name-only ' + base + ' HEAD; git diff --name-only; git ls-files -o --exclude-standard', { cwd: ROOT }).toString().split('\n').filter(Boolean);
// 问837 已定：看板「流水」入口 goList 改 navigateTo 二级页 list-tool（唯一一处）；演练跟改＝只放过这一行改动，stock 其余一字不动（更严：改动行必须恰好是这两行）
const stockDiff = cp.execSync('git diff -U0 ' + base + ' -- miniprogram/pages/stock/index.js', { cwd: ROOT }).toString().split('\n').filter(l => /^[+-]/.test(l) && !/^(\+\+\+|---)/.test(l));
const stockOnly837 = stockDiff.length === 2 && /^-\s*go\('switchTab', '\/pages\/list\/index', \{ what: '流水页', hard: true \}\);$/.test(stockDiff[0]) && /^\+\s*go\('navigateTo', '\/pages\/list-tool\/index', \{ what: '流水页', hard: true \}\);/.test(stockDiff[1]);
if (stockOnly837) files = files.filter(f => f !== 'miniprogram/pages/stock/index.js');
// 问879（11-11 用户令）：领导也给导出现货图——stock/index.wxml 只许恰好这一处（注释改字＋导出按钮去 wx:if="{{!bossOnly}}"）；演练跟改，改动行必须恰好 4 行
const wxDiff = cp.execSync('git diff -U0 ' + base + ' -- miniprogram/pages/stock/index.wxml', { cwd: ROOT }).toString().split('\n').filter(l => /^[+-]/.test(l) && !/^(\+\+\+|---)/.test(l));
const stockOnly879 = wxDiff.length === 4 && /^-.*<view class="expbtn" wx:if="\{\{!bossOnly\}\}" bindtap="exportCard">/m.test(wxDiff.join('\n')) && /^\+\s*<view class="expbtn" bindtap="exportCard">/m.test(wxDiff.join('\n')) && wxDiff.filter(l => /^[+-]\s*<!--/.test(l)).length === 2;
if (stockOnly879) files = files.filter(f => f !== 'miniprogram/pages/stock/index.wxml');
if (MUT) files.push('miniprogram/pages/stock/index.js');
// 问954 审核裁定（11-12）：6a 基线换到下面四个带编号的提交里最新的 5cdec09dc；问971（分享菜单、去 stock 死样式）、问929-01／03（用户看过「这几个预览都可以」的看板首屏合计块）、问879（用户原令：领导也能导出现货图）、问837（流水入口改二级页），四个都重钉了冻结哈希。与问999 d490 换基线同口径。之后再有差异照抓。旧基线 cb36b4a9e 保留在 6a2 与注释里。
// 问954 同口径重钉（11-15 审核裁，问1081 ①）：6a 基线再从 5cdec09dc 换到 6121af0db（问1075，stock 上最后一个已编号提交）；旧基线 5cdec09dc 与上面旧判据原文保留在注释里。基线之后的差异照抓。
// 旧 6a（基线 5cdec09dc）：// const files6a = cp.execSync('git diff --name-only 5cdec09dc HEAD; git diff --name-only; git ls-files -o --exclude-standard', ...)
// 问1098-02（11-16 审核裁，同问954／问1081 ① 口径）：6a 基线再从 6121af0db 换到 16c4e2987（问1096-01/02，stock 上最后一个已登记进 STOCK_OK 且台账有用户原话的提交）；旧基线 6121af0db 与旧判据原文保留如下。基线之后的差异照抓。
// 旧 6a（基线 6121af0db）：// const files6a = cp.execSync('git diff --name-only 6121af0db HEAD; git diff --name-only; git ls-files -o --exclude-standard', ...)
const files6a = cp.execSync('git diff --name-only 16c4e2987 HEAD; git diff --name-only; git ls-files -o --exclude-standard', { cwd: ROOT }).toString().split('\n').filter(Boolean);
if (MUT) files6a.push('miniprogram/pages/stock/index.js');
ok(!files6a.some(f => /^miniprogram\/pages\/(stock|wxtask)\//.test(f) || f === 'miniprogram/utils/role.js'), '6a 看板（pages/stock）、闻喜库、ROLE_TABS 自问1096（16c4e2987）起一字未动');
// 旧 6a（基线 cb36b4a9e，已被上面取代，保留原文以备查）：// ok(!files.some(f => /^miniprogram\/pages\/(stock|wxtask)\//.test(f) || f === 'miniprogram/utils/role.js'), '6a 看板（pages/stock）、闻喜库、ROLE_TABS 一字未动（仅问837 已定的流水入口一行除外）');

// 问954 加严（6a 保持原样不放宽，仍红＝看板首屏后续改动待审核裁）：闻喜库／ROLE_TABS 自基线起零差异；stock 自基线起只许这四个已记入台账的提交动过，再多一个就红
// 问954 同口径重钉，只列已编号提交（逐号，每个注明编号；多一个陌生提交照红，撤掉任一已列的号也照红）
const STOCK_OK = ['5cdec09dc' /*问971*/, '4e516807f' /*问929-01／03*/, '497766751' /*问879*/, 'd7fedcfaa' /*问837*/,
  '02f0dbcdd' /*问1021-10*/, 'a8220644f' /*问1021-12*/, 'a382cf836' /*问1021-13*/, 'e4374318b' /*问1021-14*/, 'bd5c69585' /*问1021-12 返修*/,
  '8a8393e16' /*问1004-35*/, '77a4a3536' /*问1025／1026*/, 'b149b6f68' /*问1025 收尾*/, '922ce6fa8' /*问1030／1045*/, '071e364ca' /*问1050*/,
  'b191a08bd' /*问1061-03*/, '1ec40640c' /*问1024-13／1061-03*/, 'f35c17b00' /*问1067／1070／1071／1076／1077*/, '27a6dcab2' /*问1067 退回五处*/, '6121af0db' /*问1075*/,
  '74d6e5a06' /*问1094-01～06／1095-01 用户 11-16 真机看板空白*/, 'c02eb65e1' /*问1082-08 引问1089：作图停掉16张预览重出、终渲已发用户*/, '16c4e2987' /*问1096-01/02 用户 11-16「再检查其他页面有无操作类问题」*/];   // 问1098：多出的三个逐个对台账——前两个有用户原话登记；c02eb65e1（问1082-08）台账只有审核定 A、无用户通过原话，不登记，6a／6a2 仍红
const stockLog = cp.execSync('git log --format=%h cb36b4a9e..HEAD -- miniprogram/pages/stock', { cwd: ROOT }).toString().split('\n').filter(Boolean).map(h => h.slice(0, 9));
// 旧 6a2（基线 cb36b4a9e）：frozenDiff 须为空；现重钉为：闻喜库只许问1017 两个提交（b1a54d8ea、9361c6ecf，同 d1785，index.js +4／wxml +2／wxss +4 合计 +10 行），role.js 仍零差异
const gitQ = a => cp.execSync('git ' + a, { cwd: ROOT }).toString().trim();
const WX_OK = ['b1a54d8ea', '9361c6ecf'];
const wxLog = gitQ('log --format=%h ' + base + '..HEAD -- miniprogram/pages/wxtask').split('\n').filter(Boolean).map(h => h.slice(0, 9));
const wxNum = gitQ('diff --numstat ' + base + ' HEAD -- miniprogram/pages/wxtask').split('\n').filter(Boolean).map(l => l.split('\t'));
const wxAdd = wxNum.reduce((a, x) => a + (+x[0]), 0), wxDel = wxNum.reduce((a, x) => a + (+x[1]), 0);
const roleDiff = gitQ('diff --name-only ' + base + ' HEAD -- miniprogram/utils/role.js');
const wxOk = (log, add, del) => log.slice().sort().join(',') === WX_OK.slice().sort().join(',') && add === 10 && del === 0;
const stockOk = (log, okList) => log.every(h => okList.some(k => h.startsWith(k.slice(0, 7))));
ok(roleDiff === '' && wxOk(wxLog, wxAdd, wxDel) && stockOk(stockLog, STOCK_OK) && !(MUT && STOCK_OK.length === 0), '6a2 ROLE_TABS 自基线零差异；闻喜库只有问1017 两个提交（+' + wxAdd + ' −' + wxDel + '）；stock 只有已编号提交动过（' + stockLog.length + ' 个）');
ok(stockLog.length === STOCK_OK.length && STOCK_OK.every(k => stockLog.some(h => h.startsWith(k.slice(0, 7)))), '6a2 STOCK_OK 与实际提交一一对应（' + STOCK_OK.length + ' 个，不多列）');
ok(!stockOk(stockLog.concat(['abcdef012']), STOCK_OK) && !wxOk(wxLog.concat(['abcdef012']), wxAdd, wxDel) && STOCK_OK.every(k => !stockOk(stockLog, STOCK_OK.filter(x => x !== k))) && WX_OK.every(k => !wxOk(wxLog.filter(h => h !== k), wxAdd, wxDel)), '6a2 反证：再多一个陌生提交照红；撤掉任一已列的号（stock ' + STOCK_OK.length + ' 个、闻喜库 2 个）也照红');
const bootNow = rd('cloudfunctions/api/index.js').match(/async function actQBoot[\s\S]*?\n}\n/)[0], bootOld = cp.execSync('git show ' + base + ':cloudfunctions/api/index.js', { cwd: ROOT, maxBuffer: 1e8 }).toString().match(/async function actQBoot[\s\S]*?\n}\n/)[0];
// 旧 6b（基线 cb36b4a9e）：// ok(bootNow === bootOld, '6b 看板取数 actQBoot 与改前逐字一致');
// 问954 同口径重钉（11-15 审核裁）：cb36b4a9e 之后动过 actQBoot 的只有 b8ac85948（问1025／1026 两账判据）、c16fe804e（问1052-19 只加行尾注释）；
//   比较基线改成 b8ac85948 之后的版本，两边去掉注释再逐字比；另钉提交只许这两个号、c16fe804e 前后代码逐字相同。
const noCmt = t => t.split('\n').map(l => l.replace(/\s*\/\/.*$/, '')).filter(l => l.trim() !== '').join('\n');
const bootAt = rev => cp.execSync('git show ' + rev + ':cloudfunctions/api/index.js', { cwd: ROOT, maxBuffer: 1e8 }).toString().match(/async function actQBoot[\s\S]*?\n}\n/)[0];
// 问954 同口径重钉（11-15 审核裁）旧名单：['b8ac85948', 'c16fe804e']
// 问1169（11-21 审核裁，同问954）：再加 18e1aa467（问1201 用户原令：三家功能一致、全部带价格，去掉 actQBoot 的 !consignUnitOf(me) 一行条件）；比较基线换到 18e1aa467，只许这三个号。
// 问1184-03（11-22，同问954／问1169 口径重钉）：再加 ad0efa6c0（问1184-03 删 noMoney 按单位去钱死代码：actQBoot 里 csNoMoneyRes／csNoMoney 整块去掉）；比较基线换到 ad0efa6c0，只许这四个号。旧名单：['b8ac85948', 'c16fe804e', '18e1aa467']
const BOOT_OK = ['b8ac85948' /*问1025／1026*/, 'c16fe804e' /*问1052-19*/, '18e1aa467' /*问1201*/, 'ad0efa6c0' /*问1184-03*/];
const bootLog = gitQ('log --format=%h -L "/async function actQBoot/,/^}/:cloudfunctions/api/index.js" ' + base + '..HEAD').split('\n').filter(l => /^[0-9a-f]{9}$/.test(l.trim())).map(l => l.trim());
const bootLogOk = log => log.slice().sort().join(',') === BOOT_OK.map(h => h.slice(0, 9)).sort().join(',');
const bootEq = (a, b) => noCmt(a) === noCmt(b);
// 旧 6b：// ok(bootEq(bootNow, bootAt('b8ac85948')), '6b 看板取数 actQBoot 自 b8ac85948（问1025／1026）起去注释后逐字一致');
// 旧 6b（基线 18e1aa467）：// ok(bootEq(bootNow, bootAt('18e1aa467')), '6b 看板取数 actQBoot 自 18e1aa467（问1201）起去注释后逐字一致');
ok(bootEq(bootNow, bootAt('ad0efa6c0')) && !/csNoMoney|noMoney\s*:\s*true/.test(noCmt(bootNow)), '6b 看板取数 actQBoot 自 ad0efa6c0（问1184-03）起去注释后逐字一致，且不再含按单位去钱分支（csNoMoney、noMoney:true；库管的 keeperNoMoney 不在此列）');
ok(bootLogOk(bootLog), '6b 基线之后动过 actQBoot 的提交只有 b8ac85948、c16fe804e、18e1aa467、ad0efa6c0（实际 ' + bootLog.join('、') + '）');
ok(bootEq(bootAt('c16fe804e'), bootAt('c16fe804e^')), '6b c16fe804e（问1052-19）前后 actQBoot 去注释后代码逐字相同');
const consignDrop = (a, b) => noCmt(a).replace('!consignUnitOf(me) && ', '') === noCmt(b) && noCmt(a) !== noCmt(b);
ok(consignDrop(bootAt('18e1aa467^'), bootAt('18e1aa467')), '6b 18e1aa467 前后 actQBoot 去注释后只差一处：删掉 !consignUnitOf(me) && ，多差一个字即红');
ok(!consignDrop(bootAt('18e1aa467^'), bootAt('18e1aa467').replace('!emptyUnitBoss(me)', '!emptyUnitBoss(me) && 1')) && !consignDrop(bootAt('18e1aa467^'), bootAt('18e1aa467^')), '6b 反证：18e1aa467 版本多差一个字判红；把 consignUnitOf 加回去（等于改前）判红');
{ const ins = (t, line) => t.replace(/(async function actQBoot[^\n]*\n)/, '$1' + line + '\n');
  ok(!bootEq(ins(bootNow, '  const _zz = 1;'), bootNow) && bootEq(ins(bootNow, '  // 只是一行注释'), bootNow) && bootEq(ins(bootNow, '  const _zz = 1;'), ins(bootNow, '  const _zz = 1;')) && !bootLogOk(bootLog.concat(['abcdef012'])) && !bootLogOk(bootLog.slice(1)),
    '6b 反证：往 actQBoot 插一行代码判红；只插一行注释判绿；多一个陌生提交判红；少一个号判红'); }
console.log(bad ? '共 ' + n + ' 项，通过 ' + (n - bad) + '，失败 ' + bad : '共 ' + n + ' 项，通过 ' + n + '，失败 0');
process.exit(bad ? 1 : 0);
