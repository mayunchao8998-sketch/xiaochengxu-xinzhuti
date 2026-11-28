// -*- coding: utf-8 -*-
// d8100（问1196-03＋问1228-01）：日报周分析、月分析改 Claude 离线写好、运行时读；混元不再写这几段。
//   备料（dailyBriefPrep）和写入（dailyBriefWrite）只认无 OPENID 的后台调用；稿按「账＋受众＋数」写入时核、读时再核；回落链 Claude 稿 → Muse 稿 → 程序句，不回落混元。
// 样本：同 d5917（自营 10 吨、内部公司货主 5 吨、集采 100 吨；三家各一张待审批计划）；贸易分公司领导看自营账（unit），公司领导看全公司（boss），运维（adm），杨晓锋（ap），集采单位的人（不给稿）。
// 反证（D8100_MUT=…，不带时自起子进程各自必须红）：
//   1 读稿不分受众（恒按 boss 取）——跨账串稿；2 核数摘掉（写入和读都放行任何数）；3 读时不采稿（恒回落程序句）；4 后台入口放行带 OPENID 的调用；
//   5 unit 的账键改 main（跨账写入放行）；6 回落链先 Muse 后 Claude（顺序错）。
'use strict';
const path = require('path'), cp = require('child_process');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const ROOT = path.join(__dirname, '..');
const MUT = String(process.env.D8100_MUT || '');
require('./clock_fixed');
const { load, S, as } = require('./load');
const MUTS = {
  '1': { from: 'const aud = DBF.audOf(me.role, unit && fundSee ? unit : \'\', apLim);', to: "const aud = 'boss';" },
  '2': { from: 'unverified: asst.unverifiedNumbers,', to: 'unverified: () => [],' },
  '3': { from: '      if (g) base[f] = g.text;', to: '      if (false) base[f] = g.text;' },
  '4': { from: "if (cloud.getWXContext().OPENID || typeof e._itk === 'string') return fail('只供后台调用', { code: 'deny' });", to: '' },
  // 问1298-08：briefInputsOf 那句 selfOsU（任何货主并入自营）撤成原样——内部公司货主在库 5 吨不去货主，备料和 dailyJob 的 briefIn 对不上
  '7': { from: "const selfOsU = selfOs.map(o => (o && o.stockOwner) ? Object.assign({}, o, { stockOwner: '' }) : o);", to: 'const selfOsU = selfOs;' }
};
const ai = load('cloudfunctions/ai/index.js', MUT && MUTS[MUT] ? { replace: [MUTS[MUT]] } : undefined);
const DBF = require(path.join(ROOT, 'cloudfunctions/ai/dailybrief.js'));
if (MUT === '5') DBF.AUDS.unit.book = 'main';
if (MUT === '6') { const orig = DBF.pick; DBF.pick = async (deps, day, aud, kind) => { const g = await orig({ get: async id => (/_claude$/.test(id) ? null : deps.get(id)), unverified: deps.unverified }, day, aud, kind); return g || orig(deps, day, aud, kind); }; }
const llm = require(path.join(ROOT, 'cloudfunctions/ai/llm.js'));
const IC = require(path.join(ROOT, 'cloudfunctions/ai/orgunits.js')).INTERNAL_COMPANY;
let HUN = 0;
llm._setModel(async p => { HUN++; return { text: 'HUNYUAN_OUT', usage: { total_tokens: 1 } }; });
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const JC = '集采分公司', SPEC = 'Φ16×12000';
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const yday = new Date(Date.now() + 8 * 3600000 - 86400000).toISOString().slice(0, 10);
const U = [
  { _id: 'u-top', _openid: 'o-top', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'u-adm', _openid: 'o-adm', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'u-trade', _openid: 'o-trade', name: '贸易分公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 'u-yx', _openid: 'o-yx', name: '杨晓锋', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司', bookAll: true, planUnits: ['贸易分公司', '物资贸易总部'] },
  { _id: 'u-jc', _openid: 'o-jc', name: '集采领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: JC }];
const IN = (id, w, x) => Object.assign({ _id: id, code: id, mode: 'in', date: '2026-09-01', voided: false, verified: true, totalWeight: w, orgUnit: '贸易分公司', items: [{ spec: SPEC, weight: w, price: 3900, pieces: 1 }] }, x || {});
const OUT = (id, x) => Object.assign({ _id: id, code: 'CK-' + id, mode: 'out', wxStatus: 'done', date: '2026-09-10', voided: false, party: 'FAKE_客户', orgUnit: '贸易分公司', totalWeight: 1, items: [{ spec: SPEC, weight: 1, price: 4000, pieces: 1 }], saleSettleStatus: 'settled', saleInvoiceStatus: 'none' }, x || {});
const PLN = (id, o) => Object.assign({ _id: id, schemeCode: 'JH-' + id, status: 'pending', customerName: 'FAKE_客户', createTime: new Date(), rows: [{ spec: 'Φ16', grade: 'HRB400E', pieces: 1, weight: 1 }] }, o || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = JSON.parse(JSON.stringify(U));
  ['requests', 'counters', 'oplogs', 'exports', 'uc_week_snap', 'ailogs', 'aichecks', 'aipredicts', 'aidocs', 'intents', 'fundlogs', 'ai_daily_briefs'].forEach(c => { S[c] = []; });
  S.orders = [IN('IS', 10), IN('II', 5, { stockOwner: IC }), IN('IJ', 100, { stockOwner: JC, orgUnit: JC }), OUT('XS'), OUT('XI', { stockOwner: IC }), OUT('XJ', { stockOwner: JC, orgUnit: JC })];
  S.plans = [PLN('PS'), PLN('PI', { stockOwner: IC }), PLN('PJ', { stockOwner: JC })];
  S.prices = [{ _id: 'p1', date: '2026-09-01', spread: 0, items: [{ diameter: 16, category: '螺纹钢', mill: 4100, price: 4100 }], createTime: new Date() }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000, fundBatches: [] }];
  S.config = [{ _id: 'subscribe' }];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  S.aidaily = [];
}
const back = async (e) => { as(''); return ai.main(e); };
const read = async (oid) => { as(oid); const r = await ai.main({ action: 'qDaily' }); return (r && r.data) || {}; };
const docs = () => (S.ai_daily_briefs || []);
const toks = j => new Set((String(j).match(/\d+(?:\.\d+)?/g) || []).map(x => String(Number(x))));
(async () => {
  console.log('\n【d8100】问1196-03 日报周分析、月分析改 Claude 写' + (MUT ? '（反证 M' + MUT + '）' : ''));
  seed(); HUN = 0;
  await ai._t.dailyJob(true);
  const rec = JSON.parse(JSON.stringify(S.aidaily[0] || {}));
  // ① 夜批不再调混元写这几段；备料和夜批用的输入同一份
  ok(rec.briefIn && ['boss', 'adm', 'unit', 'ap'].every(a => rec.briefIn[a] && rec.briefIn[a].week && rec.briefIn[a].month), '夜批记录带 briefIn 四种受众×周月');
  const calc = await ai._t.briefInputsOf(rec.day);
  ok(['boss', 'adm', 'unit', 'ap'].every(a => ['week', 'month'].every(k => JSON.stringify(calc[a][k]) === JSON.stringify(rec.briefIn[a][k]))), '备料算法与夜批输入逐键一致（改一边忘一边会红）');
  // ② 入口：带 OPENID 的拒；无 OPENID 的认
  as('o-top'); const d1 = await ai.main({ action: 'dailyBriefPrep' }); const d2 = await ai.main({ action: 'dailyBriefWrite', day: today, items: [] });
  ok(d1 && d1.ok === false && d2 && d2.ok === false, '带 OPENID 的人调备料／写入都被拒（后台专用）');
  const pr = await back({ action: 'dailyBriefPrep' });
  const P = (pr && pr.data && pr.data.稿子) || [];
  ok(pr && pr.ok && P.length === 8, '后台备料给 4 种受众×周月共 8 份');
  const pick = (a, k) => P.find(x => x.aud === a && x.kind === k) || {};
  ok(pick('unit', 'week').book === 'self' && pick('boss', 'week').book === 'main' && pick('adm', 'week').book === 'main' && pick('ap', 'week').book === 'main', '账键：unit＝self，其余 main');
  // ③ 没稿：读到程序句，混元一次不调
  const H0 = HUN;
  const t0 = await read('o-trade'), b0 = await read('o-top');
  ok(t0.weekInsight === pick('unit', 'week').程序句 && b0.monthInsight === pick('boss', 'month').程序句 && /^本周销售额/.test(t0.weekInsight), '没有稿：读到程序模板句（不是模型写的）');
  ok(HUN === H0, '没有稿也不回落混元（混元调用数不变）');
  // ④ 好稿四种受众×周月全写，各人读各人的
  const mk = (a, k) => ({ aud: a, book: pick(a, k).book, kind: k, text: '总体平稳【Claude稿·' + a + '·' + k + '】' + pick(a, k).程序句 });
  const all = []; ['boss', 'adm', 'unit', 'ap'].forEach(a => ['week', 'month'].forEach(k => all.push(mk(a, k))));
  const w1 = await back({ action: 'dailyBriefWrite', day: today, by: 'claude', items: all.slice(0, 8) });
  ok(w1 && w1.ok && w1.data.written.length === 8 && docs().length === 8, '好稿 8 份全部写入（ai_daily_briefs 8 条）：' + JSON.stringify(w1 && (w1.error || w1.msg || '')));
  const [rb, ra, ru, ry, rj] = [await read('o-top'), await read('o-adm'), await read('o-trade'), await read('o-yx'), await read('o-jc')];
  ok(/Claude稿·boss·week/.test(rb.weekInsight) && /Claude稿·boss·month/.test(rb.monthInsight), '公司领导读到 boss 稿');
  ok(/Claude稿·adm·week/.test(ra.weekInsight) && /Claude稿·adm·month/.test(ra.monthInsight), '运维读到 adm 稿');
  ok(/Claude稿·unit·week/.test(ru.weekInsight) && /Claude稿·unit·month/.test(ru.monthInsight), '贸易分公司领导读到 unit 稿（自营账）');
  ok(/Claude稿·ap·week/.test(ry.weekInsight) && /Claude稿·ap·month/.test(ry.monthInsight), '杨晓锋读到 ap 稿');
  ok(!JSON.stringify(rj).includes('Claude稿'), '集采单位的人不给稿（走寄存账要点）');
  ok(!/Claude稿·(boss|adm|ap)/.test(JSON.stringify(ru)) && !/Claude稿·(unit|adm|ap)/.test(JSON.stringify(rb)), '各人读不到别的受众的稿（跨账不串）');
  // ⑤ 跨账串稿：unit 的稿写进 boss 的数；用只在全公司账有、自营账没有的数
  const tu = toks(JSON.stringify(pick('unit', 'week').事实)), tb = [...toks(JSON.stringify(pick('boss', 'week').事实))].filter(x => !tu.has(x) && x.length >= 1);
  ok(tb.length > 0, '样本里有「全公司账有、自营账没有」的数可做串账探针（' + tb.slice(0, 4).join('、') + '）');
  const leak = tb[0];
  const wl = await back({ action: 'dailyBriefWrite', day: today, by: 'claude', items: [{ aud: 'unit', book: 'self', kind: 'week', text: '总体平稳，本周出库 ' + Number(leak).toFixed(3) + ' 吨。' }] });
  ok(wl && wl.ok === false && (wl.code === 'vet' || /vet/.test(JSON.stringify(wl))), '跨账：unit 稿里写了全公司账才有的数（' + leak + '），整次退回');
  const wb2 = await back({ action: 'dailyBriefWrite', day: today, by: 'claude', items: [{ aud: 'unit', book: 'main', kind: 'week', text: '总体平稳' + pick('unit', 'week').程序句 }] });
  ok(wb2 && wb2.ok === false, '跨账：受众 unit 却写 book:main，退回');
  // ⑥ 备料外的数
  const wn = await back({ action: 'dailyBriefWrite', day: today, by: 'claude', items: [{ aud: 'boss', book: 'main', kind: 'week', text: '总体平稳，本周销售额 999.000 万元。' }] });
  ok(wn && wn.ok === false, '备料外的数（999.000 万元）整次退回');
  const rt = await back({ action: 'dailyBriefWrite', day: today, by: 'claude', retry: true, items: [{ aud: 'boss', book: 'main', kind: 'week', text: '总体平稳【重写版】' + pick('boss', 'week').程序句 }, { aud: 'unit', book: 'self', kind: 'month', text: '总体平稳，本月销售额 999.000 万元。' }] });
  ok(rt && rt.ok && rt.data.written.length === 1 && rt.data.dropped && rt.data.dropped.length === 1, 'retry:true：不过的丢掉、其余照存');
  const b1 = await read('o-top'), u1 = await read('o-trade');
  ok(/重写版/.test(b1.weekInsight) && /Claude稿·unit·month/.test(u1.monthInsight) && !/999/.test(u1.monthInsight), '丢掉的那份没落库，原稿保留');
  // ⑦ 其他写入闸：非当天、by 错、条数
  ok((await back({ action: 'dailyBriefWrite', day: yday, items: [all[0]] })).ok === false, '不写非当天的稿');
  ok((await back({ action: 'dailyBriefWrite', day: today, by: 'hunyuan', items: [all[0]] })).ok === false, 'by 只许 claude／muse（不许混元署名）');
  // ⑧ 存稿被篡改：读时再核
  const idB = DBF.idOf(today, 'boss', 'week', 'claude');
  const row = () => S.ai_daily_briefs.find(x => x._id === idB);
  const save = JSON.parse(JSON.stringify(row()));
  const reset = () => { const i = S.ai_daily_briefs.findIndex(x => x._id === idB); S.ai_daily_briefs[i] = JSON.parse(JSON.stringify(save)); };
  row().aud = 'unit'; let r8 = await read('o-top');
  ok(r8.weekInsight === pick('boss', 'week').程序句, '稿的受众键被改（boss→unit）：读时丢掉，回落程序句'); reset();
  row().book = 'self'; r8 = await read('o-top');
  ok(r8.weekInsight === pick('boss', 'week').程序句, '稿的账键被改：读时丢掉'); reset();
  row().text = '总体平稳，本周销售额 999.000 万元。'; r8 = await read('o-top');
  ok(r8.weekInsight === pick('boss', 'week').程序句, '稿里被塞进备料外的数：读时丢掉'); reset();
  row().day = yday; r8 = await read('o-top');
  ok(r8.weekInsight === pick('boss', 'week').程序句, '昨天的稿不当今天用'); reset();
  // ⑨ 回落链：Muse 在 Claude 缺位时顶上；两者都在 Claude 优先
  S.ai_daily_briefs = S.ai_daily_briefs.filter(x => x._id !== idB);
  const wm = await back({ action: 'dailyBriefWrite', day: today, by: 'muse', items: [{ aud: 'boss', book: 'main', kind: 'week', text: '总体平稳【Muse稿】' + pick('boss', 'week').程序句 }] });
  ok(wm && wm.ok, 'Muse 稿走同一写入口');
  ok(/Muse稿/.test((await read('o-top')).weekInsight), 'Claude 稿缺位：Muse 稿顶上');
  await back({ action: 'dailyBriefWrite', day: today, by: 'claude', items: [mk('boss', 'week')] });
  ok(/Claude稿·boss·week/.test((await read('o-top')).weekInsight), '两者都在：Claude 稿优先');
  // ⑩ 全程混元零调用（周／月段）；冻结前后读取不碰混元
  ok(HUN === H0, '全程周分析、月分析 0 次调混元（含写入、读取）');
  if (!MUT) {
    console.log('══ 反证 ══');
    for (const m of Object.keys(MUTS).concat(['5', '6']).filter((x, i, a) => a.indexOf(x) === i)) {
      const x = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D8100_MUT: m }), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
      const out = (x.stdout || '') + (x.stderr || '');
      const reds = (x.stdout || '').split('\n').filter(l => /❌/.test(l));
      ok(!/找不到原文/.test(out) && reds.length > 0, '反证 M' + m + '：' + reds.length + ' 格红');
    }
  }
  console.log('结果：' + (bad ? '❌ ' + bad + ' / ' + n + ' 项不对' : '✅ 全部通过（共 ' + n + ' 项）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 演练崩了：' + (e && e.stack || e)); process.exit(1); });
