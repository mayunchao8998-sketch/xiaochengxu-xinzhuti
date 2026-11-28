// 问001 守则：青瓷染色液态玻璃——不透明度≤.45、K 块里不写实心色背景、热区元素不加 overflow:hidden、亮边只走 ::before。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const K = require('./_kcheck.js');
const KF = ['app.wxss', 'pages/aiask/index.wxss', 'pages/aitrade/remind.wxss', 'pages/list/index.wxss', 'pages/remindcfg/index.wxss', 'pages/plan/index.wxss', 'pages/approve/aisug/index.wxss', 'pages/opsfix/merge.wxss', 'pages/opsfix/phone.wxss', 'pages/opsfix/plan.wxss', 'pages/opsfix/transfer.wxss', 'components/remind-strip/index.wxss', 'components/loss-confirm/index.wxss', 'pages/add-tool/pg-plan/index.wxss', 'pages/add-tool/pg-settle/index.wxss'];
const kblock = s => { const i = s.indexOf('问001 K 系列青瓷'); return i < 0 ? '' : s.slice(i); };
const HOT = /(^|[ ,])\.(sg|pl|ic|sbtn|chip|fchip|expbtn|go2|bigbtn)(\.|:|,| |\{|$)/;
const checks = {
  alpha: s => { const t = (s.match(/--kg[psf]:[^;]*/g) || []).join(' '); const a = [...t.matchAll(/rgba\((?:92,170,172|66,146,150),(\.?\d*\.?\d+)\)/g)].map(m => +m[1]); return a.length >= 6 && a.every(x => x <= .45); },
  solid: s => rules => true,
};
let fail = 0; const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { fail++; console.log('  ✗ ' + m); } };
const appS = K.read('app.wxss');
const tokenAlpha = s => { const t = (s.match(/--kg[psf]:[^;]*/g) || []).join(' '); const a = [...t.matchAll(/rgba\((?:92,170,172|66,146,150),(\.?\d*\.?\d+)\)/g)].map(m => +m[1]); return a.length >= 6 && a.every(x => x <= .45); };
ok(tokenAlpha(appS), '青瓷三档 6 个染色不透明度全 ≤ .45');
ok(!tokenAlpha(appS.replace('--kgp:linear-gradient(158deg,rgba(92,170,172,.34)', '--kgp:linear-gradient(158deg,rgba(92,170,172,.9)')), '反证：把主档改成 .9 实心 → 报红');
// 表格粘性首列（rgrid 表格卡 .acard .tbc:first-child，滚动时要不透明底盖住后面的格，问164 保留的内容容器）不是 K 系列胶囊底；该规则在 HEAD 本就位于 K 块起点之后但被 K 块起点前移误卷入，这里只豁免「选择器恰为 .acard .tbc:first-child 且体内含 position:sticky，或其 .page.incog 暗色覆盖（前提是亮色那条仍是 sticky）」的规则，其余实心色背景照报
const STICKY_COL = r => (r.sels.every(x => x === '.acard .tbc:first-child') && /position:\s*sticky/.test(r.body)) || (r.sels.every(x => x === '.page.incog .acard .tbc:first-child') && K.rules(K.read('pages/aiask/index.wxss')).some(q => q.sels.every(x => x === '.acard .tbc:first-child') && /position:\s*sticky/.test(q.body)));
// 清红二1102 项8（审核授权 11-02）：aiask 开关「开」态 .p4sw.on（iOS 开关轨道，青瓷深 #1F5A5C 实底）豁免——只认选择器恰为 .p4sw.on 一项、且底色恰为 #1F5A5C；阈值不动
const P4SW_ON = r => r.sels.length === 1 && r.sels[0] === '.p4sw.on' && /^\s*background:#1F5A5C;\s*$/.test(r.body);
// 清红三1102 项1（审核转 Fable 裁，11-02）：定稿实心底改精确豁免，不再靠 PURE-OK 注释——每条＝文件＋选择器（整组、顺序一致）＋底色，三者全对才放过；换色、加限定、并列别的选择器都红
const SOLID_OK = [
  ['pages/aiask/index.wxss', ['.page.v8.seg-today'], '#F3F2EF', '问435 今天先办页底（白之一）'],
  ['pages/aiask/index.wxss', ['.page.v8 .tdy .ent'], '#FFFFFF', '问435 入口行白'],
  ['pages/aiask/index.wxss', ['.page.v8 .tdy .tcard'], '#FFFFFF', '问435 提醒卡白'],
  ['pages/aiask/index.wxss', ['.page.v8:not(.incog) .toar::before'], '#3A3D40', '问440 箭头杆（41e2ef7ca 落地B1）'],
  ['pages/aiask/index.wxss', ['.page.v8:not(.incog) .tcg', '.page.v8:not(.incog) .doc'], '#FFFFFF', '问412 数格卡与文稿卡'],
  ['pages/aiask/index.wxss', ['.page.v8:not(.incog) .tcg .tbc:first-child'], '#FFFFFF', '问412 首列'],
  ['pages/aiask/index.wxss', ['.thkd .tkstop'], '#FFFFFF', '问411 甲 停止钮（0e5e0b46b）'],
  ['pages/aiask/index.wxss', ['.sheet.p438'], '#F1F0ED', '问438 添加半屏'],
  ['pages/aiask/index.wxss', ['.p438 .p4x'], '#FFFFFF', '问438 添加半屏'],
  ['pages/aiask/index.wxss', ['.p438 .p4b'], '#FFFFFF', '问438 添加半屏'],
  ['pages/aiask/index.wxss', ['.p4r'], '#FFFFFF', '问438 添加半屏'],
  ['pages/aiask/index.wxss', ['.p4k'], '#FFFFFF', '问438 开关圆钮'],
  ['pages/plan/index.wxss', ['.v2 .vc-card'], '#FFFFFF', '问351／问267 白中性车卡'],
  ['pages/plan/index.wxss', ['.v2 .vc-plate'], '#FFFFFF', '问351／问267 车牌白'],
  ['pages/plan/index.wxss', ['.dbb.on::before'], '#FFFFFF', '问351／问267 同 .dbb.on'],
  ['pages/plan/index.wxss', ['.v2 .pf-rest .dbb.on::before'], '#FFFFFF', '问351／问267 同 .dbb.on（选择器随问1093 起加了 .v2 .pf-rest 限定）'],
  ['pages/plan/index.wxss', ['.pstrip'], '#CBD5CA', '问1093-04 入口条定稿取色（预览取色规格登记）'],
  ['pages/add-tool/pg-plan/index.wxss', ['.v2 .vc-card'], '#FFFFFF', '问351／问267 白中性车卡'],
  ['pages/add-tool/pg-plan/index.wxss', ['.v2 .vc-plate'], '#FFFFFF', '问351／问267 车牌白'],
  ['pages/add-tool/pg-plan/index.wxss', ['.dbb.on::before'], '#FFFFFF', '问351／问267 同 .dbb.on'],
  ['pages/add-tool/pg-plan/index.wxss', ['.v2 .pf-rest .dbb.on::before'], '#FFFFFF', '问351／问267 同 .dbb.on（选择器随问1093 起加了 .v2 .pf-rest 限定）'],
  ['pages/add-tool/pg-plan/index.wxss', ['.pstrip'], '#CBD5CA', '问1093-04 入口条定稿取色（预览取色规格登记）'],
  ['pages/aiask/index.wxss', ['.pkc.on::after'], '#4A4F4E', '问807 勾图标（问1255-02 86704a0d7 起青底字改深灰 #4A4F4E，问1276-03 重钉确切值）：背景只是遮罩的填色，-webkit-mask 裁成勾形，不是色块'],
  ['pages/aiask/index.wxss', ['.rmbox .q .qkb'], '#9A9DA2', '问923 今天先办状态小竖标（灰）'],
  ['pages/aiask/index.wxss', ['.rmbox .q.tn-rose .qkb'], '#D24B3E', '问923 今天先办状态小竖标（亏损留红）'],
  ['pages/list/index.wxss', ['.bl-ud'], '#5CAAAC', '问1015／问1027 单位小圆点（12rpx）'],
  ['pages/list/index.wxss', ['.bl-ud.b'], '#E5964A', '问1015／问1027 单位小圆点（12rpx）'],
  ['pages/list/index.wxss', ['.bl-ud.c'], '#5B7FE0', '问1015／问1027 单位小圆点（12rpx）'],
];
const BGRE = /(?:^|[;\s])background(?:-color)?:\s*(#[0-9a-fA-F]{3,8})/g;
const solidOk = (f, r, tbl) => { const hit = (tbl || SOLID_OK).find(e => e[0] === f && e[1].join('|') === r.sels.join('|')); if (!hit) return false; const cs = [...r.body.matchAll(BGRE)].map(m => m[1]); return cs.length > 0 && cs.every(c => c === hit[2]); };
const solidBg = (s, f, tbl) => K.rules(kblock(s)).filter(r => !STICKY_COL(r) && !P4SW_ON(r) && !solidOk(f, r, tbl) && !r.sels.some(x => /\.lite/.test(x)) && /(^|;)\s*background(-color)?:\s*#[0-9a-fA-F]{3,8}/.test(r.body));
const solidBgA = s => solidBg(s, 'pages/aiask/index.wxss');
const overHot = s => K.rules(kblock(s)).filter(r => r.sels.some(x => HOT.test(x) && !/::/.test(x)) && /overflow:\s*hidden/.test(r.body));
const edgeAfter = s => K.rules(kblock(s)).filter(r => r.sels.some(x => /::after$/.test(x)) && /var\(--kep\)|var\(--kec\)/.test(r.body));
for (const f of KF) {
  const s = K.read(f), b = kblock(s);
  ok(b.length > 0, f + ' 有 K 块');
  if (f === 'app.wxss') continue;
  ok(solidBg(s, f).length === 0, f + ' K 块非 lite 规则无实心色背景');
  ok(overHot(s).length === 0, f + ' K 块热区元素不加 overflow:hidden');
  ok(edgeAfter(s).length === 0, f + ' K 块亮边不占 ::after（热区）');
}
// 反证：往一个 K 块里注入违规，三个判断各自转红
const aiask = K.read('pages/aiask/index.wxss');
ok(solidBgA(aiask + '\n.page.v8 .tbtn2{ background:#5E785E; }').length > 0, '反证：注入实心色背景 → 报红');
ok(solidBgA(aiask + '\n.acard .tbc:first-child{ background:#F2F0EC; }').length > 0, '反证：非 sticky 的同选择器实心底 → 报红（豁免只认 position:sticky）');
ok(solidBgA(aiask + '\n.acard .tbc:nth-child(2){ position:sticky; background:#F2F0EC; }').length > 0, '反证：sticky 但选择器不是首列 → 报红');
ok(solidBgA(aiask + '\n.page.v8 .p4sw.on{ background:#1F5A5C; }').length > 0, '反证：.p4sw.on 前加限定（非精确选择器）的实心底 → 报红');
ok(solidBgA(aiask + '\n.p4sw.on,.p4x{ background:#1F5A5C; }').length > 0, '反证：.p4sw.on 与别的选择器并列的实心底 → 报红');
ok(solidBgA(aiask + '\n.p4sw.on{ background:#3A3D40; }').length > 0, '反证：.p4sw.on 换成别的实心色（不是青瓷深 #1F5A5C）→ 报红');
ok(solidBgA(aiask.rg('.p4sw.on{ background:#1F5A5C; }', '.p4sw.on{ background:#1F5A5C; color:#FFFFFF; }')).some(r => r.sels[0] === '.p4sw.on'), '反证：.p4sw.on 规则体夹带别的声明 → 报红（豁免只认这一条原样）');
const PLAN_WHITE_F = ['pages/plan/index.wxss', 'pages/add-tool/pg-plan/index.wxss'];
const PLAN_WHITE_SEL = ['.v2 .vc-card', '.v2 .vc-plate', '.dbb.on::before', '.v2 .pf-rest .dbb.on::before'];
// 清红三1102 项2 反证：plan／pg-plan 三条白底豁免——换色、加限定词、并列选择器、夹第二条背景、挪到别的文件、只靠 PURE-OK 注释，都必须报红
for (const pf of PLAN_WHITE_F) {
  const ps = K.read(pf);
  ok(solidBg(ps, 'x').length === 4 && solidBg(ps, pf).length === 0, '撤修反证：' + pf + ' 去掉豁免（不传文件名）→ 恰报红那四条（白三条＋.pstrip；.vc-plate 白底随问991 删死规则已不在源码，豁免留着当探针）；带豁免 → 零条');
  for (const sel of PLAN_WHITE_SEL) {
    ok(solidBg(ps + '\n' + sel + '{ background:#FFFFFE !important; }', pf).length > 0, '反证：' + pf + ' ' + sel + ' 换色 #FFFFFE → 报红');
    ok(solidBg(ps + '\n' + sel + '{ background:#ffffff; }', pf).length > 0, '反证：' + pf + ' ' + sel + ' 写成小写 #ffffff（非严格相等）→ 报红');
    ok(solidBg(ps + '\n.page ' + sel + '{ background:#FFFFFF; }', pf).length > 0, '反证：' + pf + ' ' + sel + ' 前加限定词 → 报红');
    ok(solidBg(ps + '\n' + sel + ', .vc-x{ background:#FFFFFF; }', pf).length > 0, '反证：' + pf + ' ' + sel + ' 与别的选择器并列 → 报红');
    ok(solidBg(ps + '\n' + sel + '{ background:#FFFFFF; background-color:#1F5A5C; }', pf).length > 0, '反证：' + pf + ' ' + sel + ' 夹第二条实心背景 → 报红');
    ok(solidBg(aiask + '\n' + sel + '{ background:#FFFFFF; }', 'pages/aiask/index.wxss').length > 0, '反证：' + sel + ' 白底挪到 aiask（非 plan／pg-plan）→ 报红');
  }
  ok(solidBg(ps + '\n.v2 .vc-tag{ background:#3A3D40 /* PURE-OK */; }', pf).length > 0, '反证：' + pf + ' 别的选择器只带 PURE-OK 注释 → 照报红（探针不认注释）');
}
ok(overHot(aiask + '\n.page.v8 .sg.on{ overflow:hidden; }').length > 0, '反证：热区元素加 overflow:hidden → 报红');
ok(edgeAfter(aiask + '\n.page.v8 .pl::after{ box-shadow:var(--kec); }').length > 0, '反证：亮边画在 ::after → 报红');

// 精确豁免的反证（逐类：换色、加限定、并列别的选择器、同选择器换文件）
{
  for (const [pf2, sel, col] of [['pages/plan/index.wxss', '.pstrip', '#CBD5CA'], ['pages/aiask/index.wxss', '.pkc.on::after', '#4A4F4E'], ['pages/aiask/index.wxss', '.rmbox .q .qkb', '#9A9DA2'], ['pages/list/index.wxss', '.bl-ud.b', '#E5964A']]) {
    const t2 = K.read(pf2);
    ok(solidBg(t2 + '\n' + sel + '{ background:#EEEEEE; }', pf2).length > 0, '反证（问1104-32 新增豁免项）：' + pf2 + ' ' + sel + ' 换色 → 报红');
    ok(solidBg(t2 + '\n.x ' + sel + '{ background:' + col + '; }', pf2).length > 0, '反证（问1104-32 新增豁免项）：' + pf2 + ' ' + sel + ' 前加限定 → 报红');
    ok(solidBg(t2 + '\n' + sel + ',.foo{ background:' + col + '; }', pf2).length > 0, '反证（问1104-32 新增豁免项）：' + pf2 + ' ' + sel + ' 并列别的选择器 → 报红');
  }
  const A = 'pages/aiask/index.wxss';
  ok(solidBg(aiask + '\n.page.v8 .tdy .ent{ background:#EEEEEE; }', A).length > 0, '反证：.tdy .ent 换色（非 #FFFFFF）→ 报红');
  ok(solidBg(aiask + '\n.x .page.v8 .tdy .ent{ background:#FFFFFF; }', A).length > 0, '反证：.tdy .ent 前加限定 → 报红');
  ok(solidBg(aiask + '\n.page.v8 .tdy .ent,.foo{ background:#FFFFFF; }', A).length > 0, '反证：.tdy .ent 与别的选择器并列 → 报红');
  ok(solidBg(aiask + '\n.p4k{ background:#FFFFFF; }\n.p4kk{ background:#FFFFFF; }', A).length > 0, '反证：不在表里的新选择器同色白底 → 报红');
  ok(solidBg(aiask + '\n.p4r{ background:#3A3D40; }', A).length > 0, '反证：.p4r 换色 → 报红');
  ok(solidBg(K.read('pages/plan/index.wxss') + '\n.v2 .vc-card{ background:#EEEEEE; }', 'pages/plan/index.wxss').length > 0, '反证：.v2 .vc-card 换色 → 报红');
  ok(solidBg(K.read('pages/plan/index.wxss') + '\n.v2 .vc-card{ background:#FFFFFF; }', 'pages/aiask/index.wxss').length > 0, '反证：同选择器同色但换文件（不在表里）→ 报红');
  ok(solidBg(aiask + '\n.page.v8 .tdy .ent{ background:#FFFFFF; }\n.page.v8 .tdy .ent{ background:#EEEEEE; }', A).length > 0, '反证：同选择器第二条规则换色 → 报红');
}
console.log(fail ? `❌ d2586 有 ${fail} 处失败` : '✅ d2586 全过');
process.exit(fail ? 1 : 0);
