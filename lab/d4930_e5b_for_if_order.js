// d4930 · 续合并3（审核令 11-01）：e5b 展开器须和小程序一致——同一元素既有 wx:for 又有 wx:if 时，先展开 for、再对每项判 if。
// 夹具（seg 取 todo 才进待审块）：components/pg-approve/index.wxml 第 47 行待审卡（wx:for="{{list}}" wx:for-item="p" wx:if="{{p.abnK || normOpen || !abnN}}"）。
// 反证：E5B_OLD_ORDER=1（改回旧顺序：if 在 for 外按外层作用域判，p 取不到）须红。跑法 node lab/d4930_e5b_for_if_order.js
const { pageHtml } = require('./e5b_expand.js');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const base = { seg: 'todo', loading: false, abnN: 1, normN: 1, normOpen: false };
const list = [{ _id: 'a1', schemeCode: 'PLN-ABN-1', abnK: 'x', abnT: '异常', abnC: 'r' }, { _id: 'n1', schemeCode: 'PLN-NORM-2', abnK: '' }];
const h = pageHtml('components/pg-approve/index', Object.assign({ list }, base));
ok(/PLN-ABN-1/.test(h), '异常单待审卡渲出来（abnK 为真）');
ok(!/PLN-NORM-2/.test(h), '正常单在 normOpen 为假、abnN 非零时按项判 if 被折叠');
const h2 = pageHtml('components/pg-approve/index', Object.assign({ list }, base, { normOpen: true }));
ok(/PLN-ABN-1/.test(h2) && /PLN-NORM-2/.test(h2), 'normOpen 为真时两张都渲出来');
const h3 = pageHtml('components/pg-approve/index', Object.assign({ list: [list[1]] }, base, { abnN: 0 }));
ok(/PLN-NORM-2/.test(h3), '没有异常单（abnN=0）时正常单直接渲出来');
console.log(bad ? '\n❌ d4930 有 ' + bad + ' 处不对' : '\n✅ d4930 全部通过');
process.exit(bad ? 1 : 0);
