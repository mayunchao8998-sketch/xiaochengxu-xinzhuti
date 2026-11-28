// d966 · 2026-10-05 甲-2 D09：各岗首屏「今天要处理」+ settle 跨岗一致
// 定稿 docs/设计/五页预览-20261005/各岗首屏化.png、settle跨岗一致.png；库管不归本件（ROLE_TABS、utils/role.js 不动）
// 格子按该岗 qTodo mine 实际有的项（n>0）画，有几项画几格；格名照说明.md 对照表缩写；没取到待办不画卡
const path = require('path'), fs = require('fs'), cp = require('child_process');
const { mkPage } = require('./mpload');
const ROOT = path.join(__dirname, '..');
const TC = require('../miniprogram/utils/todaycard.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(res => setTimeout(res, 40));
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const API = rd('cloudfunctions/api/index.js');
const T = (label, go, n, x) => Object.assign({ label: label, go: go, n: n, items: [] }, x || {});

// 各岗 qTodo mine（标签原文照服务端）
const MINE = {
  boss: [T('需用计划等我审批', 'planapprove', 2), T('改单申请等我审批', 'approve', 1), T('临时接管的单，等你转派', 'approve', 1), T('有人注册等我通过', 'approve', 0)],
  sales: [T('出库单已核定实发，销售结算单还没开', 'planexport', 4), T('客户提了计划，等你审核', 'plan', 1), T('锁货待提，出提货单前补齐司机', 'planexport', 2),
    T('计划已批准，等你补司机车牌', 'planexport', 0), T('已结算，销项发票还没开', 'saleinvoice', 3)],
  purchase: [T('采购单还没跟建龙对结算', 'settle', 5, { dateFrom: '2026-09-01', dateTo: '2026-09-30' }), T('已结算，进项发票还没核销', 'invoice', 2)],
  admin: []
};
let ROLE = 'boss', FAIL = false;
const navs = [];
global.wx.navigateTo = o => navs.push(o.url); global.wx.switchTab = o => navs.push(o.url);
const handlers = {
  call: async (action, data) => {
    if (action === 'qTodo') { if (FAIL) throw new Error('网络'); return { mine: MINE[ROLE] }; }
    if (action === 'qPlans') return (data && data.status === 'pending') ? [{ _id: 'p1', schemeCode: 'FAKE-TZ-1', customerName: 'FAKE_客户甲', createTime: '2026-10-05T01:00:00Z', delivery: 'self', freight: 0, totalWeight: 33,
      rows: [{ cat: '螺纹钢', spec: 'Φ12×9000', grade: 'HRB400E', weight: 33, quotePrice: 3160 }] }] : [];
    if (action === 'qPrices' || action === 'qOrders') return [];
    return {};
  },
  modal() {}, alert() {}
};
const cellsTxt = pg => (pg.data.todayCells || []).map(c => c.label + c.n).join(' / ');

(async () => {
  console.log('\n【d966】甲-2 D09 各岗首屏「今天要处理」');

  console.log('\n① 原文标签都在服务端（格名对照表不漂）');
  const miss = Object.keys(TC.SHORT).filter(l => API.indexOf("'" + l + "'") < 0 && API.indexOf('"' + l + '"') < 0 && API.indexOf(l) < 0);
  ok(miss.length === 0, '对照表 ' + Object.keys(TC.SHORT).length + ' 条原文标签全在 cloudfunctions/api（缺：' + miss.join('、') + '）');

  console.log('\n② 领导审批页');
  ROLE = 'boss'; global.wx.setStorageSync('user_role', 'boss');
  const pa = mkPage('pages/planapprove/logic.js', handlers);
  await new Promise(r => pa.load(r)); pa.loadToday(); await flush();
  ok(pa.data.todayOk && cellsTxt(pa).split(' / ').length === 2 && cellsTxt(pa).split(' / ').sort().join('|') === ['需用计划2', '单据申请1'].sort().join('|'), '只画 n>0 的：需用计划 2、单据申请 1；临时接管不进、注册 0 不画（' + cellsTxt(pa) + '）');
  ok(pa.data.todayRow && pa.data.todayRow.title === 'FAKE-TZ-1 FAKE_客户甲' && pa.data.todayRow.tag === '待批' && /合计 .* 吨/.test(pa.data.todayRow.sub), '一行：待批第一张（' + JSON.stringify(pa.data.todayRow) + '）');
  // 2026-10-25 问112-L01：审批页顶部格改为 topCells（待批／异常／正常／撤回申请＋其余待办格），点格下标按 topCells 取「单据申请」那一格，断言（必须跳审批页）不变
  navs.length = 0; pa.onTodayCell({ detail: { i: pa.data.topCells.findIndex(c => /单据申请/.test(c.label)) } });
  ok(pa.data.topCells.some(c => /单据申请/.test(c.label)) && navs[0] === '/pages/approve/index', '点「单据申请」去审批页（' + navs.join() + '）');

  console.log('\n③ 业务经理计划页');
  ROLE = 'sales'; global.wx.setStorageSync('user_role', 'sales');
  const sp = mkPage('pages/salesplan/index.js', handlers);
  sp.loadToday(); await flush();
  ok(sp.data.todayOk && cellsTxt(sp) === '客户计划待审核1 / 锁货待补司机2', '只取计划这三项、按原文顺序、0 的不画、结算发票两项不进（' + cellsTxt(sp) + '）');

  console.log('\n④ settle 跨岗一致：同一张卡、同一套格名');
  const st = mkPage('pages/settle/index.js', handlers);
  ROLE = 'purchase'; st.loadTodo(); await flush();
  ok(cellsTxt(st) === '采购单待对结算5', '物采：采购单待对结算 5（进项发票不在 settle 原口径里）（' + cellsTxt(st) + '）');
  ROLE = 'sales'; st.loadTodo(); await flush();
  ok(cellsTxt(st) === '待开结算单4 / 锁货待补司机2 / 待开销项票3', '业务经理：settle 原三种去向，格名同计划页（' + cellsTxt(st) + '）');
  ROLE = 'admin'; st.loadTodo(); await flush();
  ok(st.data.todayOk && st.data.todayCells.length === 0, '运维没有：卡照画，写「没有」');
  const st2 = mkPage('pages/settle/index.js', handlers);
  FAIL = true; st2.loadTodo(); await flush(); FAIL = false;
  ok(!st2.data.todayOk, '待办没取到：不画卡（不冒充「没有」）');
  const ds = TC.dsOf(TC.cellsOf('settle', MINE.purchase)[0]);
  ok(ds.go === 'settle' && ds.from === '2026-09-01' && ds.to === '2026-09-30' && ds.n === 5, '点格带原待办同一套 dataset（go / items / n / from / to）');

  console.log('\n⑤ 模板');
  const SW = rd('miniprogram/pages/settle/index.wxml'), CW = rd('miniprogram/components/todaycard/index.wxml');
  ok(!/>等我办的</.test(SW) && !/暂无待办结算事项/.test(SW) && /<todaycard wx:if="\{\{todayOk\}\}" cells="\{\{todayCells\}\}"/.test(SW), 'settle：「等我办的」列表和空态图换成「今天要处理」卡');
  (() => { const sh = rd('miniprogram/pages/planapprove/index.wxml'), cm = rd('miniprogram/components/pg-approve/index.wxml');
    ok(!/<todaycard/.test(sh) && /<pg-approve /.test(sh) && /<todaycard wx:if="\{\{todayOk\}\}"[^>]*row="\{\{todayRow\}\}"/.test(cm) && /"todaycard": "\/components\/todaycard\/index"/.test(rd('miniprogram/components/pg-approve/index.json')), 'planapprove（壳化后在 components/pg-approve）：挂了卡并登记');
  })();
  ['salesplan'].forEach(p => ok(/<todaycard wx:if="\{\{todayOk\}\}"[^>]*row="\{\{todayRow\}\}"/.test(rd('miniprogram/pages/' + p + '/index.wxml')) && /"todaycard": "\/components\/todaycard\/index"/.test(rd('miniprogram/pages/' + p + '/index.json')), p + '：挂了卡'));
  ok(/今天要处理/.test(CW) && /没有/.test(CW) && !/class="[^"]*(hint|tip)/.test(CW), '卡：标题「今天要处理」、空写「没有」，无说明灰字');

  console.log('\n⑥ 冻结项零差异（ROLE_TABS、utils/role.js、库管首屏；比本件起点 3600080，之前代码会话的库管 5 收 4 不算本件）');
  // 2026-10-05 wint 终版合并（用户放行）：只判本件交付区间 3600080..TIP（wjia 交付止于 34fb61e），之后别的克隆的改动不算本件；当前文件冻结由 d869 判。D966_TIP 可换（反证用）
  const TIP = process.env.D966_TIP || '34fb61e';
  const d = cp.execSync('git diff 3600080 ' + TIP + ' --stat -- miniprogram/utils/role.js', { cwd: ROOT }).toString().trim();
  const pgs = cp.execSync('git diff 3600080 ' + TIP + ' --name-only -- miniprogram/pages; git ls-files -o --exclude-standard -- miniprogram/pages', { cwd: ROOT, shell: '/bin/bash' }).toString().trim().split('\n').filter(Boolean)
    .map(f => f.split('/')[2]).filter((x, i, a) => a.indexOf(x) === i);
  ok(pgs.every(x => ['detail', 'settle', 'salesplan', 'planapprove'].indexOf(x) >= 0), '本件只动 detail / settle / salesplan / planapprove 四页（库管、看板、闻喜库页都没碰）（' + pgs.join(' ') + '）');
  const rt = cp.execSync('git diff 3600080 ' + TIP + ' -- miniprogram | grep -c "ROLE_TABS" || true', { cwd: ROOT, shell: '/bin/bash' }).toString().trim();
  ok(d === '' && rt === '0', 'utils/role.js 零差异，diff 里没碰 ROLE_TABS（' + (d || '空') + '，ROLE_TABS 行 ' + rt + '）');

  console.log(bad ? ('\n❌ d966 有 ' + bad + ' 处不对') : '\n✅ d966 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
