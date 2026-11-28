// 问572：提计划页真毛病两处——①规格框虚线原是 .cbrow::after 定死 top:84rpx，横穿文字；改为 .cbrow-bot 自己的上边线。
// ②.v2 .vB .vc-sub 的近白色压过后面的 sand-12，白底车卡上司机名看不见。
// 反证：D5932_MUT=after（虚线又定死 top）/ dashed（.cbrow-bot 又带虚线）/ white（司机名又近白）/ seal（wxml 加回 vc-seal 而样式不给深色）必须红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
let S = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'plan', 'index.wxss'), 'utf8');
const MUT = process.env.D5932_MUT || '';
if (MUT === 'after') S += "\n.cbrow::after{ content:''; position:absolute; left:40rpx; right:24rpx; top:84rpx; border-top:2rpx dashed var(--sand-a5); }";
if (MUT === 'white') S = S.replace('.v2 .vB .vc-sub{color:var(--sand-12);}', '.v2 .vB .vc-sub{color:var(--sand-1);}');
if (MUT === 'dashed') S += "\n.cbrow-bot{border-top:2rpx dashed var(--sand-a5);}";
// 问1104-33：.vc-seal 样式在问589⑤（002294d5a）随封章功能删除，页面不再渲染它；判据改为「wxml／js 里只要出现 vc-seal，就必须有深色规则」。
// seal 反证＝往 wxml 加回 vc-seal、样式不给色，必须红（原「替换近白」锚点已不存在，改按此实跑）
let W = ['index.wxml', 'index.js'].map(f => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'plan', f), 'utf8')).join('\n');
if (MUT === 'seal') W += '\n<text class="vc-seal">封</text>';
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('FAIL ' + m); } else console.log('ok   ' + m); };
ok(!/\.cbrow::after\s*\{/.test(S), '1 不再有定死 top 的 .cbrow::after 虚线');
// 问991 版二（用户令「整页去框去分隔线只留间距」）后，虚线已整条撤掉：.v2 .cbrow-bot 上边线为 0，任何帧的 .cbrow-bot 都不许再有虚线（接替原 2、3 条，比原判据更严）
ok(/\.v2 \.cbrow-bot\{[^}]*border-top:0 !important/.test(S) && !/\.cbrow-bot[^{}]*\{[^}]*dashed/.test(S), '2 .cbrow-bot 自己不带虚线上边线（现行：.v2 border-top:0）');
ok(!/\.cbrow(?:-bot)?[^{}]*\{[^}]*border-top:[^;}]*dashed/.test(S), '3 任何帧的 .cbrow／.cbrow-bot 都没有虚线上边线');
// 同特异度下后者赢：.v2 .vB .vc-sub 的最终色必须是深色
const last = sel => { const re = new RegExp('(?:^|[\\n,}\\s])' + sel.replace(/[.]/g, '\\.') + '\\s*\\{[^}]*?color:var\\(--(sand-\\d+)\\)', 'g'); let m, v = null; while ((m = re.exec(S))) v = m[1]; return v; };
const sub = last('.v2 .vB .vc-sub');
ok(sub && +sub.split('-')[1] >= 11, '4 .v2 .vB .vc-sub 色为深色 sand-11/12（现 ' + sub + '）');
const seal = last('.v2 .vB .vc-seal');
ok(!/vc-seal/.test(W) || (seal && +seal.split('-')[1] >= 11), '5 页面渲染 vc-seal 时 .v2 .vB .vc-seal 必须有深色规则（页面' + (/vc-seal/.test(W) ? '渲染了' : '未渲染') + '，现 ' + seal + '）');
ok(!/\.v2 \.vB \.vc-(sub|seal)\{[^}]*sand-1\)/.test(S), '6 白底车卡上没有近白 sand-1 文字');
process.exit(fail ? 1 : 0);
