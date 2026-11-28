// n06 5ee ①：真动作里 fileID / 临时链接原样进 oplogs（领导走 oplog、运维走分发层 note + after）
const H = require('./_h'); const { S, ok, call, J, base, ADM, BOSS, KP, SA } = H;
const F1 = 'cloud://cloud1-d8gm4yyok2f032df9.636c-cloud1-d8gm4yyok2f032df9-1318123456/outbill/1695712345678.jpg';
const F2 = 'https://636c-cloud1-d8gm4yyok2f032df9-1318123456.tcb.qcloud.la/settle/1695712345678.xlsx?sign=abc&t=1';
(async () => {
  for (const [n, o] of [['领导甲', BOSS], ['运维甲', ADM]]) for (const f of [F1, F2]) {
    base(); S.orders = [{ _id: 'o1', code: 'CK1', mode: 'out', orgUnit: '仓储物流分公司', date: '2026-09-20', salesOpenid: SA, _openid: KP, totalWeight: 1, items: [], status: 'completed', wbRequired: true, createTime: new Date(), rev: 1 }];
    const r = await call(o, { action: 'waiveWb', id: 'o1', why: '见 ' + f + ' 。' });
    const s = S.oplogs.map(l => J(l)).join('');
    ok(r.ok && s.indexOf(J(f).slice(1, -1)) >= 0, n + ' ' + (f === F1 ? 'fileID' : '临时链接') + ' 原样进 oplogs');
  }
  H.end('n06');
})();
