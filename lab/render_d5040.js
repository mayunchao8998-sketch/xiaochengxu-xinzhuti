'use strict';
// render_d5040 · 问347② 寄存货六页实渲（真页面代码喂桩数据取 data → 真 wxml 模板求值 → 真 wxss（rpx→px×0.5）→ 自己起的 headless Chrome 截图）
// 用法：node lab/render_d5040.js   输出 lab/render_out/d5040/（f1..f8.png＝定稿同尺寸 375×560@2x；lite/ 下同 8 帧）
// 说明：状态栏／导航条是脚本画的壳（原生部分），页面区域全部是真代码结果。Chrome 用独立 user-data-dir，截完进程自退。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram'), OUT = path.join(__dirname, 'render_out', 'd5040');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
fs.mkdirSync(path.join(OUT, 'lite'), { recursive: true }); fs.mkdirSync(path.join(OUT, 'html'), { recursive: true });
const rd = p => fs.readFileSync(path.join(MP, p), 'utf8');

// ---------- 页面驱动（同 d1601 的桩） ----------
const stub = (rel, exp) => { const p = require.resolve(path.join(MP, rel)); require.cache[p] = { id: p, filename: p, loaded: true, exports: exp }; };
let L = false, reply = () => ({}), title = '';
stub('utils/api.js', { call: (a, d) => Promise.resolve(reply(a, d)), newReqId: () => Promise.resolve('rq1'), submit: () => Promise.resolve({ ok: true, data: { fixId: 'usf_7c21', needsReviewer: false } }), alert() {}, modal() {}, dropCache() {} });
stub('utils/user.js', { peekMe: () => ({ _openid: 'k1', role: 'keeper', orgUnit: 'FAKE_单位A' }) });
stub('utils/draft.js', { aiKey: u => String(u && u._openid) });
stub('utils/lite.js', { lite: () => L });
stub('utils/go.js', { go() {} }); stub('utils/route.js', { restoreCtx() {} });
global.wx = { getDeviceInfo: () => ({ benchmarkLevel: 50 }), setNavigationBarTitle: o => { title = o.title; }, showToast() {}, stopPullDownRefresh() {}, getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {}, getStorageInfoSync: () => ({ keys: [] }) };
let cur = null;
global.Page = def => { cur = Object.assign({}, def, { data: JSON.parse(JSON.stringify(def.data)), setData(o) { Object.keys(o).forEach(k => { const ks = k.split('.'); let t = this.data; while (ks.length > 1) t = t[ks.shift()]; t[ks[0]] = o[k]; }); } }); };
const tick = () => new Promise(r => setTimeout(r, 20));
async function page(rel, q) { cur = null; title = ''; const f = path.join(MP, rel); delete require.cache[require.resolve(f)]; require(f); const p = cur; p.onLoad(q || {}); p._alive = true; if (p.onShow) p.onShow(); await tick(); return p; }
const UN = 'FAKE_单位A';
const fx = o => Object.assign({ _id: 'usf_7c21', kind: 'opening', unit: UN, spec: 'Φ16 HRB400E', byName: 'FAKE_库管甲', at: Date.parse('2026-10-10T08:00:00+08:00'), reason: '接账期初盘点', status: 'proposed', stText: '待审批', effective: false, proposal: { pieces: 120, weight: 8.64 }, reviewName: '', reviewAt: null, reviewNote: '', rev: 0, acts: [], needsReviewer: false, waitFor: ['FAKE_领导乙'] }, o || {});
const cardReply = (v, caps, bal) => (a, d) => a === 'qUnitStockFixes' ? { rows: [v], nextCursor: '' } : a === 'qUnitStockBal' && d.spec ? bal || null : a === 'qUnitStockBal' ? { rows: [], caps: { opening: caps !== false } } : {};
const REV = { reviewName: 'FAKE_领导乙', reviewAt: Date.parse('2026-10-10T09:00:00+08:00') };
const fill = (p, o) => Object.keys(o).forEach(k => p.input({ currentTarget: { dataset: { f: k } }, detail: { value: o[k] } }));
const VAL = { spec: 'Φ16 HRB400E', pieces: '120', weight: '8.64', reason: '接账期初盘点' };

const raw = rel => { cur = null; const f = path.join(MP, rel); delete require.cache[require.resolve(f)]; require(f); return cur; };
const NR = ['pages/unitstock/index.js'];
const nd = (names, cur) => names.map((n, i) => ({ name: n, cur: i === cur, done: i < cur }));
async function frames() {
  const F = []; F.push0 = F.push; F.push = function () { const a = Array.from(arguments); a[0][2] = JSON.parse(JSON.stringify(a[0][2])); return F.push0.apply(F, a); };
  const own = (rows, caps) => (a, d) => a === 'qOwnerStock' ? { owners: rows, caps: caps || { canIn: true, canOut: true } } : {};
  let p;
  reply = own([{ name: '集采', label: '集采', inW: 0, outW: 0, left: 0 }, { name: '本部', label: '本部', inW: 0, outW: 0, left: 0, worth: 0 }]); p = await page('pages/unitstock/owners.js'); F.push(['01-总览-0起', 'owners', p.data, '']);
  reply = own([{ name: '集采', label: '集采', inW: 32.4, outW: 8.2, left: 24.2 }, { name: '本部', label: '本部', inW: 120.5, outW: 60.25, left: 60.25, worth: 2410000 }]); p = await page('pages/unitstock/owners.js'); F.push(['02-总览-有数据', 'owners', p.data, '']);
  const det = (w) => (a) => a === 'qOwnerStock' ? { owner: { label: '' }, specs: [w ? { spec: 'Φ16 HRB400E', inW: 80, outW: 40, left: 40, worth: 1600000 } : { spec: 'Φ16 HRB400E', inW: 20, outW: 5, left: 15 }, w ? { spec: 'Φ25 HRB400E', inW: 40.5, outW: 20.25, left: 20.25, worth: 810000 } : { spec: 'Φ25 HRB400E', inW: 12.4, outW: 3.2, left: 9.2 }], flow: [{ id: 'a1', code: 'RK-1', date: '10-30', mode: 'in', weight: w ? 80 : 20, worth: w ? 3200000 : undefined, items: [{ spec: 'Φ16 HRB400E', weight: 20 }] }, { id: 'a2', code: 'CK-2', date: '10-31', mode: 'out', weight: w ? 40 : 5, worth: w ? 1600000 : undefined, items: [{ spec: 'Φ16 HRB400E', weight: 5 }] }], caps: { canIn: true, canOut: true }, more: false } : {};
  reply = det(false); p = await page('pages/unitstock/owners.js', { owner: '集采' }); F.push(['03-货源详情-集采', 'owners', p.data, '']);
  reply = det(true); p = await page('pages/unitstock/owners.js', { owner: '本部' }); F.push(['04-货源详情-本部带钱', 'owners', p.data, '']);
  p.pickTab({ currentTarget: { dataset: { k: 'flow' } } }); F.push(['05-货源详情流水-本部', 'owners', p.data, '']);
  reply = (a) => a === 'qUnitStockBal' ? { rows: [{ unit: UN, spec: 'Φ20 HRB400E', bookPieces: 186, book: 12.48, available: 12.48 }, { unit: UN, spec: 'Φ25 HRB400E', bookPieces: 44, book: 3.02, available: 1.52 }], nextCursor: '', units: [UN], caps: { submit: true, opening: true } } : {};
  p = await page('pages/unitstock/index.js'); F.push(['06-库存明细-有数据', 'index', p.data, '']);
  reply = (a) => a === 'qUnitStockBal' ? { rows: [], nextCursor: '', units: [UN], caps: { submit: true, opening: true } } : {};
  p = await page('pages/unitstock/index.js'); F.push(['07-库存明细-0起', 'index', p.data, '']);
  reply = (a) => a === 'qUnitStockBal' ? { rows: [{ unit: UN, spec: 'Φ20 HRB400E', bookPieces: 186, book: 12.48, available: 12.48 }], nextCursor: '', units: [UN], caps: { submit: true, opening: true } } : a === 'qUnitStockLedger' ? { rows: [{ _id: 'l1', kind: 'in', spec: 'Φ20 HRB400E', weight: 8.64, pieces: 120, byName: '张三', at: Date.parse('2026-10-30T08:00:00+08:00'), direction: 'in' }, { _id: 'l2', kind: 'out', spec: 'Φ20 HRB400E', weight: 2.16, pieces: 30, byName: '张三', at: Date.parse('2026-10-31T08:00:00+08:00'), direction: 'out' }], nextCursor: '' } : {};
  p = await page('pages/unitstock/index.js'); p.pickSeg({ currentTarget: { dataset: { k: 'flow' } } }); await tick(); await tick(); F.push(['08-流水', 'index', p.data, '']);
  const card = (o) => Object.assign({ id: 'j1', typeText: '入库申请', tag: '待采购核对', spec: 'Φ20 HRB400E', tons: '8.640', truck: '晋A·12345', unit: UN, pcsOn: true, pieces: '120', date: '10-30', byName: '张三', nodes: nd(['申请', '闻喜库', '采购核对', '入库'], 2), waitLine: '现在在 采购核对', waitFor: '2 小时' }, o || {});
  p = raw('pages/unitstock/orders.js'); Object.assign(p.data, { state: 'ok', title: '入库申请', dir: 'in', unit: UN, cards: [card(), card({ id: 'j2', spec: 'Φ25 HRB400E', tons: '3.020', truck: '晋B·67890', pieces: '44', nodes: nd(['申请', '闻喜库', '采购核对', '入库'], 1), waitFor: '5 小时' })] }); F.push(['09-申请单列表', 'orders', p.data, '']);
  p = raw('pages/unitstock/orders.js'); Object.assign(p.data, { state: 'ok', title: '出库申请', dir: 'out', unit: UN, cards: [] }); F.push(['10-申请单列表-0起', 'orders', p.data, '']);
  p = raw('pages/unitstock/detail.js'); Object.assign(p.data, { state: 'ok', d: { code: 'RK-20261030-01', typeText: '入库申请', tons: '8.640', pieces: '120', pcsOn: true, truck: '晋A·12345', unit: UN, date: '10-30', byName: '张三', stLabel: '待采购核对', stTone: 'am', nodes: nd(['申请', '闻喜库', '采购核对', '入库'], 2), specs: [{ spec: 'Φ20 HRB400E', pieces: '120', weight: '8.640' }], out: false, sent: '—', fixOk: true }, ops: [{ k: 'qty', t: '补核数量', tag: '现场未核 1 项' }], prog: [{ k: 'a', t: '闻喜库已拍四单据', s: '10-30 09:10', dot: 'ok' }], dock: { k: 'in', h: '入库核对', who: '申请人 张三', no: '退回', yes: '核对通过' } }); F.push(['11-单据详情', 'detail', p.data, '']);
  p = raw('pages/unitstock/fixes.js'); Object.assign(p.data, { state: 'ok', canFix: true, rows: [{ id: 'f1', byName: '李四', tag: '待审批', tone: 'am', at: '10-30 10:00', spec: 'Φ20 HRB400E', cells: [{ label: '吨数', before: '12.480', after: '12.380', unit: '吨' }, { label: '件数', before: '186', after: '185', unit: '件' }], reason: '盘点差异', reviewNote: '', pending: true, canReview: true, canRevoke: false }] }); F.push(['12-更正记录', 'fixes', p.data, '']);
  p = raw('pages/unitstock/fixes.js'); Object.assign(p.data, { state: 'ok', canFix: true, rows: [] }); F.push(['13-更正记录-0起', 'fixes', p.data, '']);
  p = await page('pages/unitstock/opening.js', { unit: UN, fix: 'usf_7c21' }); Object.assign(p.data, { state: 'ok', mode: 'card', rv: true, fresh: false, canRedo: false, card: { tone: 'am', tag: '待审批', spec: 'Φ16 HRB400E', tons: '8.640', pieces: '120', date: '10-10', byName: '库管甲', unitName: UN, reason: '接账期初盘点', nodes: [], coil: false }, bal: { spec: 'Φ16 HRB400E', avail: '8.640', book: '8.640', pieces: '120', coil: false } }); F.push(['14-期初卡', 'opening', p.data, '期初']);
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
const imp = (f, s) => s.replace(/@import\s+"([^"]+)";?/g, (_, n) => rd(path.join(path.dirname(f), n)));
const css = f => imp(f, rd(f)).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(-?[\d.]+)rpx/g, (_, v) => (parseFloat(v) / 2) + 'px').replace(/env\(safe-area-inset-bottom\)/g, '34px').replace(/(^|\})\s*page\s*\{/g, '$1body{');
const SB = '<div class="sbx"><b>9:41</b><span>●●● 100%</span></div>';
const NAV = t => '<div class="navx"><span class="bk">‹</span><b>' + t + '</b></div>';
(async () => {
  const jobs = [];
  for (const lite of [false, true]) {
    L = lite;
    const Fr = await frames();
    for (const [id, kind, data, ttl] of Fr) {
      data.lite = lite;
      const wxml = parse(rd('pages/unitstock/' + kind + '.wxml'));
      const body = out(wxml.kids, data, { def: '', named: {} });
      const html = '<!doctype html><meta charset=utf-8><style>*{box-sizing:border-box}html,body{margin:0}div{display:block}input{min-width:0;border:0;background:none;outline:0;font:inherit;color:inherit}' +
        css('app.wxss') + css('pages/unitstock/' + kind + '.wxss') + css('components/sheet/index.wxss') +
        'body{width:375px;height:812px;overflow:hidden;position:relative;font-family:-apple-system,"PingFang SC",sans-serif;transform:translateZ(0);background:#F4F1EA}' +
        '.sbx{display:flex;justify-content:space-between;align-items:center;padding:14px 30px 0;font-size:14px;color:#25272A}.sbx span{font-size:11px;letter-spacing:1px}' +
        '*{animation:none!important}.page{min-height:0!important}.n3{min-height:0!important}</style><body>' + SB + body;
      const hp = path.join(OUT, 'html', id + (lite ? '_lite' : '') + '.html'); fs.writeFileSync(hp, html);
      jobs.push([hp, path.join(OUT, lite ? 'lite' : '', id + '.png')]);
    }
  }
  for (const [h, png] of jobs) {
    const r = cp.spawnSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--user-data-dir=/tmp/d5040-chrome-profile', '--force-device-scale-factor=2', '--window-size=375,812', '--screenshot=' + png, 'file://' + h], { timeout: 60000, encoding: 'utf8' });
    if (r.status !== 0 || !fs.existsSync(png)) { console.error('截图失败', h, (r.stderr || '').slice(-300)); process.exitCode = 1; }
  }
  console.log('已出 ' + jobs.length + ' 张 → ' + OUT);
})().catch(e => { console.error(e); process.exitCode = 1; });
