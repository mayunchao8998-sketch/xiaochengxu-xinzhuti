// d343 · 2026-09-26 本机代码：审核 5dy / 5dz 第 53e 条——身份：注册闸挪到 exist 前、批准时再核、读失败关闭、审计没写上交分发层、打码加严、解除分原因、AI 范围打码、库里的 mine 不认
// lab/i53e/ 下是隔离审查员的复现原文（k01 k02 k03 k06 k06b k08 k12、v3 期望 j01v3 j04v3 i04v3 i05v3）。
// 只改了一处：解除现在必选原因（5dz ⑥，这些脚本写在它之前），调 adminUnbindUser 统一补了 unbindKind:'unbind'。逐个跑，要求没有 FAIL
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { execFileSync } = require('child_process');
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const run = f => { try { return execFileSync(process.execPath, [path.join(__dirname, 'i53e', f)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return String(e.stdout || '') + '\nEXIT ' + e.status; } };
const oid = t => ('o' + t + 'XXXXXXXXXXXXXXXXXXXXXXXXXXXXXX').slice(0, 28);
const call = async (o, ev) => { as(o); return api.main(ev); };
const ADM = oid('admin'), SA = oid('sales'), SB = oid('salesb'), KP = oid('keeper');
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'adm', _openid: ADM, name: '运维甲', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'b1', _openid: oid('boss'), name: '领导甲', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'sa', _openid: SA, name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'sb', _openid: SB, name: '业务乙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'kp', _openid: KP, name: '库管甲', role: 'keeper', status: 'active', phoneVerified: true }];
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults', 'reqVerify', 'customer_stock_jobs', 'customer_stock_ledger', 'switches'].forEach(c => { S[c] = []; });
}
const ticket = async o => { const r = await call(o, { action: 'bindTicket' }); return r.ok ? r.data.code : ''; };
(async () => {
  console.log('\n【d343】53e 身份');
  for (const [f, m] of [['k01_exist_bypass.js', '① 名下有驳回 / 移除 / 取消旧记录的退役、作废微信走重申：拒'],
    ['k02_readfail_register.js', '② / X13 注册各处读失败都暂停'], ['k03_cohist_nth.js', '③ 公司历史（含老账号没 companyKey 的）读失败暂停'],
    ['k12_newwx_pz_readfail.js', '② 新微信注册：名下计划 / 存货单那两读失败回「暂时办不了」'],
    ['k06_bind_audit_fail.js', '④ 绑定 / 解除审计没写上：回结果未明，不重复作废'], ['k06b_bind_unknown_trace.js', '④ 结果未明之后：查结果不回 rejected、能转运维核实'],
    ['k08_mask_shape_unit.js', '⑤ 打码按形状（去掉负向前瞻、键名也打）'],
    ['m02_audit_pending.js', '53f ④ 审计待补：坏标记（没 rec）不占名额、单独清；定时器读失败 idAudit=null'], ['m08_basis_phone.js', '53f ③ 解除原因里的手机号 / 身份证号：审计、待补标记都打码'],
    ['k11_mine_flag.js', '53f ② mine：认本人 / 搬家 / 退役，库里伪造的不透出（含 qLedger）'],
    ['j01v3_wrong_reclaim.js', 'v3 纠正 / 解除后的那台微信'], ['j04v3_rebindkind_forge.js', 'v3 换绑原因伪造'], ['i04v3_unbind_recover.js', 'v3 解除后找回'], ['i05v3_retired_reuse.js', 'v3 退役微信再用']]) {
    const out = run(f); const fails = out.match(/^\s*FAIL .*$/mg) || [];
    ok(!fails.length && !/EXIT/.test(out) && /过 \d+，红 0/.test(out), m + '（' + f + '）' + (fails.length ? '｜' + fails.slice(0, 2).join('｜').trim() : ''));
  }

  // ① 批准时再核：绕过注册闸落下的旧 pending（比如闸上线前就在排队的），领导批准时拒
  seed();
  const W = oid('wrongw');
  S.users.find(u => u._id === 'sa').revokedOpenids = [{ oid: W, from: 'wrong', at: new Date() }];
  S.users.push({ _id: 'p1', _openid: W, name: '张三', role: 'sales', status: 'pending', phoneVerified: true, orgUnit: '公司领导' });
  const rv = await call(oid('boss'), { action: 'reviewUser', id: 'p1', pass: true });
  ok(!rv.ok && rv.msg === '这个微信不能注册，请找运维' && S.users.find(u => u._id === 'p1').status === 'pending', '★ 53e-1 纠正作废的微信挂着一条待审：领导批准时再核、拒，仍待审（' + rv.msg + '）');

  // ⑥ 解除分原因
  seed();
  const u0 = await call(ADM, { action: 'adminUnbindUser', id: 'sa', basis: '换人' });
  ok(!u0.ok && u0.msg === '请选解除原因' && S.users.find(u => u._id === 'sa')._openid === SA, '★ 53e-6a 解除不选原因：「请选解除原因」，不动');
  const u1 = await call(ADM, { action: 'adminUnbindUser', id: 'sa', basis: '换人', unbindKind: 'wrong' });
  const la = S.oplogs.filter(l => l.kind === 'identityBind').pop() || {};
  const tw = await call(SA, { action: 'bindTicket' });
  ok(u1.ok && (S.users.find(u => u._id === 'sa').revokedOpenids || []).some(x => x.oid === SA && x.from === 'wrong') && la.path === 'unbind' && la.unbindKind === 'wrong' && tw.msg === '这个微信不能再绑定，请找运维',
    '★ 53e-6b 选「绑错人」：记 from:wrong、审计带 unbindKind，那台微信要码就拒（' + tw.msg + '）');
  const u2 = await call(ADM, { action: 'adminUnbindUser', id: 'sb', basis: '换手机', unbindKind: 'unbind' });
  const tb = await ticket(SB);
  S.users.push({ _id: 'm1', _openid: '', name: '空账号', role: 'sales', status: 'active', orgUnit: '公司领导' });
  const b1 = await call(ADM, { action: 'adminBindUser', id: 'm1', code: tb, basis: '当面核对' });
  const b2 = await call(ADM, { action: 'adminBindUser', id: 'sb', code: tb, basis: '当面核对' });
  const lb = S.oplogs.filter(l => l.kind === 'identityBind' && l.userId === 'sb')[0] || {};
  ok(u2.ok && lb.unbindKind === 'unbind' && b1.msg === '这个微信已被解除，只能绑回原账号' && b2.ok && S.users.find(u => u._id === 'sb')._openid === SB,
    '★ 53e-6c 选「本人不用了」：审计带 unbindKind，能要码、绑别的账号拒、绑回本账号办成（' + b1.msg + '）');

  // ⑧ 库里存的 mine 不认、不下发
  seed();
  S.orders = [{ _id: 'O1', code: 'CK0O1', mode: 'out', salesOpenid: SB, salesManager: '业务乙', orgUnit: '公司领导', party: '甲公司', voided: false, date: '2026-09-20', exported: true, wbConfirmed: true, items: [{ spec: 'Φ16×9000', weight: 10, price: 3000 }], logs: [], mine: true }];
  const da = await call(SA, { action: 'qOrderDoc', id: 'O1' });
  const acts = da.ok ? (da.data.order.acts || []).map(a => a.action || a) : [];
  const dk = await call(KP, { action: 'qOrderDoc', id: 'O1' });
  ok((!da.ok || (da.data.order.mine === false && acts.indexOf('issueSaleBill') < 0 && acts.indexOf('applyRequest') < 0)) && dk.ok && !('mine' in dk.data.order),
    '★ 53e-8 库里单据存了 mine:true：业务甲不因此成「名下」（没有开销售结算单 / 申请修改），库管拿到的单上也不带 mine（' + (da.ok ? 'mine=' + da.data.order.mine + ' acts=' + acts.join('+') : da.msg) + '）');

  // ⑦ AI 查询审计：范围里的 openid 打码（新写的、老记录读出来的都打）
  const ai = load('cloudfunctions/ai/index.js');
  const src = require('fs').readFileSync(path.join(__dirname, '../cloudfunctions/ai/index.js'), 'utf8');
  const fn = new Function('data', src.slice(src.indexOf('function aiMaskOid'), src.indexOf('// 2026-09-23 待办 4.8（L2）：查「谁查了谁的数据」')) + '; return { aiScopeOf, aiMaskScope };')({ unitScope: () => '' });
  const sc = fn.aiScopeOf({ role: 'sales', _openid: SA }), old = fn.aiMaskScope('业务经理名下:' + SA);
  ok(sc.indexOf(SA) < 0 && /业务经理名下:osal\*\*\*\*XXXX/.test(sc) && old.indexOf(SA) < 0 && !!ai, '★ 53e-7 AI 数据范围：openid 打成前 4 后 4，老记录读出来也打（' + sc + '）');

  // ── 76c 顺手收的 53f 口子（审核 5ei）：lab/i53f 下隔离复现原文，逐个跑要求无 FAIL ──
  const run53f = f => { try { return execFileSync(process.execPath, [path.join(__dirname, 'i53f', f)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return String(e.stdout || '') + '\nEXIT ' + e.status; } };
  for (const [f, m] of [['../i76d/r01_env_prefix.js', '5ej ① 「备注cloud1-<openid>」这类通配前缀：openid 照样打掉'], ['../i76d/r02_safeact.js', '5ej ② 合法动作名（exportNoticeV2、fixJH003、waiveWb）审计原样'],
    ['../i76d/r03_oldmarker_race.js', '5ei ③ 老格式补写期间又记了新的带 pid 标记：不被误清'],
    ['n01_oplog_keep_bypass.js', '5ei ① openid 塞进 cloud:// / tcb.qcloud.la 形状里：照样打掉'], ['n02_reqaudit_action.js', '5ei ② 动作名不像动作名：审计写「(非法动作名)」'],
    ['n04_bad_marker.js', '5ei ③ rec 为 null / 空串 / 0 / false 的坏标记不饿死好标记；老格式没 pid 的补完能清'], ['n06_fileid_e2e.js', '5ei ① fileID 端到端原样']]) {
    const out = run53f(f); const fails = out.match(/^\s*FAIL .*$/mg) || [];
    ok(!fails.length && !/EXIT/.test(out) && /过 \d+，红 0/.test(out), m + '（' + f + '）' + (fails.length ? '｜' + fails.slice(0, 2).join('｜').trim() : ''));
  }
  // 5ei ② 专测：动作名是怪串（不含 openid，形状那道拦不住）——reqAudit、运维分发层审计都写「(非法动作名)」
  { const crypto = require('crypto'), BADACT = 'https://evil.example/中文<b>';
    seed();
    const rid = 'r' + crypto.randomBytes(16).toString('hex');
    await call(oid('boss'), { action: BADACT, reqId: rid, a: 1 }); await call(oid('boss'), { action: BADACT, reqId: rid, a: 2 });
    await call(ADM, { action: BADACT });
    const js = JSON.stringify(S.oplogs);
    ok(js.indexOf('evil.example') < 0 && S.oplogs.some(l => l.action === '(非法动作名)'), '★ 5ei-2 动作名是怪串：审计里写「(非法动作名)」，原串一处不留（' + S.oplogs.map(l => l.action).join(',') + '）'); }
  // 5ej ② 76d：白名单——带数字的真动作名原样；28 位纯字母数字（像 openid）写成「(非法动作名)」
  { const crypto = require('crypto');
    const AL = 'o' + Array.from(crypto.randomBytes(27)).map(b => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[b % 62]).join('');
    const got = [];
    for (const act of ['exportNoticeV2', 'fixJH003', AL]) {
      seed();
      const rid = 'r' + crypto.randomBytes(16).toString('hex');
      await call(oid('boss'), { action: act, reqId: rid, planId: 'nope', a: 1 }); await call(oid('boss'), { action: act, reqId: rid, planId: 'nope', a: 2 });
      await call(ADM, { action: act, planId: 'nope', id: 'nope' });
      got.push([act, S.oplogs.map(l => l.action), JSON.stringify(S.oplogs).indexOf(AL) >= 0]);
    }
    // 现行口径（9-24 E5 3.1 起 AUD_SKIP）：fixJH003 是运维订正工具，分发层不记，只在「真写成」时自己记一条（动作名写中文「确定性修复 JH-003」，不写英文动作名）；
    //  没有数据可修时被拒、什么都不记。所以 fixJH003 的白名单原样要看路由白名单本身（safeAct），审计原样只看带数字、不在 AUD_SKIP 的 exportNoticeV2
    const F5 = path.join(__dirname, '../cloudfunctions/api/index.js'), src5 = require('fs').readFileSync(F5, 'utf8');
    const X5 = new Function('require', '__filename', 'console', src5.slice(src5.indexOf('const ROUTE_META = (function'), src5.indexOf('function audTarget(')) + '\nreturn { ROUTE_ACTS, safeAct };')(require('module').createRequire(F5), F5, { error() {} });
    ok(got[0][1].length && got[0][1].every(a => a === 'exportNoticeV2') && got[1][1].length === 0 && X5.safeAct('fixJH003') === 'fixJH003' && X5.safeAct('exportNoticeV2') === 'exportNoticeV2' && X5.safeAct(AL) === '(非法动作名)' && got[2][1].length && got[2][1].every(a => a === '(非法动作名)') && !got[2][2],
      '★ 5ej-2 动作名白名单：exportNoticeV2 审计原样；fixJH003 在 AUD_SKIP、被拒不记审计，白名单仍原样；28 位纯字母数字写「(非法动作名)」、原串不留（' + got.map(g => g[1].join('/')).join('｜').slice(0, 160) + '）');
    // fixJH003 真写成时自己记一条：不写英文动作名、不含 openid
    seed();
    S.plans = [{ _id: 'pJ', schemeCode: 'JH-202609-003', status: 'approved', orderId: 'gone-1', rev: 1, logs: [] }];
    S.orders = (S.orders || []).concat([{ _id: 'oJ', ticketNo: 'SJTH-202609-007', mode: 'out', voided: false, rev: 1, logs: [] }]);
    const fx = await call(ADM, { action: 'fixJH003' });
    ok(fx.ok === true && S.oplogs.length === 1 && S.oplogs[0].act === '确定性修复 JH-003' && JSON.stringify(S.oplogs).indexOf('fixJH003') < 0 && JSON.stringify(S.oplogs).indexOf(ADM) < 0, '★ 5ej-2b fixJH003 真写成：只记一条「确定性修复 JH-003」（分发层不重复记），不含英文动作名和 openid（' + JSON.stringify(fx).slice(0, 80) + '｜' + S.oplogs.map(l => l.act).join(',') + '）'); }
  // 5en ② 76e：从源码独立枚举全部路由名（exports.main 起所有 case 和 action === 字面量），个数等于 ROUTE_ACTS、每个 safeAct(x) 原样
  { const F = path.join(__dirname, '../cloudfunctions/api/index.js'), src = require('fs').readFileSync(F, 'utf8');
    const code = src.slice(src.indexOf('const ROUTE_META = (function'), src.indexOf('function audTarget('));
    const X = new Function('require', '__filename', 'console', code + '\nreturn { ROUTE_ACTS, safeAct };')(require('module').createRequire(F), F, { error() {} });   // 问084-⑨：ROUTE_ACTS 改读生成物 route_meta.js，起点前移到 ROUTE_META，require 按 index.js 所在目录解析
    const main = src.slice(src.lastIndexOf('exports.main = async (event)')); const all = new Set(); let r;
    const re1 = /case\s*(['"`])([^'"`]+)\1\s*:/g; while ((r = re1.exec(main))) all.add(r[2]);
    const re2 = /action\s*===\s*(['"`])([^'"`]+)\1/g; while ((r = re2.exec(main))) all.add(r[2]);
    const bad2 = [...all].filter(x => X.safeAct(x) !== x);
    ok(all.size >= 100 && all.size === Object.keys(X.ROUTE_ACTS).length && !bad2.length, '★ 5en-2 全部路由名（独立枚举 ' + all.size + ' 个 = 白名单 ' + Object.keys(X.ROUTE_ACTS).length + ' 个）逐个原样写入审计' + (bad2.length ? '｜被写成非法：' + bad2.slice(0, 5).join(',') : '')); }
  // ── 53f（审核 5ee）──
  // ① 形状打码跳过云存储 fileID / 临时链接；里面嵌了本次涉及的 openid，第二道照打
  { const SRC = require('fs').readFileSync(path.join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
    const PSRC = require('fs').readFileSync(path.join(__dirname, '../cloudfunctions/api/proj.js'), 'utf8');   // 2026-10-23 问092-18：maskOid 搬进了 proj.js
    const grab = re => { const m = (/function maskOid\b/.test(re.source) ? PSRC : SRC), r = re.exec(m); if (!r) throw new Error('抠不到 ' + re); return r[0]; };
    // 76d：oidShape 就地取环境号（getWXContext().ENV），单测时把 cloud 桩传进去
    const M = new Function('cloud', [grab(/function maskOid\(o\)[^\n]*\n/), grab(/const OID_SHAPE = [^\n]*\n/), grab(/function oidShape\(s, set\) \{[\s\S]*?\n\}\n/), grab(/function oidDeep\(v, set\) \{[\s\S]*?\n\}\n/)].join('') + '; return { oidDeep };')({ getWXContext: () => ({ ENV: 'cloud1-d8gm4yyok2f032df9' }) });
    const F1 = 'cloud://cloud1-d8gm4yyok2f032df9.636c-cloud1-d8gm4yyok2f032df9-1318123456/payproof/1695712345678-0.jpg';
    const U1 = 'https://636c-cloud1-d8gm4yyok2f032df9-1318123456.tcb.qcloud.la/settle/1695712345678.xlsx?sign=abc&t=1695712345';
    const OI = oid('insidefile');
    const F2 = 'cloud://cloud1-d8gm4yyok2f032df9.636c-cloud1-d8gm4yyok2f032df9-1318123456/pay/' + OI + '.jpg';
    const r1 = M.oidDeep({ photo: F1, link: '见 ' + U1 + ' 附件', who: '经办 ' + OI }, []);
    const r2 = M.oidDeep({ photo: F2 }, [OI]);
    // 5ej ① 76d：正文里夹 \u0000 把 openid 截成两段（形状那道认不出）——占位前先剥掉，照样打掉
    const OZ = oid('zerosplit');
    const r3 = M.oidDeep({ note: '备注' + OZ.slice(0, 10) + '\u0000' + OZ.slice(10) + ' 以及 cloud1-d8gm4yyok2f032df9' + OZ }, []);
    ok(r3.note.replace(/\u0000/g, '').indexOf(OZ) < 0 && r3.note.indexOf('cloud1-d8gm4yyok2f032df9') >= 0, '★ 5ej-1 正文夹 \\u0000 把 openid 截断、或紧贴真环境号：照样打掉，环境号留着（' + r3.note.slice(-40) + '）');
    ok(r1.photo === F1 && r1.link === '见 ' + U1 + ' 附件' && r1.who.indexOf(OI) < 0 && r2.photo.indexOf(OI) < 0 && r2.photo.indexOf('cloud1-d8gm4yyok2f032df9-1318123456') >= 0,
      '★ 53f-1 形状打码跳过 fileID、临时链接（原样留着）；fileID 里嵌的本次涉及的 openid 由第二道打掉（' + r2.photo.slice(-30) + '）'); }
  // ② qStock.recent / qBoot.orders 上退役旧微信的单：mine 和服务端动作一致，前端 PT 算出的按钮也一致
  { const PT = require('../miniprogram/utils/permtable.js');
    seed();
    const OLD2 = oid('oldsa2');
    Object.assign(S.users.find(u => u._id === 'sa'), { retiredOpenids: [OLD2] });
    S.orders = [{ _id: 'R9', code: 'CK0R9', mode: 'out', salesOpenid: OLD2, salesManager: '业务甲', orgUnit: '公司领导', party: '甲公司', voided: false, date: '2026-09-20', exported: true, wbConfirmed: true, items: [{ spec: 'Φ16×9000', weight: 10, price: 3000 }], logs: [] }];
    const me = (await call(SA, { action: 'me' })).data.user;
    const sv = (((await call(SA, { action: 'qOrderDoc', id: 'R9' })).data || {}).order || {}).acts || [];
    const pick = a => a.map(x => x.action || x).filter(x => x === 'issueSaleBill' || x === 'applyRequest').sort().join('+');
    const qs = await call(SA, { action: 'qStock', start: '2026-09-01', end: '2026-09-30' });
    const qb = await call(SA, { action: 'qBoot', start: '2026-09-01', end: '2026-09-30' });
    const rs = ((qs.data && qs.data.recent) || []).find(o => o._id === 'R9'), rb = ((qb.data && qb.data.orders) || []).find(o => o._id === 'R9');
    ok(!!rs && !!rb && rs.mine === true && rb.mine === true && pick(PT.actionsFor(me, 'order', rs)) === pick(sv) && pick(PT.actionsFor(me, 'order', rb)) === pick(sv) && pick(sv) === 'applyRequest+issueSaleBill',
      '★ 53f-2 看板最近几车、qBoot 单据列表：退役旧微信的单 mine=true，前端 PT 算出的按钮和服务端一样（' + pick(sv) + '）'); }

  // ④ 20 个没 rec 的坏标记排在前面：好的那条一次运维调用就补上，坏标记同一次清掉
  seed();
  for (let i = 0; i < 20; i++) S.users.push({ _id: 'a' + String(i).padStart(2, '0'), _openid: '', name: 'a' + i, role: 'keeper', status: 'active', identityAuditPending: { pid: 'q' + i, at: new Date() } });
  S.users.push({ _id: 'zz', _openid: '', name: 'zz', role: 'keeper', status: 'active', identityAuditPending: { pid: 'good', at: new Date(), rec: { kind: 'identityBind', act: '绑定微信', userId: 'zz' } } });
  await call(ADM, { action: 'qTodo' });
  const zz = S.users.find(u => u._id === 'zz'), badLeft = S.users.filter(u => u.identityAuditPending && !u.identityAuditPending.rec).length;
  ok(!zz.identityAuditPending && S.oplogs.some(l => l.userId === 'zz' && l.late) && badLeft === 0, '★ 53f-4 20 个没 rec 的坏标记在前：好的那条一次运维调用就补上，坏标记同一次清掉（剩 ' + badLeft + '）');

  console.log(bad ? '\n❌ d343 有 ' + bad + ' 处不对' : '\n✅ d343 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
