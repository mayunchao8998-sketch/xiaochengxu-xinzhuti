// 渲染复核第五批（设计 2026-09-24）：真代码，假数据按页面 data 新造。
const clone = o => JSON.parse(JSON.stringify(o));
const V = require('./flow88-vehicle.js');
const si = (o) => ({ nav: '销项发票导入', back: true, scroll: 0, data: Object.assign({ gx: 0, gy: 0, step: 'pick', canWrite: false, invoices: [], doneList: [] }, o) });
const done = [{ no: '24142000000012345678', date: '2026-09-18', buyer: '运城中铁建设有限公司', n: 3, inc: 312560, incText: '312,560.00' },
  { no: '24142000000012345699', date: '', buyer: '', n: 1, inc: 0, incText: '' }];
const sfc = (o) => ({ nav: '收发存报表', back: true, scroll: 0, data: Object.assign({ gx: 0, gy: 0, canUse: false }, o) });
const veh = clone(V.k.vehicle); veh.data.phone = '********5678'; veh.data.driver = '李建军';
const vehB = clone(V.k.vehicle); vehB.data.phone = '138****0000';
const cfg = { title: '渲染复核第五批', intro: '<div class="x-intro"><h1>渲染复核第五批（真代码，§96–§97）</h1><p>销项发票只读、收发存无权、车辆页电话打码。数据是示意。</p></div>', rows: [] };
const add = (key, label, sub, frames) => { cfg[key] = { todo: 0 }; frames.forEach(([k, v]) => cfg[key][k] = v); cfg.rows.push([label, sub, key, frames.map(([k, , c]) => [k, c])]); };
add('a', '一 销项发票 · 非业务经理', '', [['saleinvoice#l', si({ doneList: done }), '只读列表'], ['saleinvoice#0', si({}), '空']]);
add('b', '二 收发存 · 无权', '', [['sfc#n', sfc({}), '无权']]);
add('c', '五 车辆页 · 领导 / 物采视角', '12 位座机只露后 4 位', [['vehicle#z', veh, '12 位座机'], ['vehicle#m', vehB, '11 位手机']]);
module.exports = cfg;
