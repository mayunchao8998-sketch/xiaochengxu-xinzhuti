// 问088 L306 外部来源只读：用户上传的文件（外部来源）只能查看，问句要求按它触发写入时，程序固定回话，不进模型、不占额度。
const WRITE_RE = /(?:提交|提|生成|创建|新建|开|下|录入|写入|导入|做|建)[^，。？?\n]{0,10}(?:计划|出库|订单|草稿|入库|单)|按(?:这个|该|上面|表里|文件里)[^，。？?\n]{0,6}(?:提|出|下|做|办|开|建)|(?:照着|根据)(?:这个|该)(?:表|文件)[^，。？?\n]{0,8}(?:提|出|下|做|办|开|建|生成)/;
const TEXT = '外部来源的表只能查看，不能触发写入。';
function check(q, name) {
  if (!WRITE_RE.test(String(q || ''))) return null;
  return { text: TEXT, ext: { name: String(name || '').slice(0, 40), mode: '只读' }, scopeLine: '查了：导入表',
    alts: [{ t: '查看明细', q: '查看这份文件的明细' }, { t: '手动提计划', go: '/pages/plan/index' }] };
}
module.exports = { check, WRITE_RE, TEXT };
