// d850 · 额度收口矩阵（2026-10-04 用户令：「额度只能公司领导，贸易分公司领导看，其余人一概关闭」）
// 10 个身份（公司领导、贸易分公司领导、分公司领导、科室领导、运维、业务经理、物采、库管、闻喜库、客户）× 全部额度出口：
//   服务端：getConfig、qBoot.config、qBoot.unitCost（已用/分批/采购合计/直发金额）、qUnitCost、qUnitWeek、
//           setFundLimit、openIntent(fund)、addFundBatch、delFundBatch、AI 日报资金环、AI 助手问预付额度、独立经营周报额度三项
//   前端：「我的」入口（permtable.fundSeeOk）、额度页（climit 拿真服务端回的 getConfig 定显不显）
// 2026-10-11 用户定：运维看和改都放开（恢复 10-04 前运维的看和改），别的岗位照旧一概关闭。看（see）和改（edit）各断言一遍：
//   看（see）：boss 且单位为全（公司领导、贸易分公司、没填），或运维——getConfig、qBoot.config、「我的」入口、额度页
//   改（edit）：同判据——setFundLimit、openIntent(fund)、addFundBatch、delFundBatch、额度页 canEdit（走真 me）
//   AI 日报资金环 / AI 助手 / 独立经营周报：同判据（ai 列，运维也有）；日报文字的模型输入（四段文字）运维也带额度（2026-10-17 随 3f3937f3 A21）
// 反证（子进程把源码拷一份改一刀）：
//   A 服务端 fundSeeOk 把运维拿掉 → 运维看的那几格红
//   A2 服务端 fundEditOk 改回只领导 → 运维改的四格红
//   B 服务端 fundSeeOk 放回分公司 / 科室领导 → 分公司、科室领导那几格红
//   C 周报 fundSee 把运维拿掉 → 运维周报那格红
//   D AI 日报运维那份拿掉 fund → 运维日报资金环那格红
//   E 前端 permtable.fundSeeOk 放回分公司 / 科室领导 → 那两格「我的」入口红
//   E2 前端 permtable.fundSeeOk 把运维拿掉 → 运维「我的」入口红
//   E3 前端 permtable.fundEditOk 改回只领导 → 运维额度页可改判据红
//   F AI 助手问额度放回分公司领导（拆掉 answer 里那道闸） → 分公司、科室领导助手那格红
//   G 每日批量运维那份输入删掉额度（noFund 改回删预付额度、资金；2026-10-17 随 3f3937f3 反向） → 运维「日报文字的模型输入」那格红
// 2026-10-04 审核返修：运维照样拿综述、周 / 月研判、情景点评，只是喂模型的输入里没有额度类字段——跑真每日批量（假模型记下每次输入），
//   再按各身份 qDaily 拿回的文字反查是哪次输入生成的，判输入里带不带额度
const path = require('path'), fs = require('fs'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const ROOT = path.join(__dirname, '..');
const MUT = process.env.D850_MUT || '';

const MUTS = {
  // 2026-10-11 用户定：运维看和改都放开——A「把运维从 fundSeeOk 拿掉」，A2「fundEditOk 改回只领导」
  A: { tag: '服务端 fundSeeOk 把运维拿掉', file: 'cloudfunctions/api/index.js',
    from: "function fundSeeOk(me) { if (!me) return false; if (me.role === 'admin') return true; if (me.role !== 'boss' || me._fullView) return false; return (String(me.orgUnit || '') !== '' && OU.isFullUnit(String(me.orgUnit || ''))) && !OU.isConsignUnit(String(me.orgUnit || '')); }",
    to: "function fundSeeOk(me) { if (!me) return false; if (me.role === 'admin') return false; if (me.role !== 'boss' || me._fullView) return false; return (String(me.orgUnit || '') !== '' && OU.isFullUnit(String(me.orgUnit || ''))) && !OU.isConsignUnit(String(me.orgUnit || '')); }", want: /运维 · (getConfig|qBoot\.config)/ },
  A2: { tag: '服务端 fundEditOk 改回只领导', file: 'cloudfunctions/api/index.js',
    from: "function fundEditOk(me) { return fundSeeOk(me); }",
    to: "function fundEditOk(me) { return !!me && me.role === 'boss' && !unitScope(me); }", want: /运维 · (setFundLimit|openIntent|addFundBatch|delFundBatch)/ },
  B: { tag: '服务端 fundSeeOk 放回分公司 / 科室领导', file: 'cloudfunctions/api/index.js',
    from: "function fundSeeOk(me) { if (!me) return false; if (me.role === 'admin') return true; if (me.role !== 'boss' || me._fullView) return false; return (String(me.orgUnit || '') !== '' && OU.isFullUnit(String(me.orgUnit || ''))) && !OU.isConsignUnit(String(me.orgUnit || '')); }",
    to: "function fundSeeOk(me) { if (!me) return false; if (me.role === 'admin') return true; if (me.role !== 'boss' || me._fullView) return false; return !consignUnitOf(me); }", want: /分公司领导|科室领导/ },
  // 2026-10-11 用户定：运维看和改都放开——C、D 改成「把运维拿掉」（反方向），F2 新增助手那道闸拿掉运维
  C: { tag: '周报 fundSee 把运维拿掉', file: 'cloudfunctions/api/weeklyreport.js',
    from: "function fundSee(a) { return !!a && (a.role === 'admin' || (a.role === 'boss' && typeof a.orgUnit === 'string' && a.orgUnit !== '' && OU.isFullUnit(a.orgUnit) && !OU.isConsignUnit(a.orgUnit))); }",
    to: "function fundSee(a) { return !!a && a.role === 'boss' && typeof a.orgUnit === 'string' && a.orgUnit !== '' && OU.isFullUnit(a.orgUnit) && !OU.isConsignUnit(a.orgUnit); }", want: /运维.*周报/ },
  D: { tag: 'AI 日报运维那份拿掉 fund', file: 'cloudfunctions/ai/index.js',
    from: "'scenarioNote', 'fund', 'alerts', 'todo', 'oldest', 'batchNote', 'market', 'lossRisk'],\n    sales:",
    to: "'scenarioNote', 'alerts', 'todo', 'oldest', 'batchNote', 'market', 'lossRisk'],\n    sales:", want: /运维.*日报资金环/ },
  E: { tag: '前端 permtable.fundSeeOk 放回分公司 / 科室领导', file: 'miniprogram/utils/permtable.js',
    from: "function fundSeeOk(me) { return !!me && (me.role === 'admin' || (me.role === 'boss' && OU.isFullUnit(me.orgUnit))); }",
    to: "function fundSeeOk(me) { return !!me && (me.role === 'admin' || me.role === 'boss'); }", want: /(分公司|科室)领导.*我的/ },
  E2: { tag: '前端 permtable.fundSeeOk 把运维拿掉', file: 'miniprogram/utils/permtable.js',
    from: "function fundSeeOk(me) { return !!me && (me.role === 'admin' || (me.role === 'boss' && OU.isFullUnit(me.orgUnit))); }",
    to: "function fundSeeOk(me) { return !!me && me.role === 'boss' && OU.isFullUnit(me.orgUnit); }", want: /运维 · 前端「我的」/ },
  E3: { tag: '前端 permtable.fundEditOk 改回只领导', file: 'miniprogram/utils/permtable.js',
    from: "function fundEditOk(me) { return fundSeeOk(me); }",
    to: "function fundEditOk(me) { return !!me && me.role === 'boss' && OU.isFullUnit(me.orgUnit); }", want: /运维 · 前端额度页可改/ },
  F: { tag: 'AI 助手问额度拆掉额度判据那道闸', file: 'cloudfunctions/ai/assistant.js',
    from: "    if (bk ? !(fg.creditConsignOk(me) || fg.creditSeeOk(me)) : !fg.creditSeeOk(me)) return { text: '这一项看不了。', table: [], refused: true };",   // 2026-11-22 问1298-12：锚点跟现行门原文（问1298-03 起带 bk 分支）
    to: '', want: /(分公司|科室)领导.*助手/ },
  F2: { tag: 'AI 助手问额度闸把运维拿掉', file: 'cloudfunctions/ai/assistant.js',
    from: "    if (bk ? !(fg.creditConsignOk(me) || fg.creditSeeOk(me)) : !fg.creditSeeOk(me)) return",
    to: "    if (!(me && me.role === 'boss' && fg.creditSeeOk(me))) return", want: /运维 · AI 助手/ },   // 2026-11-22 问1298-12：锚点同 F；去掉 bk 分支、只让 boss 过
  // 2026-11-04 问499 审核裁：AI 端额度判据（fundgate）三刀——撤掉非空判断、撤掉寄存账单位排除、日报额度类放行改回走 unitScope
  H: { tag: 'AI 额度判据撤掉「单位非空」', file: 'cloudfunctions/ai/fundgate.js',
    from: "return u !== '' && OU.isFullUnit(u)", to: "return OU.isFullUnit(u)", want: /没填单位的领导 · AI/ },
  H2: { tag: 'AI 额度判据把寄存账单位当成可看额度', file: 'cloudfunctions/ai/fundgate.js',
    from: "return u !== '' && OU.isFullUnit(u) && !OU.isConsignUnit(u);", to: "return u !== '' && (OU.isFullUnit(u) || OU.isConsignUnit(u));", want: /(集采|本部)领导 · AI/,
    also: [{ file: 'cloudfunctions/ai/index.js', from: '  if (data.ledgerUnit(me)) {\n    try { base.consign', to: '  if (false) {\n    try { base.consign' }] },
  H3: { tag: 'AI 日报额度类放行改回只认非受限领导', file: 'cloudfunctions/ai/index.js',
    from: "|| (fundSee && FUND_OK.indexOf(k) >= 0)", to: "", want: /贸易分公司领导 · AI 日报/ },
  J: { tag: '待办张数不按接收人过滤（贸易分公司领导那份也算三家）', file: 'cloudfunctions/ai/index.js',
    from: "const selfPls = pls.filter(PSC.selfBook);",   // 问543-7：自营定义统一到 planscope.selfBook
    to: "const selfPls = pls;", want: /贸易分公司领导 · AI 日报文字的模型输入待审批张数/ },
  J2: { tag: '贸易分公司领导日报文字仍取全公司那份', file: 'cloudfunctions/ai/index.js',
    from: "if (unit && fundSee) ['digest',", to: "if (false && unit && fundSee) ['digest',", want: /贸易分公司领导 · AI 日报文字的模型输入待审批张数/ },
  // 2026-10-17 审核：3f3937f3（A21，用户 10-11 原令「额度运维看和改都放开」）日报运维那份照常带额度，G 改成反方向——运维那份输入删掉额度
  G: { tag: '每日批量运维那份输入删掉额度', file: 'cloudfunctions/ai/index.js',
    from: "  const noFund = o => Object.assign({}, o);",
    to: "  const noFund = o => { const x = Object.assign({}, o); delete x.预付额度; delete x.资金; return x; };", want: /运维.*模型输入/ }
};

if (!process.env.D850_CHILD) {
  let FAIL = 0;
  const run = mut => {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D850_CHILD: '1', D850_MUT: mut }), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    return { out: (r.stdout || '') + (r.stderr || ''), code: r.status };
  };
  const base = run('');
  process.stdout.write(base.out);
  if (base.code !== 0) FAIL++;
  console.log('\n══ 反证 ══');
  for (const k of Object.keys(MUTS)) {
    const r = run(k);
    const reds = r.out.split('\n').filter(l => /❌/.test(l));
    const miss = /RESULT miss/.test(r.out);
    const hit = reds.filter(l => MUTS[k].want.test(l));
    const good = !miss && hit.length > 0;
    console.log((good ? '  ✅ ' : '  ❌ ') + k + ' ' + MUTS[k].tag + '：' + (miss ? '没找到要改的那行' : reds.length + ' 格红（对得上的 ' + hit.length + '）'));
    if (!good) FAIL++;
  }
  console.log(FAIL ? '\n❌ d850 有 ' + FAIL + ' 处不对' : '\n✅ d850 全过');
  process.exit(FAIL ? 1 : 0);
}

// ── 子进程：反证时把源码拷一份（同目录 .d850- 前缀，退出即删）改一刀，再从拷贝加载 ──
const swapped = {};
if (MUT) {
  // 2026-11-22 问1298-12：反证可带 also（同一刀里再改别的文件）——寄存账领导日报早在 ai/index.js 被 ledgerUnit 早退挡住，单改 fundgate 看不出红，两道闸一起拆才测得到 fundgate 这一层
  const m = MUTS[MUT];
  for (const c of [{ file: m.file, from: m.from, to: m.to }].concat(m.also || [])) {
    const src = path.join(ROOT, c.file), s = fs.readFileSync(src, 'utf8');
    if (s.indexOf(c.from) < 0) { console.log('RESULT miss'); process.exit(0); }
    const dst = path.join(path.dirname(src), '.d850-' + path.basename(src));
    fs.writeFileSync(dst, s.replace(c.from, c.to));
    process.on('exit', () => { try { fs.unlinkSync(dst); } catch (e) {} });
    swapped[c.file] = path.relative(ROOT, dst);
    // fundgate 是被 assistant／index 相对 require 的小模块，不会走 rel()：把改过的拷贝顶进 require 缓存
    if (/fundgate\.js$/.test(c.file)) { require(dst); require.cache[require.resolve(src)] = require.cache[require.resolve(dst)]; }
  }
}
const rel = f => swapped[f] || f;

require('./clock_fixed');
const { load, S, as } = require('./load');
const api = load(rel('cloudfunctions/api/index.js'));
const ai = load(rel('cloudfunctions/ai/index.js'));
const asst = require(path.join(ROOT, rel('cloudfunctions/ai/assistant.js')));
const dataAI = require(path.join(ROOT, 'cloudfunctions/ai/data.js'));
const W = require(path.join(ROOT, rel('cloudfunctions/api/weeklyreport.js')));
const PT = require(path.join(ROOT, rel('miniprogram/utils/permtable.js')));
// 假模型：每次调用编号，回「OUT#n」，记下第 n 次的输入；qDaily 拿回的文字按编号反查输入
const llm = require(path.join(ROOT, 'cloudfunctions/ai/llm.js'));
const LLM_IN = [];
// H08/H06 起日报文字过核数、含数字的假模拟稿会被丢——编号改用字母（0→a … 9→j），回「OUT_」+字母
const enc = n => String(n).replace(/\d/g, d => '甲乙丙丁戊己庚辛壬癸'[d]), dec = t => Number(t.replace(/[甲乙丙丁戊己庚辛壬癸]/g, c => '甲乙丙丁戊己庚辛壬癸'.indexOf(c)));
llm._setModel(async p => { LLM_IN.push(String(p.messages[1].content)); return { text: '模拟稿' + enc(LLM_IN.length - 1), usage: { total_tokens: 1 } }; });
const FUND_IN = /预付额度|"资金"|"limit"|"used"|"left"|"pct"|"daysLeft"|fundLimit|fundBatches|1500000/;
const TXT = ['digest', 'weekInsight', 'monthInsight', 'scenarioNote'];

const CONSIGN0 = require(path.join(ROOT, 'cloudfunctions/ai/orgunits.js')).CONSIGN_UNITS;
const ROLES = [
  { k: 'top', name: '公司领导', role: 'boss', orgUnit: '公司领导', see: true, edit: true, ai: true },
  { k: 'trade', name: '贸易分公司领导', role: 'boss', orgUnit: '贸易分公司', see: true, edit: true, ai: true },
  { k: 'br', name: '分公司领导', role: 'boss', orgUnit: '电商分公司', see: false, edit: false, ai: false },
  { k: 'dep', name: '科室领导', role: 'boss', orgUnit: '财务资产部', see: false, edit: false, ai: false },
  { k: 'adm', name: '运维', role: 'admin', orgUnit: '', see: true, edit: true, ai: true },
  { k: 'sal', name: '业务经理', role: 'sales', orgUnit: '太原分公司', see: true, edit: false, ai: false, aiAsk: true },   // 问737 用户令「所有金额对业务经理全部开放」：业务经理问预付额度看得到（AI 只读）；看板、日报、周报、改额度仍不给
  { k: 'pur', name: '物采', role: 'purchase', orgUnit: '公司领导', see: false, edit: false, ai: false },
  { k: 'kp', name: '库管', role: 'keeper', orgUnit: '公司领导', see: false, edit: false, ai: false },
  { k: 'wx', name: '闻喜库', role: 'wenxi', orgUnit: '', see: false, edit: false, ai: false },
  // 2026-11-04 问499 审核裁：AI 端额度判据与 api fundSeeOk 同口径——没填单位的领导、集采／本部领导在 AI 端也拿不到额度（aiOnly：只验 AI 与周报几格）
  { k: 'e0', name: '没填单位的领导', role: 'boss', orgUnit: '', aiOnly: true, see: false, edit: false, ai: false },
  { k: 'cs', name: '集采领导', role: 'boss', orgUnit: CONSIGN0[0], aiOnly: true, see: false, edit: false, ai: false, aiAsk: true },
  { k: 'bb', name: '本部领导', role: 'boss', orgUnit: CONSIGN0[1], aiOnly: true, see: false, edit: false, ai: false, aiAsk: true },   // 2026-11-22 问1298-12：本部领导问额度答本部本账（问1297-06 A11 集采、本部领导同开；问1298-03 三家额度各按本账），日报资金环／周报额度仍 ai:false
  { k: 'gst', name: '客户', role: 'guest', orgUnit: '', see: false, edit: false, ai: false }
];
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = ROLES.map(r => Object.assign({ _id: 'u-' + r.k, _openid: 'o-' + r.k, name: r.name, role: r.role, status: 'active', phoneVerified: true },
    r.aiOnly ? { orgUnit: r.orgUnit } : r.orgUnit ? { orgUnit: r.orgUnit } : {}, r.role === 'guest' ? { company: '某客户公司', customerName: '某客户公司' } : {}));
  ['orders', 'plans', 'prices', 'requests', 'counters', 'oplogs', 'exports', 'uc_week_snap', 'ailogs', 'aichecks', 'aipredicts', 'aidocs', 'intents', 'fundlogs'].forEach(c => { S[c] = []; });
  S.prices = [{ _id: 'p1', date: '2026-09-01', spread: 0, items: [{ diameter: 16, category: '螺纹钢', mill: 4100, price: 4100 }], createTime: new Date() }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000, fundBatches: [{ id: 'FB1', date: '2026-09-01', amount: 1000000, note: '一批', byName: '甲' }, { id: 'FB2', date: '2026-09-10', amount: 500000, note: '二批', byName: '乙' }] }];
  S.config = [{ _id: 'subscribe' }];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  S.aidaily = [{ _id: today, day: today, status: 'done', aiOk: true, bands: [{ spec: 'Φ16', last: 4100, chg5: 0, trend: 'flat' }], bandNote: '行情', advices: [], market: '行情',
    fund: { limit: 1500000, used: 412345.67, left: 1087654.33, pct: 27.49, perDay: 12345.67, daysLeft: 88 }, oldest: [], alerts: [], todo: { total: 0 } }];
}
let FAIL = 0;
const cell = (r, exit, sees, want, note) => {
  const good = sees === want;
  console.log((good ? '  ✅ ' : '  ❌ ') + r.name + ' · ' + exit + '：' + (sees ? '看得到 / 改得了' : '没有') + (good ? '' : '（应' + (want ? '有' : '没有') + '）') + (note ? '  ' + note : ''));
  if (!good) FAIL++;
};
const FUNDNUM = /1500000|1000000|412345|1087654|"used"|"fb"|fundLimit/;
const callApi = async (r, action, d) => { seed(); as('o-' + r.k); return api.main(Object.assign({ action: action }, d || {})); };
// 被拒：额度闸（只有公司领导…）或更早的岗位闸（闻喜库仅可…、客户无权…、无权限）；过了闸后因参数不全失败（如「已按批次记账」）算过了闸
const DENY = /只有公司领导|无权|仅可查看|账号未启用/;
const writeOk = res => !!res && !(res.ok === false && DENY.test(String(res.msg || '')));

(async () => {
  console.log('\n【d850】额度收口矩阵（10 身份 × 全部额度出口）');
  for (const r of ROLES) {
    console.log('\n── ' + r.name + '（' + r.role + (r.orgUnit ? ' / ' + r.orgUnit : '') + '）');
    const me = S.users ? null : null;   // 占位，下面每格重新 seed
    if (!r.aiOnly) {
    // 1 getConfig
    const g = await callApi(r, 'getConfig');
    cell(r, 'getConfig 额度数 / 分批', !!(g && g.ok && g.data && (g.data.fundLimit !== undefined || (g.data.fundBatches || []).length || g.data.canSeeBatch === true)), r.see);
    // 2 qBoot.config
    const b = await callApi(r, 'qBoot', { start: '', end: '', today: today, _fv: 2 });
    const bc = b && b.ok && b.data ? b.data.config : null;
    cell(r, 'qBoot.config 额度数 / 分批', !!(bc && (bc.fundLimit !== undefined || (bc.fundBatches || []).length || bc.canSeeBatch === true)), r.see);
    // 3 qBoot.unitCost / unitCostInv 里的额度字段（只有分公司 / 科室领导有 unitCost；谁都不该带额度字段）
    const uc = b && b.ok && b.data ? [b.data.unitCost, b.data.unitCostInv].filter(Boolean) : [];
    cell(r, 'qBoot.unitCost 已用 / 分批 / 采购合计 / 直发金额', uc.some(u => 'used' in u || 'fb' in u || (u.board && ('buy' in u.board || 'directAll' in u.board || 'directOcc' in u.board))), false);
    // 4 qUnitCost（要分批也不给）
    const q = await callApi(r, 'qUnitCost', { fb: true, dates: [today] });
    cell(r, 'qUnitCost 已用 / 分批', !!(q && q.ok && q.data && ('used' in q.data || 'fb' in q.data)), false);
    // 5 qUnitWeek
    const w = await callApi(r, 'qUnitWeek');
    cell(r, 'qUnitWeek 已用', !!(w && w.ok && w.data && ('used' in w.data || 'fb' in w.data)), false);
    // 6～9 写：改额度、开意图、记一批、删一批
    const sw = await callApi(r, 'setFundLimit', { fundLimit: 1600000 });
    // 2026-10-11 用户定：运维看和改都放开——四个改额度入口按 r.edit 断言（运维不被权限 fail 挡）
    const oi = await callApi(r, 'openIntent', { kind: 'fund' });
    const ab = await callApi(r, 'addFundBatch', { date: today, amount: 1000 });
    const db = await callApi(r, 'delFundBatch', { id: 'FB2' });
    cell(r, 'setFundLimit 改额度', writeOk(sw), r.edit);
    cell(r, 'openIntent(fund) 开记款意图', writeOk(oi), r.edit);
    cell(r, 'addFundBatch 记一批', writeOk(ab), r.edit);
    cell(r, 'delFundBatch 删一批', writeOk(db), r.edit);
    }
    // 10 AI 日报资金环
    seed(); as('o-' + r.k); const d = await ai.main({ action: 'qDaily' });
    cell(r, 'AI 日报资金环', !!(d && d.ok && d.data && d.data.fund), r.ai);
    // 11 AI 助手问预付额度
    seed(); as('o-' + r.k);
    const meR = S.users.find(u => u._openid === 'o-' + r.k);
    const env = { asOf: () => '', orders: () => dataAI.orders(), ownOrders: () => dataAI.scopedOrders(meR), prices: () => dataAI.prices(), plans: () => dataAI.scopedPlans(meR) };
    let cr; try { cr = await asst.answer(meR, 'credit', {}, today, env); } catch (e) { cr = { refused: true, text: '抛 ' + e.message }; }
    cell(r, 'AI 助手问预付额度', !!(cr && !cr.refused && !/看不了|闻喜库账号不使用/.test(cr.text || '')), r.aiAsk !== undefined ? r.aiAsk : r.ai,   // 问678-续：aiAsk 只管问额度这一问（集采领导看得到集采本账）；日报资金环／周报额度／日报综述仍按 ai（集采不放）
     '「' + String((cr && cr.text) || '').slice(0, 24) + '」');
    if (r.k === 'cs') {   // 2026-11-07 问678-续：集采领导问预付额度看得到集采本账；点名山晋／本部必须拒；问全公司额度只答集采本账、不出别家数（正反两侧都验）
      const txt = String((cr && cr.text) || '');
      cell(r, '集采领导问额度只答集采本账（无别家数）', /集采/.test(txt) && (txt.match(/\d+(\.\d+)?/g) || []).every(x => Number(x) === 0), true, '「' + txt.slice(0, 30) + '」');
      for (const q of ['山晋的预付额度还有多少', '本部的预付额度还有多少']) {
        const e = await require('../cloudfunctions/ai/consign.js').early(q, meR);
        cell(r, '集采领导点名问「' + q + '」→ 拒', !!(e && e.id === 'C200-unit'), true, '「' + String((e && e.text) || '').slice(0, 24) + '」');
      }
    }
    // 12 独立经营周报额度三项（已封存快照；单位领导走本单位快照）
    const unit = r.role === 'boss' && !['公司领导', '贸易分公司', ''].includes(r.orgUnit);
    const snap = { ready: true, complete: true, scopeKey: unit ? 'unit:' + r.orgUnit : 'role:boss', snapshotStatus: 'sealed', revision: 1, calculationVersion: W.VERSION,
      period: { kind: 'lastWeek', current: W.periods({ kind: 'lastWeek' }, today).current, compare: W.periods({ kind: 'lastWeek' }, today).compare },
      summary: { quantityMilli: 10000, pendingMilli: 0, saleFen: 3322222, cogsFen: 3012345, fundingFen: 12345, grossFen: 309877 },
      specs: [], inventory: { quantityMilli: 10000, bookValueFen: 3123456, fundUsedFen: 5123456, fundLimitFen: 20000000, fundOccupancyPct: 25.6 },
      blocks: [], bottlenecks: [{ code: 'FUND_LIMIT_UNKNOWN', count: 1 }], managers: [], sourceHash: 'x' };
    const actor = Object.assign({ role: r.role, status: 'active' }, r.aiOnly ? { orgUnit: r.orgUnit } : r.orgUnit ? { orgUnit: r.orgUnit } : (r.role === 'boss' ? { orgUnit: '公司领导' } : {}));
    let wr; try { wr = await W.serve(actor, { period: { kind: 'lastWeek' } }, { today: today, readSnapshot: async () => JSON.parse(JSON.stringify(snap)), loadSources: async () => { throw Error('no_sources'); } }); } catch (e) { wr = { ok: false, msg: e.message }; }
    const inv = (wr && wr.inventory) || {};
    cell(r, '经营周报 额度已用 / 额度 / 占用率', !!(wr && wr.ready && ('fundUsedFen' in inv || 'fundLimitFen' in inv || 'fundOccupancyPct' in inv || (wr.bottlenecks || []).some(x => x && x.code === 'FUND_LIMIT_UNKNOWN'))), r.ai,
      wr && !wr.ready ? '（' + (wr.code || wr.msg || '无权') + '）' : '');
    // 12b AI 日报文字（综述、周 / 月研判、情景点评）：跑真每日批量，按拿回的文字反查模型输入
    seed(); S.aidaily = []; LLM_IN.length = 0;
    // 2026-11-04 问499 Fable 复查：待办张数按接收人范围——自营 1 张、集采 2 张、本部 4 张待审批；全公司档七张，贸易分公司领导只能一张
    const PLN = (id, o) => Object.assign({ _id: id, schemeCode: 'JH-' + id, status: 'pending', customerName: 'FAKE_客户', createTime: new Date(), rows: [{ spec: 'Φ25', grade: 'HRB400E', pieces: 10, weight: 20, quotePrice: 3300 }], totalWeight: 20, rev: 1, byRole: 'sales', _openid: 'FAKE_sales' }, o);
    S.plans = [PLN('PS1', {}), PLN('PC1', { stockOwner: '集采分公司' }), PLN('PC2', { stockOwner: '集采分公司' })].concat([1, 2, 3, 4].map(i => PLN('PB' + i, { stockOwner: '物资贸易总部' })));
    await ai._t.dailyJob(true);
    as('o-' + r.k); const dd = await ai.main({ action: 'qDaily' });
    const got = TXT.filter(k => dd && dd.ok && dd.data && typeof dd.data[k] === 'string' && dd.data[k]);
    const ins = got.map(k => { const m = /^模拟稿([甲乙丙丁戊己庚辛壬癸]+)$/.exec(dd.data[k]); return m ? LLM_IN[dec(m[1])] : '（不是模型模拟稿：' + dd.data[k].slice(0, 20) + '）'; });
    const wantTxt = r.ai || r.role === 'admin';   // 运维照样有这四段文字
    cell(r, 'AI 日报综述 / 周月研判 / 情景点评', got.length === TXT.length, wantTxt, '（拿到 ' + got.join('、') + '）');
    if (['top', 'trade', 'adm'].indexOf(r.k) >= 0) {
      const wantN = r.k === 'trade' ? 1 : 7;
      const ns = ins.map(x => { const m = /"待审批":(\d+)/.exec(x); return m ? Number(m[1]) : null; }).filter(n => n !== null);
      cell(r, 'AI 日报文字的模型输入待审批张数只含本人范围', ns.length > 0 && ns.every(n => n === wantN), true, '（拿到 ' + ns.join('、') + '，应 ' + wantN + '）');
    }
    // 2026-10-17 审核：3f3937f3（A21）起运维那份也带额度，同 ai 列
    cell(r, 'AI 日报文字的模型输入带额度', ins.some(x => FUND_IN.test(x)), r.ai, got.length ? '' : '（没拿到文字）');
    // 13 前端「我的」预付额度入口（mine canFund = (boss 或 admin) && permtable.fundSeeOk(me)；2026-10-11 用户定：运维看和改都放开）
    if (!r.aiOnly) cell(r, '前端「我的」预付额度入口', ((r.role === 'boss' || r.role === 'admin') && PT.fundSeeOk(Object.assign({ role: r.role }, r.orgUnit ? { orgUnit: r.orgUnit } : {}))) || (r.role === 'sales' && PT.fundViewOk(Object.assign({ role: r.role }, r.orgUnit ? { orgUnit: r.orgUnit } : {}))), r.see);   // 问736：业务经理只读入口（我的页格数不动，收在更多工具）
  }
  // 14 前端额度页：领导视角进页，拿真服务端回的 getConfig 定显不显（单位领导被服务端拒 → 无权限）
  console.log('\n── 前端额度页（climit，领导视角）');
  const { mkPage } = require('./mpload');
  for (const r of ROLES.filter(x => !x.aiOnly)) {
    globalThis.wx._store = {}; globalThis.wx.setStorageSync('user_role', r.role);
    const call = async (a, dd) => { seed(); as('o-' + r.k); const x = await api.main(Object.assign({ action: a }, dd || {})); if (!x || x.ok === false) throw new Error((x && x.msg) || 'fail'); return x.data; };
    // 2026-10-11 用户定：运维看和改都放开；canEdit 由 fetchMe（action me）→ permtable.fundEditOk 决定，这里让 me 也走真服务端
    globalThis.wx.cloud.callFunction = async o => { seed(); as('o-' + r.k); return { result: await api.main(Object.assign({}, o.data)) }; };
    const cl = mkPage('pages/climit/index.js', { call: call, alert() {}, modal() {} });
    try { cl.onLoad({}); } catch (e) {}
    for (let i = 0; i < 40 && !cl.data.error && !cl.data.usedText && !cl.data.limitText; i++) await new Promise(z => setTimeout(z, 25));
    const seen = cl.data.error !== '无权限' && !!(cl.data.limitText || cl.data.usedText || (cl.data.batches || []).length);
    cell(r, '前端额度页', seen, r.see, '（error「' + (cl.data.error || '') + '」）');
    // 2026-10-11 用户定：运维看和改都放开——看得到的人 canEdit 都为 true（公司领导、贸易分公司领导、运维），走真 me
    for (let i = 0; i < 40 && seen && r.edit && cl.data.canEdit !== true; i++) await new Promise(z => setTimeout(z, 25));
    cell(r, '前端额度页可改（canEdit）', cl.data.canEdit === true, r.edit);
    // 2026-10-11 用户定：运维看和改都放开；页面实际 require 的是真 permtable，反证走拷贝的 PT，所以判据也单独断言一格
    cell(r, '前端额度页可改判据（permtable.fundEditOk）', PT.fundEditOk(Object.assign({ role: r.role }, r.orgUnit ? { orgUnit: r.orgUnit } : {})), r.edit);
  }
  console.log(FAIL ? '\n❌ 有 ' + FAIL + ' 格不对' : '\n✅ 矩阵全过');
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.log('崩了：', e); process.exit(2); });
