// d5470 · 问419：提计划入口「单车｜多车」改中性凹槽加白玻璃滑块，主钮与「问 AI 整理成草稿」改青瓷染色玻璃，去黑色实心（定稿 问419.png）
// 判据只许更严：plan／pg-plan 两份 wxss 都必须满足；反证＝把旧黑色实心规则注入或撤掉新规则，断言必须转红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const FILES = ['pages/plan/index.wxss', 'pages/add-tool/pg-plan/index.wxss'];
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let fail = 0; const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { fail++; console.log('  ✗ ' + m); } };
const BLACK = /#3A3935|#21201C/i;
const CEL = /rgba\(176,214,203,\.7\)/;
const rules = s => { const o = []; const re = /([^{}]+)\{([^{}]*)\}/g; let m; while ((m = re.exec(s))) o.push({ sel: m[1].replace(/\/\*[\s\S]*?\*\//g, '').trim(), body: m[2] }); return o; };
const find = (s, sel, key) => rules(s).filter(r => r.sel.split(',').map(x => x.trim()).includes(sel) && (!key || key.test(r.body)));
function check(s) {
  const r = [];
  r.push(['全文件无黑色实心 #3A3935/#21201C', !BLACK.test(s)]);
  const m = find(s, '.pbtn.main', /background[^;]*!important/).concat(find(s, '.sbtn', /background[^;]*!important/), find(s, '.pldb.main', /background[^;]*!important/));
  r.push(['主钮规则均为青瓷玻璃（含 rgba(176,214,203,.7)）且共 ≥3 条', m.length >= 3 && m.every(x => CEL.test(x.body))]);
  r.push(['主钮阴影只用 var(--sh-*)（问113 chk_shadow 口径）', m.every(x => /box-shadow:var\(--sh-glass\),var\(--sh-float\)/.test(x.body))]);
  // 问991 落地核（11-12）：入口行 › 与字、「＋加一个规格」按定稿改 #1F5A5C（--cel-11），旧判据＝ 全文件不得出现 color:var(--cel-11)（旧值 --cel-ink #4A4F4E）。
  // 更严的新判据：除这两条点名规则外，仍不得有别处用 --cel-11 当字色；这两条必须是 --cel-11 且带 !important（d7030 另钉）。
  // 问991 提货方式=A（11-12）：旧判据＝仅入口行与加规格两条可用 --cel-11 当字色；新增第三条点名规则 .v2 .pf-rest .dbb.on（选中字青瓷 #1F5A5C，d7031 另钉），其余仍不得用。
  // 问991 落地核退回①（11-12）：旧判据＝仅上面三条点名规则可用 --cel-11 当字色；新增第四条点名规则 .v2 .thb,.v2 .planbar .pbtn.sub,.v2 .planbar .sbtn.sub（带入、存草稿 #1F5A5C，d7032 另钉），其余仍不得用。
  // 问991-R2（11-12）：旧判据＝仅上面四条点名规则可用 --cel-11 当字色；新增第五条点名规则 .v2 .pbtn.main,.v2 .sbtn,.v2 .pldb.main,.v2 .entrow .pbtn.main（提交审批等主钮、单车选中字 #1F5A5C，d7032 另钉），其余仍不得用。
  const s991 = s.replace(/\.v2 \.aibtn \.ain,\.v2 \.aibtn \.aia\{[^}]*\}/, '').replace(/\.v2 \.addspec\{[^}]*\}/, '').replace(/\.v2 \.pf-rest \.dbb\.on\{[^}]*\}/, '').replace(/\.v2 \.thb,\.v2 \.planbar \.pbtn\.sub,\.v2 \.planbar \.sbtn\.sub\{[^}]*\}/, '').replace(/\.v2 \.pbtn\.main,\.v2 \.sbtn,\.v2 \.pldb\.main,\.v2 \.entrow \.pbtn\.main\{[^}]*\}/, '');
  r.push(['青瓷字令牌 --cel-ink；--cel-11 当字色只限问991 点名的加规格等规则，入口行 .ain/.aia 已并入 --cel-ink（问1061-02）', /color:var\(--cel-ink\)/.test(s) && !/color:var\(--cel-11\)/.test(s991) && /\.v2 \.aibtn \.ain,\.v2 \.aibtn \.aia,\.aibtn \.ain,\.aibtn \.aia\{\s*color:var\(--cel-ink\) !important/.test(s) && /\.v2 \.addspec\{\s*color:var\(--cel-11\) !important/.test(s) && /\.v2 \.pf-rest \.dbb\.on\{[^}]*color:var\(--cel-11\) !important/.test(s)]);
  r.push(['无字面色 #4A4F4E/#2F6B5E（走 token）', !/#4A4F4E|#2F6B5E/.test(s)]);
  r.push(['主钮字色 var(--cel-ink)', m.every(x => /color:var\(--cel-ink\)/.test(x.body))]);
  // 问991 版二重钉（旧值留档）：旧判据＝ .aibtn 规则均含青瓷玻璃 rgba(176,214,203,.7)＋字色 --cel-ink；高 96rpx、与上一行 margin-top:16rpx、.aibtn .aic 宽 64rpx。
  // 版二把入口行改成无底图标行（不画胶囊底），故旧「青瓷玻璃」判据换成「无底无框＋字色 --cel-ink」，间距换成与草稿行 24rpx；高 96rpx、图标圆 64rpx 不变。
  const ai = find(s, '.v2 .aibtn', /!important/);
  r.push(['入口行 .aibtn 无底无框、字色 --cel-ink（!important；旧：青瓷玻璃）', ai.length > 0 && ai.some(x => /background:none/.test(x.body) && /border:0/.test(x.body) && /box-shadow:none/.test(x.body)) && find(s, '.aibtn .ain', /color:var\(--cel-ink\)/).length > 0]);
  const ab = find(s, '.v2 .aibtn', /height:88rpx/).filter(x => /margin:16rpx 0 0/.test(x.body));
  r.push(['入口胶囊高 88rpx（问1044 热区）、跟上一行 16rpx', ab.length > 0 && find(s, '.v2 .entrow + .aibtn', /margin-top:24rpx/).length > 0 && find(s, '.v2 .aibtn .aic', /width:64rpx/).length > 0]);
  // 降级帧实底下限恢复 ≥2（问1081-38-15）：改前＝ .lite .sbtn 与 .aibtn.lite 两帧同为青瓷浅 #D6E6E0（≥2）。问1044 把「.aibtn.lite 青瓷浅 #D6E6E0」那一帧撤了（入口行改中性玻璃 var(--g1)，降级帧改 #FAF8F4；该规则在 f463166ca 基线上已是 g1，故旧判据在基线已红），
  // 所以现行三帧：① .lite .sbtn（主钮三件共一条，#D6E6E0）② .lite .aibtn（#FAF8F4）③ .lite.v2 .aibtn（#FAF8F4，v2 版）。下限＝总数 ≥3 且入口行降级帧 ≥2（比改前总数 ≥2 更严）。
  const lt = find(s, '.lite .sbtn', /!important/), lt2 = find(s, '.lite .aibtn', /!important/).concat(find(s, '.lite.v2 .aibtn', /!important/));
  r.push(['降级帧实底：按钮青瓷浅 #D6E6E0、入口行实底 #FAF8F4（问1044 中性玻璃降级），非黑', lt.length >= 1 && lt.every(x => /#D6E6E0/.test(x.body)) && lt2.length >= 2 && lt.length + lt2.length >= 3 && lt2.every(x => /#FAF8F4/.test(x.body))]);
  const gr = find(s, '.entrow', /padding:8rpx/);
  r.push(['凹槽：.entrow padding 8rpx、半径 52rpx、中性底 rgba(60,50,40,.08)', gr.length > 0 && gr.every(x => /border-radius:52rpx/.test(x.body) && /rgba\(60,50,40,\.08\)/.test(x.body)) && find(s, '.entrow', /gap:0/).length > 0]);
  const sl = find(s, '.entrow .pbtn.main');
  r.push(['滑块：白玻璃渐变、青瓷字 var(--cel-ink)、字重 600，无黑', sl.length > 0 && sl.every(x => /rgba\(255,255,255,\.95\)/.test(x.body) && /color:var\(--cel-ink\)/.test(x.body) && /font-weight:600/.test(x.body) && !BLACK.test(x.body))]);
  const it = find(s, '.entrow .pbtn', /height:88rpx/);
  r.push(['分段项高 88rpx（热区）、半径 44rpx、透底', it.length > 0 && it.every(x => /height:88rpx/.test(x.body) && /border-radius:44rpx/.test(x.body) && /background:transparent/.test(x.body))]);
  r.push(['.lite 凹槽/滑块有降级帧', find(s, '.lite .entrow').length > 0 && find(s, '.lite .entrow .pbtn.main').length > 0]);
  const rpx = [...s.matchAll(/\.entrow[^{}]*\{([^{}]*)\}/g)].map(x => x[1]).join(';');
  const bad = [...rpx.matchAll(/(?:padding|height|line-height|margin[-a-z]*)\s*:\s*(\d+)rpx/g)].filter(x => +x[1] % 8);
  r.push(['入口分段 rpx 间距/高度取 8 的倍数', bad.length === 0]);
  return r;
}
for (const f of FILES) { console.log(f); for (const [m, c] of check(rd(f))) ok(c, m); }
console.log('\n══ 反证 ══');
for (const f of FILES) {
  const s = rd(f);
  ok(check(s + '\n.aibtn{ background:linear-gradient(180deg,#3A3935,#21201C) !important; }').some(x => !x[1]), f + ' 注入旧黑色实心 → 转红');
  ok(check(s.replace('.v2 .entrow + .aibtn{margin-top:24rpx !important;}', '.v2 .entrow + .aibtn{margin-top:0rpx !important;}')).some(x => !x[1]), f + ' 入口行间距改 0 → 转红');
  ok(check(s.replace('.entrow .pbtn.main{', '.entrowX .pbtn.main{')).some(x => !x[1]), f + ' 撤滑块规则 → 转红');
  ok(check(s.replace('.lite.v2 .aibtn,.lite .v2 .aibtn{', '.liteX.v2 .aibtn,.liteX .v2 .aibtn{')).some(x => !x[1]), f + ' 撤入口行 v2 降级帧 → 转红');
  ok(check(s.replace(/rgba\(176,214,203,\.7\)/g, 'rgba(0,0,0,.7)')).some(x => !x[1]), f + ' 青瓷换色 → 转红');
  ok(check(s.replace('padding:8rpx;border-radius:52rpx', 'padding:6rpx;border-radius:52rpx')).some(x => !x[1]), f + ' 凹槽 padding 改 6rpx → 转红');
}
const app = rd('app.wxss'), pins = require('./chk_tokens_pins.json');
ok(/--cel-ink:#4A4F4E;/.test(app) && pins['page | --cel-ink'] === '#4A4F4E', '令牌 --cel-ink 值＝定稿 #4A4F4E，app.wxss 与钉值表一致');
ok(!/--cel-ink:#4A4F4E;/.test(app.replace('--cel-ink:#4A4F4E;', '--cel-ink:#1F5349;')), '反证：令牌改一位 → 判据转红');
// wxml：入口仍是 单车(main) / 多车(sub) 并排，且 pg-plan 与 plan 的 wxml 一致
const wx = rd('pages/plan/index.wxml'), wp = rd('pages/add-tool/pg-plan/index.wxml');
ok(/class="entrow(?: gcap full)?"><view class="(?:gcap-b )?pbtn main" data-m="single"[^>]*>单车<\/view><view class="(?:gcap-b )?pbtn sub" data-m="multi"[^>]*>多车<\/view>/.test(wx), 'plan.wxml 入口 单车 main／多车 sub');
ok(/class="entrow(?: gcap full)?"><view class="(?:gcap-b )?pbtn main" data-m="single"/.test(wp), 'pg-plan.wxml 同口径');
ok(!/<view class="aibtn[^"]*"[^>]*style=/.test(wx), '入口胶囊无行内黑底');
console.log(fail ? '\n❌ d5470 有 ' + fail + ' 处失败' : '\n✅ d5470 全过');
process.exit(fail ? 1 : 0);
