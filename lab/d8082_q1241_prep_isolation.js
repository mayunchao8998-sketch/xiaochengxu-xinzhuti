// -*- coding: utf-8 -*-
// d8082 · 问1241（问1237／1232-07）：00:30 备数——三家各一本账、四类读者按权限表收窄、FIFO 手算对数、未来单／未批的出库不核减、周报月报窗口。
// 运行：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d8082_q1241_prep_isolation.js
'use strict';
const path = require('path');
const CF = path.join(__dirname, '..', 'cloudfunctions', 'briefDesk');
const F = require(path.join(CF, 'facts.js')), G = require(path.join(CF, 'gate.js')), S = require(path.join(CF, 'sim.js')), D = require(path.join(CF, 'desk.js')), M = require('./q1241_mut.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const build = (FM, day, data, types) => FM.buildPacks(data || S.fixture(day), { now: Date.parse(day + 'T00:00:00+08:00'), day, types: types || ['market', 'daily'] });
const byId = (ps, id) => ps.filter(p => p.id === id)[0];
const bk = (p, name) => p.facts.各家.filter(b => b.账 === name)[0];

const DAY = '2026-12-02';
const packs = build(F, DAY);
console.log('— 手算对数（夹具：自营入 100@3000、60@3100，出 40@3400；集采入 80@3050，出 25@3380；本部入 50@3100，出 15@3420）');
const all3 = byId(packs, 'daily_all3'), self = bk(all3, '山晋自营'), cs = bk(all3, '集采分公司'), hq = bk(all3, '物贸本部');
ok(self.经营.售出吨 === 40 && self.经营['均售价_元每吨'] === 3400 && self.经营['FIFO采购价_元每吨'] === 3000 && self.经营['吨毛利_元'] === 400 && self.经营.毛利_元 === 16000 && self.经营['毛利率_百分比'] === 11.76, '自营：售出 40 吨、均价 3400、FIFO 采购价 3000（先出最早一批）、毛利 16000 元、毛利率 11.76');
ok(self.在库吨合计 === 120 && self.出库吨合计 === 40, '自营：在库 160−40＝120 吨，近 4 周出库 40 吨');
ok(JSON.stringify(self.库龄吨) === JSON.stringify({ '2周内': 60, '2到4周': 0, '4周以上': 60 }), '自营库龄：先出的是 40 天那批，余 60 吨（4 周以上）＋60 吨（12 天，2 周内）');
ok(cs.在库吨合计 === 55 && cs.出库吨合计 === 25 && cs.经营.毛利_元 === 8250, '集采：在库 55 吨、出库 25 吨、毛利 (3380−3050)×25＝8250 元');
ok(hq.在库吨合计 === 35 && hq.出库吨合计 === 15 && hq.经营.毛利_元 === 4800, '本部：在库 35 吨、出库 15 吨、毛利 (3420−3100)×15＝4800 元');
ok(self.已批准未出货吨 === 12 && cs.已批准未出货吨 === 5 && hq.已批准未出货吨 === 0, '已批准未出货计划：自营 12、集采 5、本部 0（各按各的货主）');
ok(all3.facts.合计.毛利_元 === 29050 && all3.facts.合计.在库吨合计 === 210 && all3.facts.合计.出库吨合计 === 80, '三家合计：毛利 16000+8250+4800＝29050，在库 210，出库 80');
ok(self.在库截止日 === DAY, '在库截止日按业务日 ' + DAY + '（测试日期在今后也不被截回真实今天）');

console.log('— 四类读者的包只含权限表允许的账');
const NAMES = { self: '山晋自营', cs: '集采分公司', hq: '物贸本部' };
const AUD = { all3: ['self', 'cs', 'hq'], trade: ['self', 'hq'], cs: ['cs'], hq: ['hq'] };
const UNIQ = { self: ['16000', '3400', '120'], cs: ['8250', '3380'], hq: ['4800', '3420'] };   // 各家独有的数（别家包里不该出现）
function isolation(FM, tag) {
  const ps = build(FM, DAY); let all = true;
  ['market', 'daily'].forEach(t => Object.keys(AUD).forEach(a => {
    const p = byId(ps, t + '_' + a), js = JSON.stringify(p), allow = AUD[a];
    const names = p.facts.各家 ? p.facts.各家.map(b => b.账).sort().join() : '';
    const want = allow.map(k => NAMES[k]).sort().join();
    let good = t === 'market' ? !!p.facts : names === want;
    Object.keys(NAMES).forEach(k => { if (allow.indexOf(k) >= 0) return; if (js.indexOf(NAMES[k]) >= 0 && t === 'daily') good = false; if (t === 'daily') UNIQ[k].forEach(u => { if (js.indexOf('"' + u + '"') >= 0 || js.indexOf(':' + u + ',') >= 0 || js.indexOf(':' + u + '}') >= 0) good = false; }); });
    if (tag === 'real') ok(good, t + '_' + a + '：只含 ' + (t === 'market' ? '行情（无账）' : want) + '，没有别家的名字和独有数');
    all = all && good;
  }));
  return all;
}
ok(isolation(F, 'real'), '八份包全部隔离');
ok(JSON.stringify(byId(packs, 'daily_cs').books) === JSON.stringify(['集采分公司']) && JSON.stringify(byId(packs, 'daily_trade').books) === JSON.stringify(['山晋自营', '物贸本部']), '包上 books 标识与权限表一致（集采＝仅集采；贸易＝自营＋本部）');
ok(byId(packs, 'daily_cs').facts.合计 === undefined && byId(packs, 'daily_hq').facts.合计 === undefined, '单家读者的包不带「合计」（不借合计反推别家）');
ok(byId(packs, 'daily_trade').facts.合计.出库吨合计 === 55 && byId(packs, 'daily_trade').facts.合计.毛利_元 === 20800, '贸易包合计只在自营＋本部间加：出库 55、毛利 20800');

console.log('— 口径：未来单不算在库、未批准的出库不核减、不出现待核磅差');
const fx = S.fixture(DAY);
fx.orders.push({ _id: 'F1', code: 'F1', mode: 'out', date: '2026-12-05', wxStatus: 'done', items: [{ spec: fx.orders[0].items[0].spec, weight: 10, saleAmount: 34000 }] });   // 自营未来单 10 吨
fx.orders.push({ _id: 'F2', code: 'F2', mode: 'out', date: '2026-12-01', stockOwner: '集采分公司', wxStatus: 'pending', items: [{ spec: fx.orders[0].items[0].spec, weight: 7, saleAmount: 23000 }] });   // 集采闻喜库还没填的出库 7 吨
const pf = build(F, DAY, fx), a3 = byId(pf, 'daily_all3');
ok(bk(a3, '山晋自营').未来单吨 === 10 && bk(a3, '山晋自营').在库吨合计 === 120 && bk(a3, '山晋自营').出库吨合计 === 40, '自营未来单 10 吨：只记在「未来单吨」，在库仍 120、出库仍 40');
ok(bk(a3, '集采分公司').在库吨合计 === 55 && bk(a3, '集采分公司').出库吨合计 === 25 && bk(a3, '集采分公司').经营.毛利_元 === 8250, '集采未填数（待闻喜库）的出库 7 吨不进在库核减、不进出库、不进毛利');
ok(packs.every(p => { const s = JSON.stringify(p.facts); return s.indexOf('待核') < 0 && s.indexOf('磅差') < 0; }), '备数里没有「待核」「磅差」');

console.log('— 周报、月报窗口与份数');
ok(JSON.stringify(D.typesOf('2026-12-07')) === '["market","daily","weekly"]' && JSON.stringify(D.typesOf('2027-01-01')) === '["market","daily","monthly"]' && JSON.stringify(D.typesOf('2026-12-02')) === '["market","daily"]', '周一加周报、1 号加月报、平日只有行情＋日报');
const wk = build(F, '2026-12-07', S.fixture('2026-12-07'), D.typesOf('2026-12-07')), mo = build(F, '2027-01-01', S.fixture('2027-01-01'), D.typesOf('2027-01-01'));
ok(wk.length === 12 && mo.length === 12, '周一那天 12 份（3 类×4 读者）、1 号那天 12 份');
const w1 = byId(wk, 'weekly_all3'), m1 = byId(mo, 'monthly_all3');
ok(JSON.stringify(w1).indexOf('2026-11-30') > 0 && JSON.stringify(w1).indexOf('2026-12-06') > 0, '周报窗口＝上一个完整周 2026-11-30～12-06');
ok(JSON.stringify(m1).indexOf('2026-12-01') > 0 && JSON.stringify(m1).indexOf('2026-12-31') > 0, '月报窗口＝上月 2026-12-01～12-31');
ok(bk(w1, '山晋自营').经营.毛利_元 === 16000 && bk(m1, '山晋自营').经营.毛利_元 === 16000, '窗口内的出库都在：周报、月报自营毛利同为 16000');
ok(isolation(F) && wk.concat(mo).filter(p => /^(weekly|monthly)_cs$/.test(p.id)).every(p => JSON.stringify(p).indexOf('山晋自营') < 0 && JSON.stringify(p).indexOf('物贸本部') < 0), '周报、月报的集采包同样不含别家');

console.log('— 反证：改坏源码，对应检查必红');
const FACTS = path.join(CF, 'facts.js'), GATE = path.join(CF, 'gate.js');
// 1 把「时钟钉在业务日」摘掉：测试日期在今后时在库被截回真实今天，自营在库不再是 120
const FM1 = M.load(FACTS, [['Date.now = () => pin;', '']]);
const a1 = bk(byId(build(FM1, DAY), 'daily_all3'), '山晋自营');
ok(a1.在库吨合计 !== 120, '反证：摘掉钉业务日 → 自营在库不再是 120（现为 ' + a1.在库吨合计 + '）');
// 2 把集采的货主字段弄丢：集采账变成空，毛利 8250 对不上
const FM2 = M.load(FACTS, [["cs: '集采分公司'", "cs: '集采分公司X'"]]);
ok(bk(byId(build(FM2, DAY), 'daily_all3'), '集采分公司').经营.毛利_元 !== 8250, '反证：集采货主对不上 → 集采毛利不再是 8250');
// 3 把「寄存账只算闻喜库填过的出库」摘掉：未填的 7 吨混进来
const FM3 = M.load(FACTS, [["const wxDone = o => o.mode !== 'out' || o.wxStatus === 'kconfirm' || o.wxStatus === 'done' || o.wbConfirmed === true;", 'const wxDone = o => true;']]);
ok(bk(byId(build(FM3, DAY, fx), 'daily_all3'), '集采分公司').出库吨合计 !== 25, '反证：摘掉闻喜库填数口径 → 集采出库把未填的 7 吨算进去');
// 4 读者权限表不按读者收窄：所有读者都拿三家的包，隔离检查必红
const FM4 = M.load(FACTS, [['G.AUDS[aud].books', 'G.AUDS.all3.books']]);
ok(isolation(FM4) === false, '反证：读者不按权限表收窄 → 集采、本部、贸易的包混进别家，隔离检查变红');
console.log('\n结果：' + (bad ? '❌ ' + bad + ' 项不过' : '✅ 全部通过') + '（共 ' + n + ' 项）');
process.exit(bad ? 1 : 0);
