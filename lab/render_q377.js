// 问377：问AI输入条（单行细条）出帧。用法：UNITSTOCK_LEGACY_NEW=1 node lab/render_q377.js 输出目录
// 六态（空框／一行字／三行字／两个引用胶囊／无痕／降级）× 320pt／430pt（设备宽 640／860，rpx 按 宽/750 缩放，同真机）
const path = require('path'), fs = require('fs'), cp = require('child_process');
const { pageHtml } = require('./e5b_expand');
const { ask, ME, AI, LONG } = require('./_q316fix');
const OUT = process.argv[2] || '/tmp/q377_r'; fs.mkdirSync(OUT, { recursive: true });
const F = {
  '空框': [ask(false, [ME, AI], { input: '' }), h => h.replace('class="inp"', 'class="inp" rows="1"')],
  '一行字': [ask(false, [ME, AI], { input: '本月毛利多少', barMulti: false }), h => h.replace('class="inp"', 'class="inp" rows="1"')],
  '三行字': [ask(false, [ME, AI], { input: LONG, barMulti: true }), h => h.replace('class="bar"', 'class="bar multi"').replace('class="inp"', 'class="inp" style="height:168px"')],
  '两个引用胶囊': [ask(false, [ME, AI], { input: '', cdRefs: ['山西翔恒商贸有限公司', '提计划 P20261030-07'] }), h => h.replace('class="inp"', 'class="inp" rows="1"')],
  '无痕态': [Object.assign(ask(false, [ME, AI], { input: '' }), { incog: true }), h => h.replace('class="inp"', 'class="inp" rows="1"')],
  '降级帧': [ask(true, [ME, AI], { input: '' }), h => h.replace('class="inp"', 'class="inp" rows="1"')],
};
const jobs = [];
for (const k of Object.keys(F)) for (const [pt, w] of [[320, 640], [430, 860]]) {
  const kk = w / 750;
  let h = F[k][1](pageHtml('pages/aiask/index', F[k][0], false, { tpl: true, tplSh: true }));
  h = h.replace(/(<textarea[^>]*class="inp"[^>]*value=")([^"]*)("[^>]*>)(<\/textarea>)/, (m, a, v, b, c) => a + v + b + v + c);   // 静态渲染不显示 value，把文字写进标签内
  h = h.replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"');
  h = h.replace(/(-?[\d.]+)px/g, (m, n) => (+n * kk).toFixed(2) + 'px');
  const f = path.join(OUT, k + '-' + pt + 'pt.html'); fs.writeFileSync(f, h);
  jobs.push(f + '@' + w, path.join(OUT, k + '-' + pt + 'pt.png'));
}
for (let i = 0; i < jobs.length; i += 12) cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs.slice(i, i + 12)], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1400' }), timeout: 200000, killSignal: 'SIGKILL' });
jobs.filter((x, j) => j % 2).filter(x => !fs.existsSync(x)).forEach(x => console.log('未出图', x));
console.log('done', OUT, jobs.length / 2);
