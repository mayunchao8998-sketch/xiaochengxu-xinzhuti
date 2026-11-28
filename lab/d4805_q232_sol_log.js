// -*- coding: utf-8 -*-
// d4805 问232-⑧／问239：ailogs 留痕带 sol239（脱敏）；点名仓库但工具没带上 → dropped
const H = require('../cloudfunctions/ai/solvehook239.js');
const S239 = require('../cloudfunctions/ai/solve239.js');
const { ai, asst, S, as, d, seed, fake } = require('./d2050_common');
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const today = d(0);
const sol = S239.solve('\u95fb\u559c\u5e93入库多少车', { today, rangeOf: asst.rangeOf });
const WHN = sol.范围.仓库;
console.log('仓库=', WHN);
if (WHN) {
  const a = H.logOf(sol, { check: '全项核上', miss: [], plan: [] }, [{ tool: 'getArrivals', args: { warehouse: WHN } }]);
  ok(a.dropped.length === 0 && a.filters.仓库 === WHN, '带上了不算丢');
  const b = H.logOf(sol, { check: '', miss: [], plan: [] }, [{ tool: 'getArrivals', args: {} }]);
  ok(b.dropped.indexOf('仓库') >= 0, '没带上记 dropped');
}
const c = H.logOf(sol, {}, []);
ok(JSON.stringify(c).indexOf('多少车') < 0, '不带问句原文');
ok(H.logOf(null) === null, '无解题单为空');
(async () => {
  seed(S2 => { S2.users.push({ _id: 'ad', _openid: 'o-ad', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }); });
  as('o-ad'); fake([{ call: 'getArrivals', args: {} }, { say: '好。' }, { say: '好。' }], {});
  await ai.main({ action: 'assistant', question: '入库多少车' });
  const lg = (S.ailogs || []).filter(l => l.sol239).pop();
  console.log('sol239=', JSON.stringify(lg && lg.sol239));
  ok(lg && lg.sol239.对象.indexOf('入库') >= 0 && Array.isArray(lg.sol239.dropped), '整链：留痕里有 sol239');
  console.log(bad ? 'FAIL ' + bad : '全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
