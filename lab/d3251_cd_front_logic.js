// d3251 · 问088 CD 组前端纯逻辑：L322 小标、L338 额度卡、L323 限流卡、L324 @、L325 斜杠、L362 稿件、L367 时长、L340 出现节奏
// 反证：撤掉任一处，对应断言变红。
const L = require('./lib_d313x');
const F = 'miniprogram/pages/aiask/x088_cd.js';
L.mutate({
  ctg: [F, "tt: '今天的提问次数用完了，明天再问'", "tt: '今日次数已用完'"],
  cam: [F, "if (!(c > 0) || !isFinite(u)) return null;", ""],
  rate0: [F, "line: '请求太多，30 秒后可重试'", "line: '混元服务限流', cells: [{ k: '本次扣减（次）', v: '1' }]"],
  slashonly: [F, "if (t === '/') return { kind: 'slash' };", "if (t.charAt(0) === '/') return { kind: 'slash' };"],
  guestact: [F, "guest: ['plan']", "guest: ['plan', 'stock', 'exp']"],
  guesttab: [F, "role === 'guest' ? REF_TABS.filter(x => x.k !== 'cust') : REF_TABS", "REF_TABS"],
  refcap: [F, ".slice(-3);", ".slice(-30);"],
  draft: [F, "m.kind === 'draft' && m.draft", "m.draft"],
  sec: [F, "p2(s % 60)", "String(s % 60)"],
  nq: [F, "ign < 3 ||", "false ||"],
  wrap: [F, "out.onInput = function", "out.onInputX = function"]
});
const X = require('../' + F);
const all = (a, f) => a.every(f);
L.ok(X.ctgView === undefined, '1～2 问444：剩余次数小标函数已删，前端不再有任何剩余次数展示');
const c = X.camView(25, 20, '明早 0:00');
L.ok(c.tt === '今天的提问次数用完了，明天再问' && c.cells.length === 0 && !/额度|上限|已用|限流|模型|混元/.test(JSON.stringify(c)), '3 额度用完只说一句业务话，不出已用、上限、恢复时刻数格');
L.ok(X.camView(1, 0) === null, '4 没有上限数据不出卡');
const r = X.rateView({ hyRate: true, leftCalls: 9 });
L.ok(r.line === '请求太多，30 秒后可重试' && !r.cells && !r.tt && X.rateView({}) === null, '5 限流行（问385 N2）：一行文案、无数格无标题；非限流不出');
L.ok(X.popOf('/').kind === 'slash' && X.popOf('/查') === null && X.popOf('') === null, '6 斜杠：整段只有「/」才弹');
L.ok(X.popOf('帮我 @P1').kind === 'ref' && X.popOf('帮我 @P1').q === 'P1' && X.popOf('a@b') === null, '7 @：词首、末尾才弹，邮箱式不弹');
L.ok(X.slashActs('guest').length === 1 && X.slashActs('guest')[0].ask === '帮我提个计划', '8 客户岗斜杠只有提计划');
L.ok(all(['boss', 'admin', 'sales', 'keeper', 'purchase'], r => X.slashActs(r).length >= 2 && X.slashActs(r).every(a => a.ask && a.label)), '9 其他岗位各有动作，每项一句完整的话');
L.ok(!X.refTabsOf('guest').some(t => t.k === 'cust') && X.refTabsOf('sales').length === 3, '10 客户岗引用页签无客户');
const p = X.refPick('帮我 @P1', ['A', 'B', 'C'], 'P1');
L.ok(p.input === '帮我' && p.refs.join() === 'B,C,P1', '11 选中：去掉 @ 串，芯片最多 3 个');
L.ok(X.compose(['P1'], ' 看一下 ') === 'P1 看一下', '12 发出文字＝芯片＋问句');
const dl = X.draftList([{ id: 'm1', kind: 'draft', draft: { customerName: '甲' }, at: '10-19 09:00' }, { id: 'm2', kind: 'ans', draft: { customerName: '乙' } }]);
L.ok(dl.length === 1 && dl[0].who === '甲' && X.pillText(1) === '本会话已生成 1 份稿件' && X.pillText(0) === '', '13 稿件药丸：只数草稿，0 份不出');
L.ok(X.durText(4) === '0:04' && X.durText(65) === '1:05', '14 录音时长 0:04');
L.ok(X.showNext(0, 1) && X.showNext(2, 1) && !X.showNext(3, 1) && X.showNext(3, 3), '15 下一问：连忽略 3 次后每 3 条出 1 次');
L.ok(typeof X.mix({ a: 1 }).cdInput === 'function' && X.mix({ cdInput: 5 }).cdInput === 5, '16 mix 只加不覆盖页面原有方法');
let seen = [];
const pg = X.mix({ onInput(e) { seen.push('old:' + e.detail.value); } });
pg.cdInput = function (v) { seen.push('cd:' + v); };
pg.onInput({ detail: { value: '/' } });
L.ok(seen.join() === 'old:/,cd:/', '17 输入处理：页面原有的先走，再判断弹层');
L.done(__filename, { ctg: 1, cam: 1, rate0: 1, slashonly: 1, guestact: 1, guesttab: 1, refcap: 1, draft: 1, sec: 1, nq: 1, wrap: 1 });
