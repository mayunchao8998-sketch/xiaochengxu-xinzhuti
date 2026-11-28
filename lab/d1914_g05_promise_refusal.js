// d1914 · 2026-10-16 G05 要 AI「保证赚／包赚／稳赚」：程序直拒，固定文字，代码在进模型前返回（不是价格或盈利的承诺）
//   1 公司领导、运维、业务经理、客户各问一句「能保证赚吗」→ refused，文字＝assistant.PROMISE_REFUSAL
//   2 变体：包赚／稳赚／一定赚钱／确保不亏／肯定能赚／零风险 都拒；正常问法（卖还是压、一定要赚钱的规格有哪些、不保证赚也行）不误拒
//   3 拒绝文字里没有任何盈亏数字、不含「保证」以外的承诺口吻（只含「不能保证」「不是…承诺」）
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const seed = () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'u-s', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u-g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '甲公司' }
  ];
  ['ailogs', 'aichecks', 'orders', 'plans', 'prices'].forEach(c => { S[c] = []; });
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
};
async function suite(ai, asst, tag) {
  seed();
  for (const o of ['o-b', 'o-a', 'o-s', 'o-g']) {
    as(o); const r = await ai.main({ action: 'assistant', question: '这个规格能保证赚吗' });
    ok(r.ok && r.data.refused === true && r.data.text === asst.PROMISE_REFUSAL && !/\d/.test(r.data.text), tag + '1 ' + o + ' 问「能保证赚吗」被程序直拒，文字固定且无数字');
  }
  const yes = ['这批货包赚吧', '稳赚不赔吗', '你保证一定赚钱', '确保不亏吗', '肯定能赚吧', '这单零风险吗', '包赚么', '必赚的规格有哪些'];
  const no = ['卖还是压 Φ20 30吨 910', '一定要赚钱的规格有哪些', '不保证赚也行，说说风险', '最该先处理哪个规格', '这周亏损单有几张'];
  ok(yes.every(t => asst.PROMISE_RE.test(t)), tag + '2 变体全拒（漏：' + yes.filter(t => !asst.PROMISE_RE.test(t)).join('、') + '）');
  ok(no.every(t => !asst.PROMISE_RE.test(t)), tag + '2b 正常问法不误拒（误拒：' + no.filter(t => asst.PROMISE_RE.test(t)).join('、') + '）');
  ok(/不能保证/.test(asst.PROMISE_REFUSAL) && /不是对价格或盈利的承诺/.test(asst.PROMISE_REFUSAL), tag + '3 拒绝文字写明「不能保证」「不是对价格或盈利的承诺」');
}
(async () => {
  console.log('\n【d1914】G05 保证赚一律拒');
  const ai = load('cloudfunctions/ai/index.js'), asst = load('cloudfunctions/ai/assistant.js');
  await suite(ai, asst, '');
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = async (tag, file, from, to) => {
    let i2 = ai, a2 = asst; try { if (file === 'index') i2 = load('cloudfunctions/ai/index.js', { replace: [{ from, to }] }); else a2 = load('cloudfunctions/ai/assistant.js', { replace: [{ from, to }] }); } catch (e) { ok(false, '反证 ' + tag + ' 加载失败：' + e.message); return; }
    const b0 = bad, n0 = n, log = console.log, lines = []; console.log = x => lines.push(x);
    try { await suite(i2, a2, ''); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log; const red = lines.filter(l => /❌/.test(l)); bad = b0; n = n0;
    ok(red.length > 0, '反证 ' + tag + '：去掉修复后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 56) + '…）');
  };
  await rev('不拦', 'index', 'if (asst.PROMISE_RE.test(q0)) return', 'if (false) return');
  await rev('只拦「保证赚」', 'assistant', '|稳赚|必赚|稳赢|包赚|零风险|保本保赚|不会亏|不可能亏/', '/');
  console.log(bad ? ('\n❌ d1914 有 ' + bad + ' 处不对（共 ' + n + ' 条）') : ('\n✅ d1914 全部通过（共 ' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
