// 09-24 预览（设计，审核派补缺）：D7 v2 账面 / 待导出 / 在途、C11 库管车辆提醒、C2 页签改真槽位后各岗位底栏。假数据，测试号段。
// D7、C11 用 mockD（临时镜像里的设计稿页）；C2 复用 flow1 / flow2 / flow48 各页现成数据，只加「左上房子」对照和切回保位。
const clone = o => JSON.parse(JSON.stringify(o));
const f93 = require('./flow93-预览D4D7F10.js');
const f1 = require('./flow1.js'), f2 = require('./flow2.js'), f48 = require('./flow48-A类基线2.js');
const pg = (nav, data) => ({ nav, back: true, scroll: 0, data });
// ── D7 v2：三桶互斥（d255 口径：账面 96、待导出占用 12、在途 8、冻结 0 → 可用 76）──
const D = clone(f93.b['mockD#g'].data);
D.sum = { book: '96.000', avail: '76.000', inW: '32.000', inN: 1, resW: '12.000', resN: 1, transW: '8.000', transN: 1 };
D.bal = [{ spec: 'Φ12×12', book: '64.200', avail: '44.200', batches: 2, lock: true }, { spec: 'Φ20×12', book: '31.800', avail: '31.800', batches: 1 }];
D.jobs = [{ dir: '入库', code: 'KC-RK0924-01', st: '待领导审批', dot: '', cars: '1 车 · 晋测·C0916 · 32.000 吨', prog: '' },
          { dir: '出库', code: 'KC-CK0924-02', st: '待库管导出', dot: '', cars: '1 车 · 晋测·65338 · Φ12×12 12.000 吨', prog: '' },
          { dir: '出库', code: 'KC-CK0923-04', st: '闻喜库执行中', dot: '', cars: '1 车 · 晋测·A3721 · Φ12×12 8.000 吨', prog: '' }];
// ── C11：库管确认入库时，车号上次给别家拉过 → 一行琥珀色事实，不拦 ──
const K = f93.a['mockD#k'].data;
const kC11 = Object.assign(clone(K), { kjobs: [
  Object.assign(clone(K.kjobs[0]), { note: '晋测·A3721 上次给 测试乙路桥有限公司 拉过（09-23）' }),
  clone(K.kjobs[1])] });
const cfg = { title: '09-24 预览 D7 v2 / C11 / C2 底栏', rows: [] };
const add = (key, label, frames, todo) => { cfg[key] = { todo: todo || 0 }; frames.forEach(([k, v]) => cfg[key][k] = v); cfg.rows.push([label, '', key, frames.map(([k, , c]) => [k, c])]); };
add('d7', 'D7', [['mockD#g', pg('我的存货', Object.assign(clone(D), { view: 'guest' })), '账面 · 可用 · 三桶'], ['mockD#ge', pg('我的存货', Object.assign(clone(D), { view: 'guest', err: true })), '出错'],
  ['mockD#gd', pg('我的存货', Object.assign(clone(D), { view: 'guest', lo: true })), '降级帧']]);
add('c11', 'C11', [['mockD#k', pg('客户存货', kC11), '车号撞别家'], ['mockD#k0', pg('客户存货', clone(K)), '没撞 · 不出这行'], ['mockD#kd', pg('客户存货', Object.assign(clone(kC11), { lo: true })), '降级帧']]);
// ── C2：底栏名称、图标、顺序、首页入口都不变；变的是左上房子没了、切走切回保位 ──
const HOUSE = '<div style="position:absolute;top:66px;left:14px;z-index:60;width:20px;height:20px"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="#2A251C" stroke-width="1.8" stroke-linejoin="round"><path d="M3 9.5 10 3.5l7 6V17H12.5v-4.5h-5V17H3z"/></svg></div>';
const LO = '<i class="c2lo"></i><style>.x-phone:has(.c2lo) .tb .bar,.x-phone:has(.c2lo) .tb .pillg{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;background:#FBF8F3!important}.x-phone:has(.c2lo) .tb .pillg{background:#EFE8DC!important}</style>';
const fr = (src, k, o) => Object.assign(clone(src[k]), { back: false }, o || {});
const c2 = (role, src, k, sc) => [
  [k + '#b', fr(src, k, { extra: HOUSE, scroll: 0 }), '现在 · 切回回到顶 · 左上房子'],
  [k + '#a', fr(src, k, { scroll: sc }), '改后 · 切回停在原处 · 无房子'],
  [k + '#d', fr(src, k, { scroll: sc, extra: LO }), '降级帧']];
add('boss', '领导 · 审批', c2('boss', f2.boss, 'planapprove', 420), f2.boss.todo);
add('sales', '业务经理 · 计划', c2('sales', f2.sales, 'salesplan', 420), f2.sales.todo);
add('purchase', '物采 · 结算', c2('purchase', f48.purchase, 'settle', 420), f48.purchase.todo);
cfg.guest2 = { todo: f1.guest.todo };   // 客户两个假页签分两行，每行都带降级帧
add('guest', '客户 · 提计划', [['plan#b', fr(f1.guest, 'plan', { extra: HOUSE, scroll: 0 }), '现在 · 切回回到顶 · 左上房子'], ['plan#a', fr(f1.guest, 'plan', { scroll: 300 }), '改后 · 切回停在原处 · 无房子'], ['plan#d', fr(f1.guest, 'plan', { scroll: 300, extra: LO }), '降级帧']], f1.guest.todo);
cfg.guest['myplan#b'] = fr(f1.guest, 'myplan', { extra: HOUSE }); cfg.guest['myplan#a'] = fr(f1.guest, 'myplan'); cfg.guest['myplan#d'] = fr(f1.guest, 'myplan', { extra: LO });
cfg.rows.push(['客户 · 我的计划', '', 'guest', [['myplan#b', '现在 · 左上房子'], ['myplan#a', '改后 · 无房子'], ['myplan#d', '降级帧']]]);
module.exports = cfg;
