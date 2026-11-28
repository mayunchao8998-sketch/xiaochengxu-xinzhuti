// n01 53f ①：openid 塞进 cloud:// / tcb.qcloud.la 形状里，写进会落 oplogs 的动作——会不会原样进 oplogs
const H = require('./_h');
const { S, ok, call, oid, J, U, base, ADM, BOSS, BB, KP, SA, GA } = H;
const THIRD = oid('thirdP');   // 本次动作不涉及的第三人
const ord = id => ({ _id: id, code: 'CK' + id, mode: 'out', orgUnit: '仓储物流分公司', date: '2026-09-20', customerName: '甲钢铁有限公司', companyKey: '甲钢铁', salesOpenid: SA, _openid: KP, totalWeight: 10, items: [{ spec: 'Φ20×12000', weight: 10 }], status: 'completed', wbRequired: true, createTime: new Date(), rev: 1 });
const cases = [
  ['fileID 路径里夹第三人', t => '见照片cloud://cloud1-abc.636c-cloud1-abc-1318/pic/' + t + '.jpg'],
  ['cloud:// 后面不留空格接中文再接 openid', t => '见cloud://x的微信是' + t],
  ['假临时链接：openid 当主机名', t => 'https://' + t + '.tcb.qcloud.la'],
  ['假临时链接：tcb 放在后面', t => 'http://a/' + t + '/.tcb.qcloud.la'],
  ['cloud:// 与 openid 之间有空格（对照）', t => '见cloud://x ' + t],
  ['普通文字（对照）', t => '微信是' + t],
];
(async () => {
  for (const who of [['领导甲', BOSS], ['运维甲', ADM]]) for (const [name, f] of cases) for (const [tn, t] of [['第三人', THIRD], ['库管（单的建单人）', KP], ['本人', who[1]]]) {
    base([{ _id: 'tp', _openid: THIRD, name: '第三人', role: 'keeper', status: 'active', phone: '13000000099' }]);
    S.orders = [ord('o1')];
    const why = f(t);
    const r = await call(who[1], { action: 'waiveWb', id: 'o1', why: why });
    const s = J(S.oplogs);
    const raw = s.indexOf(t) >= 0;
    const expectRaw = false;
    console.log('  ' + who[0] + ' waiveWb「' + name + '」塞' + tn + '：' + (r.ok ? 'ok' : r.msg) + ' → oplogs ' + (raw ? '★原样' : '打码') + '  条数=' + S.oplogs.length + (raw ? '  字段=' + Object.keys(S.oplogs[0]).filter(k => J(S.oplogs[0][k]).indexOf(t) >= 0).join(',') : ''));
    ok(!raw, who[0] + '「' + name + '」塞' + tn + ' 不原样进 oplogs');
  }
  H.end('n01');
})().catch(e => { console.error(e); process.exit(2); });
