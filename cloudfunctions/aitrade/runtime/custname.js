// 生成文件，禁止手改：正本 cloudfunctions/ai/custname.js，由 tools/build_aitrade_runtime.py 生成。正本 sha256 e31a0a1d5659b9537ae4fd8d3d94acc7131586acfa3f2c1861661839f2f0ee5c
// 人员怎么称呼（2026-09-23 总表 D13，用户本人定，覆盖 D7「客户只显示公司名」和 D11；原 1.8 的那一份就地改）
// ★ 全小程序、全云函数显示「一个人」只走这一份；preflight【三十三】有闸防手拼（「公司 · 姓名」只许这里拼）。
// ★ 与 cloudfunctions/api、export、ai、dailyExportMail 下的 custname.js 逐字一致（preflight【十二】镜像闸），从这里复制过去。
// ★ 只改「这个人怎么称呼」，不改谁能看到谁：客户看内部人员仍只见岗位（那一层在服务端 stateView / 白名单里，不在这里）。
// ★ 单据上的购货单位（party / customerName）是交易主体、不是人，仍是公司全称——custOf 不变。不许 require 别的文件。
//
// 规则：已注册客户 →「公司 · 姓名」（公司为空的老客户 →「未填公司的客户 · 姓名」；没姓名 → 只公司）；
//       闻喜库 →「闻喜库」；内部岗（领导 / 库管 / 物采 / 业务经理 / 运维）→「所属单位 · 姓名」，单位为空的老账号只显示姓名。
const NO_CO = '未填公司的客户';
const WENXI = '闻喜库';
const SELF = '客户自助';
const DOT = ' · ';

function s_(v) { return String(v == null ? '' : v).trim(); }
// 已经是拼好的「x · y」就不再拼第二遍（服务端给过 label、页面又过一遍时）
function done_(n) { return n.indexOf(DOT) > 0; }

// 一个人怎么显示：name 姓名、role 岗位、company 客户公司、orgUnit 内部所属单位
function whoLabel(name, role, company, orgUnit) {
  const n = s_(name);
  if (role === 'wenxi') return WENXI;
  if (n && done_(n)) return n;
  if (role === 'guest') {
    const c = s_(company) || NO_CO;
    return n ? c + DOT + n : c;
  }
  const u = s_(orgUnit);
  return u && n ? u + DOT + n : n;
}
// 计划 / 单据上的客户（购货单位）：只认公司名（customerName / party），不拿提交人姓名兜底
function custOf(doc) {
  const c = s_(doc && (doc.customerName || doc.party || doc.company));
  return c || NO_CO;
}
// 经办人 / 批准人字段：老数据「客户自助（张三）」→「公司 · 张三」；新数据「客户自助」+ 另存的姓名 →「公司 · 姓名」，
// 没存姓名 →「公司（客户自助）」。别的（内部人名）：给了 people 名录就按名录补单位，没给原样。
// people：{ 姓名: { role, orgUnit, company } }（服务端 peopleDir 给，同名不同单位的不收，免得标错）
function opLabel(op, company, name, people) {
  const s = s_(op);
  const m = /^客户自助（(.*)）$/.exec(s);
  if (s === SELF || m) {
    const n = s_(m ? m[1] : name);
    if (n) return whoLabel(n, 'guest', company);
    const c = s_(company);
    return c ? c + '（' + SELF + '）' : SELF;
  }
  return nameLabel(s, people);
}
// 只存了姓名字符串的地方（经办人、审批人、日志里的 by）：按名录补单位 / 公司；名录里没有的原样
function nameLabel(name, people) {
  const n = s_(name);
  if (!n || done_(n)) return n;
  const p = people && Object.prototype.hasOwnProperty.call(people, n) ? people[n] : null;
  return p ? whoLabel(n, p.role, p.company, p.orgUnit) : n;
}

// 客户自己点的（出提货单等）存经办人：「客户自助（姓名）」——标明是客户自助、也记得是谁；显示时 opLabel 出「公司 · 姓名」
function selfOp(name) {
  const n = s_(name);
  return n ? SELF + '（' + n + '）' : SELF;
}
// 名录：从账号列表建 { 姓名: { role, orgUnit, company } }；同名不同人（单位 / 公司 / 岗位不同）的不收，免得张冠李戴
function buildPeople(users) {
  const dir = {}, clash = {};
  (users || []).forEach(function (u) {
    const n = s_(u && u.name);
    if (!n) return;
    const v = { role: String(u.role === 'settle' ? 'keeper' : (u.role || '')), orgUnit: s_(u.orgUnit), company: s_(u.company) };
    const o = dir[n];
    if (o && (o.role !== v.role || o.orgUnit !== v.orgUnit || o.company !== v.company)) clash[n] = true;
    dir[n] = v;
  });
  Object.keys(clash).forEach(function (n) { delete dir[n]; });
  return dir;
}

module.exports = { NO_CO: NO_CO, WENXI: WENXI, SELF: SELF, DOT: DOT, whoLabel: whoLabel, custOf: custOf, opLabel: opLabel, nameLabel: nameLabel,
  selfOp: selfOp, buildPeople: buildPeople };
