// d2280 · 2026-10-16 N22 周报 AI 建议三段式（问题 → 依据 ≤3 数格 → 下一步 ≤3 胶囊）
//   卡：研判／亏损单／滞销／待补；胶囊只跳现有页或带好问题去 AI 助手；亏损单卡不标推荐；「较比较期」改「比上周／比上月」；.lite 实底无模糊。
//   反证：本文件不带环境变量跑完全过后，逐条撤掉修复再跑自己，必须全红（退出码非 0 且不是 3）。
// 用法：node lab/d2280_n22_weekly_ai_three_part.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2280_MUT ? JSON.parse(process.env.D2280_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync;
  const patch = (fp, t) => {
    const hit = MUT.list.filter(m => fp.endsWith(m.file));
    for (const m of hit) { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file); process.exit(3); } t = t.split(m.from).join(m.to); }
    return t;
  };
  fs.readFileSync = function (f) {
    const s = orig.apply(fs, arguments);
    const fp = typeof f === 'string' ? f.replace(/\\/g, '/') : '';
    if (!fp || !MUT.list.some(m => fp.endsWith(m.file))) return s;
    const t = patch(fp, String(s));
    return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t);
  };
  const M = require('module'), js = M._extensions['.js'];
  M._extensions['.js'] = function (mod, filename) {
    const fp = filename.replace(/\\/g, '/');
    if (!MUT.list.some(m => fp.endsWith(m.file))) return js(mod, filename);
    mod._compile(patch(fp, orig.call(fs, filename, 'utf8')), filename);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const log0 = console.log; console.log = () => {};
const base = require('./d600_weeklyreport_math.js');
const { mkPage } = require('./mpload');
console.log = log0;
const W = require('../cloudfunctions/api/weeklyreport');
const AC = require('../miniprogram/pages/report/aicards.js');
const clone = x => JSON.parse(JSON.stringify(x));
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const BOSS = { _id: 'u1', role: 'boss', status: 'active', orgUnit: '公司领导' };
const ADMIN = { _id: 'a1', role: 'admin', status: 'active' };
const withLoss = () => {
  const i = clone(base.input); i.approvalHours = 24; i.period = { kind: 'week' };
  const mk = (id, date, w, amt, party) => ({ _id: id, code: id, mode: 'out', wxStatus: 'done', date, orgUnit: '电商分公司', salesOpenid: 'fake-sales-a', party, payStatus: 'unpaid', items: [{ spec: 'Φ16×9000', weight: w, pieces: 1, salePrice: amt / w, saleAmount: amt }] });
  i.sources.orders.rows.push({ _id: 'i3', code: 'IN-C', mode: 'in', date: '2026-09-22', items: [{ spec: 'Φ16×9000', weight: 2, settled: true, costPrice: 3200, costAmount: 6400 }] });
  i.sources.orders.rows.push(mk('LOSS-C', '2026-09-29', 5, 14000, 'FAKE_北辰'), mk('LOSS-B', '2026-09-30', 3, 8400, 'FAKE_通达'), mk('LOSS-A', '2026-10-01', 2, 6000, 'FAKE_华澳'));
  return i;
};
const deps = i => ({ today: i.today, asOfMs: i.asOfMs, approvalHours: 24, loadSources: async () => i.sources, readSnapshot: async () => null, reportBad: async () => {} });
const calc = { costFen: 74400000, dayFen: 1610, accFen: 5000, markFen: 400000, perFen: 390000, diffFen: 10000, idleDays: 23, slowDays: 20, tons: '18.600', stockFen: 90000000, stockPct: 83 };
const SL = { hit: { spec: 'Φ20', title: 'Φ20 已 23 天没出过一吨', cells: [{ label: '没出货', v: '23 天' }, { label: '在库', v: '18.600 吨' }, { label: '超门槛', v: '3 天' }], src: '出库单 最近一笔 10-08', btn: '看测算', calc } };

async function main() {
  // ---------- 卡面（纯函数）----------
  const slow = AC.build({ sl: SL })[0];
  ok(slow.cells.length === 3 && slow.cells.map(c => c.l).join('|') === '在库（吨）|占库存资金（万元）|每天占用（元）', '滞销：数格只留 在库／占库存资金／每天占用（实得 ' + slow.cells.map(c => c.l).join('|') + '）');
  ok(!slow.cells.some(c => /门槛/.test(c.l)) && !slow.main && !slow.ring && !slow.stockBar, '滞销：去掉重复的「超门槛」，不再有大号主数／圆环／细条');
  ok(slow.cells[0].n === '18.600' && slow.cells[1].n === '74.400' && slow.cells[2].n === '16.10' && slow.title === 'Φ20 已 23 天没出过一吨', '滞销：数照 calc 出（实得 ' + slow.cells.map(c => c.n).join('／') + '）');
  ok(JSON.stringify(slow.opts.map(o => o.t + ':' + o.a)) === '["看卖还是压:calc","看这个规格的出库:flow"]', '滞销：下一步＝看卖还是压、看这个规格的出库');
  const noCalc = AC.build({ sl: { hit: { title: 't', cells: [{ label: '没出货', v: '1 天' }, { label: '超门槛', v: '1 天' }], src: '', btn: '看测算', calc: null } } })[0];
  ok(noCalc.opts[0].a === 'prio' && noCalc.cells.length === 1, '滞销没有测算：第一颗回落去优先级页，也不带「超门槛」');
  const ai1 = AC.build({ ai: { line: '本周毛利走高', full: '本周毛利走高。', can: true, stale: false } })[0];
  ok(ai1.tag === '研判' && ai1.opts.length === 2 && ai1.opts[0].a === 'ai' && ai1.opts[1].a === 'ask' && ai1.opts[1].q.length > 0, '研判（线上旧文本）：看研判＋带好问题问 AI');
  const ai3 = AC.build({ ai: { line: '12×9 压价', full: '问题：12×9 这周被压价，少赚 0.866 万元\n依据：每吨比均价低 85 元，出库 101.882 吨\n下一步：①看 12×9 的出库；②问 AI 为什么降', can: true, stale: false } })[0];
  ok(ai3.title === '12×9 这周被压价，少赚 0.866 万元' && ai3.sub.indexOf('每吨比均价低 85') === 0 && JSON.stringify(ai3.opts.map(o => o.t)) === '["看 12×9 的出库","问 AI 为什么降"]' && ai3.opts.every(o => o.a === 'ask'), '研判（三行输出）：问题＝标题、依据一行、下一步按 ①② 拆成胶囊');
  ok(AC.build({ ai: { line: 'x', full: '问题：a\n下一步：①一；②二；③三；④四', can: true } })[0].opts.length === 3, '胶囊最多 3 颗');
  // 2026-10-17 退回项 3：依据拆成 ≤3 个「标签＋数＋单位」数格＋固定出处
  const ai3c = AC.build({ ai: { line: 'x', full: '问题：12×9 这周被压价，少赚 0.866 万元\n依据：每吨比均价低 85 元，出库 101.882 吨，占降幅 71%\n下一步：①看 12×9 的出库；②问 AI 为什么降', can: true, stale: false } })[0];
  ok(ai3c.cells.map(c => c.l + ':' + c.n + c.u).join('|') === '每吨比均价低（元/吨）:85.00|出库（吨）:101.882|占降幅（%）:71' && ai3c.cells[0].cls === 'dn' && ai3c.tri === true, '研判依据：拆成 3 个数格（标签上、数字下，元 2 位、吨 3 位、百分比照原样，每吨的元写成元/吨）（实得 ' + ai3c.cells.map(c => c.l + ':' + c.n + c.u).join('|') + '）');
  ok(ai3c.src === '周报结论、出库单' && ai3c.sub.indexOf('每吨比均价低') === 0, '研判：出处固定「周报结论、出库单」，依据原句仍留在 sub');
  ok(!/\d/.test(ai3c.cells.map(c => c.l).join('')) && ai3c.cells.every(c => ai3c.sub.indexOf(String(Number(c.n.replace(/,/g, ''))).replace(/\.0+$/, '')) >= 0), '研判数格：只用依据行里原有的数，不编');
  ok(ai3.cells.length === 2 && ai3.cells[1].n === '101.882' && ai3.cells[1].l === '出库（吨）' && !ai3.cells[1].u, '研判依据只有两段：就两个数格');
  const aiBad = AC.build({ ai: { line: 'x', full: '问题：a\n依据：这周压价比较多，请留意\n下一步：①一', can: true } })[0];
  ok(aiBad.cells.length === 0 && aiBad.tri === false && aiBad.sub === '这周压价比较多，请留意', '依据拆不出数格：退回一句话（sub），不出数格');
  const aiMany = AC.build({ ai: { line: 'x', full: '问题：a\n依据：出库 1 吨，入库 2 吨，在库 3 吨，占用 4 吨\n下一步：①一', can: true } })[0];
  ok(aiMany.cells.length === 0 && aiMany.sub.indexOf('占用 4 吨') > 0, '依据超过 3 段：退回一句话，不截成 3 个');
  const stuck = [{ k: 'est', v: '35.784', u: '吨', tap: true }];
  const inc = AC.build({ ai: { line: '数据不全，暂不研判', full: '', can: false }, v: { stuck } })[0];
  ok(inc.tag === '待补' && inc.title === '缺 35.784 吨入库的实际价，暂不判断' && inc.opts.length === 1 && inc.opts[0].t === '去补实际价' && inc.opts[0].a === 'est', '数据不全：写缺什么，只有一颗「去补实际价」');
  const inc2 = AC.build({ ai: { line: '数据不全，暂不研判', full: '', can: false }, v: { stuck: [{ k: 'est', v: '1.000', u: '吨', tap: false }] } })[0];
  // 2026-10-17 退回项 4：周报 ESTIMATE_NOT_SETTLED 的 ref.total（缺价入库单张数）有就照预览两格；没有就保持原样不编
  const incN = AC.build({ ai: { line: '数据不全，暂不研判', full: '', can: false }, v: { stuck: [{ k: 'est', v: '35.784', u: '吨', n: 3, tap: true }] } })[0];
  ok(incN.title === '缺 3 张入库单的实际价，暂不判断' && incN.cells.map(c => c.l + ':' + c.n + c.u).join('|') === '缺价入库单（张）:3|涉及（吨）:35.784' && incN.opts.length === 1, '待补有张数：标题「缺 3 张入库单的实际价，暂不判断」、两格「缺价入库单 3 张｜涉及 35.784 吨」');
  ok(inc.cells.length === 1 && inc.cells[0].n === '35.784' && inc.cells[0].l === '涉及（吨）' && !inc.cells[0].u, '待补没有张数：保持原样只一格，不编张数');
  ok(/n: b\.ref && Number\.isFinite\(b\.ref\.total\) && b\.ref\.total > 0 \? b\.ref\.total : 0/.test(rd('miniprogram/pages/report/index.js')), '页面：张数取周报 ESTIMATE_NOT_SETTLED 的 ref.total（没有就 0）');
  ok(inc.tone === 'wait', '待补卡带 tone=wait（灰色玻璃）');
  ok(inc2.opts.length === 0, '旧封存点不进去：不给「去补实际价」');
  const inc3 = AC.build({ ai: { line: '数据不全，暂不研判', full: '', can: false } })[0];
  ok(inc3.title === '数据不全，暂不研判' && inc3.opts.length === 0 && !inc3.act, '没有缺价明细：保留原来那句，没有胶囊');
  const L = { rows: [{ code: 'LOSS-C', cust: 'FAKE_北辰', tons: '5.000', per: '−400.00', sum: '−2,000.00', red: true }, { code: 'LOSS-B', cust: 'FAKE_通达', tons: '3.000', per: '−400.00', sum: '−1,200.00' }] };
  const lo = AC.build({ lossAll: L })[0];
  ok(lo.id === 'lossord' && lo.title === 'FAKE_北辰 的 LOSS-C 亏 2,000.00 元', '亏损单：问题带客户、单号、金额（实得 ' + lo.title + '）');
  ok(lo.cells.map(c => c.l + ':' + c.n).join('|') === '出库（吨）:5.000|每吨（元）:−400.00|合计（元）:−2,000.00', '亏损单：出库／每吨／合计三格');
  ok(JSON.stringify(lo.opts.map(o => o.t + ':' + o.a)) === '["去待确认:lossp","问 AI 为什么亏:ask"]' && lo.opts[1].q.indexOf('LOSS-C') >= 0, '亏损单：只有去待确认、问 AI 为什么亏');
  ok(!/推荐/.test(JSON.stringify(lo)), '亏损单：不标「推荐」');
  ok(AC.build({ lossAll: null }).length === 0, '没有亏损清单不出亏损单卡');
  const all = AC.build({ sl: SL, ai: { line: 'x', full: 'x', can: true }, lossAll: L });
  ok(all.every(c => !c.opts || c.opts.length <= 3) && all.every(c => !c.cells || c.cells.length <= 3), '每张卡数格≤3、胶囊≤3');
  ok(all.map(c => c.id).join(',') === 'slow,ai,lossord', '顺序：滞销、研判、亏损单');
  // ---------- 页面 ----------
  const wl = withLoss();
  const rb = await W.serve(BOSS, { period: { kind: 'week' } }, deps(wl));
  const ra = await W.serve(ADMIN, { period: { kind: 'week' } }, deps(wl));
  const nav = [];
  const pageFor = (role, rep, kind) => {
    const me = { role, status: 'active', orgUnit: '公司领导' };
    const pg = mkPage('pages/report/index.js', { call: async a => (a === 'qWeeklyReport' ? rep : { ok: false }), alert: () => {}, askNotice: async () => true, me, fetchMe: async () => me });
    globalThis.wx.navigateTo = o => { nav.push(['nav', o.url]); }; globalThis.wx.switchTab = o => { nav.push(['tab', o.url]); };
    pg.data.kind = kind; return pg;
  };
  const pg = pageFor('boss', clone(rb), 'week'); pg.load(); await new Promise(r => setTimeout(r, 80));
  const cards = pg.data.aiCards || [];
  const lc = cards.filter(c => c.id === 'lossord')[0];
  ok(lc && lc.title === 'FAKE_北辰 的 LOSS-C 亏 2,000.00 元', '页面：公司领导的卡栈里有最大一单的亏损单卡（实得 ' + cards.map(c => c.id) + '）');
  const pa = pageFor('admin', clone(ra), 'week'); pa.load(); await new Promise(r => setTimeout(r, 80));
  ok((pa.data.aiCards || []).some(c => c.id === 'lossord'), '页面：运维能看到亏损单卡（问353：运维全部功能可用）');
  { const rn = clone(ra); rn.lossOrders = null; const pn = pageFor('admin', rn, 'week'); pn.load(); await new Promise(r => setTimeout(r, 80));
    ok(!(pn.data.aiCards || []).some(c => c.id === 'lossord'), '反证：运维的报告里没有亏损清单时看不到亏损单卡（上一条断言因此有判别力）'); }
  const vs = JSON.stringify(pg.data.v || {});
  ok(vs.indexOf('较比较期') < 0 && vs.indexOf('比上周同期') >= 0 && pg.data.v.cw === '比上周同期', '页面：本周说「比上周同期」（问094-6-02），不再有「较比较期」（cw=' + (pg.data.v && pg.data.v.cw) + '）');
  const rmo = await W.serve(BOSS, { period: { kind: 'month' } }, deps(wl));
  const pm = pageFor('boss', clone(rmo), 'month'); pm.load(); await new Promise(r => setTimeout(r, 80));
  ok(pm.data.v.cw === '比上月同期' && JSON.stringify(pm.data.v).indexOf('较比较期') < 0, '页面：本月说「比上月同期」（问094-6-02）');
  // 胶囊动作
  const idx = k => (pg.data.aiCards || []).map(c => c.id).indexOf(k);
  pg.setData({ aiCards: AC.build({ sl: SL, lossAll: L, ai: { line: '数据不全，暂不研判', full: '', can: false }, v: { stuck } }) });
  const tap = (id, j) => pg.cardOpt({ currentTarget: { dataset: { i: String(idx(id)), j: String(j) } } });
  nav.length = 0; tap('slow', 1); ok(JSON.stringify(nav) === '[["nav","/pages/list-tool/index?spec=' + encodeURIComponent(String(SL.hit.spec || '')) + '"]]' && !!SL.hit.spec, '胶囊「看这个规格的出库」去流水页（实得 ' + JSON.stringify(nav) + '）');
  nav.length = 0; tap('lossord', 0); ok(nav.length === 1 && nav[0][1] === '/pages/losspending/index', '胶囊「去待确认」去亏损待确认页');
  nav.length = 0; tap('lossord', 1);
  ok(nav.length === 1 && /^\/pages\/aiask\/index\?q=/.test(nav[0][1]) && /&skill=weekly&byButton=1$/.test(nav[0][1]) && decodeURIComponent(nav[0][1].split('q=')[1].split('&')[0]).indexOf('LOSS-C') >= 0, '胶囊「问 AI 为什么亏」带好问题去 AI 助手');
  let spy = ''; pg.stuckTap = e => { spy = e.currentTarget.dataset.k; };
  tap('ai', 0); ok(spy === 'est', '胶囊「去补实际价」走暂估那条的跳转');
  tap('slow', 0); ok(pg.data.calcShow === true, '胶囊「看卖还是压」开测算半屏');
  // ---------- 模板与样式 ----------
  const wxml = rd('miniprogram/pages/report/index.wxml').replace(/<!--[\s\S]*?-->/g, ''), wxss = rd('miniprogram/pages/report/index.wxss');
  ok(/<view class="aopts" wx:if="\{\{item\.opts && item\.opts\.length\}\}">[\s\S]*?catchtap="cardOpt"/.test(wxml) && wxml.indexOf('较比较期') < 0, '模板：卡底有下一步胶囊行，「较比较期」不再出现');
  ok(/wx:if="\{\{item\.act && !item\.opts\}\}"/.test(wxml), '模板：有胶囊的卡不再叠旧的单按钮');
  ok(/\.aopt\{[^}]*backdrop-filter|\.aopt\{[^}]*linear-gradient\(180deg,rgba\(253,251,247,\.78\)/.test(wxss), '样式：胶囊是玻璃');
  const lt = (wxss.match(/\.aiwrap\.lite \.aopt\{[^}]*\}/) || [''])[0];
  ok(/backdrop-filter:none/.test(lt) && /box-shadow:none/.test(lt) && !/blur\(/.test(lt), '.lite：胶囊实底、无模糊、无阴影');
  ok(!/#fff\b|#FFFFFF/i.test(wxss.slice(wxss.indexOf('N22 三段式'))), '样式：不用纯白');
  // 退回项 1、2：卡头「!」小圆标＋右上角 AI 徽章；小标题「AI 建议」＋AI 徽章；胶囊按卡色染玻璃、字后带 ›
  ok(/<view class="aih"><text>AI 建议<\/text><text class="aiai">AI<\/text>(<view class="aplw" wx:if="\{\{!cardsOpen && aiCards\.length > 1\}\}" bindtap="cardsToggle" aria-role="button"><text class="apl">1\/\{\{aiCards\.length\}\} 展开 ⌄<\/text><\/view>)?<\/view>/.test(wxml) && wxml.indexOf('class="aih"') < wxml.indexOf('class="stk s2'), '模板：卡栈上方有小标题「AI 建议」＋AI 徽章');
  ok(/<view class="aict"><text class="aib">!<\/text><text class="aitag">\{\{item\.tag\}\}<\/text><text class="aiai">AI<\/text><\/view>\s*<view class="aitt">/.test(wxml), '模板：卡头＝「!」小圆标＋类型标签＋右上角 AI 徽章，问题在下一行');
  { const iS = wxml.indexOf('<view class="stamps" wx:if="{{v.stamps.verOdd'), iA = wxml.indexOf('class="aiwrap'), iC = wxml.indexOf('class="card con"');
    ok(iS > 0 && iC > iS && iA > iC && iA > wxml.indexOf('该定的三件事'), '模板顺序（问094-8-08 问105）：标签胶囊行 → 结论卡 → 该定的三件事里的 AI 建议卡栈（' + [iS, iC, iA].join('<') + '）'); }
  ok(/item\.sub && !item\.tri/.test(wxml) && /class="cu" wx:if="\{\{c\.u\}\}"/.test(wxml) && /item\.tone \? 't-' \+ item\.tone/.test(wxml), '模板：有数格时不重复显示依据原句；单位小字；待补灰色');
  ok(/\.aopt::after\{[^}]*-webkit-mask:var\(--zf\)/.test(wxss) && /\.aopt\{[^}]*linear-gradient\(180deg,rgba\(253,251,247,\.9\),rgba\(var\(--tc\),\.24\)\)[^}]*rgb\(var\(--td\)\)|\.aopt\{[^}]*color:rgb\(var\(--td\)\)[^}]*rgba\(var\(--tc\),\.24\)/.test(wxss), '样式：胶囊按卡色染在玻璃里、字后带「›」');
  ok(/\.aic\.k-ai,\.aic\.k-item\{--tc:100,128,108;--td:64,88,72;\}/.test(wxss) && /\.aic\.k-loss\{--tc:176,108,84;--td:138,70,52;\}/.test(wxss) && /\.aic\.k-slow,\.aic\.k-alert\{--tc:168,128,66;--td:122,92,42;\}/.test(wxss) && /\.aic\.t-wait\{--tc:120,126,134/.test(wxss), '样式：研判绿、亏损红棕、滞销琥珀、待补灰（照预览 --tc／--td）');
  ok(/\.aiai\{[^}]*linear-gradient\(135deg,#3E6FD8,#8B5CF6\)/.test(wxss) && /\.aiwrap\.lite \.aiai\{background:#43464A;\}/.test(wxss), '样式：AI 徽章蓝紫渐变，.lite 实底灰');
  // 2026-10-17 退回项 1：压在底下的卡照预览 .pk 露出各自标签＋标题一行；收起时没有「1 / 3 展开」药丸（预览里没有）
  ok(/class="stk s1 k-\{\{aiCards\[1\]\.kind\}\}"[^\n]*bindtap="cardsToggle"><text class="stb">\{\{aiCards\[1\]\.tag\}\}<\/text>\{\{aiCards\[1\]\.title\}\}<\/view>/.test(wxml) && /class="stk s2 k-\{\{aiCards\[2\]\.kind\}\}"[^\n]*bindtap="cardsToggle"><text class="stb">\{\{aiCards\[2\]\.tag\}\}<\/text>\{\{aiCards\[2\]\.title\}\}<\/view>/.test(wxml), '模板：叠在下面的第 2、3 张露出各自的标签＋标题一行，点它展开');
  // 审核 10-19：3d524b22（问085 N17 做偏项收口）照定稿把「1/N 展开 ⌄」药丸放进「AI 建议」标题行右端（只收起且多于一张时出）；叠层卡行里仍不画，展开后另有「收起」
  { const w0 = wxml.replace(/<!--[\s\S]*?-->/g, '');
    const wA = w0.slice(w0.indexOf('class="aiwrap'), w0.indexOf('<view class="dtk"'));
    ok((wA.match(/展开/g) || []).length === 1 && /<view class="aplw" wx:if="\{\{!cardsOpen && aiCards\.length > 1\}\}"[^>]*><text class="apl">1\/\{\{aiCards\.length\}\} 展开 ⌄<\/text><\/view>/.test(w0) && !/class="stk[^"]*"[^\n]*展开/.test(wA) && /class="apill" wx:if="\{\{cardsOpen && aiCards\.length > 1\}\}"[^>]*>收起 ⌃/.test(w0), '模板：「1/N 展开」药丸只在标题行右端且只在收起时出（叠层行里没有），展开后才有「收起」'); }
  ok(wxml.indexOf('class="stk s1') > wxml.indexOf('wx:for="{{aiCards}}"'), '模板：叠层压在主卡下面（在卡循环之后）');
  { const sk = (wxss.match(/\n\.stk\{[^}]*\}/) || [''])[0];
    ok(/position:relative/.test(sk) && /margin:-24rpx 48rpx 0/.test(sk) && /text-overflow:ellipsis/.test(sk) && /border-radius:0 0 44rpx 44rpx/.test(sk) && /--tc:/.test(sk) && !/position:absolute/.test(sk), '样式：叠层卡在流里、负外边距压住上一张下沿、一行省略、只圆下角、带卡色'); }
  // 退回项 2：真正的取数不完整——周报回包 ready:false、没有数，页面：胶囊「取数不完整」、结论位「取数不完整，暂不比较」、四个数格不出比上周的数
  const incRep = { ready: false, complete: false, code: 'SOURCE_INCOMPLETE', missing: [], summary: null, comparison: null, factors: null, blocks: [], period: clone(rb.period), asOfBJ: rb.asOfBJ, calculationVersion: rb.calculationVersion, bottlenecks: [{ code: 'ESTIMATE_NOT_SETTLED', quantityMilli: 35784, ref: { ids: ['a', 'b', 'c'], total: 3, capped: false } }] };
  const pi = pageFor('boss', clone(incRep), 'week'); pi.load(); await new Promise(r => setTimeout(r, 80));
  ok(pi.data.v.stamps.full === false && pi.data.v.con === null && pi.data.v.conNo === '取数不完整，暂不比较', '取数不完整：胶囊不完整、没有「比上周多…」结论、结论位写「取数不完整，暂不比较」（实得 ' + JSON.stringify([pi.data.v.stamps.full, pi.data.v.con, pi.data.v.conNo]) + '）');
  ok(pi.data.v.cards.every(c => c.val === '—' && c.cmp === '取数不完整，暂不比较'), '取数不完整：四个数格全是「—」，不出比上周的数');
  ok(pi.data.aiCards.length >= 1 && pi.data.aiCards[0].title === '缺 3 张入库单的实际价，暂不判断' && pi.data.aiCards[0].cells.map(c => c.l + c.n + c.u).join('|') === '缺价入库单（张）3|涉及（吨）35.784', '取数不完整：第一张是待补卡，缺 3 张、涉及 35.784 吨');
  ok(pg.data.v.conNo === '' && !!pg.data.v.con, '取数完整：不出「取数不完整」句，照常出结论');
  ok(/<view class="card con" wx:elif="\{\{!v\.pe && v\.conNo\}\}"><view class="conl">\{\{v\.conNo\}\}<\/view><\/view>/.test(wxml), '模板：没有结论时结论位显示 conNo');
  ok(/\.aic\.k-spread\{--tc:160,98,112;--td:128,66,82;\}/.test(wxss) && /\.stk\.k-spread\{--tc:160,98,112;--td:128,66,82;\}/.test(wxss), '样式：价差卡与压在下面的价差行都用预览色 160,98,112／128,66,82');
  console.log(bad ? '\n❌ d2280 ' + bad + ' 处不对' : '\n✅ d2280 全过');
  process.exitCode = bad ? 1 : 0;
}

const A_ = 'miniprogram/pages/report/aicards.js', P_ = 'miniprogram/pages/report/index.';
const MUTS = [
  ['价差卡色调回蓝', 'miniprogram/pages/report/index.wxss', ".aic.k-spread{--tc:160,98,112;--td:128,66,82;}", ".aic.k-spread{--tc:88,118,160;--td:62,86,128;}"],
  ['价差栈行色调回蓝', 'miniprogram/pages/report/index.wxss', ".stk.k-spread{--tc:160,98,112;--td:128,66,82;}", ".stk.k-spread{--tc:88,118,160;--td:62,86,128;}"],
  ['滞销保留超门槛', A_, "filter(c => !/门槛/.test(String(c.label))).map", "map"],
  ['滞销保留圆环主数', A_, "    card.opts = [{ t: '看卖还是压'", "    card.main = { l: 'x', n: 'x' }; card.opts = [{ t: '看卖还是压'"],
  ['滞销缺每天占用', A_, "if (num(k.dayFen)) card.cells.push", "if (false) card.cells.push"],
  ['滞销第二颗换了', A_, "{ t: '看这个规格的出库', a: 'flow' }", "{ t: '看这个规格的出库', a: 'prio' }"],
  ['待补不分缺价', A_, "const est = !ai.can && m.v", "const est = false && m.v"],
  ['待补给多颗', A_, "opts: est.tap ? [{ t: '去补实际价', a: 'est' }] : []", "opts: [{ t: '去补实际价', a: 'est' }, { t: '看研判', a: 'ai' }]"],
  ['旧封存也给补价', A_, "opts: est.tap ? [", "opts: true ? ["],
  ['三行输出不拆', A_, "const p3 = ai.can ? parse3(ai.full) : null;", "const p3 = null;"],
  ['胶囊不设上限', A_, ".split(/[①②③]/).map(x => x.trim().replace(/[；;。]+$/, '')).filter(Boolean).slice(0, 3)", ".split(/[①②③④]/).map(x => x.trim().replace(/[；;。]+$/, '')).filter(Boolean)"],
  ['亏损单卡标推荐', A_, "{ t: '去待确认', a: 'lossp' }", "{ t: '去待确认（推荐）', a: 'lossp' }"],
  ['亏损单多一颗', A_, "q: (r.cust ? r.cust + ' 的 ' : '') + r.code + ' 这单为什么亏，亏在价格还是成本' }] });", "q: 'x' }, { t: '通知业务经理', a: 'ask', q: 'y' }] });"],
  ['亏损单不用清单第一行', A_, "const r = m.lossAll.rows[0], amt", "const r = m.lossAll.rows[m.lossAll.rows.length - 1], amt"],
  ['金额带负号', A_, "amt = stripSign(r.sum);", "amt = r.sum;"],
  ['卡栈不吃亏损清单', A_, "if (m.lossAll && m.lossAll.rows && m.lossAll.rows[0])", "if (false)"],
  ['比上周不分月', P_ + 'js', "({ month: '比上月同期', custom: '比上期', lastWeek: '比上上周' })[this.data.kind] || '比上周同期'", "'比上周同期'"],
  ['还是较比较期', P_ + 'js', "const CW = (ctx && ctx.cmpW) || '比上周同期';", "const CW = '较比较期';"],
  ['流水页胶囊跳错', P_ + 'js', "go('navigateTo', '/pages/list-tool/index' + (c.spec ? '?spec=' + encodeURIComponent(String(c.spec)) : ''), { what: '流水页', hard: true });   // 问837：二级页带规格筛选、左上返回回本页\n    else if (o.a === 'lossp')", "go('switchTab', '/pages/stock/index', { what: '流水页', hard: true });\n    else if (o.a === 'lossp')"],
  ['问AI不带技能', P_ + 'js', "+ '&skill=weekly&byButton=1'", "+ ''"],
  ['有胶囊还叠旧按钮', P_ + 'wxml', 'wx:if="{{item.act && !item.opts}}"', 'wx:if="{{item.act}}"'],
  ['待补不取张数', A_, "const nDoc = Number(est.n) > 0 ? Math.floor(Number(est.n)) : 0;", "const nDoc = 0;"],
  ['待补张数不读周报', P_ + 'js', "n: b.ref && Number.isFinite(b.ref.total) && b.ref.total > 0 ? b.ref.total : 0,", ""],
  ['卡栈挪回标签行上面', P_ + 'wxml', '<view class="stamps" wx:if="{{v.stamps.verOdd', '<view class="aiwrap" wx:if="{{false}}"></view>\n<view class="stamps" wx:if="{{v.stamps.verOdd'],
  ['压底卡不露标题', P_ + 'wxml', '<text class="stb">{{aiCards[1].tag}}</text>{{aiCards[1].title}}', ''],
  ['第三张不露标题', P_ + 'wxml', '<text class="stb">{{aiCards[2].tag}}</text>{{aiCards[2].title}}', ''],
  ['收起时还画药丸', P_ + 'wxml', 'wx:if="{{cardsOpen && aiCards.length > 1}}" bindtap="cardsToggle" aria-role="button">收起 ⌃', 'wx:if="{{aiCards.length > 1}}" bindtap="cardsToggle" aria-role="button">{{cardsOpen ? \'收起 ⌃\' : \'1 / 3 展开 ⌄\'}}'],
  ['叠层改回绝对定位', P_ + 'wxss', '--td:78,84,92;position:relative;height:100rpx;', '--td:78,84,92;position:absolute;height:100rpx;'],
  ['不完整不出结论位', P_ + 'js', "conNo: (!ok || !(r && r.complete === true)) ? '取数不完整，暂不比较' : '',", "conNo: '',"],
  ['完整也出不完整句', P_ + 'js', "conNo: (!ok || !(r && r.complete === true)) ?", "conNo: true ?"],
  ['结论位模板不接', P_ + 'wxml', 'wx:elif="{{!v.pe && v.conNo}}"', 'wx:if="{{false}}"'],
  ['依据不拆数格', A_, "const bc = basisCells(p3.b);", "const bc = null;"],
  ['依据不限三段', A_, "segs.length > 3", "false"],
  ['元不补两位', A_, "else if (unit === '元' || unit === '元/吨') n = val.toFixed(2);", ""],
  ['每吨不写元/吨', A_, "m[3] === '元' && /^每吨/.test(label) ? '元/吨' : m[3]", "m[3]"],
  ['出处不固定', A_, "src: '周报结论、出库单'", "src: ''"],
  ['待补不灰', A_, "tone: 'wait', tag: '待补'", "tag: '待补'"],
  ['没有小标题', P_ + 'wxml', '<view class="aih"><text>AI 建议</text><text class="aiai">AI</text>', '<view class="aihx"><text>建议</text>'],
  ['卡头没有小圆标', P_ + 'wxml', '<text class="aib">!</text>', ''],
  ['卡头没有AI徽章', P_ + 'wxml', '<text class="aitag">{{item.tag}}</text><text class="aiai">AI</text>', '<text class="aitag">{{item.tag}}</text>'],
  ['数格后还重复依据句', P_ + 'wxml', 'item.sub && !item.tri', 'item.sub'],
  ['胶囊没有›', P_ + 'wxss', ".aopt::after{content:'';display:inline-block;width:1em;height:1em;background:currentColor;-webkit-mask:var(--zf);", ".aopt::after{content:'';display:inline-block;width:1em;height:1em;background:currentColor;"],
  ['胶囊不染卡色', P_ + 'wxss', "background:linear-gradient(180deg,rgba(253,251,247,.9),rgba(var(--tc),.24));", "background:linear-gradient(180deg,rgba(253,251,247,.9),rgba(253,251,247,.4));"],
  ['.lite AI徽章不灰', P_ + 'wxss', ".aiwrap.lite .aiai{background:#43464A;}", ".aiwrap.lite .aiai{}"],
  ['.lite 胶囊带模糊', P_ + 'wxss', ".aiwrap.lite .aopt{background:#EEEEEC;border:1rpx solid var(--sand-6);box-shadow:none;backdrop-filter:none;", ".aiwrap.lite .aopt{background:#EEEEEC;border:1rpx solid var(--sand-6);box-shadow:none;backdrop-filter:blur(12px);"]
];

(async () => {
  await main();
  if (MUT || bad) return;
  let red = 0;
  for (const [name, file, from, to] of MUTS) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2280_MUT: JSON.stringify({ list: [{ file, from, to }] }) }), encoding: 'utf8' });
    const isRed = r.status !== 0 && r.status !== 3;
    if (isRed) red++;
    log0('  ' + (isRed ? '✅' : '❌') + ' 反证 ' + name + '：撤掉修复后' + (isRed ? '变红' : (r.status === 3 ? '锚点没找到' : '仍然通过')));
  }
  log0(red === MUTS.length ? '✅ d2280 反证 ' + red + '/' + MUTS.length + ' 全红' : '❌ d2280 反证只红了 ' + red + '/' + MUTS.length);
  if (red !== MUTS.length) process.exitCode = 1;
})();
