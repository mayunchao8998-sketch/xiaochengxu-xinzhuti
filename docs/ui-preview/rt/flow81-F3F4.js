// F3 不可撤销节点核对摘要 / F4 草稿保留与离开三选项（设计 2026-09-23）。依赖镜像 custstockD（D 批 + F3/F4 视图）。
const B = require('./flow78-D批客户存货.js');
const clone = o => JSON.parse(JSON.stringify(o));
const ap = B.b['custstockD#o'], ai = B.b['custstockD#i'];
const f = (base, over, nav) => { const x = clone(base); Object.assign(x.data, over); if (nav) x.nav = nav; return x; };
const sumOut = f(ap, { sheet: 'sum', picker: false, sumTitle: '提交出库申请？', sumDir: 'out', sumDirText: '出库', sumPlan: '09-25 下午',
  sumCars: [{ truck: '晋L·65338', driver: '赵敏 · 138****2207', flag: '新车', rows: [{ spec: 'Φ12×12', pieces: 38, weight: '12.000' }] }], sumTot: '1 车 · 12.000 吨', sumBtn: '确认提交' });
const sumIn = f(ai, { sheet: 'sum', sumTitle: '提交入库申请？', sumDir: 'in', sumDirText: '入库', sumPlan: '09-24 上午',
  sumCars: [{ truck: '晋M·C0916', driver: '李建军 · 138****2207', rows: [{ spec: 'Φ12×12', pieces: 96, weight: '30.100' }] }, { truck: '晋M·A3721', driver: '王有福 · 139****5521', flag: '换了司机', rows: [{ spec: 'Φ20×12', pieces: 60, weight: '30.300', warn: true }] }], sumTot: '2 车 · 60.400 吨', sumBtn: '确认提交' });
const exp = f(B.c['custstockD#k'], { sheet: 'sum', sumTitle: '导出入库通知单？', sumDir: 'in', sumDirText: '入库 · 通知单第 1 版', sumPlan: '09-24 上午',
  sumCars: [{ truck: '晋M·C0916', driver: '李建军', rows: [{ spec: 'Φ12×12', pieces: 96, weight: '30.100' }], slot: '货位 A-02' }, { truck: '晋M·A3721', driver: '王有福', rows: [{ spec: 'Φ20×12', pieces: 76, weight: '30.300' }], slot: '货位 A-03' }], sumTot: '2 车 · 60.400 吨', sumBtn: '确认导出', sumBack: '再看看' }, '客户存货');
const draft = f(ai, { draftBar: '接着填 · 09-23 14:20 存的，2 车' });
const leave = f(ai, { sheet: 'leave' });
module.exports = { title: 'F3 F4', intro: '<div class="x-intro"><h1>F3 不可撤销节点核对摘要 ｜ F4 草稿保留与离开三选项</h1><p>Codex《完整操作逻辑与人为容错方案》§4.1。数据是示意。</p></div>',
  rows: [
    ['F3 客户提交前核对', '方向做大色块；新车 / 换司机 / 件数和理重对不上的标出来', 'a', [['custstockD#so', sumOut, '出库'], ['custstockD#si', sumIn, '入库（2 车，一车件数偏离）']].map(([k, , c]) => [k, c])],
    ['F3 库管导出通知单前核对', '版本号、每车货位', 'b', [['custstockD#e', exp, '导出入库通知单']].map(([k, , c]) => [k, c])],
    ['F4 草稿', '回到表单时顶上一条恢复条 ｜ 在页内关闭 / 切走时三选项', 'c', [['custstockD#d', draft, '恢复条'], ['custstockD#l', leave, '离开三选项']].map(([k, , c]) => [k, c])],
  ],
  a: { todo: 0, 'custstockD#so': sumOut, 'custstockD#si': sumIn }, b: { todo: 0, 'custstockD#e': exp }, c: { todo: 0, 'custstockD#d': draft, 'custstockD#l': leave } };
