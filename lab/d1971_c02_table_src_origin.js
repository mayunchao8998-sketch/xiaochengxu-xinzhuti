// d1971 · 2026-10-16 C02/C10/C06 补做（审核裁定）：表体进文字流、数字格「出处 ›」、「去原页 ›」
//   1 表体：灰列头、行间细线、数字列右对齐、不套卡；值原样不改；超 12 行只排 12 行；「导出 Excel」标题行不动
//   2 出处：服务端 cellSources 走核验取数口径（格里的数必须在同一个工具结果里），再过本范围订单集合；
//           待核／没映射／没单号／数对不上 都不挂；别的单位的单号塞进 src 一律滤掉；前端只收形状对的、点了开 J10 来源抽屉
//   3 去原页：工具→已有页面一张表（aiText.ORIGIN）；没映射不出；页面都在 app.json 里；不碰 ROLE_TABS
// 撤修反证：去掉本范围过滤、去掉「数必须在结果里」、没映射也出胶囊、胶囊不判断、出处不判断有没有 src、数字列不右对齐、tbv 与数字格重复，套件必须变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const K = require('./d1900_common');
const { ok } = K;
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
function suite(tag, wx, js, asst, css, txt, idx) {
  // —— 载入被测代码（取文字里的函数本体，反证时换了文字就换了行为）
  const mod = { exports: {} }; new Function('module', 'exports', txt)(mod, mod.exports);
  const { tblView, originOf } = mod.exports;
  const numbersIn = new Function(asst.match(/function numbersIn[^\n]*\n/)[0] + '; return numbersIn;')();
  const cs = asst.slice(asst.indexOf('const CELL_SRC'), asst.indexOf('\n}\n', asst.indexOf('function cellSources')) + 3);
  const cellSources = new Function('numbersIn', 'require', cs + '; return cellSources;')(numbersIn, n => require(path.join(__dirname, '..', 'cloudfunctions', 'ai', n)));   // 问092-22 fb：cellSources 里现在 require('./ragsrc.js')，取出函数本体后要把 require 补上
  // 1 表体
  const tv = tblView([{ 品种: '三级螺纹 25', 可用: '58.4', 本周计划: '28.0' }, { 品种: '盘螺 8', 可用: '9.0', 本周计划: '' }]);
  ok('1a', tv && tv.head.map(h => h.t).join() === '品种,可用,本周计划' && tv.head.map(h => h.n).join() === 'false,true,true' && tv.rows[0].cells[1].t === '58.4' && tv.rows[1].cells[2].t === '' && tv.rows[0].cells[0].n === false && tv.rows[0].cells[1].n === true, tag + '1a 灰列头照列名、数字列标右对齐、值原样（空值留空不补）');
  ok('1b', tblView([]) === null && tblView(null) === null && tblView(Array.from({ length: 30 }, (x, i) => ({ 项: 'r' + i, 吨: String(i) }))).rows.length === 12, tag + '1b 没行没有表，超 12 行只排 12 行');
  // 10-29 问164／182／183（用户「不要加后面的横线，太乱」；规格：表格内表头线保留、行间不画线、表体不套卡）：.tb 变 scroll-view 可横滑；行间线删，改判表头下一条细线＋行间无线
  ok('1c', /<scroll-view class="tb fin" scroll-x enhanced show-scrollbar="\{\{false\}\}" wx:if="\{\{item\.done && item\.tbv\.rows\.length && !item\.long && !\(item\.tsig && item\.tbl\.length && item\.ttl\)\}\}">/.test(wx) && /<view class="tcg fin"[^>]*>\s*<view class="ttr">[\s\S]*?<scroll-view class="tb" scroll-x enhanced show-scrollbar="\{\{false\}\}" wx:if="\{\{item\.tbv\.rows\.length\}\}">/.test(wx) && /class="tbc \{\{h\.n \? 'n' : ''\}\} \{\{h\.g \? 'g' : ''\}\}"/.test(wx) && /class="tbc \{\{c\.n \? 'n' : ''\}\} \{\{c\.g \? 'g' : ''\}\}"/.test(wx) && /\.tbc\.n\{ text-align:right; \}/.test(css) && /\.tbr\{[^}]*border-bottom:none/.test(css) && !/\.tbr\{[^}]*border-bottom:1rpx/.test(css) && /\.tbr\.th \.tbc\{[^}]*border-bottom:0\.5px solid/.test(css) && !/\.tbr\.th \.tbc\{[^}]*border-bottom:1rpx/.test(css) && /\.tbr\.th \.tbc\{[^}]*color:var\(--gray\)/.test(css) && !/(^|\n)\.tb\{[^}]*(background|box-shadow)/.test(css), tag + '1c 表体：表头下一条细线、行间无线、灰列头、数字列右对齐、不套卡（无底色无阴影）');
  ok('1d', /<view class="tcg fin" wx:if="\{\{item\.done && item\.tsig && item\.tbl\.length && item\.ttl\}\}">\s*<view class="ttr">\s*<text class="ttn">\{\{item\.ttl\}\}<\/text>\s*<text class="excap[^>]*bindtap="exportTbl">\{\{item\.exBusy/.test(wx), tag + '1d 「导出 Excel」标题行保留（问085 E05：标题行与表体同包在 tcg 里，标题行在表体之上）');
  ok('1e', /const tv = wk \|\| grid\.length \? null : aiText\.tblView\(table\);/.test(js) && /tbv: tv/.test(js) && /!item\.tbv\.rows\.length && !item\.long/.test(wx), tag + '1e 有数字格就不重复排表；表体出来后旧的列表行让位');
  // 1f 我的计划表真实列：吨数（数字列）后面紧跟「进度」（文字列）——数和字不挤一格：文字列带间隔
  const tp = tblView([{ 编号: 'JH-1', 日期: '2026-10-16', 吨数: '8.000', 进度: '已批准' }, { 编号: 'JH-2', 日期: '2026-10-16', 吨数: '2.000', 进度: '已锁货待提' }]);
  ok('1f', tp && tp.head.map(h => h.g).join() === 'false,false,false,true' && tp.rows.every(r => r.cells.map(c => c.g).join() === 'false,false,false,true' && r.cells[2].n === true) && /\.tbc\.g\{ padding-left:\d+rpx; \}/.test(css) && (wx.match(/\{\{[hc]\.g \? 'g' : ''\}\}/g) || []).length === 4, tag + '1f 吨数｜进度：文字列带间隔（head 与每行 g；E05 后两处表体各 2 个，共 4 个），样式与 wxml 接上');
  // 2 出处
  const T = [{ 项目: '入库', 吨: '58.4' }, { 项目: '出库', 吨: '待核' }, { 项目: '直发', 吨: '1.0' }];
  const res = (tab, src) => [{ tool: 'getBizSummary', result: { table: tab, data: { inW: 58.4, src } } }];
  const vis = { order: new Set(['o1', 'o2']), plan: new Set() };
  const S = { in: [{ code: 'RK1', id: 'o1', t: 58.4 }, { code: 'RK9', id: 'oX', t: 1 }], out: [{ code: 'CK1', id: 'o2', t: 3 }] };
  const a = cellSources(T, res(T, S), vis);
  ok('2a', JSON.stringify(a['入库']) === JSON.stringify([{ kind: 'order', code: 'RK1', id: 'o1', t: 58.4 }]), tag + '2a 入库格挂上本范围的单号');
  ok('2b', !('出库' in a) && !('直发' in a), tag + '2b 待核的格、没映射的项目都不挂');
  ok('2c', !('入库' in cellSources(T, [{ tool: 'getBizSummary', result: { table: [{ 项目: '入库', 吨: '77.7' }], data: { src: S } } }], vis)) && '入库' in cellSources(T, res(T, S), vis), tag + '2c 格里的数在工具结果里找不到就不挂（核验口径）');
  ok('2d', JSON.stringify(cellSources(T, res(T, S), vis)['入库'].map(x => x.id)) === '["o1"]' && !JSON.stringify(a).includes('oX'), tag + '2d 别的单位的单号（oX）塞进 src 被滤掉');
  ok('2e', Object.keys(cellSources(T, res(T, S))).length === 0 && Object.keys(cellSources(T, res(T, S), { order: new Set(), plan: new Set() })).length === 0 && Object.keys(cellSources(T, [{ tool: 'getStock', result: { table: T, data: {} } }], vis)).length === 0, tag + '2e 没给本范围集合＝一张不放；工具没有来源单号＝不挂');
  // 2026-11-02 问469：数格上的「出处 ›」（.gs＋openCellSrc）整个删除，改钉为不存在（wxml 无 openCellSrc、无 class="gs" 的可点节点）；.gc 内的 .gs.lkn 锁定提示不是出处，不受此限
  ok('2f', !/openCellSrc/.test(wx) && !/class="gs"[^>]*bindtap/.test(wx), tag + '2f 数格上的「出处 ›」已删（问469）：wxml 无 openCellSrc、无可点 .gs');
  ok('2g', /Array\.isArray\(cs\[g\.k\]\) \? cs\[g\.k\]\.filter\(x => x && x\.code && x\.id && typeof x\.t === 'number'\)/.test(js) && /openCellSrc\(e\)[\s\S]{0,400}srcSheet: \{ title: g\.k/.test(js), tag + '2g 前端只收形状对的单号，点开的是 J10 同一张来源抽屉');
  // 2026-10-17：452daf04 N14b 在 readAt 后面插了 fups（追问胶囊）一行，csrc 挪到下一行（行 1423 起「csrc, cells: gcells,」）；改判：同一个 done(Object.assign({ intent… readAt… 返回对象里仍下发 csrc
  ok('2h', /csrc = asst\.cellSources\(last \? last\.result\.table : \[\], outs, \{ order: new Set\(\(await asst\.ownOrdersOf\(penv, me\)\)\.map\(o => String\(o\._id\)\)\), plan: new Set\(planIds\) \}\)/.test(idx) && /return done\(require\('\.\/outfmt1031\.js'\)\.sweep\(Object\.assign\(\{ _gap: ctx\.judgeGaps, _lead: bareA \? bareA\.lead : undefined, intent: ctx\.intent,[\s\S]{0,800}?readAt: env\.readAt\(\),[\s\S]{0,4000}?\n\s*csrc, rsrc, cells: require\('\.\/lockslot\.js'\)\.cashCell\(me, asst, gcells\.concat\(judgeCells\)\),/.test(idx) && /catch \(e4\) \{ csrc = \{\}; \}/.test(idx) && /asst\.ownPlanIds\(env, me\)\.catch\(\(\) => \[\]\)/.test(idx) && /csrc = require\('\.\/srcmeta\.js'\)\.decorate\(csrc, me && me\.role\)/.test(idx), tag + '2h 服务端：本范围订单集合来自 ownOrdersOf，读失败＝一格不挂，随答案下发 csrc');
  // 3 去原页
  const o1 = originOf([{ tool: 'getStock' }], '');
  ok('3a', o1 && o1.url === '/pages/inventory/index' && originOf([{ tool: 'getMyPlans' }], '').url === '/pages/myplan/index' && originOf([{ tool: 'getPrices' }], '').url === '/pages/prices/index', tag + '3a 库存→库存页、我的计划→我的计划、价格→指导价');
  ok('3b', originOf([{ tool: 'getVehicleTrips' }], '') === null && originOf([{ tool: 'getStock', denied: true }], '') === null && originOf([], '') === null && originOf(undefined, 'sellHold') === null, tag + '3b 没映射的工具、被拒的工具都不出胶囊');
  const ap = JSON.parse(R('miniprogram/app.json')), pages = new Set(ap.pages.concat([].concat.apply([], (ap.subpackages || ap.subPackages || []).map(s => (s.pages || []).map(p => s.root + '/' + p)))));
  const urls = Array.from(new Set(Object.keys(mod.exports.__O || {}).map(k => mod.exports.__O[k].url)));
  const all = ['getStock', 'getMyPlans', 'getWxTasks', 'getPrices'].map(t => originOf([{ tool: t }], '')).filter(Boolean);
  ok('3c', all.length === 4 && all.every(x => pages.has(x.url.replace(/^\//, '').replace(/$/, ''))), tag + '3c 映射到的都是 app.json 里已有的页面（不新建页面）');
  // 2026-10-17 P85 改（动作行改文字胶囊）并按审核退回修订：不放宽——动作行里可点元素的完整顺序逐个钉死＝重新回答、改了再问、复制、去原页（wx:if origin.url）、👍、👎，👍👎 必须是最后两个，中间不许插别的可点元素
  const actsAt = wx.indexOf('class="acts ris"'), blkEnd = wx.indexOf('</block>', actsAt), fwxAt = wx.indexOf('class="nlw fwx"', actsAt);
  // 问085-z（b71f0fed，d2623 2a）：追问胶囊（tapFup）放到动作行之下、自成一行（nlw fwx），不在动作行里；动作行只切到它之前，追问另行钉死
  // 问092-22 fb：动作行只切到「记住这条」条（mprop，问088 L094 独立一块、不在动作行里）之前，其按钮 propNo／propSave 另有演练钉死
  const mpAt = wx.indexOf('class="mprop"', actsAt);
  // 问088 L342 换回答方式条（class="x342"，swapMode）是动作行之后独立一块、不在动作行里：动作行也切到它之前，swapMode 另行钉死在该块内且在动作行之后
  const x342At = wx.indexOf('class="x342"', actsAt);
  const actsAll = wx.slice(actsAt, blkEnd), actsBlk = wx.slice(actsAt, Math.min(...[fwxAt, mpAt, x342At, blkEnd].filter(x => x > 0)));
  // 10-29 问168／164：换回答方式不再是 x342 里的 swapMode 钮——x342 只剩一个路由标（无点击），换方式走选项列表 pick-list 的 act:'mode' 行（tapPick）；wxml 里不许再有 swapMode
  const x342End = x342At > 0 ? wx.indexOf('</view>', x342At) : -1, x342Blk = x342At > 0 ? wx.slice(x342At, x342End) : '';
  ok('3d-x342', x342At < 0 && !/x342|swapMode/.test(wx) && /<pick-list wx:if="\{\{item\.done && item\.pk && item\.kind !== 'stepcard'\}\}" pk="\{\{item\.pk\}\}" sel="\{\{item\.pkSel\}\}" selt="\{\{item\.pkSelT\}\}" data-id="\{\{item\.id\}\}" bindpick="tapPick" \/>/.test(wx) && wx.indexOf('<pick-list', actsAt) > actsAt && /act === 'mode'/.test(js), tag + '3d 换回答方式：x342 只剩路由标（无点击、wxml 无 swapMode），换方式走 pick-list 选项行 act:mode（tapPick）');
  const actOrder = (actsBlk.match(/bindtap="(\w+)"/g) || []).map(s => s.slice(9, -1)).join();
  // 问088 E/F 组「过程」半屏入口 procOpen 插在去原页与 👍 之间（已定稿落地），须 wx:if 才出；其余顺序一字不动
  // 10-31 问290余帧：动作行改线条图标——复制、👍👎、重答图标（catchtap 开模式菜单）、去原页、过程；改了再问挪到气泡下小笔（不在动作行）
  const base6 = 'copyMsg,markGood,markBad', vpgLine = (actsBlk.split('\n').filter(l => /class="vpg"/.test(l))[0] || '');
  // 问072：版本切换只允许两种完整顺序——单版 base6；多版前面多 switchVer,switchVer 且两个都在 class="vpg" wx:if="{{item.vc > 1}}" 容器内，容器之外不许再有 switchVer
  const orderOk = !/procOpen|goOrigin|openLink/.test(actsBlk) && (actOrder === base6 || (actOrder === 'switchVer,switchVer,' + base6 && /<view class="vpg" wx:if="\{\{item\.vc > 1\}\}">/.test(vpgLine) && (vpgLine.match(/bindtap="switchVer"/g) || []).length === 2 && (actsBlk.match(/bindtap="switchVer"/g) || []).length === 2 && actsBlk.indexOf('class="vpg"') < actsBlk.indexOf('bindtap="copyMsg"')));
  ok('3d', orderOk && /class="ic i-retry"[^>]*catchtap="rtMenuTap"/.test(actsBlk) && !/>去原页</.test(actsBlk) && /class="ic i-up[^>]*bindtap="markGood"/.test(actsBlk) && /class="ic i-down[^>]*bindtap="markBad"/.test(actsBlk), tag + '3d 动作行可点元素完整顺序（多版时最前多 switchVer×2 且在 vpg 容器内）＝复制、👍、👎、重答图标（开模式菜单）；问469 删了去原页、过程两个文字钮，动作行里不许再有 goOrigin／procOpen／openLink（改了再问不在动作行，在气泡下小笔）（实得 ' + actOrder + '）');
  const fwxBlk = fwxAt > 0 ? wx.slice(fwxAt, blkEnd) : '';
  // 10-29 问168：追问胶囊（fwx／tapFup）撤掉，追问并入下一步选项列表（pk.local 的 fups 行，点了发问或去页面）；动作行之后整段可点元素＝动作行原顺序＋记住这条的 propNo,propSave，别无其他 bindtap（pick-list 用 bindpick）
  ok('3d2', fwxAt < 0 && !/tapFup|class="nlw fwx"|class="fwp/.test(wx) && actsAll.indexOf('</view>\n        <view class="mprop"') > 0 && (actsAll.match(/bindtap="(\w+)"/g) || []).map(x => x.slice(9, -1)).join() === actOrder + (mpAt > actsAt ? ',propNo,propSave' : '') && /PK\.local\(\{ fups: fupsOf\(t\.fups/.test(js) && /bindpick="tapPick"/.test(actsAll), tag + '3d2 追问不再是动作行里或之下的胶囊（无 tapFup／fwx），并入下一步选项（PK.local fups）；动作行之后整段可点元素＝动作行原顺序＋propNo,propSave');
  // 10-31 问290余帧：改了再问挪到用户气泡下的小笔（mpen／editAsk），必须在气泡之后、带热区与无障碍名；删掉小笔即红
  ok('3d3', /<view class="bub [^"]*"[^>]*bindtap="editMe">\{\{item\.text\}\}<\/view>\s*<view class="mpen" wx:if="\{\{item\.text\}\}"[^>]*bindtap="editAsk"[^>]*aria-label="改了再问"/.test(wx) && /editAsk\(e\) \{/.test(js), tag + '3d3 用户气泡下有小笔（mpen→editAsk，aria-label 改了再问），且 js 有 editAsk');
  ok('3e', /origin: aiText\.originOf\(d\.steps, d\.intent\)/.test(js) && /goOrigin\(e\)[\s\S]{0,300}go\.js'\)\.go\('navigateTo', m\.origin\.url/.test(js), tag + '3e 前端按本条用到的工具取页面，点了 navigateTo');
  // 3g 动作行折行规则（10-29 问164 改：操作行为无底灰色文字钮，间距 32rpx、去竖条；热区 88；问077 的内距≥24 是针对有底胶囊，文字钮无底无边不适用，改钉「钮间 32、热区 88、无底无边无 ::before」）
  // 单版估宽超过 686rpx（750 − 页边 64）允许折成最多两行：.acts flex-wrap:wrap；.icg（👍👎）flex-shrink:0 且 margin-left:auto（不放媒体查询）；.pl flex-shrink:0 且 white-space:nowrap；行距是 8 的倍数
  {
    const pl = (css.match(/\.pl\{[^}]*\}/) || [''])[0], fin = (css.match(/\.page\.v8 \.acts \.pl, \.page\.v8\.lite \.acts \.pl\{[^}]*\}/) || [''])[0];
    const fsR = +((fin.match(/font-size:(\d+)rpx/) || [])[1] || 99), mrR = +((fin.match(/margin-right:(\d+)rpx/) || [])[1] || 0), hR = +((fin.match(/height:(\d+)rpx/) || [])[1] || 0);
    const row = [4, 4, 2, 3].reduce((t, n) => t + n * fsR + mrR, 0) + (72 * 2 + 16) + 16 * 4;
    const rows = Math.ceil(row / 686);
    const blk = wx.slice(wx.indexOf('class="acts ris"'), wx.indexOf('</block>', wx.indexOf('class="acts ris"')));
    const actsRule = (css.match(/\.page\.v8 \.acts\{[^}]*\}/) || [''])[0], icgRule = (css.match(/\.acts \.icg\{[^}]*\}/) || [''])[0];
    const gapR = +((actsRule.match(/(?:^|[ ;{])gap:(\d+)rpx/) || [])[1] || 1);
    const mqIcg = /@media[^{]*\{[^}]*\.icg\{[^}]*margin-left:auto/.test(css);
    ok('3g', mrR >= 32 && mrR % 8 === 0 && hR >= 88 && /background:transparent/.test(fin) && /border:none/.test(fin) && /box-shadow:none/.test(fin) && !/\.pl(:|::)before\s*[,{]/.test(css) && rows <= 2 && /flex-wrap:wrap/.test(actsRule) && gapR % 8 === 0 && /<view class="icg">\s*<view class="ic i-up[\s\S]*?<view class="ic i-down[\s\S]*?<\/view>\s*<text class="noted"[^>]*>已记下<\/text>\s*<view class="kst"[^>]*><view class="kck"><\/view>已进评测<\/view>\s*<\/view>/.test(blk) && /flex-shrink:0/.test(icgRule) && /margin-left:auto/.test(icgRule) && !mqIcg && /flex-shrink:0/.test(pl) && /white-space:nowrap/.test(pl) && /\.vpg\{[^}]*flex-shrink:0/.test(css), tag + '3g 动作行 375pt 估宽 ' + row + 'rpx（>686 允许两行，实 ' + rows + ' 行）、文字钮热区高 ' + hR + '≥88、钮间 ' + mrR + '≥32、无底无边无竖条、.acts 折行 gap ' + gapR + '、.icg 不收缩且 margin-left:auto（不在媒体查询里）、.pl 不收缩不截字');
  }
  // 3h P83-12 点踩后「已记下」在 👍👎 原位替换（👍👎 带 !item.noted），宽 ≤ 原组宽 160rpx，不把动作行撑出第二行
  {
    const blk = wx.slice(wx.indexOf('class="acts ris"'), wx.indexOf('</block>', wx.indexOf('class="acts ris"')));
    const nw = +((css.match(/\.icg \.noted\{[^}]*width:(\d+)rpx/) || [])[1] || 999);
    ok('3h', /class="ic i-up[^>]*wx:if="\{\{!item\.noted\}\}"/.test(blk) && /class="ic i-down[^>]*wx:if="\{\{!item\.noted\}\}"/.test(blk) && nw <= 72 * 2 + 16, tag + '3h 已记下在原位替换 👍👎，宽 ' + nw + 'rpx ≤ 160');
  }
  const rt = cp.spawnSync('git', ['diff', '--stat', 'ee0fbc3d', '--', 'miniprogram/utils/role.js'], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
  ok('3f', rt.stdout.trim() === '' || require('./_role1184b.js').onlyCuststock('ee0fbc3d'), tag + '3f ROLE_TABS（utils/role.js）与基线零差异');
}
(() => {
  console.log('\n【d1971】表体＋出处＋去原页');
  const a = [R('miniprogram/pages/aiask/index.wxml'), R('miniprogram/pages/aiask/index.js'), R('cloudfunctions/ai/assistant.js'), R('miniprogram/pages/aiask/index.wxss'), R('miniprogram/pages/aiask/aiText.js'), R('cloudfunctions/ai/index.js')];
  suite('', ...a);
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = (name, i, f, t) => {
    const b0 = K.badN(), log = console.log, lines = [], b = a.slice();
    if (a[i].indexOf(f) < 0) { ok('r', false, '反证目标找不到：' + name); return; }
    b[i] = a[i].split(f).join(t);
    console.log = x => lines.push(x);
    try { suite('', ...b); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log;
    const red = lines.filter(l => /❌/.test(l)); K.resetBad(b0);
    ok('r', red.length > 0, '反证 ' + name + '：撤回后红了 ' + red.length + ' 条｜末行红：' + String(red[red.length - 1] || '').replace(/^\s*❌\s*/, '').slice(0, 70));
  };
  rev('不过本范围订单集合（别的单位单号放行）', 2, "(x.kind === 'plan' ? visible.plan : visible.order).has(String(x.id))", 'true');
  rev('格里的数不必在结果里', 2, 'ns.every(n => pool(o).indexOf(n) >= 0)', 'true');
  rev('拿来源单号自己证明自己', 2, 'delete d.src;', '');
  rev('没给范围集合也放行', 2, 'if (!visible || !(visible.order instanceof Set) || !(visible.plan instanceof Set)) return res;', "if (!visible || !(visible.order instanceof Set) || !(visible.plan instanceof Set)) visible = { order: { has: () => true }, plan: { has: () => true } };");
  rev('数字后的文字列不留间隔（算法）', 4, 'i > 0 && num[i - 1] && !num[i]', 'false');
  rev('数字后的文字列不留间隔（样式）', 3, '.tbc.g{ padding-left:32rpx; }', '.tbc.g{ }');
  rev('数字后的文字列不留间隔（wxml 不挂 g）', 0, "{{c.g ? 'g' : ''}}", '');
  rev('数字列不右对齐', 3, '.tbc.n{ text-align:right; }', '.tbc.n{ text-align:left; }');
  rev('表体与数字格重复', 1, 'const tv = wk || grid.length ? null :', 'const tv = wk ? null :');
  rev('删掉气泡下小笔', 0, '<view class="mpen" wx:if="{{item.text}}" data-id="{{item.id}}" bindtap="editAsk" aria-role="button" aria-label="改了再问"><view class="mpi"></view></view>', '');
  rev('小笔点了不是改了再问', 0, 'bindtap="editAsk" aria-role="button" aria-label="改了再问"', 'bindtap="editMe" aria-role="button" aria-label="改了再问"');
  rev('数格上的「出处 ›」又加回（问469 已删）', 0, '<view class="gk">{{g.kl || g.k}}</view>', '<view class="gk">{{g.kl || g.k}}</view><view class="gs" wx:if="{{g.src.length}}" data-g="{{gi}}" bindtap="openCellSrc">出处 ›</view>');
  rev('没映射也出原页', 4, "for (let i = 0; i < list.length; i++) if (Object.prototype.hasOwnProperty.call(ORIGIN, list[i])) return Object.assign({}, ORIGIN[list[i]]);\n  return null;", "for (let i = 0; i < list.length; i++) if (Object.prototype.hasOwnProperty.call(ORIGIN, list[i])) return Object.assign({}, ORIGIN[list[i]]);\n  return { text: '库存页', url: '/pages/inventory/index' };");
  rev('动作行去原页文字钮又加回（问469 已删）', 0, '<text class="noted" wx:if="{{item.noted && !item.evalIn}}">已记下</text>', '<view class="pl" wx:if="{{item.origin.url}}" bindtap="goOrigin">去原页</view><text class="noted" wx:if="{{item.noted && !item.evalIn}}">已记下</text>');
  rev('映射到不存在的页面', 4, "'/pages/prices/index' }, guidePrice", "'/pages/prices_new/index' }, guidePrice");
  rev('把 👍 挪到复制图标前面', 0, '<view class="ic i-copy {{copied === item.id ? \'ok\' : \'\'}}" data-id="{{item.id}}" bindtap="copyMsg" aria-role="button" aria-label="复制"></view>', '<view class="ic i-up" data-id="{{item.id}}" bindtap="markGood" aria-role="button"></view><view class="ic i-copy {{copied === item.id ? \'ok\' : \'\'}}" data-id="{{item.id}}" bindtap="copyMsg" aria-role="button" aria-label="复制"></view>');
  rev('👍👎 之间插进别的可点元素', 0, '<view class="ic i-down {{item.bad', '<view class="pl" bindtap="copyMsg">复</view><view class="ic i-down {{item.bad');
  rev('去原页挪到 👎 之后', 0, '<text class="noted" wx:if="{{item.noted && !item.evalIn}}">已记下</text>', '<view class="pl" wx:if="{{item.origin.url}}" bindtap="goOrigin">去原页</view><text class="noted" wx:if="{{item.noted && !item.evalIn}}">已记下</text>');
  rev('「已进评测」胶囊挪出 icg', 0, '<view class="kst" wx:if="{{item.noted && item.evalIn}}"><view class="kck"></view>已进评测</view>', '');
  rev('动作行钮间距退到 16（问164 定 32）', 3, 'height:88rpx; padding:0; margin-right:32rpx; border-radius:0;', 'height:88rpx; padding:0; margin-right:16rpx; border-radius:0;');
  rev('动作行热区缩到 64（要 ≥88）', 3, 'height:88rpx; padding:0; margin-right:32rpx; border-radius:0;', 'height:64rpx; padding:0; margin-right:32rpx; border-radius:0;');
  rev('动作行文字钮加回实底', 3, 'height:88rpx; padding:0; margin-right:32rpx; border-radius:0; background:transparent;', 'height:88rpx; padding:0; margin-right:32rpx; border-radius:0; background:#E8EEEE;')
  rev('.pl 可收缩', 3, 'margin-right:32rpx; flex-shrink:0; white-space:nowrap;', 'margin-right:32rpx; white-space:nowrap;')
  rev('.pl 去掉 nowrap（会截字）', 3, 'flex-shrink:0; white-space:nowrap;', 'flex-shrink:0;');
  rev('switchVer 挪出 vpg 容器', 0, '<view class="vpg" wx:if="{{item.vc > 1}}">', '<view class="vpgx" wx:if="{{item.vc > 1}}">');
  rev('版本切换挪到胶囊之后', 0, 'bindtap="switchVer" aria-role="button" aria-label="下一版"><text class="zf"></text></view></view>', 'bindtap="switchVer" aria-role="button" aria-label="下一版"><text class="zf"></text></view></view><view class="pl" bindtap="switchVer">x</view>');
  rev('.vpg 可收缩', 3, '.vpg{ display:flex; align-items:center; flex-shrink:0;', '.vpg{ display:flex; align-items:center;');
  rev('.icg 可收缩', 3, 'gap:16rpx; flex-shrink:0; margin-left:auto; }\n.page.v8 .acts .icg .noted', 'gap:16rpx; margin-left:auto; }\n.page.v8 .acts .icg .noted');
  rev('👍👎 不成组（320pt 折行会拆开）', 0, '<view class="icg">', '<view>');
  rev('.icg 去掉 margin-left:auto（折行不靠行尾）', 3, 'flex-shrink:0; margin-left:auto; }', 'flex-shrink:0; }');
  rev('.icg 的 margin-left:auto 退回媒体查询（375 不生效）', 3, 'flex-shrink:0; margin-left:auto; }', 'flex-shrink:0; }\n@media (max-width:340px){ .page.v8 .acts .icg{ margin-left:auto; } }');
  rev('已记下不替换 👍👎（行会被撑出第二行）', 0, `<view class="ic i-up {{item.good ? 'on' : ''}}" wx:if="{{!item.noted}}"`, `<view class="ic i-up {{item.good ? 'on' : ''}}"`);
  rev('已记下加宽超过原组', 3, 'width:160rpx; text-align:center; line-height:72rpx;', 'width:240rpx; text-align:center; line-height:72rpx;');
  rev('导出 Excel 标题行被拿掉', 0, '<view class="tcg fin" wx:if="{{item.done && item.tsig && item.tbl.length && item.ttl}}">', '<view class="tcg fin" wx:if="{{false}}">');
  rev('追问胶囊挪回动作行里', 0, '<pick-list wx:if=', '<view class="pl" bindtap="tapFup">x</view><pick-list wx:if=');
  rev('换回答方式钮回到 x342 里', 0, '<pick-list wx:if="{{item.done && item.pk && item.kind !== \'stepcard\'}}"', '<view class="x342"><text class="x342tag" bindtap="swapMode">{{item.mode}}</text></view><pick-list wx:if="{{item.done && item.pk && item.kind !== \'stepcard\'}}"');
  rev('追问不再进下一步选项（PK.local 丢 fups）', 1, 'PK.local({ fups: fupsOf(', 'PK.local({ fupsX: fupsOf(')
  rev('选项块前混进别的可点元素', 0, '<pick-list wx:if=', '<text bindtap="copyMsg">x</text><pick-list wx:if=')
  K.done('d1971');
})();
