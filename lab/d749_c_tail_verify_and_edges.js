// d749 · 2026-10-04 审核补核：任务书乙节「C 尾项」C3 verify-sheet 无调用反证 ＋ C6 既有边界钉现状
// C3：核实到货弹层（components/verify-sheet）前端还挂着，但打开它只有一条路——待办项 go === 'verify'。
//     2026-09-29 用户「库管不需要再拍照核实到货」后服务端撤了这条待办。这里反证：服务端任何云函数都不再产出 go:'verify'，
//     造满「没核实的入库单」后，每个岗位（含运维切五个视角）的待办里都没有 go:'verify'、也没有「核实到货」字样。
//     2026-10-04 夜（D28）：组件已删；前端只剩 todonav 旧链接兜底映射，残留位置照旧只登记。
// C6：两条既有边界照登记的现状钉住（改了会红，提醒回来更新登记）：
//     ① maskText 只打数字类（电话 / 证件号），不打内部人名；
//     ② 司机电话落库前只去零宽字符、判「有没有数字」，不校验长度格式——零宽包住的一位数字照收为可见短号。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { setClock } = require('./fixclock');
setClock('2026-09-15T04:00:00Z');
const { load, S, as } = require('./load');
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const walk = (d, out) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); const s = fs.statSync(p); if (s.isDirectory()) { if (f !== 'node_modules' && f !== 'miniprogram_npm') walk(p, out); } else if (/\.(js|wxml)$/.test(f)) out.push(p); } return out; };

(async () => {
  console.log('\n【d749】C 尾项 C3 verify-sheet 无调用反证 ＋ C6 既有边界');

  console.log('\n① 静态：服务端不产出 go:\'verify\'');
  const fns = fs.readdirSync(path.join(ROOT, 'cloudfunctions')).filter(d => fs.existsSync(path.join(ROOT, 'cloudfunctions', d, 'index.js')));
  const hits = [];
  fns.forEach(d => walk(path.join(ROOT, 'cloudfunctions', d), []).forEach(f => {
    const s = fs.readFileSync(f, 'utf8');
    // pack(谁, 标题, 列表, 说明, go) 的 go 位，和直接写 go:'verify'
    if (/go\s*:\s*['"]verify['"]/.test(s) || /,\s*['"]verify['"]\s*\),?\s*$/m.test(s)) hits.push(path.relative(ROOT, f));
  }));
  ok(!hits.length, '★ 749-1 ' + fns.length + ' 个云函数源码里没有 go:\'verify\'（含 pack 第五参）' + (hits.length ? '：' + hits.join('、') : ''));
  const api = rd('cloudfunctions/api/index.js');
  ok(/2026-09-29 审核（用户：「库管不需要再拍照核实到货」）/.test(api), '749-2 待办撤项的出处注释还在（撤的是哪条、谁说的可追）');

  console.log('\n② 动态：造满没核实的入库单，各岗位待办都没有核实到货');
  const apiFn = load('cloudfunctions/api/index.js');
  const D = k => new Date(Date.now() - k * 86400000 + 8 * 3600000).toISOString().slice(0, 10);
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [['k', 'keeper'], ['s', 'sales'], ['p', 'purchase'], ['b', 'boss'], ['a', 'admin'], ['w', 'wenxi'], ['g', 'guest']]
    .map(([id, r]) => ({ _id: 'u-' + id, _openid: 'o-' + id, name: '岗' + id, role: r, status: 'active', phoneVerified: true }));
  S.orders = [];
  for (let i = 0; i < 6; i++) S.orders.push({ _id: 'IN' + i, mode: 'in', voided: false, date: D(i + 1), code: 'RK-00' + i, party: '甲厂', totalWeight: 30,
    verified: false, verifyStatus: 'pending', arrivalExported: i % 2 === 0, settleStatus: i < 3 ? 'none' : 'settled', invoiceStatus: 'none', items: [{ spec: 'Φ14×9000', weight: 30 }] });
  S.orders.push({ _id: 'OUT1', mode: 'out', voided: false, date: D(2), code: 'SJTH-1', party: '乙', salesOpenid: 'o-s', totalWeight: 20, exported: true, saleSettleStatus: 'none' });
  S.plans = [{ _id: 'pl1', status: 'pending', code: 'JH-1', customerName: '乙', totalWeight: 20, date: D(1), createTime: new Date() }];
  S.requests = []; S.oplogs = []; S.counters = []; S.reqResults = [];
  const views = [['o-k'], ['o-s'], ['o-p'], ['o-b'], ['o-a'], ['o-a', 'keeper'], ['o-a', 'purchase'], ['o-a', 'sales'], ['o-a', 'boss'], ['o-a', 'wenxi']];
  const seen = [], bads = []; let items = 0;
  for (const [who, asR] of views) {
    as(who);
    const r = await apiFn.main(Object.assign({ action: 'qTodo' }, asR ? { as: asR } : {}));
    if (!r || !r.ok) { bads.push(who + (asR ? '→' + asR : '') + ' 调不通：' + (r && r.msg)); continue; }
    const all = (r.data.mine || []).concat(r.data.others || []);
    items += all.length;
    all.forEach(x => { if (seen.indexOf(x.go) < 0) seen.push(x.go); if (x.go === 'verify' || /核实到货/.test(x.label || '')) bads.push(who + (asR ? '→' + asR : '') + '：' + x.label + '（go=' + x.go + '）'); });
  }
  ok(!bads.length && items > 0, '★ 749-3 ' + views.length + ' 个视角共 ' + items + ' 条待办，没有一条 go:\'verify\' / 核实到货' + (bads.length ? '：' + bads.join('；') : ''));
  console.log('  ·  出现过的 go：' + seen.join('、'));
  // 闻喜库、客户本身调不到 qTodo
  as('o-w'); const rw = await apiFn.main({ action: 'qTodo' });
  as('o-g'); const rg = await apiFn.main({ action: 'qTodo' });
  ok(!rw.ok && !rg.ok, '749-4 闻喜库、客户账号本身调不到 qTodo（' + rw.msg + ' / ' + rg.msg + '）');

  console.log('\n③ 前端残留登记（不计红）');
  const fe = [];
  walk(path.join(ROOT, 'miniprogram'), []).forEach(f => {
    fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (/go === 'verify'|<verify-sheet|verify:\s*['"]/.test(l)) fe.push(path.relative(ROOT, f) + ':' + (i + 1)); });
  });
  console.log('  ·  749-登记 前端仍引用（入口全靠 go === \'verify\'，服务端不再给）：' + fe.join('、'));

  console.log('\n④ C6 既有边界钉现状');
  const PII = require(path.join(ROOT, 'cloudfunctions/api/pii.js'));
  const PH = '138' + '0000' + '0000';   // 拼出来的假号，源码里不留整串
  const t = '经办人王某某，联系手机 ' + PH;
  const m = PII.maskText(t);
  ok(/王某某/.test(m) && m.indexOf(PH) < 0, '749-5 现状：maskText 打掉手机号、内部人名原样留（' + m + '）——人名不打是登记过的边界');
  const pick = (name) => { const r = new RegExp('const ' + name + ' = [^\\n]*'); const x = r.exec(api); return x && eval('(' + x[0].replace('const ' + name + ' = ', '') .replace(/;\s*(\/\/.*)?$/, '') + ')'); };
  const csPhClean = pick('csPhClean'), csPhEmpty = pick('csPhEmpty');
  const zw = '​1​';
  ok(typeof csPhClean === 'function' && !csPhEmpty(zw) && csPhClean(zw) === '1', '749-6 现状：零宽包住的一位数字不算删空、落库成可见短号「' + csPhClean(zw) + '」——电话不校验长度格式是登记过的边界');
  ok(csPhEmpty('​​') && csPhClean('​​') === '', '749-7 对照：只有零宽字符算删空（不会落库成看不见的值）');

  console.log('\n' + (bad ? '❌ d749 有 ' + bad + ' 条没过（共 ' + n + ' 条）' : '✅ d749 全部通过（' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('❌ d749 跑崩', e); process.exit(1); });
