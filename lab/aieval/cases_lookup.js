// -*- coding: utf-8 -*-
// 问088 L123 L136：给了单号必须先查（核调用参数带单号）；短单据审批类一次调用。
//   两道题都用 getApprovals 带 code 查单据；坏桩（不调工具直接答）必须判不过。
const mk = (id, who, q, extra) => Object.assign({ id, kind: 'capability', category: '其他', who, q, source: '问088 L123 L136·单号先查', expect: { tools: ['getApprovals'], lookupFirst: true, oneCall: true }, stub: { call: 'getApprovals', args: { code: 'SJTH-202609-011' } } }, extra || {});
module.exports = [
  mk('lookup-code-sales', 'o-sA', 'SJTH-202609-011 待审批的计划是这张吗'),
  mk('lookup-code-boss', 'o-bT', '待审批的 SJTH-202609-011 现在怎么样')
];
