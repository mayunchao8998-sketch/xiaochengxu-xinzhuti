// d3690 · 问110：半屏无需加背景色。半屏面板和各分段只用中性液态玻璃（半透明白 ≤ .8 + 模糊），lite 为近白无模糊。
// 静态扫：components/sheet 壳 + 全部自建半屏面板的非 lite 背景，色只许中性（rgb 三通道差 ≤ 8）、透明度 ≤ .8；
// 壳里不许有 .sheet-band 底色、tone-cer／cerf 规则。冻结区（wxtask、millstock、看板首屏 stock 的 .ksheet）不扫。
// 反证：M1 把青瓷底加回壳，M2 把壳顶块深棕加回，M3 把某自建面板改成 .95 实白，M4 把半屏合计行染青瓷，必须红。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const cp = require('child_process');
const MUT = process.env.D3690_MUT || '';
if (!MUT && !process.env.D3690_CHILD) {
  let F = 0; const run = m => cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D3690_CHILD: '1', D3690_MUT: m }), encoding: 'utf8', timeout: 60000 });
  const g = run(''); process.stdout.write(g.stdout + g.stderr); if (g.status !== 0) F++;
  console.log('\n══ 反证 ══');
  ['M1', 'M2', 'M3', 'M4'].forEach(k => { const m = run(k), o = m.stdout + m.stderr, red = (o.match(/❌/g) || []).length, miss = /MUT_HIT=0/.test(o); const good = red > 0 && !miss && m.status !== 0; console.log((good ? '  ✅ ' : '  ❌ ') + k + ' → 必须红：' + (miss ? '没找到要改的那处' : red + ' 条红')); if (!good) F++; });
  console.log(F ? '\n❌ d3690 有 ' + F + ' 处不对' : '\n✅ d3690 全过'); process.exit(F ? 1 : 0);
}
let fail = 0, hit = 0;
const ok = (n, c) => { if (!c) fail++; console.log((c ? '  ✅ ' : '  ❌ ') + n); };
const read = f => {
  let s = fs.readFileSync(path.join(MP, f), 'utf8');
  if (MUT === 'M1' && f === 'components/sheet/index.wxss') { s += '\n.sheet.neutral.tone-cer .sheet-band{ background:linear-gradient(158deg,rgba(92,170,172,.34),rgba(66,146,150,.17)) !important; }'; hit++; }
  if (MUT === 'M2' && f === 'components/sheet/index.wxss') { s += '\n.sheet-band{ background:linear-gradient(155deg, rgba(132,108,86,.88), rgba(74,59,46,.88)) !important; }'; hit++; }
  if (MUT === 'M3' && f === 'pages/aistats/index.wxss') { s = s.rg('.qsheet{ position:fixed;', '.qsheet{ background:rgba(255,255,255,.95); position:fixed;'); hit++; }
  if (MUT === 'M4' && f === 'pages/report/index.wxss') { s += '\n.nlist .br.tot{ background:rgba(92,170,172,.12); }'; hit++; }
  return s;
};
const rules = css => { const out = []; css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/([^{}]+)\{([^{}]*)\}/g, (_, sel, body) => { out.push({ sel: sel.trim(), body }); return ''; }); return out; };
const colors = v => {
  const r = [];
  v.replace(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\s*\)/g, (_, a, b, c, al) => { r.push({ rgb: [+a, +b, +c], a: al === undefined ? 1 : +al }); return ''; });
  v.replace(/#([0-9a-fA-F]{6})\b/g, (_, h) => { r.push({ rgb: [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)), a: 1 }); return ''; });
  return r;
};
const bgOf = body => { const m = []; body.replace(/(?:^|;|\s)background(?:-color)?\s*:\s*([^;]+)/g, (_, v) => { m.push(v); return ''; }); return m.join(' '); };
const neutral = c => Math.max(...c.rgb) - Math.min(...c.rgb) <= 8;
const isLite = sel => /\.lite\b/.test(sel);

// ① 壳
const sh = read('components/sheet/index.wxss'), shr = rules(sh);
const panel = shr.filter(r => /^\.sheet$/.test(r.sel))[0];
ok('壳 .sheet 有底且是半透明中性玻璃（alpha ≤ .8、有 backdrop-filter）', !!panel && colors(bgOf(panel.body)).length > 0 && colors(bgOf(panel.body)).every(c => neutral(c) && c.a <= 0.8) && /backdrop-filter\s*:\s*blur/.test(panel.body));
ok('壳没有任何 .sheet-band 底色（background 一条都不许）', !shr.some(r => /\.sheet-band\b/.test(r.sel) && /background/.test(r.body) && !/background\s*:\s*none/.test(r.body)));
ok('壳没有 tone-cer／cerf 规则（tone 属性保留但不产生底色）', !/tone-cerf?\b/.test(sh.replace(/\/\*[\s\S]*?\*\//g, '')));
ok('壳面板和各分段（.sheet、-band、-hd、-sub、-sc、-act，含 lite）的背景色都中性', shr.filter(r => /^\.sheet(-band|-hd|-sub|-sc|-act)?(\.|$)/.test(r.sel)).every(r => colors(bgOf(r.body)).every(neutral)));
ok('壳 lite 降级是近白无模糊', shr.some(r => /^\.sheet\.lite$/.test(r.sel) && colors(bgOf(r.body)).some(c => c.a >= 0.98 || (c.a === 1 && Math.min(...c.rgb) >= 240)) && /backdrop-filter\s*:\s*none/.test(r.body)));
ok('壳标题、× 、副标题是深色字（去掉深底后可读）', shr.some(r => /^\.sheet-t$/.test(r.sel) && /#2A2F34/.test(r.body)) && rules(read('app.wxss')).some(r => /(^|,)\s*\.sheet-x \.zx\s*(,|$)/.test(r.sel) && /color\s*:\s*var\(--xink\)/.test(r.body)) && /--xink:\s*#2A251C/.test(read('app.wxss')) && shr.some(r => /^\.sheet-sub$/.test(r.sel) && /#70767A/.test(r.body)));

// ② 自建半屏面板（非冻结区）
const PANELS = [
  ['pages/aiask/snap/index.wxss', '.sheet'], ['pages/aiask/index.wxss', '.sheet'], ['pages/aiask/hist/index.wxss', '.x88sheet'],
  ['pages/aistats/index.wxss', '.qsheet'], ['pages/aistats/index.wxss', '.rsheet'], ['pages/prices/index.wxss', '.bd-sheet'],
  ['pages/aitrade/remind.wxss', '.sheet'], ['pages/aitrade/detail.wxss', '.sheet'], ['pages/list/index.wxss', '.v2 .dsheet'],
  ['pages/detail/index.wxss', '.actconfirm-sheet'], ['pages/aimem/gate.wxss', '.sheet'], ['pages/aimem/index.wxss', '.sheet'],
  ['pages/inventory/index.wxss', '.sheet'], ['pages/import/index.wxss', '.ovr-sheet'], ['pages/docedit/index.wxss', '.sheet']
];
PANELS.forEach(([f, sel]) => {
  const r = rules(read(f)).filter(x => x.sel === sel && !isLite(x.sel))[0];
  const cs = r ? colors(bgOf(r.body)) : [];
  ok(f + ' ' + sel + '：中性、alpha ≤ .8、有模糊', !!r && cs.length > 0 && cs.every(c => neutral(c) && c.a <= 0.8) && /backdrop-filter\s*:\s*blur/.test(r.body));
});
// ③ 半屏里的分段：报表半屏合计行不染色
const rp = rules(read('pages/report/index.wxss'));
ok('pages/report .nlist .br.tot 不铺青瓷底', !rp.some(r => /\.nlist \.br\.tot/.test(r.sel) && /background/.test(r.body)));
if (MUT) console.log('MUT_HIT=' + hit);
console.log(fail ? '\n❌ d3690 有 ' + fail + ' 处不对' : '\n✅ d3690 全过');
process.exit(fail ? 1 : 0);
