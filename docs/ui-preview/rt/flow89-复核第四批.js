// 渲染复核第四批（设计 2026-09-24）：真代码。wxtask 假数据按 pages/wxtask/index.js 的 shaped 结构新造。
const clone = o => JSON.parse(JSON.stringify(o));
const SRC = ['./flow19.js', './flow40-request结果卡.js', './flow17.js'].map(f => require(f)), V = require('./flow88-vehicle.js');
const csB = { nav: '存货入库 · 已完成', back: true, scroll: 0, data: { gx: 0, gy: 0, ready: true, error: '', o: null, plan: null, settle: null, csNoteable: true,
  cs: { direction: 'in', dirText: '入库', w: '32.000', code: 'KC-RK0921-02', company: '运城中铁建设有限公司', date: '2026-09-21', zone: '', status: 'completed', over: '', mismatch: true, mismatchText: 'Φ12×12 申请 96 件 30.100 吨，现场 92 件 28.846 吨', confirmNote: '',
    rows: [{ spec: 'Φ12×12', p: 96, w: '30.100', ap: 92, aw: '28.846' }], truck: '晋M·C0916', driver: '李建军' },
  stRow: { dot: 'ok', label: '已完成', wait: '', age: '', late: false, line2: '' }, chain: [], logs: [], logsShown: [], csPri: null, csFix: true } };
const pick = (pg, k) => { for (const c of SRC) for (const g of Object.keys(c)) { const x = c[g]; if (x && typeof x === 'object' && !Array.isArray(x) && x[k]) return clone(x[k]); } return null; };
const tr = (truck, done) => ({ truck, done, mismatch: false, driver: '李建军', driverPhone: '138****0000', phoneText: '138****0000', pieces: 96, wText: '30.100',
  rows: [{ disp: 'Φ12×12', grade: 'HRB400E', pieces: 96, wText: '30.100' }], bill: done ? ['x'] : [], stamp: [], head: [], tail: [], retake: null });
const task = (code, trucks, extra) => Object.assign({ _id: code, code, party: '运城中铁建设有限公司', taskLabel: '', date: '09-24', exportText: '09-24 08:10',
  chain: [], action: null, trucks, doneCount: trucks.filter(t => t.done).length, truckCount: trucks.length, isNew: trucks.every(t => !t.done), locked: false }, extra || {});
const A = task('TH-0924-01', [tr('晋M·C0916', true), tr('晋L·65338', false)]);
const B = task('TH-0924-02', [tr('晋M·A3721', true), tr('晋M·K2261', true)], { wxStatus: 'kconfirm' });
const wx = (tab, pending, done) => ({ nav: '提货任务', scroll: 0, data: { gx: 0, gy: 0, loading: false, error: '', tab, pending, done, list: tab === 'done' ? done : pending, stock: [], cur: null, groups: [], newCount: 0 } });
const cfg = { title: '渲染复核第四批', intro: '<div class="x-intro"><h1>渲染复核第四批（真代码，§89–§91 已落的前端改动）</h1><p>D17 分段、6.3 发现 6–17、第三批 1。数据是示意。</p></div>', rows: [] };
const add = (key, label, sub, frames) => { cfg[key] = { todo: 0 }; frames.forEach(([k, v]) => cfg[key][k] = v); cfg.rows.push([label, sub, key, frames.map(([k, , c]) => [k, c])]); };
add('w', '一 I9 · 闻喜库分段（D17）', 'A 单一车没传，B 单两车传齐', [['wxtask#p', wx('pending', [A], [B]), '待上传：只有 A'], ['wxtask#d', wx('done', [A], [B]), '已完成：B 传齐即在'], ['wxtask#0', wx('pending', [], [A, B]), '待上传空：旧样式']]);
const inv = pick('invoice', 'invoice#n'), si = pick('saleinvoice', 'saleinvoice#n'), sfc = pick('sfc', 'sfc#n'), dy = pick('dayin', 'dayin#e'), mk = pick('market', 'market#0');
if (dy) { dy.data.error = ''; dy.data.noPerm = true; }
if (sfc) sfc.data.canUse = false;
if (si) si.data.canWrite = false;
if (inv) inv.data.canUpload = false;
if (mk) { mk.data.loading = false; mk.data.error = ''; mk.data.b = null; }
[inv, si, sfc, dy, mk].forEach((f, i) => { if (f) f.nav = ['发票对账', '销项发票导入', '收发存报表', '当日进货明细', '行情详情'][i]; });
add('a', '六 6.3 发现 6–9、14', '非本岗 / 无权 / 空', [['invoice#n', inv, '6 发票 · 非物采'], ['saleinvoice#n', si, '7 销项 · 非业务经理'], ['sfc#n', sfc, '8 收发存 · 无权'], ['dayin#n', dy, '9 当日进货 · 无权'], ['market#0', mk, '14 行情 · 空']]);
const rq = pick('request', 'request#void'), ai = pick('aistats', 'aistats#now');
if (rq) rq.nav = '申请'; if (ai) ai.nav = 'AI 使用统计';
add('b', '六 6.3 发现 11–13', '', [['request#void', rq, '11 申请结果卡'], ['aistats#now', ai, '12、13 AI 统计']]);
add('v', '六 6.3 发现 15–17 · 车辆记录', '', [['vehicle', V.k.vehicle, '17 小签不折'], ['vehicle#h', V.k['vehicle#h'], '15 入库看不到'], ['vehicle#e', V.k['vehicle#e'], '16 出错可重试']]);
add('c', '五 第三批发现 1 · 补写说明热区', '', [['detail#b', csB, '未写 · 库管']]);
module.exports = cfg;
