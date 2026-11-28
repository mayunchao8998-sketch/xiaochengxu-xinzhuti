'use strict';
// render_q347 · 问347② 寄存货页实渲（真页面代码喂桩数据取 data → 真 wxml 模板求值 → 真 wxss（rpx→px×0.5）→ 自己起的 headless Chrome 截图）
// 用法：node lab/render_q347.js   输出 lab/render_out/q347/（f1..f8.png＝定稿同尺寸 375×560@2x；lite/ 下同 8 帧）
// 说明：状态栏／导航条是脚本画的壳（原生部分），页面区域全部是真代码结果。Chrome 用独立 user-data-dir，截完进程自退。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram'), OUT = path.join(__dirname, 'render_out', 'q347');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
fs.mkdirSync(path.join(OUT, 'lite'), { recursive: true }); fs.mkdirSync(path.join(OUT, 'html'), { recursive: true });
const rd = p => fs.readFileSync(path.join(MP, p), 'utf8');

// ---------- 页面驱动（同 d1601 的桩） ----------
const stub = (rel, exp) => { const p = require.resolve(path.join(MP, rel)); require.cache[p] = { id: p, filename: p, loaded: true, exports: exp }; };
let L = false, reply = () => ({}), title = '';
stub('utils/api.js', { call: (a, d) => Promise.resolve(reply(a, d)), newReqId: () => Promise.resolve('rq1'), submit: () => Promise.resolve({ ok: true, data: { fixId: 'usf_7c21', needsReviewer: false } }), alert() {}, modal() {}, dropCache() {} });
stub('utils/user.js', { peekMe: () => ({ _openid: 'k1', role: 'keeper', orgUnit: 'FAKE_单位A' }) });
stub('utils/xls.js', { exportXls() {} }); stub('utils/todolocate.js', { locateFromQuery() {}, takeLocate: () => null, openAfterFocus() {} });
stub('utils/draft.js', { aiKey: u => String(u && u._openid) });
stub('utils/lite.js', { lite: () => L });
stub('utils/go.js', { go() {} }); stub('utils/route.js', { restoreCtx() {} });
global.wx = { getDeviceInfo: () => ({ benchmarkLevel: 50 }), setNavigationBarTitle: o => { title = o.title; }, showToast() {}, stopPullDownRefresh() {}, getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {}, getStorageInfoSync: () => ({ keys: [] }) };
let cur = null;
global.Page = def => { cur = Object.assign({}, def, { data: JSON.parse(JSON.stringify(def.data)), setData(o) { Object.keys(o).forEach(k => { const ks = k.split('.'); let t = this.data; while (ks.length > 1) t = t[ks.shift()]; t[ks[0]] = o[k]; }); } }); };
const tick = () => new Promise(r => setTimeout(r, 20));
async function page(rel, q) { cur = null; title = ''; const f = path.join(MP, rel); delete require.cache[require.resolve(f)]; require(f); const p = cur; p.onLoad(q || {}); p._alive = true; if (p.onShow) p.onShow(); await tick(); return p; }
const fx = o => Object.assign({ _id: 'usf_7c21', kind: 'opening', unit: UN, spec: 'Φ16 HRB400E', byName: 'FAKE_库管甲', at: Date.parse('2026-10-10T08:00:00+08:00'), reason: '接账期初盘点', status: 'proposed', stText: '待审批', effective: false, proposal: { pieces: 120, weight: 8.64 }, reviewName: '', reviewAt: null, reviewNote: '', rev: 0, acts: [], needsReviewer: false, waitFor: ['FAKE_领导乙'] }, o || {});
const cardReply = (v, caps, bal) => (a, d) => a === 'qUnitStockFixes' ? { rows: [v], nextCursor: '' } : a === 'qUnitStockBal' && d.spec ? bal || null : a === 'qUnitStockBal' ? { rows: [], caps: { opening: caps !== false } } : {};
const REV = { reviewName: 'FAKE_领导乙', reviewAt: Date.parse('2026-10-10T09:00:00+08:00') };
const fill = (p, o) => Object.keys(o).forEach(k => p.input({ currentTarget: { dataset: { f: k } }, detail: { value: o[k] } }));
const VAL = { spec: 'Φ16 HRB400E', pieces: '120', weight: '8.64', reason: '接账期初盘点' };


const UN = '本部';
const BAL = [{ unit: UN, spec: 'HRB400E 螺纹 Φ20', bookPieces: 3140, book: 143.9, available: 143.9, value: 47.631 }, { unit: UN, spec: 'HRB400E 螺纹 Φ25', bookPieces: 1180, book: 54.12, available: 54.12, value: 17.914 }, { unit: UN, spec: 'HRB400E 盘螺 Φ8', bookPieces: 0, book: 74.35, available: 74.35, value: 26.394 }];
async function frames() {
  const F = []; const push = (id, kind, p, ttl) => F.push([id, kind, JSON.parse(JSON.stringify(p.data)), ttl || '']);
  const own = (rows, flow, caps) => (a, d) => a === 'qOwnerStock' ? (d && d.owner ? { specs: rows, flow: flow || [], caps: caps || {} } : { owners: [{ name: '集采', inW: 40, outW: 10, left: 30 }, { name: '本部', inW: 332.87, outW: 60.5, left: 272.37, value: 91.939 }], caps: { seeMoney: true } }) : {};
  const S2 = [{ spec: 'HRB400E 螺纹 Φ20', inW: 186.4, outW: 42.5, left: 143.9 }, { spec: 'HRB400E 螺纹 Φ25', inW: 54.12, outW: 0, left: 54.12 }];
  const FL = [{ id: 'f1', code: 'CK-集采-0001', date: '2026-10-29', mode: 'out', weight: 42.5, items: [{ spec: 'HRB400E 螺纹 Φ20', weight: 42.5 }] }, { id: 'f2', code: 'RK-集采-0002', date: '2026-10-27', mode: 'in', weight: 54.12, items: [{ spec: 'HRB400E 螺纹 Φ25', weight: 54.12 }] }];
  reply = () => ({ owners: [], caps: {} }); let p = await page('pages/unitstock/owners.js'); push('05-总览-0起', 'owners', p, '');
  reply = own(); p = await page('pages/unitstock/owners.js'); push('06-总览-有数据', 'owners', p, '');
  reply = own([], [], { canIn: true, canOut: true }); p = await page('pages/unitstock/owners.js', { owner: '集采' }); push('01-货源详情-集采-0起', 'owners', p, '集采寄存');
  reply = own(S2, FL, { canIn: true, canOut: true }); p = await page('pages/unitstock/owners.js', { owner: '集采' }); push('02-货源详情-集采-有数据', 'owners', p, '集采寄存'); p.pickTab({ currentTarget: { dataset: { k: 'flow' } } }); push('14-货源详情流水-集采', 'owners', p, '集采寄存');
  reply = own(S2.map((s, i) => Object.assign({ value: [47.631, 17.914][i] }, s)), FL, { canIn: true, canOut: true, seeMoney: true }); p = await page('pages/unitstock/owners.js', { owner: '本部' }); push('04-货源详情-本部带钱-有数据', 'owners', p, '本部寄存');
  reply = (a, d) => a === 'qUnitStockBal' ? { rows: BAL, nextCursor: '', units: [UN], caps: { submit: true, opening: true, seeMoney: true } } : {}; p = await page('pages/unitstock/index.js'); push('08-库存明细-本部带钱-有数据', 'index', p, '');
  reply = (a) => a === 'qUnitStockBal' ? { rows: [], nextCursor: '', units: [UN], caps: { submit: true, opening: true } } : {}; p = await page('pages/unitstock/index.js'); push('07-库存明细-集采-0起', 'index', p, '');
  reply = (a) => a === 'qUnitStockLedger' ? { rows: [], nextCursor: '' } : { rows: BAL, nextCursor: '', units: [UN], caps: {} }; p = await page('pages/unitstock/index.js'); p.pickSeg({ currentTarget: { dataset: { k: 'flow' } } }); await tick(); push('16-流水-集采-0起', 'index', p, '');
  reply = (a) => a === 'qUnitStockFixes' ? { rows: [], nextCursor: '' } : { rows: [], caps: {} }; p = await page('pages/unitstock/fixes.js', { unit: UN }); push('18-更正记录-集采-0起', 'fixes', p, '');
  reply = (a) => a === 'qUnitStockJobs' ? { rows: [], nextCursor: '' } : {}; p = await page('pages/unitstock/orders.js', { d: 'in', unit: UN }); push('11-申请单列表-集采-0起', 'orders', p, '');
  return F;
}

// ---------- wxml 求值 → html ----------
function parse(src) {
  src = src.replace(/<!--[\s\S]*?-->/g, '');
  const root = { tag: 'root', attrs: {}, kids: [] }, st = [root], re = /<(\/?)([a-zA-Z][\w-]*)((?:\s+[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(src))) {
    if (m[5] !== undefined) { st[st.length - 1].kids.push({ text: m[5] }); continue; }
    if (m[1]) { st.pop(); continue; }
    const attrs = {}; (m[3] || '').replace(/([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g, (_, k, __, a, b) => { attrs[k] = a !== undefined ? a : b; });
    const n = { tag: m[2], attrs, kids: [] }; st[st.length - 1].kids.push(n); if (!m[4] && !['input', 'image'].includes(m[2])) st.push(n);
  }
  return root;
}
const ev = (expr, sc) => { try { return new Function('sc', 'with(sc){return (' + expr + ')}')(sc); } catch (e) { return undefined; } };
const interp = (s, sc) => String(s).replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => { const v = ev(e, sc); return v === undefined || v === null ? '' : v; });
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
function out(nodes, sc, slots) {
  let html = '', skip = false;
  for (const n of nodes) {
    if (n.text !== undefined) { html += esc(interp(n.text, sc)); continue; }
    const a = n.attrs;
    if (a['wx:if'] !== undefined) { skip = !ev(a['wx:if'].replace(/^\{\{|\}\}$/g, ''), sc); if (skip) continue; }
    else if (a['wx:elif'] !== undefined) { if (!skip) continue; skip = !ev(a['wx:elif'].replace(/^\{\{|\}\}$/g, ''), sc); if (skip) continue; }
    else if (a['wx:else'] !== undefined) { if (!skip) continue; skip = false; }
    else skip = false;
    if (a['wx:for'] !== undefined) {
      const list = ev(a['wx:for'].replace(/^\{\{|\}\}$/g, ''), sc) || [], it = a['wx:for-item'] || 'item', ix = a['wx:for-index'] || 'index';
      list.forEach((x, i) => { html += one(n, Object.assign(Object.create(sc), { [it]: x, [ix]: i }), slots); });
    } else html += one(n, sc, slots);
  }
  return html;
}
function one(n, sc, slots) {
  const a = n.attrs, t = n.tag;
  if (t === 'slot') return a.name ? (slots.named[a.name] || '') : slots.def;
  if (t === 'block') return out(n.kids, sc, slots);
  if (t === 'sheet') {
    const show = !!ev(a.show.replace(/^\{\{|\}\}$/g, ''), sc);
    if (!show) return '';
    const props = { vis: true, show: true, out: false, hasFoot: true, title: interp(a.title || '', sc), neutral: true, lite: !!ev((a.lite || '').replace(/^\{\{|\}\}$/g, '') || 'false', sc), sub: '' };
    const def = out(n.kids.filter(k => !(k.attrs && k.attrs.slot)), sc, slots), foot = out(n.kids.filter(k => k.attrs && k.attrs.slot === 'foot'), sc, slots);
    return out(parse(rd('components/sheet/index.wxml')).kids, props, { def, named: { foot } });
  }
  const cls = a.class !== undefined ? interp(a.class, sc).replace(/\s+/g, ' ').trim() : '';
  const tag = t === 'text' ? 'span' : t === 'input' ? 'input' : t === 'image' ? 'img' : 'div';
  let at = (cls ? ' class="' + cls + '"' : '') + (a.style ? ' style="' + interp(a.style, sc) + '"' : '');
  if (t === 'input') { const v = interp(a.value || '', sc), ph = interp(a.placeholder || '', sc); at += ' value="' + v.replace(/"/g, '&quot;') + '" placeholder="' + ph + '"'; return '<input' + at + '>'; }
  return '<' + tag + at + '>' + out(n.kids, sc, slots) + '</' + tag + '>';
}
const css = f => rd(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(-?[\d.]+)rpx/g, (_, v) => (parseFloat(v) / 2) + 'px').replace(/env\(safe-area-inset-bottom\)/g, '34px').replace(/(^|\})\s*page\s*\{/g, '$1body{');
const SB = '<div class="sbx"><b>9:41</b><span>●●● 100%</span></div>';
const NAV = t => '<div class="navx"><span class="bk">‹</span><b>' + t + '</b></div>';
(async () => {
  const jobs = [];
  for (const lite of [false, true]) {
    L = lite; const Fr = await frames();
    for (const [id, kind, data, ttl] of Fr) {
      data.lite = lite;
      const wxml = parse(rd('pages/unitstock/' + kind + '.wxml'));
      const body = out(wxml.kids, data, { def: '', named: {} });
      const html = '<!doctype html><meta charset=utf-8><style>*{box-sizing:border-box}html,body{margin:0}div{display:block}' +
        css('app.wxss') + css('pages/unitstock/n347.wxss') + css('pages/unitstock/' + kind + '.wxss').replace(/@import "n347\.wxss";/, '') +
        'body{width:375px;height:760px;overflow:hidden;position:relative;font-family:-apple-system,"PingFang SC",sans-serif;transform:translateZ(0);background:#EFEDE8}' +
        '.sbx{display:flex;justify-content:space-between;align-items:center;padding:14px 30px 0;font-size:14px;color:#25272A}.sbx span{font-size:11px;letter-spacing:1px}' +
        '.navx{display:flex;align-items:center;padding:6px 16px}.navx .bk{font-size:22px;color:#4B463F;width:26px}.navx b{font-size:17px;color:#2A251C}' +
        '*{animation:none!important}.page{min-height:0!important}</style><body>' + SB + NAV(ttl || '寄存货') + body;
      const hp = path.join(OUT, 'html', id + (lite ? '_lite' : '') + '.html'); fs.writeFileSync(hp, html);
      jobs.push([hp, path.join(OUT, lite ? 'lite' : '', id + '.png')]);
    }
  }
  for (const [h, png] of jobs) {
    const r = cp.spawnSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--user-data-dir=/tmp/q347-chrome-profile', '--force-device-scale-factor=2', '--window-size=375,760', '--screenshot=' + png, 'file://' + h], { timeout: 60000, encoding: 'utf8' });
    if (r.status !== 0 || !fs.existsSync(png)) { console.error('截图失败', h, (r.stderr || '').slice(-300)); process.exitCode = 1; }
  }
  console.log('已出 ' + jobs.length + ' 张 → ' + OUT);
})().catch(e => { console.error(e); process.exitCode = 1; });
