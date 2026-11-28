// n02：reqAudit 把客户端传来的 action 原样写进 oplogs（note、action 两处）——action 里塞 cloud:// + 别人 openid
const H = require('./_h');
const { S, ok, call, oid, J, base, ADM, BOSS, BB, KP, SA, GA, GB, WX } = H;
const THIRD = oid('thirdP');
const crypto = require('crypto');
(async () => {
  for (const [who, o] of [['客户甲', GA], ['闻喜库', WX], ['业务甲', SA], ['库管甲', KP], ['分领导乙', BB], ['领导甲', BOSS], ['运维甲', ADM]]) for (const [an, act] of [['cloud:// 夹第三人', 'cloud://x/' + THIRD], ['假临时链接', 'https://' + THIRD + '.tcb.qcloud.la'], ['对照：裸 openid', 'x' + THIRD]]) {
    base();
    const rid = 'r' + crypto.randomBytes(16).toString('hex');
    const r1 = await call(o, { action: act, reqId: rid, _fv: 2, a: 1 });
    const r2 = await call(o, { action: act, reqId: rid, _fv: 2, a: 2 });
    const s = J(S.oplogs), raw = s.indexOf(THIRD) >= 0;
    const rr = J(S.reqResults || []).indexOf(THIRD) >= 0;
    console.log('  ' + who + ' action=「' + an + '」：一次=' + (r1.ok ? 'ok' : r1.msg) + ' 二次=' + (r2.ok ? 'ok' : r2.msg) + ' → oplogs ' + S.oplogs.length + ' 条' + (raw ? ' ★原样(' + Object.keys(S.oplogs.find(l => J(l).indexOf(THIRD) >= 0)).filter(k => J(S.oplogs.find(l => J(l).indexOf(THIRD) >= 0)[k]).indexOf(THIRD) >= 0).join(',') + ')' : '') + (rr ? '  reqResults 也存了原样' : ''));
    ok(!raw, who + ' action=' + an + ' 不原样进 oplogs');
  }
  H.end('n02');
})().catch(e => { console.error(e); process.exit(2); });
