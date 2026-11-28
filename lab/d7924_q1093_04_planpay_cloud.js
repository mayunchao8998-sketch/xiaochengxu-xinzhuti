// 问1093-04（问601）云函数侧：需用计划表「账期周期」认付款方式（现金→预付，账期／N天→赊销，认不出不归任何一边）；
// planParse 只给集采分公司（运维可用）。反证 MUT=1：把「现金」也并进赊销、去掉单位闸，应变红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
let bad = 0, total = 0;
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MUT = process.env.MUT === '1';
const root = path.join(__dirname, '..', 'cloudfunctions/settle/');
let pp = fs.readFileSync(root + 'planpay.js', 'utf8');
let ix = fs.readFileSync(root + 'index.js', 'utf8');
if (MUT) { pp = pp.replace("if (s === '现金') return 'cash';", "if (s === '现金') return 'credit';"); ix = ix.replace(/if \(_role !== 'admin' && \(await csUnitOfCaller\(\)\)[^\n]*\n/, ''); }
console.log('\n【d7924】问1093-04 账期周期认付款方式 + 导入只给集采' + (MUT ? '（反证）' : ''));
const m = { exports: {} }; new Function('module', pp)(m);
const f = m.exports.payTermOf;
ok(f('现金') === 'cash' && f(' 现 金 ') === 'cash', '现金 → cash（预付）');
ok(f('账期30天') === 'credit' && f('账期60天') === 'credit' && f('30天') === 'credit', '账期／N天 → credit（赊销）');
ok(f('月结') === '' && f('') === '' && f(null) === '' && f('半年') === '', '月结、空白、认不出 → 空，不归任何一边');
ok(/payTerm = PLANPAY\.payTermOf\(periodCycle\)/.test(ix) && /付款方式认不出:/.test(ix), 'parsePlanRaw 用同一份规则并给认不出的行打标记');
ok(/hasCycleCol: !!rows\.hasCycleCol/.test(ix), 'planParse 回 hasCycleCol，缺列给前端报');
const g = ix.indexOf("_act === 'planParse'"), r = ix.indexOf('readSheet(event.fileID)', g);
const seg = ix.slice(g, r);
ok(/CS_UNIT/.test(seg) && /csUnitOfCaller/.test(seg), 'planParse 先判单位（只集采，运维可用），再读表');
console.log(bad ? '\n❌ d7924 有 ' + bad + ' 处不对（共 ' + total + ' 项）' : '\n✅ d7924 全部通过（' + total + ' 项）');
process.exit(bad ? 1 : 0);
