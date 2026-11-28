// d2601 · 问085 路1（aiask 页）做偏项：y2 入口图标、d2 底部快捷白玻璃方块、b1 N10、b2 N14、n3 N08、乙3 G03、问002。
// 2026-10-31 只换锚点，判据不变：任务12 aiask 去快捷钮／推荐行图标，原「存在」类断言换成「不存在」（只更严）
// 独立运行：node lab/d2601_p1_aiask.js ；每条断言带「撤修反证」（把修复撤掉，断言必须变红），末行「共 N 项，通过 M，失败 K」。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
const R = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask', p), 'utf8');
const S = { js: R('index.js'), wxml: R('index.wxml'), wxss: R('index.wxss'), tod: R('aitoday.js') };
let N = 0, M = 0, K = 0;
// pass：对源码判定；undo：撤修（返回撤掉修改的源码），撤后 pass 必须为假
function chk(name, pass, undo) {
  N++;
  let a = false, b = true;
  try { a = !!pass(S); } catch (e) { a = false; }
  try { b = !!pass(undo ? undo(S) : S); } catch (e) { b = false; }
  const good = a && !b;
  if (good) M++; else { K++; console.log('  失败：' + name + '（现状' + (a ? '过' : '红') + '，撤修后' + (b ? '仍过，反证无效' : '红') + '）'); }
  console.log((good ? '通过 ' : '失败 ') + name);
}
const sw = (k, f) => s => Object.assign({}, s, { [k]: f(s[k]) });
const cutAfter = (mark) => s => { const i = s.indexOf(mark); return i < 0 ? s : s.slice(0, i); };
const MARK_E = '/* 2026-10-18 问085 y2 今天先办入口图标';
// 取 index.js 里的纯函数
const fn = (js, names) => { const cut = from => { const i = js.indexOf(from); return js.slice(i, js.indexOf('\n}\n', i) + 3); }; return new Function('aiText', names.map(cut).join('') + '; return { shapeSell, shape, zOf };')(require('../miniprogram/pages/aiask/aiText.js')); };
const zsrc = js => js.slice(js.indexOf('const zOf = blocks'), js.indexOf('\n};', js.indexOf('const zOf = blocks')) + 3);
const load = js => { const f = new Function('aiText', ['function fmtCell', 'function shapeSell', 'function mkWk', 'function shapePc', 'function shape(d)'].map(m => { const i = js.indexOf(m); return js.slice(i, js.indexOf('\n}\n', i) + 3); }).join('') + zsrc(js) + '; return { shapeSell, shape, zOf };'); return f(require('../miniprogram/pages/aiask/aiText.js')); };

// ── 乙3 G03：千分位（元 2 位、吨 3 位）
const okSh = { status: 'ok', quote: 3860, tons: 12.5, rangeLabel: '挂牌价统计', range: { low: 3800, high: 3950 }, cases: [{ interest: 0, pnl: 12345.6 }, { interest: 1234.5, pnl: -8234.5 }, { interest: 2469, pnl: -1234567 }], sources: [{ no: 1, id: 'RK-1', tons: 1234.5, price: 3520.5 }] };
const g03 = s => { const v = load(s.js).shapeSell(okSh); return v.cells.map(c => c.v).join('|') === '12,345.60|-8,234.50|-1,234,567.00' && v.ints.join('|') === '0.00|1,234.50|2,469.00' && v.hq === '3,860.00' && v.ht === '12.500' && v.range.text === '3,800.00～3,950.00' && v.src[0].tons === '1,234.500' && v.src[0].price === '3,520.50'; };
const oldF = sw('js', t => t.replace("const f = n => fm(n, 2), ft = n => fm(n, 3);", "const f = n => (n === null || n === undefined || isNaN(Number(n)) ? '' : String(Math.round(Number(n) * 100) / 100)), ft = f;"));
chk('G03 三格盈亏、利息、现价、区间都带千分位且元 2 位；吨 3 位', g03, oldF);
chk('G03 空值与缺报价仍不出数', s => { const a = load(s.js); const v = a.shapeSell({ status: 'unavailable', reasons: ['NO_QUOTE'], cases: [] }); return !v.ok && v.cells.every(c => c.v === '缺报价') && a.shapeSell(undefined) === null; }, sw('js', t => t.replace("v: noQuote ? '缺报价' : '暂不可算', warn: true", "v: f(0), warn: true")));
// ── 问002：导出张数兜底
chk('问002 「导出 N 张」N 缺省时回落 items.length，不出 undefined', s => /item\.pick\.n === undefined \|\| item\.pick\.n === null \? \(item\.pick\.items\.length \|\| 0\) : item\.pick\.n/.test(s.wxml), sw('wxml', t => t.replace("(item.pick.items.length || 0)", "item.pick.n")));
// ── d2 底部快捷：问164（总原则「每屏最多一块玻璃面」「全是卡片，视觉疲劳」）＋问184（快捷钮只在空对话首页）取代问085 d2 的白玻璃方块：现在是无底的 48rpx 线标＋字，外层、图标都不带底／影／模糊／边
const noComment = t => t.replace(/\/\*[\s\S]*?\*\//g, '');
const rulesOf = t => { const out = []; const re = /([^{}]+)\{([^{}]*)\}/g; let m; while ((m = re.exec(noComment(t)))) out.push({ sels: m[1].split(',').map(x => x.trim()), body: m[2] }); return out; };
// 问207 用户 10-31 令（取代问085 d2／问184 快捷钮）：底部四个快捷钮整体作废，wxss 无 .quick 规则、wxml 无 .quick 节点；原「无底线标＋字」断言改成「不存在」，反证＝加回快捷钮（含白玻璃方块、有消息时仍出、降级帧）必须红
const d2 = s => rulesOf(s.wxss).every(r => !r.sels.some(x => /\.quick\b|\.qk-[a-zA-Z]+/.test(x))) && !/<scroll-view class="quick"/.test(s.wxml) && !/class="qp qk-/.test(s.wxml);
chk('d2 问207 无图标快捷钮（wxss 无 .quick、wxml 无 .quick 节点）', d2, sw('wxss', t => t + '\n.quick .qp .qi{ background-color:rgba(236,246,246,.66); box-shadow:0 8rpx 20rpx rgba(0,0,0,.1); }\n'));
chk('d2 反证：快捷钮节点又出（含有消息时）必须红', d2, sw('wxml', t => t.rg('<view class="aigen">', '<scroll-view class="quick" wx:if="{{quicks.length}}"></scroll-view><view class="aigen">')));
chk('d2 降级帧快捷钮规则又出必须红', d2, sw('wxss', t => t + '\n.page.v8.lite .quick .qp{ background:none; box-shadow:none; }\n'));
// ── b1 N10
// 问164（今天先办表）：「今天的 3 条」＋「3 / 3」胶囊 → 小标题「待你处理」一个，删「3 / 3」；.rmhn 胶囊底整条移除，wxml 也不再渲染
chk('N10 问164 删「3 / 3」：wxml 无 rmhn、wxss 无 .rmhn 规则', s => !/\brmhn\b/.test(s.wxml) && !rulesOf(s.wxss).some(r => r.sels.some(x => /\.rmhn/.test(x))), sw('wxss', t => t + '\n.rmhn{ padding:8rpx 24rpx; border-radius:999rpx; background:linear-gradient(180deg,rgba(255,255,255,.8),rgba(255,255,255,.5)); }\n'));
chk('N10 反证：wxml 又渲染 rmhn 必须红', s => !/\brmhn\b/.test(s.wxml), sw('wxml', t => t + '<text class="rmhn">3 / 3</text>'));
chk('N10 类型字随数据（卡面渲染 item.v.tag；G20 的字是「缺货」，不编「到货」）', s => /<text class="qkt">\{\{item\.v\.tag\}\}<\/text>/.test(s.wxml) && /G20: '缺货'/.test(s.js) && !/DK_TAG = \{[^}]*到货/.test(s.js), sw('js', t => t.replace("G20: '缺货'", "G20: '到货'")));
// N10 卡内按钮：乙路深色白字三色调→问001 K04-10 青瓷主档→问164（原则 4「一件事一个动作，整行可点，不另放『去办』胶囊」，10-29）整行点开，满宽「去办」胶囊 .bt2 已删。K 主档仍钉在同一类按钮 .tbtn（「去原单 ›」）上，判据不放宽
chk('N10 问164 今天先办无「去办」胶囊 .bt2（wxml 无、wxss 无规则），整行 bindtap=deckRow', s => !/class="[^"]*\bbt2\b/.test(s.wxml) && !rulesOf(s.wxss).some(r => r.sels.some(x => /\.bt2\b/.test(x))) && /<view class="q tn-\{\{item\.v\.tone\}\}"[^>]*bindtap="deckRow"/.test(s.wxml), sw('wxss', t => t + '\n.q .bt2{ color:rgba(255,255,255,.98); background-color:rgba(138,106,62,.92); }\n'));
chk('N10 反证：wxml 又放「去办」胶囊必须红', s => !/class="[^"]*\bbt2\b/.test(s.wxml), sw('wxml', t => t + '<view class="bt2">去办</view>'));
chk('N10 卡内按钮 .tbtn＝K 青瓷主档（墨字、kbp 底、kshp 影、kbd 玻璃，降级帧 kbp），不留深色白字', s => /\.page\.v8 \.tbtn\{[^}]*color:var\(--kink\);[^}]*background:var\(--kbp\); box-shadow:var\(--kshp\); -webkit-backdrop-filter:var\(--kbd\); backdrop-filter:var\(--kbd\);/.test(s.wxss) && /\.page\.v8\.lite \.tbtn\{ background:var\(--kbp\); \}/.test(s.wxss) && !/\.tbtn\{[^}]*color:rgba\(255,255,255/.test(s.wxss), sw('wxss', t => t.replace('.page.v8 .tbtn{ animation', '.page.v8 .tbtn{ color:rgba(255,255,255,.98); background:rgba(138,106,62,.92); animation')));
// ── b2 N14：玻璃分块
chk('N14 zOf 把小标题连同其后的段收成一块（g），s 原样保留', s => { const z = load(s.js).zOf; const P = x => ({ t: 'p', segs: [{ s: x }] }), H = x => ({ t: 'h', segs: [{ s: x }] }); const r = z([P('结'), P('补'), H('甲'), P('a'), P('b'), H('乙'), P('c')]); return r.g.length === 2 && r.g[0].h.segs[0].s === '甲' && r.g[0].ps.length === 2 && r.g[1].ps.length === 1 && r.s.length === 5 && z([]).g.length === 0; }, sw('js', t => t.replace('s: bs.slice(k), g }', 's: bs.slice(k), g: [] }')));
chk('N14 页面一块一个玻璃分块（nsec），且不外包白卡：.nah/.nap 自身不带底', s => /<view class="nsec" wx:for="\{\{z\.g\}\}"/.test(s.wxml) && /\.nlw \.nsec\{[^}]*backdrop-filter:blur\(24px\)[^}]*box-shadow/.test(s.wxss) && !/\.nlw \.(nah|nap)\{[^}]*(background|border|box-shadow)/.test(s.wxss) && /\.page\.v8\.lite \.nlw \.nsec\{ background:#FAFAF8/.test(s.wxss), sw('wxml', t => t.replace('<view class="nsec" wx:for="{{z.g}}"', '<view class="nsx" wx:for="{{z.g}}"')));
chk('N14 数格标签带单位、格内只放数（吨不再单独缩小）', s => { const v = load(s.js).shape({ table: [{ 项目: '在库', 吨: '86.400' }, { 项目: '已占用', 吨: '25.000' }] }); return v.grid.every(g => /（吨）$/.test(g.kl)) && /<view class="gk">\{\{g\.kl \|\| g\.k\}\}<\/view>(?:<block wx:if="\{\{g\.lock\}\}">[\s\S]*?<\/block>(?:<block wx:else>)?)?<view class="gv/.test(s.wxml); }, sw('js', t => t.replace("kl: g.u ? g.k + '（' + g.u + '）' : g.k", "kl: g.k")));
// ── n3 N08
chk('N08 数格：额度／已用／可用（万元）三位小数、单位在标签；数字不再被拦腰折断（回答文字不用 break-all）', s => { const v = load(s.js).shape({ table: [{ 项目: '额度', 万元: '800.000' }, { 项目: '已用', 万元: '560.000' }, { 项目: '可用', 万元: '240.000' }] }); const tail = s.wxss.slice(s.wxss.indexOf('.nlw .nsec{')); return v.grid.map(g => g.kl + g.v).join() === '额度（万元）800.000,已用（万元）560.000,可用（万元）240.000' && /\.nlw \.cb, \.nlw \.ocp, \.nlw \.nap\{ word-break:normal; overflow-wrap:break-word; \}/.test(tail); }, sw('wxss', t => t.replace('.nlw .cb, .nlw .ocp, .nlw .nap{ word-break:normal; overflow-wrap:break-word; }', '')));
// ── y2 今天先办入口图标
chk('y2 今天先办每个入口图标（aitoday 里出现的 ic）都有白圆底线标', s => { const ics = [...new Set([...s.tod.matchAll(/ic: '(\w+)'/g)].map(m => m[1]))]; return ics.length >= 6 && ics.every(k => new RegExp('\\.eic-' + k + '\\{ background-image:url\\("data:image/svg\\+xml;base64,').test(s.wxss)) && /\.eic\{ background-color:rgba\(236,246,246,\.66\); -webkit-backdrop-filter:var\(--kbd\); backdrop-filter:var\(--kbd\);/.test(s.wxss); }, sw('wxss', cutAfter(MARK_E)));
// ── 问085 乙 E01 导出卡玻璃、选择框方块、E05 表格玻璃、迷你文件卡、G03 数格居中
chk('E01 导出文件卡是玻璃卡（白渐变＋亮边＋投影，不加 backdrop-filter：d2140 白屏守卫），图标 80rpx', s => /\n\.fcd\{[^\n]*linear-gradient\(180deg,rgba\(255,255,255,\.72\)[^\n]*box-shadow:inset 0 2rpx 0 #FEFEFC/.test(s.wxss) && !/\n\.fcd\{[^\n]*backdrop-filter/.test(s.wxss) && /\.fic\{[^}]*width:80rpx/.test(s.wxss), sw('wxss', t => t.replace(/(\n\.fcd\{[^\n]*?)background:linear-gradient\(180deg,rgba\(255,255,255,\.72\),rgba\(255,255,255,\.44\)\);/, '$1background:none;')));
chk('E01 选择框是圆角方块并在选中时出对勾（问469：对勾不再是 ✓ 字，改 .pkc.on::after 细线勾；问807 起细线勾换集中遮罩图标 --zk）', s => /<view class="pkc \{\{p\.on \? 'on' : ''\}\}"><\/view>/.test(s.wxml) && !/class="pkc[^>]*>\s*<text[^>]*>✓/.test(s.wxml) && /\n\.pkc\.on::after\{[^\n]*-webkit-mask:var\(--zk\)/.test(s.wxss) && !/\n\.pkc\.on::after\{[^\n]*border-right/.test(s.wxss) && /\n\.pkc\{[^\n]*border-radius:16rpx/.test(s.wxss), sw('wxss', t => t.replace(/(\n\.pkc\{[^\n]*)border-radius:16rpx/, '$1border-radius:50%')));
chk('E05 标题行与表格同包一层玻璃（tcg）；降级帧无模糊', s => /class="tcg fin"/.test(s.wxml) && /\.lite \.tcg\{/.test(s.wxss), sw('wxml', t => t.replace('class="tcg fin"', 'class="tcx fin"')));
chk('E05 与上表一致的文件卡走迷你卡（只写行数，不再整张卡）', s => /<view class="fcd mini fin" wx:if="\{\{f\.same\}\}">/.test(s.wxml) && /\.fcd\.mini/.test(s.wxss), sw('wxml', t => t.replace('fcd mini fin', 'fcd fin')));
chk('G03 数格居中对齐，亏损数字降级帧不变红', s => /\.shc > \.nmg > \.nmc\{ align-items:center; text-align:center; \}/.test(s.wxss) && /\.lite \.shc \.nmv\.neg\{ color:var\(--ink\); \}/.test(s.wxss), sw('wxss', t => t.replace('.shc > .nmg > .nmc{ align-items:center; text-align:center; }', '')));
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K > 0 ? 1 : 0);
