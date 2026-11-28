// k09 运维 / 领导把全部写动作扫一遍（真形状随机 openid 藏在嵌套、数组、拼接串里），扫全部 oplogs、单上的 logs / events / stHist 有没有 openid 全文
const path0 = require('path');
process.env.NODE_PATH = [path0.join(__dirname, '..', 'node_modules'), path0.join(__dirname, '..', 'vendor/node_modules')].join(path0.delimiter);
require('module').Module._initPaths();
const H = require('./_h');
const { S, ok, call, J, U, base, stub } = H;
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const SRC = fs.readFileSync(path.join(__dirname, '../../cloudfunctions/api/index.js'), 'utf8');
const mainAt = SRC.indexOf('exports.main = async');
const acts = Array.from(new Set((SRC.slice(mainAt).match(/case '(\w+)'/g) || []).map(s => s.slice(6, -1))));
const CH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
const mk = () => 'o' + Array.from(crypto.randomBytes(27)).map(b => CH[b % 64]).join('');
const O = {}; ['adm', 'boss', 'bb', 'kp', 'sa', 'sb', 'ga', 'gs', 'wx', 'old', 'ret', 'rev', 'lead2', 'x3', 'kp2'].forEach(k => O[k] = mk());
const SKIP = ['register', 'bindPhone', 'bindTicket', 'logout', 'login', 'me'];
function seed() {
  base([]);
  S.users = [
    { _id: 'adm', _openid: O.adm, name: '运维甲', role: 'admin', status: 'active', phone: '13000000000' },
    { _id: 'boss', _openid: O.boss, name: '领导甲', role: 'boss', orgUnit: '公司领导', status: 'active', phone: '13000000001' },
    { _id: 'bb', _openid: O.bb, name: '分领导乙', role: 'boss', orgUnit: '闻喜分公司', status: 'active', phone: '13000000003' },
    { _id: 'kp', _openid: O.kp, name: '库管甲', role: 'keeper', orgUnit: '仓储物流分公司', status: 'active', phone: '13000000002', away: { from: '2026-09-20', to: '2026-09-30', cover: O.x3, coverName: '某人' } },
    { _id: 'sa', _openid: O.sa, name: '业务甲', role: 'sales', orgUnit: '仓储物流分公司', status: 'active', phone: '13000000004', retiredOpenids: [O.ret], revokedOpenids: [{ oid: O.rev, from: 'wrong' }], oldOpenid: O.old },
    { _id: 'kp2', _openid: O.kp2, name: '库管乙', role: 'keeper', orgUnit: '仓储物流分公司', status: 'active', phone: '13000000022' },
    { _id: 'sb', _openid: O.sb, name: '业务乙', role: 'sales', orgUnit: '仓储物流分公司', status: 'active', phone: '13000000014' },
    { _id: 'ga', _openid: O.ga, name: '客户甲', role: 'guest', company: '甲钢铁有限公司', companyKey: '甲钢铁', companyRole: 'owner', status: 'active', phone: '13000000005' },
    { _id: 'gs', _openid: O.gs, name: '员工甲', role: 'guest', company: '甲钢铁有限公司', companyKey: '甲钢铁', companyRole: 'staff', status: 'pending', phone: '13000000011', joinReviewBy: O.ga, meta: { note: 'wd:' + O.lead2 + ':r1', arr: [[{ who: O.lead2 }]] } },
    { _id: 'wx', _openid: O.wx, name: '闻喜库', role: 'wenxi', status: 'active', phone: '13000000007' }
  ];
  const deep = { a: [{ b: { c: [O.lead2, 'x:' + O.x3 + ':y'] } }] };
  S.plans = [{ _id: 'p1', schemeCode: 'JH0S01', status: 'pending', orgUnit: '仓储物流分公司', customerName: '甲钢铁有限公司', _openid: O.sa, salesOpenid: O.sa, byRole: 'sales', companyKey: '#internal',
    stUser: O.lead2, stUserName: '领导乙', signers: [{ openid: O.boss, name: '领导甲' }], changeBossBy: [O.lead2], deep: deep, planDate: '2026-09-26', rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 3, weight: 7.809, price: 4100 }], totalWeight: 7.809, createTime: new Date(), rev: 1 },
    { _id: 'p2', schemeCode: 'JH0S02', status: 'approved', orgUnit: '仓储物流分公司', customerName: '甲钢铁有限公司', _openid: O.ga, byRole: 'guest', companyKey: '甲钢铁', stUser: O.x3, rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 3, weight: 7.809 }], totalWeight: 7.809, createTime: new Date(), rev: 1 }];
  S.orders = [{ _id: 'o1', code: 'CK0S01', mode: 'out', orgUnit: '仓储物流分公司', date: '2026-09-20', customerName: '甲钢铁有限公司', salesOpenid: O.old, _openid: O.kp, handlerOpenid: O.x3, stUser: O.lead2, deep: deep, totalWeight: 10, items: [{ spec: 'Φ20×12000', weight: 10, price: 4100 }], status: 'completed', createTime: new Date(), rev: 1 }];
  S.requests = [{ _id: 'rq1', kind: 'edit', _openid: O.sa, orderId: 'o1', status: 'pending', decider: O.boss, deciderList: [O.boss, O.lead2], createTime: new Date() }];
  S.customer_stock_jobs = [{ _id: 'j1', code: 'KC0S01', company: '甲钢铁有限公司', companyKey: '甲钢铁', customerOpenid: O.ga, status: 'pending', stUser: O.x3, createTime: new Date(), rev: 1 }];
  S.diff_cases = [{ _id: 'dc1', status: 'open', handlerOpenid: O.x3, handler: '某人', createTime: new Date() }];
}
const EV = (a, id, to) => ({ action: a, id: id, planId: 'p1', orderId: 'o1', jobId: 'j1', caseId: 'dc1', userId: id, to: to, cover: to, from: '2026-09-26', until: '2026-09-28',
  pass: false, note: '退回：请改', reason: '测试原因', why: '测试原因', role: 'guest', company: '己钢铁有限公司', orgUnit: '仓储物流分公司', kind: 'leave', basis: '当面核对', verdict: 'done' });
module.exports = { seed, EV, O }; if (0) (async () => {
  const all = Object.values(O);
  const hitsOf = () => {
    const out = [];
    (S.oplogs || []).forEach(l => { const s = J(l); all.forEach(v => { if (s.indexOf(v) >= 0) out.push('oplogs/' + (l.action || l.kind || l.act) + ':' + Object.keys(O).find(k => O[k] === v)); }); });
    Object.keys(S).filter(k => !/^__/.test(k) && Array.isArray(S[k]) && k !== 'oplogs').forEach(k => S[k].forEach(d => ['logs', 'events', 'stHist'].forEach(f => { if (d && d[f]) { const s = J(d[f]); all.forEach(v => { if (s.indexOf(v) >= 0) out.push(k + '.' + f + '/' + d._id + ':' + Object.keys(O).find(k2 => O[k2] === v)); }); } })));
    return out;
  };
  let n = 0; const leaks = new Set(); const okActs = new Set();
  for (const who of ['adm', 'boss', 'bb']) for (const pv of [false, true, 'bad']) for (const to of (pv === 'bad' ? ['sb'] : ['sb', 'kp2'])) for (const id of ['p1', 'p2', 'o1', 'rq1', 'j1', 'dc1', 'gs', 'sa', 'kp', 'ga']) for (const a of acts) {
    if (SKIP.indexOf(a) >= 0) continue;
    seed();
    const r = await call(O[who], Object.assign(EV(a, id, to), { pass: pv === true }, pv === 'bad' ? { reqId: 'bad-id' + id } : {})).catch(e => ({ ok: false, msg: 'throw ' + e.message }));
    n++; if (r && r.ok && !/^q|^my|^list|^pending|^active|^get|custStockList|resolveBiz/.test(a)) okActs.add(a);
    hitsOf().forEach(h => leaks.add(who + '→' + a + '(' + id + ') ' + h));
  }
  console.log('    调用 ' + n + ' 次；办成过的动作 ' + okActs.size + ' 个：' + Array.from(okActs).slice(0, 60).join(','));
  ok(!leaks.size, '全部 oplogs、单上 logs / events / stHist 无 openid 全文', Array.from(leaks).slice(0, 30).join('\n       '));
  H.end('k09');
})().catch(e => { console.error(e); process.exit(2); });
