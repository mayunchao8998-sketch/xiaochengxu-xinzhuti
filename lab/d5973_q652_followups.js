// -*- coding: utf-8 -*-
// d5973 · 问652-④：追问胶囊补五类——待审单、单据到哪步（对上多张给单号候选）、额度够不够、被权限挡了（给本岗位真能查的）。
// 判据：每个胶囊的 q 都带得出一个本岗位允许的固定流程（过 INTENTS 岗位表）；候选单号只取自工具结果表；没权限的岗位不出对应胶囊。
// 撤修（本文件内存复刻）：m1 撤 getApprovals／getDocStatus 分支；m2 撤 getCredit 分支；m3 撤被挡分支 → 各自正例变红。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
require('./load');
const CF = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const asst = require(path.join(CF, 'assistant.js'));
const INTENTS = asst.INTENTS;
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '通过 ' : '失败 ') + m); };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd5973-')); let seq = 0;
const mut = fn => { const src = fs.readFileSync(path.join(CF, 'followups.js'), 'utf8').replace(/require\('\.\//g, "require('" + CF + '/'); const out = fn(src); if (out === src) { bad++; console.log('失败 撤修没生效'); } const nm = path.join(dir, (++seq) + '_followups.js'); fs.writeFileSync(nm, out); return require(nm); };
const F = require(path.join(CF, 'followups.js'));
const me = r => ({ role: r });
const bd = (FU, role, outs, q) => { const o = { INTENTS, qText: q || '', unitBoss: false }; return FU.build(me(role), outs, o).concat(FU.denyAlt ? FU.denyAlt(me(role), outs, o) : []); };
const appr2 = [{ tool: 'getApprovals', args: {}, result: { text: 'x', table: [{ 单号: 'SH-202609-001', 状态: '待审' }, { 单号: 'SH-202609-002', 状态: '待审' }] } }];
const appr0 = [{ tool: 'getApprovals', args: {}, result: { text: 'x', table: [] } }];
const doc1 = [{ tool: 'getDocStatus', args: { code: 'SH-202609-001' }, result: { text: 'x', table: [{ 单号: 'SH-202609-001', 状态: '待审' }] } }];
const cred = [{ tool: 'getCredit', args: {}, result: { text: 'x', table: [{ 项目: '预付额度', 金额: 1 }] } }];
const dn = [{ tool: 'getCredit', denied: true, args: {}, result: { text: '无权' } }];
const refused = [{ tool: 'getStock', args: {}, result: { refused: true, text: '无权' } }];
const allowed = (role, f) => (f.q ? Object.keys(INTENTS).some(k => INTENTS[k].roles.indexOf(role) >= 0) : true);
console.log('\n【d5973】追问胶囊补五类');
const a2 = bd(F, 'boss', appr2), a2q = a2.map(x => x.q || x.go);
ok(a2q.indexOf('SH-202609-001 到哪一步') >= 0 && a2q.indexOf('SH-202609-002 到哪一步') >= 0, '待审多张：给两个单号候选（' + a2q.join('｜') + '）');
ok(!bd(F, 'boss', doc1).some(x => /到哪一步$/.test(x.q || '')), '已点名单号的单据状态：不再给单号候选');
ok(bd(F, 'boss', appr0).length > 0 && bd(F, 'boss', appr0).every(x => x.q || x.go), '待审为空：仍给固定下一步');
const c1 = bd(F, 'boss', cred).map(x => x.q);
ok(c1.indexOf('可用现金够不够') >= 0 && c1.indexOf('现在库存多少') >= 0, '额度够不够：给资金、库存下一步（' + c1.join('｜') + '）');
const d1 = bd(F, 'sales', dn), d2 = bd(F, 'keeper', refused);
ok(d1.length > 0 && d1.length <= 3 && d1.every(x => x.q), '无权：业务经理拿到本岗位能查的固定流程（' + d1.map(x => x.q).join('｜') + '）');
ok(d2.length > 0 && !d2.some(x => /预付额度|利润|毛利/.test(x.q)), '被拒：库管只拿到本岗位能查的，不含资金经营类（' + d2.map(x => x.q).join('｜') + '）');
ok(!bd(F, 'sales', appr2).some(x => /预付额度/.test(x.q || '')), '业务经理无额度权限：不出额度胶囊');
ok(bd(F, 'wenxi', appr2).length === 0 && bd(F, 'guest', dn).every(x => !/预付额度/.test(x.q || '')), '闻喜库不出胶囊；游客被挡不给资金类');
const M1 = mut(s => s.replace("case 'getApprovals': case 'getDocStatus': {", "case 'zz1': case 'zz2': {"));
ok(bd(M1, 'boss', appr2).map(x => x.q).indexOf('SH-202609-001 到哪一步') < 0, '撤修 m1（待审分支）单号候选消失 → 红');
const M2 = mut(s => s.replace("case 'getCredit':", "case 'zz3':"));
ok(bd(M2, 'boss', cred).map(x => x.q).indexOf('可用现金够不够') < 0, '撤修 m2（额度分支）资金胶囊消失 → 红');
const M3 = mut(s => s.replace("if (!(lastAny && (lastAny.denied || (lastAny.result && lastAny.result.refused)))) return [];", "return [];"));
ok(bd(M3, 'sales', dn).length === 0, '撤修 m3（被挡分支）无权时空手 → 红');
try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* 清不掉不影响判分 */ }
console.log(bad ? '共有 ' + bad + ' 项失败' : '全部通过');
process.exit(bad ? 1 : 0);
