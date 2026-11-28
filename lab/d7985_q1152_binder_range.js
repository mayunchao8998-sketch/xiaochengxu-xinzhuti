// d7985 · 问1152：绑单「导出出库单清单」半屏加「开始／结束」两行；云端 binder 导出按起止日取单（含首末日），不带 start／end 仍按自然月
// 方式：真本 cloudfunctions/export/index.js 走完整 main（桩库造数，造数同 d2180），读生成的 xlsx 断言；反证撤掉起止日分支，正例必红
// 跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d7985_q1152_binder_range.js
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const XLSX = require(path.join(__dirname, 'node_modules/xlsx-js-style'));
const AdmZipRaw = require(path.join(__dirname, 'node_modules/adm-zip'));   // lab 里是 zlib 替身：只有 getEntries/getData
const AdmZip = function (buf) { const es = new AdmZipRaw(buf).getEntries(); this.readAsText = (n) => { const e = es.find(x => x.entryName === n); return e ? e.getData().toString('utf8') : ''; }; };
const L = require('./load.js');
const { load, stub, S, as } = L;
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const files = {};
const api = load('cloudfunctions/api/index.js');
stub.callFunction = async (o) => ({ result: o && o.name === 'api' ? await api.main(o.data) : {} });
stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const T = (d) => new Date(d + 'T02:00:00Z');
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const LONG = 'Φ25×12000 HRB400E 抗震 带肋钢筋 超长规格名测试 超长规格名测试 超长规格名';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, x || {});
  S.users = [U('马超', 'boss', { orgUnit: '公司领导' }), U('分领导', 'boss', { orgUnit: '集采分公司' }), U('运维', 'admin'),
    U('库管', 'keeper'), U('物采', 'purchase'), U('杨晓锋', 'sales', { orgUnit: '公司领导' }), U('分业务', 'sales', { orgUnit: '集采分公司' }),
    U('客户', 'guest', { company: '山西立昂', companyName: '山西立昂', companyKey: 'lian' }), U('闻喜', 'wenxi')];
  S.prices = [{ _id: 'p1', date: '2026-09-07', spread: 103, createTime: '2026-09-07T01:00:00Z', items: [{ diameter: 14, category: '螺纹钢', mill: 3200 }, { diameter: 25, category: '螺纹钢', mill: 3300 }, { diameter: 8, category: '盘螺', mill: 3400 }] }];
  S.orders = [
    { _id: 'in1', code: 'RK-01', mode: 'in', date: '2026-09-07', party: '山西建龙', truck: '晋M001', voided: false, photos: ['p'], createTime: T('2026-09-07'), noticeNo: 'DH-202609-001', operator: '库管', settleStatus: 'settled',
      items: [{ spec: 'Φ14×9000', weight: 30.1234, pieces: 12, settled: true, costPrice: 3000, costAmount: 90370.2 }] },
    { _id: 'in2', code: 'RK-02', mode: 'in', date: '2026-09-12', party: '山西建龙', truck: '晋M002', voided: false, photos: [], createTime: T('2026-09-12'), noticeNo: 'DH-202609-001', operator: '库管',
      items: [{ spec: 'Φ14×9000', weight: 20, pieces: 8 }, { spec: LONG, weight: 15.5, pieces: 6 }, { spec: 'Φ8盘螺', weight: 12.3456, pieces: 5 }] },
    { _id: 'in3', code: 'RK-03', mode: 'in', date: '2026-08-20', party: '山西建龙', truck: '晋M003', voided: false, photos: ['p'], createTime: T('2026-08-20'), operator: '库管', items: [{ spec: 'Φ14×9000', weight: 5, pieces: 2 }] },
    { _id: 'out1', code: 'SJTH-202609-001', mode: 'out', wxStatus: 'done', date: '2026-09-13', party: '山西立昂', customerName: '山西立昂', projectName: '立昂二期', truck: '晋LC4355', driver: '王泽', voided: false, channel: 'external', salesOpenid: 'o-杨晓锋', salesManager: '杨晓锋', orgUnit: '公司领导', operator: '杨晓锋',
      createTime: T('2026-09-13'), saleSettleStatus: 'settled', saleSettleNo: 'XS-001', totalWeight: 10, payStatus: 'paid', totalSale: 32500,
      items: [{ spec: 'Φ14×9000', weight: 10, pieces: 4, salePrice: 3250, saleAmount: 32500 }] },
    { _id: 'out2', code: 'SJTH-202609-002', mode: 'out', wxStatus: 'done', date: '2026-09-13', party: '山西立昂', truck: '晋LC4356', voided: false, createTime: T('2026-09-13'), saleSettleStatus: 'none', salesOpenid: 'o-杨晓锋', salesManager: '杨晓锋', orgUnit: '公司领导',
      items: [{ spec: LONG, weight: 2, pieces: 1, salePrice: 3250, saleAmount: 6500 }, { spec: 'Φ8盘螺', weight: 1.2, pieces: 3, salePrice: 3400, saleAmount: 4080 }] },
    { _id: 'cor1', code: 'SJTH-202609-002-订正', correctsCode: 'SJTH-202609-001', mode: 'out', date: '2026-09-14', party: '山西立昂', truck: '晋LC4355', voided: false, createTime: T('2026-09-14'), salesOpenid: 'o-杨晓锋', salesManager: '杨晓锋', orgUnit: '公司领导', saleSettleStatus: 'settled',
      items: [{ spec: 'Φ14×9000', weight: -2.5, pieces: -1, salePrice: 3250, saleAmount: -8125 }] },
    { _id: 'dir1', code: 'ZF-01', mode: 'direct', date: '2026-09-10', party: '中铁十二局', truck: '晋M003', voided: false, createTime: T('2026-09-10'), channel: 'internal', saleSettleStatus: 'settled', salesOpenid: 'o-杨晓锋', salesManager: '杨晓锋', orgUnit: '公司领导',
      items: [{ spec: 'Φ14×9000', weight: 5, pieces: 2, salePrice: 3300, saleAmount: 16500 }] },
    { _id: 'bo1', code: 'SJTH-202609-020', mode: 'out', wxStatus: 'done', date: '2026-09-15', party: '电商客户', truck: '晋E1', voided: false, createTime: T('2026-09-15'), salesOpenid: 'o-分业务', salesManager: '分业务', orgUnit: '集采分公司', saleSettleStatus: 'settled',
      items: [{ spec: 'Φ14×9000', weight: 3, pieces: 1, salePrice: 3400, saleAmount: 10200 }] },
    { _id: 'void1', code: 'SJTH-X', mode: 'out', date: '2026-09-13', voided: true, createTime: T('2026-09-13'), items: [{ spec: 'Φ14×9000', weight: 99, salePrice: 1, saleAmount: 99 }] }
  ];
  S.orders.push({ _id: 'out3', code: 'SJTH-202609-030', mode: 'out', wxStatus: 'done', date: '2026-09-14', party: '山西立昂', truck: '晋LC9', voided: false, createTime: T('2026-09-14'), salesOpenid: 'o-杨晓锋', salesManager: '杨晓锋', orgUnit: '公司领导', saleSettleStatus: 'settled', saleSettleDate: '2026-09-20',
    items: [{ spec: 'Φ99×9000', weight: 2, pieces: 1, salePrice: 3000, saleAmount: 6000 }] });
  S.exportLogs = []; S.oplogs = []; S.exports = [];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000, fundBatches: [{ date: '2026-09-01', amount: 1000000 }] }];
}
const R = { start: '2026-09-01', end: '2026-09-15' };
const ROLE = { boss: 'o-马超', bboss: 'o-分领导', keeper: 'o-库管', sales: 'o-杨晓锋', purchase: 'o-物采' };
const MIN = /\d{4}-\d{2}-\d{2} \d{2}:\d{2}/;

async function gen(exFn, who, ev) {
  seed(); as(ROLE[who]);
  const r = await exFn.main(ev);
  if (!r || !r.ok) return { r };
  const buf = files[String(r.fileID).replace('cloud://lab/', '')];
  const wb = XLSX.read(buf, { type: 'buffer', cellStyles: true });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return { r, buf, wb, ws, aoa: XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) };
}
const txt = (aoa) => aoa.map(r => r.join('|')).join('\n');
const col = (aoa, name) => { for (const r of aoa) { const i = r.indexOf(name); if (i >= 0) return i; } return -1; };
const F = 'cloudfunctions/export/index.js';
const loadEx = (rev) => load(F, { drop: [L.FORMAL_OFF], replace: rev || [] });
const codes = (g) => (g.aoa || []).map(r => String(r[1] || '')).filter(c => /^SJTH/.test(c));
async function suite(ex, tag) {
  const g1 = await gen(ex, 'keeper', { type: 'binder', ym: '2026-09', start: '2026-09-14', end: '2026-09-14', book: 'out' });
  const c1 = g1.r && g1.r.ok ? codes(g1) : [];
  const g0 = await gen(ex, 'keeper', { type: 'binder', ym: '2026-09', book: 'out' });
  const c0 = g0.r && g0.r.ok ? codes(g0) : [];
  const bad = await gen(ex, 'keeper', { type: 'binder', ym: '2026-09', start: '2026-09-15', end: '2026-09-14', book: 'out' });
  return { c1, c0, bad };
}
(async () => {
  console.log('\n【d7985】问1152 绑单导出按起止日');
  const ex = loadEx();
  const s = await suite(ex);
  ok(s.c1.join() === 'SJTH-202609-002-订正,SJTH-202609-030', '起止同为 09-14：只导该日出库单（订正单、030，不含 09-13 的两张）（' + s.c1.join(',') + '）');
  ok(s.c0.length >= 3 && s.c0.indexOf('SJTH-202609-001') >= 0, '不带起止：仍按自然月全导（' + s.c0.join(',') + '）');
  ok(s.bad.r && s.bad.r.ok === false && /统计期间/.test(String(s.bad.r.msg)), '开始晚于结束：拒绝并提示（' + (s.bad.r && s.bad.r.msg) + '）');
  const fn = await gen(ex, 'keeper', { type: 'binder', ym: '2026-09', start: '2026-09-13', end: '2026-09-14', book: 'out' });
  ok(/20260913-20260914-out/.test(String(fn.r && (fn.r.fileName || fn.r.name || JSON.stringify(fn.r)))), '文件名带起止日');
  const wx = require('fs').readFileSync(path.join(L.ROOT, 'miniprogram/pages/binder/index.wxml'), 'utf8'), js = require('fs').readFileSync(path.join(L.ROOT, 'miniprogram/pages/binder/index.js'), 'utf8');
  const sh = (wx.match(/show="\{\{bkOpen\}\}"[\s\S]*?<\/sheet>/) || [''])[0];
  ok(/onBkStart/.test(sh) && /onBkEnd/.test(sh) && /<text class="fk">开始<\/text>/.test(sh) && /<text class="fk">结束<\/text>/.test(sh), '半屏里有「开始／结束」两行');
  ok(sh.indexOf('unitseg') < 0 && /bkBook/.test(sh), '问1300-12 重钉（问1305-139）：半屏不再有页内账分段，导出账只跟看板当前账（bkBook）');
  ok(/start: this\.data\.bkStart, end: this\.data\.bkEnd/.test(js) && /bkStart: ym \+ '-01'/.test(js), '默认当月 1 日起，导出带起止日');
  ok(/mask-close="\{\{false\}\}"/.test(sh.slice(0, 0) + (wx.match(/<sheet[^>]*show="\{\{bkOpen\}\}"[^>]*>/) || [''])[0]), '带了日期输入的半屏，遮罩不关（mask-close=false，防误触丢选）');
  // 反证：撤掉起止日分支，按起止日导必红
  const mu = loadEx([{ from: "const inMonth = range && range.start && range.end", to: "const inMonth = false && range" }]);
  const sm = await suite(mu);
  ok(sm.c1.join() !== 'SJTH-202609-002-订正,SJTH-202609-030', '反证：撤掉起止日分支后「只导该日」变红（' + sm.c1.join(',') + '）');
  console.log(bad ? '\n❌ 有 ' + bad + ' 项不对' : '\n全绿');
  process.exit(bad ? 1 : 0);
})();
