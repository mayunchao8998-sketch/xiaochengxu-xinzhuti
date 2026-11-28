// -*- coding: utf-8 -*-
// 问595②：看板规格结存点开区（去「账本均价」列前后）375 设备宽出图，走 render_safe 自检（相交／undefined／占位／被盖）。
// 用法：node lab/render_q595.js 输出目录 文件名前缀；同名文件已存在就不覆盖、直接报错。五格／四格由 utils/recon.js 现码算出，不在这里手写。
const path = require('path'), fs = require('fs');
const { pageHtml } = require('./e5b_expand');
const RS = require('./render_safe');
const RC = require('../miniprogram/utils/recon.js');
const { SPEC_NAMES, specShort } = require('../miniprogram/utils/specs.js');
const OUT = process.argv[2], PRE = process.argv[3];
if (!OUT || !PRE) { console.error('用法：node lab/render_q595.js 输出目录 文件名前缀'); process.exit(2); }
const px = h => h.replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, (_, n) => n + 'px') + '"');
const S = SPEC_NAMES.slice(0, 4);
// 正常、压力长数、保本价待核、全未计价四种行
const recon = { tot: { val: 1, fund: 1, unp: 30 }, rows: [
  { spec: S[0], tons: 15, val: 45000, avg: 3000, age: 30, bz: 3013.5, diff: 13.5 },
  { spec: S[1], tons: 1204.36, val: 4096889.5, avg: 3401.77, age: 365, bz: 3512.08, diff: -1110.31 },
  { spec: S[2], tons: 10, val: 30000, avg: 3000, age: 22, bzpend: true },
  { spec: S[3], tons: 30, allunp: true },
] };
const rc = RC.build(recon, {});
const specsShow = rc.secs.map(sec => ({ spec: sec.spec, sshort: specShort(sec.spec), bar: 60, leftText: sec.tons, pieces: 12, rc: sec }));
const specOpen = {}; specsShow.forEach(x => { specOpen[x.spec] = true; });
const data = { fundSee: true, bossOnly: true, b4: { lite: false }, specsShow, specOpen };
(async () => {
  const png = path.join(OUT, PRE + '-规格展开-375.png');
  if (fs.existsSync(png)) throw new Error('已有同名图，不覆盖：' + png);
  fs.mkdirSync(OUT, { recursive: true });
  const b = await RS.open();
  try {
    const r = await RS.shot(b, px(pageHtml('pages/stock/index', data, false, { tpl: true, tplSh: true, tplObj: true })), { w: 750, png, tag: PRE });
    console.log('格数 ' + rc.secs.map(s => s.cells.length).join('/') + '；已渲染（自检过：相交 ' + r.chk.ovlN + '、undefined ' + r.chk.badN + '、占位 ' + r.chk.phN + '、被盖 ' + r.chk.hideN + '）' + r.png);
  } finally { await b.close(); }
})().catch(e => { console.error('❌ ' + e.message); process.exit(1); });
