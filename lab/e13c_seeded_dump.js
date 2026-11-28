// E13c：补样本渲染——客户／库管／物采详情挂上原计划／原单（同 d1638 的样本），输出 _data/detail_*_seeded.json 供截图
const fs = require('fs'), path = require('path'); const X = require('./e13c_h.js');
X.setHook(S => {
  S.plans = [{ _id: 'MS-1', companyKey: 'co-g1', status: 'pending', date: '2026-10-05', neededBy: '2026-10-12', salesOpenid: 'oT-S1' }];
  S.orders = [{ _id: 'MS-1', no: 'XS-1001', warehouse: '一号库', orgUnit: '物资贸易总部' }];
  (S.ai_trade_cases || []).forEach(c => { if (c.type === 'CUSTOMER_PLAN_HELP' || c.type === 'STOCK_CHECK') c.primaryBusinessRef = 'MS-1'; });
  (S.ai_trade_tasks || []).forEach(t => { if (['guest', 'keeper', 'purchase'].includes(t.role)) t.linkedBusinessRefs = [{ kind: 'order', id: 'MS-1', at: t.createdAt }]; });
});
(async () => { for (const w of ['guest', 'keeper', 'purchase']) { const r = await X.detail(w); const dd = Object.assign({}, r.i.data); if (dd.rb === null) dd.rb = {};
  fs.writeFileSync(path.join(__dirname, 'render_out/ai_t/_data/detail_' + w + '_seeded.json'), JSON.stringify({ role: w, page: 'pages/aitrade/detail', variant: 'detail_' + w + '_seeded', data: dd }, (k, v) => typeof v === 'function' ? undefined : v)); console.log('ok', w); } process.exit(0); })();
