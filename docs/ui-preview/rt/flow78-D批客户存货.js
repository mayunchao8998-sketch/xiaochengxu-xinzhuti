// D 批（Codex《客户存货功能框架》）：当前 ｜ 定稿。依赖镜像 custstock（现状）、custstockD（定稿）。设计 2026-09-23。
const J = (o) => Object.assign({ statusText: '', coLabel: '运城中铁建设有限公司', dirText: '入库', truck: '晋M·C0916', totalWeight: '32.000', zone: '', waitText: '', nextNode: '', canReview: false, canExport: false, canConfirm: false, status: '' }, o);
const curJobs = [
  J({ code: 'KC-RK0923-01', statusText: '待领导审批', status: 'pending_approval', waitText: '等 领导', nextNode: '领导审批', canReview: true }),
  J({ code: 'KC-RK0922-03', statusText: '待库管导出通知单', status: 'keeper_export', truck: '晋M·A3721', totalWeight: '28.400', waitText: '等 库管', nextNode: '库管导出通知单', canExport: true }),
  J({ code: 'KC-CK0922-01', statusText: '待库管确认', status: 'keeper_confirm', dirText: '出库', truck: '晋L·65338', totalWeight: '12.000', waitText: '等 库管', nextNode: '库管确认', canConfirm: true, zone: 'A-02' }),
];
const base = { role: 'guest', loading: false, jobs: curJobs, balance: [{ spec: 'Φ12×12', weight: '64.200', pieces: 204 }, { spec: 'Φ20×12', weight: '31.800', pieces: 80 }],
  direction: 'in', truck: '晋M·C0916', driver: '李建军', driverPhone: '13835912207', rows: [{ spec: 'Φ12×12', pieces: '96', weight: '30.100' }], saving: false, redoOf: '', redoCode: '', truckHint: null };
const actsOf = (role) => curJobs.map(j => Object.assign({}, j, { canReview: role === 'boss' && j.canReview, canExport: role === 'keeper' && j.canExport, canConfirm: role === 'keeper' && j.canConfirm }));
const cur = (role, over) => ({ nav: role === 'guest' ? '我的存货' : '客户存货', back: true, scroll: 0, data: Object.assign({}, base, { role, jobs: actsOf(role) }, over || {}) });

const D = { company: '运城中铁建设有限公司',
  sum: { book: '96.000', avail: '84.000', inW: '32.000', inN: 1, outW: '12.000', outN: 1 },
  bal: [{ spec: 'Φ12×12', book: '64.200', avail: '52.200', batches: 2, lock: true }, { spec: 'Φ20×12', book: '31.800', avail: '31.800', batches: 1 }],
  jobs: [{ dir: '入库', code: 'KC-RK0923-01', st: '待领导审批', dot: '', cars: '2 车 · 晋M·C0916、晋M·A3721 · 60.400 吨', prog: '0 / 2 车已入库' },
         { dir: '出库', code: 'KC-CK0922-01', st: '闻喜库执行中', dot: '', cars: '1 车 · 晋L·65338 · Φ12×12 12.000 吨', prog: '' }] };
const dv = (view, over, nav) => ({ nav: nav || '我的存货', back: true, scroll: 0, data: Object.assign({ view }, D, over || {}) });
const car = (truck, driver, rows) => ({ truck, driver, phone: '138****2207', rows });
const applyIn = dv('apply', { dir: 'in', planTime: '09-24 上午', note: '', totalW: '60.400',
  cars: [car('晋M·C0916', '李建军', [{ spec: 'Φ12×12', pieces: 96, weight: '30.100' }]), car('晋M·A3721', '王有福', [{ spec: 'Φ20×12', pieces: 76, weight: '30.300' }])] }, '申请入库');
const applyOut = dv('apply', { dir: 'out', planTime: '09-25 下午', note: '项目现场急用', totalW: '12.000', picker: true,
  cars: [car('晋L·65338', '赵敏', [{ spec: 'Φ12×12', pieces: 38, weight: '12.000', avail: '52.200 吨' }])] }, '申请出库');
const K = (t, n, act, on) => ({ t, n, act, on });
const keeper = dv('keeper', { kin: [K('待导出通知单', 1, true, true), K('闻喜库核实中', 2), K('待确认入库', 1, true)], kout: [K('待导出提货单', 0), K('闻喜库执行中', 1), K('待确认出库', 1, true)], excN: 0,
  kTitle: '入库 · 待导出通知单', kjobs: [{ co: '运城中铁建设有限公司', code: 'KC-RK0922-03', cars: '2 车 · 晋M·A3721、晋M·C0916 · 60.400 吨', slot: '建议货位 A-02（该客户已有货位）', btn: '导出入库通知单' }] }, '客户存货');
const boss = dv('boss', { bjobs: [{ co: '运城中铁建设有限公司', code: 'KC-RK0923-01', goods: 'Φ12×12 30.100 吨 · Φ20×12 30.300 吨', cars: '2 车 · 晋M·C0916、晋M·A3721 · 计划 09-24 上午',
  store: '在库 96.000 吨 · 货位 A-02、A-03 · 客户存货区剩余约 180 吨', hist: '近 3 个月入库 4 次、出库 6 次，无异常' }] }, '客户存货');
const confirm = dv('confirm', { truck: '晋M·C0916', co: '运城中铁建设', code: 'KC-RK0922-03-1',
  crows: [{ spec: 'Φ12×12', plan: '96 件', act: '94 件', w: '29.473', diff: true }], batch: 'KC-RK0922-03-1（自动）', slot: 'A-02', plateCheck: '与车头照一致 ✓', hasDiff: true, diffText: '−2 件',
  reasons: [{ t: '现场点数为准' }, { t: '装车少装', on: true }, { t: '计划填错' }, { t: '其他' }], why: '司机说出厂少装 2 件，磅单一致' }, '客户存货');

module.exports = {
  title: 'D 批 客户存货',
  intro: '<div class="x-intro"><h1>D 批 · 客户存货按 Codex《客户存货功能框架》补齐：当前 ｜ 定稿</h1><p>D1 批次 + 货位、D2 多车拆任务、D3 现场差异、D4 库管工作台、D7 客户页、D9 领导审批。闻喜库页面不动（D10 待用户定）。数据是示意。</p></div>',
  rows: [
    ['D7 客户 · 我的存货', '当前：可用存货 + 表单 + 进度混在一页 ｜ 定稿：账面 / 可用分开、入库中 / 待出库汇总、按规格看批次、台账流水', 'a', [['custstock', '当前'], ['custstockD', '定稿']]],
    ['D2 + D7 客户 · 申请（多车、计划时间、备注、出库从余额选）', '', 'b', [['custstockD#i', '申请入库（2 车）'], ['custstockD#o', '申请出库（从余额选）']]],
    ['D4 库管 · 客户存货工作台', '当前：一条长列表 ｜ 定稿：7 类入口、红点只挂轮到库管的', 'c', [['custstock#k', '当前'], ['custstockD#k', '定稿']]],
    ['D9 领导 · 只列入库审批', '当前：入库出库全列 ｜ 定稿：只列待他审批的入库，卡上带存放信息和客户历史', 'd', [['custstock#b', '当前'], ['custstockD#b', '定稿']]],
    ['D1 + D3 库管 · 确认入库（按车）', '批次自动生成、货位确认、车牌核对、件数差异必须选原因', 'e', [['custstockD#c', '定稿']]],
  ],
  a: { todo: 0, custstock: cur('guest'), custstockD: dv('guest') },
  b: { todo: 0, 'custstockD#i': applyIn, 'custstockD#o': applyOut },
  c: { todo: 0, 'custstock#k': cur('keeper'), 'custstockD#k': keeper },
  d: { todo: 0, 'custstock#b': cur('boss'), 'custstockD#b': boss },
  e: { todo: 0, 'custstockD#c': confirm },
};
