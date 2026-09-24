// d256 · F3 核对摘要（演练断言-第5-8批 第 7 批 F3；设计 09-24 草稿，给代码抄进 lab/）
// 以客户存货出库申请（pages/custstock）为例：点「提交」先出摘要半屏，点「确认提交」才调接口、才生成操作 ID
// TODO（代码定名后改）：摘要 data 字段 summary / summaryShow、按钮方法 confirmSummary / backToEdit、车卡标签 tags（'新车' / '换了司机'）、合并标记 merged
// 草稿：F3 没做，现在跑会红——先红后绿
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 20));   // 云会话代码抄进：摘要要先等 qTruckHint 回来，0 毫秒等不到
const ME = { _id: 'u-g', _openid: 'o-g', role: 'guest', status: 'active', name: '客户甲', company: '山西测试甲钢铁有限公司', phoneVerified: true };
(async () => {
  console.log('\n【d256】F3 核对摘要');
  const calls = [];
  const pg = mkPage('pages/custstock/index.js', {
    me: ME,
    call: async (a, d) => {
      calls.push([a, d]);
      if (a === 'qTruckHint') return { used: false, drivers: [] };   // 这辆车本公司没用过 → 「新车」
      if (a === 'custStockList') return { jobs: [], balance: [{ spec: 'Φ12×12', weight: 20, pieces: 60 }] };
      if (a === 'submitCustStock') return { id: 'cs9', code: 'KH-T-09' };
      return {};
    }
  });
  // 2026-09-24 云会话代码抄进：真机有 wx.getRandomValues，mpload 桩没有——同 d233 自己挂一个（操作 ID 才生成得出来）
  global.wx.getRandomValues = o => { const b = require('crypto').randomBytes(o.length); o.success({ randomValues: new Uint8Array(b).buffer }); };
  pg.onLoad({ apply: 'out' }); pg.onShow && pg.onShow(); await flush();
  pg.setData({ direction: 'out', truck: '晋测·N0001', driver: '新司机', driverPhone: '10000000001',
    rows: [{ spec: 'Φ12×12', pieces: 10, weight: 3.8 }, { spec: 'Φ12×12', pieces: 5, weight: 1.9 }] });

  // 点提交：先出摘要，不调接口
  pg.submit(); await flush();
  const sum = pg.data.summary || {};
  ok(pg.data.summaryShow === true, '点「提交」先出摘要半屏（summaryShow）');
  ok(!calls.some(c => c[0] === 'submitCustStock'), '摘要出来之前 0 次调 submitCustStock');
  ok(sum.direction === '出库' && /山西测试甲钢铁有限公司/.test(JSON.stringify(sum)), '摘要内容：方向「出库」、货主全称');
  ok(/100\*{4}0001|100\*+0001/.test(JSON.stringify(sum)) && !/10000000001/.test(JSON.stringify(sum)), '摘要里电话打码');
  const rows = (sum.rows || (sum.trucks && sum.trucks[0] && sum.trucks[0].rows) || []);
  ok(rows.length === 1 && /2 行合并/.test(JSON.stringify(rows[0])), '同规格同批次两行合成一行，行尾「2 行合并」');
  ok(/新车/.test(JSON.stringify(sum)), '本公司没用过的车牌：车卡标「新车」');
  ok(Object.keys(sum).length > 0 && !/请核对|请仔细|请确认以下/.test(JSON.stringify(sum)), '摘要文字没有「请核对…」这类说明句');

  // 返回修改：内容都在
  pg.backToEdit && pg.backToEdit(); await flush();
  ok(!pg.data.summaryShow && pg.data.truck === '晋测·N0001' && (pg.data.rows || []).length === 2, '「返回修改」：摘要收起，表单内容都在');

  // 确认提交：这时才生成操作 ID、才调接口、只调一次
  const before = calls.filter(c => c[0] === 'submitCustStock').length;
  pg.submit(); await flush();
  const shownAgain = pg.data.summaryShow === true && calls.filter(c => c[0] === 'submitCustStock').length === before;
  pg.confirmSummary && pg.confirmSummary(); await flush();
  pg.confirmSummary && pg.confirmSummary(); await flush();   // 连点
  const subs = calls.filter(c => c[0] === 'submitCustStock');
  ok(shownAgain && subs.length === 1 && subs[0][1] && /^r[0-9a-f]{32}$/.test(String(subs[0][1].reqId || '')), '「确认提交」才调 submitCustStock、只一次、带操作 ID');

  console.log(bad ? '\n❌ d256 有 ' + bad + ' 处不对' : '\n✅ d256 全部通过');
  process.exit(bad ? 1 : 0);
})();
