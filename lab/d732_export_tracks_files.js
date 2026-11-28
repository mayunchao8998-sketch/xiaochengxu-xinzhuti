// d732 · 2026-10-04 文件类（任务书 §3.4）：导出——谁能导、物流轨迹打包读的是哪些文件、下载失败怎么说
// ① 客户、闻喜库：每种导出一律拒，不下载、不上传
// ② 业务经理导别人的单的轨迹：和不存在同一句、不下载
// ③ 单上挂着别处的 fileID（老数据 / 构造调用塞进来的客户流水 payproof/）：不替它下载、不打进包
// ④ 下载失败：张张失败不说「暂无」、不给包；部分失败给包并带回缺几张；空文件不当一张图
// ⑤（R1/R2/R3/R5 返修）type 只认字符串；只认本环境（S.__env 注入）；带 % 的不取；「路径不对」和「取不出来」同一句（不给探测别人文件在不在）
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
const Mod = require('module'); Mod._initPaths();
// lab 没装 jszip：只在本演练里顶一个记账用的假包（记下打进包的文件名），不出网、不装依赖
class FakeZip { constructor() { this.names = []; FakeZip.last = this; } file(n, c) { this.names.push(n); this.sizes = (this.sizes || []).concat([c ? c.length : 0]); } async generateAsync() { return Buffer.from('FAKE_ZIP:' + this.names.join('|')); } }
const L0 = Mod._load; Mod._load = function (r) { if (r === 'jszip') return FakeZip; return L0.apply(this, arguments); };
const { load, S, as, stub } = require('./load');
const ex = load('cloudfunctions/export/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'FAKE_o-' + id, name: 'FAKE_人' + id, role, status: 'active', phoneVerified: true }, x || {});
S.__env = 'FAKE-env1';
const H = 'cloud://FAKE-env1.FAKE-bkt/';
const TR = n => H + 'track/FAKE_' + n + '.jpg';
const PAY = H + 'payproof/FAKE_客户流水.jpg';
const O = (id, tracks, x) => Object.assign({ _id: id, code: 'FAKE-' + id, date: '2026-10-04', mode: 'out', truck: 'FAKE_车1', voided: false, salesOpenid: 'FAKE_o-sB', orgUnit: 'FAKE_运城分公司', rev: 1,
  items: [{ spec: 'Φ16×9000', weight: 10, pieces: 5, salePrice: 3600, costPrice: 3100 }], carMedia: { 'FAKE_车1': { head: '', tail: '', unload: '', tracks } } }, x || {});
function seed(tracks) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('k', 'keeper'), U('sB', 'sales'), U('sA', 'sales'), U('b', 'boss'), U('ad', 'admin'), U('wx', 'wenxi'),
    U('g', 'guest', { company: 'FAKE_甲客户', companyKey: 'FAKE_甲客户', companyRole: 'boss' })];
  S.orders = [O('o1', tracks || [TR('1'), TR('2')])];
  ['customer_stock_jobs', 'exportLogs', 'oplogs', 'switches', 'requests', 'plans'].forEach(c => { S[c] = []; });
}
let dls = [], ups = 0, dlImpl = async () => ({ fileContent: Buffer.from('FAKE_IMG') });
const D0 = stub.downloadFile, U0 = stub.uploadFile;
stub.downloadFile = async function (o) { dls.push(o && o.fileID); return dlImpl(o); };
stub.uploadFile = async function (o) { ups++; return U0.call(this, o); };
const reset = () => { dls = []; ups = 0; FakeZip.last = null; };
const exp = async (who, ev) => { as(who); return ex.main(ev); };
(async () => {
  console.log('\n【d732】导出：岗位、轨迹文件来源、下载失败');
  const TYPES = ['flow', 'ledger', 'settle', 'inbill', 'pickup', 'arrival', 'outbill', 'salebill', 'salebilldata', 'jtoutbill', 'finrecon',
    'report', 'batchpnl', 'tracks', 'sfc', 'binder', 'custstocknotice', 'unitrecon', 'constructor', 'FAKE_乱写'];
  const m1 = [];
  for (const who of ['FAKE_o-g', 'FAKE_o-wx']) for (const t of TYPES) {
    seed(); reset(); const r = await exp(who, { type: t, orderId: 'o1', jobId: 'FAKE_j', start: '2026-10-01', end: '2026-10-04' });
    if (r.ok || r.fileID || dls.length || ups) m1.push(who + ' ' + t + '：' + (r.ok ? 'ok' : r.msg));
  }
  ok(!m1.length, '客户、闻喜库：20 种导出类型（含乱写）一律拒，不下载、不上传' + (m1.length ? '｜' + m1.join('｜') : ''));

  const m2 = {};
  for (const id of ['o1', 'nope']) { seed(); reset(); const r = await exp('FAKE_o-sA', { type: 'tracks', orderId: id }); m2[id] = r.msg; if (dls.length) m2.dl = dls.length; }
  ok(m2.o1 === '无权限或不存在' && m2.nope === '无权限或不存在' && !m2.dl, '业务经理导别人的单的轨迹：和不存在同一句、一张都不下载（' + JSON.stringify(m2) + '）');
  seed(); reset(); const own = await exp('FAKE_o-sB', { type: 'tracks', orderId: 'o1' });
  ok(own.ok && own.count === 2 && !own.missing && FakeZip.last && FakeZip.last.names.length === 2, '本人的单：两张照常打包（' + (own.msg || 'count ' + own.count) + '）');

  // ⑤ R1：数组 / 对象型 type——原来 ['salebill'] 躲过 PER_ORDER.indexOf 的归属闸
  const m6 = [];
  for (const who of ['FAKE_o-sA', 'FAKE_o-sB', 'FAKE_o-k', 'FAKE_o-b']) for (const t of [['tracks'], ['salebill'], ['finrecon'], ['jtoutbill'], ['salebilldata'], ['flow'], { toString: () => 'tracks' }, 1]) {
    seed(); reset(); const r = await exp(who, { type: t, orderId: 'o1', start: '2026-10-01', end: '2026-10-04' });
    if (r.ok || r.fileID || dls.length || ups || r.msg !== '不认识的导出类型') m6.push(who + ' ' + JSON.stringify(t) + '：' + (r.ok ? 'ok' : r.msg) + ' 下载' + dls.length + ' 上传' + ups);
  }
  ok(!m6.length, '★ R1 数组 / 对象 / 数字型 type：一律「不认识的导出类型」，不下载、不上传' + (m6.length ? '｜' + m6.slice(0, 6).join('｜') : ''));
  // R2：取不到环境号时一张都不取
  { const e0 = S.__env; S.__env = ''; seed(); reset(); const r = await exp('FAKE_o-sB', { type: 'tracks', orderId: 'o1' }); S.__env = e0;
    ok(!r.ok && !dls.length && !ups, 'R2 取不到环境号：一张都不取、不出包（' + r.msg + '）'); }

  // ③ 单上挂着别处的 fileID
  const plant = [PAY, H + 'export/FAKE_成本.xlsx', H + 'track/../payproof/FAKE.jpg', 'FAKE_乱串',
    'cloud://FAKE-env2.FAKE-bkt/track/FAKE_别环境.jpg', 'cloud://FAKE-env1x.FAKE-bkt/track/FAKE.jpg', H + 'track/%2e%2e/payproof/FAKE.jpg', H + 'track/%2E%2E/export/FAKE.xlsx', [H + 'track/FAKE_数组.jpg']];
  seed([TR('1')].concat(plant)); reset();
  const p1 = await exp('FAKE_o-k', { type: 'tracks', orderId: 'o1' });
  ok(p1.ok && p1.count === 1 && p1.missing === 9 && dls.length === 1 && dls[0] === TR('1'),
    '★ 单上混进客户流水、导出表、带 .. 的、乱串、别的环境（R2）、%2e%2e（R3）、数组项（R1）：只下载本环境 track/ 下那一张，别处的一个都不替它取，回话带「缺 9 张」（下载 ' + JSON.stringify(dls) + '，' + JSON.stringify({ count: p1.count, missing: p1.missing }) + '）');
  seed([PAY]); reset();
  const p2 = await exp('FAKE_o-sB', { type: 'tracks', orderId: 'o1' });
  ok(!p2.ok && !dls.length && !ups && /请重新上传/.test(p2.msg) && !/暂无/.test(p2.msg), '★ 单上只有一张客户流水：不下载、不出包，说「请重新上传」，不说成「暂无」（' + p2.msg + '）');

  // ④ 下载失败
  seed(); reset(); dlImpl = async () => { const e = new Error('storage download timeout'); e.errCode = -501001; throw e; };
  const f1 = await exp('FAKE_o-sB', { type: 'tracks', orderId: 'o1' });
  ok(!f1.ok && !ups && !/暂无/.test(f1.msg) && /取不出来/.test(f1.msg), '★ 两张都下载超时：不给包、不说「该单暂无物流轨迹截图」，说「取不出来」（' + f1.msg + '）');
  ok(f1.msg === p2.msg, '★ R5 「路径不对不取」和「下载失败」回同一句（不给探测别人的文件在不在）（' + p2.msg + ' / ' + f1.msg + '）');
  seed(); reset(); dlImpl = async (o) => { if (o.fileID === TR('2')) throw new Error('storage download timeout'); return { fileContent: Buffer.from('FAKE_IMG') }; };
  const f2 = await exp('FAKE_o-sB', { type: 'tracks', orderId: 'o1' });
  ok(f2.ok && f2.count === 1 && f2.missing === 1, '★ 一张超时：给包里那一张，回话带「缺 1 张」，不装作全齐（' + JSON.stringify({ count: f2.count, missing: f2.missing }) + '）');
  seed(); reset(); dlImpl = async (o) => ({ fileContent: o.fileID === TR('1') ? Buffer.alloc(0) : Buffer.from('FAKE_IMG') });
  const f3 = await exp('FAKE_o-sB', { type: 'tracks', orderId: 'o1' });
  ok(f3.ok && f3.count === 1 && f3.missing === 1 && FakeZip.last.sizes.every(n => n > 0), '★ 空文件不当一张图打进包（' + JSON.stringify({ count: f3.count, missing: f3.missing }) + '）');
  dlImpl = async () => ({ fileContent: Buffer.from('FAKE_IMG') });
  seed([]); reset();
  const f4 = await exp('FAKE_o-sB', { type: 'tracks', orderId: 'o1' });
  ok(!f4.ok && /暂无物流轨迹/.test(f4.msg) && !dls.length, '真没有截图：照旧说「暂无」（' + f4.msg + '）');
  seed(); reset(); S.__throwOn = { orders: 'database request timeout' };
  const f5 = await exp('FAKE_o-k', { type: 'tracks', orderId: 'o1' });
  S.__throwOn = null;
  ok(!f5.ok && !/暂无|不存在/.test(f5.msg) && !ups, '读单超时：回失败，不说「暂无」「不存在」（' + f5.msg + '）');

  stub.downloadFile = D0; stub.uploadFile = U0;
  console.log(bad ? '\n❌ d732 有 ' + bad + ' 条没过' : '\n✅ d732 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
