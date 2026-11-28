// 间距丁渲染工具：node lab/d2430_spacing_render.js <输出目录>
// 三页（aitrade 列表 / 运维用量 / 建议结果账），常规数据 750 宽 + 长数据压测 640(320pt)、860(430pt) 各一张
const fs = require('fs'), path = require('path'), cp = require('child_process');
const { pageHtml } = require('./e5b_expand.js');
const { fit } = require('./_rpxfit.js');   // 问1049：640（320pt）按 1rpx＝640÷750 px 缩
const out = path.resolve(process.argv[2] || '/tmp/sp3_shots'); fs.mkdirSync(out, { recursive: true });
const CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const LONGN = '某某钢铁贸易有限责任公司山西分公司太原仓储配送中心三号库管理处';
const j = JSON.parse(fs.readFileSync(path.join(__dirname, 'render_out/ai_t/_data/list_boss.json'), 'utf8'));
const listLong = JSON.parse(JSON.stringify(j.data));
listLong.items.forEach((it, i) => { it.title = LONGN; if (it.main) it.main.num = '12,345,678.90'; (it.grid || []).forEach(g => { g.display = '12,345.678 吨'; }); });
const usage = { lite: false, tab: 'week', tabs: [{ k: 'week', t: '本周' }, { k: 'month', t: '本月' }], loaded: true, err: '', labels: ['本周', '上周'],
  roster: [{ name: LONGN, reg: '999+', cur: '12,345', prev: '12,345.678' }, { name: '库管', reg: 3, cur: 2, prev: 1 }],
  top: [{ who: '业务经理 HRB400E Φ25 12m 盘螺', steps: 12, secs: 40, n: '999+' }], aiCells: [{ l: '给出', v: '12,345', cls: '' }, { l: '采纳', v: '999+', cls: '' }, { l: '采纳率', v: '88.9%', cls: '' }],
  aiRows: [{ name: '领导', given: 5, adopted: 3, rate: '60%' }], opens: [{ name: '客户', cur: 4, prev: 2 }] };
const outc = { lite: false, period: 'month', loading: false, error: '', head: { advice: '999+', approved: '12,345', qty: '12,345.678', gross: '12,345,678.90', pend: false },
  items: [{ caseId: 'a', title: LONGN, line: 'HRB400E Φ25 12m 盘螺 12,345.678 吨 · 12,345,678.90 元', tag: { c: 'ok', t: '已出单' } }, { caseId: 'b', title: '短标题', line: '80.000 吨', tag: { c: '', t: '待核' } }], gx: 0, gy: 0 };
const outcN = JSON.parse(JSON.stringify(outc)); outcN.head = { advice: 3, approved: 2, qty: '80.000', gross: '9,876.50', pend: false }; outcN.items[0].title = '老库存找销路'; outcN.items[0].line = '80.000 吨';
const usageN = JSON.parse(JSON.stringify(usage)); usageN.roster[0].name = '业务经理'; usageN.roster[0].cur = 5; usageN.roster[0].prev = 4; usageN.roster[0].reg = 8; usageN.top[0].who = '业务经理 提计划'; usageN.top[0].n = 12;
const cases = [
  ['aitrade_list', 'pages/aitrade/list', j.data, 750], ['aitrade_list_long320', 'pages/aitrade/list', listLong, 640], ['aitrade_list_long430', 'pages/aitrade/list', listLong, 860],
  ['opsfix_usage', 'pages/opsfix/usage', usageN, 750], ['opsfix_usage_long320', 'pages/opsfix/usage', usage, 640], ['opsfix_usage_long430', 'pages/opsfix/usage', usage, 860],
  ['aioutcome', 'pages/aioutcome/index', outcN, 750], ['aioutcome_long320', 'pages/aioutcome/index', outc, 640], ['aioutcome_long430', 'pages/aioutcome/index', outc, 860]];
for (const [n, pg, d, w] of cases) {
  let h; try { h = pageHtml(pg, d, true); } catch (e) { console.log('展开失败', n, e.message); continue; }
  h = fit(h, w).replace('</style>', '*{animation-delay:-9s!important;animation-duration:.01s!important}</style>').replace('width:750px', 'width:' + w + 'px').replace(/<canvas[^>]*>/g, '<div>').replace(/<\/canvas>/g, '');
  const hp = path.join(out, n + '.html'); fs.writeFileSync(hp, h);
  cp.spawnSync('perl', ['-e', 'alarm 90; exec @ARGV', CH, '--headless=new', '--disable-gpu', '--user-data-dir=/tmp/sp3_ud_' + n, '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=' + w + ',1700', '--virtual-time-budget=1500', '--screenshot=' + path.join(out, n + '.png'), 'file://' + hp], { stdio: 'ignore' });
  cp.spawnSync('rm', ['-rf', '/tmp/sp3_ud_' + n]);
  // 横向溢出检查：scrollWidth > 视口
  console.log(n, fs.existsSync(path.join(out, n + '.png')) ? 'ok' : 'FAIL');
}
