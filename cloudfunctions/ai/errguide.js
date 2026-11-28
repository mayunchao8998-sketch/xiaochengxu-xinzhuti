// -*- coding: utf-8 -*-
// 问227 第 3 步：工具查询出错时给下一步指引（不是只丢一句「现在查不到」）。纯程序，不调模型，不带任何数字。
// 指引来自固定词：缩小范围、稍后重问、联系运维；工具中文名取 assistant 的 INTENT_CN 同口径的短名。
'use strict';
const NAME = { getSales: '销售', getMargin: '毛利', getOutbound: '出库', getStock: '库存', getReceivables: '欠款', getUnbilled: '未开票', getCustOverview: '客户全貌', getPlanProgress: '在途计划', getCustomer: '客户档案', getPriceCheck: '价格核对', getInboundBatches: '入库批次', getPrices: '价格',
  // 问599：程序直答的能力（不进 TOOLS），出错时同样按中文短名说
  'cap:freight': '运费', 'cap:weigh': '磅单照片', 'cap:binder': '单据拍齐情况', 'cap:edit': '改数记录', 'cap:adopt': 'AI 采纳率', 'cap:goal': '目标进度', 'cap:yoy': '同比' };
// 问262-5：「不是没有数据」只在工具真的报错时说（opt.error===true，由工具异常的 catch 传入）；没传、或查到的结果为空，一律只说「还没有。」，不替没查出来的东西打包票
// 问262-3：guide 本身绝不抛错（外层兜底成固定句），固定句、指引句都不带数字
const FALLBACK = '这次没查出来。请过一会儿重问一次，还是不行，请联系运维看一下。';
function guide(tool, args, opt) {
  try {
    const nm = NAME[tool] || '这一项';
    if (!(opt && opt.error === true)) return nm + '还没有。';
    const a = args || {};
    const narrow = (a.from || a.to) ? '换成更短的一段时间' : (a.party || a.sales) ? '只问一个月' : '指定一个月或一个客户';
    return nm + '这次没查出来，不是没有数据。可以：先' + narrow + '再问一次；过一会儿重问一次；还是不行，请联系运维看一下。';
  } catch (e) { return FALLBACK; }
}
// 问262-3：工具出错的留痕记录（进 ailogs 的 calls）：只记工具名和脱了数字的原因，不带金额、吨数、单号、耗时等任何数字
const scrub = s => String(s == null ? '' : s).replace(/[0-9０-９]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
function logRec(tool, err) {
  try { return { toolError: true, tool: String(tool || '').replace(/[0-9]/g, ''), why: scrub(err && err.message) }; }
  catch (e) { return { toolError: true, tool: '', why: '' }; }
}
// 是不是该用指引的错：整库不可用 AIDOWN 之类仍走原来的总兜底
const isDown = e => !!e && (e.message === 'AIDOWN' || /AIDOWN/.test(String(e.message || '')));
module.exports = { guide, logRec, isDown, NAME, FALLBACK };
