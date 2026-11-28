// d2150 N10-A：提醒卡 A 摘要条（结构、数不改、去序号去「!」、.lite、动效门控、左滑删除仍在、反证）
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0, n = 0;
const ok = (name, c) => { n++; if (!c) { console.log('✗ ' + name); bad++; } };
const js = rd('miniprogram/pages/aiask/index.js'), wx = rd('miniprogram/pages/aiask/index.wxml'), ss = rd('miniprogram/pages/aiask/index.wxss');
// 取 dkView 相关源码求值
const a = js.indexOf('const DK_TAG'), b = js.indexOf('const TOOL_NAME =');
const mk = src => new Function(src + '\nreturn { dkView, dkSplit };')();
const { dkView, dkSplit } = mk(js.slice(a, b));
// 数与单位拆分：数字原样，不改精度
ok('拆分：62.400 万', JSON.stringify(dkSplit('62.400 万')) === '{"n":"62.400","u":"万"}');
ok('拆分：12.500 吨 保留三位', dkSplit('12.500 吨').n === '12.500');
ok('拆分：无单位', dkSplit('3 天').n === '3' && dkSplit('3 天').u === '天');
ok('拆分：拆不开整串当数', dkSplit('待定').n === '待定' && dkSplit('待定').u === '');
// 三条线
const rem = dkView('rem', { id: 'G16', title: 'Φ25×9000 压了 40 天', src: '库存批次', btn: '去处理', cells: [{ label: '占库存资金', v: '31.250 万' }, { label: '占用资金', v: '62.400 万' }, { label: '库存', v: '12.500 吨' }, { label: '天数', v: '40 天' }, { label: '多出', v: '1' }] });
ok('压库：类型＝压库、赭石', rem.tag === '压库' && rem.tone === 'ochre');
ok('压库：主数＝占用资金，数不变', rem.main.k === '占用资金' && rem.main.n === '62.400' && rem.main.u === '万');
ok('小数格最多 3 个且不含主数', rem.cells.length === 3 && !rem.cells.some(c => c.k === '占用资金'));
ok('出处与按钮取原字段', rem.src === '库存批次' && rem.btn === '去处理');
const rt = dkView('rt', { id: 'G15', title: '跌价', source: '挂牌价', action: '看详情', cells: [{ k: '每吨浮亏', v: '120', hot: true }, { k: '库存', v: '8.000 吨' }] });
ok('跌价：玫瑰灰，主数＝每吨浮亏', rt.tone === 'rose' && rt.main.k === '每吨浮亏' && rt.main.n === '120' && rt.cells.length === 1);
const rm = dkView('rm', { id: 'g12', title: '价差', label: '周报', act: '看报告', cells: [{ l: '差', n: '3.500' }] });
ok('rm 线：id 小写也认，字段 l/n 映射', rm.tag === '价差' && rm.main.n === '3.500' && rm.btn === '看报告' && rm.src === '周报');
const none = dkView('rem', { id: 'G20', title: 'x', cells: [{ label: '缺口', v: '' }, { label: '库存', v: undefined }] });
ok('缺项＝不显示那一格（空值滤掉）', none.main === null && none.cells.length === 0);
const mist = dkView('rem', { id: 'G20', title: 'x', cells: [{ label: '缺口', v: '5.000 吨' }] });
ok('到货类／缺货：雾蓝', mist.tone === 'mist');
ok('不新造数：主数＋小数格的值都出自入参', [rem.main.n].concat(rem.cells.map(c => c.v)).every(v => JSON.stringify(['31.250 万', '62.400', '12.500 吨', '40 天', '1']).indexOf(v) >= 0));
// 结构
ok('wxml：无序号圆、无「!」徽', !/rmno/.test(wx.split('<!-- 2026-10-16 G15')[0].slice(wx.indexOf('class="rmg"'), wx.indexOf('class="rmmore"'))) && !/class="(remi|rtb|rs-i)"/.test(wx.slice(wx.indexOf('class="rmg"'), wx.indexOf('class="rmmore"'))));
// 2026-10-29 问164（用户「全是卡片，视觉疲劳」，规格 docs/设计/问164 表第 37 行）：提醒卡改成「一行」——无卡面无动效，整行点开＝原按钮动作（先展开数格再走动作），左滑露出 88 宽「不看了」。下列样式／结构断言逐条改钉到新行结构，意图不变（数不改、无序号、数格细线、三色、lite 与常态同形、动效门控→现在连动效也没有），判据只严不松。
const DK = wx.slice(wx.indexOf('class="rmg"'), wx.indexOf('class="rmmore"'));
ok('wxml：类型＋出处行、结论、主数（标签＋数）、细线小数格；整行点开，不再有行内按钮', ['qk', 'qkb', 'qkt', 'qks', 'qh', 'qb', 'ql', 'qnum', 'qc', 'qce', 'qcn'].every(c => DK.indexOf('class="' + c) >= 0) && /bindtap="deckRow"/.test(DK) && !/class="bt2"|class="qu"|class="qn"/.test(DK) && /\{\{item\.v\.main\.k\}\}\{\{item\.v\.main\.u \? '（' \+ item\.v\.main\.u \+ '）' : ''\}\}/.test(DK));
ok('wxml：主数与结论同一行（.qln 里 .qm 在前、.qb 在后）', /class="qln">[\s\S]*class="qm">[\s\S]*class="qb" wx:if="\{\{item\.v\.main\}\}"/.test(DK));
ok('wxml：「不看了」仍走 deckDel（catchtap），左滑绑 touchstart/touchend', /class="rmdel" data-i="\{\{index\}\}" catchtap="deckDel"/.test(wx) && /bindtouchstart="deckTs"/.test(wx) && /bindtouchend="deckTe"/.test(wx));
ok('wxml：提醒行不再挂任何入场动效类（原 mv／index*0.14 延迟已随去卡片化删除）', !/class="q [^"]*\bmv\b/.test(DK) && !/index \* 0\.14/.test(DK) && !/live && !lite \? 'mv'/.test(DK));
ok('js：左滑阈值调用 deckDel；N11 逻辑仍在', /deckTe\(e\)[\s\S]*deckDel\(e\)/.test(js) && ['deckUndo', 'disKeys', 'DIS_KEY', 'delNone'].every(k => js.indexOf(k) >= 0));
ok('js：deckGo 三路转给原处理', /onRmAct[\s\S]{0,40}/.test(js) && /deckGo\(e\)[\s\S]*onRmAct[\s\S]*rtGo[\s\S]*remGo/.test(js));
ok('js：提醒组里不渲染序号（item.no）；失败明细里的「编号」不在此组内', !/\{\{item\.no\}\}/.test(DK));
// 样式
const QB = (ss.match(/^\.q\{([^}]*)\}/m) || [])[1] || '';
ok('wss：无入场／浮入／大数落位／光扫动画（q-in、q-num、q-sw 与 .q 上的 animation 都不在了）', !/q-in|q-num|q-sw/.test(ss) && !/animation/.test(QB) && !/^\.q(?![a-z0-9-])[^{]*\{[^}]*animation\s*:/m.test(ss) && !/\.q\.mv/.test(ss));
ok('wss：三色只染左色点与类型字（--tc／--td 变量），无彩色描边无实心块无卡面', /\.q\.tn-mist\{ --tc:96,128,172;/.test(ss) && /\.q\.tn-rose\{ --tc:176,108,116;/.test(ss) && /\.q \.qkb\{[^}]*background:rgb\(var\(--tc\)\)/.test(ss) && /background:transparent/.test(QB) && !/(^|[;\s{])(border(-[a-z]+)?|border-radius|box-shadow|backdrop-filter)\s*:/.test(QB));
ok('wss：卡面的高光／色辉已去（.q 及其子样式无 inset 阴影）', !/inset 0 2rpx 0 #fff, inset 0 -36rpx/.test(ss) && !/^\.q(?![a-z0-9-])[^{]*\{[^}]*box-shadow/m.test(ss));
ok('wss：减弱动态效果下删除出场无过渡；.q 只有左滑位移一条 transition（用户手势驱动），无 keyframes 动画', /prefers-reduced-motion:reduce\)\{ \.rmrow\.out\{ transition:none; \} \}/.test(ss) && /transition:transform \.24s cubic-bezier/.test(QB) && !/animation/.test(QB));
ok('wss：.lite 与常态同形——页里不许再有 .lite .q 的实底卡规则，.q 本身无模糊无阴影无动画', !/\.lite \.q\{/.test(ss) && !/\.lite \.q,/.test(ss) && !/backdrop-filter|box-shadow|animation/.test(QB));
ok('wss：晚上好 48→40rpx（问113-C：42→40）；玻璃球 200→160rpx、小号 150→120rpx（问173 规格表：玻璃球 200→160，吉祥物素材不动）', /\.welcome \.gt\{[^}]*font-size:40rpx/.test(ss) && /^\.gico\{ width:160rpx; height:160rpx/m.test(ss) && /^\.hero\.sm \.gico\{ width:120rpx; height:120rpx/m.test(ss) && !/\.gico\{ width:200rpx/.test(ss));
ok('wss：序号圆样式已删', !/\.rmno/.test(ss));
ok('wss：「不看了」钮 88 宽、贴行右、整行高（热区≥88）；左滑位移同为 88', /^\.rmdel\{[^}]*position:absolute; right:0; top:0; bottom:0; width:88rpx;/m.test(ss) && /^\.rmrow\.sw \.q\{ transform:translateX\(-88rpx\); \}/m.test(ss) && !/\.q \.xb\{/.test(ss));
// 冻结面
const ft = fs.readdirSync(path.join(root, 'miniprogram/pages')).filter(d => /wenxi|闻喜/.test(d));
ok('闻喜库／ROLE_TABS 未被本改动触及', !/ROLE_TABS|wenxi/.test(js.slice(a, b)));
// 反证
const bump = (s, f, g) => s.replace(f, g) !== s;
ok('反证：把主数换成第一格 → 压库主数不再是占用资金', (() => { const m = mk(js.slice(a, b).rg("(DK_MAIN[id] || []).some", "([]).some").rg("if (mi < 0) mi = cells.findIndex(x => x.hot);", "")); return m.dkView('rem', { id: 'G16', cells: [{ label: '占库存资金', v: '1 万' }, { label: '占用资金', v: '2 万' }] }).main.k !== '占用资金'; })());
ok('反证：dkSplit 改成取整 → 精度检查会失败', (() => { const m = mk(js.slice(a, b).rg("return m ? { n: m[1], u: m[2] } : { n: s, u: '' };", "return m ? { n: String(parseFloat(m[1])), u: m[2] } : { n: s, u: '' };")); return m.dkSplit('12.500 吨').n !== '12.500'; })());
ok('反证：序号圆加回 → 结构检查会失败', /rmno/.test(wx.rg('<view class="qk">', '<view class="rmno">1</view><view class="qk">')));
ok('反证：把卡面加回 .q（实底／模糊／阴影／光扫动画）→ 对应检查会失败', (() => {
  const t = ss.rg('.q{ position:relative; min-height:112rpx; box-sizing:border-box; padding:24rpx 0; background:transparent;', '.q{ position:relative; min-height:112rpx; box-sizing:border-box; padding:24rpx 0; background:#FAFAF8; box-shadow:0 8rpx 16rpx rgba(0,0,0,.1); backdrop-filter:blur(8px); animation:q-in .5s;');
  const qb = (t.match(/^\.q\{([^}]*)\}/m) || [])[1] || '';
  return t !== ss && !(/background:transparent/.test(qb)) && /animation/.test(qb) && /backdrop-filter|box-shadow/.test(qb); })());
ok('反证：把 .rmdel 宽度改回 44rpx → 热区检查会失败', !/^\.rmdel\{[^}]*position:absolute; right:0; top:0; bottom:0; width:88rpx;/m.test(ss.rg('bottom:0; width:88rpx;', 'bottom:0; width:44rpx;')));
ok('反证：卡内加回行内按钮 .bt2 → 结构检查会失败', (() => { const noBtn = d => !/class="bt2"|class="qu"|class="qn"/.test(d); return noBtn(DK) && !noBtn(DK.rg('<view class="qb"', '<view class="bt2"></view><view class="qb"')); })());
console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
process.exit(bad ? 1 : 0);
