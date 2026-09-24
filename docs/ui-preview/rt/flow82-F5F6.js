// F5 客户存货分阶段改单撤单 / F6 通知单版本、作废、替代（设计 2026-09-23）。依赖镜像 custstockD 的 det 视图。
const base = { company: '运城中铁建设有限公司', detKind: '存货出库', detW: '12.000', detCode: 'KC-CK0924-01', detCars: '1 车 · 晋L·65338', detVer: '',
  detDot: '', detSt: '', detWait: '', detNext: '', ban: '', banSub: '', banCls: '', diff: null, vers: null,
  detRows: [{ spec: 'Φ12×12', txt: '38 件 · 12.000 吨' }], pri: '', sub: '', moreList: null };
const v = (over, nav) => ({ nav: nav || '我的存货', back: true, scroll: 0, data: Object.assign({ view: 'det' }, base, over) });
// F5 客户：已提交未导出 → 更多里「申请改单 / 撤单」
const g1 = v({ detSt: '待库管导出', detWait: '· 等 库管', detNext: '库管导出提货通知单', sub: '更多 ···',
  moreList: [{ t: '申请改单' }, { t: '撤单', red: true }] });
// F5 客户：已导出、现场未作业 → 只能申请变更 / 取消
const g2 = v({ detVer: '通知单第 1 版', detSt: '闻喜库执行中', detWait: '· 等 闻喜库', detNext: '闻喜库按车执行', sub: '更多 ···',
  moreList: [{ t: '申请变更' }, { t: '申请取消', red: true }] });
// F5 库管：看改单申请（前后对照）
const k1 = v({ detSt: '改单待库管核对', detWait: '· 轮到你了', detNext: '库管同意或退回改单', detDot: '',
  diffTitle: '改单申请 · 第 2 版', diffBy: '客户 · 09-24 10:12', diff: [{ k: '车牌', o: '晋L·65338', n: '晋L·70211' }, { k: 'Φ12×12', o: '38 件 · 12.000', n: '30 件 · 9.474' }], diffWhy: '项目现场只要 9 吨多，换了一辆小车',
  pri: '同意改单', sub: '退回' }, '客户存货');
// F6 作废待确认
const k2 = v({ detVer: '通知单第 1 版 · 作废中', detSt: '待变更确认', detWait: '· 轮到你了', detNext: '确认现场已停用第 1 版，再导出第 2 版',
  ban: '第 1 版已作废，现场还没确认停用', banSub: '确认前第 2 版不能导出；现场按第 1 版放货会被拦', banCls: 'red',
  vers: [{ v: '第 1 版', cls: 'wait', s: '作废中 · 等现场停用', t: '09-24 10:40' }, { v: '第 2 版', cls: '', s: '未导出', t: '—' }],
  pri: '现场已停用', sub: '更多 ···' }, '客户存货');
// F6 替代后
const k3 = v({ detVer: '通知单第 2 版', detSt: '闻喜库执行中', detWait: '· 等 闻喜库', detNext: '闻喜库按第 2 版执行',
  vers: [{ v: '第 1 版', cls: 'dead', s: '已作废 · 库管 李建军 电话通知现场 10:52', t: '09-24 10:40' }, { v: '第 2 版', cls: 'live', s: '当前有效 · 核验码 7Q3K', t: '09-24 10:55' }],
  detRows: [{ spec: 'Φ12×12', txt: '30 件 · 9.474 吨' }], detW: '9.474', detCars: '1 车 · 晋L·70211', sub: '更多 ···' }, '客户存货');
module.exports = { title: 'F5 F6', intro: '<div class="x-intro"><h1>F5 客户存货分阶段改单撤单 ｜ F6 通知单版本、作废、替代</h1><p>Codex《完整操作逻辑与人为容错方案》§4.2、§4.3，审核意见八节。数据是示意。</p></div>',
  rows: [
    ['F5 客户 · 按阶段给出口', '未导出：申请改单 / 撤单 ｜ 已导出：申请变更 / 申请取消（撤单置灰）', 'a', [['custstockD#g1', '已提交未导出'], ['custstockD#g2', '已导出未作业']]],
    ['F5 库管 · 改单前后对照', '', 'b', [['custstockD#k1', '改单待核对']]],
    ['F6 通知单版本', '作废 → 现场确认停用 → 导出新版；新旧不并行', 'c', [['custstockD#k2', '待变更确认'], ['custstockD#k3', '第 2 版生效']]],
  ],
  a: { todo: 0, 'custstockD#g1': g1, 'custstockD#g2': g2 }, b: { todo: 0, 'custstockD#k1': k1 }, c: { todo: 0, 'custstockD#k2': k2, 'custstockD#k3': k3 } };
