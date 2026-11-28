// d3091 · 2026-10-19 问088 L126 每步小结果复用／L144 做完核对才标完成／L145 大块只回引用／L157 开头固定读断点读清单／L158 失败办法不再试／L160 大输出走云存储
// 撤修反证：不存产出、不核对、不存引用、不记失败办法、清单步缺失，套件必须变红
const K = require('./d3090_common');
const { ok } = K;
async function suite(rep) {
  const jobs = K.load('cloudfunctions/ai/jobs.js', rep ? { replace: rep } : undefined);
  Object.keys(K.S).forEach(k => { if (!/^__/.test(k)) delete K.S[k]; });
  K.S.aijobs = [];
  const puts = []; jobs._setStore({ put: async (p, t) => { puts.push({ p, t }); return 'cloud://lab/' + p; } });
  const me = { _openid: 'o-bT', role: 'boss' };
  const row = () => K.S.aijobs.filter(r => r.ownerOpenid === 'o-bT')[0];
  let t = jobs.track(me, { question: '周报' }, {});
  await t.cp(1, { out: { 规格: 'Φ16', 吨: 12.5 } });
  ok('1', row() && row().done === 1 && row().outs && /Φ16/.test(row().outs[1].small), '126-1 第 1 步产出存下来：' + JSON.stringify(row() && row().outs));
  const pass = await t.cp(2, { check: async () => ({ ok: false, why: '合计对不上' }), method: '汇总核对' });
  ok('2', pass === false && row().done === 1 && row().fails.length === 1 && row().fails[0].why === '合计对不上', '144-1 核对没过不推进：done=' + row().done + ' fails=' + (row().fails || []).length);
  const pass2 = await t.cp(2, { check: async () => true, out: { 合计: 12.5 } });
  ok('3', pass2 === true && row().done === 2, '144-2 核对过了才标完成：done=' + row().done);
  const big = 'x'.repeat(5000);
  await t.cp(3, { big });
  ok('4', puts.length === 1 && /aijobs\/o-bT\/3_/.test(puts[0].p) && row().outs[3].ref && !row().outs[3].small && row().outs[3].len === 5000, '160-1 大块写云存储、库里只存引用：' + JSON.stringify(row().outs[3]).slice(0, 80));
  await t.fail(4, '一次取全量', '超时');
  await t.fail(4, '一次取全量', '超时');
  const tried = await t.tried(4);
  ok('5', tried.length === 1 && tried[0] === '一次取全量', '158-1 失败办法记一次、同办法不重复：' + tried.join());
  // 续做：新 track 带 resume
  const t2 = jobs.track(me, { question: '周报' }, { resume: true });
  const plan = await t2.plan();
  ok('6', plan && plan.read.join() === '读断点,读清单,续做' && plan.checkpoint.done === 3 && plan.next === 4 && plan.checklist.map(x => x.s).join() === 'done,done,done,doing,todo', '157-1 续做先读断点、读清单、再从第 ' + (plan && plan.next) + ' 步做');
  ok('7', plan.outs.length === 3 && plan.outs.find(o => o.step === 3).ref && !JSON.stringify(plan).includes('xxxxx') && plan.fails.length === 2, '145-1 计划里大块只带引用不带原文（' + JSON.stringify(plan).length + ' 字）；失败办法随计划带回');
  ok('8', (await t2.tried(4)).indexOf('一次取全量') >= 0, '158-2 续做时取得到已失败办法');
  // 存云存储失败：留截短小结果，不拖累
  jobs._setStore({ put: async () => { throw new Error('存不上'); } });
  await t2.cp(4, { big });
  ok('9', row().done === 4 && row().outs[4].small.length <= 2000 && !row().outs[4].ref, '160-2 云存储失败不拖累：留截短小结果，done=' + row().done);
  // 隔离：别人的 openid 读不到
  const g = await jobs.get({ _openid: 'o-other', role: 'boss' });
  ok('10', g === null, '隔离：另一位领导读不到');
}
(async () => {
  console.log('\n【d3091】jobs 断点：小结果复用／核对／引用／固定三步／失败办法');
  await suite();
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  await K.rev('不存小结果', suite, [{ from: "if (o.out !== undefined) doc.outs[i] =", to: "if (false) doc.outs[i] =" }]);
  await K.rev('不核对', suite, [{ from: "if (!pass) { addFail(", to: "if (false) { addFail(" }]);
  await K.rev('大块不走云存储', suite, [{ from: "ref = await _store.put(", to: "ref = null; void (" }]);
  await K.rev('不记失败办法', suite, [{ from: "if (doc.fails.some(f => f.step === step && f.method === method)) return;", to: 'return;' }]);
  await K.rev('清单步缺失', suite, [{ from: "read: ['读断点', '读清单', '续做'],", to: "read: ['续做']," }]);
  K.done('d3091');
})();
