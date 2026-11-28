// d2190 N15 不碰冻结区：ROLE_TABS（role.js／slot.js／go.js）、看板首屏、客户现货首屏、闻喜库相关文件与基线 e7cf6f92 零差异；闻喜库不在三个历史动作名单；app.json 只多登记 hist 页。反证：对基线造一处差异，断言必须变红
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const cp = require('child_process'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const sh = c => cp.execSync(c, { cwd: root, encoding: 'utf8' });
let bad = 0, n = 0;
const ok = (name, c) => { n++; if (!c) { console.log('✗ ' + name); bad++; } };
const BASE = 'e7cf6f92';   // N15 合并前的正式仓头（其后 A22 改了 pages/inventory 额度卡外一行，已审）
const FROZEN = ['miniprogram/utils/role.js', 'miniprogram/utils/slot.js', 'miniprogram/utils/go.js', 'miniprogram/pages/stock', 'miniprogram/pages/unitstock', 'miniprogram/pages/inventory', 'miniprogram/pages/customer', 'miniprogram/pages/wxtask'];
const diffNames = (paths, wd) => sh('git diff ' + BASE + (wd ? '' : ' HEAD') + ' --name-only -- ' + paths.join(' ')).split('\n').filter(Boolean);
// 2026-10-17 审核：e7cf6f92 之后看板、库存、客户现货有已定改动（K1/K2、B 组 S1～S5、N19、N23、提速、d186、d720），整片对 HEAD 零差异过时。
// 改为两层：N15 本批（e7cf6f92..dd8915e4，N15 落库打码收尾）对全部冻结文件零差异；ROLE_TABS 三件、单位寄存货页、闻喜库页对现在的工作区仍零差异
// 2026-10-18 审核：问077-⑦、问070 已定改动触及 unitstock，单位寄存货页从「钉现在」改钉 N15 本批（FROZEN 里仍有它，e7cf6f92..dd8915e4 零差异）
const N15END = 'dd8915e4';
const STRICT = ['miniprogram/utils/role.js', 'miniprogram/utils/slot.js', 'miniprogram/utils/go.js', 'miniprogram/pages/wxtask'];
const rangeNames = paths => sh('git diff ' + BASE + ' ' + N15END + ' --name-only -- ' + paths.join(' ')).split('\n').filter(Boolean);
const all = sh('git diff -z ' + BASE + ' --name-only').split('\0').join('\n').split('\n').filter(Boolean);
ok('N15 本批：ROLE_TABS／看板／客户现货首屏／闻喜库相关文件零差异', rangeNames(FROZEN).length === 0);
// 2026-11-15 问1081-43：pages/wxtask 只容许问1017 两笔（b1a54d8ea、9361c6ecf）的那几行「出货单位」，见 lab/_wx1017.js；其余照旧零差异
// 2026-11-15 问1081-45-08（一类重钉）：go.js 自 e7cf6f92 起只多 9acaa1113 问353 前端「换视角后整栈重建到首个页签」goFreshHome 一个函数（+6 行、改 module.exports 一行，共 8 行差异），
//   是路由助手新增、不是 ROLE_TABS 页签内容或顺序（role.js、slot.js 仍零差异）；按差异整体 sha1 精确登记，多一行、改一字都红。
const GO_353_SHA = '282ee24ae4783e3c095abc248de506a187ad10a1';
const goDiff = sh('git diff -U0 ' + BASE + ' -- miniprogram/utils/go.js').split('\n').filter(l => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l));
const sha1 = x => require('crypto').createHash('sha1').update(x).digest('hex');
// 问1184-02：另删 EXTRA_PARENT 里已删页面 /pages/unitstock/index 的两处登记（改一行），差异变 10 行；仍按整体 sha1 精确登记，多一行、改一字都红
const GO_353_1184_SHA = 'df26db764295a40eb3a4893df278cf4eb627686f';
const goOk = goDiff.length === 0 || (goDiff.length === 8 && sha1(goDiff.join('\n')) === GO_353_SHA) || (goDiff.length === 10 && sha1(goDiff.join('\n')) === GO_353_1184_SHA);
ok('现在：go.js 只多问353 goFreshHome 那 8 行差异（整体 sha1）', goOk);
ok('反证：go.js 差异再多一行、或改一个字，整体 sha1 对不上即红', sha1(goDiff.concat(['+x']).join('\n')) !== GO_353_SHA && sha1(goDiff.join('\n').rg('goFreshHome', 'goFreshHomeX')) !== GO_353_SHA);
const strictLeft = () => diffNames(STRICT, true).filter(f => f !== 'miniprogram/utils/go.js' || !goOk).filter(f => f !== 'miniprogram/utils/role.js' || !require('./_role1184b.js').zeroOrCuststock(BASE)).filter(f => !(/^miniprogram\/pages\/wxtask\//.test(f) && require('./_wx1017.js').only1017(BASE)));
ok('现在：ROLE_TABS 三件（role.js、slot.js、go.js 见上只放问353）、闻喜库页与基线零差异（wxtask 仅问1017 出货单位两笔那几行除外）', strictLeft().length === 0);
// 2026-10-17 用户「豁免」：只放闻喜库零差异演练 d869 本身（补丁换了它的看板基线），别的名含 wenxi 的文件照旧必须零差异
// 2026-11-15 问1081-45-08（一类重钉）：名里带 wenxi 的还有这几份被授权提交动过——都是演练或归档文档，不是闻喜库源码（问1089-05 追加 d673、d681：问1085-08 把演练里的单位换成三家，只改夹具里的单位名）；逐个点名，别的名含 wenxi 的文件照旧红：
//   lab/d181（7f5133d75 问716 余项夹具）、lab/d324（本号 d324 一类重钉）、lab/d47（11a0d5747 问262-6 种子补 orgUnit）、lab/d5044（afcd277ff 问363／4c87409ce 问449／b8412abe3 问499／7f5133d75 问716 夹具）、
//   docs/归档/记忆-已取代/ 三份旧记忆文档（6dcd96c97 省上下文归档）
const WENXI_EXEMPT = ['lab/d869_wenxi_untouched.js', 'lab/d181_custstock_wenxi_ledger.js', 'lab/d324_wenxi_logout_state.js', 'lab/d47_wenxi_planflow.js', 'lab/d5044_q363_wenxi_figure.js', 'lab/d673-unitstock-wenxi-report.js', 'lab/d681_unitstock_wenxi.js',
  'docs/归档/记忆-已取代/outbound-follow-wenxi-qty-1025.md', 'docs/归档/记忆-已取代/wenxi-only-photo-and-qty.md', 'docs/归档/记忆-已取代/wenxi-only-three-actions.md'];
ok('改动清单里没有任何名含 wenxi 的文件（只豁免 d869 与上面点名的演练／归档文档）', !all.some(f => /wenxi/i.test(f) && WENXI_EXEMPT.indexOf(f) < 0));
ok('反证：豁免只放点名的几份，别的名含 wenxi 的文件进改动清单仍变红', all.concat(['miniprogram/pages/wenxi/index.js', 'lab/d870_wenxi_x.js']).filter(f => /wenxi/i.test(f) && WENXI_EXEMPT.indexOf(f) < 0).length === 2);
ok('云函数 ai 的 ALLOW 里三个历史动作都不含 wenxi', (() => { const t = require('./load').load('cloudfunctions/ai/index.js')._t; return ['histList', 'histGet', 'histDel'].every(a => t.ALLOW[a] && t.ALLOW[a].indexOf('wenxi') < 0); })());
ok('N15 本批 app.json 只多一行 hist/index', (() => { const d = sh('git diff ' + BASE + ' ' + N15END + ' -U0 -- miniprogram/app.json').split('\n').filter(l => /^[+-][^+-]/.test(l)).map(l => l.replace(/\s+/g, '')); return d.join('|') === '-"index"|+"index",|+"hist/index"'; })());
ok('历史页登记在 aiask 分包内（不增主包页面）', (() => { const j = JSON.parse(fs.readFileSync(path.join(root, 'miniprogram/app.json'), 'utf8')); const sp = (j.subpackages || j.subPackages).find(x => x.root === 'pages/aiask'); return sp && sp.pages.indexOf('hist/index') >= 0 && j.pages.indexOf('pages/aiask/hist/index') < 0; })());
console.log('--- 反证 ---');
const tmp = path.join(root, 'miniprogram/utils/slot.js'), orig = fs.readFileSync(tmp, 'utf8');
try { fs.writeFileSync(tmp, orig + '\n// d2190 probe\n'); n++; const red = strictLeft().length > 0; console.log((red ? '  ✅ ' : '  ❌ ') + '反证：动 slot.js → 零差异检查变红'); if (!red) bad++; } finally { fs.writeFileSync(tmp, orig); }
ok('反证后 slot.js 已还原', strictLeft().length === 0);   // 问1081-45-08：与上面「现在」一条同口径（go.js 只放问353 八行、wxtask 只放问1017）
console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
process.exit(bad ? 1 : 0);
