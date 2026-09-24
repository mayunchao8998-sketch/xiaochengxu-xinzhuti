// 09-24 预览（设计）：F5 客户存货分阶段改单 / 撤单；D1 / D2 批次货位、按车任务。假数据。
const base = { view: 'det', idTitle: '客户存货入库 · KC-RK0924-01', idSub: '测试甲建设有限公司 · 2 车 · 60.400 吨', ver: 0,
  st: '', stTone: '', st2: '', ban: '', ban2: '', banTone: '', banGo: '', rows: [], vers: [], cmp: null, cars: [], carsTitle: '按车', alloc: [], allocTitle: '', alloc2: [],
  pin: '', pinLeft: '', pinTone: '', more: '', moreList: [], stop: false, toList: [], types: [], plates: [], note: '', how: [], who: '',
  bal: [{ spec: 'Φ12×12', avail: '52.200' }, { spec: 'Φ20×12', avail: '31.800' }], whyChips: [], fifoTruck: '' };
const d = (nav, o) => ({ nav, back: true, scroll: 0, data: Object.assign({}, base, o || {}) });
const goods = [{ k: 'Φ12×12', v: '96 件 · 30.100 吨' }, { k: 'Φ20×12', v: '76 件 · 30.300 吨' }];
const M = (...t) => t.map(x => typeof x === 'string' ? { t: x } : x);
const cfg = { title: '09-24 预览 F5 / D1D2', rows: [] };
const add = (key, label, frames) => { cfg[key] = { todo: 0 }; frames.forEach(([k, v]) => cfg[key][k] = v); cfg.rows.push([label, '', key, frames.map(([k, , c]) => [k, c])]); };
const cmp1 = { title: '改单申请 · 第 2 版', who: '客户 · 09-24 10:20', rows: [{ k: '计划时间', o: '09-25 上午', n: '09-26 下午' }, { k: '第 2 车', o: '晋测·A3721', n: '晋测·A3790' }], why: '原因：原车临时调走' };
const cmp2 = { title: '改单申请 · 第 2 版', who: '客户 · 09-24 10:20', rows: [{ k: 'Φ20×12 件数', o: '76 件', n: '96 件' }, { k: 'Φ20×12 吨数', o: '30.300', n: '38.270' }], why: '原因：工地追加' };
add('p', 'F5', [
  ['mockD#p1', d('申请入库', { idTitle: '客户存货入库', idSub: '测试甲建设有限公司 · 2 车 · 60.400 吨', st: '草稿', rows: goods, pin: '继续填写', pinLeft: '清掉' }), '草稿 · 直接改'],
  ['mockD#p2', d('我的存货', { st: '待库管导出', rows: goods, pin: '看通知单', more: 'list', moreList: M('申请改单', { t: '撤单', red: true }) }), '已提交、未导出 · 申请改单 / 撤单'],
  ['mockD#p3', d('我的存货', { st: '待现场核实', rows: goods, more: 'list', moreList: M('申请变更', { t: '申请取消', red: true }) }), '已导出、现场没动 · 申请变更 / 取消'],
  ['mockD#p4', d('我的存货', { st: '闻喜库核实中', st2: '1 / 2 车已传', rows: goods, more: 'list', moreList: M('申请暂停 / 变更') }), '作业中 · 只能申请暂停 / 变更'],
  ['mockD#p5', d('我的存货', { st: '已入账', stTone: 'ok', rows: goods, more: 'list', moreList: M('报差异') }), '已入账 · 只能报差异'],
  ['mockD#p6', d('客户存货', { st: '待库管导出 · 轮到你了', ban: '改单待核对', banTone: 'amber', cmp: cmp1, rows: goods, pinLeft: '退回', pin: '同意改单' }), '库管 · 改单对照'],
  ['mockD#p7', d('客户存货', { st: '待库管导出', ban: '改单待领导审批', banTone: 'amber', cmp: cmp2, rows: goods, pinLeft: '退回', pin: '通过' }), '入库改了件数 · 领导重审'],
  ['mockD#p8', d('客户存货', { lo: true, st: '待库管导出 · 轮到你了', ban: '改单待核对', banTone: 'amber', cmp: cmp1, rows: goods, pinLeft: '退回', pin: '同意改单' }), '降级帧']]);
const cars = [{ p: '晋测·C0916 · KC-RK0924-01-1', m: 'Φ12×12 96 件 · 30.100 吨 · 货位 A-02', s: '待确认入库' }, { p: '晋测·A3721 · KC-RK0924-01-2', m: 'Φ20×12 76 件 · 30.300 吨 · 货位 A-03', s: '闻喜库核实中' }];
const out = { idTitle: '客户存货出库 · KC-CK0924-02', idSub: '测试甲建设有限公司 · 1 车 · 晋测·65338 · 12.000 吨', ver: 1 };
const alloc = [{ s: 'Φ12×12', b: 'KC-RK0918-01-1', z: 'A-02', w: '11.400' }, { s: 'Φ12×12', b: 'KC-RK0922-03-1', z: 'A-02', w: '0.600' }];
add('q', 'D1D2', [
  ['mockD#q1', d('客户存货', { ver: 1, st: '闻喜库核实中', st2: '1 / 2 车已传', cars }), '库管 · 一张申请拆成两车'],
  ['mockD#q2', d('我的存货', { st: '闻喜库核实中', st2: '0 / 2 车已入库', cars: [Object.assign({}, cars[0], { s: '待库管确认' }), cars[1]] }), '客户 · 同一张，每车各自状态'],
  ['mockD#q3', d('客户存货', Object.assign({ st: '闻喜库执行中', allocTitle: '预分配（先进先出）', alloc }, out)), '出库 · 先进先出预分配'],
  ['mockD#q4', d('客户存货', Object.assign({ st: '待库管确认 · 轮到你了', allocTitle: '预分配（先进先出）', alloc, more: 'fifo', fifoTruck: '晋测·65338',
    alloc2: [{ s: '预分配', b: 'KC-RK0918-01-1', z: 'A-02', w: '11.400' }, { s: '实取', b: 'KC-RK0922-03-1', z: 'A-02', w: '12.000', chg: true }],
    whyChips: [{ t: '现场取错位' }, { t: '预分配批次压在下面取不出' }, { t: '客户指定' }, { t: '其他' }], note: '' }, out)), '库管确认 · 换了批次，原因选填'],
  ['mockD#q7', d('客户存货', Object.assign({ st: '已出账', stTone: 'ok', ban: '预分配和实取不一致 · 差异待核', ban2: '库管未写原因', banTone: 'amber', banGo: '补写',
    allocTitle: '实取', alloc: [{ s: 'Φ12×12', b: 'KC-RK0922-03-1', z: 'A-02', w: '12.000', chg: true }] }, out)), '确认后 · 挂补写、进差异'],
  ['mockD#q5', d('申请出库', { idTitle: '申请出库', idSub: '测试甲建设有限公司', st: '草稿', more: 'pick' }), '客户申请出库 · 只选规格'],
  ['mockD#q6', d('客户存货', { lo: true, ver: 1, st: '闻喜库核实中', st2: '1 / 2 车已传', cars }), '降级帧']]);
module.exports = cfg;
