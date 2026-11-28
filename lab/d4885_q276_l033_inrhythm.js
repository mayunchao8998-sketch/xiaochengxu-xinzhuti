// -*- coding: utf-8 -*-
// d4885 · 问276 L033（问308 瘦身：inRhythm 按题路由已删，此处只留工具说明层）：getShipShift 说明写明只管发货、进货看 getInboundBatches。
// 反证：D4885_MUT=olddesc 去掉说明里的括注 → ①红。
// 末行「共 N 项，通过 M，失败 K」。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const MUT = process.env.D4885_MUT || '';
const fs = require('fs'), path = require('path');
let srcA = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/assistant.js'), 'utf8');
if (MUT === 'olddesc') srcA = srcA.replace('（只管发货，进货看 getInboundBatches）', '');   // 问1081-30：问1004-137/138 把说明改成「出货变了：…」后锚点失效，说明补回括注，撤修锚点跟着换
const { ai, as, seed, fake, asst } = require('./d2050_common');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
(async () => {
  ok(/只管发货/.test(srcA.match(/getShipShift:[^\n]*/)[0]) && /getInboundBatches/.test(srcA.match(/getShipShift:[^\n]*/)[0]), '①getShipShift 说明写明只管发货、进货看 getInboundBatches');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
