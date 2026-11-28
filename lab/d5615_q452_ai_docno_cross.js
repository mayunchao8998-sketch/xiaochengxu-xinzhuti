// 演练 d5615（问452 漏洞3「按单号问」）：知道别家单号直接问 AI 这张单到哪一步，不许答出别家单的内容
//   三家领导、业务经理交叉问三家的出库单号、计划号；两单位的人只认得本单位的单，自营的人不认得两单位的单（公司领导、运维除外）
// 取数环境用线上同一份 envLazy（ai/index.js），两道防线：envLazy 出口按本单位收窄（本次补）＋answerCore 套 ledgerEnv（问200 已有）
// 反证：两道一起撤掉，本部的人问自营单号必须答出自营单
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const F = require('./q452_ai_fixture');
const { H, J, TOK, reset, meOf, books, fresh, ok, as } = F;
const FIX = '    env = ledgerEnv(me, env);\n  }\n  env = monthCut(me, today, env);';
const FIX2 = "return data.ledgerUnit(me) && me.role !== 'admin' ? asst.ledgerEnv(me, E) : E;";   // 问454 起运维豁免
const path = require('path'), ROOT = require('./load').ROOT;
const asstOf = ai => ({ ai, a: require.cache[path.join(ROOT, 'cloudfunctions/ai/assistant.js')].exports });
const ALLOW = { a: ['自营', '集采', '本部'], bm: ['自营', '集采', '本部'], sb: ['自营'], sh: ['本部'], bh: ['本部'], sj: ['集采'], bj: ['集采'] };
async function matrix(X) {
  const seen = {};
  for (const id of Object.keys(ALLOW)) {
    const me = meOf(id); seen[id] = [];
    for (const no of ['CK', 'PL'].reduce((a, k) => a.concat(['', J, H].map(ow => k + TOK[ow])), ['CKZZS9'])) {
      as(me._openid);
      let r; try { r = await X.a.answer(me, 'docStatus', { docNo: no }, '2026-11-02', X.ai._t.envLazy(me)); } catch (e) { r = { text: 'THROW ' + e.message }; }
      // 查到了（有行、不是「没查到」）就算认得这张单：单号带哪家记号就是哪本账；另外回答里不许带别家规格、客户名
      const found = r && Array.isArray(r.table) && r.table.length > 0 && !/没查到/.test(String(r.text || ''));
      const own = found ? books(no) : [];
      own.concat(books(JSON.stringify(r).split(no).join(''))).forEach(b => { if (seen[id].indexOf(b) < 0) seen[id].push(b); });
    }
  }
  return seen;
}
function seed() {
  reset();
  // 寄存前本部业务经理开过的自营单（无货主、单位记本部）：三家隔离后它属于自营账，本部的人不该再认得
  const S = F.S, o = S.orders.find(x => x._id === 'oZZS');
  S.orders.push(Object.assign({}, o, { _id: 'oZZS9', code: 'CKZZS9', orgUnit: H, _openid: 'o-sh', salesOpenid: 'o-sh', customer: 'CUZZS9', customerName: 'CUZZS9' }));
}
(async () => {
  seed();
  console.log('══ ① 修后：三家交叉问单号 ══');
  const seen = await matrix(asstOf(fresh('cloudfunctions/ai/index.js')));
  Object.keys(ALLOW).forEach(id => { const x = seen[id].filter(b => ALLOW[id].indexOf(b) < 0); ok(!x.length, id + ' 见到 [' + seen[id].join('、') + ']' + (x.length ? '，越界：' + x.join('、') : '')); });
  console.log('\n══ ② 反证：envLazy 与 answerCore 都不给两单位的人套本单位账 ══');
  seed();
  const seen0 = await matrix(asstOf(fresh('cloudfunctions/ai/index.js', { 'cloudfunctions/ai/assistant.js': { replace: [{ from: FIX, to: '  }\n  env = monthCut(me, today, env);' }] }, 'cloudfunctions/ai/index.js': { replace: [{ from: FIX2, to: 'return E;' }] } })));
  const red = Object.keys(ALLOW).filter(id => seen0[id].some(b => ALLOW[id].indexOf(b) < 0));
  // 问1305-159：问1300 起 docStatus 取数本身按账过滤（第二层），只撤 envLazy／answerCore 这一层不再泄漏——两层都在才算数：既要源头换账的两处锚点还在，也要撤掉它后第二层仍兜住（红名单必须为空）
  const _src = f => require('fs').readFileSync(path.join(ROOT, f), 'utf8');
  ok(_src('cloudfunctions/ai/assistant.js').indexOf(FIX) >= 0 && _src('cloudfunctions/ai/index.js').indexOf(FIX2) >= 0, '源头换账两处锚点仍在（envLazy、answerCore）');
  ok(red.length === 0, '撤掉源头一层后第二层兜住、无越界（问1300 取数按账过滤）：' + (red.join('、') || '无') + '（' + red.map(id => id + '=' + seen0[id].join('/')).join('，') + '）');
  const bad = F.fails();
  console.log('\n' + (bad ? ('❌ d5615 有 ' + bad + ' 处不对') : '✅ d5615 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d5615 异常'); process.exit(1); });
