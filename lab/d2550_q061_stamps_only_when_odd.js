// d2550 · 2026-10-18 问061 周报印记：平时只留「截至」，成本口径、取数不完整、比较期只在异常或自选时出
//   「不完整不比较」逻辑不动；客户端标准版本常量须与服务端 VERSION 相等；问061 两项遗留只在注释标记。
//   反证：不带环境变量跑完全过后，逐条撤修再跑自己，必须全红（退出码非 0 且不是 3）。
// 用法：node lab/d2550_q061_stamps_only_when_odd.js
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const MUT = process.env.D2550_MUT ? JSON.parse(process.env.D2550_MUT) : null;
const rd = f => {
  let t = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  if (MUT && MUT.file === f) { if (t.indexOf(MUT.from) < 0) { console.log('反证锚点没找到：' + f); process.exit(3); } t = t.split(MUT.from).join(MUT.to); }
  return t;
};
let n = 0, bad = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('不通过：' + m); } };
const P = 'miniprogram/pages/report/index.';
const js = rd(P + 'js'), wxml = rd(P + 'wxml'), wxss = rd(P + 'wxss'), srv = rd('cloudfunctions/api/weeklyreport.js');
const c = { require: m => /weeklysay/.test(m) ? require('../miniprogram/pages/report/weeklysay.js') : (/reportjump/.test(m) ? { canJump: () => false } : { specShort: s => s }), Page() {} };
vm.runInNewContext(js + '\nthis.render = view; this.todoOf = todoOf; this.fxSheet = fxSheet;', c, { filename: 'report.js' });
const st = r => c.render(r, { fundOk: false }).stamps;
const R = (o) => Object.assign({ ok: true, ready: true, complete: true, summary: { quantityMilli: 1000, saleFen: 100, cogsFen: 50, grossFen: 50 }, comparison: { quantityMilli: 900, saleFen: 90, cogsFen: 45, grossFen: 45 }, calculationVersion: 'weekly-fifo-v1', asOfBJ: '2026-09-21 09:00', period: { kind: 'lastWeek', start: '2026-09-14', end: '2026-09-20', compare: ['2026-09-07', '2026-09-13'] } }, o || {});

// 1 客户端标准版本与服务端一致
const sv = /const VERSION = '([^']+)'/.exec(srv), cv = /const STD_VERSION = '([^']+)'/.exec(js);
ok(sv && cv && sv[1] === cv[1], '1 客户端 STD_VERSION 与服务端 VERSION 相等');

// 2 平时（完整、标准口径、非自选）：三枚异常印记全不出
{ const s = st(R()); ok(s.full === true && s.verOdd === false && s.cmpOdd === false, '2 平时三枚异常标记全为假'); ok(s.asOf === undefined, '2b 页顶不再有截至印记（问976）'); }
// 3 取数不完整：只出取数不完整
{ const s = st(R({ complete: false })); ok(s.full === false && s.verOdd === false && s.cmpOdd === false, '3 不完整只亮取数不完整'); }
// 4 成本口径未取得、非标准
{ const s = st(R({ calculationVersion: undefined })); ok(s.verOdd === true && s.ver === '成本口径未取得', '4 版本未取得出成本口径印记'); }
{ const s = st(R({ calculationVersion: 'weekly-fifo-v0' })); ok(s.verOdd === true && s.ver === '成本口径 weekly-fifo-v0', '4b 非标准版本出印记并带版本串'); }
// 5 自选期出比较期
{ const s = st(R({ period: { kind: 'custom', start: '2026-09-14', end: '2026-09-20', compare: ['2026-09-07', '2026-09-13'] } })); ok(s.cmpOdd === true && /^比较期 /.test(s.cmp), '5 自选期出比较期印记'); }
// 6 真实未就绪：三枚异常同现
{ const s = st({ ok: false, ready: false }); ok(s.full === false && s.verOdd === true, '6 未就绪取数不完整与成本口径同现'); }
// 7 压力帧：自选加不完整加非标准，四枚齐出
{ const s = st(R({ complete: false, calculationVersion: 'weekly-fifo-v0', period: { kind: 'custom', start: '2026-09-14', end: '2026-09-20', compare: ['2026-09-07', '2026-09-13'] } })); ok(!s.full && s.verOdd && s.cmpOdd && s.cmp, '7 四枚齐出'); }
// 8 模板：四枚各自条件，不再有「取数完整」常显
ok(!/取数完整'?[^不]/.test(wxml.replace(/取数不完整/g, '')), '8 模板不再有「取数完整」常显文案');
ok(/wx:if="\{\{v\.stamps\.verOdd\}\}"/.test(wxml) && /wx:if="\{\{!v\.stamps\.full\}\}"/.test(wxml) && /wx:if="\{\{v\.stamps\.cmpOdd && v\.stamps\.cmp\}\}"/.test(wxml), '8b 三枚各带出现条件');
ok(!/v\.stamps\.asOf/.test(wxml), '8c 页面不再写截至印记（问976）');
// 9 材质：琥珀、青瓷染玻璃，最大不透明度合规，内边距 24rpx，无实心色块
{ const stp = /\.stp\{[^}]*\}/.exec(wxss), warn = /\.stp\.warn\{[^}]*\}/.exec(wxss), cel = /\.stp\.cel\{[^}]*\}/.exec(wxss);
  ok(stp && /padding:8rpx 24rpx/.test(stp[0]) && /margin:0 16rpx 16rpx 0/.test(stp[0]), '9 印记内边距 24rpx、间距 16rpx（8 倍数网格，与 sp3 对齐）');
  const alphas = t => (t.match(/rgba\([^)]*,\s*(\.\d+|\d?\.\d+)\)/g) || []).map(x => parseFloat(/,\s*([\d.]+)\)$/.exec(x)[1]));
  ok(warn && /linear-gradient/.test(warn[0]) && /196,142,58/.test(warn[0]) && Math.max(...alphas(warn[0].replace(/rgba\(255,255,255,[^)]*\)/g, ''))) <= .45, '9b 琥珀印记为染色渐变且色彩不透明度 ≤.45');
  ok(cel && /linear-gradient/.test(cel[0]) && /92,170,172/.test(cel[0]) && /66,146,150/.test(cel[0]) && Math.max(...alphas(cel[0].replace(/rgba\(255,255,255,[^)]*\)/g, ''))) <= .45, '9c 青瓷印记照问062 渐变且色彩不透明度 ≤.45'); }
// 10 不完整不比较逻辑不动
ok(js.indexOf("conNo: (!ok || !(r && r.complete === true)) ? '取数不完整，暂不比较' : ''") >= 0, '10 conNo 不完整不比较逻辑原样');
ok(js.indexOf("if (!v.ok || !v.stamps.full || (v.factors === null && /版本不同|取数不完整/.test(v.noSplit)))") >= 0, '10b AI 不完整不研判原样');
// 11 遗留标注
ok(/问061 遗留[^\n]*非默认比较期线上走不到[^\n]*VERSION_MISMATCH/.test(js), '11 问061 两项遗留在代码注释标明');

// 12 问085-d1 印记材质照定稿：158deg 三段（末段到白 .40）、内圈、投影；青瓷 55% 断点、字 #2F5E60
{ const warn = /\.stp\.warn\{[^}]*\}/.exec(wxss), cel = /\.stp\.cel\{[^}]*\}/.exec(wxss);
  ok(warn && /linear-gradient\(158deg,[^;]*rgba\(196,142,58,\.30\) 0%,[^;]*rgba\(196,142,58,\.14\) 55%,[^;]*rgba\(255,255,255,\.40\) 100%\)/.test(warn[0]), '12 琥珀 158deg 三段且末段到白 .40');
  ok(warn && /box-shadow:var\(--sh-glass\),var\(--sh-ring\),var\(--sh-float\)/.test(warn[0]), '12b 琥珀内圈与投影（问113-G：归 --sh-glass＋--sh-ring＋--sh-float）');
  ok(cel && /linear-gradient\(158deg,/.test(cel[0]) && /rgba\(66,146,150,\.17\) 55%/.test(cel[0]) && /rgba\(255,255,255,\.40\) 100%/.test(cel[0]), '12c 青瓷 158deg、55% 断点、末段到白 .40');
  ok(cel && /color:var\(--cel-ink\)/.test(cel[0]) && !/color:var\(--cel-11\)/.test(cel[0]) && /--cel-ink:#4A4F4E/.test(rd('miniprogram/app.wxss')) && /box-shadow:[^;]*var\(--sh-float\)/.test(cel[0]), '12d 青瓷底字 var(--cel-ink)＝#4A4F4E（问1028 青底字一律深灰，取代问113-F1 的 --cel-11）且带投影（问113-G：var(--sh-float)）'); }
// 13 问083 为什么变：数格（标签在上、数字在下、竖线对齐），不套白格，标签带单位，印记只留截至
{ const fc = /(?:^|\n)\.fc\{[^}]*\}/.exec(wxss), fcs = /\.fcs\{[^}]*\}/.exec(wxss);
  ok(fc && !/background|box-shadow/.test(fc[0]) && /border-left:1rpx solid/.test(fc[0]) && /flex:1/.test(fc[0]), '13 三格无白底、等宽、竖线分隔');
  ok(/\.fc:first-child\{[^}]*border-left:none/.test(wxss), '13b 首格无竖线、不缩进，与上行对齐');
  ok(!/\.lite [^{]*\.fc\b/.test(wxss), '13c 轻量模式不再给三格补底、补框');
  ok(/<text>为什么变<\/text><text class="cgt">\{\{v\.factors\.sum\}\}<\/text>/.test(wxml), '13d 标题「为什么变」与合计同排');
  ok(/\['vol', '量（元）', vf\], \['price', '价（元）', pf\], \['cost', '成本（元）', cf\]/.test(js), '13e 标签带单位且在上');
  ok((wxml.match(/class="fk">\{\{(item|c)\.k\}\}(<text class="fch"[^>]*> <text class="zf"><\/text><\/text>)?<\/view><view class="fv[^"]*">\{\{(item|c)\.v\}\}/g) || []).length === 3, '13f 三块数格都是先标签后数字');
  const sp = c.render(Object.assign(R({ summary: { quantityMilli: 1000, saleFen: 100, cogsFen: 50, grossFen: 500000 }, comparison: { quantityMilli: 900, saleFen: 90, cogsFen: 45, grossFen: 100000 } }), { factors: { displayYuan: { volume: 3000, price: 2000, cost: -1000 } } }), { fundOk: false });
  ok(sp.factors && /^合计 \+4,000\.00 元$/.test(sp.factors.sum) && sp.factors.cells.length === 3 && sp.factors.cells.map(x => x.v).join('|') === '+3,000.00|+2,000.00|−1,000.00', '13g 合计与三格出数（元两位、千分位）'); }

// 14 问083 退回续做：三格、合计元两位带千分位；量、价取服务端精确值四舍五入到分，成本取余数，三格相加＝合计
{ const M = '−', X = (n, d) => ({ numerator: String(n), denominator: String(d) });
  const fx = { displayYuan: { volume: -47941, price: -4793, cost: -1454 }, exact: { total: X(-5418875, 1), volume: X(-47941204, 10), price: X(-4793204, 10), cost: X(-1454342, 10) } };
  const r14 = Object.assign(R({ summary: { quantityMilli: 1000, saleFen: 100, cogsFen: 50, grossFen: -5418875 }, comparison: { quantityMilli: 900, saleFen: 90, cogsFen: 45, grossFen: 0 } }), { factors: fx });
  const v14 = c.render(r14, { fundOk: false });
  ok(v14.factors && v14.factors.cells.map(x => x.v).join('|') === M + '47,941.20|' + M + '4,793.20|' + M + '1,454.35', '14 三格元两位、千分位、成本取余数：' + (v14.factors && v14.factors.cells.map(x => x.v).join('|')));
  ok(v14.factors && v14.factors.sum === '合计 ' + M + '54,188.75 元', '14b 合计 −54,188.75 元：' + (v14.factors && v14.factors.sum));
  ok(v14.factors && /−54,188\.75 元，其中$/.test(v14.factors.head), '14c 标题合计也是两位');
  ok(v14.chg && v14.chg.cells[0].v === M + '54,188.75', '14d 这周变了什么 毛利 −54,188.75');
  ok(!(/54,189|47,941|4,793\b|1,454\b/.test(JSON.stringify(v14.factors.cells.map(x => x.v)).replace(/\.\d\d/g, ''))) || v14.factors.cells.every(x => /\.\d\d$/.test(x.v)), '14e 每格都带两位小数，没有整元数混回');
  const rows = [{ specKey: 'A', exact: { price: X(-4000, 1) } }, { specKey: 'B', exact: { price: X(-3000, 1) } }, { specKey: 'C', exact: { price: X(-1000, 1) } }];
  const sm = (q, sale) => ({ quantityMilli: q, saleFen: sale, cogsFen: 0, grossFen: sale });
  const rs = c.fxSheet({ factors: { rows }, specs: [Object.assign({ specKey: 'A', details: [{ outRef: 'OUT079' }] }, sm(32045, 9870000)), sm(1, 1)], comparisonSpecs: [Object.assign({ specKey: 'A' }, sm(30000, 9300000))] }, 'price', -8000, ['上周', '本周']);
  ok(rs && rs.items.length === 2 && rs.items[0].v === M + '40.00' && rs.items[1].v === M + '30.00' && rs.rest && rs.rest.v === M + '10.00' && rs.total === M + '80.00', '14f 价点开：两规格＋其余＝合计，元两位：' + JSON.stringify(rs && [rs.items.map(x => x.v), rs.rest, rs.total]));
  ok(rs && rs.items[0].cells[0].k === '上周（元/吨）' && rs.items[0].cells[0].v === '3,100.00' && rs.items[0].outs[0].t === 'OUT079', '14g 价点开：上周元/吨两位、出库单列出');
  // 结构：青瓷染色大卡、箭头、三块顺序、竖线对齐
  const cg = /\.cgc\{[^}]*\}/.exec(wxss), al = cg ? (cg[0].match(/rgba\([^)]*\)/g) || []).map(x => parseFloat(x.split(',').pop())) : [];
  ok(cg && /158deg/.test(cg[0]) && al.length >= 3 && al.every(a => a <= 0.45) && !/#[0-9a-fA-F]{3,6}\b/.test(cg[0].replace(/\/\*.*?\*\//g, '')), '14h 青瓷大卡：染色玻璃、不透明度都 ≤.45、没有实心色');
  ok(!/class="[^"]*\bcard\b[^"]*cgc|class="cgc[^"]*\bcard\b/.test(wxml), '14i 大卡不再套 card');
  { const T = { week: '本周变了什么', lastWeek: '上周变了什么', month: '本月变了什么', custom: '自选期变了什么' };
    for (const k of Object.keys(T)) { const v = c.render(R({ period: { kind: k, current: ['2026-09-14', '2026-09-20'], compare: ['2026-09-07', '2026-09-13'] } }), { fundOk: false }); ok(v.chg && v.chg.title === T[k], '14j2 标题随期间 ' + k + ' → ' + T[k]); }
    ok(!/这周变了什么/.test(wxml) && /<text>\{\{v\.chg\.title\}\}<\/text>/.test(wxml), '14j3 界面不写死「这周变了什么」，标题绑 v.chg.title'); }
  const i1 = wxml.indexOf('{{v.chg.title}}'), i2 = wxml.indexOf('<text>为什么变</text>'), i3 = wxml.indexOf('该定的三件事');
  ok(i1 > 0 && i2 > i1 && i3 > i2, '14j 顺序：变了什么（标题随期间）、为什么变、该定的三件事');
  ok(/class="fch" wx:if="\{\{item\.tap\}\}"> <text class="zf"><\/text>/.test(wxml) && /bindtap="\{\{item\.tap \? 'dtOpen' : ''\}\}" data-k="factor"/.test(wxml), '14k 量、价、成本三格后带 › 且可点开');
  ok((wxml.match(/<view class="fcs">/g) || []).length >= 3 && /\.fc:first-child\{ ?padding-left:0; ?border-left:none; ?\}/.test(wxss), '14l 三块共用同一个数格，竖线逐行对齐');
  ok(c.todoOf(R({ lossOrders: { count: 1, totalFen: -2078, tonsMilli: 10388 }, specs: [{ specKey: 'S1', quantityMilli: 5000 }], inventory: { aged30Milli: 240255, aged30ValueFen: 100000000, aged30Specs: [{}, {}] } })).map(x => x.id).join() === 'loss,aged,plan', '14m 该定的三件事有数才出：亏损单、压库处置、补货');
  ok(c.todoOf(R()).length === 0, '14n 没数据的事不出'); }

if (MUT) { process.exit(bad ? 1 : 0); }
console.log('d2550 ' + (n - bad) + '/' + n + (bad ? ' 有不通过' : ' 全过'));
if (bad) process.exit(1);

const MUTS = [
  ['成本口径常显', P + 'wxml', 'wx:if="{{v.stamps.verOdd}}"', ''],
  ['取数完整常显', P + 'wxml', 'wx:if="{{!v.stamps.full}}">取数不完整', '>{{v.stamps.full ? "取数完整" : "取数不完整"}}'],
  ['比较期常显', P + 'wxml', '{{v.stamps.cmpOdd && v.stamps.cmp}}', '{{v.stamps.cmp}}'],
  ['标准版本写错', P + 'js', "const STD_VERSION = 'weekly-fifo-v1'", "const STD_VERSION = 'weekly-fifo-v9'"],
  ['verOdd 恒假', P + 'js', 'verOdd: !(r && r.calculationVersion === STD_VERSION)', 'verOdd: false'],
  ['cmpOdd 恒真', P + 'js', "cmpOdd: !!(period && period.kind === 'custom')", 'cmpOdd: true'],
  ['内边距退回 20', P + 'wxss', 'padding:8rpx 24rpx', 'padding:8rpx 20rpx'],
  ['琥珀退成实心', P + 'wxss', 'rgba(196,142,58,.30) 0%', 'rgba(196,142,58,.90) 0%'],
  ['青瓷过纯', P + 'wxss', 'rgba(92,170,172,.34) 0%', 'rgba(92,170,172,.80) 0%'],
  ['不完整不比较被拆', P + 'js', "conNo: (!ok || !(r && r.complete === true)) ? '取数不完整，暂不比较' : ''", "conNo: ''"],
  ['遗留注释删掉', P + 'js', '问061 遗留', '问061 说明'],
  ['琥珀角度退回 180', P + 'wxss', 'linear-gradient(158deg, rgba(196,142,58,.30)', 'linear-gradient(180deg, rgba(196,142,58,.30)'],
  ['琥珀内圈去掉', P + 'wxss', 'rgba(255,255,255,.40) 100%);box-shadow:var(--sh-glass),var(--sh-ring),var(--sh-float);}', 'rgba(255,255,255,.40) 100%);box-shadow:none;}'],
  ['青瓷断点退回 60', P + 'wxss', 'rgba(66,146,150,.17) 55%', 'rgba(66,146,150,.17) 60%'],
  ['青瓷字色退回', P + 'wxss', '.stp.cel{color:var(--cel-ink)', '.stp.cel{color:#2F5F61'],
  ['三格退回白底', P + 'wxss', '.fc{flex:1;', '.fc{background:rgba(255,255,255,.66);flex:1;'],
  ['首格竖线补回', P + 'wxss', '.fc:first-child{padding-left:0;border-left:none;}', '.fc:first-child{padding-left:0;}'],
  ['标签去单位', P + 'js', "['vol', '量（元）', vf]", "['vol', '量', vf]"],
  ['标题去掉', P + 'wxml', '<text>为什么变</text>', '<text>毛利</text>'],
  ['数字在上', P + 'wxml', '<view class="fk">{{item.k}}<text class="fch" wx:if="{{item.tap}}"> <text class="zf"></text></text></view><view class="fv">{{item.v}}</view>', '<view class="fv">{{item.v}}</view><view class="fk">{{item.k}}<text class="fch" wx:if="{{item.tap}}"> <text class="zf"></text></text></view>'],
  ['合计退回整元', P + 'js', 'const signed2 = fen => signed(fen, yuan2(Math.abs(fen)));', 'const signed2 = fen => signed(fen, yuan(Math.abs(fen)));'],
  ['取整整元混回界面', P + 'js', "v: num(x[2]) ? signed2(x[2]) : '—', fen: x[2]", "v: num(x[2]) ? signed(x[2], yuanOf(Math.round(Math.abs(x[2]) / 100))) : '—', fen: x[2]"],
  ['量价退回已取整整元', P + 'js', 'let vf = ex ? ratFen(ex.volume) : null, pf = ex ? ratFen(ex.price) : null', 'let vf = null, pf = null'],
  ['成本不取余数', P + 'js', 'cf = total - vf - pf;', 'cf = ratFen(ex.cost);'],
  ['大卡改实心', P + 'wxss', 'rgba(92,170,172,.34) 0%, rgba(66,146,150,.17) 55%, rgba(255,255,255,.40) 100%);border:1rpx solid var(--white-a6)', 'rgba(92,170,172,.95) 0%, rgba(66,146,150,.17) 55%, rgba(255,255,255,.40) 100%);border:1rpx solid var(--white-a6)'],
  ['去掉箭头', P + 'wxml', '<text class="fch" wx:if="{{item.tap}}"> <text class="zf"></text></text>', ''],
  ['三件事去掉', P + 'wxml', '该定的三件事', '该定的事'],
  ['这周变了什么去掉', P + 'wxml', '{{v.chg.title}}', '本期'],
  ['标题改回固定这周', P + 'wxml', '{{v.chg.title}}', '这周变了什么'],
  ['标题不跟期间', P + 'js', "chg = { title: ((", "chg = { title0: (("],
  ['其余规格不对账', P + 'js', "v: signed2(cellFen - shown) }", "v: signed2(cellFen) }"],
];
let red = 0;
for (const [nm, file, from, to] of MUTS) {
  const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D2550_MUT: JSON.stringify({ file, from, to }) }), encoding: 'utf8' });
  const isRed = r.status !== 0 && r.status !== 3;
  console.log('反证 ' + nm + '：' + (isRed ? '红（符合）' : '没红（退出码 ' + r.status + '）'));
  if (isRed) red++;
}
console.log('d2550 反证 ' + red + '/' + MUTS.length);
if (red !== MUTS.length) process.exit(1);
