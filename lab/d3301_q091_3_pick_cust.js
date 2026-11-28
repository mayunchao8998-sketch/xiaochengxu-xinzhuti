// d3301 · 问091-3：提计划页点客户名称候选“选不中”——点候选先 hideKeyboard，输入法把半截字作为迟到的 input 事件补发，盖回所选整名
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  \u2705 ' : '  \u274c ') + m); if (!c) bad++; };
const W = globalThis.wx;
W.getStorageSync = k => (k === 'user_role' ? 'sales' : '');
W.setStorageSync = () => {}; W.removeStorageSync = () => {}; W.pageScrollTo = () => {};
W.hideKeyboard = () => {};
const pick = (pg, n) => pg.pickCust({ currentTarget: { dataset: { n: n } } });
(async () => {
  console.log('\n【d3301】问091-3 客户名称候选点选');
  const pg = mkPage('pages/plan/index.js', { call: async () => [], alert: () => {}, askNotice: async () => true });
  pg.onLoad && pg.onLoad({});
  pg._sugCustomers = ['山西海锐建设有限公司', '山西建龙实业有限公司'];
  const FULL = '山西海锐建设有限公司';
  pg.onCustFocus({ detail: {} });
  ['山', '山西'].forEach(v => pg.onCustType({ detail: { value: v } }));
  ok(pg.data.custList.length === 2, '输入「山西」后候选出来了');
  pick(pg, FULL);
  ok(pg.data.customerName === FULL && pg.data.custList.length === 0, '点一下：整名填入、候选收起');
  pg.onCustType({ detail: { value: '山西' } });   // 输入法迟到的半截字
  pg.onCustBlur({ detail: { value: '山西' } });
  ok(pg.data.customerName === FULL && pg.data.custList.length === 0, '\u2605 选完后才到的半截「山西」input：不盖回、候选不再弹出（' + pg.data.customerName + '）');
  pg.onCustType({ detail: { value: FULL } });
  ok(pg.data.customerName === FULL, '输入框回报的就是整名：照常收');
  pg.onCustFocus({ detail: {} });
  pg.onCustType({ detail: { value: FULL + '二期' } });
  ok(pg.data.customerName === FULL + '二期', '再点进输入框继续手输：解除封口，照常跟着输');
  pg.onCustType({ detail: { value: '  手输名 ' } }); pg.onCustBlur({ detail: {} });
  ok(pg.data.customerName === '手输名', '手输失焦去首尾空格');
  pick(pg, '  ' + FULL + ' ');
  ok(pg.data.customerName === FULL, '点选同样去首尾空格（与手输同一出口 _normCust）');
  pick(pg, '');
  ok(pg.data.customerName === FULL, '候选名为空（取值失败）：不清掉已填的');
  console.log(bad ? '\n\u274c d3301 有 ' + bad + ' 处不对' : '\n\u2705 d3301 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
