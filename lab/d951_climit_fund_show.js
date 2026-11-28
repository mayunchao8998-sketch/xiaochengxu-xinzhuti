// d951 · 2026-10-04 A27 续（21 号规格 §1 凭证号、§2、§3；审核续派 1～3）
// ① 服务端：更正（reverse）填了凭证号就存 refNo，不填不存；
// ② 服务端用户可见报错（FUND_HOLD_MSG、actAddFundBatch 的 fail）不出「重分类」「冲回」「冲销填负数」，调批次叫法对齐前端；
// ③ 额度页：批次数格 共｜已用｜第三格（更正／退款／调入／调出／调整，无调整不出）；流水用前端叫法、原批胶囊、凭证、调批次一对相连（从在上）；
//    待核、超额退款琥珀行（为 0 不出）；「已预付」＝total（不含待核），可用按 total
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { mkPage } = require('./mpload');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram');
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const flush = () => new Promise(res => setTimeout(res, 60));
const rid = () => 'r' + require('crypto').randomBytes(16).toString('hex');
const P = (id, date, amount) => ({ id, date, amount, note: '', byName: '人bt', at: new Date('2026-10-01T00:00:00Z') });
(async () => {
  console.log('\n【d951】额度页三类记录显示、待核 · 服务端凭证号与报错叫法');

  // ① 服务端：更正凭证号落库
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('bt', 'boss', { orgUnit: '公司领导' })];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 2000000, fundBatches: [P('FB_FAKE_1', '2026-09-01', 1000000), P('FB_FAKE_2', '2026-09-15', 1000000)] }];
  ['orders', 'plans', 'oplogs', 'reqResults', 'counters', 'requests', 'bizIntents'].forEach(c => { S[c] = []; });
  const go = ev => { as('o-bt'); return api.main(Object.assign({ reqId: rid() }, ev)); };
  const CFG = () => S.millstock[0];
  const msgs = [];
  let r = await go({ action: 'addFundBatch', kind: 'reverse', date: '2026-10-03', amount: -10000, of: 'FB_FAKE_1', reason: 'FAKE_录错', refNo: 'FAKE_PZ1' });
  let last = CFG().fundBatches[CFG().fundBatches.length - 1];
  ok(r.ok && last.kind === 'reverse' && last.refNo === 'FAKE_PZ1', '★ 1-1 更正填了凭证号 → 落库 refNo（' + (r.ok ? last.refNo : r.msg) + '）');
  r = await go({ action: 'addFundBatch', kind: 'reverse', date: '2026-10-03', amount: -10000, of: 'FB_FAKE_1', reason: 'FAKE_录错' });
  last = CFG().fundBatches[CFG().fundBatches.length - 1];
  ok(r.ok && last.kind === 'reverse' && last.refNo === undefined, '1-2 更正没填凭证号 → 不存 refNo、照记（选填）');
  r = await go({ action: 'addFundBatch', kind: 'reverse', date: '2026-10-03', amount: -10000, reason: 'FAKE_录错', refNo: 'FAKE_PZ2' });
  ok(!r.ok && r.msg === '没选原批', '1-3 原有校验不动：更正没原批照拒（' + r.msg + '）');
  const F = require(path.join(ROOT, 'cloudfunctions/api/fundbatch.js'));
  ok(F.classifyFund(CFG().fundBatches).pending.length === 0, '1-4 classifyFund 口径不动：带凭证号的更正不进待核');

  // ② 服务端报错叫法
  r = await go({ action: 'addFundBatch', kind: 'reclass', date: '2026-10-03', amount: 10000, from: 'FB_FAKE_1', to: 'FB_FAKE_1', reason: 'x' }); msgs.push(r.msg);
  ok(!r.ok && r.msg === '调批次没选两批', '★ 2-1 调批次两批同一批 → 「调批次没选两批」（' + r.msg + '）');
  r = await go({ action: 'addFundBatch', kind: 'reclass', date: '2026-10-03', amount: 5000000, from: 'FB_FAKE_1', to: 'FB_FAKE_2', reason: 'x' }); msgs.push(r.msg);
  ok(!r.ok && r.msg === '调批次两批对不上', '★ 2-2 调批次挪超原批 → 「调批次两批对不上」（' + r.msg + '）');
  r = await go({ action: 'addFundBatch', kind: 'pay', date: '2026-10-03', amount: 0 }); msgs.push(r.msg);
  ok(!r.ok && r.msg === '金额要填一个不为 0 的数', '2-3 金额 0 → 「金额要填一个不为 0 的数」（不出「冲销填负数」）');
  const src = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8');
  const hm = src.match(/const FUND_HOLD_MSG = \{([\s\S]*?)\};/)[1];
  const vals = (hm.match(/:\s*'[^']*'/g) || []).map(x => x.replace(/^:\s*'|'$/g, ''));
  const body = src.slice(src.indexOf('async function actAddFundBatch('), src.indexOf('async function actDelFundBatch('));
  const fails = (body.replace(/\/\/[^\n]*/g, '').match(/fail\('[^']*'/g) || []).map(x => x.slice(6, -1));
  const badW = vals.concat(fails, msgs).filter(m => /重分类|冲回|冲销填负数/.test(m));
  ok(vals.length >= 8 && fails.length >= 10 && badW.length === 0, '★ 2-4 FUND_HOLD_MSG ' + vals.length + ' 条、actAddFundBatch fail ' + fails.length + ' 条都不出「重分类」「冲回」「冲销填负数」' + (badW.length ? '：' + badW.join('｜') : ''));

  const K = F.FUND_KINDS, ol = (S.oplogs || []).map(o => JSON.stringify(o)).join('\n');
  ok(K.reverse === '更正' && K.refund === '退款' && K.reclass === '调批次' && /更正 -10000/.test(ol) && !/录错冲回|重分类|录错作废|退款退回|挪批次/.test(ol),
    '★ 2-5 存值显示叫法用户定方案一：更正、退款、调批次；操作记录也这么记（' + [K.reverse, K.refund, K.reclass].join('、') + '）');

  // ③ 额度页
  global.wx.setStorageSync('user_role', 'boss');
  const open = async (raw, fl) => {
    const pg = mkPage('pages/climit/index.js', {
      call: async a => (a === 'getConfig' ? { fundLimit: fl, fundBatches: raw, canSeeBatch: true, byBatch: true } : a === 'me' ? S.users[0] : {}),
      loadPriced: async () => ({ orders: [], prices: [] }), modal() {}, alert() {} });
    pg.onLoad({}); await flush(); await flush();
    return pg;
  };
  const A = [P('FB_A1', '2026-09-01', 1000000), P('FB_A2', '2026-09-15', 600000), P('FB_A3', '2026-10-02', 400000),
    { id: 'FB_AR', date: '2026-10-03', amount: -50000, kind: 'reverse', of: 'FB_A1', reason: 'FAKE_录错', refNo: 'FAKE_PZ1' },
    { id: 'FB_AT', date: '2026-10-03', amount: -30000, kind: 'refund', reason: 'FAKE_退回', refNo: 'FAKE_TK1' },
    { id: 'FB_AM', date: '2026-10-03', amount: -40000, kind: 'reclass', of: 'FB_A2', pairId: 'FB_AM', reason: 'FAKE_挪' },
    { id: 'FB_AMb', date: '2026-10-03', amount: 40000, kind: 'reclass', of: 'FB_A3', pairId: 'FB_AM', reason: 'FAKE_挪' },
    { id: 'FB_AP', date: '2026-10-03', amount: -12000, note: '' }];
  const flA = A.reduce((a, b) => a + b.amount, 0);
  const pg = await open(A, flA);
  const b = pg.data.batches, by = id => b.filter(x => x.id === id)[0] || {};
  ok(by('FB_A1').totWan === '100.000' && by('FB_A1').adjK === '调整' && by('FB_A1').adjWan === '−8.000' && by('FB_A1').adjUp === false,
    '★ 3-1 第 1 批同时有更正、退款 → 第三格「调整」−8.000（' + [by('FB_A1').totWan, by('FB_A1').adjK, by('FB_A1').adjWan].join(' ') + '）');
  ok(by('FB_A2').adjK === '调出' && by('FB_A2').adjWan === '−4.000' && by('FB_A3').adjK === '调入' && by('FB_A3').adjWan === '+4.000' && by('FB_A3').adjUp === true,
    '★ 3-2 调批次：从的那批「调出」−4.000、到的那批「调入」+4.000');
  ok(by('FB_A3').remainWan === '44.000' && by('FB_A3').totWan === '40.000', '3-3 共＝原打款数，右上剩余已含调整（第 3 批 共 40、剩 44）');
  const lg = pg.data.ledger;
  ok(lg.every(e => !/录错冲回|重分类|冲回|录错作废|退款退回|挪批次/.test(e.label)), '★ 3-4 流水不出内部叫法（' + lg.map(e => e.label).join('、') + '）');
  const lr = lg.filter(e => e.label === '更正')[0] || {}, lt = lg.filter(e => e.label === '退款')[0] || {};
  ok(lr.cap === '第 1 批' && lr.ref === '凭证 FAKE_PZ1' && lt.ref === '退款凭证 FAKE_TK1', '★ 3-5 更正带原批胶囊「第 1 批」和凭证，退款带退款凭证（' + [lr.cap, lr.ref, lt.ref].join(' / ') + '）');
  const i1 = lg.findIndex(e => e.pk === 1);
  ok(i1 >= 0 && lg[i1].label === '调批次' && !lg[i1].add && lg[i1].cap === '第 2 批' && lg[i1 + 1].pk === 2 && lg[i1 + 1].add && lg[i1 + 1].cap === '第 3 批',
    '★ 3-6 调批次占两行相连：上行从（−、第 2 批），下行到（＋、第 3 批）');
  ok(pg.data.pendWan === '1.200' && pg.data.rOverWan === '', '★ 3-7 有没分类的负数 → 待核琥珀行照定稿图正数 ' + pg.data.pendWan + ' 万元；没超额退款不出那一行');
  const am = id => (lg.filter(e => e.label === id)[0] || {}).amountText;
  ok(am('更正') === '−5.000' && am('退款') === '−3.000' && lg[i1].amountText === '−4.000' && lg[i1 + 1].amountText === '+4.000' && am('预付打款') === '+40.000',
    '★ 3-12 流水金额照定稿图用万元（更正 ' + am('更正') + '、退款 ' + am('退款') + '、调批次 ' + lg[i1].amountText + '／' + lg[i1 + 1].amountText + '）');
  const wl = fs.readFileSync(path.join(MP, 'pages/climit/index.wxml'), 'utf8');
  ok(/\{\{item\.amountText\}\}<\/view>/.test(wl) && !/\{\{item\.amountText\}\}<text class="hu">万元/.test(wl) && /额度流水<text class="hu m">万元<\/text>/.test(wl) && !/余 ¥|afterText|beforeText/.test(wl) && lg.every(e => e.afterText === undefined),
    '3-13 流水行金额不再逐行带「万元」（问146：单位在「额度流水」标题右侧说一次），图上没有的余额行去掉');
  ok(pg.data.totalWan === '192.000' && pg.data.availWan === '192.000', '★ 3-8 「已预付」＝total 192.000（不含待核；表头额度 ' + (flA / 10000).toFixed(3) + '），可用按 total（' + pg.data.totalWan + ' / ' + pg.data.availWan + '）');
  // 只有更正的一批：第三格就叫「更正」；没调整的批不出第三格
  const pg2 = await open([P('FB_B1', '2026-09-01', 1000000), P('FB_B2', '2026-09-02', 500000),
    { id: 'FB_BR', date: '2026-10-03', amount: -50000, kind: 'reverse', of: 'FB_B1', reason: 'x' }], 1450000);
  ok(pg2.data.batches[0].adjK === '更正' && pg2.data.batches[0].adjWan === '−5.000' && pg2.data.batches[1].adjK === '' && pg2.data.pendWan === '' && pg2.data.totalWan === '145.000',
    '3-9 只更正 → 第三格「更正」−5.000；没调整的批第三格不出；没待核不出琥珀行');
  // 超额退款
  const pg3 = await open([P('FB_C1', '2026-09-01', 100000), { id: 'FB_CT', date: '2026-10-03', amount: -150000, kind: 'refund', reason: 'x', refNo: 'FAKE_TK2' }], -50000);
  ok(pg3.data.rOverWan === '5.000' && pg3.data.batches[0].adjK === '退款', '★ 3-10 退款超过各批 → 超额退款琥珀行 ' + pg3.data.rOverWan + ' 万元；该批第三格「退款」');
  const w = fs.readFileSync(path.join(MP, 'pages/climit/index.wxml'), 'utf8');
  ok(/class="hpend" wx:if="\{\{pendWan\}\}"><view class="hdot"><\/view>冲销未归类/.test(w) && !/待核/.test(w.replace(/<!--[\s\S]*?-->/g, '')) && /class="hpend" wx:if="\{\{rOverWan\}\}"><view class="hdot e"><\/view>超额退款/.test(w)
    && /wx:if="\{\{item\.adjK\}\}"/.test(w) && /class="bcap" wx:if="\{\{item\.cap\}\}"/.test(w) && /pk' \+ item\.pk/.test(w),
    '3-11 页面挂点：冲销未归类（旧：待核；问1166）、超额退款两行按值出；第三格、批次胶囊、配对连线都挂上；页面再出现「待核」即红');
  console.log(bad ? '❌ d951 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d951 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
