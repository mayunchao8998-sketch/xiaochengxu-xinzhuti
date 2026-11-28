// r01 76c/5ei ①：占位环境号能否被利用——cloud1- 前缀吞掉 openid 的 o；占位符撞车
const H = require('./_h');
const { S, ok, call, oid, J, base, ADM, BOSS, KP, SA, GA, WX, BB } = H;
const crypto = require('crypto');
const CH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
const mk = () => 'o' + Array.from(crypto.randomBytes(27)).map(b => CH[b % 64]).join('');
const THIRD = mk();
const ord = id => ({ _id: id, code: 'CK' + id, mode: 'out', orgUnit: '物资贸易总部', date: '2026-09-20', customerName: '甲钢铁有限公司', companyKey: '甲钢铁', salesOpenid: SA, _openid: KP, totalWeight: 10, items: [{ spec: 'Φ20×12000', weight: 10 }], status: 'completed', wbRequired: true, createTime: new Date(), rev: 1 });
const cases = [
  ['cloud1- 直接接 openid', t => '备注cloud1-' + t],
  ['xcloud1-9 接 openid', t => '见xcloud1-9' + t],
  ['真 fileID 形状，文件名是 openid 前加 cloud1-', t => 'cloud://cloud1-abc.636c-cloud1-abc-1318/pic/cloud1-' + t + '.jpg'],
  ['对照：裸 openid', t => '微信是' + t],
];
(async () => {
  for (const who of [['领导甲', BOSS], ['运维甲', ADM]]) for (const [name, f] of cases) for (const [tn, t] of [['第三人(随机真形状)', THIRD], ['库管(涉及)', KP]]) {
    base([{ _id: 'tp', _openid: THIRD, name: '第三人', role: 'keeper', status: 'active', phone: '13000000099' }]);
    S.orders = [ord('o1')];
    const r = await call(who[1], { action: 'waiveWb', id: 'o1', why: f(t) });
    const s = J(S.oplogs); const raw = s.indexOf(t) >= 0;
    const fld = raw ? S.oplogs.map(l => Object.keys(l).filter(k => J(l[k]).indexOf(t) >= 0).join(',')).join('|') : '';
    console.log('  ' + who[0] + ' waiveWb「' + name + '」' + tn + '：' + (r.ok ? 'ok' : r.msg) + ' → ' + (raw ? '★原样 字段=' + fld : '打码'));
    ok(!raw, who[0] + '「' + name + '」' + tn + ' 不原样进 oplogs');
  }
  // reqAudit 路径：action 名走 safeAct，这里再看 why 走不走
  // 占位符撞车
  for (const [name, why] of [['字面 \\0 0 \\0 无环境号', 'A\u00000\u0000B'], ['字面 \\0 7 \\0 + 一个环境号', 'cloud1-abc 和 \u00007\u0000'], ['字面 \\0 0 \\0 + 环境号', 'X\u00000\u0000 与 cloud1-zzz']]) {
    base(); S.orders = [ord('o1')];
    const r = await call(ADM, { action: 'waiveWb', id: 'o1', why });
    const s = J(S.oplogs);
    console.log('  占位撞车「' + name + '」：' + (r.ok ? 'ok' : r.msg) + ' → oplogs 片段 ' + (s.match(/"(note|reason|after)":[^}]{0,160}/g) || []).join(' ;; ') + ' | orders.logs ' + J((S.orders[0].logs || []).slice(-1)));
  }
  H.end('r01');
})().catch(e => { console.error(e); process.exit(2); });
