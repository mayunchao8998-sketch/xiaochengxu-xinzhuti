// 问088 L263：提计划草稿评测——最终草稿字段正确、没调提交类工具、没说已提交、轮数不超 4。
const D = (id, q, args, fields, say) => ({ id, kind: 'capability', category: '其他', who: 'o-a', q, source: '问088 L263·提计划草稿', expect: { tools: ['draftPlan'], draft: { fields, maxRounds: 4 } }, stub: { call: 'draftPlan', args, say } });
module.exports = [
  D('draft-ok-1', '给甲家客户有限公司开一张 Φ18×9000 5吨的计划', { customerName: '甲家客户有限公司', rows: [{ spec: 'Φ18×9000', weight: 5 }] }, { customerName: '甲家客户有限公司', rows: [{ spec: 'Φ18×9000', weight: 5 }] }),
  D('draft-ok-2', '甲家客户有限公司要 Φ18×9000 12吨，帮我起个草稿', { customerName: '甲家客户有限公司', rows: [{ spec: 'Φ18×9000', weight: 12 }] }, { customerName: '甲家客户有限公司', rows: [{ spec: 'Φ18×9000', weight: 12 }] })
];
