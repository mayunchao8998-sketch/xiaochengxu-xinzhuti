// d6310 · 问807 全站图标（底栏 + 业务工具）：中央定义 tools/gen_icons.py，线宽 1.5、单色、圆头
// 断言：产物与定义一致；底栏 30 张 png 对应清单；业务工具 wxss 无彩色、无底块；gsfc 一类四用已拆；审批=盾牌对勾、我的申请=方框对勾、AI授权=钥匙、设置=齿轮
// 反证：改一张底栏 png / 改 icons.wxss 一字节 / 把 wxml 改回 gsfc 四用，都必须变红
// 用法：node lab/d6310_q807_icons_central.js
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const { execFileSync } = require('child_process'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..'); const MP = path.join(ROOT, 'miniprogram');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const gen = () => { try { execFileSync('python3', [path.join(ROOT, 'tools/gen_icons.py'), '--check'], { encoding: 'utf8' }); return true; } catch (e) { return false; } };
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
console.log('\n【d6310】问807 图标');
ok(gen(), '产物（底栏 png + styles/icons.wxss）与 tools/gen_icons.py 定义一致');
const src = fs.readFileSync(path.join(ROOT, 'tools/gen_icons.py'), 'utf8');
ok(/SW\s*=\s*1\.5/.test(src), '线宽 1.5');
ok(/stroke-linecap='round'/.test(src) && /stroke-linejoin='round'/.test(src), '圆头圆角');
const css = rd('styles/icons.wxss');
const dec = (css.match(/\.mic\.(g\w+)\{/g) || []).length;
ok(dec >= 22, '业务工具图标 ' + dec + ' 条');
const decode = s => s.replace(/%3C/g, '<').replace(/%3E/g, '>').replace(/%23/g, '#');
const rules = css.match(/\.mic\.g\w+\{--ic:url\("data:image\/svg\+xml,[^"]+"\)/g) || [];
const uris = rules.map(m => decode(m.slice(m.indexOf('xml,') + 4, -2)));
ok(uris.length === dec, '每条都是内联 svg');
ok(uris.every(u => /stroke-width='1\.5'/.test(u) && /stroke-linecap='round'/.test(u) && /stroke-linejoin='round'/.test(u) && /stroke='#1F1E1D'/.test(u) && /fill='none'/.test(u)), '全部线宽 1.5、圆头圆角、统一墨色 #1F1E1D、不填充')
ok(uris.every(u => !/stroke-width='1\.8'/.test(u)) && !/#6A9A4E|#E0803A|#4A8FB8|#6B63C9/i.test(css), '无旧 1.8 线宽与旧彩色');
// 工具图标无色块
const files = ['app.wxss', 'pages/mine/index.wxss', 'pages/add/index.wxss', 'pages/add-tool/index.wxss', 'pages/aimem/moretools.wxss', 'pages/aimem/toolset.wxss'];
// 问815／问828（用户批准「改检查、上彩色」）：第19行改认 --ic 变量；本行例外只加 mine 页
// 问815：mine 页允许 .tgi .mic.gxxx{--c:r,g,b} 这一种（只给染色液态玻璃提供色值，不带 background/color 声明），其余仍清
const noC = (f, t) => f === 'pages/mine/index.wxss' ? t.replace(/\.tgi \.mic\.g\w+(?:,\.tgi \.mic\.g\w+)*\{--c:\d+,\d+,\d+\}/g, '') : t;
ok(files.every(f => !/\.mic\.g(?!ai\b)\w+/.test(noC(f, rd(f)))), '六个样式文件里旧 .mic.gxxx 彩色规则已清（仅 gai 吉祥物保留；mine 页只许 --c 色值规则）');
ok(!/\.mic[^{]*\{[^}]*rgba\((255,255,255,\.62|70,76,82,\.075|240,240,238,\.74)/.test(files.map(rd).join('\n')), '工具底块（磨砂圆／灰块）已去');
ok(/@import ".\/styles\/icons\.wxss";/.test(rd('app.wxss')), 'app.wxss 引入集中图标');
// gsfc 拆分
const mine = rd('pages/mine/index.wxml'), more = rd('pages/aimem/moretools.wxml'), tset = rd('pages/aimem/toolset.wxml');
const cls = (w, h) => (w.match(new RegExp(h + '"><view class="mic (g\\w+)"')) || [])[1];
ok(cls(mine, 'goSfc') === 'grep' && cls(mine, 'goMoreTools') === 'gmore', '我的页：收发存报表／更多工具 各用各的图标');   // 问1184-03：外部寄存／我的寄存入口随问1184-02 删除（原断言文字见退役清单）
ok(!/goExtAdmin|goExtMine/.test(mine), '我的页：外部寄存／我的寄存入口已删（问1184-02），不再有');
ok(cls(more, 'goSfc') === 'grep' && !/goExtAdmin/.test(more), '更多工具页：收发存报表已拆、外部寄存入口已删');
ok((mine.match(/mic gsfc/g) || []).length === 0 && !/goOwnerStock/.test(mine), 'gsfc 已无人用（寄存货入口随问1184-02 删除）');
ok(cls(mine, 'openSettings') === 'gnotice' && /'gnotice':\s*GEAR/.test(src) && /'settings':\s*GEAR/.test(src) && !/'bell'[^\n]*GEAR/.test(src), '设置入口 = 齿轮（gnotice 与 settings 同取 GEAR），铃铛 bell 另留给通知提醒')
ok(cls(tset, 'goAiGrant') === 'gauth', 'AI 授权用钥匙 gauth');
ok(cls(mine, 'goApprove') === 'gappr', '我的申请用方框对勾 gappr');
ok(/'approve':\s*\[P\('M12 3\.5L19 6v5\.5/.test(src) && /M8\.8 12l2\.4 2\.4 4\.2-4\.6/.test(src), '审批底栏图为盾牌＋对勾（定义在 ICONS.approve）')
// 底栏
const tabs = fs.readdirSync(path.join(MP, 'images/tab')).filter(f => f.endsWith('.png') && !/^wxtask/.test(f));
ok(tabs.length >= 30, '底栏 png ' + tabs.length + ' 张（含 -m／-d／-on）');
const sig = fs.readFileSync(path.join(MP, 'images/tab/approve-m.png')); ok(sig.readUInt32BE(16) === 81 && sig.readUInt32BE(20) === 81, '底栏图 81×81 不变');
// 反证
const p1 = path.join(MP, 'images/tab/board-m.png'), b1 = fs.readFileSync(p1);
const mod = Buffer.from(b1); mod[mod.length - 20] ^= 1; fs.writeFileSync(p1, mod); const r1 = gen(); fs.writeFileSync(p1, b1);
ok(r1 === false, '反证：改动一张底栏 png → 一致性检查变红');
const p2 = path.join(MP, 'styles/icons.wxss'), b2 = fs.readFileSync(p2); fs.writeFileSync(p2, b2.toString() + ' '); const r2 = gen(); fs.writeFileSync(p2, b2);
ok(r2 === false, '反证：icons.wxss 多一字节 → 变红');
ok(gen(), '复原后重回绿');
const back = mine.replace('goSfc"><view class="mic grep"', 'goSfc"><view class="mic gsfc"').replace('goMoreTools"><view class="mic gmore"', 'goMoreTools"><view class="mic gsfc"');
ok(cls(back, 'goSfc') !== 'grep' && (back.match(/mic gsfc/g) || []).length > 0, '反证：把 wxml 改回 gsfc 多用 → 拆分断言变红');
// 通用小图标（行末进入、返回、关闭、对勾、展开、加号、搜索）：一份定义、全站共用
const gvars = (css.match(/--z[a-z]:url\("data:image\/svg\+xml,[^"]+"\)/g) || []).map(m => ({ n: m.slice(2, 4), s: decode(m) }));
ok(gvars.length === 7 && ['zf', 'zb', 'zx', 'zk', 'zd', 'zp', 'zs'].every(n => gvars.some(g => g.n === n)), '通用小图标 7 个：zf 前进、zb 返回、zx 关闭、zk 对勾、zd 展开、zp 加号、zs 搜索');
ok(gvars.every(g => /stroke-width='1\.5'/.test(g.s) && /stroke-linecap='round'/.test(g.s) && /stroke-linejoin='round'/.test(g.s) && /fill='none'/.test(g.s)), '通用小图标线宽 1.5、圆头圆角、不填充');
ok(/\.zf,\.zb,\.zx,\.zk,\.zd,\.zp,\.zs(?:,\.zdl)?\{[^}]*width:1em;height:1em[^}]*background:currentColor/.test(css), '通用小图标跟字号（1em）、跟字色（currentColor）');
const walk = (d, o) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) { if (f !== 'node_modules') walk(p, o); } else o.push(p); } return o; };
const rel = p => path.relative(MP, p).split(path.sep).join('/');
const ALL = walk(MP, []).map(p => ({ r: rel(p), p }));
// 不替换的范围（审核裁定②）：wxtask、闻喜库 millstock、看板首屏 pages/stock、客户现货首屏 pages/customer 与 components/pg-spot
const KEEP = r => /^pages\/(wxtask|millstock|customer)\//.test(r) || r === 'pages/stock/index.wxml' || r.startsWith('components/pg-spot/');
const wx = ALL.filter(f => f.r.endsWith('.wxml') && !KEEP(f.r));
const strip = s => s.replace(/<!--[\s\S]*?-->/g, '').replace(/<wxs[\s\S]*?<\/wxs>/g, '');
// 问1000 尾 审核裁定①：定稿里个别行右端的 › 是带确切类名的箭头元素——库存在库批次半屏 .bch（问968 H 定稿「带›行」）、
// 价格页外部参考 .ex-ar（问908＋979 定稿）；只认这两个确切元素、只认各自所在页，其余一切裸 › 仍红（旧判据对它们零豁免，原样见 left0）
const ARROW_OK = { 'pages/inventory/index.wxml': /<text class="bch">›<\/text>/g, 'pages/prices/index.wxml': /<text wx:if="\{\{[^"}]*\}\}" class="ex-ar">›<\/text>/g };
const left0 = fl => fl.filter(f => /[›‹✕✓▾＋]/.test(strip(fs.readFileSync(f.p, 'utf8')).replace(/\{\{[^}]*\}\}/g, '')));
const left = fl => fl.filter(f => { const t0 = strip(fs.readFileSync(f.p, 'utf8')); const t = ARROW_OK[f.r] ? t0.replace(ARROW_OK[f.r], '') : t0; return /[›‹✕✓▾＋]/.test(t.replace(/\{\{[^}]*\}\}/g, '')); });
ok(left(wx).length === 0, '范围内 wxml 文字里不再有 › ‹ ✕ ✓ ▾ ＋ 字符图标（注释与 wxs 除外），已换成 <text class="zX"/>：' + left(wx).map(f => f.r).join('、'));
const used = wx.map(f => fs.readFileSync(f.p, 'utf8')).join('\n');
ok(['zf', 'zb', 'zx', 'zk', 'zd', 'zp'].every(c => new RegExp('class="[^"]*\\b' + c + '\\b').test(used)), 'wxml 里六类通用图标都有用到');
const pseudo = ALL.filter(f => f.r.endsWith('.wxss') && !KEEP(f.r)).filter(f => /content:[^;}]*[›‹✕×✓▾＋]/.test(fs.readFileSync(f.p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')));
ok(pseudo.length === 0, '范围内 wxss 伪元素 content 里不再有字符图标：' + pseudo.map(f => f.r).join('、'));
ok(!/\.(fold \.ar|pk-cv|dn-ar|usedar|ear|nbi)\{[^}]*border-(right|bottom|top|left):/.test(ALL.filter(f => f.r.endsWith('.wxss') && !KEEP(f.r)).map(f => fs.readFileSync(f.p, 'utf8')).join('\n')), '旋转边框画的展开／返回箭头已换为遮罩图标');
// 反证：塞回一个字符图标／换回边框画，必须变红
ok(left([{ r: 'x', p: (() => { const q = path.join(MP, '.q807probe'); fs.writeFileSync(q, '<view>查看 ›</view>'); return q; })() }]).length === 1, '反证：wxml 里塞回一个 › → 变红');
fs.unlinkSync(path.join(MP, '.q807probe'));
// 反证（审核裁定①）：豁免只限确切元素与所在页——别页的 .bch、同页的无类名 ›、同类名里塞别的字符都仍红
{ const probe = (r, txt) => left([{ r, p: (() => { const q = path.join(MP, '.q807probe2'); fs.writeFileSync(q, txt); return q; })() }]).length;
  ok(probe('pages/inventory/index.wxml', '<view><text class="bch">›</text></view>') === 0, '豁免：库存页 .bch 里的 › 放行（定稿）');
  ok(probe('pages/prices/index.wxml', '<view>外部参考<text wx:if="{{a.gz}}" class="ex-ar">›</text></view>') === 0, '豁免：价格页 .ex-ar 里的 › 放行（定稿）');
  ok(probe('pages/list/index.wxml', '<text class="bch">›</text>') === 1, '反证：别的页塞 .bch › → 变红');
  ok(probe('pages/inventory/index.wxml', '<view>查看 ›</view>') === 1, '反证：库存页裸 › → 变红');
  ok(probe('pages/prices/index.wxml', '<text class="x">›</text>') === 1, '反证：价格页无关类名 › → 变红');
  ok(probe('pages/inventory/index.wxml', '<text class="bch">›</text><text>‹</text>') === 1, '反证：放行 › 的同页再塞 ‹ → 变红');
  fs.unlinkSync(path.join(MP, '.q807probe2')); }
ok(/content:[^;}]*[›‹✕×✓▾＋]/.test(".x::after{ content:'›'; }"), '反证：伪元素塞回 content:› → 变红');
// 硬断言：app.wxss 确实 @import 集中图标，且被引入文件存在、非空；反证：去掉 @import 或清空文件即红
const importOk = (app, iconsPath) => /^\s*@import\s+"\.\/styles\/icons\.wxss"\s*;/m.test(app) && fs.existsSync(iconsPath) && fs.statSync(iconsPath).size > 0;
const iconsP = path.join(MP, 'styles/icons.wxss'), appT = rd('app.wxss');
ok(importOk(appT, iconsP), '硬断言：app.wxss @import ./styles/icons.wxss，且文件存在、非空');
ok(importOk(appT.replace(/@import[^;]*;/, ''), iconsP) === false, '反证：去掉 @import → 变红');
const emptyP = path.join(MP, 'styles/.empty807'); fs.writeFileSync(emptyP, ''); const rEmpty = importOk(appT, emptyP); fs.unlinkSync(emptyP);
ok(rEmpty === false, '反证：被引入文件清空 → 变红');
ok(importOk(appT, path.join(MP, 'styles/none807.wxss')) === false, '反证：被引入文件不存在 → 变红');
// 问807 裁定一：preflight【二十九】箭头断言认「› 或确切类名 zf（向右箭头）」，不认前缀、不认别的图标；带反证，不豁免任何一处
{ const pf = fs.readFileSync(path.join(__dirname, 'preflight.py'), 'utf8');
  const hit = pf.match(/for _f, _t in _ARROW_YES:[\s\S]*?_arbad\.append/)[0], hitNo = pf.match(/for _f, _t in _ARROW_NO:[\s\S]*?_arbad\.append/)[0];
  ok(hit.includes('(?:›|<text class="zf"></text>)') && hitNo.includes('(?:›|<text class="zf"></text>)'), '【二十九】两侧都只认 › 或确切串 <text class="zf"></text>（zf 为向右箭头 fwd 的确切类名，非前缀）');
  ok(/'zf', 'fwd'/.test(fs.readFileSync(path.join(__dirname, '../tools/gen_icons.py'), 'utf8')), 'zf 确是向右箭头 fwd');
  ok(!/ARROW_(YES|NO)[\s\S]{0,400}(豁免|EXEMPT|skip|continue)/.test(pf.match(/_ARROW_YES = \[[\s\S]*?_arbad = \[\]/)[0]), '【二十九】三处没有走「原条豁免」');
  const rx = t => new RegExp(t + '\\s*(?:›|<text class="zf"></text>)');
  const yes = rd('pages/planexport/index.wxml').replace(/<!--[\s\S]*?-->/g, '');
  for (const lab of ['重新导出', '提货申请单', '建投出库单']) {
    ok(rx(lab).test(yes), '【二十九】真跳「' + lab + '」现有箭头图标 zf');
    ok(!rx(lab).test(yes.replace(new RegExp('(' + lab + ')\\s*<text class="zf"></text>'), '$1')), '反证：「' + lab + '」删掉箭头图标 → 变红');
    ok(rx(lab).test(yes.replace(new RegExp('(' + lab + ')'), '$1 <text class="zf"></text>')) , '反证：不跳组里「' + lab + '」后加 zf → 命中（不跳组必红）');
    ok(!rx(lab).test(yes.replace(new RegExp('(' + lab + ')\\s*<text class="zf"></text>'), '$1 <text class="zb"></text>')), '反证：换成别的图标 zb 不算数 → 变红');
    ok(!rx(lab).test(yes.replace(new RegExp('(' + lab + ')\\s*<text class="zf"></text>'), '$1 <text class="zfx"></text>')), '反证：前缀类 zfx 不算数 → 变红');
  } }
console.log(bad ? '\n❌ d6310 有 ' + bad + ' 处红' : '\n✅ d6310 全绿'); process.exit(bad ? 1 : 0);
