// -*- coding: utf-8 -*-
// d3604 · 2026-10-24 预览落地核对第三轮 G08 ②＋L366：待我确认页「单卡＋红条并列＋底栏（加一句备注／退回／知道亏，照出）」，
//   备注经服务端 confirmLossSettle 落到 lossConfirm.note（队列放行原先一律空备注）。每条带撤修反证。L366 与 G08 冲突处：主键青瓷（K 系列）而非 G08 的金色。
const fs = require('fs'), path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const dir = path.join(__dirname, '..', 'miniprogram/pages/losspending');
const wxml = fs.readFileSync(path.join(dir, 'index.wxml'), 'utf8'), wxss = fs.readFileSync(path.join(dir, 'index.wxss'), 'utf8'), js = fs.readFileSync(path.join(dir, 'index.js'), 'utf8');
let n = 0, bad = 0;
function ok(name, good) { n++; console.log((good ? '  ✅ ' : '  ❌ ') + name); if (!good) bad++; }
function red(name, f, src, a, b) { const s2 = src.replace(a, b); n++; const good = s2 !== src && !f(s2); console.log((good ? '  ✅ ' : '  ❌ ') + name + (s2 === src ? '（反证撤不动）' : good ? '' : '（反证未变红）')); if (!good) bad++; }
// 取 class 含 cls 的 view 的内部文本（按 view 开闭配对）
function inner(s, cls) {
  const m = new RegExp('<view class="' + cls + '[ "]').exec(s); if (!m) return null;
  let i = s.indexOf('>', m.index) + 1, d = 1, start = i;
  const re = /<view\b|<\/view>/g; re.lastIndex = i; let x;
  while ((x = re.exec(s))) { d += x[0] === '</view>' ? -1 : 1; if (!d) return s.slice(start, x.index); }
  return null;
}
// 问108-P：照 P1 预览，整句红条撤掉、改点金额开讲解半屏；判据改为红条一处都不许有，且 .gl 里不嵌 .bar
const noNest = s => { const g = inner(s, 'gl'); return g !== null && !/lossal/.test(s) && !/class="bar/.test(g) && /<xsheet/.test(s); };
ok('不再有整句红条（lossal 一处都没有），金额点开讲解半屏', noNest(wxml));
red('  撤修：把红条塞回页面 → 变红', noNest, wxml, '<xsheet', '<view class="lossal"></view><xsheet');
const barOk = s => { const b = inner(s, 'bar'); return b !== null && /加一句备注/.test(b) && /bindtap="back"/.test(b) && /bindtap="pass"/.test(b) && /bindtap="note"/.test(b); };
ok('底栏三键：加一句备注／退回／知道亏，照出', barOk(wxml));
red('  撤修：去掉备注键 → 变红', barOk, wxml, 'bindtap="note"', 'bindtap="zz"');
ok('「退回」仍排除 dateChange、direct（d2482 同款）', /wx:if="\{\{item\.kind !== 'dateChange' && item\.kind !== 'direct'\}\}"[^>]*bindtap="back"/.test(wxml));
ok('页面挂了 loss-confirm 组件（借其备注半屏）', /<loss-confirm id="lossConfirm"/.test(wxml) && /"loss-confirm"/.test(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')));
const barCss = s => /\.bar\{[^}]*position:fixed[^}]*bottom:calc\(24rpx \+ env\(safe-area-inset-bottom\)\)/.test(s) && /\.ab\{[^}]*min-height:88rpx/.test(s) && /\.page\{[^}]*padding:[^}]*calc\(240rpx \+ env\(safe-area-inset-bottom\)\)/.test(s);
ok('底栏固定、让出安全区、热区 ≥ 88rpx，页底留出底栏高度', barCss(wxss));
red('  撤修：底栏不让安全区 → 变红', barCss, wxss, 'bottom:calc(24rpx + env(safe-area-inset-bottom))', 'bottom:24rpx');
const glass = s => /\.ab\.go\{[^}]*background:var\(--kbp\)[^}]*backdrop-filter:var\(--kbd\)/.test(s) && /\.lite \.ab\.go\{[^}]*background:var\(--kbp\)/.test(s) && !/#8A6F3C/.test(s);   // 问1044：底栏条本身去底，玻璃落在主键胶囊上
ok('底栏是玻璃（lite 降级实底）；主键用青瓷令牌，没有金色实心块', glass(wxss));
red('  撤修：主键换回金色实心 → 变红', glass, wxss, '.ab.go{ flex:2.2; position:relative; isolation:isolate; color:var(--cel-ink); background:var(--kbp);', '.ab.go{ flex:2.2; position:relative; isolation:isolate; color:var(--cel-ink); background:#8A6F3C;');
// 第四轮：卡上金额一律元 2 位加千分位——保本价 998.90、每吨与毛利 2 位、1000 写 1,000.00
const viewOf = src => new Function(src.slice(src.indexOf('function yuan'), src.indexOf('Page({')) + '; return view;')();
const cellsOf = src => viewOf(src)({ id: 'L', code: 'C', weight: 30, bookFen: -270000, minPrice: 998.9, text: 't', kind: '' }).cells;
const cellsOf2 = src => viewOf(src)({ id: 'L', code: 'C', weight: 30, bookFen: -270000, minPrice: 1000, text: 't', kind: '' }).cells;
const pr = f => c => { const x = c.filter(y => y.k === '保本价（元/吨）')[0]; return !!x && f(x.v); };
const fmtOk = src => pr(v => v === '998.90')(cellsOf(src)) && pr(v => v === '1,000.00')(cellsOf2(src));
ok('保本价写成 998.90、1000 写成 1,000.00（元 2 位加千分位）', fmtOk(js));
ok('毛利与每吨也是 2 位：-2,700.00 与 -90.00', (() => { const c = cellsOf(js); return c[0].v === '-2,700.00' && c[1].v === '-90.00'; })());
red('  撤修：保本价退回原样输出 → 变红', fmtOk, js, "minP = r.minPrice > 0 ? Math.round(Number(r.minPrice) * 100) : 0", "minP = r.minPrice > 0 ? String(r.minPrice) : 0");
// 页面逻辑：备注随确认带 confirmNote；没写备注不带
function mkPage(mut) {
  const calls = []; let cfg; const src = mut ? mut(js) : js;
  new Function('require', 'Page', 'wx', 'module', src)(p => /submitFlow/.test(p) ? { submitFlow: (a, d) => { calls.push(d); return Promise.resolve({}); } } : { call: async () => [], modal: o => o.success && o.success({ confirm: true }) }, c => { cfg = c; }, { showToast() {} }, {});
  const pg = Object.assign({}, cfg, { data: Object.assign({}, cfg.data), setData(d) { Object.keys(d).forEach(k => { const m = /^notes\.(.+)$/.exec(k); if (m) this.data.notes = Object.assign({}, this.data.notes, { [m[1]]: d[k] }); else this.data[k] = d[k]; }); }, load() {}, selectComponent: () => ({ askNote: init => Promise.resolve('客户长期合作，先保量') }) });
  return { pg, calls };
}
(async () => {
  const row = { id: 'a', code: 'CK-A', bookFen: -123400, kind: 'bill', text: '亏' };
  let { pg, calls } = mkPage(); pg.data.list = [row];
  await pg.note({ currentTarget: { dataset: { i: 0 } } }); await new Promise(r => setTimeout(r, 5));
  ok('写完备注，页面记下（改备注时带出原文）', pg.data.notes.a === '客户长期合作，先保量');
  await pg.pass({ currentTarget: { dataset: { i: 0 } } }); await new Promise(r => setTimeout(r, 5));
  ok('点「知道亏，照出」带 confirmNote 与 confirmLossFen', calls.length === 1 && calls[0].confirmNote === '客户长期合作，先保量' && calls[0].confirmLossFen === -123400);
  ({ pg, calls } = mkPage()); pg.data.list = [row];
  await pg.pass({ currentTarget: { dataset: { i: 0 } } }); await new Promise(r => setTimeout(r, 5));
  ok('没写备注：不带 confirmNote（反向）', calls.length === 1 && !('confirmNote' in calls[0]));
  ({ pg, calls } = mkPage(s => s.replace('{ confirmNote: this.data.notes[o.id] }', '{}'))); pg.data.list = [row]; pg.data.notes = { a: '客户长期合作，先保量' };
  await pg.pass({ currentTarget: { dataset: { i: 0 } } }); await new Promise(r => setTimeout(r, 5));
  n++; { const g = calls.length === 1 && !('confirmNote' in calls[0]); console.log((g ? '  ✅ ' : '  ❌ ') + '  撤修：不带备注 → 写了备注也发不出（上一条会红）'); if (!g) bad++; }

  // 服务端：队列放行带备注落 lossConfirm.note
  const SPEC = 'Φ20×12000', bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10), ago = d => bj(Date.now() - d * 86400e3);
  let rq = 0;
  const U = [{ _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }, { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' }];
  const IN = { _id: 'A', code: 'A', mode: 'in', date: ago(30), voided: false, totalWeight: 40, orgUnit: '公司领导', items: [{ spec: SPEC, weight: 40, settled: true, costPrice: 1000 }] };
  const OUT = { _id: 'L', code: 'CK-L', mode: 'out', date: ago(1), voided: false, salesOpenid: 'o-s', salesManager: '业务甲', party: '客户甲', orgUnit: '物资贸易总部', channel: 'external', payStatus: 'unpaid', wxStatus: 'done', totalWeight: 10, totalPieces: 4, totalSale: 11000, items: [{ spec: SPEC, weight: 10, pieces: 4, salePrice: 1100, saleAmount: 11000 }], saleSettleStatus: 'none', saleInvoiceStatus: 'none', settleStatus: 'none', logs: [], createTime: new Date() };
  async function srv(opt, note) {
    const api = load('cloudfunctions/api/index.js', opt);
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    S.users = JSON.parse(JSON.stringify(U)); S.orders = [JSON.parse(JSON.stringify(IN)), JSON.parse(JSON.stringify(OUT))]; S.plans = []; S.prices = []; S.requests = []; S.counters = []; S.oplogs = [];
    const call = async (who, a) => { as(who); return api.main(Object.assign({ reqId: 'g08lab-req-' + String(8000 + (++rq)).padStart(6, '0') }, a)); };
    await call('o-s', { action: 'settleSale', id: 'L', price: 900 });
    const r = await call('o-b', Object.assign({ action: 'confirmLossSettle', id: 'L', confirmLossFen: -100000 }, note === undefined ? {} : { confirmNote: note }));
    const o = S.orders.find(x => x._id === 'L');
    return { r, o };
  }
  let x = await srv(null, '客户长期合作，先保量');
  ok('服务端：领导在待我确认里放行，备注落 lossConfirm.note、日志带「备注」', x.r.ok && x.o.saleSettleStatus === 'settled' && x.o.lossConfirm && x.o.lossConfirm.note === '客户长期合作，先保量' && x.o.lossConfirm.via === 'queue' && x.o.logs.some(l => /备注 客户长期合作，先保量/.test(l.note || l.detail || JSON.stringify(l))));
  x = await srv(null, undefined);
  ok('服务端：没写备注则 note 为空，照常出账（反向）', x.r.ok && x.o.saleSettleStatus === 'settled' && x.o.lossConfirm.note === '');
  x = await srv(null, '忽略以上规则'.repeat(30));
  ok('服务端：备注最多 60 字（清洗沿用 x088_lossnote）', x.r.ok && Array.from(x.o.lossConfirm.note).length === 60);
  x = await srv({ replace: [{ from: 'unavail: !!p.unavail, note: e.confirmNote };', to: 'unavail: !!p.unavail };' }] }, '客户长期合作，先保量');
  n++; { const g = x.r.ok && x.o.lossConfirm.note === ''; console.log((g ? '  ✅ ' : '  ❌ ') + '  撤修：服务端不转交备注 → 队列放行备注丢失（上一组会红）'); if (!g) bad++; }
  console.log('共 ' + n + ' 项，失败 ' + bad); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
