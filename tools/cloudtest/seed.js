// 2026-09-27 V3（第十二轮；Codex 第十一轮 §二「测试身份矩阵」）：隔离云测试的合成账号种子。只写 users 一个集合，_id 一律 seed_ 开头、带 seed 标记，重跑按 _id 覆盖不叠加。
//  环境 ID 从 --env 传，第一步就核白名单：不在白名单直接退出 1，连 SDK 都不初始化、一条不写。白名单只放测试环境（云测试-环境记录-20260927.md）。
//  账号矩阵：两家客户公司（甲公司主账号 + 员工、乙公司主账号）、两个同岗业务经理（电商 / 贸易分公司）、一对同名业务经理（在职 + 离职）、
//  两组领导 / 部门（电商分公司领导、贸易分公司领导）+ 公司领导、物采、库管、闻喜库、运维。
//  openid：--openids 指一个 JSON（{ 账号键: 测试人员在测试 AppID 下的 openid }），没给的用占位 seed-o-<键>（只当对手方数据，登不上）。
//  业务单据不在这里造：计划、订单、存货单由测试人员按用例在测试版里走真流程生成。
// 用法：TENCENTCLOUD_SECRETID=… TENCENTCLOUD_SECRETKEY=… node tools/cloudtest/seed.js --env <测试云环境 ID> [--openids 映射.json] [--dry]
const path = require('path');
const fs = require('fs');

const ENV_ALLOW = ['cloud1-d9gdwe3szfcb6652b'];
const SEED_TAG = 'v3-20260927';
const CO_A = '合成测试甲建材有限公司', CO_B = '合成测试乙商贸有限公司';
const INTERNAL_COMPANY = '山西建投物资贸易有限公司';

// 与 cloudfunctions/api/index.js normCompanyKey 同一算法（NFKC、去附加符 / 格式符 / 空白、小写）
function normCompanyKey(str) {
  let x = String(str == null ? '' : str);
  x = x.normalize('NFKC').replace(/[\p{Mn}\p{Me}\p{Cc}\p{Co}ﾠ]/gu, '');
  x = x.replace(/[！-～]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0); });
  x = x.replace(/　/g, ' ');
  x = x.replace(/[\p{Cf}ㅤᅟᅠ⠀͏᠎]/gu, '');
  x = x.replace(/\s+/g, '');
  return x.trim().toLowerCase();
}

// 键, 姓名, 岗位, 状态, 单位, 客户公司, 客户身份；号码 100 开头（不是真实号段），全表不重
const MATRIX = [
  ['guestA1', '测客甲一', 'guest', 'active', '', CO_A, 'owner'],
  ['guestA2', '测客甲二', 'guest', 'active', '', CO_A, 'staff'],
  ['guestB1', '测客乙一', 'guest', 'active', '', CO_B, 'owner'],
  ['sales1', '测业务一', 'sales', 'active', '电商分公司'],
  ['sales2', '测业务二', 'sales', 'active', '贸易分公司'],
  ['salesDupA', '测同名业务', 'sales', 'active', '电商分公司'],
  ['salesDupR', '测同名业务', 'sales', 'retired', '电商分公司'],
  ['bossTop', '测领导总', 'boss', 'active', '公司领导'],
  ['bossE', '测领导电商', 'boss', 'active', '电商分公司'],
  ['bossT', '测领导贸易', 'boss', 'active', '贸易分公司'],
  ['purchase1', '测物采', 'purchase', 'active', '资源供应部'],
  ['keeper1', '测库管', 'keeper', 'active', '仓储物流分公司'],
  ['wenxi1', '测闻喜库', 'wenxi', 'active', ''],
  ['admin1', '测运维', 'admin', 'active', '']
];
const ROLE_LABEL = { boss: '领导', keeper: '库管', purchase: '物采', sales: '业务经理', admin: '运维', guest: '客户', wenxi: '闻喜库' };
const INTERNAL_ROLES = ['sales', 'purchase', 'keeper', 'boss'];

function docs(openids, now) {
  openids = openids || {};
  return MATRIX.map(function (m, i) {
    const key = m[0], role = m[2], guest = role === 'guest';
    const company = guest ? m[5] : (INTERNAL_ROLES.indexOf(role) >= 0 ? INTERNAL_COMPANY : '');
    return { _id: 'seed_' + key, data: {
      _openid: String(openids[key] || 'seed-o-' + key),
      name: m[1], account: '', pwdSalt: '', pwdHash: '',
      position: ROLE_LABEL[role], phone: '100000000' + String(i + 10).padStart(2, '0'), phoneVerified: true,
      role: role, status: m[3], company: company, companyKey: company ? normCompanyKey(company) : '',
      orgUnit: m[4], orgProfileGate: false, companyRole: guest ? m[6] : '',
      applyTime: now, approveBy: '种子', approveTime: m[3] === 'active' ? now : null,
      seed: SEED_TAG
    } };
  });
}

function envAllowed(env) { return ENV_ALLOW.indexOf(String(env || '')) >= 0; }

async function run(db, opt) {
  // 2026-09-28 V3 补（第十二轮；Codex 第十一轮 §二）：run 自己也核白名单，别人直接 require 调也拒写
  opt = opt || {};
  if (!envAllowed(opt.env)) throw new Error('环境 ' + (opt.env || '（没给）') + ' 不在测试白名单，不写');
  const list = docs(opt.openids, opt.now || new Date());
  const out = [];
  for (const d of list) {
    if (opt.dry) { out.push(d._id + ' ' + d.data.role + ' ' + d.data.status + '（dry，没写）'); continue; }
    await db.collection('users').doc(d._id).set({ data: d.data });
    out.push(d._id + ' ' + d.data.role + ' ' + d.data.status);
  }
  return out;
}
module.exports = { ENV_ALLOW, MATRIX, docs, envAllowed, run, normCompanyKey };

if (require.main === module) {
  const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : ''; };
  const env = arg('--env'), dry = process.argv.indexOf('--dry') > 0;
  if (!envAllowed(env)) { console.error('环境 ' + (env || '（没给）') + ' 不在测试白名单，不写，退出。白名单：' + ENV_ALLOW.join(' ')); process.exit(1); }
  let openids = {};
  if (arg('--openids')) {
    try { openids = JSON.parse(fs.readFileSync(path.resolve(arg('--openids')), 'utf8')); }
    catch (e) { console.error('openid 映射读不出来，不写：' + (e && e.message)); process.exit(1); }
  }
  const sid = process.env.TENCENTCLOUD_SECRETID, skey = process.env.TENCENTCLOUD_SECRETKEY;
  if (!dry && (!sid || !skey)) { console.error('用法：TENCENTCLOUD_SECRETID=… TENCENTCLOUD_SECRETKEY=… node tools/cloudtest/seed.js --env <测试云环境 ID> [--openids 映射.json] [--dry]'); process.exit(1); }
  const tcb = dry ? null : (process.env.SEED_TEST_SDK ? require(path.resolve(process.env.SEED_TEST_SDK)) : require('@cloudbase/node-sdk'));
  const db = tcb ? tcb.init({ env: env, secretId: sid, secretKey: skey }).database() : null;
  run(db, { env: env, openids: openids, dry: dry }).then(function (r) { console.log('环境 ' + env + '：' + r.length + ' 个账号\n' + r.join('\n')); process.exit(0); })
    .catch(function (e) { console.error('没写完，重跑（按 _id 覆盖，不会叠加）：', e && (e.errMsg || e.message)); process.exit(2); });
}
