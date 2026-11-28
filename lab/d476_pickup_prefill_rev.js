// d476 · 2026-09-29 代码：提货页 ① 司机信息自动带出 ② 导出报「这张单刚被改过（第 2 版）」（用户 09-29 19:34 直接下令，审核派）
//   ① 真机 SJTH-202609-034：库管卡上车牌、司机、证件号全空，只有电话。根因：出库单行上没存司机，服务端逐行给电话时拿单头电话兜（rowPhoneOf），
//      前端 prefillCars 见行上有电话就当「逐行填过」，建了一辆只有电话的车，单头 carInfo 那组再没读到。改：只有电话的行按没填，走单头。
//   ② 多车计划摊卡后卡片 _id 是出库单，导出走 markOneOrderExported 核这张单的 rev；卡上带的却是计划的 rev，两边永远对不上。
//      改：qPlans 摊卡带这张出库单的 rev；另外导出被「刚被改过」拒时自动取最新版、已填的车辆照留，再点一次即成。
// 页面走 mpload 真加载，call 桩直接转给真 api（库管身份），不喂假卡片。
// 反证（临时副本上改坏，子进程重跑，本仓文件不动）：F1 前端恢复「有电话就算逐行填过」→ a1 红；S1 服务端摊卡不带单的 rev → b1、c1、e1 红；F2 撤自动取最新版 → d2、d3 红。
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const CHILD = process.env.D476_CHILD === '1';
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 30));
const ID1 = '142522199001010011';

async function main() {
  const { load, S, as } = require('./load');
  const api = load('cloudfunctions/api/index.js');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'k', _openid: 'o-k', name: '库管甲', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '闻喜库' }];
  const rows = [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.427, quotePrice: 3300 }];
  const item = { spec: 'Φ14×9000', cat: '螺纹钢', grade: 'HRB400E', pieces: 9, weight: 23.427, salePrice: 3300 };
  const plan = (id, oid, code, rev) => ({ _id: id, status: 'approved', schemeCode: code, customerName: '山西立昂钢铁有限公司', rows: rows, totalWeight: 23.427,
    trucks: [{ truckNo: '晋M05377', driver: '张三', driverPhone: '13850000011', driverIdNo: ID1, rows: rows }],
    orderId: oid, orderIds: [oid], codes: ['SJTH-' + code], saleCodes: ['XS-' + code], rev: rev, companyKey: '#internal', mode: 'out', channel: 'external', payMode: 'prepay', logs: [] });
  // 出库单照批准建单（orderMetaMulti）的形状：单头四项有，行上没有司机字段；锁货转提货后 rev 是 2
  const order = (id, code, rev) => ({ _id: id, code: 'SJTH-' + code, saleCode: 'XS-' + code, mode: 'out', truck: '晋M05377', driver: '张三', driverPhone: '13850000011', driverIdNo: ID1,
    items: [Object.assign({}, item)], totalWeight: 23.427, exported: false, voided: false, wbRequired: true, planId: 'p-' + code, companyKey: '#internal', rev: rev, logs: [] });
  S.plans = [plan('p-034', 'o-034', '202609-034', 7)];
  S.orders = [order('o-034', '202609-034', 2)];
  const modals = [], alerts = [];
  const callReal = async (action, data) => {
    as('o-k');
    const x = await api.main(Object.assign({ action }, data || {}));
    if (!x.ok) throw new Error(x.msg || '操作失败');
    return x.data;
  };
  const { mkPage } = require('./mpload');
  wx.setStorageSync('user_role', 'keeper');
  const pg = mkPage('pages/planexport/index.js', { call: callReal, askNotice: async () => true,
    alert: (t, e) => alerts.push(t + '：' + String((e && e.message) || e || '')), modal: o => { modals.push(o); } });
  pg.setData({ isKeeper: true, isSales: false });
  pg.load(); await flush(); await flush();

  console.log('\n① 领导批完到库管：司机四项自动带出');
  const card = (pg.data.list || []).find(p => p.orderId === 'o-034') || {};
  const c0 = (card.cars || [])[0] || {};
  ok('a1', (card.cars || []).length === 1 && c0.truck === '晋M05377' && c0.driver === '张三' && c0.driverPhone === '13850000011' && c0.driverIdNo === ID1,
    '车牌 ' + (c0.truck || '空') + '、司机 ' + (c0.driver || '空') + '、电话 ' + (c0.driverPhone || '空') + '、证件号 ' + (c0.driverIdNo ? '有' : '空') + '（' + (card.cars || []).length + ' 车）');

  console.log('\n② 摊卡带的是这张出库单的版本');
  ok('b1', Number(card.rev) === 2, '卡片 rev = ' + card.rev + '（出库单 2，计划 7）');

  console.log('\n③ 带出后不改、直接导出：一次成');
  const idx = pg.data.list.indexOf(card);
  pg.confirmExport({ currentTarget: { dataset: { i: idx } } }); await flush(); await flush(); await flush();
  const o1 = S.orders.find(o => o._id === 'o-034');
  ok('c1', o1.exported === true && !alerts.some(a => /刚被改过/.test(a)), '导出' + (o1.exported ? '成功' : '没成') + (alerts.length ? '；弹窗：' + alerts.join(' | ') : ''));

  console.log('\n④ 别人改过单：拒一次 → 自动取最新版、已填的照留 → 再点即成');
  S.plans.push(plan('p-035', 'o-035', '202609-035', 5));
  S.orders.push(order('o-035', '202609-035', 2));
  alerts.length = 0; modals.length = 0;
  pg.load(); await flush(); await flush();
  let i2 = pg.data.list.findIndex(p => p.orderId === 'o-035');
  pg.onField({ currentTarget: { dataset: { i: i2, c: 0, f: 'truck' } }, detail: { value: '晋M09999' } });
  S.orders.find(o => o._id === 'o-035').rev = 3;   // 另一个人改了这张单
  pg.confirmExport({ currentTarget: { dataset: { i: i2 } } }); await flush(); await flush(); await flush();
  const o2 = S.orders.find(o => o._id === 'o-035');
  ok('d1', o2.exported !== true, '第一次被拒（库不动）');
  i2 = pg.data.list.findIndex(p => p.orderId === 'o-035');
  const cd = pg.data.list[i2] || {};
  ok('d2', Number(cd.rev) === 3 && (cd.cars || [])[0] && cd.cars[0].truck === '晋M09999' && modals.some(m => /已更新到最新版/.test(m.title || '')) && !alerts.length,
    '自动刷成第 ' + cd.rev + ' 版、改过的车牌 ' + (((cd.cars || [])[0] || {}).truck || '空') + '；提示：' + (modals.map(m => m.title).join('、') || '无') + (alerts.length ? '；报错弹窗：' + alerts.join(' | ') : ''));
  pg.confirmExport({ currentTarget: { dataset: { i: i2 } } }); await flush(); await flush(); await flush();
  ok('d3', o2.exported === true && o2.truck === '晋M09999', '再点一次：导出' + (o2.exported ? '成功' : '没成') + '，单上车牌 ' + o2.truck);

  console.log('\n⑤ 保存车牌（服务端给出库单 +1 版）→ 不手动刷新直接导出：一次成');
  S.plans.push(plan('p-036', 'o-036', '202609-036', 4));
  S.orders.push(order('o-036', '202609-036', 2));
  alerts.length = 0; modals.length = 0;
  pg.load(); await flush(); await flush();
  let i3 = pg.data.list.findIndex(p => p.orderId === 'o-036');
  pg.onField({ currentTarget: { dataset: { i: i3, c: 0, f: 'truck' } }, detail: { value: '晋M08888' } });
  pg.saveTrucks({ currentTarget: { dataset: { i: i3 } } }); await flush(); await flush(); await flush();
  const o3 = S.orders.find(o => o._id === 'o-036');
  i3 = pg.data.list.findIndex(p => p.orderId === 'o-036');
  pg.confirmExport({ currentTarget: { dataset: { i: i3 } } }); await flush(); await flush(); await flush();
  ok('e1', o3.rev >= 3 && o3.exported === true && !modals.some(m => /已更新到最新版/.test(m.title || '')) && !alerts.some(a => /刚被改过/.test(a)), '保存后单是第 ' + o3.rev + ' 版；导出' + (o3.exported ? '成功' : '没成') + '，弹框（桩里没有文件服务，导出后生成文件那步的「生成失败」不算）：' + (modals.map(m => m.title + '/' + m.content).join('、') || '无') + (alerts.length ? '；弹窗：' + alerts.join(' | ') : ''));
}

const MUTS = {
  F1: { want: ['a1'], file: 'miniprogram/pages/planexport/index.js', f: s => { const a = 'if (!t && !it.driver && !it.driverIdNo) { rowCar[i] = 0;';
    if (s.indexOf(a) < 0) throw new Error('F1 没找到'); return s.replace(a, 'if (!t && !it.driver && !it.driverPhone && !it.driverIdNo) { rowCar[i] = 0;'); } },
  S1: { want: ['b1', 'c1', 'e1'], file: 'cloudfunctions/api/index.js', f: s => { const a = '          rev: Number((o && o.rev) || 0),\n';
    if (s.indexOf(a) < 0) throw new Error('S1 没找到'); return s.replace(a, ''); } },
  F2: { want: ['d2', 'd3'], file: 'miniprogram/pages/planexport/index.js', f: s => { const a = "if (err && !err.unknown && /刚被改过/.test(err.message)) {";
    if (s.indexOf(a) < 0) throw new Error('F2 没找到'); return s.replace(a, 'if (false) {'); } }
};
function mutate(key) {
  const M = MUTS[key], src = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd476-'));
  fs.mkdirSync(path.join(tmp, 'lab'));
  fs.readdirSync(__dirname).filter(f => /\.js$/.test(f)).forEach(f => fs.copyFileSync(path.join(__dirname, f), path.join(tmp, 'lab', f)));
  ['node_modules', 'vendor', 'stubs'].forEach(d => { if (fs.existsSync(path.join(__dirname, d))) fs.symlinkSync(path.join(__dirname, d), path.join(tmp, 'lab', d)); });
  fs.cpSync(path.join(src, 'cloudfunctions/api'), path.join(tmp, 'cloudfunctions/api'), { recursive: true });
  fs.cpSync(path.join(src, 'miniprogram'), path.join(tmp, 'miniprogram'), { recursive: true });
  const fp = path.join(tmp, M.file);
  fs.writeFileSync(fp, M.f(fs.readFileSync(fp, 'utf8')));
  const r = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename))], { env: Object.assign({}, process.env, { D476_CHILD: '1' }), encoding: 'utf8', maxBuffer: 1 << 26 });
  fs.rmSync(tmp, { recursive: true, force: true });
  const red = M.want.filter(id => (r.stdout || '').indexOf('RESULT ' + id + '=0') >= 0);
  const other = Object.keys(R).filter(id => M.want.indexOf(id) < 0 && (r.stdout || '').indexOf('RESULT ' + id + '=0') >= 0);
  return { red, other, out: r.stdout || '', err: r.stderr || '' };
}

(async () => {
  console.log('\n【d476】提货页司机信息自动带出 + 导出所见版本');
  try { await main(); } catch (e) { console.error(e); bad++; }
  if (CHILD) { Object.keys(R).forEach(k => console.log('RESULT ' + k + '=' + (R[k] ? 1 : 0))); process.exit(0); }
  console.log('\n══ 反证：改坏后目标项必须报红 ══');
  Object.keys(MUTS).forEach(k => {
    const x = mutate(k);
    ok('m' + k, x.red.length === MUTS[k].want.length, k + ' 报红 ' + x.red.length + '/' + MUTS[k].want.length + '（' + MUTS[k].want.join('、') + '）；其余项红 ' + (x.other.join('、') || '无') + (x.red.length ? '' : ' 子进程末行：' + (x.out + x.err).trim().split('\n').slice(-2).join(' | ')));
  });
  console.log(bad ? `\n❌ d476 有 ${bad} 处不对` : '\n✅ d476 全部通过');
  process.exit(bad ? 1 : 0);
})();
