// 320pt（视口 640，沿用 lab/render_aipage 的压测口径）：K08 我的数 before/A/B，带数字节点检查
const fs = require('fs'), path = require('path'), cp = require('child_process');
const { frames, pageHtml } = require('./kframes.js'); const K = require('./kover.js');
const OUT = process.argv[2]; fs.mkdirSync(OUT, { recursive: true });
const F = frames(); const jobs = [];
for (const k of ['mine', 'stress-mine', 'mine-lite']) {
  const fr = k === 'mine-lite' ? F['mine-lite'] : F[k]; const html = pageHtml('pages/aiask/index', Object.assign({}, fr, { narrow: true }), true, { tpl: true }).replace('width:750px', 'width:640px');
  for (const v of ['before', 'B']) { const f = path.join(OUT, `${k}-320__${v}.html`); fs.writeFileSync(f, html + (v === 'before' ? '' : '<style>' + (k === 'mine-lite' ? K.lite(K.SCHEME.B) : K.glass(K.SCHEME.B)) + '</style>')); jobs.push(f, f.replace(/\.html$/, '.png')); }
}
cp.spawnSync('node', [path.join(__dirname, 'kshot.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_W: '640', E5C_H: '1200', E5C_RECTS: '.sc|.sc-sand|.sch', E5C_CHECK: '1' }) });
console.log('done');
