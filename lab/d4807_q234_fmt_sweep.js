// -*- coding: utf-8 -*-
// d4807 问234-⑥：金额／吨数格式出口断言＋逐工具扫一遍；未取到、—— 占位不进回答文字
const F = require('../cloudfunctions/ai/fmt239.js');
const { ai, asst, S, as, d, seed, fake } = require('./d2050_common');
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
ok(F.yuan(1234567.5) === '1,234,567.50' && F.yuan(-3000) === '-3,000.00', '元：2 位＋千分位');
ok(F.fix3('12.5') === '12.500', '吨 3 位');
const rows = [{ 项目: 'a', 金额: 1234.5, 在库吨: '12.5', 货值万元: 3, 车数: 4 }];
ok(F.audit(rows).length === 3, '未格式化的被断言抓出');
F.fixTable(rows); ok(F.audit(rows).length === 0 && rows[0].金额 === '1,234.50' && rows[0].车数 === 4, '格式化后断言清零，车数不动');
(async () => {
  const it = (w) => ({ spec: 'Φ12×9000', weight: w, pieces: 1, costPrice: 3000, costAmount: w * 3000, salePrice: 3500, saleAmount: w * 3500 });
  seed(S2 => { S2.users.push({ _id: 'ad', _openid: 'o-ad', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' });
    S2.orders = [{ _id: 'i1', code: 'RK-1', mode: 'in', voided: false, date: d(10), warehouse: '太原库', truck: '晋M00001', verified: true, items: [it(100)], totalWeight: 100 },
      { _id: 'o1', code: 'SJTH-1', ticketNo: 'XP-1', mode: 'out', wxStatus: 'done', voided: false, date: d(3), party: '甲客户有限公司', truck: '晋A11111', totalWeight: 30, items: [it(30)] }]; });
  const names = Object.keys(asst.TOOLS || {}); let ran = 0, badT = [], ph = [];
  for (const n of names) {
    as('o-ad'); fake([{ call: n, args: {} }, { say: '好。' }, { say: '好。' }], {});
    let x; try { x = await ai.main({ action: 'assistant', question: '看一下' }); } catch (e) { continue; }
    const dt = (x && x.data) || {}; if (!Array.isArray(dt.table) || !dt.table.length) continue;
    ran++; const b = F.audit(dt.table); if (b.length) badT.push(n + ':' + b.slice(0, 3).join(','));
    const tx = String(dt.text || ''); if (/未取到|——/.test(tx)) ph.push(n);
  }
  console.log('扫描有表的工具', ran, '/', names.length);
  ok(ran >= 3, '至少扫到 3 个带表的工具（其余工具空参数不出表，见交回报告）');
  ok(badT.length === 0, '出口表格式全部合规 ' + badT.join(' '));
  ok(ph.length === 0, '回答文字无「未取到」「——」占位 ' + ph.join(' '));
  console.log(bad ? 'FAIL ' + bad : '全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
