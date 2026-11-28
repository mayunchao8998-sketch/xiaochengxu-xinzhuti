// d2075 · 2026-10-16 AI 检查 第7项其余中低：
//   m1 outbound：更正单不算车、没填售价的吨数另说；sales：没填售价不答成「没有成交」、净吨不为正不给均价
//   m2 车辆趟次：完整车牌整牌相等（不被含这串的别的车牌混进来）、全角车牌认得、更正单不是一趟
//   m3 approvals 单号不分大小写；待确认凭证按盖章单传齐（wbDone）算
//   m4 fundLimitOf 批次记录有坏行 → 额度暂不可用（不静默滤掉报偏小）
//   m5 带牌号规格（HRB400E 20*9）出库查得到
//   m6 客户全貌：笔数按单数、未来出库不算、更正单不算一笔
//   m7 单据识别：日期要真实、认不出的品类不当螺纹钢、超 6000 字写明
//   m8 节假日日历只录到 2026：区间越过要写；月日说法跨年；批数不合法要说
//   反证 D2075_REVERT=1
const fs = require('fs'), path = require('path'), Module = require('module');
const REVERT = process.env.D2075_REVERT === '1';
const IDX_REPLACE = [];   // index.js 由 load() 自己读源码加载，不走 Module 钩子，反证改走 load 的 replace
if (REVERT) {
  const js = Module._extensions['.js'];
  const A = [
    [/ai\/tools2\.js$/, "if (o.correctsCode) nCorr++; else cars += Math.max(1, Object.keys(plates).length);", "cars += Math.max(1, Object.keys(plates).length);"],
    [/ai\/tools2\.js$/, "if (!(p > 0)) { if (w > 0) noPrice++; return; }", "if (!(p > 0)) return;"],
    [/ai\/tools2\.js$/, "(W > 0 ? '成交均价 ' + avgP + ' 元/吨' : '净吨不为正，不给均价')", "('成交均价 ' + avgP + ' 元/吨')"],
    [/ai\/data\.js$/, "return q.length >= 7 ? strip(x) === strip(q) : x.indexOf(q) >= 0;", "return String(s || '').toUpperCase().replace(/[\\s·•\\-_.]/g, '').indexOf(k) >= 0;"],
    [/ai\/data\.js$/, "if (o.correctsCode) return;   // 2026-10-16：更正单（负吨）不是一趟", ""],
    [/ai\/tools2\.js$/, "showCode(x).toUpperCase() === code.toUpperCase()", "showCode(x) === code"],
    [/ai\/tools2\.js$/, "String(x.schemeCode || x.code || '').toUpperCase() === code.toUpperCase()", "String(x.schemeCode || x.code || '') === code"],
    [/ai\/tools2\.js$/, "String(x.code || '').toUpperCase() === code.toUpperCase()", "String(x.code || '') === code"],
    [/ai\/tools2\.js$/, "{ wbDone: data.wbAllDone(o) }) || {}).code", "undefined) || {}).code"],
    [/ai\/data\.js$/, "if (cfg.fundBatches.some(x => !x || typeof x !== 'object'", "if (false && cfg.fundBatches.some(x => !x || typeof x !== 'object'"],
    [/ai\/index\.js$/, "require('./tools2.js').specAskLoose(String(safe.spec))", "require('./specs.js').specAsk(String(safe.spec))"],
    [/ai\/overview\.js$/, "if (String(o.date || '') > today) return;", ""],
    [/ai\/overview\.js$/, "if (!o.correctsCode && (o.items || []).length) n++;", "n += (o.items || []).length;"],
    [/ai\/doc\.js$/, "return !isNaN(d) && d.toISOString().slice(0, 10) === t ? t : null; };", "return t; };"],
    [/ai\/doc\.js$/, "(/螺|纹|筋|HRB|钢/i.test(s) ? '螺纹钢' : null)", "(s ? '螺纹钢' : null)"],
    [/ai\/index\.js$/, "if (clipped) note =", "if (false) note ="],
    [/ai\/tools2\.js$/, "if (fn.name === 'priceHistory') {", "if (false) {"],
    [/ai\/assistant\.js$/, "return cur > core.ymdAdd(today, 60) &&", "return false &&"],
    [/ai\/tools2\.js$/, "if (nBad) text +=", "if (false) text +="]];
  A.filter(x => /index/.test(String(x[0]))).forEach(x => IDX_REPLACE.push({ from: x[1], to: x[2] }));
  Module._extensions['.js'] = function (mod, filename) {
    const hits = A.filter(x => x[0].test(filename) && !/index\\\.js/.test(String(x[0]))); if (!hits.length) return js(mod, filename);
    let u = fs.readFileSync(filename, 'utf8');
    for (const [, f, t] of hits) { if (u.indexOf(f) < 0) { console.log('撤修锚点没找到：' + f); process.exit(3); } u = u.split(f).join(t); }
    mod._compile(u, filename);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const ai = load('cloudfunctions/ai/index.js', { replace: IDX_REPLACE });
const llm = require(path.join(AI, 'llm.js')), asst = require(path.join(AI, 'assistant.js')), T2 = require(path.join(AI, 'tools2.js')), D = require(path.join(AI, 'data.js')), DOC = require(path.join(AI, 'doc.js')), ocr = require(path.join(AI, 'ocr.js'));
const stub = require('./stubs/wx-server-sdk.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
let AGENT = [], LASTTOOL = '';
llm._setModel(async p => {
  const sys = String(p.messages[0].content);
  if (/当前用户岗位/.test(sys)) {
    const tm = p.messages.filter(m => m.role === 'tool').pop(); if (tm) LASTTOOL = String(tm.content);
    const step = AGENT.shift() || { say: '（没脚本）' };
    const msg = step.call ? { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: step.call, arguments: JSON.stringify(step.args || {}) } }] } : { role: 'assistant', content: step.say };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 30 } };
  }
  return { text: '```json\n' + JSON.stringify({ rows: [{ spec: 'Φ16×9000', pieces: 1, weight: 1 }] }) + '\n```', usage: { total_tokens: 10 } };
});
const T = '2026-10-16';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'a', uid: 'o-a', _openid: 'o-a', name: '马芸超', role: 'admin', status: 'active', phoneVerified: true }];
  S.prices = []; S.millstock = [{ _id: 'CONFIG', fundLimit: 5000000 }];
  S.orders = [
    { _id: 'o1', code: 'CK-1', mode: 'out', date: '2026-10-08', party: '立昂', truck: '晋A12345', totalWeight: 30, items: [{ spec: 'Φ20×9000', weight: 30, truck: '晋A12345', salePrice: 3300, saleAmount: 99000 }] },
    { _id: 'o2', code: 'CK-2', mode: 'out', date: '2026-10-09', party: '立昂', truck: '晋A12345', items: [{ spec: 'Φ20×9000', weight: 2, truck: '晋A12345' }] },
    { _id: 'o3', code: 'GZ-3', mode: 'out', date: '2026-10-10', party: '立昂', truck: '晋A12345', correctsCode: 'CK-1', items: [{ spec: 'Φ20×9000', weight: -1, truck: '晋A12345', salePrice: 3300, saleAmount: -3300 }] },
    { _id: 'o4', code: 'CK-4', mode: 'out', date: '2026-10-11', party: '立昂', truck: '晋A123456', items: [{ spec: 'Φ16×9000', weight: 5, truck: '晋A123456', salePrice: 3300, saleAmount: 16500 }] },
    { _id: 'o5', code: 'CK-5', mode: 'out', date: '2026-10-20', party: '立昂', truck: '晋Z99999', items: [{ spec: 'Φ16×9000', weight: 7, truck: '晋Z99999', salePrice: 3300, saleAmount: 23100 }] },
    { _id: 'o6', code: 'th-6', mode: 'out', date: '2026-10-12', party: '甲', truck: '晋B11111', exported: true, ticketNo: 'SJTH-202610-006', items: [{ spec: 'Φ16×9000', weight: 3, truck: '晋B11111', salePrice: 3000, saleAmount: 9000 }],
      warehouseBills: [{ truck: '晋B11111', at: 1, rows: [{ spec: 'Φ16×9000', pieces: 1 }] }] },
    { _id: 'o7', code: 'CK-7', mode: 'out', date: '2026-10-12', party: '丙', truck: '晋B22222', items: [{ spec: 'Φ16×9000', weight: 3, truck: '晋B22222', salePrice: 3000, saleAmount: 9000 }] }];
  S.plans = []; S.binder_marks = []; S.aidaily = []; S.ailogs = []; S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
}
async function run(call, args) { as('o-b'); LASTTOOL = ''; AGENT = [{ call: call, args: args || {} }, { say: '（按查到的说）' }]; await ai.main({ action: 'assistant', question: '（' + call + '）' }); return LASTTOOL; }
(async () => {
  seed();
  const env = { orders: async () => S.orders, ownOrders: async () => S.orders, ordersAll: async () => S.orders, prices: async () => [], plans: async () => [] };
  const boss = { role: 'admin', _openid: 'o-a' };
  console.log('m1 出库／成交');
  let r = await T2.ANSWER.outbound(boss, { from: '2026-10-08', to: '2026-10-10' }, T, env); console.log('  ' + r.text);
  ok(/发货 2 车/.test(r.text) && /含 1 张更正单/.test(r.text), '更正单不算车（2 车，不是 3 车），并写明含 1 张更正单');
  ok(/没填售价/.test(r.text), '没填售价的 2 吨另说');
  r = await T2.ANSWER.sales(boss, { from: '2026-10-09', to: '2026-10-09' }, T, env); console.log('  ' + r.text);
  ok(!/没有成交记录/.test(r.text) && /1 笔发货没填售价/.test(r.text), '只有没填售价的发货：不答成「没有成交记录」');
  r = await T2.ANSWER.sales(boss, { from: '2026-10-10', to: '2026-10-10' }, T, env); console.log('  ' + r.text);
  // 2026-10-17：02c8e1c6（A1 #9）起这段只有更正单时改说「没有新成交，只有 N 笔更正，冲减 X 吨」（tools2.js:343），不再走「净吨不为正」那句；
  //   改判：两种说法认一种，仍不许出「成交均价 0」，也不许报成「成交 1 笔、-1.000 吨」
  ok((/净吨不为正，不给均价/.test(r.text) || /没有新成交，只有 1 笔更正，冲减 1\.000 吨/.test(r.text)) && !/成交均价 0/.test(r.text) && !/成交 \d+ 笔、-/.test(r.text), '净吨为负：不报「成交均价 0」');
  console.log('m2 车辆趟次');
  let t = await D.vehicleTrips(boss, '晋A12345', '2026-10-01', '2026-10-31'); console.log('  ' + JSON.stringify(t.map(x => x.code)));
  ok(JSON.stringify(t.map(x => x.code).sort()) === JSON.stringify(['CK-1', 'CK-2']), '整牌相等：晋A12345 不混进晋A123456，更正单 GZ-3 不是一趟');
  t = await D.vehicleTrips(boss, core().normPlate('晋Ａ１２３４５'), '2026-10-01', '2026-10-31'); ok(t.length === 2, '全角字母数字也认得');
  S.orders.push({ _id: 'o8', code: 'CK-8', mode: 'out', date: '2026-10-13', truck: '晋Ａ１２３４５', items: [{ spec: 'Φ16×9000', weight: 1, truck: '晋Ａ１２３４５', salePrice: 1, saleAmount: 1 }] });
  t = await D.vehicleTrips(boss, '晋A12345', '2026-10-01', '2026-10-31'); ok(t.some(x => x.code === 'CK-8'), '库里存成全角的车牌也能被半角车牌查到');
  console.log('m3 approvals');
  r = await T2.ANSWER.approvals(boss, { code: 'TH-6' }, T, env); console.log('  ' + r.text); ok(!/没找到/.test(r.text), '单号小写存、大写问：找得到');
  r = await T2.ANSWER.approvals(boss, {}, T, env); console.log('  ' + r.text);
  ok(/待确认凭证 1 张/.test(r.text), '盖章单传齐的出库单算「待确认凭证」（wbDone）');
  console.log('m4 fundLimitOf');
  ok(D.fundLimitOf({ fundBatches: [{ id: 'a', date: '2026-08-14', amount: 100 }] }) === 100, '好记录照算');
  const fl = c => { try { return D.fundLimitOf(c); } catch (e) { return 'throw'; } };
  ok(fl({ fundBatches: [{ id: 'a', date: '2026-08-14', amount: 100 }, { id: 'b', date: '2026-13-45', amount: 50 }] }) === null, '有坏日期的行：额度暂不可用，不报 100');
  ok(fl({ fundBatches: [{ id: 'a', date: '2026-08-14', amount: 100 }, null] }) === null, '有空行：额度暂不可用');
  console.log('m5 带牌号规格');
  let tx = await run('getOutbound', { from: '2026-10-08', to: '2026-10-10', spec: 'HRB400E 20*9' }); console.log('  ' + tx);
  ok(!/没有出库/.test(tx) && /发货/.test(tx), '「HRB400E 20*9」能查到 Φ20×9000 的出库');
  console.log('m6 客户全貌');
  const OV = require(path.join(AI, 'overview.js'));
  const H = { t3: v => Number(v).toFixed(3), w2: v => (v / 10000).toFixed(2), own: () => true, ownOrdersOf: () => [], normSpec: s => s };
  r = await OV.custOverview(boss, { party: '立昂' }, T, Object.assign({}, env, { plans: async () => [] }), H).catch(e => ({ text: '抛 ' + e.message })); console.log('  ' + r.text);
  ok(/累计成交 3 笔/.test(r.text), '立昂：CK-1、CK-2、CK-4 三单（一单多行按单、更正单不算一笔、10-20 的未来出库不算）');
  console.log('m7 单据识别');
  const nz = DOC.normalize('saleInvoice', { no: '12345678', date: '2026-13-45', inc: 100, buyer: 'x' });
  ok(nz.date === null && nz.low.indexOf('date') >= 0, '2026-13-45 不放行，进没把握');
  const nl = DOC.normalize('lookup', { rows: [{ cat: '未知品类', dia: 20, len: 9000, weight: 1 }] });
  ok(nl.low.indexOf('rows.0.cat') >= 0, '认不出的品类进没把握（不静默当螺纹钢）');
  ocr._setClient({ GeneralBasicOCR: async () => ({ TextDetections: Array.from({ length: 1000 }, (_, i) => ({ DetectedText: '第' + String(i).padStart(4, '0') + '行 规格 Φ16×9000 数量 12 重量 30.100吨 ' + '备'.repeat(23), Polygon: [{ X: 1, Y: i * 20 }, { X: 90, Y: i * 20 }, { X: 90, Y: i * 20 + 10 }, { X: 1, Y: i * 20 + 10 }] })) }) });
  stub.downloadFile = async () => ({ fileContent: Buffer.from('x') });
  as('o-a');
  const fid = require('./load').envHost() + 'outbill/' + require('crypto').createHash('sha256').update('o-a').digest('hex').slice(0, 12) + '/2075.jpg';   // 2026-10-18 C035：带上传人段、环境号对
  const dr = await ai.main({ action: 'docShadow', kind: 'outBill', fileID: fid, rule: null }); console.log('  docShadow ' + JSON.stringify(dr).slice(0, 120));
  const qd = await ai.main({ action: 'qDoc', kind: 'outBill', fileID: fid }); console.log('  qDoc ' + JSON.stringify(qd).slice(0, 220));
  // 每行恰 59 字＋换行＝60，100 行一段（5999 字，再加一行就超 6000），4 段读满正好 24000；N 钉死等于实现常量 SEG×MAXSEG，不留区间
  const LDOC = require(path.join(AI, 'longdoc.js'));
  ok(LDOC.SEG === 6000 && LDOC.MAXSEG === 4, '分段常量：每段 6000 字、最多 4 段（实现 longdoc.js）');
  ok(qd.ok && qd.data && /只识别了前 (\d+) 字/.test(qd.data.note || '') && Number(RegExp.$1) === LDOC.SEG * LDOC.MAXSEG && Number(RegExp.$1) === 24000, '图片文字超 24000 字（分 4 段读满）：识别结果带「只识别了前 24000 字」，N 精确等于 SEG×MAXSEG（实测 N＝' + RegExp.$1 + '）');
  console.log('m8 日历／月日跨年／批数');
  r = await T2.ANSWER.priceHistory(boss, { spec: 'Φ16×9000', from: '2026-12-20', to: '2027-02-20' }, T, env); console.log('  ' + r.text);
  ok(/节假日日历只录到 2026 年/.test(r.text), '区间越过 2026：写明日历只录到 2026');
  ok(asst.normDate('12月5日', '2027-01-03') === '2026-12-05', '1 月初问「12月5日」＝去年');
  ok(asst.normDate('10月20日', T) === '2026-10-20', '近期未来的月日不回退');
  S.orders.push({ _id: 'in9', code: 'RK-9', mode: 'in', date: '2026-10-01', verified: true, items: [{ spec: 'Φ16×9000', weight: 10, settled: true, costPrice: 3000, costAmount: 30000 }] });
  r = await T2.ANSWER.inboundBatches(boss, { n: 'abc' }, T, env); console.log('  ' + r.text);
  ok(/不是正整数/.test(r.text), '批数不合法：写明');
  console.log(bad ? ('d2075 ❌ ' + bad + ' 项不过' + (REVERT ? '（撤修模式）' : '')) : ('d2075 ✅ 全过' + (REVERT ? '（撤修模式，不该全过）' : '')));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
function core() { return require(path.join(AI, 'core.js')); }
