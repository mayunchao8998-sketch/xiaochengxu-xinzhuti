// -*- coding: utf-8 -*-
// 演练 d7998a · 问1297-05：三家资金、金额、规则同一套（A13／B4／B5／B6／B7）。
// A13：结算单回填、发票核销对集采、本部都开（csu 恒 false，d1609／d5740 已钉）；这里钉服务端注释已清。
// B4：审批清单第 1 条按 arPay.payTerm（预付／赊销都是集采、本部的正常付款方式），自营照旧。
// B5：计划列表、导出、提货的付款方式文案——有 payTerm 显示预付／赊销，没有按 payMode。
// B6：赊销计划不记、不拦「预付不足」。B7：赊销计划出的单不写已回款。反证：撤修必红。
const fs = require('fs'), path = require('path');
const { ok, done } = require('./d2590_lib');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf-8');
// ── B4：运行 apvcheck.build
const APV = require('../miniprogram/pages/detail/apvcheck.js');
const base = pay => ({ review: Object.assign({ credit: false }, pay), mode: 'out', rows: [], short: 0 });
const item1 = p => (APV.build(p).items.filter(x => x.n === 1)[0]);
let p1 = base({ credit: true, payText: '先货后款' });
ok(item1(p1).s === 'bad', 'B4 对照：自营先货后款仍判不符');
p1 = base({ credit: false }); p1.arPay = { payTerm: 'credit' };
ok(item1(p1).s === 'ok' && item1(p1).data[0].v === '赊销', 'B4：集采、本部赊销计划按 arPay 显示赊销，判 ok');
p1 = base({ credit: false }); p1.arPay = { payTerm: 'cash' };
ok(item1(p1).s === 'ok' && item1(p1).data[0].v === '预付', 'B4：预付计划显示预付');
p1 = base({ credit: false });
ok(item1(p1).s === 'ok' && item1(p1).data[0].v === '先款后货', 'B4 对照：没有 arPay 的自营计划仍显示先款后货');
const apvSrc = R('miniprogram/pages/detail/apvcheck.js');
const apvOld = apvSrc.replace(/\n\s*if \(ap\) add\(1[^\n]*\n\s*else add\(1/, '\n  add(1');
const mod = { exports: {} }; new Function('module', 'exports', 'require', apvOld)(mod, mod.exports, require);
p1 = base({ credit: false }); p1.arPay = { payTerm: 'credit' }; p1.review.credit = true;
ok(apvOld !== apvSrc && mod.exports.build(p1).items.filter(x => x.n === 1)[0].s === 'bad', 'B4 反证：撤掉 arPay 分支后赊销计划判不符（断言必红）');
// ── B5：arpay.planPayText
const AP = require('../miniprogram/utils/arpay.js');
ok(AP.planPayText({ payTerm: 'credit', payMode: 'prepay' }) === '赊销' && AP.planPayText({ payTerm: 'cash' }) === '预付', 'B5：有 payTerm 显示赊销／预付');
ok(AP.planPayText({ payMode: 'credit' }) === '先货后款' && AP.planPayText({ payMode: 'prepay' }) === '先款后货' && AP.planPayText({}) === '先款后货', 'B5 对照：没有 payTerm 的自营按 payMode');
ok(AP.planIsCredit({ payTerm: 'credit', payMode: 'prepay' }) === true && AP.planIsCredit({ payTerm: 'cash', payMode: 'credit' }) === false && AP.planIsCredit({ payMode: 'credit' }) === true, 'B5：credit 标志跟 payTerm 走，没有再看 payMode');
['miniprogram/pages/salesplan/index.js', 'miniprogram/pages/planexport/index.js', 'miniprogram/pages/pickup-tool/logic-salesplan.js'].forEach(f => {
  const s = R(f), c = s.replace(/\/\/.*$/gm, '');
  ok(/planPayText\(p\)/.test(c) && !/payModeText: p\.payMode === 'credit'/.test(c), f + '：付款方式文案走 planPayText');
  const back = s.split("require('../../utils/arpay.js').planPayText(p)").join("p.payMode === 'credit' ? '先货后款' : '先款后货'");
  ok(back !== s && /payModeText: p\.payMode === 'credit'/.test(back), f + ' · 反证：放回旧写法被识别');
});
// ── B6／B7／A13 服务端锚
const S = R('cloudfunctions/api/index.js');
ok(/if \(data\.payTerm === 'credit'\) data\.prepayShort = false;/.test(S), 'B6：提交时赊销计划不记 prepayShort');
ok(!/if \(data\.payTerm === 'credit'\) data\.prepayShort = false;/.test(S.replace("if (data.payTerm === 'credit') data.prepayShort = false;", '')), 'B6 反证：撤掉那行变红');
ok((S.match(/plan\.payTerm === 'credit' \? '' : await planPrepayMsg\(/g) || []).length === 2, 'B6：批准、补价两处预付闸对赊销计划放行');
ok((S.match(/p\.payTerm === 'credit' \|\| p\.channel === 'internal'\) return (null|'')/g) || []).length === 2, 'B6：批准后余预付、数格对赊销计划不带数');
ok((S.match(/\(planChannel === 'external' && plan\.payTerm !== 'credit'\) \? 'paid' : 'unpaid'/g) || []).length === 2, 'B7：两处批准建单（多车、单车）赊销计划不写已回款');
ok(!/payStatus: planChannel === 'external' \? 'paid' : 'unpaid'/.test(S), 'B7：旧写法不再有');
const SS = R('cloudfunctions/settle/index.js');
ok(!/本部仍不给|本部不给/.test(SS), 'A13／A16：settle 服务端「本部仍不给」类过期注释已清');
done('d7998a');
