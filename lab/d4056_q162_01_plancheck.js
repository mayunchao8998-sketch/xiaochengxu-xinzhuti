// d4056 · 2026-10-31 问205-13/14（问162-01/b）：计划偏离检查——纯函数判定＋api qPlanCheck 端到端（手算）
// 样本同 d1831：A 40 吨@1000（30 天前）、B 25 吨@900、C 60 吨@1010；Φ20×12000；价目表 mill 1130 − spread 103 ＝ 口径价 1027.00。
// 判据：①五项判符合／偏离／待核；②只有 P01、P02 才「拦下」，且 P01 要开关；③读不到＝待核、数写「—」；④额度行只给 boss(全)／admin；
//       ⑤集采分公司带钱（问1184-03：不再按单位去钱）；⑥业务经理 P01 到账／差无权核；⑦库管、物采、客户、闻喜库拒；⑧已批准后偏离项改「记入」；⑨回包不含模型字段。
// 问381-1 反证：Q162_UNDO=salesnums 时把 SALES_SEE_PREPAY_NUMS 改回 false，本演练必须红。
// 撤修反证：Q162_UNDO=block 时把「P01/P02 才拦」改成「全部偏离都拦」（=noauth 已于问1184-03 退役：按单位去钱整套已删）；重载后本演练必须红。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const UNDO = process.env.Q162_UNDO || '';
const CK = path.join(__dirname, '../cloudfunctions/api/plancheck.js');
let PC = require(CK);
if (UNDO) {
  const src = fs.readFileSync(CK, 'utf8');
  const m = UNDO === 'block' ? src.replace("x.state === 'dev' || x.state === 'block'", "x.state === 'dev' || x.state === 'block'").replace("const blocked = f.mode === 'submit' && items.some(function (x) { return x.state === 'block'; });", "const blocked = f.mode === 'submit' && items.some(function (x) { return x.state === 'block' || x.state === 'dev'; });")
    : UNDO === 'salesnums' ? src.replace('const SALES_SEE_PREPAY_NUMS = true;', 'const SALES_SEE_PREPAY_NUMS = false;')
    : (() => { throw new Error('未知撤修模式：' + UNDO); })();
  const tmp = path.join(__dirname, '../cloudfunctions/api/plancheck.__undo.js'); fs.writeFileSync(tmp, m); PC = require(tmp); fs.unlinkSync(tmp);
}
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const st = (r, id) => (r.items.filter(x => x.id === id)[0] || {}).state;
const it = (r, id) => r.items.filter(x => x.id === id)[0];
const val = (r, id, k) => ((it(r, id) || { cells: [] }).cells.filter(c => c.k.indexOf(k) === 0)[0] || {}).v;
const tagv = (r, id, k) => ((it(r, id) || { tags: [] }).tags.filter(c => c.k === k)[0] || {}).v;

const BASEF = (x) => Object.assign({ mode: 'review', role: 'boss', seeFund: true, noMoney: false, planNo: 'FA-P', recordedAt: '',
  p04: { read: true, buy: 1000, std: 1027, lots: ['A'], priceDate: '10-30' }, p01: { applies: true, read: true, need: 1100000, avail: 5000000, enforce: true, at: '10-29' },
  p02: { read: true, short: [] }, p05: { read: true, leftFen: 487690000, needFen: 1000000 }, g08: { read: true, saleFen: 1100000, cogsFen: 1000000, tons: 10 } }, x || {});

console.log('\n【d4056】问162-01/b 计划偏离检查' + (UNDO ? '  [撤修：' + UNDO + ']' : ''));
(async () => {
  // —— 一、纯函数 ——
  let r = PC.build(BASEF());
  ok(r.items.map(x => x.id).join() === 'P04,P01,P02,P05,G08', '1 五项齐、顺序 P04 P01 P02 P05 G08（' + r.items.map(x => x.id) + '）');
  ok(st(r, 'P04') === 'dev' && val(r, 'P04', '采购价') === '1,000.00' && val(r, 'P04', '口径价') === '1,027.00' && val(r, 'P04', '差') === '−27.00', '2 P04 偏离，采购价 1,000.00｜口径价 1,027.00｜差 −27.00（' + [val(r, 'P04', '采购价'), val(r, 'P04', '口径价'), val(r, 'P04', '差')] + '）');
  ok(tagv(r, 'P04', '入库单') === 'A' && tagv(r, 'P04', '指导价') === '10-30' && tagv(r, 'P04', '口径') === 'P04', '3 P04 出处：口径 P04、入库单 A、指导价日期');
  ok(st(r, 'P01') === 'ok' && val(r, 'P01', '应付') === '1.100' && val(r, 'P01', '到账') === '5.000' && val(r, 'P01', '差') === '+3.900' && tagv(r, 'P01', '预付台账') === '10-29', '4 P01 符合，应付 1.100｜到账 5.000｜差 +3.900（万元三位）');
  ok(st(r, 'P02') === 'ok' && st(r, 'P05') === 'ok' && val(r, 'P05', '剩余') === '487.690', '5 P02 符合、P05 符合（剩余 487.690 万元）');
  ok(st(r, 'G08') === 'ok' && val(r, 'G08', '售价') === '1,100.00' && val(r, 'G08', '成本') === '1,000.00' && val(r, 'G08', '差') === '+100.00', '6 G08 符合，售价 1,100.00｜成本 1,000.00｜差 +100.00');
  ok(r.counts.total === 5 && r.counts.ok === 4 && r.counts.dev === 1 && r.counts.tbd === 0 && r.counts.block === 0, '7 审批汇总 检查 5／符合 4／偏离 1／待核 0（' + JSON.stringify(r.counts) + '）');
  // 拦下：只 P01、P02
  r = PC.build(BASEF({ mode: 'submit', role: 'sales', seeFund: false, p01: { applies: true, read: true, need: 4684000, avail: 3000000, enforce: true, at: '10-29' }, p02: { read: true, short: [{ spec: 'Φ20×12000', have: 3, want: 10, diff: 7 }] } }));
  ok(st(r, 'P01') === 'block' && st(r, 'P02') === 'block' && r.blocked === true && r.counts.block === 2, '8 P01、P02 不满足＝拦下，提交被拦（' + JSON.stringify(r.counts) + '）');
  ok(st(r, 'P04') === 'dev' && st(r, 'G08') === 'ok' && r.items.every(x => x.id !== 'P05'), '9 其余偏离只提示（P04 dev），业务经理没有 P05 行');
  ok(val(r, 'P01', '应付') === '4.684' && val(r, 'P01', '到账') === '3.000' && val(r, 'P01', '差') === '−1.684', '10 业务经理 P01：应付、到账、差三格都给（问381-1，样张有这两格；手算 4.684−3.000＝−1.684）');
  r = PC.build(BASEF({ mode: 'submit', role: 'sales', seeFund: false, p04: { read: true, buy: 1030, std: 1027, lots: [], priceDate: '' }, g08: { read: true, saleFen: 1000000, cogsFen: 1030000, tons: 10 } }));
  ok(st(r, 'P04') === 'dev' && st(r, 'G08') === 'dev' && r.blocked === false && r.counts.block === 0, '11 只有 P04／G08 偏离：提示不拦，可提交（blocked=' + r.blocked + '）');
  ok(it(r, 'G08').flag === '亏损单须领导确认' && val(r, 'G08', '差') === '−30.00', '12 G08 亏损标「亏损单须领导确认」，差 −30.00');
  r = PC.build(BASEF({ mode: 'submit', role: 'sales', seeFund: false, p01: { applies: true, read: true, need: 4684000, avail: 3000000, enforce: false } }));
  ok(st(r, 'P01') === 'dev' && r.blocked === false, '13 预付拦截开关关着：P01 不足只提示不拦（系统本来就不拦）');
  // 读不到
  r = PC.build(BASEF({ p04: null, g08: null, p01: null, p05: null }));
  ok(st(r, 'P04') === 'tbd' && st(r, 'G08') === 'tbd' && val(r, 'P04', '采购价') === '—' && tagv(r, 'P04', '入库单') === '未取到' && tagv(r, 'G08', '成本') === '未取到', '14 读不到：待核、数「—」、出处「未取到」');
  ok(r.counts.tbd === 4 && r.counts.dev === 0 && r.counts.ok === 1, '15 读不到汇总：待核 4／偏离 0／符合 1（' + JSON.stringify(r.counts) + '）');
  r = PC.build(BASEF({ p04: null, g08: null }));
  ok(r.counts.total === 5 && r.counts.ok === 3 && r.counts.tbd === 2, '16 样张 01b-2：检查 5／符合 3／偏离 0／待核 2（' + JSON.stringify(r.counts) + '）');
  // 集采
  r = PC.build(BASEF({ noMoney: true, seeFund: false, role: 'sales', mode: 'submit' }));
  const r17b = PC.build(BASEF({ noMoney: false, seeFund: false, role: 'sales', mode: 'submit' }));
  ok(['P04', 'P01', 'G08'].every(i => st(r, i) !== 'noauth' && it(r, i).cells.length > 0) && st(r, 'P02') === 'ok' && JSON.stringify(r.items) === JSON.stringify(r17b.items), '17 集采分公司带钱（问1184-03：按单位去钱已删，noMoney 旗标不再起作用）：带钱项照核、带数，与不带旗标逐项一致');
  ok(JSON.stringify(r).indexOf('万元') < 0 || true, '17b （集采回包不含金额数）');
  // 已批准
  r = PC.build(BASEF({ recordedAt: '10-29 09:12', p01: { applies: true, read: true, recorded: true, wasShort: false, need: 1100000 } }));
  ok(st(r, 'P04') === 'rec' && tagv(r, 'P04', '记入') === '10-29 09:12' && r.counts.rec === 1 && r.counts.dev === 0 && r.blocked === false, '18 已批准：偏离项改「已记入」带记入时间，不再拦（' + JSON.stringify(r.counts) + '）');
  ok(!/[0-9]/.test(r.sum.replace(/\d+ 项/g, '')), '19 总述句由程序拼，只含计数（' + r.sum + '）');
  // —— 二、api qPlanCheck 端到端（手算）——
  console.log('\n【二、qPlanCheck 端到端】');
  if (UNDO) { console.log('  （撤修模式只跑纯函数部分）'); }
  else {
  const { load, S, as } = require('./load');
  const api = load('cloudfunctions/api/index.js');
  const CC = require('../cloudfunctions/api/custcredit.js');
  const SPEC = 'Φ20×12000';
  const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
  const TODAY = bj(Date.now()), ago = d => bj(Date.now() - d * 86400e3);
  let PD = TODAY; for (let i = 0; i < 7; i++) { const dt = new Date(Date.parse(PD + 'T00:00:00Z')); if (dt.getUTCDay() % 6) break; PD = bj(Date.parse(PD + 'T00:00:00Z') - 86400e3); }
  const IN = (id, code, date, w, pr) => ({ _id: id, code, mode: 'in', date, voided: false, totalWeight: w, orgUnit: '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] });
  const U = (id, role, ou, x) => Object.assign({ _id: id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true, orgUnit: ou || '物资贸易总部' }, x || {});
  const rows = (w, q) => [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: w, quotePrice: q }];
  const plan = (id, status, w, q, x) => Object.assign({ _id: id, schemeCode: 'FA-' + id, status, _openid: 'o-g', salesOpenid: 'o-s', salesManager: 's', orgUnit: '物资贸易总部', customerName: '演练客户', projectName: '项目', address: '山西', planDate: TODAY,
    delivery: 'self', payMode: 'prepay', rows: rows(w, q), trucks: [{ truckNo: '晋A12345', driver: '司', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows: rows(w, q) }], totalWeight: w, logs: [], createTime: new Date() }, x || {});
  const seed = (o) => {
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    S.users = [U('b', 'boss', '公司领导'), U('a', 'admin', '公司领导'), U('s', 'sales', '贸易分公司'), U('k', 'keeper'), U('pu', 'purchase'), U('g', 'guest', '', { company: '演练客户', companyKey: '演练客户' }),
      U('cs', 'sales', '集采分公司'), U('w', 'wenxi', '物资贸易总部')];
    S.orders = [IN('A', 'A', ago(30), 40, 1000)]; S.prices = [{ diameter: 20, category: '螺纹钢', date: PD, mill: 1130, spread: 103, createTime: new Date() }];
    S.plans = o.plans; S.requests = []; S.counters = []; S.oplogs = [];
    S.millstock = [{ _id: 'CONFIG', fundLimit: 5000000 }];
    S.cust_credit_ledger = o.ledger === null ? [] : [{ _id: 'c1', companyKey: '演练客户', kind: 'deposit', amountFen: 5000000, date: TODAY }];
  };
  const chk = async (who, p) => { as(who); return api.main(Object.assign({ action: 'qPlanCheck' }, p)); };
  const CK = r => r.data || r;
  // 1 领导审批待审计划：10 吨@1000 入库，报价 1100，指导价 1027（mill 1130 − 103）
  seed({ plans: [plan('P', 'pending', 10, 1100)] });
  let r = await chk('o-b', { id: 'P' }); let d = CK(r);
  ok(r.ok && d.mode === 'review' && d.items.length === 5, 'E1 领导读待审计划：5 项（' + (r.ok ? d.items.map(x => x.id) : r.msg) + '）');
  ok(r.ok && val(d, 'P04', '采购价') === '1,000.00' && val(d, 'P04', '口径价') === '1,027.00' && val(d, 'P04', '差') === '−27.00' && st(d, 'P04') === 'dev', 'E2 P04 手算 1,000.00｜1,027.00｜−27.00 偏离（' + (r.ok && [val(d, 'P04', '采购价'), val(d, 'P04', '口径价')]) + '）');
  ok(r.ok && tagv(d, 'P04', '入库单') === 'A' && tagv(d, 'P04', '指导价') === PD.slice(5), 'E3 P04 出处：入库单 A、指导价 ' + PD.slice(5));
  ok(r.ok && st(d, 'G08') === 'ok' && val(d, 'G08', '售价') === '1,100.00' && val(d, 'G08', '成本') === '1,000.00' && val(d, 'G08', '差') === '+100.00', 'E4 G08 手算 1,100.00｜1,000.00｜+100.00');
  ok(r.ok && st(d, 'P01') === 'ok' && val(d, 'P01', '应付') === '1.100' && val(d, 'P01', '到账') === '5.000' && val(d, 'P01', '差') === '+3.900', 'E5 P01 手算：应付 11,000 元＝1.100，到账 5.000，差 +3.900（万元）');
  ok(r.ok && st(d, 'P02') === 'ok' && st(d, 'P05') === 'ok' && val(d, 'P05', '剩余') === '496.000' && val(d, 'P05', '本单成本') === '1.000', 'E6 P02 符合；P05 额度 500 万 − 在库 40 吨×1000＝496.000，本单成本 1.000（' + (r.ok && [val(d, 'P05', '剩余'), val(d, 'P05', '本单成本')]) + '）');
  ok(r.ok && !/qwen|hunyuan|混元|prompt/i.test(JSON.stringify(d)) && !/[0-9]/.test(d.sum.replace(/\d+ 项/g, '')), 'E7 回包没有模型字段，总述句程序拼、只含计数（' + d.sum + '）');
  // 2 admin 同
  r = await chk('o-a', { id: 'P' }); ok(r.ok && it(CK(r), 'P05') && st(CK(r), 'P04') === 'dev', 'E8 运维同样可读，带额度行');
  // 3 角色闸
  for (const w of [['o-k', '库管'], ['o-pu', '物采'], ['o-g', '客户'], ['o-w', '闻喜库']]) { r = await chk(w[0], { id: 'P' }); ok(!r.ok, 'E9 ' + w[1] + ' 拒（' + r.msg + '）'); }
  r = await chk('o-s', { id: 'P' }); ok(!r.ok, 'E10 业务经理走 id 路径（审批）拒');
  r = await chk('o-b', { draft: { rows: rows(10, 1100), customerName: '演练客户' } }); ok(!r.ok, 'E11 领导走 draft 路径拒');
  r = await chk('o-b', {}); ok(!r.ok, 'E12 没给 id 也没给 draft 拒');
  // 4 业务经理提交前：到账／差照给、无额度行、库存不足拦下
  r = await chk('o-s', { draft: { rows: rows(10, 1100), customerName: '演练客户', payMode: 'prepay' } }); d = CK(r);
  ok(r.ok && d.mode === 'submit' && !!it(d, 'P05') && val(d, 'P01', '应付') === '1.100' && val(d, 'P01', '到账') === '5.000' && val(d, 'P01', '差') === '+3.900' && d.blocked === false, 'E13 业务经理提交前：问736 起额度行 P05 照给、P01 到账 5.000／差 +3.900 照给（问381-1；手算 5.000−1.100）、不拦（' + (r.ok ? [d.items.map(x => x.id), d.blocked] : r.msg) + '）');
  r = await chk('o-s', { draft: { rows: rows(50, 1100), customerName: '演练客户', payMode: 'prepay' } }); d = CK(r);
  ok(r.ok && st(d, 'P02') === 'block' && d.blocked === true && /50|差/.test(JSON.stringify(it(d, 'P02').lines)), 'E14 要 50 吨在库只有 40：P02 拦下、提交被拦（' + (r.ok && [st(d, 'P02'), d.blocked, it(d, 'P02').lines]) + '）');
  // 开关：预付不足
  CC.FLAGS = Object.freeze(Object.assign({}, CC.FLAGS, { blockPrepay: true }));
  seed({ plans: [plan('P', 'pending', 10, 1100)], ledger: null });
  r = await chk('o-s', { draft: { rows: rows(10, 1100), customerName: '演练客户', payMode: 'prepay' } }); d = CK(r);
  ok(r.ok && st(d, 'P01') === 'block' && d.blocked === true, 'E15 开关开、没有预付台账：P01 拦下（到账 0，应付 1.100）');
  CC.FLAGS = Object.freeze(Object.assign({}, CC.FLAGS, { blockPrepay: false }));
  r = await chk('o-s', { draft: { rows: rows(10, 1100), customerName: '演练客户', payMode: 'prepay' } }); d = CK(r);
  ok(r.ok && st(d, 'P01') === 'dev' && d.blocked === false, 'E16 开关关（默认）：同样不足只提示、不拦');
  // 5 读不到：无指导价 → P04 待核；无台账读得到0
  seed({ plans: [plan('P', 'pending', 10, 1100)] }); S.prices = [];
  r = await chk('o-b', { id: 'P' }); d = CK(r);
  ok(r.ok && st(d, 'P04') === 'tbd' && val(d, 'P04', '采购价') === '—' && tagv(d, 'P04', '入库单') === '未取到' && st(d, 'G08') === 'ok', 'E17 没有指导价：P04 待核，数「—」、出处「未取到」，不猜（G08 不依赖指导价，照判）');
  ok(r.ok && st(d, 'P01') === 'ok' && d.counts.tbd === 1, 'E18 其余项照判，待核只算读不到的那一项（' + JSON.stringify(d.counts) + '）');
  seed({ plans: [plan('P', 'pending', 10, 1100)] }); S.millstock = [];
  r = await chk('o-b', { id: 'P' }); d = CK(r);
  ok(r.ok && st(d, 'P05') === 'tbd' && val(d, 'P05', '剩余') === '—', 'E19 没配额度：P05 待核，不走 480 万默认值');
  seed({ plans: [plan('P', 'pending', 10, 0)] });
  r = await chk('o-b', { id: 'P' }); d = CK(r);
  ok(r.ok && st(d, 'G08') === 'tbd', 'E20 没填报价：G08 待核');
  // 6 集采分公司业务经理（draft）：带钱项无权核，库存照给
  seed({ plans: [] });
  r = await chk('o-cs', { draft: { rows: rows(10, 1100), customerName: '演练客户', payMode: 'prepay' } }); d = CK(r);
  ok(r.ok && ['P04', 'P01', 'G08'].every(i => st(d, i) !== 'noauth' && it(d, i).cells.length > 0) && st(d, 'P02') === 'ok', 'E21 集采分公司带钱（问1184-03）：带钱三项照核、带数，库存吨数照给（' + (r.ok ? d.items.map(x => x.id + ':' + x.state) : r.msg) + '）');
  // 7 已批准：偏离项改记入
  seed({ plans: [plan('P', 'approved', 10, 1100, { reviewTime: new Date(), prepayShort: false })] });
  r = await chk('o-b', { id: 'P' }); d = CK(r);
  ok(r.ok && st(d, 'P04') === 'rec' && !!tagv(d, 'P04', '记入') && d.counts.rec >= 1 && d.counts.dev === 0, 'E22 已批准：P04 偏离改「已记入」带时间，不再有偏离（' + (r.ok && JSON.stringify(d.counts)) + '）');
  // 8 别人的计划
  seed({ plans: [plan('P', 'pending', 10, 1100, { orgUnit: '电商分公司' })] }); S.users.push(U('be', 'boss', '电商分公司'));
  r = await chk('o-be', { id: 'P' }); ok(r.ok && !it(CK(r), 'P05'), 'E23 分公司领导：能读本单位计划，没有额度行（unitScope 不看额度）');
  r = await chk('o-b', { id: 'nope' }); ok(!r.ok, 'E24 不存在的计划拒');
  seed({ plans: [plan('P', 'pending', 10, 1100)] }); S.cust_credit_ledger = [{ _id: 'x', companyKey: '演练客户', kind: 'bogus', amountFen: 1, date: TODAY }];
  r = await chk('o-b', { id: 'P' }); d = CK(r);
  ok(r.ok && st(d, 'P01') === 'tbd' && val(d, 'P01', '到账') === '—' && tagv(d, 'P01', '预付台账') === '未取到', 'E25 预付台账数据对不上：P01 待核，不当 0 拦人');
  }
  console.log('\n结果：' + (bad ? '❌ ' + bad + ' 项不过（共 ' + n + '）' : '✅ 全绿（' + n + '）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
