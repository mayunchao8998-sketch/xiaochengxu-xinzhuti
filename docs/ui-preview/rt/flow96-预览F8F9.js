// 09-24 预览（设计）：F8 / F9 差异事项 diffCase。假数据。
const base = { view: 'det', idTitle: '差异 CY-0924-01', idSub: '原单 KC-CK0924-02 · 晋测·65338 · Φ12×12', ver: 0,
  st: '', stTone: '', st2: '', ban: '', ban2: '', banTone: '', banGo: '', rows: [], rowsTitle: '现场记录', vers: [], cmp: null, cars: [], alloc: [], alloc2: [], steps: [], logs: [],
  pin: '', pinLeft: '', pinTone: '', more: '', moreList: [], stop: false, note: '', ways: [], wayFld: null, bal: [], whyChips: [] };
const d = (nav, o) => ({ nav, back: true, scroll: 0, data: Object.assign({}, base, o || {}) });
const S = (arr) => ['发现', '暂停', '证据', '指派', '决定', '复核', '关闭'].map((t, i) => ({ t, s: arr[i] || '' }));
const src = [{ k: '闻喜库实点', v: '36 件 · 12.000 吨' }, { k: '库管确认', v: '36 件 · 12.000 吨' }, { k: '客户说', v: '34 件', tone: 'amber' }, { k: '冻结', v: '2 件' }];
const logs1 = [{ t: '客户报差异：少 2 件', w: '客户 · 09-24 11:02' }, { t: '已知会领导', w: '系统 · 09-24 11:05' }, { t: '接手', w: '仓储部 · 李建军 · 09-24 11:20' }, { t: '补证据：车尾照片 2 张', w: '仓储部 · 李建军 · 09-24 11:34' }];
const cfg = { title: '09-24 预览 F8 / F9', rows: [] };
cfg.k = { todo: 0 };
const fr = [];
const add = (k, v, c) => { cfg.k[k] = v; fr.push([k, c]); };
add('mockD#x1', { nav: '差异事项', back: true, scroll: 0, data: Object.assign({}, base, { view: 'dclist', segs: [{ t: '待我处理', on: true }, { t: '处理中' }, { t: '已关闭' }],
  cases: [{ no: 'CY-0924-01', st: '待你决定', tone: '', src: '原单 KC-CK0924-02 · 晋测·65338 · 测试甲建设', diff: 'Φ12×12 少 2 件', who: '客户报' },
          { no: 'CY-0924-03', st: '超 24 小时', tone: 'red', src: '原单 KC-RK0923-05 · 晋测·B1180 · 测试乙路桥', diff: 'Φ20×12 多 1 件', who: '闻喜库报' },
          { no: 'CY-0923-07', st: '待你复核', tone: '', src: '原单 KC-CK0922-01 · 晋测·65338 · 测试甲建设', diff: 'Φ12×12 批次余 −0.600', who: '系统' }] }) }, '差异列表 · 按待我处理 / 处理中 / 已关闭');
add('mockD#x2', d('差异事项', { st: '处理中 · 等 仓储部 · 李建军', steps: S(['done', 'done', 'done', 'done', 'now']), rows: src, logs: logs1, pinLeft: '更多 ···', pin: '处置' }), '一件差异的详情');
add('mockD#x3', d('差异事项', { st: '处理中 · 等 仓储部 · 李建军', steps: S(['done', 'done', 'done', 'done', 'now']), rows: src, logs: logs1, pin: '处置', more: 'dispose',
  ways: [{ t: '认可' }, { t: '补发', on: true }, { t: '退库' }, { t: '调整' }], wayFld: { k: '补发', v: 'Φ12×12 2 件 · 开关联出库单' }, note: '车尾照片可见少装两件，客户说的对' }), '处置半屏 · 选方式写原因');
add('mockD#x4', Object.assign(d('差异事项', { st: '已关闭', stTone: 'ok', steps: S(['done', 'done', 'done', 'done', 'done', 'done', 'done']), rows: [{ k: '闻喜库实点', v: '36 件 · 12.000 吨' }, { k: '库管确认', v: '36 件 · 12.000 吨' }, { k: '客户说', v: '34 件', tone: 'amber' }, { k: '处置', v: '补发 2 件 · KC-CK0925-01' }],
  logs: [logs1[0]].concat([{ t: '决定：补发 2 件（关联出库单 KC-CK0925-01）', w: '仓储部 · 李建军 · 09-24 14:10' }, { t: '复核通过', w: '仓储部 · 王芳 · 09-24 15:02' }, { t: '关闭', w: '系统 · 09-24 15:02' }]) }), { scroll: 0 }), '关闭以后');
add('mockD#x5', d('我的存货', { idSub: '原单 KC-CK0924-02 · 晋测·65338 · Φ12×12', st: '处理中 · 等 库管', steps: S(['done', 'done', 'done', 'done', 'now']), rows: [{ k: '你报的', v: '34 件', tone: 'amber' }, { k: '冻结', v: '2 件' }],
  logs: [{ t: '报差异：少 2 件', w: '你 · 09-24 11:02' }, { t: '接手', w: '库管 · 09-24 11:20' }] }), '客户 · 只见岗位');
add('mockD#x6', d('差异事项', { lo: true, st: '处理中 · 等 仓储部 · 李建军', steps: S(['done', 'done', 'done', 'done', 'now']), rows: src, logs: logs1, pinLeft: '更多 ···', pin: '处置' }), '降级帧');
cfg.rows.push(['F8F9', '', 'k', fr]);
module.exports = cfg;
