// 2026-10-04 待办 T11（返修八）
// AI 贸易 · 隔离云合成数据生成器（T11）：六岗＋多单位＋两客户公司，openid/手机号全为合成串，只用于隔离云环境导入。
// 用法：node lab/aitrade/gen_isolated_seed.js [输出路径]（默认打印到标准输出）。不连任何云，不写生产。
'use strict';
const F = require('./fixtures');
F.fresh();
// 手机号：000 开头的 11 位按序号（0000000001…），不在任何真实号段内；生成后断言唯一
const users = F.people().map((u, i) => Object.assign({}, u, { phone: '000' + String(i + 1).padStart(8, '0'), synthetic: true }));
if (new Set(users.map(u => u.phone)).size !== users.length || users.some(u => !/^000\d{8}$/.test(u.phone))) throw new Error('合成手机号必须唯一且 000 开头');
const allIds = [];   // 2026-10-04 待办 T11（返修九）：当前、旧、退役、撤销 openid 全部参与唯一判定
users.forEach(u => { [u._openid, u.uid, u.oldOpenid].concat(u.retiredOpenids || [], u.revokedOpenids || []).filter(Boolean).forEach(x => allIds.push(x)); });
users.forEach(u => { if (!(u._openid || u.uid)) throw new Error('合成账号缺 openid：' + JSON.stringify(u).slice(0, 60)); });
if (new Set(allIds).size !== allIds.length) throw new Error('合成 openid（含旧／退役／撤销）必须全局唯一');
const config = F.S.ai_trade_config[0];
// 隔离云里默认关：总开关 false、岗位全关，由验证人逐步手动打开；不得带真实密钥
// 顶层 _env：导入工具/操作人先比对环境名，非隔离云白名单一律不导（见操作卡「导入前」）
const seed = { _env: 'isolated-only', _note: '合成数据，仅隔离云；禁止导入生产。导入后 ai_trade_config.CONFIG 保持 enabled=false，验证时逐项打开。',
  users: users, ai_trade_config: [Object.assign({}, config, { enabled: false, roles: { boss: false, sales: false, purchase: false, keeper: false, guest: false, admin: false } })],
  aiconfig: [{ _id: 'CONFIG', enabled: false, guestEnabled: false }] };
const out = JSON.stringify(seed, null, 2);
if (process.argv[2]) require('fs').writeFileSync(process.argv[2], out + '\n'); else process.stdout.write(out + '\n');
