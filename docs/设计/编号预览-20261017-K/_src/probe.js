const { pageHtml } = require('../../../../lab/e5b_expand.js');
const T = [
['pages/report/index','rembtn'],['components/remind-strip/index','rs-btn'],['components/loss-confirm/index','lc-w'],['pages/approve/aisug/index','bt'],
['pages/opsfix/health','btn'],['pages/opsfix/invcheck','btn'],['pages/opsfix/merge','btn'],['pages/opsfix/phone','btn'],['pages/opsfix/plan','btn'],['pages/opsfix/recent','btn'],['pages/opsfix/transfer','btn'],['pages/opsfix/usage','btn'],
['pages/prices/index','okbanner'],
['components/arrival-sheet/index','dbtn'],['components/inbound-hold-sheet/index','ihok'],['components/invoice-sheet/index','apply'],['components/pg-plan/index','pbtn'],['components/pg-settle/index','apply'],['components/saleinvoice-sheet/index','dbtn'],['components/settle-sheet/index','apply'],
['pages/add/index','save'],['pages/add-tool/index','save'],['pages/binder/index','save'],['pages/climit/index','save'],['pages/browse/index','cta'],['pages/detail/index','abtn'],['pages/import/index','dbtn'],['pages/millstock/index','dbtn'],['pages/mine/index','fixsub'],['pages/pickup-tool/index','pbtn'],['pages/planexport/index','pbtn'],['pages/plan/index','pbtn'],['pages/aitrade/index','btn'],
['pages/aistats/index','cap main'],['pages/dayin/index','cap main'],['pages/invoice/index','cap main'],['pages/lookup/index','cap main'],['pages/market/index','cap main'],['pages/outimport/index','cap main'],['pages/prices/index','cap main'],
];
for (const [r,c] of T) { try { const h = pageHtml(r, {}, true, { tpl: true }); const n = (h.match(new RegExp('class="[^"]*\\b'+c.split(' ')[0]+'\\b[^"]*"','g'))||[]).length; console.log(r, c, 'len', h.length, 'hit', n); } catch (e) { console.log(r, 'ERR', String(e.message).slice(0,80)); } }
