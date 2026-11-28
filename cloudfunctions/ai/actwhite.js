// 问088 L308 动作白名单：运维按岗位（业务经理／物采／库管）开关 AI 的「通知」「生成草稿」；提交、审批、出库固定不开放（不可开）。
// 配置在 aiconfig/CONFIG.actionWhite，默认全开（等于现状）。
const ROLES = ['sales', 'purchase', 'keeper'];
const KEYS = ['notify', 'draft'];
const FIXED = ['提交', '审批', '出库'];
function normalize(raw) {
  const out = {};
  ROLES.forEach(r => {
    const o = (raw && raw[r]) || {};
    out[r] = {};
    KEYS.forEach(k => { out[r][k] = o[k] !== false; });
  });
  return out;
}
// 运维改配置：只收白名单里的岗位和键，值必须是布尔
function merge(cur, patch) {
  const out = normalize(cur);
  if (!patch || typeof patch !== 'object') return out;
  ROLES.forEach(r => { const o = patch[r]; if (!o || typeof o !== 'object') return; KEYS.forEach(k => { if (typeof o[k] === 'boolean') out[r][k] = o[k]; }); });
  return out;
}
const on = (white, role, key) => !(white && white[role] && white[role][key] === false);
// 程序固定拒答：问句是在叫 AI 直接提交／审批／出库（不是在问）
const OBJ = '(?:出库单?|出库申请|这张单|该单|这单|审批单?|单子)';
const VERB = '(?:提交|批准|审批通过|审批掉|通过审批)';
const ACT = new RegExp('(?:' + OBJ + '[^，。？?！!\\n]{0,6}' + VERB + '|' + VERB + '[^，。？?！!\\n]{0,6}' + OBJ + '|(?:办理出库|执行出库|确认出库|直接出库))(?:了|掉|吧|一下)?[。！!]*$');
const ASKING = /吗|嘛|多少|哪|什么|怎么|如何|为什么|是否|能不能|可不可以|[？?]/;
const TEXT = '提交需要您在出库页点。';
function submitAsk(q) { const s = String(q || '').trim(); return ACT.test(s) && !ASKING.test(s); }
module.exports = { ROLES, KEYS, FIXED, normalize, merge, on, submitAsk, TEXT };
