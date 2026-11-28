// d3230 · 问088 L155＋L109：别名表覆盖率、路由和归一接线、工具说明总字数不高于起点、三工具参数带示例。
// 反证：MUT 撤修后必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const L = require('./lib_d313x');
L.mutate({
  dupAlias: ['cloudfunctions/ai/alias.js', "'Φ16×9000': ['16*9',", "'Φ16×9000': ['16*12',"],
  noHook: ['cloudfunctions/ai/index.js', "const al = require('./alias.js').spec(String(safe.spec)); if (al) safe.spec = al;", ""],
  noRoute: ['cloudfunctions/ai/toolsel.js', "require('./alias.js').reOf('warehouse', 'mill')", "/建龙厂|厂库/"],
  fatDesc: ['cloudfunctions/ai/assistant.js', "不填=全部' });", "不填=全部。别名：规格、尺寸、型号、钢筋规格、螺纹钢规格、几乘几、多粗的，各种叫法都按这个来查，同义写法一律认。别名：规格、尺寸、型号、钢筋规格、螺纹钢规格、几乘几、多粗的，各种叫法都按这个来查，同义写法一律认。别名：规格、尺寸、型号、钢筋规格、螺纹钢规格、几乘几、多粗的，各种叫法都按这个来查，同义写法一律认。' });"],
  noEg: ['cloudfunctions/ai/assistant.js', "例：2026-09-01", ""],
  pgBack: ['cloudfunctions/ai/assistant.js', "format: PG.format }", "format: PG.format, limit: { type: 'number', description: '行数' } }"],
  adminLong: ['cloudfunctions/ai/assistant.js', "description: descOf(role, n, tc),", "description: (role === 'admin' ? '。' : '') + descOf(role, n, tc),"],
  adminExtra: ['cloudfunctions/ai/assistant.js', "function toolsFor(role, me, tc) {", "function toolsFor(role, me, tc) {\n  if (role === 'admin') return toolsFor('boss').concat([{ name: 'zzExtra', description: 'x', parameters: {} }]);"]
});
require('./load');
const AL = require('../cloudfunctions/ai/alias.js');
const asst = require('../cloudfunctions/ai/assistant.js');
// 1 表体检全过：每个别名归一到主名，规范规格全在表里
L.ok(AL.validate().length === 0, '1 别名表体检为空（无重复、无主名越界、每个别名都能归一到主名）：' + JSON.stringify(AL.validate().slice(0, 2)));
let n = 0, bad = [];
Object.keys(AL.SPEC_ALIAS).forEach(m => AL.SPEC_ALIAS[m].forEach(a => { n++; if (AL.spec(a) !== m) bad.push(a); }));
L.ok(n >= 80 && bad.length === 0, '2 规格别名逐条归一到主名，共 ' + n + ' 条，不一致 ' + bad.length);
let w = 0, wb = [];
Object.keys(AL.WAREHOUSE_ALIAS).forEach(m => AL.WAREHOUSE_ALIAS[m].alias.forEach(a => { w++; if (AL.warehouse(a) !== m) wb.push(a); }));
L.ok(w >= 8 && wb.length === 0, '3 仓库简称逐条归一，共 ' + w + ' 条，不一致 ' + wb.length);
// 4 主名不在表里报错
let e1 = false, e2 = false;
try { AL.mustMain('spec', 'Φ99×9000'); } catch (e) { e1 = true; }
try { AL.reOf('warehouse', '不存在'); } catch (e) { e2 = true; }
L.ok(e1 && e2 && AL.mustMain('spec', 'Φ16×9000') === 'Φ16×9000', '4 主名不在表里报错，在表里原样返回');
const errs = AL.validate({ spec: { 'Φ99×9000': ['99*9'] } });
L.ok(errs.some(s => /主名不在规范名单/.test(s)), '5 体检能报出越界主名');
L.ok(AL.spec('随便写的') === null && AL.warehouse('随便写的') === null, '6 表里没有的写法返回空，由原来的宽松识别接手');
// 7 接线
L.ok(/require\('\.\/alias\.js'\)\.spec\(String\(safe\.spec\)\)/.test(L.src('cloudfunctions/ai/index.js')), '7 runTool 匹配前先过别名表');
L.ok(/reOf\('warehouse', 'mill'\)/.test(L.src('cloudfunctions/ai/toolsel.js')), '8 路由关键词的仓库简称取自别名表');
L.ok(AL.reOf('warehouse', 'mill').test('看下厂库存') && AL.reOf('warehouse', 'mill').test('建龙厂还有多少') && !AL.reOf('warehouse', 'mill').test('我们在库'), '9 厂库路由正则命中简称、不误中本公司在库');
// 10 字数（问197 先后·1b 落地后改量「每步实际送出的表」）：toolsel 每步只送常驻＋命中类别的展开说明＋一行目录，合计不超 CAP；整表（全岗位全工具）不再进线上，
//  旧的整表总量上限（正文 2528、说明＋参数 12016，及各岗位整表上限）已不对应任何送模型的东西，改成两道只降不涨的钉：
//  ①逐工具钉：每个工具的说明正文、参数 JSON 字数不高于下表现值（新增工具须在表里添一行，且不得无故加长；原整表总量上限是这张表的和，现值之和 ≤ 原上限的由 10a 钉住）
//  问1091-17 审核裁（1116）：重钉三行＝加覆盖不放宽——getSummaryReport 新增工具补行 [97,184]（问1093-16）；getShipShift 说明 55→83（022e103ba 问1085 加「只管发货、进货看 getInboundBatches」，d4885 钉住）；exportFile 参数 831→966（08d2cd9e1 问1091-14 把 kind 含义写进参数，已记描述变更记录）。上限不删，仍只降不涨
//  问1276 重钉三行＝加覆盖不放宽（上限仍钉死在现值、再长即红）：getDaily 说明 15→24（b5b2e7110 问197 第4轮 问1285-01，消歧「非客户级」）；getReceivables 说明 59→89（问1297-07 加集采、本部账另有应收台账；15135647c 已把它压回字数上限）；getCustOverview 说明 34→101（4e637f34e 问197 第4轮 补累计成交、拿货量，档案归 getCustomer）。三条说明的原词各由问197 的回考演练钉住；同批消歧再三行：getCustomer 43→68、getOutbound 44→75、getSales 72→85（都是问197 第4轮 把「某客户一共买了多少、累计、拿了多少货」指到 getCustOverview 的边界句，问1285-01 分诊到工具描述层）
//  ②每步送出钉：每个岗位 × 每个问句类别，实际送出的（展开说明 JSON＋32／个＋目录）≤ toolsel.CAP，且展开说明正文不超原各岗位正文上限
const T = asst.TOOLS; let d = 0, j = 0;
const CEIL = {"getStock":[109,206],"getMyPlans":[30,33],"getBizSummary":[63,158],"getMySales":[35,150],"getArrivals":[11,99],"getPrices":[65,157],"draftPlan":[71,517],"getDaily":[24,33],"findDoc":[59,549],"getDocStatus":[56,102],"getRunout":[24,90],"getReceivables":[89,174],"getBilled":[24,58],"getUnbilled":[11,86],"getCredit":[65,155],"getCustOverview":[101,80],"getPlanProgress":[68,172],"getCustomer":[68,80],"getMyProfit":[55,124],"getHolding":[47,139],"getBinderStatus":[14,82],"exportFile":[90,966],"getPurchasePrice":[29,147],"getQuoteRoom":[37,340],"getBreakevenFifo":[16,168],"getHoldInterest":[20,181],"getLossJudge":[42,227],"getCashEnough":[19,109],"getWeekDiff":[34,124],"getMarginCompare":[23,352],"getMonthTrial":[26,58],"getStockValue":[53,90],"getPriceCheck":[59,284],"getSellOrHold":[35,273],"getProfitRemind":[44,33],"getSpecPriority":[33,169],"getBreakeven":[28,271],"getPriceHistory":[104,277],"getInboundBatches":[38,323],"getOutbound":[75,333],"getMargin":[89,489],"getSales":[85,338],"getApprovals":[66,85],"getVehicleTrips":[20,182],"getShipTrend":[61,180],"getCustChange":[58,304],"getLowSales":[46,149],"getPriceSim":[58,226],"getReconEx":[68,207],"getApprovalStats":[67,177],"getFunnel":[37,147],"getSummaryReport":[97,184],"getShipShift":[83,58],"getMarketRef":[15,117],"getMillStock":[40,90]};
const over = [];
Object.keys(T).forEach(k => { const dl = T[k].description.length, pl = JSON.stringify(T[k].parameters).length; d += dl; j += pl + dl; if (!CEIL[k] || dl > CEIL[k][0] || pl > CEIL[k][1]) over.push(k + ':' + dl + '/' + pl); });
L.ok(over.length === 0 && Object.keys(CEIL).length === Object.keys(T).length, '10 逐工具说明正文、参数字数不高于起点（只降不涨，工具集与钉表一致）' + JSON.stringify(over.slice(0, 3)));
console.log('知情：整表 说明正文 ' + d + '，说明＋参数 ' + j + '（旧整表上限 2528／12016，已不再是线上送出的量）');
const TSM = require('../cloudfunctions/ai/toolsel.js');
const QS = { 价格: '今天建龙价多少', 库存: '螺纹库存还有多少', 盈利: '这个月毛利多少', 计划: '我的计划到哪步了', 客户: '客户回款情况', 运费: '到太原运费多少', 行情: '行情怎么样', 闲聊: '你好', 空: '随便说说' };
const base = { boss: [2372, 12698], sales: [1982, 10912], purchase: [1342, 7476], keeper: [746, 4539], guest: [261, 1806] };
const roles = ['boss', 'admin', 'sales', 'purchase', 'keeper', 'guest'];
let worst = 0, badSent = [];
roles.forEach(r => {
  const all = asst.toolsFor(r);
  Object.keys(QS).forEach(k => {
    const v = TSM.create(r, all, QS[k], [], {}, null).view();
    const sz = v.reduce((s, t) => s + JSON.stringify(t).length + 32, 0) + (v.index ? v.index.length + 2 : 0), ds = v.reduce((s, t) => s + t.description.length, 0);
    const dl = (base[r] || [base.boss[0] + 148])[0];
    worst = Math.max(worst, sz);
    if (sz > TSM.CAP || ds > dl) badSent.push(r + '/' + k + ':' + sz + ',' + ds);
  });
});
L.ok(badSent.length === 0, '11 每个岗位×每类问句每步实际送出 ≤ ' + TSM.CAP + '（最大 ' + worst + '），展开说明正文不超原岗位上限 ' + JSON.stringify(badSent.slice(0, 3)));
// 11a admin 一行派生自 boss（Fable 3b）：admin ＝ boss ＋ 三个 admin 独有工具（draftPlan、getMyPlans、getMySales）；这三个工具的说明／整条实测常数写死、只降不涨。
//  boss 的上限压下来，admin 自然跟着下来；不另给 admin 放宽（旧钉 [2434,13428] 是问353 之前运维工具少时钉的）
{
  const ADM_ONLY = ['draftPlan', 'getMyPlans', 'getMySales'], X_DESC = 148, X_JSON = 1035;
  const boss = new Set(asst.toolsFor('boss').map(t => t.name)), adm = asst.toolsFor('admin');
  const ex = adm.filter(t => !boss.has(t.name)), exNames = ex.map(t => t.name).sort().join(',');
  const a = adm.reduce((s, x) => s + x.description.length, 0), b = adm.reduce((s, x) => s + JSON.stringify(x).length, 0);
  L.ok(exNames === ADM_ONLY.slice().sort().join(',') && ex.reduce((s, x) => s + x.description.length, 0) <= X_DESC && ex.reduce((s, x) => s + JSON.stringify(x).length, 0) <= X_JSON, '11a admin 比 boss 多的工具恰为 ' + ADM_ONLY.join('、') + '，说明≤' + X_DESC + '、整条≤' + X_JSON + '（实际 ' + exNames + '）');
}
// 11b 问349/353 运维全开：旧的 admin 整表 13428 是运维只有少数工具时钉的数，不再适用；改钉结构——admin 整表恰好等于各岗位工具的并集，
// 不许有任何岗位都没有的工具，同一工具在 admin 里的说明不得比任何原岗位的长（多一个字都算红）；boss、admin 说明正文上限照旧
{
  const un = {};
  ['boss', 'sales', 'purchase', 'keeper', 'guest'].forEach(r => asst.toolsFor(r).forEach(t => { (un[t.name] = un[t.name] || []).push(t.description); }));
  const adm = asst.toolsFor('admin');
  const only = adm.filter(t => !un[t.name]).map(t => t.name);
  const miss = Object.keys(un).filter(n => !adm.some(t => t.name === n));
  const longer = adm.filter(t => un[t.name] && !un[t.name].some(x => t.description === x || t.description.length < x.length)).map(t => t.name);
  L.ok(only.length === 0 && miss.length === 0, '11b admin 整表恰好等于各岗位工具并集（admin 独有 ' + JSON.stringify(only) + '，并集缺 ' + JSON.stringify(miss) + '）');
  L.ok(longer.length === 0, '11c admin 里每个工具的说明与某个原岗位的说明一字不差、不更长 ' + JSON.stringify(longer));
}
// 12 L109：三个工具的 spec／from／to 说明带示例
const pp = (tool, k) => (T[tool].parameters.properties[k] || {}).description || '';
['getMargin', 'getPriceHistory', 'getInboundBatches'].forEach(t => {
  L.ok(/例：/.test(pp(t, 'spec')) && /例：/.test(pp(t, 'from')) && /例：/.test(pp(t, 'to')), '12 ' + t + ' 的 spec、from、to 说明都带示例');
});
L.ok(/25\*9/.test(pp('getMargin', 'spec')) && /盘螺8/.test(pp('getMargin', 'spec')) && /2026-09-01/.test(pp('getMargin', 'from')) && /本周/.test(pp('getMargin', 'to')), '13 示例多样：不同规格写法、具体日期、人话区间');
// 14 工具说明里不再堆别名
L.ok(!/别名[:：]/.test(Object.keys(T).map(k => T[k].description).join('\n')), '14 工具说明里没有「别名：」同义词串');
// 15 问3b-a：线上近 30 天分页参数用 0 次，三个列表工具不许再带 limit／offset；老调用带来也不报错
['getSales', 'getOutbound', 'getShipTrend'].forEach(t => {
  const pr = T[t].parameters.properties;
  L.ok(!('limit' in pr) && !('offset' in pr), '15 ' + t + ' 参数表没有 limit、offset');
});
L.ok(require('../cloudfunctions/ai/toolguard.js').pageOf(new Array(50).fill({}), { limit: 5, offset: 10 }).rows.length === 30, '15b pageOf 收到 limit／offset 照忽略（brief 仍 30 行）');
L.done(__filename, { pgBack: 1, dupAlias: 1, noHook: 1, noRoute: 1, fatDesc: 1, noEg: 1, adminLong: 1, adminExtra: 1 });
