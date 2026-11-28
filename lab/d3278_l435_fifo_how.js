// d3278 · 问088 L435 报表数字「怎么算的」：库存货值 FIFO 逐层剩余吨数和成本、毛利先出哪批各出多少吨
// 反证：撤掉服务端逐层、分公司不给批次、更早合计、先出用尽判断、页面挂接、半屏，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  srv: ['cloudfunctions/api/weeklyreport.js', 'fifoLayers: inScope ? undefined : layersOf(pool), ', ''],
  scope: ['cloudfunctions/api/weeklyreport.js', 'fifoLayers: inScope ? undefined : layersOf(pool)', 'fifoLayers: layersOf(pool)'],
  rest: ['miniprogram/pages/report/fifohow.js', "  if (rn > 0) layers.push(", "  if (false) layers.push("],
  used: ['miniprogram/pages/report/fifohow.js', "(i < ins.length - 1 && r === 0 ? '　用尽' : '')", "''"],
  hook: ['miniprogram/pages/report/index.js', "if (fq) this.setData({ fq: fq, fqShow: true }); },\n  fqInv()", "},\n  fqInv()"],
  sheet: ['miniprogram/pages/report/index.wxml', 'show="{{fqShow}}"', 'show="{{false}}"']
});
const wr = L.src('cloudfunctions/api/weeklyreport.js');
// 1～4 服务端：从同一个 pool 取剩余层，按入库日由早到晚，超 40 层的更早部分合成一层
const a = wr.indexOf('const LAYER_CAP'), b = wr.indexOf('function inventory(');
const sum = (x, y) => x + y;
const layersOf = new Function('sum', wr.slice(a, b) + '\nreturn layersOf;')(sum);
const pool = { specs: {
  'luo25': { layers: [{ id: 'JH-0915-02#0', date: '2026-09-15', leftMilli: 120000, leftFen: 45120000 }, { id: 'JH-0930-04#0', date: '2026-09-30', leftMilli: 180000, leftFen: 69165000 }, { id: 'x', date: '2026-09-01', leftMilli: 0, leftFen: 0 }] },
  'pan8': { layers: [{ id: 'JH-0922-01#1', date: '2026-09-22', leftMilli: 260000, leftFen: 98540000 }] } } };
const lo = layersOf(pool);
L.ok(lo.n === 3 && lo.rows.map(x => x.batch).join() === 'JH-0915-02,JH-0922-01,JH-0930-04' && lo.rest === null, '1 服务端逐层：跨规格按入库日排、去掉已用尽层、批次号去行号');
L.ok(lo.rows[0].leftMilli === 120000 && lo.rows[0].leftFen === 45120000 && lo.rows[0].specKey === 'luo25', '2 每层带剩余吨（千分吨）、剩余成本（分）、规格');
const big = { specs: { s: { layers: Array.from({ length: 45 }, (_, i) => ({ id: 'B' + String(i).padStart(2, '0'), date: '2026-08-' + String(i % 28 + 1).padStart(2, '0'), leftMilli: 1000, leftFen: i === 0 ? null : 380000 })) } } };
const lb = layersOf(big);
L.ok(lb.rows.length === 40 && lb.rest && lb.rest.n === 5 && lb.rest.leftMilli === 5000, '3 超 40 层：最近 40 层逐层给，更早 5 层合成一层');
L.ok(/fifoLayers: inScope \? undefined : layersOf\(pool\)/.test(wr), '4 批次号是入库单据层面：分公司／科室领导（inScope）不给');
// 5～10 页面排版（预览那组数）
const FH = require('../miniprogram/pages/report/fifohow.js');
const I = { quantityMilli: 2395000, bookValueFen: 910000000, fifoLayers: { n: 7, rows: [
  { batch: 'JH-0801-01', date: '2026-08-01', leftMilli: 1000000, leftFen: 379000000 }, { batch: 'JH-0810-01', date: '2026-08-10', leftMilli: 835000, leftFen: 318175000 },
  { batch: 'JH-0915-02', date: '2026-09-15', leftMilli: 120000, leftFen: 45120000 }, { batch: 'JH-0922-01', date: '2026-09-22', leftMilli: 260000, leftFen: 98540000 },
  { batch: 'JH-0930-04', date: '2026-09-30', leftMilli: 180000, leftFen: 69164820 }], rest: null } };
const iv = FH.inv(I);
L.ok(iv && iv.title === '库存货值　怎么算的　FIFO' && iv.layers.length === 4, '5 半屏标题照图，逐层 3 层＋更早合计 1 层');
L.ok(iv.layers[0].head === 'JH-0915-02　入库 09-15' && iv.layers.map(x => x.cells.map(c => c.k).join('/'))[0] === '剩余（吨）/入库价（元/吨）/成本（万元）', '6 层标题「批次　入库 月-日」，数格 剩余（吨）／入库价（元/吨）／成本（万元）');
L.ok(iv.layers[0].cells.map(c => c.v).join(' ') === '120.000 3,760.00 45.120' && iv.layers[2].cells[1].v === '3,842.49', '7 吨 3 位、元 2 位千分位、万元 3 位：' + iv.layers[0].cells.map(c => c.v).join(' '));
L.ok(iv.layers[3].head === '更早 2 层合计' && iv.layers[3].cells[0].v === '1,835.000' && iv.layers[3].k === 'rest', '8 更早 N 层合计放最后：' + iv.layers[3].head + ' ' + iv.layers[3].cells[0].v);
L.ok(iv.tot.map(x => x.k + '=' + x.v).join('|') === '库存合计（吨）=2,395.000|货值合计（万元）=910.000' && iv.tot[1].c === 'vw', '9 合计用服务端在库吨、货值（与卡上同一个数），货值琥珀');
L.ok(FH.inv({ quantityMilli: 1 }) === null && FH.inv({ fifoLayers: { rows: [] } }) === null, '10 旧封存／分公司没有逐层：不出入口');
const specs = [{ specKey: 'luo25', details: [
  { inRef: 'JH-0904-02', inDate: '2026-09-04', outRef: 'CK-1012-01', outLine: 0, outDate: '2026-10-12', quantityMilli: 15000, saleFen: 6000000, cogsFen: 5662500 },
  { inRef: 'JH-0828-01', inDate: '2026-08-28', outRef: 'CK-1012-01', outLine: 0, outDate: '2026-10-12', quantityMilli: 25000, saleFen: 10000000, cogsFen: 9422500 },
  { inRef: 'JH-0828-01', inDate: '2026-08-28', outRef: 'CK-1001-03', outLine: 1, outDate: '2026-10-01', quantityMilli: 5000, saleFen: 1900000, cogsFen: 1950000 }] }];
const I2 = { fifoLayers: { rows: [{ batch: 'JH-0904-02', date: '2026-09-04', leftMilli: 260000, leftFen: 1 }], rest: null } };
const gr = FH.gross(specs, I2, k => k === 'luo25' ? '三级螺纹 25' : k);
const g0 = gr && gr.lines[0];
L.ok(gr && gr.title === '毛利　怎么算的　FIFO' && gr.lines.length === 2 && g0.head === '三级螺纹 25　出库 40.000 吨', '11 毛利半屏：按出库行归组，新的在前，「规格　出库 N 吨」');
L.ok(g0.cells.map(c => c.k + '=' + c.v).join('|') === '售价（元/吨）=4,000.00|成本（万元）=15.085|毛利（万元）=0.915' && g0.cells[2].c === 'vc', '12 售价（元/吨）／成本（万元）／毛利（万元），赚钱青色');
L.ok(g0.bs.map(b => b.head).join('｜') === '先出 JH-0828-01　用尽｜再出 JH-0904-02', '13 先出老批（用尽）再出新批（问819 逐条下发）：' + g0.bs.map(b => b.head));
L.ok(g0.bs.map(b => b.cells.map(c => c.k + '=' + c.v).join('|')).join('｜') === '出（吨）=25.000|批次余（吨）=0.000｜出（吨）=15.000|批次余（吨）=260.000', '14 每条批次各自「出（吨）」「批次余（吨）」（问819 逐条下发，出合计 25+15 不变）');
const g1 = gr.lines[1];
L.ok(g1.cells[2].c === 've' && g1.cells[2].v === '−0.050' && g1.bs.length === 1 && g1.bs[0].head === '出自 JH-0828-01', '15 亏钱红色、负号用「−」；只出一批写「出自」');
L.ok(FH.gross([{ specKey: 'x', details: [specs[0].details[0]] }], { fifoLayers: { rows: [], rest: { n: 3, leftMilli: 1 } } }).lines[0].bs[0].cells[1].v === '—', '16 层没全给时查不到的批次不硬写 0');
L.ok(FH.gross([{ specKey: 'x' }], null) === null, '17 没有批次明细（分公司）：不出入口');
// 页面挂接（静态）
const js = L.src('miniprogram/pages/report/index.js'), wx = L.src('miniprogram/pages/report/index.wxml'), css = L.src('miniprogram/pages/report/index.wxss');
L.ok(/require\('\.\/fifohow\.js'\)/.test(js) && /fqGross\(\) \{[^\n]*FH\.gross\(r\.specs, r\.inventory, specShort\)[^\n]*fqShow: true/.test(js) && /fqInv\(\) \{[^\n]*FH\.inv\(r\.inventory\)[^\n]*fqShow: true/.test(js), '18 两个入口各开半屏');
L.ok(/fifoG: !!\(ok && Array\.isArray\(r\.specs\)/.test(js) && /fifoI: !!\(ok && r\.inventory && r\.inventory\.fifoLayers/.test(js), '19 有逐层数才给入口');
L.ok((wx.match(/>怎么算的 <text class="zf"><\/text></g) || []).length === 2 && /wx:if="\{\{!v\.pe && v\.fifoG\}\}"[^\n]*bindtap="fqGross"/.test(wx) && /wx:if="\{\{v\.fifoI\}\}"[^\n]*bindtap="fqInv"/.test(wx), '20 毛利数格旁、货和钱压在哪旁各一个「怎么算的 ›」（问841：本期无业务 v.pe 时毛利旁不出）');
L.ok(/show="\{\{fqShow\}\}" title="\{\{fq\.title\}\}" has-foot="\{\{true\}\}"/.test(wx) && /class="fqok" bindtap="fqClose"[^>]*>完成</.test(wx), '21 半屏：标题、底部「完成」');
L.ok(/class="nmg"><view class="nmc" wx:for="\{\{item\.cells\}\}"/.test(wx) && !/·/.test(wx.slice(wx.indexOf('问088 L435（预览'))), '22 全部用数格，不用「·」串数');
const seg = css.split('问088 L435')[1] || '';
L.ok(/\.lite \.fqg\{/.test(seg) && /\.lite \.fqok\{/.test(seg) && /\.fq\.lite \.ly\{/.test(seg), '23 降级帧 .lite');
const sp = ((seg.match(/(?:^|[;{\s])(?:margin|padding|height|min-height|margin-top|padding-bottom)\s*:[^;}]*/g) || []).join(' ').match(/(\d+)rpx/g)) || [];
L.ok(sp.length >= 8 && sp.every(x => parseInt(x, 10) % 8 === 0), '24 间距 rpx 取 8 的倍数：' + sp.length + ' 处');
L.ok(/\.fqg\{[^}]*height:88rpx/.test(seg) && /\.fqok\{[^}]*height:96rpx/.test(seg), '25 热区 ≥88rpx');
// 问1044（1aa9f4589）全站胶囊统一：.fqg 与 .exp 同走 --g1 中性玻璃胶囊（半透明渐变＋三层玻璃影＋青瓷深灰字 --cel-ink），不再自带 158deg 青瓷渐变；仍不许纯白、不许实心色块
const glassRule = (css.match(/\.exp,\.fqg,\.lite \.exp,\.lite \.fqg\{[^}]*\}/) || [''])[0];
L.ok(!/#fff[;,\s)]|#FFFFFF/i.test(seg) && !/(?<!\.lite )\.fqg\{[^}]*background/.test(seg) && /background:var\(--g1\)/.test(glassRule) && /box-shadow:var\(--sh-glass\),var\(--sh-ring\),var\(--sh-float\)/.test(glassRule) && /color:var\(--cel-ink\)/.test(glassRule) && /border-radius:999rpx/.test(glassRule) && /--g1:linear-gradient\(180deg,rgba\(255,255,255,\.88\),rgba\(255,255,255,\.7\)\)/.test(L.src('miniprogram/app.wxss')), '26 胶囊为半透明玻璃（--g1＋三层玻璃影＋深灰字），不用纯白、不做实心色块（问1044 取代原青瓷渐变）');
L.ok(!/wx\.request|call\(|cloud\./.test(L.src('miniprogram/pages/report/fifohow.js')), '27 只排服务端下发的数，不另取、不另算 FIFO');
L.done(__filename, { srv: 1, scope: 1, rest: 1, used: 1, hook: 1, sheet: 1 });
