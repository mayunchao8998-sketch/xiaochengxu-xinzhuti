// 09-24 预览（设计）：D4 库管工作台、D7 我的存货 + 台账流水、F10 交接半屏 + 强制停用确认。假数据，测试号段。
const clone = o => JSON.parse(JSON.stringify(o));
const D = { company: '测试甲建设有限公司',
  sum: { book: '96.000', avail: '84.000', inW: '32.000', inN: 1, outW: '12.000', outN: 1 },
  bal: [{ spec: 'Φ12×12', book: '64.200', avail: '52.200', batches: 2, lock: true }, { spec: 'Φ20×12', book: '31.800', avail: '31.800', batches: 1 }],
  jobs: [{ dir: '入库', code: 'KC-RK0924-01', st: '待领导审批', dot: '', cars: '2 车 · 晋测·C0916、晋测·A3721 · 60.400 吨', prog: '0 / 2 车已入库' },
         { dir: '出库', code: 'KC-CK0924-02', st: '闻喜库执行中', dot: '', cars: '1 车 · 晋测·65338 · Φ12×12 12.000 吨', prog: '' }] };
const pg = (nav, data) => ({ nav, back: true, scroll: 0, data });
const K = (t, n, act, on) => ({ t, n, act, on });
const kjobs = [
  { co: '测试甲建设有限公司', code: 'KC-RK0923-03', cars: '1 车 · 晋测·A3721 · 28.400 吨', slot: '货位 A-02', btn: '确认入库' },
  { co: '测试乙路桥有限公司', code: 'KC-RK0923-05', cars: '2 车 · 晋测·B1180、晋测·B2267 · 58.600 吨', slot: '货位 B-01', btn: '确认入库' }];
const keeper = (over) => pg('客户存货', Object.assign({ view: 'keeper', kin: [K('待导出通知单', 1, true), K('闻喜库核实中', 2), K('待确认入库', 2, true, true)], kout: [K('待导出提货单', 0), K('闻喜库执行中', 1), K('待确认出库', 1, true)], excN: 1, excOn: false,
  kTitle: '入库 · 待确认入库', kjobs, moved: '' }, over || {}));
const ledger = (over) => pg('台账流水', Object.assign({ view: 'ledger', chips: [{ t: '全部', on: true }, { t: 'Φ12×12' }, { t: 'Φ20×12' }],
  days: [{ day: '09-24', rows: [{ dir: 'out', spec: 'Φ12×12', batch: 'KC-RK0918-01-1', slot: 'A-02', truck: '晋测·65338', no: 'KC-CK0924-02', w: '−12.000', bal: '−0.600', neg: true }] },
         { day: '09-22', rows: [{ dir: 'in', spec: 'Φ12×12', batch: 'KC-RK0922-03-1', slot: 'A-02', truck: '晋测·C0916', no: 'KC-RK0922-03', w: '+29.473', bal: '29.473' },
                                { dir: 'in', spec: 'Φ20×12', batch: 'KC-RK0922-03-2', slot: 'A-03', truck: '晋测·A3721', no: 'KC-RK0922-03', w: '+31.800', bal: '31.800' }] },
         { day: '09-18', rows: [{ dir: 'in', spec: 'Φ12×12', batch: 'KC-RK0918-01-1', slot: 'A-02', truck: '晋测·65338', no: 'KC-RK0918-01', w: '+11.400', bal: '11.400' }] }] }, over || {}));
const staff = (over) => pg('人员与改单审批', Object.assign({ view: 'staff', people: [{ a: '王', n: '王磊', u: '电商分公司', r: '业务经理' }, { a: '杨', n: '杨晓锋', u: '电商分公司', r: '业务经理' }, { a: '李', n: '李娜', u: '运城分公司', r: '库管' }],
  sheet: true, kinds: [{ t: '休假' }, { t: '换岗' }, { t: '换单位' }, { t: '离职', on: true }, { t: '强制停用', danger: true }],
  items: [{ k: '计划', v: '3 张' }, { k: '出库单', v: '2 张' }, { k: '异常', v: '1 件' }, { k: '改单申请', v: '1 条 · 转交接手人决定' }, { k: '资料申请', v: '1 条 · 停用时撤回' }],
  why: '', btn: '交接 7 项并停用' }, over || {}));
const cfg = { title: '09-24 预览 D4 / D7 / F10', rows: [] };
const add = (key, role, label, frames) => { cfg[key] = { todo: 0 }; frames.forEach(([k, v]) => cfg[key][k] = v); cfg.rows.push([label, '', key, frames.map(([k, , c]) => [k, c])]); };
add('a', 'keeper', 'D4', [['mockD#k', keeper(), '选中「待确认入库」'], ['mockD#m', keeper({ kin: [K('待导出通知单', 1, true), K('闻喜库核实中', 2), K('待确认入库', 1, true, true)], kjobs: kjobs.slice(1), moved: '已确认 KC-RK0923-03 · 已转到 已完成' }), '确认一张后当场移段'],
  ['mockD#e', keeper({ kin: [K('待导出通知单', 1, true), K('闻喜库核实中', 2), K('待确认入库', 0)], kout: [K('待导出提货单', 0, false, true), K('闻喜库执行中', 1), K('待确认出库', 1, true)], kTitle: '出库 · 待导出提货单', kjobs: [] }), '空的一格'],
  ['mockD#x', keeper({ err: true, kin: [K('待导出通知单', '—'), K('闻喜库核实中', '—'), K('待确认入库', '—')], kout: [K('待导出提货单', '—'), K('闻喜库执行中', '—'), K('待确认出库', '—')], excN: '—' }), '出错'],
  ['mockD#l', keeper({ lo: true }), '降级帧']]);
add('b', 'guest', 'D7', [['mockD#g', pg('我的存货', Object.assign({ view: 'guest' }, D)), '我的存货'], ['mockD#ge', pg('我的存货', Object.assign({ view: 'guest', err: true }, D)), '出错'],
  ['mockD#gl', ledger(), '台账流水'], ['mockD#gd', pg('我的存货', Object.assign({ view: 'guest', lo: true }, D)), '降级帧'], ['mockD#ld', ledger({ lo: true }), '台账流水 · 降级']]);
add('c', 'admin', 'F10', [['mockD#h', staff(), '原因没填 · 按钮置灰'], ['mockD#hw', staff({ why: '9 月 30 日离职' }), '填了原因'], ['mockD#s', staff({ sheet: false, confirm: true }), '强制停用确认'], ['mockD#hd', staff({ lo: true }), '交接 · 降级'], ['mockD#sd', staff({ sheet: false, confirm: true, lo: true }), '确认 · 降级']]);
module.exports = cfg;
