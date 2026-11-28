// d3340 · 问088 L422 结算对账页「三方差异」：磅单／入库单／结算单（吨）三方对出差异清单，只记不改单
// 反证：差异判定放宽、磅单硬造数、记入改了单据、非物采领导运维放行、页面不挂、半屏不挂，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  tol: ['cloudfunctions/api/triplediff.js', "if (b === r && r === j) return '';", "if (Math.abs(r - j) < 1000) return '';\n  if (b === r && r === j) return '';"],
  fake: ['cloudfunctions/api/triplediff.js', ": null;\n      const odd", ": r;\n      const odd"],
  gate: ['cloudfunctions/api/index.js', 'function triDiffOk(me) { return !!me && isActive(me) && (isPurchase(me) || me.role === \'boss\') && (!unitScope(me) || me._bookView === true); }', 'function triDiffOk(me) { return !!me && isActive(me); }'],
  trust: ['cloudfunctions/api/index.js', 'return want.indexOf(x.key) >= 0 && !x.logged;', 'return true;'],
  page: ['miniprogram/pages/settle/index.js', 'isPurchase() ? { tri: 1 } : {}', '{}'],
  bookguard: ['cloudfunctions/api/index.js', "String(e.book) !== 'self') return fail('集采、本部的账只读，不能记入差异');", "String(e.book) !== 'self') return null;"],
  scanbook: ['cloudfunctions/api/triplediff.js', "String(o.stockOwner || '') !== String(opts.book || '')) return;", "o.stockOwner) return;"],
  loadbook: ['cloudfunctions/api/index.js', 'logged: logged, book: bookOfMe(me) });', 'logged: logged });'],
  sheet: ['miniprogram/pages/settle/index.wxml', '<sheet neutral="{{true}}" show="{{triShow}}"', '<sheet neutral="{{true}}" show="{{false}}"']   // 2026-10-24 审核：aa04cf67 补 neutral，锚点随改
});
const T = require('../cloudfunctions/api/triplediff.js');
const V = require('../miniprogram/utils/settleTri.js');
const od = (id, items, extra) => Object.assign({ _id: id, showCode: 'JS-' + id, mode: 'in', date: '2026-10-10', items: items }, extra || {});
const orders = [
  od('a', [{ spec: '盘螺8', weight: 8, settleQty: 8, settled: true, wbWeigh: 8.02 }]),
  od('b', [{ spec: '三级螺纹25', weight: 25.1, settleQty: 25, settled: true }]),
  od('c', [{ spec: 'HRB400 20', weight: 10, settleQty: 10, settled: true }]),
  od('d', [{ spec: 'HRB400 20', weight: 10 }]),
  od('e', [{ spec: 'x', weight: 5, settleQty: 4, settled: true }], { voided: true }),
  od('f', [{ spec: 'x', weight: 5, settleQty: 4, settled: true }], { mode: 'out' }),
  od('g', [{ spec: 'x', weight: 5, settleQty: 4, settled: true }], { date: '2025-01-01' })];
const r = T.scan(orders, { today: '2026-10-23', logged: { tri_b_0: 1 } });
L.ok(r.rows.length === 2 && r.rows.map(x => x.code).sort().join() === 'JS-a,JS-b', '1 只列已结算入库单的差异行；已对、未结算、作废、销售单、90 天前的不进：' + r.rows.map(x => x.code));
L.ok(r.cells.ok === 1 && r.cells.diff === 1 && r.cells.todo === 1 && r.cells.logged === 1, '2 四格：已对 1、差异 1（未记）、待补 1（未结算）、已记 1：' + JSON.stringify(r.cells));
const rb = r.rows.find(x => x.code === 'JS-b'), ra = r.rows.find(x => x.code === 'JS-a');
L.ok(rb.bang === null && rb.odd === 'jie' && rb.ruku === 25100 && rb.jie === 25000, '3 磅单读不到＝null，不臆造；入库对结算偏 0.100 吨，偏离方＝结算单');
L.ok(ra.bang === 8020 && ra.odd === 'bang', '4 三方都有数时取少数派＝磅单');
L.ok(T.oddOf(null, 25000, 25000) === '' && T.oddOf(8000, 8000, 8000) === '' && T.oddOf(8020, 8000, 8010) === 'jie', '5 无差异为空；三方各异记结算单');
const dt = T.detail(rb);
L.ok(dt.title === 'JS-b　三级螺纹25' && dt.three.map(c => c.k + '=' + c.v).join('|') === '磅单（吨）=—|入库单（吨）=25.100|结算单（吨）=25.000' && dt.diffs.length === 1 && dt.diffs[0].v === '0.100', '6 半屏三格：磅单「—」，只给入库减结算 0.100');
const vw = V.view({ cells: r.cells, rows: [{ key: 'k1', code: 'c1', spec: 's', bang: null, ruku: 25100, jie: 25000, odd: 'jie', logged: false }, { key: 'k2', code: 'c2', spec: 's', bang: 8020, ruku: 8000, jie: 8000, odd: 'bang', logged: true }] });
L.ok(vw.cells.map(c => c.k).join() === '已对（单）,差异（单）,待补（单）,已记（单）' && vw.rows[0].bang === '—' && vw.rows[0].ruku === '25.100' && vw.pend.join() === 'k1', '7 页面四格标签带单位、吨 3 位、磅单「—」；待记入只含未记');
const sh = V.sheetOf({ rows: [{ key: 'k2', code: 'c2', spec: 's', bang: 8020, ruku: 8000, jie: 8000, odd: 'bang', logged: true }] }, 'k2');
L.ok(sh.logged && sh.diffs.map(d => d.k + d.v).join() === '磅单减结算（吨）0.020,入库减结算（吨）0.000' && V.view(null) === null && V.view({ cells: { ok: 3, diff: 0, todo: 0, logged: 0 }, rows: [] }) === null, '8 已记入置灰；无差异整块不画');
// 接口
const ix = L.src('cloudfunctions/api/index.js');
const seg = ix.slice(ix.indexOf('async function triDiffLoad'), ix.indexOf('// 2026-10-23 问088 L436'));
L.ok(/function triDiffOk\(me\) \{ return !!me && isActive\(me\) && \(isPurchase\(me\) \|\| me\.role === 'boss'\) && \(!unitScope\(me\) \|\| me\._bookView === true\); \}/.test(seg), '9 只物采、运维、公司领导（分公司领导不给；切到集采／本部账视图才放行）');
L.ok(/return want\.indexOf\(x\.key\) >= 0 && !x\.logged;/.test(seg) && /只认服务端现算/.test(seg), '10 记入只认服务端现算的差异，客户端传的键不信');
L.ok(!/orders\)\.doc|collection\(ORDERS\)|\.update\(/.test(seg) && /collection\('recon_exceptions'\)\.doc\(x\.key\)\.set/.test(seg), '11 只写 recon_exceptions，不碰单据');
L.ok(/case 'qTriDiff':/.test(ix) && /case 'logTriDiff':/.test(ix) && /logTriDiff: 'safe'/.test(L.src('shared/writegate.js')), '12 动作已登记（分发、停写闸清单）');
const js = L.src('miniprogram/pages/settle/index.js'), wx = L.src('miniprogram/pages/settle/index.wxml'), css = L.src('miniprogram/pages/settle/index.wxss').split('问088 L422')[1] || '';
// 问092 d752：三方差异不再单发 qTriDiff（首屏请求预算），并进 loadTodo 的 qTodo（进页与定时刷新都走 loadTodo）；页面只对物采带 tri:1，服务端只对 triDiffOk 的人附带
L.ok(/call\('qTodo', Object\.assign\(todoArg\(\), isPurchase\(\) \? \{ tri: 1 \} : \{\}\)\)/.test(js) && /if \(data && data\.tri\) \{ this\._tri = data\.tri; this\.setData\(\{ tri: TRI\.view\(data\.tri\) \}\);/.test(js) && /if \(!sfresh\) this\.loadTodo\(\);/.test(js) && /\n\s+this\.loadTodo\(\);\n\s+\}\);/.test(js), '13 页面进入与定时刷新都取三方差异（并进 qTodo，仅物采带 tri:1）');
// 2026-10-26 问141-08：qTodo 的 done(Object.assign(...)) 末尾在 tri 之后又并入 lead（领导简报，另一路开关）；tri 附带的条件与形状一字未变，13b 正则只容许其后多出这一段 lead，判定不变
L.ok(/if \(e && e\.tri === 1 && triDiffOk\(me\)\) \{ try \{ triOut = await triDiffView\(me\);/.test(ix) && /\}, triOut \? \{ tri: triOut \} : \{\}(, leadOut \? \{ lead: leadOut \} : \{\})?\)\);/.test(ix) && !/this\.loadSettled\([a-z]+\); this\.loadTri\(\)/.test(js), '13b 服务端只对够格的人附带 tri；页面进入与轮询不再另发 qTriDiff');
L.ok(/<sheet neutral="\{\{true\}\}" show="\{\{triShow\}\}"/.test(wx) && /三方差异/.test(wx) && /记入差异（/.test(wx) && /已记入差异/.test(wx) && /"sheet": "\/components\/sheet\/index"/.test(L.src('miniprogram/pages/settle/index.json')), '14 版面：三方差异、记入差异条、已记入差异、半屏');
L.ok(!/·/.test(wx.slice(wx.indexOf('问088 L422'), wx.indexOf('问088 L422') + 2500)) && /\.lite \.tri3-btn/.test(css) && /\.lite \.tri3\{/.test(css), '15 不用「·」串数；.lite 降级帧');
const sp = (css.replace(/\.tri3-btn[^{]*\{[^}]*\}/g, '').match(/(?:margin|padding|min-height)\s*:[^;}]*/g) || []).join(' ').match(/(\d+)rpx/g) || [];
L.ok(sp.length >= 4 && sp.every(x => parseInt(x, 10) % 8 === 0) && /\.tri3-r\{[^}]*\}|min-height:88rpx/.test(css) && /min-height:88rpx/.test(css), '16 间距 8 的倍数、热区 ≥88rpx：' + sp.join());
// 问1089-08：按账守卫——非自营账（book 为集采／本部等）调 logTriDiff 一律拒，不许只靠前端隐藏入口；守卫在读 keys 与现算之前
{
  const lg = ix.slice(ix.indexOf('async function actLogTriDiff'), ix.indexOf('// 2026-10-23 问088 L436'));
  const gi = lg.indexOf("String(e.book) !== 'self') return fail('集采、本部的账只读，不能记入差异');");
  L.ok(gi > 0 && gi < lg.indexOf('const want') && gi < lg.indexOf('triDiffLoad(me)') && gi < lg.indexOf('.set('), '17 logTriDiff 按账守卫：非自营账拒绝，且在取键、现算、落库之前');
}
// 问1203-08：三方差异按所选账显式过滤（不再靠「货主非空即跳过」），集采、本部账也扫得出
{
  const mix = [od('s', [{ spec: 'x', weight: 5, settleQty: 4, settled: true }]), od('j', [{ spec: 'x', weight: 6, settleQty: 4, settled: true }], { stockOwner: '集采分公司' }), od('h', [{ spec: 'x', weight: 7, settleQty: 4, settled: true }], { stockOwner: '物资贸易总部' })];
  const codes = bk => T.scan(mix, { today: '2026-10-23', book: bk }).rows.map(x => x.code).sort().join();
  L.ok(codes() === 'JS-s' && codes('') === 'JS-s' && codes('集采分公司') === 'JS-j' && codes('物资贸易总部') === 'JS-h', '18 问1203-08 三账各扫各的：不传 book＝自营只见自营；集采账只见集采；本部账只见本部');

  L.ok(/TRIDIFF\.scan\(orders, \{ today: beijingToday\(\), logged: logged, book: bookOfMe\(me\) \}\)/.test(ix), '19 问1203-08 triDiffLoad 把服务端算的账本 bookOfMe(me) 交给 scan');
}
L.done(__filename, { tol: 1, fake: 1, gate: 1, trust: 1, page: 1, sheet: 1, bookguard: 1, scanbook: 1, loadbook: 1 });
