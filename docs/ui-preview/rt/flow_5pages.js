// 改动最集中的五页·populated（2026-09-19，给用户手机上翻）：装订/问AI/闻喜库/详情/新建计划
const base = { gx: 0, gy: 0 };
const EMPTY = { loading: false, ready: true, error: '', list: [], rows: [], plans: [], items: [], orders: [], specs: [], recent: [], groups: [], done: [], pending: [], msgs: [], roles: [], settledList: [], todoItems: [], logs: [], stat: null, canUse: true, canWrite: true, on: true };
const LONG = '这是一段特意写得很长的自由文本用来验证折行保护车尾照片当天下大雨拍得一片模糊看不清车牌所以库管要求改天补拍并把整车规格数量核对清楚';
const x = {};
x['binder'] = { nav: 'binder', data: Object.assign({}, base, EMPTY, {
  canUse: true, canMark: true, ym: '2026-09', ymText: '2026 年 9 月', thisMonth: '2026-09', quick: 'this', busy: '', marking: '',
  stat: { ym: '2026-09', n: 12,
    out: { n: 12, ok: 10, missStamp: 1, missPhoto: 1, miss: 2, marked: false, markedCount: 0, hasNew: false },
    pickup: { n: 12, ok: 9, miss: 3, marked: true, markedBy: '库管张彦军', markedCount: 10, hasNew: true } } }) };
x['aiask'] = { nav: 'aiask', data: Object.assign({}, base, EMPTY, {
  typing: false, usedUp: false, input: '', leftCalls: 20,
  msgs: [
    { role: 'user', text: 'Φ16×9000 客户报 3200 自提，赔还是赚' },
    { role: 'ai', text: 'Φ16×9000 保本价 3011 元/吨（均价 3000 ＋ 库龄成本 11，压库 25 天×0.45）。按报价 3200：自提每吨赚 189 元。', card: { title: '保本价', tag: 'AI 研判', date: '9 月 19 日 10:00 生成' } }
  ] }) };
x['wxtask'] = { nav: 'wxtask', data: Object.assign({}, base, EMPTY, {
  loading: false, error: '', tab: 'pending',
  list: [{ _id: 't1', code: 'SJTH-202609-001', party: '山西立昂钢铁有限公司', date: '2026-09-19', doneCount: 2, truckCount: 2, locked: true,
    trucks: [
      { truck: '晋M12345', done: true, retake: { status: 'refused', note: LONG } },
      { truck: '晋M67890', done: true } ] }] }) };
x['detail'] = { nav: 'detail', data: Object.assign({}, base, EMPTY, {
  ready: true, o: { code: 'SJTH-202609-001', mode: 'out', party: '山西立昂钢铁有限公司', voided: false,
    items: [{ spec: 'Φ16×9000', weight: 30, pieces: 12 }], totalWeight: 30 },
  pendingReq: { byName: '李杰', typeText: '修改吨数', reason: LONG, mine: false },
  editInfo: { count: 2, last: LONG }, stateLine: '已改 2 次',
  edits: [{ by: '李杰', approvedBy: '杨晓锋', reason: LONG }], editsShown: [{ by: '李杰', approvedBy: '杨晓锋', reason: LONG, reqId: 'e1' }], editsMore: 0, editsOpen: true,
  alertsShown: ['实发 31 吨，超过单车上限 40 吨'], actualAlerts: ['x'], doctype: 'out' }) };
x['plan'] = { nav: 'plan', data: Object.assign({}, base, EMPTY, {
  ready: true, mode: 'single', isStaff: true, isSalesRole: true, editMode: 'edit', planType: 'out',
  customerName: '', custList: [], projectName: '', addrRegion: [], addrDetail: '',
  salesManager: '', salesNames: ['王建国', '李长庆', '张宏伟', '赵国栋', '钱文华'], salesIdx: -1,
  mruMgr: ['王建国（华北大区）', '李长庆（晋南片区）', '张宏伟经理', '赵国栋业务', '钱文华'],
  carCount: 1, cars: [{ index: 0, rows: [] }], lockMode: false, drvList: [], rows: [], channel: 'external', payMode: 'prepay' }) };
module.exports = {
  title: '改动最集中五页（populated）',
  intro: '<div class="x-intro"><h1>改动最集中五页</h1><p>装订清单（两本）· 问 AI（保本价卡）· 闻喜库提货任务（重传原因折行）· 单据详情（待审+改动记录+实发告警）· 新建计划（业务经理候选）。结构预览，好不好看以真机为准。</p></div>',
  rows: [['装订清单', 'populated', 'x', [['binder', '两本']]], ['问 AI', 'populated', 'x', [['aiask', '保本价卡']]],
    ['闻喜库提货任务', 'populated', 'x', [['wxtask', '重传原因折行']]], ['单据详情', 'populated', 'x', [['detail', '待审+改动+告警']]],
    ['新建计划', 'populated', 'x', [['plan', '业务经理候选']]]],
  x,
};
