// d2928 · 2026-10-19 问090：云函数 qDaily 端到端——各岗位拿到的预判卡：成本线／货值只给公司领导、运维、业务经理；理由句落盘后再校一遍；客户不下发
// 纸笔：夹具高线 Φ8 最终卡含 fifo 3176、dlo 0、dhi 0.28；理由 gx＝页面数句子（留），l12＝含 99（丢）。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
const F = require('./g090_fix');
const BC = require(path.join(F.A, 'bandcard.js')), PB = require(path.join(F.A, 'priceband.js'));
const ai = load('cloudfunctions/ai/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (o, ev) => { as(o); return ai.main(ev); };
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const has = o => /"(fifo|dlo|dhi)"/.test(JSON.stringify(o || {}));
(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const U = (id, role, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, extra || {});
  S.users = [U('b', 'boss', { orgUnit: '公司领导' }), U('bE', 'boss', { orgUnit: '电商分公司' }), U('ad', 'admin'), U('sa', 'sales'), U('pu', 'purchase'), U('ke', 'keeper'), U('gu', 'guest')];
  ['ailogs', 'aichecks', 'aipredicts', 'aidocs', 'orders', 'plans', 'prices', 'oplogs', 'requests', 'counters'].forEach(c => { S[c] = []; });
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  const bands = [F.S8, F.S12, F.S16].map(s => PB.priceBand(F.prices(), s, F.DAY, 5));
  const card = BC.build({ bands, stock: F.stock(), orders: F.orders(), prices: F.prices(), day: F.DAY });
  const good = '近 5 期、近 20 期挂牌价都涨 25.00 元/吨；在库 56.000 吨只够卖 1.6 周，先补货。';
  S.aidaily = [{ _id: today(), day: today(), status: 'done', aiOk: true, digest: '综述', bands: bands.filter(b => b.enough), bandNote: '行情', advices: [], bandCard: card, bandReason: { gx: good, l12: '在库 99 吨，控量。', l16: '' }, oldest: [], market: 'm' }];
  const get = async o => { const r = await call(o, { action: 'qDaily' }); return r && r.ok ? r.data : null; };
  const boss = await get('o-b'), adm = await get('o-ad'), sal = await get('o-sa'), pur = await get('o-pu'), bE = await get('o-bE'), ke = await get('o-ke'), gu = await get('o-gu');
  ok(boss && boss.bandCard && has(boss.bandCard) && boss.bandCard.groups[0].items[0].fifo === 3176 && boss.bandCard.groups[0].dhi === 0.28, '1 公司领导：成本线、货值都在（fifo 3176、货值上沿 0.28）');
  ok(adm && has(adm.bandCard), '2 运维：成本线、货值都在');
  ok(sal && has(sal.bandCard), '3 业务经理：成本线、货值都在（可看进价）');
  ok(pur && pur.bandCard && !has(pur.bandCard) && pur.bandCard.groups.length === 3, '4 物采：有预判卡但没有成本线、货值');
  ok(bE && bE.bandCard && !has(bE.bandCard), '5 分公司领导：有预判卡但没有成本线、货值');
  ok(!ke || !ke.bandCard, '6 库管：不下发预判卡');
  ok(!gu || (!gu.bandCard && !has(gu)), '7 客户：不下发预判卡，也没有成本／货值');
  const rs = x => x.bandCard.groups.map(g => (g.items.filter(i => i.spec === g.rep)[0] || {}).reason);
  ok(rs(boss)[0] === good && rs(boss)[1] === '', '8 理由句落盘后再校：页面数句子留，含 99 的丢弃（实得 ' + JSON.stringify(rs(boss)) + '）');
  ok(JSON.stringify(boss.bandCard).indexOf('99') < 0, '9 丢弃的句子不会出现在返回里');
  // 反证：把 mask 绕过的假卡（直接下发原卡）会被第 4 项的检测抓到
  ok(has(card), '10 反证：原卡带成本，若不 mask 直接下发，第 4、5 项会红');
  console.log(bad ? '❌ ' + bad + ' 项不过（共 ' + n + '）' : '✅ 全部通过（共 ' + n + ' 项）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
