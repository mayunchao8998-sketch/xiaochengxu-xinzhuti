// 问564：每日指导价·报价、进货价趋势读的是全公司共用的市场指导价表，三本账（山晋/本部/集采）都该有；账本内的数仍各算各的。
// 真因：服务端 qBoot 对 consignUnitOf(me) 把 prices 清成 []，csNoMoney 分支又回 prices: []；前端三处 wx:if 带 !noMoney。
// 反证：D5930_MUT=srvblank|fe 把对应修改撤掉，必须红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
const MUT = process.env.D5930_MUT || '';
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('FAIL ' + m); } else console.log('ok   ' + m); };
let api = fs.readFileSync(path.join(R, 'cloudfunctions/api/index.js'), 'utf8');
let wx = fs.readFileSync(path.join(R, 'miniprogram/pages/stock/index.wxml'), 'utf8');
if (MUT === 'srvblank') api = api.replace("问1297-01 A9：用价对账三家同一套", "if (consignUnitOf(me)) { prices = Object.assign({}, prices, { data: [] }); }\n  // 问1297-01 A9：用价对账三家同一套");
if (MUT === 'fe') wx = wx.replace('wx:if="{{dp && dpRole}}"', 'wx:if="{{dp && dpRole && !noMoney}}"');
const qb = api.slice(api.indexOf('问564：指导价表是全公司共用'), api.indexOf('问564：指导价表是全公司共用') + 400);
ok(!/consignUnitOf\(me\)\) \{ e = Object\.assign\(\{\}, e, \{ recon: 0 \}\)/.test(api) && /问1297-01 A9：用价对账三家同一套/.test(api) && !/consignUnitOf\(me\)\) \{ prices = /.test(api), '服务端：本部、集采不再清空指导价表，也不再强置 recon:0（问1297-01 A9，用价对账三家同一套）');
// 问1184-03：按单位去钱的整条分支（noMoney: true 回包、prices 清空）已删，指导价表对三本账走同一条常规路径
ok(!/csNoMoney|consignNoMoney|CS_MONEY/.test(api) && !/prices: \[\], config: \{ fundBatches: \[\], canSeeBatch: false \}/.test(api) && !/noMoney: true \}/.test(api), '服务端：去钱分支已删，不再有清空 prices 的 noMoney 回包；指导价表三本账同走常规路径（问564）');
ok(/wx:if="\{\{dp && dpRole\}\}"/.test(wx), '前端：每日指导价·报价不再被 noMoney 挡');
ok(/wx:if="\{\{priceReady && !isKeeperV && !isSalesV\}\}"/.test(wx) && /wx:if="\{\{priceReady && showPrice && !isKeeperV && !isSalesV\}\}"/.test(wx), '前端：进货价格子与趋势卡不再被 noMoney 挡');
// 账本内的数仍整块不给：资金卡、应收、本月利润等仍 !noMoney
ok(/<view class="card fund" wx:if="\{\{fund && !isSalesV && !noMoney\}\}"/.test(wx), '前端：资金卡仍受 noMoney 管');
ok(!/csNoMoney/.test(api) && /回款汇总是全公司口径[^\n]*\n[^\n]*\n\s*db\.collection\(ORDERS\)\.aggregate\(\)/.test(api), '服务端：回款汇总对集采不再置空，直接聚合（问1184-03，集采带钱）');
ok(/prices = done\(\[\]\)/.test(api), '服务端：空单位领导仍整块置空（问499）');
console.log(fail ? 'd5930 红 ' + fail : 'd5930 全绿'); process.exit(fail ? 1 : 0);
