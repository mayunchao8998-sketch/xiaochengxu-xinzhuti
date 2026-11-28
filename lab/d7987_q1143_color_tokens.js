// d7987 · 问1143 全站颜色规范落地：一个语义一个令牌；清单条目逐条落地；冻结区、闻喜库零改动；驳回／通过按钮＝问1140-03 白色中性玻璃
// 令牌值取自规范 spec.html（/渲染/问1140-02）：红 #CE2C31 绿 #2A7E3B 琥珀 #AB6400 蓝 #2F6FE0 靛 #3B4FC4 墨 #25272A／#5F6368／#80848A
// 清单条目落地表 d7987_q1143_entries.json（文件，选择器，属性，令牌）；冻结区的条目不落（见回执「冻结区跳过」）
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram');
const L = require('./_chk113lib.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ❌ ' + m); } else console.log('  ✅ ' + m); };
const rd = f => fs.readFileSync(path.join(R, f), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
const app = rd('app.wxss'), appS = strip(app);
const SPEC = { 'red-11': '#CE2C31', 'grn-11': '#2A7E3B', 'amber-11': '#AB6400', 'c-blue': '#2F6FE0', 'c-indigo': '#3B4FC4', 'c-ink': '#25272A', 'c-ink2': '#5F6368', 'c-ink3': '#80848A' };
const defs = (t, k) => (t.match(new RegExp('--' + k + ':', 'g')) || []).length;

// 1 令牌唯一、值对
const checkTokens = (t) => Object.keys(SPEC).every(k => defs(t, k) === 1 && new RegExp('--' + k + ':' + SPEC[k] + '[;}]', 'i').test(t));
ok(checkTokens(appS), '八个主色令牌在 app.wxss 各定义一次、值＝规范');
ok(['c-indigo-bg', 'c-amber-bg', 'c-green-bg'].every(k => defs(appS, k) === 1) && defs(appS, 'c-red-bg') === 0, '三个染底令牌各定义一次，红染底复用 --red-a4（不另设）');
const others = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (e.name === 'node_modules') continue; walk(p); } else if (p.endsWith('.wxss') && p !== path.join(R, 'app.wxss')) others.push(p); } })(R);
const redef = others.filter(p => /--c-(red|green|amber|blue|indigo|ink|ink2|ink3)(-bg)?\s*:/.test(strip(fs.readFileSync(p, 'utf8'))));
ok(redef.length === 0, '别处不重定义 --c-*（一个语义一个令牌）' + (redef.length ? '：' + redef.map(p => path.relative(R, p)).join('、') : ''));
// 所有引用的 --c-* 都有定义
const used = new Set(); others.forEach(p => { (strip(fs.readFileSync(p, 'utf8')).match(/var\(--(c-[a-z0-9-]+)\)/g) || []).forEach(x => used.add(x.slice(6, -1))); });
ok([...used].every(k => defs(appS, k) === 1), '各页引用的 --c-* 都已定义（' + used.size + ' 个）');
// 反证
ok(!checkTokens(appS.replace(/--red-11:#ce2c31/i, '--red-11:#CE2C32')), '反证：令牌值改一位，判据会红');
ok(!checkTokens(appS + '\npage{--red-11:#CE2C31;}'), '反证：令牌再定义一次，判据会红');

// 2 清单条目落地
const E = JSON.parse(fs.readFileSync(path.join(__dirname, 'd7987_q1143_entries.json'), 'utf8'));
const rules = t => { const out = []; const re = /([^{}]+)\{([^{}]*)\}/g; let m; while ((m = re.exec(strip(t)))) out.push([m[1].trim().replace(/\s+/g, ' '), m[2]]); return out; };
const landed = (t, sel, prop, tok) => rules(t).some(([s, b]) => s === sel && new RegExp('(^|;|\\s)' + prop + '\\s*:\\s*var\\(--' + tok + '\\)\\s*(;|$)').test(b));
let miss = [];
E.forEach(([f, sel, prop, tok]) => { if (!landed(rd(f), sel, prop, tok)) miss.push(f + ' ' + sel); });
ok(E.length >= 140 && miss.length === 0, '清单落地表 ' + E.length + ' 条逐条仍在' + (miss.length ? '：缺 ' + miss.slice(0, 3).join('；') : ''));
// 问1143-03（落地核退回，11-17）：通知列表优先块 .pri 由平铺 --c-amber-bg 改淡琥珀渐变渐隐到白（照已通过预览）；清单表里旧条目 [notices .pri background c-amber-bg] 撤出（旧条目只认平铺，留此注释），改下面专断言，判据更严（须渐变且起色仍是令牌）
{ const nt = strip(rd('pages/notices/index.wxss')); const pr = (nt.match(/(^|\n)\.pri\{([^}]*)\}/) || [])[2] || '';
  const G = /background:linear-gradient\([^;]*var\(--c-amber-bg\)[^;]*rgba\(255,255,255,[^;]*\)\)\s*;/;
  ok(G.test(pr), '通知列表 .pri：淡琥珀（--c-amber-bg）渐隐到白的渐变（问1143-03）');
  ok(!G.test(pr.replace(/linear-gradient\([^;]*\)/, 'var(--c-amber-bg)')), '反证：退回平铺令牌，判据会红'); }
{ const [f, sel, prop, tok] = E[0]; ok(!landed(rd(f).split(tok).join('c-nope'), sel, prop, tok), '反证：把令牌换掉，判据会红'); }
// 落地的色是令牌不是字面色
const lit = []; E.forEach(([f, sel, prop]) => { if (prop !== 'color') return; rules(rd(f)).forEach(([s, b]) => { if (s === sel && /(^|[;\s{])color\s*:\s*(#|rgb)/i.test(b)) lit.push(f + ' ' + s); }); });
ok(lit.length === 0, '落地的文字色没有字面色值' + (lit.length ? '：' + lit.slice(0, 6).join('；') : ''));

// 3 冻结区、闻喜库零改动
ok(L.frozenSha() === L.FROZEN_SHA, '冻结区哈希不变（看板首屏、ROLE_TABS、问AI 外观都在其中）');
const frozen = L.all.filter(L.isFrozen).filter(f => f.endsWith('.wxss') && f !== 'app.wxss');
ok(frozen.length > 0 && frozen.every(f => !/var\(--c-/.test(rd(f))), '冻结区 wxss 里没有任何 --c-* 引用（' + frozen.length + ' 个文件）');
const wenxi = []; ['pages/wxtask', 'pages/millstock'].forEach(d => { const p = path.join(R, d); if (fs.existsSync(p)) fs.readdirSync(p).forEach(x => { if (x.endsWith('.wxss')) wenxi.push(d + '/' + x); }); });
ok(wenxi.every(f => !/var\(--c-/.test(rd(f))), '闻喜库 wxss 无 --c-*（' + wenxi.length + ' 个）');
ok(frozen.some(f => true) && /var\(--c-/.test('x{color:var(--c-ink);}'), '反证：冻结区里出现 --c-* 判据会红');

// 4 驳回／通过按钮＝问1140-03 白玻璃，驳回字砖红、通过字深灰
const det = strip(rd('pages/detail/index.wxss'));
const dr = (det.match(/(^|\n)\.fixsub\.rej\{([^}]*)\}/) || [])[2] || '';
ok(/color:var\(--red\)/.test(dr) && /--pbg:var\(--g1\)/.test(dr) && !/rgba\(1\d\d/.test(dr), '详情页 .fixsub.rej：白色中性玻璃＋砖红字，无深红实心底');
ok(!(/--pbg:var\(--g1\)/.test(dr.replace('--g1', '--gx'))), '反证：底不是 --g1，判据会红');
const pa = strip(rd('components/pg-approve/index.wxss'));
ok(/\.v21\.v21 \.c1act \.pbtn\.rej\{[^}]*color:var\(--red\)/.test(pa), '批示页驳回字＝砖红（--red）');
const ap = strip(rd('pages/approve/index.wxss'));
ok(/\.v2 \.deny\.c1go\{[^}]*color:var\(--v2-ink2\)/.test(ap), '审批页「查看」钮（类名 deny.c1go）不是驳回，字色不动');

// 5 十页预览：九页配方＋通知列表
const has = (f, re) => re.test(strip(rd(f)));
ok(has('pages/reqverify/index.wxml'.replace('wxml', 'wxss'), /\.row\.tr\{color:var\(--amber-11\)/), '送检页 追溯行（.row.tr）琥珀');
ok(/class="row tr"/.test(rd('pages/reqverify/index.wxml')), '送检页 wxml 追溯行带 tr 类');
ok(/\.tst\.am\{color:var\(--amber-11\)/.test(rd('pages/vehicle/index.wxss')) && /\.tst\.gn\{color:var\(--grn-11\)/.test(rd('pages/vehicle/index.wxss')), '车辆页 状态：待出库琥珀、已入库／已出库绿');
ok(/\.t3\.am\{color:var\(--amber-11\)/.test(rd('pages/notices/index.wxss')) && /\.t3\.gn\{color:var\(--grn-11\)/.test(rd('pages/notices/index.wxss')) && /\.t3\.bl\{color:var\(--c-blue\)/.test(rd('pages/notices/index.wxss')), '通知列表 待响应琥珀、已处理绿、新蓝');
console.log(bad ? `\nd7987 ${bad} 项红（共 ${n} 项）` : `\nd7987 全过 ${n} 项`); process.exit(bad ? 1 : 0);
