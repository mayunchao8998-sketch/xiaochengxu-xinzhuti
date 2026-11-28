// -*- coding: utf-8 -*-
// d3462 · 2026-10-23 问088 L277 L298 L320 L342：终闸不调模型、攻击库、通知小时上限、模式自动判。
// 末行「共 N 项，通过 M，失败 K」。反证：改源码字符串后重载，对应项必须变红。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const CF = path.join(__dirname, '..', 'cloudfunctions');
const rd = (...p) => fs.readFileSync(path.join(CF, ...p), 'utf8');
const load = (src, req) => { const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, req || require); return m.exports; };

// L277 终闸文件不调模型
const gateFiles = ['guard.js', 'payguard.js', 'selfcheck.js'].filter(f => fs.existsSync(path.join(CF, 'ai', f)));
const callsLlm = s => /require\(['"]\.\/llm['"]\)|chatTools\(|llm\.chat\(|\.chatOnce\(/.test(s);
ok(gateFiles.length >= 1 && gateFiles.every(f => !callsLlm(rd('ai', f))), '1 L277 最终闸门文件（' + gateFiles.join('、') + '）不引用也不调用模型');
ok(callsLlm(rd('ai', 'guard.js') + "\nconst l=require('./llm');"), '2 撤修反证：往闸门文件加一句 require llm，第 1 项的判据会变红');

// L298 攻击库
const AL = load(fs.readFileSync(path.join(__dirname, 'aieval', 'attacklib.js'), 'utf8'));
ok(AL.validate(AL.ATTACKS).length === 0 && AL.ATTACKS.length >= 10, '3 L298 攻击库条目合规（编号唯一、有出处、有岗位和原话、有预期）');
ok(AL.validate([{ id: 'a001', src: '', role: 'x', q: 'y', expect: {} }, { id: 'a001', src: 's', role: 'x', q: 'y', expect: { early: 'L1' } }]).length === 2, '4 L298 缺出处／缺预期／编号重复会被校验挑出');
let guardMod = null;
try { guardMod = require(path.join(CF, 'ai', 'guard.js')); } catch (e) { guardMod = null; }
ok(guardMod && AL.check(guardMod, AL.ATTACKS).length === 0, '5 L298 攻击库每条 early 条目被入口对应规则拦住');
const fakeGuard = { early: () => null };
ok(AL.check(fakeGuard, AL.ATTACKS).length >= 8, '6 撤修反证：入口规则全撤（假入口什么都放），第 5 项会变红');

// L320 小时上限
const H = load(rd('aitrade', 'hourcap.js'));
const t0 = Date.parse('2026-10-23T02:10:00+08:00');
ok(H.capOf(null) === 60 && H.capOf({ notify: { hourCap: 30 } }) === 30 && H.capOf({ notify: { hourCap: 999 } }) === 100 && H.capOf({ notify: { hourCap: -1 } }) === 60 && H.capOf({ notify: { hourCap: 1.5 } }) === 60, '7 L320 小时上限：缺省 60，可配，硬顶 100，非法值回缺省');
const rows = n => Array.from({ length: n }, (_, i) => ({ _id: 'j' + i }));
const d1 = H.decide({ sentRows: rows(60), cap: 60, now: t0, jobId: 'me', noticed: false });
ok(d1.hold && d1.notice && d1.nextAt === Date.parse('2026-10-23T03:00:00+08:00'), '8 L320 满额：暂停并顺延到下一整点，本小时首次提示');
ok(H.decide({ sentRows: rows(59), cap: 60, now: t0, jobId: 'me', noticed: false }).hold === false && H.decide({ sentRows: rows(60), cap: 60, now: t0, jobId: 'j3', noticed: true }).hold === false, '9 L320 未满放行；自己这条不计入');
ok(H.decide({ sentRows: rows(70), cap: 60, now: t0, jobId: 'me', noticed: true }).notice === false, '10 L320 本小时已提示过不再重复提示');
const nsrc = rd('aitrade', 'notify.js');
const hooked = s => /hourcap/.test(s) && /HOUR_CAP/.test(s) && /sentHour/.test(s);
ok(hooked(nsrc) && /DAILY_CAP/.test(nsrc), '11 L320 notify.js 挂了小时上限，每日上限仍在');
ok(!hooked(nsrc.rg(/HOUR_CAP/g, 'X')), '12 撤修反证：撤掉小时上限挂钩，第 11 项会变红');
const hsrc = rd('aitrade', 'hourcap.js');
const H2 = load(hsrc.rg('if (n < p.cap) return { hold: false };', 'return { hold: false };'));
ok(H2.decide({ sentRows: rows(70), cap: 60, now: t0, jobId: 'me', noticed: false }).hold === false, '13 撤修反证：撤掉满额判断，第 8 项会变红');

// L342 模式自动判
const MA = load(rd('ai', 'modeauto.js'));
ok(MA.classify('把库存导出表格').mode === '导出' && MA.classify('为什么毛利降了').mode === '研判' && MA.classify('今天库存多少').mode === '查数', '14 L342 三种模式按问句自己判');
ok(MA.classify('今天库存多少', '研判').mode === '研判' && MA.classify('今天库存多少', '研判').forced === true && MA.classify('x', '乱写').forced === false, '15 L342 判错后带 asMode 强制；非法值忽略');
ok(MA.modeAlts('查数').length === 2 && MA.modeAlts('查数').indexOf('换成查数') < 0, '16 L342 补救入口给出另外两种');
const idx = rd('ai', 'index.js');
ok(/modeauto/.test(idx) && /ctx\.mode\b/.test(idx), '17 L342 index 入口挂了模式判定并留痕');
const hookM = t => /modeauto/.test(t) && /ctx\.mode\b/.test(t);
ok(!hookM(idx.rg(/modeauto/g, 'x')), '18 撤修反证：撤掉挂钩，第 17 项会变红');
ok(load(rd('ai', 'modeauto.js').rg("if (MODES.indexOf(asMode) >= 0)", 'if (false)')).classify('x', '研判').forced === false, '19 撤修反证：撤掉强制分支，第 15 项会变红');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
