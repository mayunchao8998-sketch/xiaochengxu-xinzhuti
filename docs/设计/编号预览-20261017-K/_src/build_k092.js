// K09-2：主档｜选中档｜次档｜已勾｜未勾 对比条。真 wxss（app＋aiask）＋真类名，改前/青瓷（含 lite）。node build_k092.js <输出目录>
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MP = path.resolve(__dirname, '../../../../miniprogram'); const K = require('./kover.js'); const SC = K.SCHEME.B;
const OUT = process.argv[2]; fs.mkdirSync(OUT, { recursive: true });
const css = f => fs.readFileSync(path.join(MP, f), 'utf8');
const style = (css('app.wxss') + '\n' + css('pages/aiask/index.wxss')).replace(/rpx/g, 'px').replace(/(^|\})\s*page\s*(,|\{)/g, '$1body$2');
const cell = (lab, inner) => `<div style="display:flex;flex-direction:column;align-items:center;width:130px"><div data-k="1" style="height:84px;display:flex;align-items:center;justify-content:center">${inner}</div><div style="margin-top:14px;font-size:20px;color:#444">${lab}</div></div>`;
const row = `<div style="display:flex;justify-content:space-between;padding:56px 20px 40px">
${cell('主档', '<text class="fb pri" style="width:108px;flex:none;height:60px!important;min-height:0!important;padding:0!important;line-height:60px">下载</text>')}
${cell('选中档', '<div class="rs"><view class="r on" style="margin:0">数不对</view></div>')}
${cell('次档', '<text class="fb" style="width:108px;flex:none;height:60px!important;min-height:0!important;padding:0!important;line-height:60px">打开</text>')}
${cell('已勾', '<view class="pkc on" style="margin:0"></view>')}
${cell('未勾', '<view class="pkc" style="margin:0"></view>')}</div>`;
const jobs = [];
for (const lite of [false, true]) for (const v of ['before', 'B']) {
  const root = 'page v8' + (lite ? ' lite' : '');
  const ov = v === 'B' ? '<style>' + (lite ? K.lite(SC) : K.glass(SC)) + '</style>' : '';
  const html = `<!doctype html><meta charset=utf-8><style>${style}
body{margin:0;width:750px;background:radial-gradient(circle at 18% 30%,rgba(214,190,140,.55),transparent 42%),radial-gradient(circle at 82% 70%,rgba(150,170,200,.5),transparent 44%),#EFEDE9}.fb{display:flex;align-items:center;justify-content:center;height:84px;border-radius:42px;flex:none}</style><body><div class="${root}" style="background:none;min-height:0;padding:0;display:block;position:static"><div id="k"><div class="card" style="background:rgba(250,248,244,.92);border-radius:28px;margin:0 24px">${row}</div></div></div></body>${ov}`;
  const f = path.join(OUT, `K09-2${lite ? '-lite' : ''}__${v}.html`); fs.writeFileSync(f, html); jobs.push(f, f.replace(/\.html$/, '.png'));
}
cp.spawnSync('node', [path.join(__dirname, 'kshot.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_W: '750', E5C_H: '260', E5C_RECTS: '#k|[data-k]', E5C_CHECK: '1' }) });
console.log('done');
