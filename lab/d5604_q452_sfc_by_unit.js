// d5604 · 问452 第 7 条（导出收发存 sfc，审查员没核到）：收发存报表按导出人单位出账
//   病同漏洞 1：sfcRows 写死只算自营（!stockOwner），集采、本部库管导出拿到的是山晋自营的收发存。
//   现在集采、本部库管只算本单位寄存货；山晋库管、公司级领导照旧出自营；运维照问454 三家全给（一家一页、抬头各照本页单位；选单位只出那家）；库管照旧不带钱（K-5），集采照旧去钱列（问199-己7）。
//   问1081-26 改：原「集采领导照旧拒、山晋领导出自营」已被问498 项3／问449 推翻或过期——集采、本部领导导本单位收发存、带钱（账本钉死本单位）；贸易分公司领导（单位范围＝贸易分公司）收发存照旧拒；
//   钱照现行口径（问449 集采 noMoney=false）：领导、运维带金额（入库金额＝吨数×3111），只有库管不带钱（K-5）；别家金额一个都不出现。
//   反例（只更严）：业务经理、物采、客户（guest）、闻喜库（wenxi）一律拒；集采、本部领导传别家 unit 也只出本单位。
//   别的岗位照旧拒（sfc 只给库管、公司级与两单位领导、运维）。
//   本版最小补漏只改取数，表头公司名（SFC_COMPANY）没改，记入「留下一版」。
//   样本三家各一入一出，吨数各不相同（自营 11.111，集采 22.222，本部 33.333），表里按吨数认是谁的货。
//   反证：--bug 把 sfcRows 的单位过滤撤回「只算自营」→ 必须有断言变红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5604_q452_sfc_by_unit.js [--bug]
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./load'); const { load, S, as } = L;
const XLSX = require('xlsx-js-style');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const files = {};
L.stub.uploadFile = async o => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const BUG = process.argv.indexOf('--bug') >= 0;
const H = '物资贸易总部', J = '集采分公司', SELF = '';
const Y = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 4), D = Y + '-01-15';
const INW = { [SELF]: 11.111, [J]: 22.222, [H]: 33.333 };
const U = (id, role, unit) => ({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true, orgUnit: unit });
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin', ''), U('bm', 'boss', '贸易分公司'), Object.assign(U('bt', 'boss', '公司领导'), { name: '人bm' }),
    U('sb', 'sales', '贸易分公司'), U('pb', 'purchase', '贸易分公司'), U('kb', 'keeper', '贸易分公司'),
    U('sh', 'sales', H), U('ph', 'purchase', H), U('kh', 'keeper', H), U('bh', 'boss', H),
    U('sj', 'sales', J), U('pj', 'purchase', J), U('kj', 'keeper', J), U('bj', 'boss', J),
    U('gu', 'guest', ''), U('wx', 'wenxi', '')];
  S.orders = [];
  [SELF, J, H].forEach((ow, i) => {
    const base = { date: D, voided: false, createTime: new Date(), photos: [], orgUnit: ow || '贸易分公司' };
    if (ow) base.stockOwner = ow;
    S.orders.push(Object.assign({ _id: 'SIN' + i, code: 'SIN' + i, mode: 'in', truck: 'T' + i, party: '供' + i, totalWeight: INW[ow], items: [{ spec: 'Φ20×9000', weight: INW[ow], pieces: 0, settled: true, unitPrice: 3111, costPrice: 3111 }] }, base));
  });
  S.prices = []; S.plans = []; S.exports = []; S.oplogs = []; S.counters = []; S.switches = []; S.millstock = []; S.binder_marks = [];
}
// 问454：读整本所有页（运维三家一家一页；其他人多出一页也照样查出来，只更严）
const sheetsOf = r => { const wb = XLSX.read(files[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer' }); return wb.SheetNames.map(nm => JSON.stringify(XLSX.utils.sheet_to_json(wb.Sheets[nm], { header: 1, defval: '' }))); };
const sheetTxt = r => sheetsOf(r).join('\n');
const has = (t, ow) => t.indexOf(String(INW[ow])) >= 0;
const amtOf = ow => String(Number((INW[ow] * 3111).toFixed(2)));   // 本单位入库金额（吨数×3111）
(async () => {
  console.log('\n【d5604】问452 第7条：收发存报表按导出人单位出账' + (BUG ? '（--bug 撤修）' : ''));
  const NEW = 'const docs = (orders || []).filter(o => o && bookOwnOk(o, owner) && o.voided';
  const mod = load('cloudfunctions/export/index.js', Object.assign({ drop: [L.FORMAL_OFF].filter(Boolean) }, BUG ? { replace: [{ from: NEW, to: 'const docs = (orders || []).filter(o => o && !o.stockOwner && o.voided' }] } : {}));
  const CASES = [['o-kh', '本部库管', H], ['o-kj', '集采库管', J], ['o-bh', '本部领导', H], ['o-bj', '集采领导', J]];
  for (const c of CASES) {
    seed(); as(c[0]);
    const r = await mod.main({ type: 'sfc', start: Y + '-01-01', end: Y + '-01-31' });
    if (!r || !r.ok) { ok(false, c[1] + ' 出表失败：' + ((r && r.msg) || '')); continue; }
    const t = sheetTxt(r);
    ok(has(t, c[2]), c[1] + ' 收发存里有本单位的货');
    const others = [SELF, J, H].filter(x => x !== c[2] && has(t, x));
    ok(!others.length, c[1] + ' 收发存里不混别家货' + (others.length ? '（混了：' + others.map(x => x || '自营').join('、') + '）' : ''));
    ok(sheetsOf(r).length === 1 && t.indexOf((c[2] || '山晋国际贸易（海南）有限公司') + '收发存报表') >= 0 && [SELF, J, H].filter(x => x !== c[2]).every(x => t.indexOf((x || '山晋国际贸易（海南）有限公司') + '收发存报表') < 0), c[1] + ' 只出一页、抬头写本单位（问454 顺带：集采、本部库管抬头不再写山晋）');
    if (/库管/.test(c[1])) ok([SELF, J, H].every(x => t.indexOf(amtOf(x)) < 0), c[1] + ' 照现行规矩（K-5）三家金额一个都不出现');
    else ok(t.indexOf(amtOf(c[2])) >= 0 && [SELF, J, H].filter(x => x !== c[2]).every(x => t.indexOf(amtOf(x)) < 0), c[1] + ' 带钱（本单位入库金额 ' + amtOf(c[2]) + ' 在表里）、不见别家金额');
    // 越单位：传别家 unit 也只出本单位
    const rx = await mod.main({ type: 'sfc', start: Y + '-01-01', end: Y + '-01-31', unit: c[2] === J ? H : J });
    const tx = rx && rx.ok ? sheetTxt(rx) : '';
    ok(rx && !rx.ok && !tx, c[1] + ' 传别家 unit 必须拒、不出任何账（问1226-12／1233-02，不静默改成本单位账）');
  }
  for (const c of [['o-sh', '本部业务经理'], ['o-ph', '本部物采'], ['o-sj', '集采业务经理'], ['o-pj', '集采物采'], ['o-pb', '山晋物采'], ['o-sb', '山晋业务经理'], ['o-gu', '客户'], ['o-wx', '闻喜库']]) {
    seed(); as(c[0]);
    const r = await mod.main({ type: 'sfc', start: Y + '-01-01', end: Y + '-01-31' });
    ok(r && r.ok === false && !r.fileID, c[1] + ' 照旧拒（' + ((r && r.msg) || '') + '）');
  }
  // 问1081-35（10-03 用户原话「贸易分公司的领导，公司领导，可以看到全部成本内容」，选项「全部同公司领导」）：贸易分公司领导导收发存与公司领导逐单元格一致（三家全给、可选单位）
  for (const u of [undefined, J, H, '山晋自营']) {
    const ev = { type: 'sfc', start: Y + '-01-01', end: Y + '-01-31' }; if (u !== undefined) ev.unit = u;
    seed(); as('o-bt'); const rt = await mod.main(Object.assign({}, ev));
    seed(); as('o-bm'); const rm = await mod.main(Object.assign({}, ev));
    if (u === J) { ok(!!rm && !rm.ok, '贸易分公司领导收发存（传 unit=集采分公司）必须拒（问1226-12／1233-02：贸易分公司四岗只自营＋本部）'); continue; }
    const pt = rt && rt.ok ? sheetsOf(rt) : null, pm = rm && rm.ok ? sheetsOf(rm) : null;
    ok(!!pt && !!pm && pt.length >= 1 && JSON.stringify(pt) === JSON.stringify(pm), '贸易分公司领导收发存' + (u ? '（传 unit=' + u + '）' : '（不传单位）') + ' 与公司领导逐单元格一致（' + (pm ? pm.length + ' 页' : ((rm && rm.msg) || '无')) + '）');
    if (u === undefined || u === '山晋自营') { const ow = SELF, tx = pm ? pm.join('\n') : '';   // 公司领导（非运维）导台账、收发存本就只出自营一页、不随 unit 变，故只对自营断言，别家 unit 靠逐单元格一致
      ok(!!pm && has(tx, ow) && /本期采购金额|在库均价|在库成本|金额/.test(tx) && tx.indexOf(amtOf(ow)) >= 0 && [J, H].every(x => !has(tx, x) && tx.indexOf(amtOf(x)) < 0), '贸易分公司领导收发存' + (u ? '（传 unit=' + u + '）' : '（不传单位）') + ' 带本单位入库金额 ' + amtOf(ow) + '（与公司领导同权）'); }
  }
  // 问454（用户「运维需要要看到全部的」）：运维不传单位＝三家一家一页、各页抬头照本页单位；选集采、本部、「山晋自营」＝只出那一家（原判据：运维只出自营、抬头山晋）
  { const ORGQ = '山晋国际贸易（海南）有限公司', who = (t, x) => has(t, x), hd = x => (x || ORGQ) + '收发存报表';
    seed(); as('o-a');
    const r = await mod.main({ type: 'sfc', start: Y + '-01-01', end: Y + '-01-31' });
    const pg = r && r.ok ? sheetsOf(r) : [], per = pg.map(t => [SELF, J, H].filter(x => who(t, x)));
    ok(pg.length === 3 && per.every(p => p.length === 1) && [SELF, J, H].every(x => per.some(p => p[0] === x)), '运维不传单位：三家各一页、不混（各页：' + (per.map(p => p.map(x => x || '自营').join('') || '空').join('｜') || ((r && r.msg) || '')) + '）');
    pg.forEach((t, i) => { const ow = per[i][0]; if (per[i].length === 1) ok(t.indexOf(amtOf(ow)) >= 0 && [SELF, J, H].filter(x => x !== ow).every(x => t.indexOf(amtOf(x)) < 0), '运维第 ' + (i + 1) + ' 页带钱（本页金额 ' + amtOf(ow) + '）、不见别家金额'); if (per[i].length === 1) ok(t.indexOf(hd(ow)) >= 0 && [SELF, J, H].filter(x => x !== ow).every(x => t.indexOf(hd(x)) < 0), '运维第 ' + (i + 1) + ' 页抬头照本页单位「' + (ow || '自营') + '」'); });
    for (const [u, ow] of [[J, J], [H, H], ['山晋自营', SELF]]) {
      seed(); as('o-a');
      const r2 = await mod.main({ type: 'sfc', start: Y + '-01-01', end: Y + '-01-31', unit: u });
      const pg2 = r2 && r2.ok ? sheetsOf(r2) : [], seen = [SELF, J, H].filter(x => pg2.some(t => who(t, x)));
      ok(pg2.length === 1 && seen.join() === ow && pg2[0].indexOf(hd(ow)) >= 0, '运维选「' + u + '」只出「' + (ow || '自营') + '」、抬头照它（实见：' + (seen.map(x => x || '自营').join('、') || ((r2 && r2.msg) || '无')) + '）');
    }
  }
  console.log('\n结果：' + (bad ? '❌ ' + bad + ' 项不过（共 ' + n + '）' : '✅ 全部通过（' + n + ' 条断言）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
