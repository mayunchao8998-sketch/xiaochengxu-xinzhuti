// d2225 · 2026-10-16 B 组 S3：客户现货 qGuestStock 只给「已锁合计吨」lockedTotal，不再下发各规格已锁明细 locked（逐规格锁量是内部销售节奏）
//   手算：库存 20 吨，领导批准一张 8 吨锁价单 → 客户看到 specs 可用 12.000 吨、lockedTotal 8.000；返回里没有 locked 字段；客户页（logic.js）合计显示 8.000
//   反证（内存替换）：服务端改回下发 locked → 红；客户页不读 lockedTotal → 合计 0.000 红
// 用法：node lab/d2225_s3_guest_locked_total.js
const fs = require('fs'), path = require('path');
const MUT = process.env.D2225_MUT ? JSON.parse(process.env.D2225_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s = orig.apply(fs, arguments);
    const fp = typeof f === 'string' ? f.replace(/\\/g, '/') : '';
    const hit = fp ? MUT.list.filter(m => fp.endsWith(m.file)) : [];
    if (!hit.length) return s;
    let t = String(s);
    for (const m of hit) { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file); process.exit(3); } t = t.split(m.from).join(m.to); }
    return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t);
  };
  const M = require('module'), js = M._extensions['.js'];
  M._extensions['.js'] = function (mod, filename) {
    const fp = filename.replace(/\\/g, '/'), hit = MUT.list.filter(m => fp.endsWith(m.file));
    if (!hit.length) return js(mod, filename);
    let t = orig.call(fs, filename, 'utf8');
    for (const m of hit) { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file); process.exit(3); } t = t.split(m.from).join(m.to); }
    mod._compile(t, filename);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const C = require('./lk70/lk_common');
const { call, reset, sub } = C;
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  reset(20);
  let r = await sub(8, { lockMode: true }); const L = r.data.id;
  await call('o-b', { action: 'reviewPlan', id: L, pass: true });
  r = await call('o-g', { action: 'qGuestStock' });
  const d = r.data || {};
  ok(r.ok && Math.abs(((d.specs || [])[0] || {}).left - 12) < 0.0006, 'S3.1 可用 ' + (((d.specs || [])[0] || {}).left) + ' 吨（手算 12.000）');
  ok(Math.abs(d.lockedTotal - 8) < 0.0006, 'S3.2 lockedTotal ' + d.lockedTotal + '（手算 8.000）');
  ok(d.locked === undefined, 'S3.3 不再下发各规格已锁明细 locked（实得 ' + JSON.stringify(d.locked) + '）');
  // 客户页合计：真 logic.js，桩 call 走真 api
  const { mkPage } = require('./mpload');
  const W = globalThis.wx; W._store = { user_role: 'guest' };
  let pend = 0;
  const pcall = async (a, dd) => { pend++; try { C.as('o-g'); const x = await C.api.main(Object.assign({ action: a }, dd || {})); if (!x || !x.ok) throw new Error((x && x.msg) || '失败'); return x.data; } finally { pend--; } };
  try {
    const pg = mkPage('pages/customer/index.js', { call: pcall, alert: () => {} });
    pg.onLoad && pg.onLoad({}); pg.onShow && pg.onShow();
    const end = Date.now() + 6000; let idle = 0;
    while (idle < 4 && Date.now() < end) { await new Promise(r2 => setTimeout(r2, 5)); idle = pend === 0 ? idle + 1 : 0; }
    ok(pg.data.lockedTotal === '8.000', 'S3.4 客户页已锁合计 ' + pg.data.lockedTotal + '（手算 8.000）');
  } catch (e) { ok(false, 'S3.4 客户页没跑起来：' + e.message); }
  console.log(bad ? 'd2225 ❌ ' + bad + ' 项不过' : 'd2225 ✅ 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
