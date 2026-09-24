// 第九项：36 页 × 四态（空 / 加载中 / 失败 / 无权限）——2026-09-18 备好骨架，等 121 条 + 自主修改整套落地后跑终版。
//   cd docs/ui-preview/rt && node render2.js ../20260919-36页四态.html ./flow19.js
// 加载/失败两态照 flow9.js；空态给通用空数组 + 每页 READY 门控；无权限只有页内有该态的 4 页（其余走 guardPage 直接跳走，没有屏可渲）。
// 空态插画 <emptydraw> 渲染器画成「虚线圆 + 文案」占位（描线是 js 拼的画不了），能验文案和位置，验不了描线本身。
const PAGES = ['stock','list','add','detail','mine','customer','myplan','plan','planexport','planapprove','salesplan','wxtask','approve','settle','climit','sfc','binder','inventory','prices','profit','report','millstock','import','outimport','request','saleinvoice','invoice','lookup','dayin','market','register','aistats','aiask','agreement','browse'];
const ERR = '没加载出来，点此重试';
const base = { gx: 0, gy: 0 };
const EMPTY = { loading: false, ready: true, error: '', list: [], rows: [], plans: [], items: [], orders: [], specs: [], recent: [], groups: [], done: [], pending: [], msgs: [], roles: [], settledList: [], todoItems: [], logs: [], stat: null, canUse: true, canWrite: true, on: true };
// 各页自己的门控字段：不给这些，页面连壳都不画。给了之后仍然空的，才是「没有空态」的真发现。
const READY = {
  detail:      { ready: true, o: { code: '', mode: 'out' } },
  planexport:  { ready: true, loaded: true, isSales: false, lockedList: [] },
  planapprove: { ready: true },
  settle:      { isPurchase: true, isSales: false, pre: null, saleTodo: [] },
  outimport:   { step: 'pick', channel: 'internal', trucks: [] },
  request:     { ready: true, type: 'edit', f: {}, o: {}, isIn: false, sealedOnly: false, reason: '' },
  saleinvoice: { step: 'pick', canWrite: true, cur: {} },
  dayin:       { ready: true },
  climit:      { usageLoading: false },
};
const NOPERM = { binder: { canUse: false }, sfc: { canUse: false }, saleinvoice: { canWrite: false, step: 'pick', orders: [] }, invoice: { canWrite: false } };

const x = { todo: 0 };
const rows = [];
for (const p of PAGES) {
  const grp = [];
  const rd = READY[p] || {};
  x[p + '#0'] = { nav: p, data: Object.assign({}, base, EMPTY, rd) };                       grp.push([p + '#0', '空']);
  // 空数组要给全，不然 list.length 这类表达式碰到 undefined 连 loader 都不画
  x[p + '#l'] = { nav: p, data: Object.assign({}, base, EMPTY, rd, { loading: true, ready: false }) };   grp.push([p + '#l', '加载中']);
  x[p + '#e'] = { nav: p, data: Object.assign({}, base, EMPTY, rd, { error: ERR, loadErr: ERR, stockErr: ERR }) }; grp.push([p + '#e', '失败']);
  if (NOPERM[p]) { x[p + '#n'] = { nav: p, data: Object.assign({}, base, EMPTY, rd, NOPERM[p]) }; grp.push([p + '#n', '无权限']); }
  rows.push([p, NOPERM[p] ? '四态' : '三态（无权限走 guardPage 跳走，无屏）', 'x', grp]);
}

// ── 解冻批新功能触发态（2026-09-19：让新功能被数据触发，验"该出现的出现了没有"）──
// binder：两本各自渲——出库单本未标记+有缺、提货单本已标记+标记后有新增
x['binder#out2'] = { nav: 'binder', data: Object.assign({}, base, EMPTY, {
  canUse: true, canMark: true, ym: '2026-09', ymText: '2026 年 9 月', thisMonth: '2026-09', quick: 'this',
  loading: false, busy: '', marking: '', err: '',
  stat: { ym: '2026-09', n: 12,
    out: { n: 12, ok: 10, missStamp: 1, missPhoto: 1, miss: 2, marked: false, markedCount: 0, hasNew: false },
    pickup: { n: 12, ok: 9, miss: 3, marked: true, markedBy: '库管张彦军', markedCount: 10, hasNew: true } } }) };
// stale：三页各给一条昨天生成的 AI 批量，验「（非今日）」渲出来
x['prices#stale'] = { nav: 'prices', data: Object.assign({}, base, EMPTY, {
  loading: false, canUse: true, canEdit: true,
  aiBand: { rows: [{ spec: 'Φ16×9000', mill: 3300, chg: 10, range: '3280–3320', n: 6 }], note: '震荡', gen: '9 月 18 日 06:00 生成', stale: true, n: 6 } }) };
x['report#stale'] = { nav: 'report', data: Object.assign({}, base, EMPTY, {
  loading: false, kind: 'week',
  ai: { text: '本周销售平稳，毛利率略升。', gen: '9 月 18 日 06:00 生成', stale: true, fundNote: '', alertNote: '' } }) };
x['profit#stale'] = { nav: 'profit', data: Object.assign({}, base, EMPTY, {
  loading: false, error: '', si: 1, deliver: false,
  aiAdv: { even: '3 245', range: '3 280–3 340', why: '参考近 5 笔同规格成交', gen: '9 月 18 日 06:00 生成', stale: true } }) };
// plan 候选：内部岗、编辑态、5 个历史业务经理（长名字），验 H16 候选循环渲出来并换行
x['plan#mgr'] = { nav: 'plan', data: Object.assign({}, base, EMPTY, {
  ready: true, mode: 'single', isStaff: true, isSalesRole: true, editMode: 'edit', planType: 'out',
  customerName: '', custList: [], projectName: '', addrRegion: [], addrDetail: '',
  salesManager: '', salesNames: ['王建国', '李长庆', '张宏伟', '赵国栋', '钱文华'], salesIdx: -1,
  mruMgr: ['王建国（华北大区）', '李长庆（晋南片区）', '张宏伟经理', '赵国栋业务', '钱文华'],
  carCount: 1, cars: [{ index: 0, rows: [] }], lockMode: false, drvList: [],
  rows: [], channel: 'external', payMode: 'prepay' }) };
rows.push(['解冻批新功能触发态', '数据触发（不是四态）', 'x', [
  ['binder#out2', '装订两本'], ['prices#stale', 'prices隔夜'], ['report#stale', 'report隔夜'],
  ['profit#stale', 'profit隔夜'], ['plan#mgr', 'plan候选'] ]]);


// ── 解冻批 wxss 触发态补全（2026-09-19：六处自由文本长文本 + 装订第三态 + 看板两 pill）──
const LONG = '这是一段特意写得很长的自由文本用来验证折行保护到底生不生效车尾照片因为当天下大雨拍出来一片模糊几乎看不清车牌号码所以库管要求司机改天补拍一张清楚的并且把整车货物的规格数量也一并核对清楚免得装订成册之后发现对不上还得重新翻单子那就太麻烦了';
// 装订第三态：出库单本 已标记且无新增（补齐 未标记/已标记有新增 那两态见 binder#out2）
x['binder#mk3'] = { nav: 'binder', data: Object.assign({}, base, EMPTY, {
  canUse: true, canMark: true, ym: '2026-08', ymText: '2026 年 8 月', thisMonth: '2026-09', quick: '', loading: false, busy: '', marking: '', err: '',
  stat: { ym: '2026-08', n: 15,
    out: { n: 15, ok: 15, missStamp: 0, missPhoto: 0, miss: 0, marked: true, markedBy: '库管张彦军', markedCount: 15, hasNew: false },
    pickup: { n: 15, ok: 15, miss: 0, marked: true, markedBy: '库管张彦军', markedCount: 15, hasNew: false } } }) };
// 看板两 pill：待补磅单 / 未结算
x['stock#pills'] = { nav: 'stock', data: Object.assign({}, base, EMPTY, {
  loading: false, ready: true, role: 'keeper', missCount: 3, pendCount: 5, unbilledCount: 0, isPur: false,
  rows: [], specs: [], groups: [] }) };
// wxtask 库管重传原因长文本（.wt-need，wxml:90 retake.status=refused）
x['wxtask#long'] = { nav: 'wxtask', data: Object.assign({}, base, EMPTY, {
  loading: false, error: '', tab: 'pending',
  list: [{ _id: 't1', code: 'SJTH-202609-001', party: '山西立昂钢铁有限公司', locked: true, doneCount: 1, truckCount: 1,
    trucks: [{ truck: '晋M12345', done: true, retake: { status: 'refused', note: LONG } }] }] }) };
// planexport 闻喜库申请重传 reason 长文本（.pending-req，planexport:181）
x['planexport#long'] = { nav: 'planexport', data: Object.assign({}, base, EMPTY, {
  loaded: true, ready: true, isSales: false, loading: false,
  lockedList: [{ _id: 'p1', code: 'JH-202609-001', customerName: '山西立昂钢铁有限公司', specs: 'Φ16×9000 30 吨', w: 30, days: 2, overdue: false,
    retakeReq: { truck: '晋M12345', reason: LONG } }] }) };
// detail 待审原因 + 改动记录理由 长文本（.pending-req / .edit-by）
x['detail#long'] = { nav: 'detail', data: Object.assign({}, base, EMPTY, {
  ready: true, o: { code: 'SJTH-202609-001', mode: 'out', party: '山西立昂', voided: false },
  pendingReq: { byName: '李杰', typeText: '修改吨数', reason: LONG, mine: false },
  editInfo: { count: 2, last: LONG }, stateLine: '已改 2 次',
  edits: [{ by: '李杰', approvedBy: '杨晓锋', reason: LONG }], editsShown: [{ by: '李杰', approvedBy: '杨晓锋', reason: LONG, reqId: 'e1' }], editsMore: 0, editsOpen: true,
  alertsShown: [], actualAlerts: [] }) };
// approve 改单原因长文本（.reason）
x['approve#long'] = { nav: 'approve', data: Object.assign({}, base, EMPTY, {
  ready: true, tab: 'todo', boss: true,
  reqs: [{ _id: 'r1', orderId: 'o1', typeText: '修改吨数', modeText: '出库', code: 'SJTH-202609-001',
    isVoid: false, diffs: [{ label: '吨数', from: '30', to: '28', money: false }], reason: LONG, byName: '李杰', t: '09-19 10:00' }] }) };
// register 注册驳回原因长文本（.rejv）
x['register#long'] = { nav: 'register', data: Object.assign({}, base, EMPTY, {
  loading: false, editMode: false,
  me: { status: 'rejected', name: '张三', position: '业务经理', rejectNote: LONG } }) };
rows.push(['解冻批 wxss 触发态', '数据触发（折行/装订/看板）', 'x', [
  ['binder#mk3', '装订已标记无新增'], ['stock#pills', '看板两pill'], ['wxtask#long', '重传原因长'],
  ['planexport#long', '待审原因长'], ['detail#long', '详情待审+改动理由长'], ['approve#long', '改单原因长'], ['register#long', '驳回原因长'] ]]);

module.exports = {
  title: '36 页 × 四态（终版出图）',
  intro: '<div class="x-intro"><h1>36 页 × 四态</h1><p>空 / 加载中 / 失败 / 无权限。welcome 全屏开屏不适用四态，未列。画不准的（welcome 塔、tabBar 独立层）不在此列，见未覆盖清单甲类。</p></div>',
  rows, x,
};
