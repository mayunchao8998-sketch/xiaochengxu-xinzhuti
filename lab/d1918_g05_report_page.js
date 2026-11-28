// d1918 · 2026-10-16 G05/G09 周报页显示格与页面接线
//   纸笔（样本见 g56_fixture.js）：排名 1 Φ20×12000 在库 125.000 吨 浮亏 −7,850；排名 2 Φ16 浮亏 −100；
//   首行卖还是压 40.000 吨：现在卖 +400、压 30 天 −140、压 60 天 −680；五条注意点；没有 risk（暂不可算）整块不出。
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load } = require('./load');
const F = require('./g56_fixture');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const WK = load('cloudfunctions/ai/weekrisk.js');
let ACM = null;
function suite(WR, js, wxml, tag, ac) {
  const v = WR.view(WK.fromSnapshot(F.sealed()));
  ok(v && v.nRows === 2 && v.rows[0].rank === 1 && /Φ20/.test(v.rows[0].spec) && v.rows[0].floatYuan === '−7,850.00' && v.rows[0].tons === '125.000', tag + '1 排名 1 是 Φ20 在库 125.000 吨、浮亏 −7,850.00（实得 ' + (v && v.rows[0] && v.rows[0].floatYuan) + '）');
  ok(v && v.rows[1].floatYuan === '−100.00', tag + '2 排名 2 浮亏 −100.00');
  ok(v && v.rows[0].cells.map(c => c.k + c.v).join() === '现在卖+400,压 30 天−140,压 60 天−680' && v.rows[0].tt === '40.000', tag + '3 首行卖还是压 40.000 吨：现在卖 +400、压 30 天 −140、压 60 天 −680（实得 ' + (v && v.rows[0].cells.map(c => c.k + c.v)) + '）');
  ok(v && v.nItems === 5 && v.items.every(i => i.source && i.how), tag + '4 五条注意点各带出处与处理办法');
  ok(v && /^数据截至 /.test(v.asOf), tag + '5 带「数据截至」（实得 ' + (v && v.asOf) + '）');
  const old = WK.fromSnapshot(F.sealed({ mut: d => { delete d.risk; return d; } }));
  ok(WR.view(old) === null && WR.view(null) === null && WR.view({ status: 'unavailable' }) === null, tag + '6 暂不可算／读不到：整块不出，不写 0');
  ok(/if \(!this\.data\.full\) return;/.test(js) && /AI\.askFull\('qLossRisk'/.test(js), tag + '7 页面只在公司领导／运维（full）取 qLossRisk');
  // 2026-10-17：fd67a058 N17 经营报告 AI 建议置顶，把「盈亏注意点」一节并进置顶建议卡（report/aicards.js 按 rk.nItems 出 item 卡）；
  //   改判：排行一节在页里仍以 rk.nRows 为前提；注意点按真实 view 出的 rk 喂 aicards.build 出 5 张 item 卡，nItems 为 0 时一张不出
  const AC = ac || ACM;
  const nIt = rk => (AC.build({ rk }) || []).filter(c => c.kind === 'item').length;
  ok(/wx:if="\{\{rk && rk\.nRows\}\}"/.test(wxml) && v && nIt(v) === 5 && nIt(Object.assign({}, v, { nItems: 0 })) === 0, tag + '8 两块都以有数为前提才出（注意点在置顶建议卡，实得 ' + (v && nIt(v)) + '／' + (v && nIt(Object.assign({}, v, { nItems: 0 }))) + '）');
}
(async () => {
  const js = rd('miniprogram/pages/report/index.js'), wxml = rd('miniprogram/pages/report/index.wxml');
  const wsrc = rd('miniprogram/pages/report/weekrisk.js');
  const mod = s => { const m = { exports: {} }; new Function('module', 'exports', s)(m, m.exports); return m.exports; };
  const WR = mod(wsrc);
  const acsrc = rd('miniprogram/pages/report/aicards.js'); ACM = mod(acsrc);
  suite(WR, js, wxml, '');
  const rev = (tag, mk) => {
    const b0 = bad, n0 = n, log = console.log, lines = []; console.log = x => lines.push(x);
    try { const m = mk(); suite(m.WR, m.js, m.wxml, '', m.ac); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log; const red = lines.filter(l => /❌/.test(l)); bad = b0; n = n0;
    ok(red.length > 0, '反证 ' + tag + '：去掉后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 50) + '…）');
  };
  rev('view 对不可算也出块', () => ({ WR: mod(wsrc.replace("if (!r || r.status !== 'ok') return null;", "if (!r) return null;")), js, wxml }));
  rev('页面不限公司级', () => ({ WR, js: js.split('if (!this.data.full) return;').join(''), wxml }));
  rev('块不以有数为前提', () => ({ WR, js, wxml: wxml.replace('wx:if="{{rk && rk.nRows}}"', 'wx:if="{{true}}"') }));
  rev('注意点卡不以有数为前提', () => ({ WR, js, wxml, ac: mod(acsrc.replace('if (rk && rk.nItems && rk.items) {', 'if (rk && rk.items) {')) }));
  console.log(bad ? ('\n❌ d1918 有 ' + bad + ' 处不对（共 ' + n + ' 条）') : ('\n✅ d1918 全部通过（共 ' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
