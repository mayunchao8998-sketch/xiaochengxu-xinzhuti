// 第二步：动效分帧（负延迟＋暂停＝确定性静帧）。node build2.js <输出目录>   写 mspec.json 给 compose_motion.py
const fs = require('fs'), path = require('path'), cp = require('child_process');
const { frames, pageHtml } = require('./kframes.js'); const K = require('./kover.js');
const OUT = process.argv[2]; fs.mkdirSync(OUT, { recursive: true });
const F = frames(); const base = JSON.parse(JSON.stringify(F['ask-answer']));
const files = JSON.parse(JSON.stringify(base)); // 同 build1 的文件卡帧
const ai = files.msgs[1]; ai.files = [{ fileID: 'f1', fileName: '出库单-0911.xlsx', period: '09-01～09-11', rows: 18, same: false }]; ai.pick = null; ai.cfm = null; files.actsId = '';
F['ask-files'] = files; F['ask-files-lite'] = Object.assign({}, files, { lite: true }); F['ask-empty-lite'] = Object.assign({}, F['ask-empty'], { lite: true });
const E = 'cubic-bezier(.2,.9,.3,1.2)';
const anim = (sel, name, dur, t) => `${sel}{animation:${name} ${dur} ${E} both paused!important;animation-delay:-${t}s!important}`;
const P = 'body .page.v8';
// 每个 K：frame、目标、裁切查询
const SPEC = [
  { k: 'K01', frame: 'mine', crop: ['.segs', 50, 50], kind: 'slide' },
  { k: 'K02', frame: 'ask-answer', crop: ['.acts', 50, 40], sel: `${P} .pl`, stagger: true },
  { k: 'K03', frame: 'today', crop: ['.tcard', 0, 0], sel: `${P} .tst.st-stuck`, press: true, cropFix: [500, 860] },
  { k: 'K04', frame: 'today', crop: ['.tbtn', 60, 50], sel: `${P} .tbtn` },
  { k: 'K05', frame: 'ask-drawer', crop: ['.sheet', 0, 0], sel: `${P} .rs .r.on,${P} .shb`, press: true, cropFix: [1030, 1270] },
  { k: 'K06', frame: 'ask-files', crop: ['.fcd', 20, 20], sel: `${P} .fb.pri` },
  { k: 'K07', frame: 'ask-empty', crop: ['.qp.imp', 40, 40], sel: `${P} .pl,${P} .qp.imp`, stagger: true, cropFix: [770, 1000] },
  { k: 'K08', frame: 'mine', crop: ['.sc-sand', 20, 20], sel: `${P} .sc-sand` },
];
const jobs = [], spec = [];
const T = [['起', .03], ['中', .22], ['到位', .6], ['光泽', .6]];
for (const lite of [false, true]) for (const s of SPEC) {
  const fr = s.frame + (lite ? '-lite' : ''); const html = pageHtml('pages/aiask/index', F[fr] || F[s.frame], !/^ask-(answer|drawer|empty|fix|files)/.test(s.frame), { tpl: true });
  const sc = K.SCHEME.B; const baseCss = lite ? K.lite(sc) : K.glass(sc);
  const list = lite ? [['起', .03], ['中', .12], ['到位', .3]] : T; const row = [];
  for (const [lab, t] of list) {
    let css = baseCss;
    if (lite) css += s.kind === 'slide' ? `${P}.lite .sg.on{animation:kfade .25s ease-out both paused!important;animation-delay:-${t}s!important}` : `${s.sel.replace(/body \.page\.v8/g, 'body .page.v8.lite')}{animation:kfade .25s ease-out both paused!important;animation-delay:-${t}s!important}`;
    else if (s.kind === 'slide') {
      const sl = lab === '光泽' ? 0.5 : t; const sh = lab === '光泽' ? 0.3 : 0;
      css += `${P} .sg.on{--kfrom:-123px}${P} .sg.on::before{animation:kslide .5s ${E} both paused,ksheen .6s ease-out both paused!important;animation-delay:-${sl}s,-${sh}s!important}${P} .sg.on::after{animation:kslide .5s ${E} both paused!important;animation-delay:-${sl}s!important}`;
    } else {
      const name = s.press ? 'kpress' : 'kpop', dur = s.press ? '.3s' : '.5s'; const tt = lab === '光泽' ? 2 : t * (s.press ? 0.6 : 1);
      if (s.stagger) { for (let i = 1; i <= 4; i++) css += `${s.sel.split(',').map(x => x + ':nth-child(' + i + ')').join(',')}{animation:${name} ${dur} ${E} both paused!important;animation-delay:-${Math.max(0, tt - (i - 1) * 0.06)}s!important}`; }
      else css += anim(s.sel, name, dur, tt);
      if (lab === '光泽') css += `${s.sel}{animation:${name} ${dur} ${E} both paused,ksheen .6s ease-out both paused!important;animation-delay:-2s,-.3s!important}`;
    }
    const f = path.join(OUT, `${s.k}${lite ? '-lite' : ''}__${lab}.html`); fs.writeFileSync(f, html + '<style>' + css.replace(/rpx/g, 'px') + '</style>');
    jobs.push(f, f.replace(/\.html$/, '.png')); row.push([lab, t, path.basename(f).replace('.html', '.png')]);
  }
  spec.push({ k: s.k, lite, frame: s.frame, crop: s.crop, cropFix: s.cropFix || null, row });
}
fs.writeFileSync(path.join(OUT, 'mspec.json'), JSON.stringify(spec));
for (let i = 0; i < jobs.length; i += 12) cp.spawnSync('node', [path.join(__dirname, 'kshot.js'), ...jobs.slice(i, i + 12)], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_W: '750', E5C_H: '1200' }) });
console.log('done', jobs.length / 2);
