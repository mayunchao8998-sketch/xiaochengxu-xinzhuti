// render_q735 · 问723／727 空白首屏实渲（桩数据，不连线上）：公司领导、业务经理；375／320 两档各一套，共四张
// 用法：node lab/render_q735.js <输出目录>
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const { pageHtml } = require('./e5b_expand'); const { ask } = require('./_q316fix');
const OUT = process.argv[2] || '/tmp/q735'; fs.mkdirSync(OUT, { recursive: true });
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'q735-'));   // html 中间件放临时目录，出图目录只留 png
const px = h => h.replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"');
const R = {
  boss: { name: '公司领导', hello: 'Hi，上午好', chips: ['最近螺纹钢指导价是怎么调的', '螺纹钢 Φ20 采购价是多少', '这个月卖了多少吨'] },
  sales: { name: '业务经理', hello: 'Hi，上午好', chips: ['Φ16×9000 报价赚不赚（指导价 3,400 元/吨）', '我的计划卡在哪一步', '我的客户谁还没提货'] },
};
const jobs = [], tag = [];
Object.keys(R).forEach(k => [[375, '浅'], [320, '浅']].forEach(([w, th]) => {
  const r = R[k];
  const data = Object.assign(ask(false, [], { role: k, hello: r.hello, small: false, chips: r.chips.map((t, i) => ({ key: 'c' + i, label: t, ask: t })), role: k, wEnts: require('../miniprogram/pages/aiask/x735_ents.js').entsOf(k === 'boss' ? 'boss' : 'sales', false), fx: {}, narrow: w === 320, capR: Math.round(95 * 750 / w), sbH: 88, navH: 168, chipPool: r.chips.concat(['换组一', '换组二']).map((t, i) => ({ key: 'p' + i, label: t, ask: t })), dk: th === '深' }), {});
  const f = path.join(TMP, k + w + th + '.html');
  let h = px(pageHtml('pages/aiask/index', data, false, { tpl: true, tplSh: true }));
  fs.writeFileSync(f, h); jobs.push(f + '@750', path.join(OUT, '问735-' + (k === 'boss' ? '1-公司领导' : '2-业务经理') + '-空白首屏-' + w + '-' + th + '.png'));
}));
cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1700', E5C_MAX: '3200' }) });
// rpx 一律按 750 排版，320 窄屏＝同一排版等比缩到 640 宽（真机 rpx 随屏宽缩放）
for (let i = 1; i < jobs.length; i += 2) if (/-320-/.test(jobs[i])) cp.spawnSync('sips', ['--resampleWidth', '640', jobs[i]], { stdio: 'ignore' });
fs.rmSync(TMP, { recursive: true, force: true });
process.exit(0);
