// d7975 · 问1140-03 驳回／通过按钮：全站共用白色中性玻璃胶囊（.gcap），不染底；驳回字＝--red（.v21 作用域 #8F4F43），通过字＝--cel-ink #4A4F4E
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(R, f), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ❌ ' + m); } else console.log('  ✅ ' + m); };
const pa = rd('components/pg-approve/index.wxss'), ap = rd('pages/approve/index.wxss'), app = rd('app.wxss'), pw = rd('components/pg-approve/index.wxml'), aw = rd('pages/approve/index.wxml');
const rule = (w, sel) => { const i = w.indexOf(sel + '{'); return i < 0 ? '' : w.slice(i, w.indexOf('}', i) + 1); };
const wxss = [pa, ap, app];

// 1 批示页卡上驳回：不染红底
const r1 = rule(pa, '.v21.v21 .c1act .pbtn.rej'), r2 = rule(pa, '.lite.lite.v21.v21 .c1act .pbtn.rej');
ok(/--pbg:var\(--g1\)/.test(r1) && /color:var\(--red\)/.test(r1) && !/rgba\(2\d\d,\s*\d+,\s*\d+/.test(r1), '批示页驳回底＝中性玻璃 --g1、字＝--red，无红渐变');
ok(/--pbg:var\(--g3\)/.test(r2) && !/#F3D6D1/i.test(r2), '轻量帧驳回底＝中性玻璃 --g3，无淡红底');
ok(!/F3D6D1|rgba\(214,\s*84,\s*70/i.test(pa), 'pg-approve 样式里再无红染底');

// 2 胶囊内：驳回红字、通过 cel-ink，背景无
const gi = pa.indexOf('.v2 .c1act .gcap .pbtn.rej,'); const g = gi < 0 ? '' : pa.slice(gi, pa.indexOf('}', gi) + 1);
ok(/color:var\(--red\) !important/.test(g) && /background:none !important/.test(g), '卡上胶囊内驳回：字＝--red，格底无');
ok(/\.gcap-b\.red\{ ?color:var\(--red\); ?\}/.test(app), '公共 .gcap-b.red 字＝--red');
ok(/\.gcap-b\{[^}]*color:var\(--cel-ink\)/.test(app), '公共 .gcap-b 字＝--cel-ink');
ok(/\.gcap\{[^}]*rgba\(255,255,255,\.88\)/.test(app) && !/\.gcap\{[^}]*rgba\((?!255)/.test(app), '.gcap 底＝白中性玻璃，无染色');
ok(/\.v2 \.gcap \.pass,\.v2 \.gcap \.deny,\.v2 \.gcap \.chg\{color:var\(--cel-ink\)\}/.test(ap.replace(/;\}/g, '}').replace(/;/g, '')) || /\.v2 \.gcap \.pass,\.v2 \.gcap \.deny,\.v2 \.gcap \.chg\{color:var\(--cel-ink\);\}/.test(ap), '审批页胶囊内通过／驳回字＝--cel-ink（红钮另行 --red）');
ok(/\.v2 \.gcap \.gcap-b\.red\{color:var\(--red\);\}/.test(ap), '审批页胶囊内红钮字＝--red');

// 3 令牌值
const t = app.match(/\.v7,\.v8[^{]*\.v21[^{]*\{([^}]*)\}/);
ok(t && /--red:#8F4F43/.test(t[1]), '.v21 作用域 --red ＝ #8F4F43');
ok(/--cel-ink:#4A4F4E/.test(app), '--cel-ink ＝ #4A4F4E');

// 4 驳回／通过按钮都在 .gcap 里
const btns = (w, tag) => { const out = []; const re = /<view class="gcap[^"]*"[^>]*>([\s\S]*?)<\/view><\/view>|<view class="gcap-b[^"]*"[^>]*>[^<]*<text[^>]*><\/text>(驳回|通过|批准|同意撤回)/g; return out; };
const must = (w, name) => { const lines = w.split('\n').filter(l => /(驳回|>通过<|<\/text>通过|<\/text>批准|<\/text>同意撤回)/.test(l) && /(rej|deny|pass|pbtn)/.test(l)); lines.forEach(l => ok(/gcap-b/.test(l) && (/class="gcap/.test(l)), name + '：驳回／通过按钮是胶囊格 ' + (l.match(/bindtap="(\w+)"|catchtap="(\w+)"/) || [])[0])); return lines.length; };
ok(must(pw, 'pg-approve') >= 1, 'pg-approve 至少一处驳回／通过按钮被核');
ok(must(aw, 'approve') >= 4, 'approve 至少四处驳回／通过／批准按钮被核');

// 5 反证：把红染底放回去，守卫必须红
const bump = s => s.replace('.v21.v21 .c1act .pbtn.rej{--pbg:var(--g1);', '.v21.v21 .c1act .pbtn.rej{--pbg:linear-gradient(180deg,rgba(214,84,70,.30),rgba(214,84,70,.14));');
const pa2 = bump(pa);
ok(/rgba\(2\d\d,\s*\d+,\s*\d+/.test(rule(pa2, '.v21.v21 .c1act .pbtn.rej')) && /F3D6D1|rgba\(214,\s*84,\s*70/i.test(pa2), '反证：放回红渐变底，上面的判据会红');
const pa3 = pa.replace('--pbg:var(--g3);--psh:none;', '--pbg:#F3D6D1;--psh:none;');
ok(/F3D6D1/i.test(pa3), '反证：放回淡红底，上面的判据会红');

console.log(bad ? '❌ d7975 有 ' + bad + ' 处失败' : 'd7975 全过 ' + n + ' 项');
process.exit(bad ? 1 : 0);
