// r05 76c：额度真为 0 / 读不到——各角色 getConfig、qBoot 回什么；参数伪造 fundLimit / fundDown 有没有用
const H = require('./_h');
const { S, ok, call, oid, J, base, ADM, BOSS, BB, KP, SA, GA, WX, stub } = H;
const PU = oid('purch');
const Q = Object.getPrototypeOf(stub.database().collection('millstock'));
const g0 = Q.get; let DOWN = false;
Q.get = function () { if (DOWN && this.name === 'millstock') { const e = new Error('database request timeout'); e.errCode = -501001; return Promise.reject(e); } return g0.apply(this, arguments); };
const D0 = Object.getPrototypeOf(stub.database().collection('millstock').doc('CONFIG'));
const dg0 = D0.get; D0.get = function () { if (DOWN) { const e = new Error('database request timeout'); e.errCode = -501001; return Promise.reject(e); } return dg0.apply(this, arguments); };
(async () => {
  for (const [mode, down] of [['真为0(两笔冲平)', false], ['读不到', true]]) {
    base([{ _id: 'pu', _openid: PU, name: '物采甲', role: 'purchase', status: 'active', phone: '13000000011', phoneVerified: true }]);
    S.millstock = [{ _id: 'CONFIG', fundLimit: 0, fundBatches: [{ id: 'b1', date: '2026-09-01', amount: 1000000 }, { id: 'b2', date: '2026-09-02', amount: -1000000 }] }];
    DOWN = down; if (down) S.__throwOn = { millstock: 'database request timeout' }; else delete S.__throwOn;
    for (const [n, o] of [['运维', ADM], ['领导甲', BOSS], ['分领导乙', BB], ['库管', KP], ['物采', PU], ['业务', SA], ['客户甲', GA], ['闻喜库', WX]]) {
      const g = await call(o, { action: 'getConfig', fundLimit: 9999999, fundDown: false, _fv: 2 });
      const b = await call(o, { action: 'qBoot', _fv: 2, fundLimit: 9999999, fundDown: false, start: '', end: '' });
      const bc = b && b.ok !== false ? (b.data ? b.data.config : b.config) : null;
      console.log('  ' + mode + ' ' + n + ' getConfig=' + J(g.ok === false ? g : { fundLimit: g.fundLimit !== undefined ? g.fundLimit : (g.data || {}).fundLimit, fundDown: g.fundDown, canSeeBatch: g.canSeeBatch !== undefined ? g.canSeeBatch : (g.data || {}).canSeeBatch, nb: ((g.fundBatches || (g.data || {}).fundBatches) || []).length }) + ' | qBoot.config=' + (bc ? J({ fundLimit: bc.fundLimit, fundDown: bc.fundDown, canSeeBatch: bc.canSeeBatch }) : J(b)));
    }
  }
  DOWN = false;
  H.end('r05');
})().catch(e => { console.error(e); process.exit(2); });
