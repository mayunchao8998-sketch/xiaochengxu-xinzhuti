// d3620 · 问088 L342 换成补救入口：回答下方写当前路由标＋「换成研判／换成导出」，点了带 asMode 同问句重答，服务端按指定类型走不再自动判
// 正例＋反证（撤掉改动断言变红）。末行「共 N 项，通过 M，失败 K」
'use strict';
const path = require('path'), fs = require('fs');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const J = 'miniprogram/pages/aiask/index.js', W = 'miniprogram/pages/aiask/index.wxml', S = 'miniprogram/pages/aiask/index.wxss', I = 'cloudfunctions/ai/index.js';
const PW = 'miniprogram/pages/aiask/components/pick-list/index.wxss', PK = 'miniprogram/pages/aiask/pk.js';
// 10-29 问168（用户看过三张预览说「开工」）：换成研判／导出的胶囊并进 pick-list 选项行（无底无线、整行可点，act:'mode'），路由标 .x342tag 留在最新回答下；旧 swapMode／modeAlts／.x342sw 已不存在，下面每条按新结构重钉
function suite(j, w, s, i, pw, pk) {
  const out = [], put = (c, m) => out.push([!!c, m]);
  put(/if \(o\.act === 'mode'\) \{[\s\S]*?mark\(\); this\._verNext = m\.vg \|\| m\.id;\s*this\.run\(Object\.assign\(\{\}, m\.req, \{ asMode: o\.mode \}\), null\);/.test(j), '前端：换成＝同一问句 req 加 asMode，并进同一组版本重答（复用 run 通道，经 pick-list 的 act:mode）');
  put(/tapPick\(e\) \{\s*if \(this\.data\.thinking \|\| this\.data\.typing\) return;/.test(j) && /MODE3\.indexOf\(o\.mode\) < 0\) return;/.test(j) && /!this\.mine\(m\) \|\| !m\.req/.test(j), '前端：只认三种类型，思考中、打字中、非本人消息不重答');
  // 11-01 问401 甲版（用户看过预览）：回答尾巴的「查数」路由标 .x342 与 pick-list 里的「改成…」模式行都去掉；换模式只走「重新回答」菜单（rtMenuPick 带 asMode、并进同一组版本）；候选、追问、去哪页照旧由 pick-list 出。原 15～18 按新结构重钉（更严：多钉了菜单三项与版本组）
  put(/mode: MODE3\.indexOf\(d\.mode\) >= 0 \? d\.mode : ''/.test(j) && !/modes: MODE3/.test(j) && !/parts\.modes/.test(pk) && !/act: 'mode'/.test(pk) && /\(parts\.cands \|\| \[\]\)\.forEach/.test(pk) && /\(parts\.fups \|\| \[\]\)\.forEach/.test(pk) && /add\('去价格页', \{ act: 'go'/.test(pk), '前端：回答仍记路由类型（菜单标当前项用）；pk.local 不再出模式行，候选、追问、去哪页照出');
  put(!/x342/.test(w) && /<pick-list [^>]*pk="\{\{item\.pk\}\}"[^>]*bindpick="tapPick"/.test(w) && /<view class="rtm-r" wx:for="\{\{rtModes\}\}"[^>]*catchtap="rtMenuPick"/.test(w) && /rtModes: \['研判', '查数', '导出'\]/.test(j), '页面：回答下不再挂路由标；换模式只在「重新回答」菜单（研判／查数／导出三项）；候选、追问仍由 pick-list 承接并绑 tapPick');
  put(/rtMenuPick\(e\) \{[\s\S]*?MODE3\.indexOf\(md\) < 0 \|\| this\.data\.thinking \|\| this\.data\.typing \|\| !this\.mine\(m\) \|\| !m\.req\) return;[\s\S]*?if \(m\.kind === 'answer'\) this\._verNext = m\.vg \|\| m\.id;\s*this\.run\(Object\.assign\(\{\}, m\.req, \{ asMode: md \}\), null\);/.test(j), '前端：「重新回答」菜单换模式＝同一问句 req 加 asMode，并进同一组版本；思考中、打字中、非本人不重答');
  put(/\.pk-r \{[^}]*min-height: 88rpx/.test(pw) && !/background\s*:\s*(?!none|transparent)/.test(pw.split('/* 问1191 提问卡')[0]) && !/x342/.test(s), '样式：选项行热区 88rpx、无底；路由标样式已删净');
  put(/const exWanted = qq => \(ctx\.modeForced \? ctx\.mode === '导出' : asst\.EXPORT_RE\.test/.test(i), '服务端：指定了类型就按指定放行导出，没指定仍按字面');
  put(!/!asst\.EXPORT_RE\.test\(/.test(i), '服务端：导出闸门全部走 exWanted，没有残留的字面判');
  put(/\(ctx\.modeForced \? \(\{ '查数': 'fast', '研判': 'slow' \}\)\[ctx\.mode\] : ''\)/.test(i), '服务端：指定查数／研判就按快慢思考走');
  put(/mode: \(q0 && ctx\.mode\) \|\| undefined, modeForced:/.test(i), '服务端：回答交回 mode 与 modeForced');
  return out;
}
const j0 = R(J), w0 = R(W), s0 = R(S), i0 = R(I), pw0 = R(PW), pk0 = R(PK);
suite(j0, w0, s0, i0, pw0, pk0).forEach(([c, m]) => ok(c, m));
// 判定函数行为（modeauto 本体不改）
const MA = require(path.join(__dirname, '..', 'cloudfunctions/ai/modeauto.js'));
const ex = /导出|导成|表格|下载|[Ee]xcel|发我文件/;
ok(MA.classify('盘螺昨天发了几车', '导出', { exportRe: ex }).mode === '导出' && MA.classify('盘螺昨天发了几车', '导出', { exportRe: ex }).forced === true, '指定导出：问句没有导出字样也判导出，标记为指定');
ok(MA.classify('导出库存表', '查数', { exportRe: ex }).mode === '查数', '指定查数：问句带导出字样也按查数');
ok(MA.classify('为什么压库', '', { exportRe: ex }).forced === false, '没指定：自动判，不算指定');
ok(MA.classify('x', '乱写', {}).forced === false, '乱写的类型不认');
// 路由标取名：定稿写「查数」。取名表在 modeauto.MODES（服务端），前端 MODE3 同三项；查库存这类问句判成「查数」，不是「问答」
const loadMA = src => { const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, require); return m.exports; };
const nameSuite = src => {
  const ma = loadMA(src), slow = /对比|比较|相比|为什么|为何|原因|怎么(会|回事)|分析|研判|复核/;
  const out = [];
  out.push([ma.MODES.join() === '查数,研判,导出', '路由标取名表：查数、研判、导出']);
  out.push([['三级螺纹 25 还剩几吨', '查库存', '盘螺昨天发了几车'].every(q => ma.classify(q, '', { exportRe: ex, slowRe: slow }).mode === '查数'), '查库存类问句的路由标＝「查数」']);
  out.push([ma.classify('导出库存表', '', { exportRe: ex, slowRe: slow }).mode === '导出' && ma.classify('为什么压库', '', { exportRe: ex, slowRe: slow }).mode === '研判', '导出、研判照定稿名']);
  out.push([ma.modeAlts('查数').join() === '换成研判,换成导出', '查数时给「换成研判」「换成导出」']);
  return out;
};
const maSrc = R('cloudfunctions/ai/modeauto.js');
nameSuite(maSrc).forEach(([c, m]) => ok(c, m));
ok((/const MODE3 = \[([^\]]*)\]/.exec(j0) || [])[1] === "'查数', '研判', '导出'" && !/'问答'/.test(j0 + w0 + i0), '前端 MODE3 与服务端同三项，页面和服务端都没有「问答」这个标');
const bad = [
  ['点了换成不带 asMode', () => suite(j0.replace('{ asMode: o.mode }', '{}'), w0, s0, i0, pw0, pk0)],
  ['不并进同一组', () => suite(j0.replace('mark(); this._verNext = m.vg || m.id;\n      this.run(Object.assign({}, m.req, { asMode', 'mark();\n      this.run(Object.assign({}, m.req, { asMode'), w0, s0, i0, pw0, pk0)],
  ['页面去掉换成项承接（pick-list 不绑 tapPick）', () => suite(j0, w0.split('bindpick="tapPick"').join(''), s0, i0, pw0, pk0)],
  ['热区缩小', () => suite(j0, w0, s0, i0, pw0.replace('min-height: 88rpx', 'min-height: 64rpx'), pk0)],
  ['路由标回到回答下', () => suite(j0, w0.replace('<pick-list ', '<view class="x342"></view><pick-list '), s0, i0, pw0, pk0)],
  ['菜单换模式不并进同一组', () => suite(j0.replace("if (m.kind === 'answer') this._verNext = m.vg || m.id;\n    this.run(Object.assign({}, m.req, { asMode: md })", "this.run(Object.assign({}, m.req, { asMode: md })"), w0, s0, i0, pw0, pk0)],
  ['菜单换模式不带 asMode', () => suite(j0.replace('{ asMode: md }', '{}'), w0, s0, i0, pw0, pk0)],
  ['追问不再进选项', () => suite(j0, w0, s0, i0, pw0, pk0.replace('(parts.fups || []).forEach', '([]).forEach'))],
  ['改成实心色块', () => suite(j0, w0, s0, i0, pw0.replace('.pk-r { display: flex;', '.pk-r { background: #fff; display: flex;'), pk0)],
  ['服务端导出闸门退回字面判', () => suite(j0, w0, s0, i0.replace('!exWanted(q0)', '!asst.EXPORT_RE.test(q0)'), pw0, pk0)],
  ['服务端不再交回 mode', () => suite(j0, w0, s0, i0.replace('mode: (q0 && ctx.mode) || undefined', 'xx: 1'), pw0, pk0)],
  ['服务端指定研判不走慢思考', () => suite(j0, w0, s0, i0.replace("'研判': 'slow'", "'研判': 'fast'"), pw0, pk0)],
  ['模式行回到 pick-list', () => suite(j0, w0, s0, i0, pw0, pk0.replace("  return opts.length", "  (parts.modes || []).forEach(m => add('改成' + m, { act: 'mode', mode: m, tone: 'mute' }));\n  return opts.length"))]
];
bad.push(['路由标改叫问答', () => nameSuite(maSrc.split("'查数'").join("'问答'"))]);
bad.forEach(([n, f]) => { let r; try { r = f(); } catch (e) { r = [[false]]; } ok(r.some(x => !x[0]), '反证：' + n + ' → 变红'); });
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
