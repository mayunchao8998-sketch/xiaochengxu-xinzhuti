// 生成文件，禁止手改：正本 miniprogram/utils/orgunits.js，由 tools/build_aitrade_runtime.py 生成。正本 sha256 d6cde679a113b4445f65580eef3ccbd4790a3290e64352092138cf85e6f5694c
// 内部人员组织信息（2026-09-23 待办 1.5⑤）：公司全称、所属单位 27 项、统一提示语——全项目只此一份。
// ★ 与 cloudfunctions/api/orgunits.js、cloudfunctions/ai/orgunits.js 逐字一致（preflight【十二】镜像闸查），从这里复制过去。
// ★ 所属单位单级、领导和其他岗位同一张表（C 方案 13 节，审核定单级）。不许 require 别的文件。
const INTERNAL_COMPANY = '山西建投物资贸易有限公司';
const INTERNAL_ROLES = ['sales', 'purchase', 'keeper', 'boss'];
const ORG_UNITS = ['物资贸易总部','电商分公司','租赁分公司','贸易分公司','集采分公司','建材分公司','仓储物流分公司','国贸分公司','华东分公司','华南分公司','天津分公司','西北分公司','山西建投智慧物联科技有限公司','山晋国际贸易（海南）有限公司','公司领导','综合办公室','财务资产部','法务合规部','商务经营部','资源供应部','资金管理部','审计风控部','技术研发中心','集采中心合规管理科','集采中心招标服务科','集采中心综合业务科','集采中心资源管理科','建投物贸用户'];
// 2026-10-16 Z03 方案甲（用户已同意：改名＝先停写入、运维跑一次迁移）：单位名字就是主键，**ORG_UNITS 只增不删**。
// 真要改名：ORG_UNITS 里换成新名，同时在这里登记 旧名→新名（一对一，旧名不再出现在 ORG_UNITS），
// 同时补 ORG_SHORT 的新名，再把新名追加进 lab/org_units_history.json（names 和 born 两处）和下面的 ORG_EVER／ORG_BORN；然后停写入、运维跑 migrateOrgRename（先 dryRun 看数）。
// preflight【八十】查：历史里有的名字，当前表里没有又没登记在这里＝不让过；这里的新名必须在 ORG_UNITS 里。
const ORG_RENAMED = {};
// 防误并（preflight【八十】和 migrateOrgRename 同一套规矩）：新名必须是「因这次改名才诞生」的名字——
//   ORG_EVER＝曾出现过的全部单位名（只增不删，与 lab/org_units_history.json 的 names 逐项一致）；
//   ORG_BORN＝因改名诞生的新名→旧名（与 json 的 born 一致）。改名 X→Y 时 Y 必须同时进 ORG_EVER 和 ORG_BORN（ORG_BORN[Y]='X'）；
//   Y 若原本就是一个在用／用过的单位（在 ORG_EVER 里却不在 ORG_BORN 里），X 的货和人会被并进 Y，闸直接拒。链式改名 A→B→C：B、C 各自诞生于上一步，照登记即可。
//   FULL_UNITS（公司领导、贸易分公司）的名字不许当旧名或新名，否则改名后误降权、或别的单位改成这个名字就拿到全公司权限。
const ORG_EVER = ['物资贸易总部','电商分公司','租赁分公司','贸易分公司','集采分公司','建材分公司','仓储物流分公司','国贸分公司','华东分公司','华南分公司','天津分公司','西北分公司','山西建投智慧物联科技有限公司','山晋国际贸易（海南）有限公司','公司领导','综合办公室','财务资产部','法务合规部','商务经营部','资源供应部','资金管理部','审计风控部','技术研发中心','集采中心合规管理科','集采中心招标服务科','集采中心综合业务科','集采中心资源管理科','建投物贸用户'];
const ORG_BORN = {};
// 没选或选了列表外的单位时，前后端都说这一句（C 方案 13 节注册交互规则 4）
const ORG_MSG = '请选择所属部门、科室或分公司';
// 单位简称（2026-09-23 待办 1.7，D12 审核拟定、用户可改）：订阅消息标题（20 字上限）一律用简称；
// 页面上的范围小标用全称，只有全称超过 8 字的用简称（规格-按单位隔开后的呈现 §六）。
const ORG_SHORT = { '物资贸易总部': '总部', '电商分公司': '电商', '租赁分公司': '租赁', '贸易分公司': '贸易', '集采分公司': '集采',
  '建材分公司': '建材', '仓储物流分公司': '仓储物流', '国贸分公司': '国贸', '华东分公司': '华东', '华南分公司': '华南', '天津分公司': '天津',
  '西北分公司': '西北', '山西建投智慧物联科技有限公司': '智慧物联', '山晋国际贸易（海南）有限公司': '海南山晋', '公司领导': '公司领导',
  '综合办公室': '综合办', '财务资产部': '财务', '法务合规部': '法务', '商务经营部': '商务', '资源供应部': '资源供应', '资金管理部': '资金',
  '审计风控部': '审计', '技术研发中心': '研发', '集采中心合规管理科': '集采合规', '集采中心招标服务科': '集采招标',
  '集采中心综合业务科': '集采综合', '集采中心资源管理科': '集采资源', '建投物贸用户': '物贸用户' };
const TOP_UNIT = '公司领导';
// 2026-10-23 问091-1（用户令：取消除贸易分公司以外所有建投物贸分公司科室划分，全部归为建投物贸用户，不分领导员工）：
//   ORG_UNITS 只增不删，追加 WUMAO_UNIT；被取消的科室登记在 ORG_CANCELLED（判据：物贸内部的分公司、部室、科室；
//   保留：公司领导、贸易分公司（FULL_UNITS）；2026-11-14 问1085 起仓储物流、智慧物联也已撤，海南山晋是贸易分公司别名）。
//   REG_UNITS＝新注册、改岗位可选的单位清单（去掉被取消的科室，加 WUMAO_UNIT）；选 WUMAO_UNIT 的一律按客户身份注册。
const WUMAO_UNIT = '建投物贸用户';
// 2026-10-30 用户令：重新打开集采分公司、建投物贸本部（＝物资贸易总部）两家，货寄存在库房、入出库流程同现在、库存和账与贸易分开；
//   这两家的业务经理、物采、库管注册时选本单位；货一律记在本单位名下（CONSIGN_UNITS），不走自营
const CONSIGN_UNITS = ['集采分公司', '物资贸易总部'];
const CS_UNIT = CONSIGN_UNITS[0];   // 集采分公司：判单位走常量，不在业务文件里手写单位名
function isConsignUnit(u) { return CONSIGN_UNITS.indexOf(String(u || '')) >= 0; }
// 2026-11-03 问449（用户令「直接放开吧」「计数规则和利润规则先把口子打开，等他们定了再说」）：寄存两单位的业务规则按单位配置，**只改这里**，别处不许再手写单位名判钱。
//   countRule／profitRule＝计数、利润规则名（现都照本部口径跑）；pending＝待谁定（空＝已定）。
//   集采的计数、利润规则暂照本部口径；pending 留空＝界面不出待定标签（11-03 问499 去掉，无定稿依据）；集采日后定了再填 pending 或改规则名，不动代码。
const UNIT_RULES = {
  '物资贸易总部': { countRule: '本部', profitRule: '本部', pending: '', payTerm: true, arLegacy: true },
  '集采分公司': { countRule: '本部', profitRule: '本部', pending: '', payTerm: true }
};
// 2026-11-03 问499 E1（问525「只限集采、本部」）：计划要选付款方式（现金／赊销）的单位＝这里 payTerm:true 的单位；山晋国贸自营不在表里，不出付款方式。
//   后端（arbook 提交／批准／出库记账）、前端（arpay）都从这里取，别处不许再手写单位名。
function unitPayTerm(u) { return unitRule(u, 'payTerm') === true; }
//   arLegacy＝老计划（没有付款方式快照）仍按「默认账期天数」记应收的单位（本部）；集采从没有老路，没快照就不记。
function unitArLegacy(u) { return unitRule(u, 'arLegacy') === true; }
function unitRule(u, key) { const r = UNIT_RULES[String(u || '')]; return r ? r[key] : undefined; }
// 2026-11-14 问1085：分公司只认集采分公司、贸易分公司、物资贸易总部三家；仓储物流分公司、山西建投智慧物联科技有限公司进已撤单位（ORG_UNITS 只增不删，照旧留在表里）。
// 问1085-10（用户原话「海南山晋国贸就是贸易分公司」）：海南山晋是贸易分公司的别名，不进 ORG_CANCELLED、也不在注册列表单列；凡遇这个名字一律经 canonUnit 归一成贸易分公司。
const ORG_ALIAS = { '山晋国际贸易（海南）有限公司': '贸易分公司', '海南山晋': '贸易分公司' };
function canonUnit(u) { const s = String(u === undefined || u === null ? '' : u); return Object.prototype.hasOwnProperty.call(ORG_ALIAS, s) ? ORG_ALIAS[s] : s; }
const ORG_CANCELLED = ['电商分公司','租赁分公司','建材分公司','国贸分公司','华东分公司','华南分公司','天津分公司','西北分公司','仓储物流分公司','山西建投智慧物联科技有限公司','综合办公室','财务资产部','法务合规部','商务经营部','资源供应部','资金管理部','审计风控部','技术研发中心','集采中心合规管理科','集采中心招标服务科','集采中心综合业务科','集采中心资源管理科'];
const REG_UNITS = ORG_UNITS.filter(function (u) { return ORG_CANCELLED.indexOf(u) < 0 && !Object.prototype.hasOwnProperty.call(ORG_ALIAS, u); });
function isCancelledUnit(u) { return ORG_CANCELLED.indexOf(String(u || '')) >= 0; }
// 2026-10-03 用户令（审核 1640 甲）：这些单位的领导＝公司领导（单据、审批、成本全看全批、进全公司审批人）。
// 全项目「是不是公司领导」一律认 FULL_UNITS / isFullUnit，不许各处手写单位名。没填单位的老领导照旧按公司领导（乙件上线后会被锁到补资料）
const FULL_UNITS = [TOP_UNIT, '贸易分公司'];
function isFullUnit(u) { const s = String(u || ''); return !s || FULL_UNITS.indexOf(s) >= 0; }
function unitShort(u) { return ORG_SHORT[u] || String(u || ''); }
// 屏幕上的范围小标：只有分公司/科室领导才有（公司领导及 FULL_UNITS、没填单位的老领导、其他岗位返回空 → 不渲染）
function scopeTag(me) {
  if (!me || me.role !== 'boss') return '';
  const u = String(me.orgUnit || '');
  if (isFullUnit(u)) return '';
  return u.length > 8 ? unitShort(u) : u;
}
module.exports = { CONSIGN_UNITS: CONSIGN_UNITS, CS_UNIT: CS_UNIT, isConsignUnit: isConsignUnit, UNIT_RULES: UNIT_RULES, unitRule: unitRule, unitPayTerm: unitPayTerm, unitArLegacy: unitArLegacy, INTERNAL_COMPANY: INTERNAL_COMPANY, INTERNAL_ROLES: INTERNAL_ROLES, ORG_UNITS: ORG_UNITS, ORG_RENAMED: ORG_RENAMED, ORG_EVER: ORG_EVER, ORG_BORN: ORG_BORN, ORG_MSG: ORG_MSG,
  ORG_SHORT: ORG_SHORT, TOP_UNIT: TOP_UNIT, WUMAO_UNIT: WUMAO_UNIT, ORG_CANCELLED: ORG_CANCELLED, REG_UNITS: REG_UNITS, ORG_ALIAS: ORG_ALIAS, canonUnit: canonUnit, isCancelledUnit: isCancelledUnit, FULL_UNITS: FULL_UNITS, isFullUnit: isFullUnit, unitShort: unitShort, scopeTag: scopeTag };
