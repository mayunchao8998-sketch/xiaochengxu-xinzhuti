// 2026-10-15 C 号改：图标彩色这一批已落在提交 72c1cbb7，本演练只量「基线 b5581a7e → 72c1cbb7」这一段；之后 C01～C13 的边界由 d1881 管（同样对 b5581a7e 量冻结件、另限定 cloudfunctions 的改动面）。
// d1851 · 2026-10-15 图标彩色的边界：冻结件、云函数、业务逻辑对基线 b5581a7e 零差异
// 钉住：看板 stock / customer / 底部页签条 custom-tab-bar / 闻喜库 wxtask / cloudfunctions / 所有 .js .json 零差异；
//       .wxml 只允许 aiask 一处（快捷钮加图标元素）；.wxss 只允许本次落点那几个文件。
// 用法：node lab/d1851_icon_color_frozen_zero_diff.js（需在 git 仓内、基线提交存在；否则跳过并说明）
const { execFileSync } = require('child_process'); const path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const BASE = 'b5581a7e', END = '72c1cbb7', ROOT = path.join(__dirname, '..');
const git = a => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' });
console.log('\n【d1851】图标彩色：冻结件与逻辑零差异');
let has = true; try { git(['cat-file', '-e', BASE + '^{commit}']); } catch (e) { has = false; }
if (!has) { console.log('  ⚠ 基线 ' + BASE + ' 不在本仓，跳过'); process.exit(0); }
const names = git(['diff', '--name-only', BASE, END, '--', 'miniprogram', 'cloudfunctions', 'shared']).split('\n').filter(Boolean);
const zero = (label, re) => { const hit = names.filter(n => re.test(n)); ok(hit.length === 0, label + ' 对 ' + BASE + ' 零差异' + (hit.length ? '：' + hit.join(',') : '')); };
zero('看板 pages/stock/', /^miniprogram\/pages\/stock\//);
zero('客户页 pages/customer/', /^miniprogram\/pages\/customer\//);
zero('底部页签条 custom-tab-bar/ 与 images/tab/', /^miniprogram\/(custom-tab-bar|images\/tab)\//);
zero('闻喜库 pages/wxtask*/', /^miniprogram\/pages\/wxtask/);
zero('cloudfunctions/', /^cloudfunctions\//);
zero('shared/', /^shared\//);
zero('所有 .js / .json（业务逻辑、路由、权限）', /\.(js|json)$/);
const wxml = names.filter(n => /\.wxml$/.test(n));
ok(wxml.length === 1 && wxml[0] === 'miniprogram/pages/aiask/index.wxml', '.wxml 只动 aiask 一个：' + wxml.join(','));
const wxss = names.filter(n => /\.wxss$/.test(n)).sort();
const allow = ['app.wxss', 'pages/add-tool/index.wxss', 'pages/add/index.wxss', 'pages/aiask/index.wxss', 'pages/list/index.wxss', 'pages/mine/index.wxss'].map(x => 'miniprogram/' + x).sort();
ok(JSON.stringify(wxss) === JSON.stringify(allow), '.wxss 只动六个落点文件：' + wxss.map(x => x.replace('miniprogram/', '')).join(','));
const d = git(['diff', '-U0', BASE, END, '--', 'miniprogram/pages/aiask/index.wxml']);
const chg = d.split('\n').filter(l => /^[+-][^+-]/.test(l));
ok(chg.length === 2 && /bindtap="tapQuick"/.test(chg[0]) && /bindtap="tapQuick"/.test(chg[1]) && chg[1].replace('qk-{{item.key}} ', '').replace('<view class="qi"></view>', '') === chg[0].replace(/^-/, '+'), 'aiask.wxml 只换了快捷钮这一行，点击绑定、数据属性原样');
console.log('\n' + (bad ? '❌ 失败 ' + bad : '✅ 全部通过'));
process.exit(bad ? 1 : 0);
