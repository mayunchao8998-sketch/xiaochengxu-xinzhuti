// d484 · 预付额度只给领导、运维（2026-09-29 用户令：「除领导、运维外，所有人的预付额度功能全部关闭」）
// 服务端 getConfig / 物采首屏、AI 助手问额度、AI 每日批量物采那份、前端「我的」入口 / 物采面板 / 库存页额度块 / 额度页闸
// 反证：R1 把 fundSeeOk 放回库管、物采 → 服务端那几条红；R2 把「我的」canFund 放回除客户都能看 → 入口那条红
// 2026-10-11 用户定：运维看和改都放开——R1/R2 改到新代码行上；新增 R3 把运维从 fundSeeOk 拿掉、R4 把 fundEditOk 改回只领导、R5 把 fundSeeOk 放回分公司/科室领导
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const path = require('path'), fs = require('fs'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const MUT = process.env.D484_MUT || '';
if (!process.env.D484_CHILD) {
  let FAIL = 0;
  const run = mut => {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D484_CHILD: '1', D484_MUT: mut }), encoding: 'utf8' });
    return { out: r.stdout + r.stderr, code: r.status };
  };
  const base = run('');
  process.stdout.write(base.out);
  if (base.code !== 0) FAIL++;
  console.log('\n══ 反证 ══');
  for (const [m, tag] of [['R1', '服务端名单放回库管、物采'], ['R2', '「我的」入口放回除客户都能看'], ['R3', '服务端 fundSeeOk 把运维拿掉'], ['R4', '服务端 fundEditOk 改回只领导'], ['R5', '服务端 fundSeeOk 放回分公司、科室领导']]) {
    const r = run(m);
    const red = (r.out.match(/❌/g) || []).length;
    const miss = /RESULT id=0/.test(r.out);
    console.log((red > 0 && !miss ? '  ✅ ' : '  ❌ ') + m + ' ' + tag + '：' + (miss ? '没找到要改的那行' : red + ' 条红'));
    if (!(red > 0) || miss) FAIL++;
  }
  console.log(FAIL ? '\n❌ d484 有 ' + FAIL + ' 处不对' : '\n✅ d484 全过');
  process.exit(FAIL ? 1 : 0);
}

// ── 子进程：反证时把源码拷一份（同目录 .d484- 前缀，退出即删）改一行再读 ──
let API = path.join(ROOT, 'cloudfunctions/api/index.js');
let MINE = path.join(ROOT, 'miniprogram/pages/mine/index.js');
if (MUT) {
  const swap = (src, a, b) => {
    const s = fs.readFileSync(src, 'utf8');
    console.log('RESULT id=' + (s.indexOf(a) >= 0 ? 1 : 0));
    const dst = path.join(path.dirname(src), '.d484-' + path.basename(src));
    fs.writeFileSync(dst, s.rg(a, b));
    process.on('exit', () => { try { fs.unlinkSync(dst); } catch (e) {} });
    return dst;
  };
  // 2026-10-11 用户定：运维看和改都放开——原文行已变，反证改到新行
  // 问584-④：fundSeeOk 经问199-己4（f55762018）、问540（a8e828711）改成整行新写法，三条反证锚到现行整行（锚不上照旧算红）
  const fundLine = "function fundSeeOk(me) { if (!me) return false; if (me.role === 'admin') return true; if (me.role !== 'boss' || me._fullView) return false; return (String(me.orgUnit || '') !== '' && OU.isFullUnit(String(me.orgUnit || ''))) && !OU.isConsignUnit(String(me.orgUnit || '')); }";
  if (MUT === 'R1') API = swap(API, fundLine, "function fundSeeOk(me) { return !!me && ['boss','admin','keeper','purchase'].indexOf(me.role) >= 0; }");
  if (MUT === 'R2') MINE = swap(MINE, "const fund = (role === 'boss' || role === 'admin') && PT.fundSeeOk(me);", "const fund = role !== 'guest';");
  if (MUT === 'R3') API = swap(API, fundLine, fundLine.rg("if (me.role === 'admin') return true; ", ''));
  if (MUT === 'R4') API = swap(API, "function fundEditOk(me) { return fundSeeOk(me); }", "function fundEditOk(me) { return !!me && me.role === 'boss' && !unitScope(me); }");
  if (MUT === 'R5') API = swap(API, fundLine, "function fundSeeOk(me) { if (!me) return false; if (me.role === 'admin') return true; if (me.role !== 'boss' || me._fullView) return false; return !OU.isConsignUnit(String(me.orgUnit || '')); }");
}

const { load } = require('./load');   // 问584-④：先装 load.js 的解析钩子再拿 sdk，克隆里没有 lab/node_modules 也落到本仓桩
const sdk = require('wx-server-sdk');
const S = sdk.__STORE;
const apiFn = load(path.relative(ROOT, API));
['users', 'orders', 'plans', 'prices', 'requests', 'counters', 'millstock'].forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });
let FAIL = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) FAIL++; };
['keeper', 'purchase', 'sales', 'boss', 'admin'].forEach(r => S.users.push({ _id: 'u-' + r, _openid: 'o-' + r, name: r, role: r, status: 'active' }));
S.millstock.push({ _id: 'CONFIG', fundLimit: 1500000, fundBatches: [{ id: 'FB1', date: '2026-09-01', amount: 1000000, note: '一批', byName: '甲', payRef: 'PAY1' }, { id: 'FB2', date: '2026-09-10', amount: 500000, note: '二批', byName: '乙' }] });
// 2026-10-11 用户定：运维看和改都放开——分公司领导（boss 且有单位范围）照旧看不到也改不了，R5 靠它红
S.users.push({ _id: 'u-br', _openid: 'o-br', name: 'br', role: 'boss', orgUnit: '电商分公司', status: 'active' });
S.users.push({ _id: 'u-cj', _openid: 'o-cj', name: 'cj', role: 'boss', orgUnit: '集采分公司', status: 'active' });   // 问584-④：寄存账领导（服务端多层都拦，单删 fundSeeOk 里的寄存判断不红，不作反证，只钉结果）
const as = r => sdk.__setOpenid('o-' + r);

(async () => {
  console.log('\n══ ① 服务端 getConfig ══');
  // 2026-10-11 用户定：运维看和改都放开——admin 与 boss 一样拿到额度数、批次
  for (const r of ['boss', 'admin']) {
    as(r); const g = await apiFn.main({ action: 'getConfig' });
    ok(g.ok && g.data.fundLimit === 1500000 && g.data.fundBatches.length === 2, r + '：额度 150 万、两批照给');
  }
  // 问736 用户令：所有金额对业务经理全部开放——业务经理（贸易自营）看得到额度数、批次；改额度仍只两类领导＋运维（下面写口照旧被拒）
  as('sales'); const gs = await apiFn.main({ action: 'getConfig' });
  ok(gs.ok && gs.data.fundLimit === 1500000 && gs.data.fundBatches.length === 2, 'sales（问736）：额度 150 万、两批可看');
  ok(!/一批|二批|甲|乙|PAY1/.test(JSON.stringify(gs.data)) && !gs.data.byName && !gs.data.updText, 'sales（审核 11-07）：各批备注、谁改的、凭证号不下发（改数留痕只给领导和运维）');
  as('boss'); const gbs = await apiFn.main({ action: 'getConfig' });
  ok(/一批/.test(JSON.stringify(gbs.data)) && /甲/.test(JSON.stringify(gbs.data)), 'boss：备注、改人照给（正例）');
  for (const r of ['keeper', 'purchase']) {
    as(r); const g = await apiFn.main({ action: 'getConfig' });
    ok(g.ok && g.data.fundLimit === undefined && !(g.data.fundBatches || []).length && !/1500000|1000000/.test(JSON.stringify(g.data)), r + '：额度数、批次一概不给');
  }
  as('br'); const gb = await apiFn.main({ action: 'getConfig' });
  ok(gb.ok && gb.data.fundLimit === undefined && !(gb.data.fundBatches || []).length, 'br（分公司领导）：额度数、批次一概不给');
  as('cj'); const gc = await apiFn.main({ action: 'getConfig' });
  ok(gc.ok && gc.data.fundLimit === undefined && !(gc.data.fundBatches || []).length && !/1500000|1000000/.test(JSON.stringify(gc.data)), 'cj（集采寄存账领导）：额度数、批次一概不给（问199-己4）');
  for (const [act, extra] of [['setFundLimit', { fundLimit: 1600000 }], ['openIntent', { kind: 'fund' }], ['addFundBatch', { date: '2026-09-25', amount: 1000 }], ['delFundBatch', { id: 'FB2' }]]) {
    as('br'); const w = await apiFn.main(Object.assign({ action: act }, extra)); ok(w && w.ok === false && /只有公司领导或运维可以/.test(String(w.msg || '')), 'br ' + act + '：照旧被额度闸拒');
  }
  // 2026-10-11 用户定：运维看和改都放开——四个改额度入口运维不被权限闸挡（被拒的只有别的岗位）
  const RJ = /只有公司领导或运维可以/;
  for (const [act, extra] of [['setFundLimit', { fundLimit: 1600000 }], ['openIntent', { kind: 'fund' }], ['addFundBatch', { date: '2026-09-25', amount: 1000 }], ['delFundBatch', { id: 'FB2' }]]) {
    for (const r of ['boss', 'admin']) { as(r); const w = await apiFn.main(Object.assign({ action: act }, extra)); ok(!(w && w.ok === false && RJ.test(String(w.msg || ''))), r + ' ' + act + '：不被额度闸挡（' + (w && (w.ok ? '成功' : w.msg)) + '）'); }
    for (const r of ['keeper', 'purchase', 'sales']) { as(r); const w = await apiFn.main(Object.assign({ action: act }, extra)); ok(w && w.ok === false, r + ' ' + act + '：照旧被拒（' + (w && w.msg) + '）'); }
  }
  as('admin'); const ao = await apiFn.main({ action: 'openIntent', kind: 'fund' });
  ok(ao && ao.ok === true, 'admin openIntent(fund)：开得成');
  as('purchase');
  const pb = await apiFn.main({ action: 'qPageBoot', page: 'mine' });
  ok(pb.ok && !(pb.data && pb.data.config), '物采「我的」首屏不带额度');

  console.log('\n══ ② AI ══');
  const asst = fs.readFileSync(path.join(ROOT, 'cloudfunctions/ai/assistant.js'), 'utf8');
  // 2026-10-11 用户定：运维看和改都放开（AI 侧：助手问额度、每日批量 fund 给回运维；分公司/科室领导仍由服务端收口）
  ok(/credit:\s*\{ roles: \['boss', 'admin', 'sales'\] \}/.test(asst), '10-11：AI额度领导、运维（问736 起加业务经理只读），单位范围另由服务端收口');
  const aiIdx = fs.readFileSync(path.join(ROOT, 'cloudfunctions/ai/index.js'), 'utf8');
  const pick = (aiIdx.match(/const pick = \{[\s\S]*?\}\[me\.role\]/) || [''])[0];
  const fundRoles = pick.split('\n').filter(l => /'fund'/.test(l)).map(l => (l.match(/^\s*(\w+):/) || [])[1]);
  ok(pick && fundRoles.join(',') === 'boss,admin', 'AI 每日批量：fund仅领导、运维那份（' + fundRoles.join(',') + '）');

  console.log('\n══ ③ 前端 ══');
  const mine = fs.readFileSync(MINE, 'utf8');
  // 2026-10-11 用户定：运维看和改都放开——入口岗位判据 boss 或 admin，仍叠 permtable.fundSeeOk
  ok(/const fund = \(role === 'boss' \|\| role === 'admin'\) && PT\.fundSeeOk\(me\);/.test(mine) && /canFund: fund,/.test(mine) && /canFundView: role === 'sales' && PT\.fundViewOk\(me\)/.test(mine), '额度入口使用岗位（领导、运维）与单位双重判据');
  const W = globalThis.wx;
  const { mkPage } = require('./mpload');
  for (const [r, want, wantEdit] of [['boss', true, true], ['admin', true, true], ['keeper', false, false], ['purchase', false, false], ['sales', true, false]]) {
    globalThis.wx._store = {}; globalThis.wx.setStorageSync('user_role', r);
    globalThis.wx.cloud.callFunction = async o => { as(r); return { result: await apiFn.main(Object.assign({}, o.data)) }; };   // 2026-10-11：canEdit 的 fetchMe（action me）走真服务端
    const cl = mkPage('pages/climit/index.js', { call: async () => ({ fundLimit: 1500000, fundBatches: [], canSeeBatch: true }), alert() {}, modal() {} });
    cl.onLoad({}); await new Promise(z => setTimeout(z, 60));
    ok(want ? cl.data.error !== '无权限' : cl.data.error === '无权限', '额度页 ' + r + '：' + (want ? '进得来' : '「无权限」，不拉数'));
    // 2026-10-11 用户定：运维看和改都放开——canEdit 走真 me（fetchMe→permtable.fundEditOk），boss、admin 为 true，别的岗位 false
    if (want) { for (let i = 0; i < 40 && cl.data.canEdit !== true; i++) await new Promise(z => setTimeout(z, 25)); }
    ok(cl.data.canEdit === wantEdit, '额度页 ' + r + '：canEdit ' + (wantEdit ? '为 true（走真 me）' : '为 false（问736：业务经理只看）'));
  }
  const inv = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/inventory/index.js'), 'utf8');
  ok(/const fundRole = getRole\(\) === 'boss' \|\| getRole\(\) === 'admin' \|\| getRole\(\) === 'sales';/.test(inv) && /this\._capHas = fundRole &&/.test(inv) && /this\._capDown = fundRole &&/.test(inv), '库存页额度块：领导视角且服务端有授权额度才出');
  const pv = (mine.match(/_purchaseStats\(\) \{[\s\S]*?\n  \},/) || [''])[0];
  ok(pv && !/额度/.test(pv.replace(/\/\/[^\n]*/g, '')), '物采面板：没有额度格');
  console.log(FAIL ? '\n❌ 有 ' + FAIL + ' 处不对' : '\n✅ 基线全过');
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.log('崩了：', e); process.exit(2); });
