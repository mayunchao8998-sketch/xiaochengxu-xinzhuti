// 问980：问AI「添加」半屏 改前（无痕开关在）／改后（隐藏）出帧。用法：UNITSTOCK_LEGACY_NEW=1 node lab/render_q980.js 输出目录
const path = require('path'), fs = require('fs'), cp = require('child_process'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const { pageHtml } = require('./e5b_expand');
const { ask, ME, AI } = require('./_q316fix');
const OUT = process.argv[2] || '/tmp/q980_r'; fs.mkdirSync(OUT, { recursive: true });
const L6 = path.join(__dirname, '..', 'miniprogram/pages/aiask/x1024_l6.js');
const src = fs.readFileSync(L6, 'utf8');
const tmp = path.join(os.tmpdir(), 'q980_l6_before.js');
fs.writeFileSync(tmp, src.replace('INCOG_SHOW = false', 'INCOG_SHOW = true')); // 改前＝总闸打开
const X = { 改前: require(tmp), 改后: require(L6) };
const jobs = [];
for (const k of Object.keys(X)) {
  const d = Object.assign(ask(false, [ME, AI], { input: '' }), { role: 'sales', memOn: true, snaps: [], fx: { deep: 1 } });
  d.plusSheet = true; d.plusRows = X[k].plusRows(d); d.plusV = X[k].plusView(d);
  let h = pageHtml('pages/aiask/index', d, false, { tpl: true, tplSh: true });
  h = h.replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"');
  const kk = 860 / 750; h = h.replace(/(-?[\d.]+)px/g, (m, n) => (+n * kk).toFixed(2) + 'px');
  const f = path.join(OUT, k + '.html'); fs.writeFileSync(f, h); jobs.push(f + '@860', path.join(OUT, k + '.png'));
}
cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1400' }) });
fs.unlinkSync(tmp); console.log('done', OUT);
