// d1732（审核 10-11，隔离审查应修 1 与提示 1）：
//   n1～n3 库管读计划：行、车、嵌套单据里的钱字段和嵌套日志都不下发（原先 keeperPlanCut 从原始计划重拼 rows、trucks，深层清洗被撤销）；领导照看
//   n4 留备注的日志也只给 t／by／byRole／act／note／sign，额外字段不带
// 撤修再红：D1732_REVERT=1 在内存里把三处换回修前写法（盘上不动），n1～n4 必须红
const fs = require('fs'), path = require('path'), Module = require('module');
const REVERT = process.env.D1732_REVERT === '1';
if (REVERT) {
  const hit = f => String(f).replace(/\\/g, '/').endsWith('cloudfunctions/api/proj.js');   // 2026-10-23 问092-18：库管裁剪函数搬进了 proj.js
  const swap = t => {
    const n0 = t.length;
    t = t.replace('if (Array.isArray(x.rows)) x.rows = cut(x.rows);', 'if (Array.isArray(p.rows)) x.rows = cut(p.rows);')
         .replace('if (Array.isArray(x.trucks)) x.trucks = x.trucks.map(', 'if (Array.isArray(p.trucks)) x.trucks = p.trucks.map(')
         .replace("(k === 'logs' && depth > 0 && Array.isArray(v[k])) ? keeperLogs(v[k]) : keeperDeep(v[k], depth + 1)", 'keeperDeep(v[k], depth + 1)')
         .replace('{ const y = { t: l.t, by: l.by, byRole: l.byRole, act: l.act, note: l.note }; if (l.sign) y.sign = l.sign; return y; }', 'return l;');
    if (t.length === n0) { console.log('撤修锚点没找到'); process.exit(3); }
    return t;
  };
  const orig = fs.readFileSync;
  fs.readFileSync = function (f) { const s = orig.apply(fs, arguments); if (typeof f !== 'string' || !hit(f)) return s; const t = swap(String(s)); return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t); };
  const js = Module._extensions['.js'];
  Module._extensions['.js'] = function (mod, filename) { if (!hit(filename)) return js(mod, filename); mod._compile(swap(orig.call(fs, filename, 'utf8')), filename); };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module.Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const T = new Date(), day = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const U = (id, role, x) => Object.assign({ _id: id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('k', 'keeper'), U('s', 'sales', { orgUnit: '公司领导' }), U('b', 'boss', { orgUnit: '公司领导' })];
  ['requests', 'counters', 'oplogs', 'exports', 'notices', 'customer_stock_jobs', 'prices'].forEach(k => S[k] = []);
  S.millstock = [{ _id: 'CONFIG' }]; S.config = [{ _id: 'subscribe' }];
  S.plans = [{ _id: 'p1', schemeCode: 'JH-1', status: 'keeper_export', salesOpenid: 'o-s', _openid: 'o-s', salesManager: 's', customerName: '甲', orgUnit: '公司领导', createTime: T, planDate: day, totalWeight: 2,
    rows: [{ spec: 'Φ16×9000', pieces: 14, weight: 2, quotePrice: 9001, priceDiff: 9013, quoteAmount: 9014, nest: { lines: [{ salePrice: 9002 }] } }],
    trucks: [{ truckNo: '晋A1', freight: 9015, totalSale: 9016, rows: [{ spec: 'Φ16×9000', pieces: 14, weight: 2, price: 9003, deep: { saleAmount: 9004 } }] }],
    logs: [{ t: T, by: 's', byRole: 'sales', act: '批准计划', note: '含价 9006' }, { t: T, by: 'b', byRole: 'boss', act: '提交需用计划', note: '编号 x', priceDiff: 9008, extra: { saleAmount: 9017 } }],
    orders: [{ _id: 'o9', logs: [{ act: '回填销售结算价', note: '9011', byRole: 'sales' }], items: [{ salePrice: 9012 }] }] }];
  S.orders = [];
}
const has = (s, ns) => ns.filter(n => new RegExp('(?<![\\d.])' + n + '(?!\\d)').test(s));
(async () => {
  seed(); as('o-k');
  const k = await api.main({ action: 'qPlanDoc', _fv: 2, id: 'p1' }), ks = JSON.stringify(k);
  ok('n0', k.ok && /Φ16×9000/.test(ks) && /晋A1/.test(ks), '库管读计划成功，规格、车号照给');
  let h = has(ks, ['9001', '9002', '9013', '9014']); ok('n1', k.ok && !h.length, '行上及行内嵌套的钱字段不下发' + (h.length ? '（漏 ' + h.join('、') + '）' : ''));
  h = has(ks, ['9003', '9004', '9015', '9016']); ok('n2', k.ok && !h.length, '车上及车内行嵌套的钱字段不下发' + (h.length ? '（漏 ' + h.join('、') + '）' : ''));
  h = has(ks, ['9006', '9011', '9012']); ok('n3', k.ok && !h.length, '嵌套单据的钱类日志备注、行价不下发' + (h.length ? '（漏 ' + h.join('、') + '）' : ''));
  h = has(ks, ['9008', '9017']); ok('n4', k.ok && !h.length && /编号 x/.test(ks), '留备注的日志只给固定字段，额外字段不带、备注仍在' + (h.length ? '（漏 ' + h.join('、') + '）' : ''));
  seed(); as('o-b');
  const b = await api.main({ action: 'qPlanDoc', _fv: 2, id: 'p1' });
  ok('n5', b.ok && has(JSON.stringify(b), ['9001', '9014']).length === 2, '公司领导读同一张计划，报价和金额仍在（授权岗位不裁）');
  ok('n6', S.plans[0].rows[0].priceDiff === 9013 && S.plans[0].logs[1].priceDiff === 9008, '库里原计划不动');
  console.log(bad ? ('❌ d1732 ' + bad + ' 项不过' + (REVERT ? '（撤修模式）' : '')) : ('✅ d1732 全部通过' + (REVERT ? '（撤修模式，不该全过）' : '')));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
