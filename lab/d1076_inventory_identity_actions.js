const assert = require('assert');
const { mkPage } = require('./mpload');
(async () => {
  const h = { me: { _openid: 'synthetic-a', companyKey: 'synthetic-co', role: 'sales' }, call: async a => a === 'qBoot' ? { orders: [], prices: [], config: {} } : {} };
  const p = mkPage('pages/inventory/index.js', h);
  await p.load();
  h.call = async () => { throw new Error('synthetic-offline'); };
  // API桩保留原call引用，使用同一可变代理测试故障。
  let fail = false;
  const k = { me: h.me, call: async a => { if (fail) throw new Error('synthetic-offline'); return a === 'qBoot' ? { orders: [], prices: [], config: {} } : {}; } };
  const a = mkPage('pages/inventory/index.js', k);
  await a.load(); fail = true; await a.load();
  assert(a.data.staleAt); assert.strictEqual(a.data.error, '');
  k.me = { _openid: 'synthetic-b', companyKey: 'synthetic-other', role: 'sales' };
  await a.load(); assert(a.data.error); assert.strictEqual(a.data.staleAt, '');
  a.setData({ lkOpen: false, loading: true, error: '' });
  a.openLookup(); assert.strictEqual(a.data.lkOpen, false, '未读完不能打开旧清单');
  a.setData({ loading: false, error: '读取失败' });
  a.openLookup(); assert.strictEqual(a.data.lkOpen, false, '失败不能打开旧清单');
  a.setData({ lkOpen: true, lkRows: [{ spec: 'synthetic-private' }], lkFileName: 'synthetic.xlsx' });
  a.onShow(); assert.strictEqual(a.data.lkOpen, false); assert.deepStrictEqual(a.data.lkRows, []);
  a.onHide();
  console.log('d1076 同身份旧数保留、换身份失败关闭、未读/失败工具阻断、重入清旧清单');
})().catch(e => { console.error(e); process.exitCode = 1; });
