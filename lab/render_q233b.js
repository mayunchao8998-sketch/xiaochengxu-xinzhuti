// 问233 同类扫：aitrade/list、opsfix 的 merge／health／usage 数格灌长数（≥9 位带千分位）走 pageHtml 真渲染。用法：node lab/render_q233b.js 输出目录
const path = require('path'), fs = require('fs'), cp = require('child_process');
const { pageHtml } = require('./e5b_expand');
const OUT = process.argv[2] || '/tmp/q233b_r'; fs.mkdirSync(OUT, { recursive: true });
const L = ['3,123,456,789', '1,234,567,890', '987,654,321.00', '2,345,678,901'];
const Y = ['3,123,456.789', '1,234,567,890.12', '987,654,321.00', '2,345,678,901.00'];   // 吨 3 位、元 2 位千分位，同线上格式
const F = {};
for (const lite of [false, true]) {
  const s = lite ? '-lite' : '';
  F['list' + s] = { route: 'pages/aitrade/list', d: { lite, role: 'boss', state: 'ok', scopeLabel: '公司范围', tabs: [{ label: '待办' }], idx: 0, staleAt: '', exr: { state: 'ok', kind: 'boss', at: '10-31 09:00', rows: [[{ k: '任务数', v: '3,123,456', u: '个' }, { k: '数量合计', v: Y[0], u: '吨' }, { k: '待核合计', v: '1,234,567.890', u: '吨', warm: true }, { k: '毛利合计', v: '987,654.321', u: '万元' }, { k: '回款阶段', v: '未知', gray: true, u: '' }]] },
    items: [{ taskId: 't1', title: '山西翔恒 螺纹钢补货', unread: false, grid: [{ label: '数量（吨）', display: Y[0] }, { label: '金额（元）', display: Y[1] }, { label: '毛利（元）', display: Y[2] }, { label: '资金（元）', display: Y[3] }], main: { num: '3,123,456,789.00', unit: '元' } }] } };
  F['list3' + s] = { route: F['list' + s].route, d: Object.assign({}, F['list' + s].d, { items: [{ taskId: 't2', title: '太原晋阳钢材 盘螺补货', unread: true, grid: [{ label: '数量（吨）', display: Y[0] }, { label: '金额（元）', display: Y[1] }, { label: '毛利（元）', display: Y[2] }], main: { num: '3,123,456,789.00', unit: '元' } }] }) };
  F['health' + s] = { route: 'pages/opsfix/health', d: { lite, loaded: true, err: '', jobs: [], cells: [{ l: '封存', v: L[0] }, { l: '积压', v: L[1] }, { l: '待核', v: L[2] }, { l: '超期', v: L[3] }] } };
  F['usage' + s] = { route: 'pages/opsfix/usage', d: { lite, loaded: true, err: '', tabs: [], tab: 'cur', labels: ['本周', '上周'], roster: [], top: [], aiRows: [], opens: [], aiCells: [{ l: '给出', v: L[0], cls: '' }, { l: '采纳', v: L[1], cls: 'gn' }, { l: '未采纳', v: L[2], cls: '' }] } };
  F['merge' + s] = { route: 'pages/opsfix/merge', d: { lite, res: { orders: L[0], plans: L[1], skipped: L[2], cm: [] }, from: '', to: '', reason: '', err: '', n: 0 } };
}
const jobs = [];
for (const k of Object.keys(F)) {
  const f = path.join(OUT, k + '.html');
  fs.writeFileSync(f, pageHtml(F[k].route, F[k].d, false, { tpl: true, tplSh: true }).replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"'));
  jobs.push(f + '@750', path.join(OUT, k + '.png'));
}
for (let i = 0; i < jobs.length; i += 12) cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs.slice(i, i + 12)], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1000' }) });
jobs.filter((x, j) => j % 2).filter(x => !fs.existsSync(x)).forEach(x => console.log('未出图', x));
console.log('done', OUT, jobs.length / 2);
