'use strict';
// d754 · 2026-10-04 客户预付台账：读失败一律「未知」（state:'unknown'、三个数和流水都是 null），不当 0、不当没台账；
// 集合没建 / 本公司一笔没有＝state:'none'（页面画「—」）；数据对不上（小数分、释放多于占用、冲回找不到原笔、混进别家）也是未知。
const assert = require('assert');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
// 2026-10-04 guestView 默认关（章程红线一）；本演练只测「开了例外以后」的隔离和读失败，演练内换一份开着的开关（不改源码）
const CCm = require('../cloudfunctions/api/custcredit.js'); CCm.FLAGS = Object.freeze(Object.assign({}, CCm.FLAGS, { guestView: true }));
assert(CCm.FLAGS.guestView === true && require('../cloudfunctions/api/custcredit.js').FLAGS.guestView === true, '演练内开关没换上');
const CC = require('../cloudfunctions/api/custcredit.js');
const C = 'cust_credit_ledger', K = 'FAKE_甲公司';
const row = (id, kind, amt, x) => Object.assign({ _id: id, companyKey: K, kind, amountFen: amt, date: '2026-10-02', refCode: '', reverseOf: '' }, x || {});
function seed(rows) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__throwNth = null; S.__missing = [];
  S.users = [{ _id: 'FAKE_U_ga', _openid: 'FAKE_ga', role: 'guest', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部', company: K, companyKey: K }];
  S[C] = rows || [];
  S.plans = []; S.orders = []; S.requests = []; S.reqResults = []; S.oplogs = []; S.counters = [];
}
const q = async () => { as('FAKE_ga'); return api.main({ action: 'qMyCredit' }); };
const isUnknown = r => r.ok && r.data.state === 'unknown' && r.data.prepaidFen === null && r.data.occupiedFen === null && r.data.availableFen === null && r.data.entries === null;
const isNone = r => r.ok && r.data.state === 'none' && r.data.prepaidFen === null && r.data.availableFen === null && r.data.entries === null;
async function main() {
  seed([row('cc_1', 'deposit', 100)]); S.__throwOn = { [C]: 'FAKE_TIMEOUT' };
  let r = await q(); assert(isUnknown(r), '读超时要未知：' + JSON.stringify(r)); assert(!JSON.stringify(r).includes('FAKE_TIMEOUT'), '不带出库的原话');
  seed([row('cc_1', 'deposit', 100)]); S.__throwNth = { col: C, skip: 0 };
  r = await q(); assert(isUnknown(r), '读一次就坏也要未知');
  seed([]); S.__throwOn = { [C]: 'permission denied' };
  r = await q(); assert(isUnknown(r), '空台账读失败也不能说成没有台账：' + JSON.stringify(r));
  seed([]); r = await q(); assert(isNone(r), '一笔没有＝none：' + JSON.stringify(r));
  seed([]); S.__missing = [C]; r = await q(); assert(isNone(r), '集合没建＝none');
  // 身份读不出公司（没公司、# 打头的假 key）＝读失败，回未知，不当没有台账
  for (const bad of ['', '#internal', '＃internal', ' #internal', '　＃ＩＮＴＥＲＮＡＬ', undefined, null]) {   // 全角＃、前导空格（含全角空格）也算 # 打头
    let calls = 0;
    const x = await CC.read(async () => { calls++; return { data: [{ _id: 'cc_x', companyKey: bad, kind: 'deposit', amountFen: 1, date: '2026-10-02' }] }; }, bad);
    assert.strictEqual(calls, 0, '公司 key ' + JSON.stringify(bad) + ' 不许去读库');
    assert(x.state === 'unknown' && x.prepaidFen === null && x.occupiedFen === null && x.availableFen === null && x.entries === null, '公司 key ' + JSON.stringify(bad) + ' 要未知：' + JSON.stringify(x));
  }
  seed([row('cc_1', 'deposit', 100)]); S.users[0].company = ''; S.users[0].companyKey = '';
  r = await q(); assert(isUnknown(r), '没公司的客户账号要未知：' + JSON.stringify(r));
  seed([row('cc_1', 'deposit', 100)]); S.users[0].company = '#internal'; S.users[0].companyKey = '#internal';
  r = await q(); assert(isUnknown(r), '# 打头的公司要未知：' + JSON.stringify(r));
  // 数据对不上 → 未知
  for (const bad of [[row('cc_1', 'deposit', 10.5)], [row('cc_1', 'deposit', '100')], [row('cc_1', 'deposit', 100), row('cc_2', 'occupy', 50, { refCode: 'FAKE_P1' }), row('cc_3', 'release', 60, { refCode: 'FAKE_P1' })],
    [row('cc_1', 'deposit', 100), row('cc_2', 'occupy', 50, { refCode: 'FAKE_P1' }), row('cc_3', 'release', 30, { refCode: 'FAKE_P2' })],   // 总占用仍为正、但 P2 释放了没占过的：按单不平也回未知
    [row('cc_1', 'reverse', 100, { reverseOf: 'cc_404' })], [row('cc_1', 'deposit', 100), row('cc_2', 'reverse', 100, { reverseOf: 'cc_1' }), row('cc_3', 'reverse', 100, { reverseOf: 'cc_1' })],
    [row('cc_1', 'bogus', 100)], [row('cc_1', 'deposit', 100, { date: '' })]]) {
    seed(bad); r = await q(); assert(isUnknown(r), '对不上的账要未知：' + JSON.stringify(bad));
  }
  // 纯函数：混进别家（库的筛选失灵）也不出数
  assert.strictEqual(CC.summarize([row('cc_1', 'deposit', 100), Object.assign(row('cc_2', 'deposit', 5), { companyKey: 'FAKE_乙公司' })], K).state, 'unknown');
  assert.strictEqual(CC.summarize(null, K).state, 'unknown');
  // 冲回：存入冲回后预付归零但仍是 ok（有台账），两笔都在
  seed([row('cc_1', 'deposit', 100), row('cc_2', 'reverse', 100, { reverseOf: 'cc_1' })]); r = await q();
  assert(r.ok && r.data.state === 'ok' && r.data.prepaidFen === 0 && r.data.availableFen === 0 && r.data.entries.length === 2, JSON.stringify(r));
  console.log('d754 passed：读超时／首读坏／空表读坏都回未知且数为 null，无流水与未建集合回 none，身份读不出公司（空／# 打头，含全角＃和前导空格，且不读库）回未知，小数分／串金额／释放超占用／释放别单（总数不负）／冲回无原笔／重复冲回／怪类型／缺日期／混别家都回未知');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
