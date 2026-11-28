// -*- coding: utf-8 -*-
// d4672 · 问259-D：真机失败自动入题库（lab/ai_bank/backflow.js），用本地样例日志演练，不读线上库、不碰密钥。
//   k 四类失败都收：出口闸换句、核数不过、AIDOWN、用户点「不对」；正常行、无痕行、拒答（refused 但无失败信号）、非 assistant 行不收
//   d 脱敏：客户名、手机号、车牌、金额吨数进题库前被替换，原文不留
//   u 去重：同批重复、与题库已有重复、二次运行都不再追加
//   f 格式：沿用 real_wrong.json 的 {q, why, cause, src, role}，cause＝待分类，src＝ailogs 日期，写盘缩进 1
//   反证：r1 去掉去重（模拟）会重复追加；r2 去掉脱敏会泄露；r3 把四类缩成三类会漏收——各自判分必须红
const fs = require('fs'), path = require('path'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const B = require('./ai_bank/backflow');
let bad = 0;
const ok = (c, m) => { console.log((c ? '通过 ' : '失败 ') + m); if (!c) bad++; };
const T = '2026-10-31T08:00:00Z';
const L = (o) => Object.assign({ action: 'assistant', role: 'boss', at: T, ok: true, incog: false, unverified: [], calls: [{ prompt: o.q || '' }] }, o);
const rows = [
  L({ q: '太原物资贸易有限公司上月拿了多少吨', fabCut: ['入口没找对'] }),       // 出口闸换句 + 客户名
  L({ q: '联系13812345678问下晋A12345今天发了多少', unverified: ['12.5 吨'] }),   // 核数不过 + 手机 + 车牌
  L({ q: '螺纹钢明天报价多少', fallback: true, ok: false, err: 'AIDOWN' }),        // AIDOWN
  L({ q: '本周毛利多少', bad: { at: 1, why: '数不对' } }),                          // 点不对
  L({ q: '今天库存多少' }),                                                          // 正常
  L({ q: '我的额度', refused: true }),                                               // 拒答但无失败信号
  L({ q: '这条无痕不收', incog: true, bad: { at: 1 } }),                             // 无痕
  L({ q: '定时任务', action: 'timerReject', bad: { at: 1 } }),                       // 非 assistant
  L({ q: '本周毛利多少 ？', bad: { at: 2, why: '重复问' } }),                         // 与第 4 条同句（标点不同）
  L({ q: '', bad: { at: 1 } }),                                                      // 空问句
  L({ q: '运维问同句', role: 'admin', bad: { at: 1 } }), L({ q: '运维问同句', role: 'boss', bad: { at: 1 } })   // 岗位不同各收一条
];
const existing = [{ q: '螺纹钢明天报价多少', why: 'x', cause: 'gap', src: '用户真机反馈', role: 'boss' }];
const add = B.pick(rows, existing);
const qs = add.map(a => a.q);
ok(add.length === 5, 'k 应追加 5 条（出口闸、核数、点不对、运维、老板同句），现 ' + add.length + '：' + JSON.stringify(qs));
ok(add.some(a => /出口闸换句/.test(a.why)) && add.some(a => /核数不过/.test(a.why)) && add.some(a => /点不对/.test(a.why)), 'k 出口闸换句、核数不过、点不对三类都在');
ok(!qs.some(q => /这条无痕|定时任务|今天库存|我的额度/.test(q)), 'k 正常行、拒答、无痕、非 assistant 不收');
ok(!qs.some(q => /螺纹钢明天报价/.test(q)), 'u 与题库已有同句（AIDOWN 那条）不重复追加');
ok(add.filter(a => /本周毛利/.test(a.q)).length === 1, 'u 同句只标点不同视为重复，只收一条');
const aidown = B.pick([rows[2]], []);
ok(aidown.length === 1 && /AIDOWN/.test(aidown[0].why), 'k AIDOWN 单独判得出（题库为空时收下）');
const joined = JSON.stringify(add);
ok(!/太原物资|13812345678|晋A12345|12\.5/.test(joined) && /〔客户〕/.test(joined) && /〔手机〕/.test(joined) && /〔车牌〕/.test(joined), 'd 客户名、手机号、车牌脱敏，原文不留');
ok(add.every(a => a.cause === '待分类' && /^ailogs 2026-10-31$/.test(a.src) && typeof a.role === 'string' && a.q && a.why), 'f 格式沿用 {q,why,cause,src,role}，cause 待分类，src 取日志日期');
// 写盘：临时题库副本，二次运行不再追加
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd4672-')), bank = path.join(dir, 'bank.json');
fs.writeFileSync(bank, JSON.stringify(existing, null, 1) + '\n');
const n1 = B.append(bank, rows), n2 = B.append(bank, rows);
const after = JSON.parse(fs.readFileSync(bank, 'utf8'));
ok(n1 === 5 && n2 === 0 && after.length === 6, 'u 写盘追加 5 条，二次运行 0 条，共 6 条（现 ' + n1 + '／' + n2 + '／' + after.length + '）');
ok(fs.readFileSync(bank, 'utf8').indexOf('\n {\n  "q"') >= 0, 'f 写盘缩进沿用 1');
const real = JSON.parse(fs.readFileSync(B.BANK, 'utf8'));
ok(real.every(e => e.q && e.why && e.cause && e.src && 'role' in e), 'f 现有 real_wrong.json 每条都是同一格式（' + real.length + ' 条），本演练不写它');
// 反证
const noDedup = (() => { const all = []; rows.forEach(l => { const k = B.failKinds(l); if (k.length) all.push(B.scrub(l.q || (l.calls[0] || {}).prompt)); }); return all; })();
ok(noDedup.length > add.length, 'r1 不去重会多出条目（' + noDedup.length + ' > ' + add.length + '），去重判分有效');
ok(/太原物资/.test('太原物资贸易有限公司上月拿了多少吨') && !/太原物资/.test(B.scrub('太原物资贸易有限公司上月拿了多少吨')), 'r2 不脱敏会留客户名，脱敏判分有效');
ok(B.failKinds(L({ unverified: ['1'] })).length === 1 && B.failKinds(L({ fabCut: 1 })).length === 1 && B.failKinds(L({ fallback: true })).length === 1 && B.failKinds(L({ bad: 1 })).length === 1 && B.failKinds(L({})).length === 0, 'r3 四类失败各判各的，少一类这里就红');
try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* 临时目录 */ }
console.log(bad ? '\n❌ d4672 有 ' + bad + ' 项不过' : '\n✅ d4672 全部通过');
process.exit(bad ? 1 : 0);
