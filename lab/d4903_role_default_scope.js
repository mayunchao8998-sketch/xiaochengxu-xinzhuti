// -*- coding: utf-8 -*-
// 问261-2／261-5 演练：认人认岗——逐岗核默认数据范围与工具禁区；记忆只作用于本人（默认仓偏好另见 d3763）。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { S } = require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const data = require(path.join(AI, 'data.js'));
const asst = require(path.join(AI, 'assistant.js'));
const MEM = require(path.join(AI, 'memory.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

(async function () {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.orders = [
    { _id: 'a', mode: 'out', salesOpenid: 'o-s1' },
    { _id: 'b', mode: 'out', salesOpenid: 'o-s2' },
    { _id: 'c', mode: 'out', salesOpenid: 'o-s3' }
  ];
  S.plans = [{ _id: 'p1', salesOpenid: 'o-s1' }, { _id: 'p2', salesOpenid: 'o-s2' }, { _id: 'g1', companyKey: 'K1' }, { _id: 'g2', companyKey: 'K2' }];
  const ids = async (fn, me) => (await fn(me)).map(x => x._id).sort().join(',');
  // 一、默认数据范围
  ok(await ids(data.scopedOrders, { role: 'sales', _openid: 'o-s1' }) === 'a', '业务经理默认只看本人名下的单');
  ok(await ids(data.scopedPlans, { role: 'sales', _openid: 'o-s1' }) === 'p1', '业务经理默认只看本人名下的计划');
  // 2026-11-03 问499 全量新红：没填单位的领导已是空范围，原夹具意在「公司领导」，补上单位
  ok(await ids(data.scopedOrders, { role: 'boss', orgUnit: '公司领导', _openid: 'o-b' }) === 'a,b,c', '公司领导默认看全部');
  ok(await ids(data.scopedOrders, { role: 'admin', _openid: 'o-a' }) === 'a,b,c', '运维默认看全部');
  ok(await ids(data.scopedPlans, { role: 'guest', _openid: 'o-g', companyKey: 'K1' }) === 'g1', '客户只看本公司的计划');
  ok(await ids(data.scopedPlans, { role: 'guest', _openid: 'o-g' }) === '', '没绑公司的游客计划范围为空');
  ok(await ids(data.scopedPlans, { role: 'sales', _openid: 'o-none' }) === '', '没有挂名下的业务经理什么都看不到（不按名字认）');
  // 二、各岗位工具禁区
  const names = r => asst.toolsFor(r, { role: r }).map(t => t.name);
  const has = (r, t) => names(r).indexOf(t) >= 0;
  ok(has('sales', 'getCredit') && has('sales', 'getBizSummary') && !has('keeper', 'getCredit') && !has('purchase', 'getCredit') && !has('guest', 'getCredit'), '业务经理有额度（问736 只读）、有经营汇总工具（问737 开，只算本人名下）；库管、物采、客户没有额度');
  ok(!has('keeper', 'getReceivables') && !has('keeper', 'getPurchasePrice') && !has('keeper', 'getCredit'), '库管没有欠款、进价、额度工具');
  ok(!has('purchase', 'getReceivables') && !has('purchase', 'getCredit'), '采购没有欠款、额度工具');
  ok(has('boss', 'getCredit') && has('admin', 'getCredit'), '额度只给领导和运维');
  ok(!has('guest', 'getCredit') && !has('guest', 'getReceivables') && !has('guest', 'getOutbound') && !has('guest', 'getPurchasePrice'), '游客没有额度、欠款、出库、进价工具');
  ok(names('customer').length === 0, '客户岗没有任何数据工具');
  ok(!has('keeper', 'draftPlan') && !has('purchase', 'draftPlan'), '库管、采购不能起草计划');
  // 三、记忆只认本人
  ok(MEM.canUse({ role: 'sales', _id: 'u1' }) && !MEM.canUse({ role: 'guest', _id: 'u2' }) && !MEM.canUse({ role: 'customer', _id: 'u3' }), '记忆：内部岗位可用，游客和客户不可用');
  ok(MEM.OTHER_RE.test('别人记了什么') && MEM.OTHER_RE.test('王甲让你记的是什么'), '记忆：问别人记了什么必拦');
  console.log(bad ? ('\n❌ d4903 有 ' + bad + ' 处不对') : '\n✅ d4903 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
