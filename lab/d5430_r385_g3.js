// -*- coding: utf-8 -*-
// 问385 G3 返修静态针脚：385-01（dayin／request／pickup-tool／planexport 深灰头改青瓷染色玻璃）、385-02（导入完成黑按钮字可读）、
//   385-06（climit 去块级通栏线与批次间线）、问386①（库存明细货值：问1296-02 起本部、集采两本都带，自营和外部不带）、问393（货源闸旧前端回 UPDATE_MSG）。
// 用法：node lab/d5430_r385_g3.js   跑全部针脚，再逐条反证（改回→必须红）
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
const FILES = {
  dy: 'miniprogram/pages/dayin/index.wxss', rq: 'miniprogram/pages/request/index.wxss', pk: 'miniprogram/pages/pickup-tool/index.wxss', pe: 'miniprogram/pages/planexport/index.wxss',
  im: 'miniprogram/pages/import/index.wxss', cl: 'miniprogram/pages/climit/index.wxss',
  si: 'miniprogram/pages/saleinvoice/index.wxss', us: 'cloudfunctions/api/unitstock.js', api: 'cloudfunctions/api/index.js'
};
const rd = function () { const o = {}; Object.keys(FILES).forEach(function (k) { o[k] = fs.readFileSync(path.join(R, FILES[k]), 'utf8'); }); return o; };
const rule = function (t, sel) { const re = new RegExp('(^|[}/\\n])\\s*' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}', 'g'); let m, all = ''; while ((m = re.exec(t))) all += m[2] + ';'; return all; };
const TEAL = /rgba\(92,\s*170,\s*172/;
const DARK = /#59616A|rgba\(104,\s*112,\s*120|rgba\(92,\s*100,\s*107|#6B747C|#4E565D|rgba\(70,\s*76,\s*82/;
const PINS = [
  ['385-01 dayin：.tint 青瓷染色、深色字、无深灰底', function (f) { const r = rule(f.dy, '.tint'); return TEAL.test(r) && /var\(--cel-ink\)/.test(r) && !DARK.test(r) && !DARK.test(rule(f.dy, '.lite .tint')) && !DARK.test(rule(f.dy, '.lite .hero')) && /var\(--cel-ink\)/.test(rule(f.dy, '.hv')) ? '' : 'dayin 头块仍是深灰底或浅字'; }],
  ['385-01 request：.banner／.rqdone 青瓷染色、深色字', function (f) { const a = rule(f.rq, '.banner'), b = rule(f.rq, '.rqdone'); return TEAL.test(a) && TEAL.test(b) && !DARK.test(a) && !DARK.test(b) && !DARK.test(rule(f.rq, '.lite .rqdone')) && !DARK.test(rule(f.rq, '.lite .banner')) && /var\(--cel-ink\)/.test(rule(f.rq, '.b1')) && /var\(--cel-ink\)/.test(rule(f.rq, '.rqdt')) ? '' : 'request 头块仍是深灰底或浅字'; }],
  ['385-01 pickup-tool／planexport：.bp-hd 青瓷染色、深色字', function (f) { const bad = []; ['pk', 'pe'].forEach(function (k) { const t = f[k], tail = t.slice(t.lastIndexOf('问385-01')); if (!/问385-01/.test(t) || !TEAL.test(rule(tail, '.bp-hd')) || !/!important/.test(rule(tail, '.bp-hd')) || !TEAL.test(rule(tail, '.lite .bp-hd')) || !/var\(--cel-ink\)/.test(rule(tail, '.bpB .bp-top'))) bad.push(k); }); return bad.length ? bad.join('、') + ' 订单卡头未改青瓷' : ''; }],
  // 问419 清红二1102 项4：导入完成主钮横扫改青瓷染色玻璃（同 8bf01582），本针同向重钉：青瓷底＋cel-ink 字（可读性更好），不得含黑或 --ondark；降级 #D6E6E0
  ['385-02 import：完成页主钮青瓷玻璃、字 cel-ink 可读（问419 横扫，不再黑）', function (f) { const r = rule(f.im, '.v13.v13 .dbtn:not(.ghost),.lite.v13.v13 .dbtn:not(.ghost)'), l = rule(f.im, '.lite.v13.v13 .dbtn:not(.ghost)'); return /color:\s*var\(--cel-ink\)/.test(r) && /rgba\(176,214,203,\.7\),rgba\(214,230,224,\.85\)/.test(r) && !/#21201C|#3A3935|--ondark|--sand-12/.test(r) && /background:\s*#D6E6E0/.test(l) && !/#21201C|#3A3935/.test(l) ? '' : '导入完成主钮不是青瓷玻璃／字不是 cel-ink／降级不是 #D6E6E0'; }],
  ['385-06 climit：块级 .card 与批次之间不画线', function (f) { const c = rule(f.cl, '.v11.v11 .card, .lite.v11.v11 .card'); const b = rule(f.cl, '.bk .bitem + view + .bitem'); return /border-bottom:\s*0/.test(c) && !/sand-a4/.test(c) && !/border-top:\s*1rpx/.test(b) ? '' : 'climit 仍有块级通栏线或批次间线'; }],
  ['385-14 saleinvoice：完成页按钮不内缩（与卡同走页边）', function (f) { const r = rule(f.si, '.dbtn'); return /margin:\s*0\s*;/.test(r) && !/margin:\s*0 24rpx/.test(r) ? '' : '.dbtn 仍内缩 24rpx'; }],
  ['问386① 库存明细：服务端只给本部行货值、闸两层', function (f) { return /const wmap=wmaps\[x\.unit\];const w=wmap\?wmap\[x\.specKey\]:undefined;/.test(f.us) && !/\?await d\.worthBySpec\('物资贸易总部',me\):null/.test(f.us) && /Number\.isFinite\(w\)/.test(f.us) && /worthBySpec: function \(owner, me\) \{ if \(worthBlocked\(me\)\) return null; return \(me && me\.role === 'keeper'\) \? null : ownerWorthBySpec\(owner\); \}/.test(f.api) && /async function ownerWorthBySpec\(owner\) \{\s*if \(BOOK_UNITS\.indexOf\(String\(owner \|\| ''\)\) < 0\) return null;/.test(f.api) && !/csNoMoney|consignNoMoney/.test(f.api) ? '' : 'worth 闸缺'; }],
  // 清红三1102 项A：合并时 56e06d46（问395 F393 B1）把三处内联 Number(e && e._fv) >= 2 收成 newFront(e)，锚点改钉现实写法；同严：三处都回 UPDATE_MSG、newFront 必须是 !!e && Number(e._fv) >= 2，另加不得残留不分新旧的裸拒
  ['问393 货源只能选本单位寄存：三处旧前端回 UPDATE_MSG', function (f) { const n = (f.api.match(/return fail\(newFront\(e\) \? '货源只能选本单位寄存[^']*' : UPDATE_MSG\)/g) || []).length; const nf = /\nfunction newFront\(e\) \{ return !!e && Number\(e\._fv\) >= 2; \}/.test(f.api); const bare = (f.api.match(/fail\('货源只能选本单位寄存/g) || []).length; return n === 3 && nf && bare === 0 ? '' : '货源闸旧前端分流不是 3 处：' + n + (nf ? '' : '；newFront 不是 _fv≥2') + (bare ? '；有不分新旧的裸拒 ' + bare + ' 处' : ''); }]
];
const BUGS = [
  [0, function (f) { f.dy = f.dy.replace('.tint{ border-radius:32rpx; color:var(--cel-ink);', '.tint{ border-radius:32rpx; color:var(--sand-1);').replace(/(\.tint\{[^}]*?background:)[^;]*;/, '$1linear-gradient(180deg, rgba(92,100,107,.78) 0%, rgba(92,100,107,.58) 100%);'); }],
  [0, function (f) { f.dy = f.dy.replace('.lite .hero{ background:linear-gradient(158deg,rgba(92,170,172,.34)', '.lite .hero{ background:#59616A;/*'); }],
  [1, function (f) { f.rq = f.rq.replace('.rqdt{ font-size:var(--fs-3); font-weight:600; color:var(--cel-ink); }', '.rqdt{ font-size:var(--fs-3); font-weight:600; color:var(--sand-1); }'); }],
  [1, function (f) { f.rq = f.rq.replace('.lite .rqdone{ background:linear-gradient', '.lite .rqdone{ background:#59616A;x:linear-gradient'); }],
  [2, function (f) { f.pk = f.pk.slice(0, f.pk.lastIndexOf('问385-01')) + '问385'; }],
  [2, function (f) { f.pe = f.pe.replace('.bp-hd{ background:linear-gradient(158deg,rgba(92,170,172', '.bp-hd{ background:linear-gradient(158deg,rgba(92,100,107'); }],
  [3, function (f) { f.im = f.im.replace('.lite.v13.v13 .dbtn:not(.ghost){ background:linear-gradient(180deg,rgba(255,255,255,.45),rgba(255,255,255,0) 55%),linear-gradient(160deg,rgba(176,214,203,.7),rgba(214,230,224,.85)); color:var(--cel-ink); }', '.lite.v13.v13 .dbtn:not(.ghost){ background:linear-gradient(180deg,#3A3935,#21201C); color:var(--ondark); }'); }],   // 撤修：改回定稿黑
  [3, function (f) { f.im = f.im.replace('rgba(214,230,224,.85)); color:var(--cel-ink); }\n.lite.v13.v13 .dbtn', 'rgba(214,230,224,.85)); }\n.lite.v13.v13 .dbtn'); }],   // 去掉青瓷字
  [3, function (f) { f.im = f.im.replace('.lite.v13.v13 .dbtn:not(.ghost){ background:#D6E6E0; box-shadow:none; }', '.lite.v13.v13 .dbtn:not(.ghost){ background:#21201C; box-shadow:none; }'); }],   // 降级改回黑
  [4, function (f) { f.cl = f.cl.replace('padding:32rpx 0; border-bottom:0; }', 'padding:32rpx 0; border-bottom:1rpx solid var(--sand-a4); }'); }],
  [4, function (f) { f.cl = f.cl.replace('border-top:0; margin-top:32rpx;', 'border-top:1rpx solid var(--line);'); }],
  [5, function (f) { f.si = f.si.replace('.dbtn{ margin:0;', '.dbtn{ margin:0 24rpx;'); }],
  [6, function (f) { f.us = f.us.replace("const wmap=wmaps[x.unit];", "const wmap=wmaps['物资贸易总部'];"); }],
  [6, function (f) { f.api = f.api.replace("if (BOOK_UNITS.indexOf(String(owner || '')) < 0) return null;", "if (String(owner || '') !== '物资贸易总部') return null;"); }],   // 问1296-02 撤修：集采又不发货值
  [6, function (f) { f.api = f.api.replace("if (BOOK_UNITS.indexOf(String(owner || '')) < 0) return null;", ""); }],   // 问1296-02 撤修：自营、外部货主也发货值
  [6, function (f) { f.api = f.api.replace("(me && me.role === 'keeper') ? null : ownerWorthBySpec(owner)", 'ownerWorthBySpec(owner)'); }],
  [7, function (f) { f.api = f.api.replace("return fail(newFront(e) ? '货源只能选本单位寄存，出库请走提计划' : UPDATE_MSG);", "return fail('货源只能选本单位寄存，出库请走提计划');"); }],   // 撤修：出库闸改回裸拒
  [7, function (f) { f.api = f.api.replace("if (mode === 'in' && wantOwner !== csuIn) return fail(newFront(e) ? '货源只能选本单位寄存' : UPDATE_MSG);", "if (mode === 'in' && wantOwner !== csuIn) return fail(newFront(e) ? '货源只能选本单位寄存' : '货源只能选本单位寄存');"); }],   // 撤修：入库闸旧前端也回死路话术
  [7, function (f) { f.api = f.api.replace('function newFront(e) { return !!e && Number(e._fv) >= 2; }', 'function newFront(e) { return true; }'); }]   // 撤修：newFront 恒真＝旧前端也拿死路话术
];
const run = function (f) { const red = []; PINS.forEach(function (p, i) { const r = p[1](f); if (r) red.push(i + ' ' + p[0] + '：' + r); }); return red; };
let bad = 0;
const red0 = run(rd());
if (red0.length) { red0.forEach(function (x) { console.log('红 ' + x); }); bad++; }
BUGS.forEach(function (b, i) { const f = rd(); const before = JSON.stringify(f); b[1](f); if (JSON.stringify(f) === before) { console.log('反证 ' + i + ' 没改动到（锚点失效）'); bad++; return; } const red = run(f); if (!red.some(function (x) { return x.split(' ')[0] === String(b[0]); })) { console.log('反证 ' + i + ' 未变红（针脚不严）'); bad++; } });
if (bad) { console.log('d5430 红：' + bad + ' 处'); process.exit(1); }
console.log('d5430 绿 ' + PINS.length + ' 针，' + BUGS.length + ' 条反证均变红');
