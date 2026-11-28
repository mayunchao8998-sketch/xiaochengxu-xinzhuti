'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// -*- coding: utf-8 -*-
// d7324 · 问1029-07（问877：问AI「卖还是压」答成「先问用户补全再查…」）：分诊＝数对说错→工具侧统一输出格式。
//   ①追问句到用户眼前，只写缺什么，不带写给模型的指令；②问题里已带「现在卖／压 30 天／压 60 天」各档盈亏数，
//   工具直接按它比，不再要吨数、报价。不按某句话写特判：任何带两档以上盈亏数的问法同一规则；没给数的问法照旧追问（反证）。
//   反证 D7324_MUT=1：改回旧追问句、去掉按问题给的档比 → 必红。
const fs = require('fs'), path = require('path');
const MUT = process.env.D7324_MUT === '1';
let tg = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/toolguard.js'), 'utf8');
if (MUT) tg = tg.replace("补上后我就能接着算。'", "先问用户补全再查；不要替用户填默认值或猜。'").replace('if (out.length < 2 || !seen', 'if (true || !seen');
const tmp = path.join(__dirname, '../cloudfunctions/ai/__d7324_tg.js');
fs.writeFileSync(tmp, tg);
process.on('exit', () => { try { fs.unlinkSync(tmp); } catch (e) {} });
const T = require(tmp);
let total = 0, bad = 0;
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ask = T.askText(['tons', 'quote']);
ok(!/先问用户|不要替用户|不要自己/.test(ask) && /吨数/.test(ask) && /报价/.test(ask), '追问句只写缺「吨数」「报价」，不带给模型的指令：' + ask);
const q1 = '规格Φ32×12000 在库 22.491 吨，现在卖 −674.73，压 30 天 −978.36，压 60 天 −1,281.99，卖还是压？';
const r1 = T.tiersGiven(q1);
ok(!!r1 && r1.tiers.length === 3 && r1.best.lab === '现在卖', '问题里三档盈亏：直接比，现在卖最好（不要吨数、报价）');
ok(!!r1 && /^建议现在卖/.test(r1.text) && /−674\.73 元/.test(r1.text) && /−1,281\.99 元/.test(r1.text) && !/报价|吨数/.test(r1.text), '首句给结论、带数带单位、不再向用户要参数');
const r2 = T.tiersGiven('现在卖 +1200，压 30 天 300，压 60 天 2,500 元，卖还是压');
ok(!!r2 && r2.best.lab === '压 60 天' && /压 60 天盈亏最好/.test(r2.text), '换一组数（有盈有亏）同一规则：压 60 天最好');
ok(T.tiersGiven('Φ32×12000 卖还是压') === null, '反证：问题没带各档盈亏数 → 不按它比，照旧追问');
ok(T.tiersGiven('现在卖 −674.73，卖还是压') === null, '反证：只给一档（没得比）→ 照旧追问');
ok(T.tiersGiven('压 30 天 −978.36，压 60 天 −1,281.99，卖还是压') === null, '反证：没给「现在卖」那一档 → 照旧追问');
const ix = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/index.js'), 'utf8');
ok(/TG\.tiersGiven\(q0\)/.test(ix) && ix.indexOf('TG.tiersGiven(q0)') < ix.indexOf('const mt = TG.askText(miss)'), 'index.js 先按问题里的档比、再走缺参追问（接线在位）');
console.log(bad ? '❌ d7324 有 ' + bad + ' 处不对' : 'd7324 全部通过：' + total + ' 项' + (MUT ? '（反证）' : ''));
process.exit(bad ? 1 : 0);
