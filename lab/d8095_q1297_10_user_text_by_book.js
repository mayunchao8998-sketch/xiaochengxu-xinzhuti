// -*- coding: utf-8 -*-
// 演练 d8095（问1297-10）：晨会、漏斗、metrics 用户可见措辞按账写，山晋照旧；集采、本部账下不得出现山晋自营口径
//   （「先款后货，不做应收类」「山晋自营」「只看自营」）。三家各一条；只更严。
//   反证：把自营口径串塞进集采、本部稿 → 判据必须红；metrics credit_used 还原成旧口径串 → 必须红。
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
require('./load');
const ROOT = path.join(__dirname, '..');
const A = require('../cloudfunctions/ai/assistant.js'), M = require('../cloudfunctions/ai/metrics.js'), MO = require('../cloudfunctions/ai/morning.js');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('✗ ' + m); } else console.log('✓ ' + m); };
const SELF = /先款后货|不做应收|山晋自营|只看自营|自营账/;   // 山晋自营口径（集采、本部稿里不许出现）
const P = (id, st, w) => ({ _id: id, schemeCode: 'JH-' + id, status: st, totalWeight: w, planDate: '2026-10-10' });
const plans = [P('p1', 'approved', 10), P('p2', 'approved', 20), P('p4', 'pending', 5)];
const orders = [{ _id: 'o1', mode: 'out', planId: 'p1', date: '2026-10-12', items: [{ spec: 'Φ25×9m', weight: 10 }], saleSettleStatus: 'settled' }];
const env = { orders: async () => orders, plans: async () => plans, prices: async () => [] };
const BOOKS = [['山晋', { role: 'boss', orgUnit: '公司领导' }], ['本部', { role: 'boss', orgUnit: '物资贸易总部' }], ['集采', { role: 'boss', orgUnit: '集采分公司' }]];
(async () => {
  // ① metrics：credit_used 口径串不含自营口径，三家同一行
  const row = M.BY_ID['credit_used'];
  ok(row && !SELF.test(row.caliber), '① metrics credit_used 口径串不带「先款后货，不做应收类」：' + (row && row.caliber));
  ok(SELF.test('预付额度已占用的万元数（先款后货，不做应收类）；岗位同 credit_limit'), '① 反证：旧口径串判据红');
  const allCal = M.ROWS.filter(r => /先款后货|不做应收类/.test(String(r.caliber || ''))).map(r => r.id);
  ok(allCal.length === 0, '① metrics 全表口径串无「先款后货／不做应收类」自营说法：' + allCal.join(','));
  // ② 漏斗：三家各一条
  for (const [nm, me] of BOOKS) {
    const r = await A.answer(me, 'funnel', { from: '2026-10-01', to: '2026-10-19' }, '2026-10-19', env);
    const t = String(r && r.text || '');
    ok(t && !r.refused, '② 漏斗 ' + nm + ' 有回包（问1297-11：本部、集采领导开本账漏斗）');
    ok(!/应收/.test(t), '② 漏斗 ' + nm + ' 全文不出现应收二字');
    if (nm !== '山晋') {
      ok(!SELF.test(t.replace(/（以上数据取自：[^）]*）/, '')), '② 漏斗 ' + nm + ' 稿不出现自营口径');
      ok(SELF.test(t + '先款后货，不做应收类。'), '② 反证 ' + nm + '：塞入自营口径串判据红');
    }
  }
  // ③ 晨会：三家各一条（数字行全来自工具 text；本模块不自带账口径）
  for (const [nm, me] of BOOKS) {
    const res = { getApprovals: { text: '待批 2 单。' }, getMargin: { text: '毛利 1.000 万元。' }, getStock: { text: '库存 10.000 吨。' } };
    const c = MO.compose(me.role, ['getApprovals', 'getMargin', 'getStock'], res, () => false);
    const t = String(c && c.text || '');
    ok(t.length > 0, '③ 晨会 ' + nm + ' 有稿');
    if (nm !== '山晋') ok(!SELF.test(t), '③ 晨会 ' + nm + ' 稿不出现自营口径');
    if (nm !== '山晋') ok(SELF.test(MO.compose(me.role, ['getStock'], { getStock: { text: '先款后货，不做应收类。' } }, () => false).text), '③ 反证 ' + nm + '：工具文里有自营口径判据红');
  }
  // ④ 源码：晨会、漏斗模块文本里没有写死「先款后货，不做应收类」的用户可见串（注释行不算）
  ['morning.js', 'funnel.js', 'metrics.js'].forEach(f => {
    const lines = fs.readFileSync(path.join(ROOT, 'cloudfunctions/ai', f), 'utf8').split('\n').filter(l => !/^\s*\/\//.test(l));
    ok(!lines.some(l => /先款后货，不做应收类/.test(l.replace(/\/\/.*$/, ''))), '④ ' + f + ' 非注释行无写死自营口径串');
  });
  console.log(bad ? '✗ d8095 红 ' + bad + ' 项' : '✓ d8095 全过。');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('✗ 异常 ' + e.stack); process.exit(1); });
