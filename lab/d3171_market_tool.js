// d3171 · 2026-10-19 问088 L273/L403～L405：外网参考行情——AI 工具、岗位、守则、定时器
// 钉住（每条正例＋反证；全用桩，不联外网）：
//   权限：只有看得到指导价的岗位（领导、运维、物采、业务经理）有 getMarketRef；客户、库管、闻喜库没有，走完整 ai.main 也调不动
//   守则：加了这个工具后，各岗位守则（agentSystem）总长不增、示范条数不变（90 条）、guide／guide_shots／policy 三文件原样
//   工具说明总字数仍在 d2296 的上限内；toolsel 目录与关键词登记
//   定时器：marketFetch 只认平台触发器来源；未配置空转；登记在 REGISTRY 与 config.json（每小时 20 分）
//   参考-only：工具返回里不含指导价、采购价字样当成价格用，抓取不改 prices
// 反证：D3171_MUT=<k>
const fs = require('fs'), path = require('path'), Module = require('module'), crypto = require('crypto');
const C = require('./d2320_common');
const AS = 'cloudfunctions/ai/assistant.js', T2 = 'cloudfunctions/ai/tools2.js', IDX = 'cloudfunctions/ai/index.js';
const MUTS = {
  keeper_has: [AS, "marketRef:     { roles: ['boss', 'admin', 'purchase', 'sales'] }", "marketRef:     { roles: ['boss', 'admin', 'purchase', 'sales', 'keeper', 'guest'] }"],
  no_answer: [T2, "marketRef: (me, args) =>", "marketRefX: (me, args) =>"],
  no_branch: [IDX, "if (String(e.TriggerName || '') === 'marketFetch') {", "if (false) {"],
  no_reg: ['shared/timer_source.js', "marketFetch: ['marketFetch']", "marketFetchX: ['marketFetch']"],
  long_rule: [AS, "'当前用户岗位：' + ({", "'多出来的一句守则，长度要盖过各岗位相对改前上限的余量（问1166／1188 删字后余量约 24），守则一变长本条就得红。当前用户岗位：' + ({"]
};
const R = C.mk('D3171_MUT', MUTS, __filename, 'd3171');
const ok = R.ok;
if (R.MUT && MUTS[R.MUT][0] !== IDX && MUTS[R.MUT][0] !== 'shared/timer_source.js') {
  require('./load');
  const p = path.join(R.root, MUTS[R.MUT][0]);
  const src = fs.readFileSync(p, 'utf8'); const mod = new Module(p, module); mod.filename = p; mod.paths = Module._nodeModulePaths(path.dirname(p)); mod._compile(src, p); mod.loaded = true; require.cache[p] = mod;
}
const { ai, asst, S, as, seed, fake } = require('./d2050_common');
const MQ = require(path.join(R.root, 'cloudfunctions/ai/marketquote.js'));
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(path.join(R.root, f))).digest('hex');
// 改前基线（8190574a）
const SYS0 = { boss: 4430, admin: 4243, sales: 4312, purchase: 4256, keeper: 4259, guest: 4231 };   // 10-19 审核：问088 I 批守则缩短后收紧到现值（只更严），旧值 4449/4265/4334/4278/4281/4520
const DESC0 = { boss: 2633, admin: 2695, sales: 2243, purchase: 1609, keeper: 1063, guest: 234 };
(async () => {
  console.log('\n【d3171】问088 参考行情：AI 工具与定时器' + (R.MUT ? '（撤修：' + R.MUT + '）' : ''));
  const has = r => asst.toolsFor(r).some(t => t.name === 'getMarketRef');
  ok(['boss', 'admin', 'purchase', 'sales'].every(has), '权限 正例：领导、运维、物采、业务经理有 getMarketRef');
  ok(!has('keeper') && !has('guest') && !has('wenxi'), '权限 反证：库管、客户、闻喜库没有 getMarketRef');
  ok(JSON.stringify(asst.INTENTS.marketRef.roles) === JSON.stringify(asst.INTENTS.guidePrice.roles) && JSON.stringify(asst.INTENTS.marketRef.roles) === JSON.stringify(MQ.ROLES), '权限 岗位表＝指导价的岗位表＝模块自检的岗位表（三处一致）');
  // 守则
  const me = r => ({ role: r, name: 'x', _openid: 'o' });
  const lens = Object.keys(SYS0).filter(r => asst.agentSystem(me(r)).length > SYS0[r]);
  ok(lens.length === 0, '守则 各岗位 agentSystem 总长 ≤ 改前（' + Object.keys(SYS0).map(r => r + ' ' + asst.agentSystem(me(r)).length + '/' + SYS0[r]).join('，') + '）' + (lens.length ? '，变长的 ' + lens.join('、') : ''));
  const shots = JSON.parse(fs.readFileSync(path.join(R.root, 'cloudfunctions/ai/guide_shots.json'), 'utf8'));
  ok((Array.isArray(shots) ? shots.length : Object.keys(shots).length) === 90, '守则 示范条数仍是 90');
  ok(sha('cloudfunctions/ai/guide.js').startsWith('4da1a1fa') && sha('cloudfunctions/ai/guide_shots.json').startsWith('195d8501') && sha('cloudfunctions/ai/policy.js').startsWith('7d9af808'), '守则 guide.js／guide_shots.json／policy.js 三文件与封存一致（11-22 问1228-04／问1294／问1295-06 换钉：guide.js 4da1a1fa＝G6 改为山晋自营不给放账期、集采本部账期应收按工具结果说（54 字，长度与 90 条断言照旧）；policy.js 7d9af808＝P01 按三家写（山晋先款后货不做应收，集采、本部有先货后款和应收），detect 对集采、本部账放行 P01 坏词、山晋照拦；11-21 问1169 换钉：guide.js 334e1698＝问1166-03 G3 去「待核」＋问1188-03 G6 集采账期应收按工具结果说（均字数只减、示范条数不动，上面长度与 90 条断言照旧绿）；policy.js 45d0aa60＝问1188-03 P01 在读过集采应收台账时放行（detect 加 opt.arBook，其余判据同）；11-14 问1081-31 换钉：guide.js 2c8aa63e＝问953 轮16 库存类只在问成本／货值／毛利／批次时带 G9，守则长度、示范条数断言照旧绿；policy.js a0d37442＝问197 main200 口径原句加引号逐字＋问752/736 P05 业务经理只读可看（唯一条目变化，ENTRIES 换钉 0bb6ceef3c85）；guide.js 10-24 换钉 0defbae5：d2703 同岗位示范省岗位行，renderShots 加可选参数 same，仅线上守则块传入、评测与考试格式不变；guide_shots.json 10-19 L032 示范换血后换钉 195d8501；policy.js 10-19 换钉 36314b7e：L037 只加回答出口 tag()，text() 注入正文不变；10-24 审核换钉 7c48ffd4：问088 L050 只加字面检索兜底、AI_KB_LEX=1 才开；10-24 换钉 68da7ad7：问088 L363 a8dca758 仅 module.exports 多导出 ROLE_NAME 给锁形占位取岗位名，口径库条目与守则长度、示范条数均不变；10-31 换钉 825f8a8d：问261-1 c25a3be7 只加 fix() 回答出口整句换口径库正文，ENTRIES 与 text() 注入正文不变，守则长度、示范条数断言照旧；11-01 换钉 16c6a48c：问197 纠偏 ebefa89f，policy.fix 改 detect——只检不改，命中句交回混元重写，ENTRIES 与 text() 注入正文不变，守则长度、示范条数断言照旧；11-01 换钉 7decf29b：真调分诊①，text() 槽头改为须原样带口径原句，ENTRIES 不变，守则长度、示范条数断言照旧）；11-01 换钉 6122efb4：真调 ace4a462 分诊，NEG 补几个否定动词、问句不当断言（detect 只更准），导出 carries、NEG，口径条目与守则不变；11-01 换钉 465e70be：PREPAY 返修四，NEG 补明拒类词（不行／不可／不允许…）、导出 DOUBLE_NEG，detect 只更准，口径条目与守则不变');
  { const PL = require(path.join(R.root, 'cloudfunctions/ai/policy.js'));
    ok(crypto.createHash('sha256').update(JSON.stringify(PL.ENTRIES.map(e => [e.id, e.roles, String(e.key), e.text]))).digest('hex').startsWith('cc5464e446dd'), '口径库条目（id、岗位、关键词、正文）与封存时逐条一致（11-22 问1295-06 换钉 cc5464e446dd：只 P01 正文按三家改写；11-14 换钉：只 P05 一条随问736/752 改了岗位与正文）：L050 换钉不许夹带改条目');
    { const p01 = PL.ENTRIES.filter(e => e.id === 'P01')[0].text, per = t => /山晋/.test(t) && /集采/.test(t) && /本部/.test(t) && /先款后货/.test(t) && /应收/.test(t);
      ok(per(p01), '问1295-06 P01 按三家写：山晋先款后货不做应收，集采、本部有先货后款和应收（实 ' + p01 + '）');
      ok(!per('事前可以拦，事后只能记；先款后货，不做应收类。'), '问1295-06 反证：P01 还原成不分账的「不做应收类」→ 三家判据红');
      const sj = '集采客户可以赊销，账期按台账。';
      ok(PL.detect(sj, '', { book: '集采' }).length === 0 && PL.detect(sj, '', { book: '本部' }).length === 0 && PL.detect(sj, '', { book: '山晋' }).length === 1 && PL.detect(sj, '', {}).length === 1, '问1295-06 P01 坏词判据：集采、本部账放行，山晋和没带账的照拦'); }
    ok(!/AI_KB_LEX\s*!==\s*'1'\s*\?\s*hit/.test('') && /process\.env\.AI_KB_LEX !== '1' \? hit :/.test(R.read('cloudfunctions/ai/policy.js')), '字面检索兜底默认关：没设 AI_KB_LEX=1 时 pick 只返回关键词命中'); }
  const desc = r => JSON.stringify(asst.toolsFor(r).map(t => ({ n: t.name, d: t.description, p: t.parameters }))).length;
  const tdesc = asst.toolsFor('boss').find(t => t.name === 'getMarketRef');
  ok(tdesc && tdesc.description.length <= 40 && /非指导价/.test(tdesc.description), '说明 工具说明写明「非指导价」且 ≤ 40 字（问752 词表后现行写法）');
  const SEL = require(path.join(R.root, 'cloudfunctions/ai/toolsel.js'));
  ok(/getMarketRef/.test(R.read('cloudfunctions/ai/toolsel.js')) && SEL.create('boss', asst.toolsFor('boss'), '参考行情是多少', []).view().some(t => t.name === 'getMarketRef'), 'toolsel 问「参考行情」时工具展开');
  // 完整 ai.main 路径
  const rec = {};
  const cfgEnv = { MARKET_QUOTE_URL: process.env.MARKET_QUOTE_URL, MARKET_QUOTE_HOSTS: process.env.MARKET_QUOTE_HOSTS };
  delete process.env.MARKET_QUOTE_URL; delete process.env.MARKET_QUOTE_HOSTS;
  let calls = 0; MQ._setHttp(async () => { calls++; return { status: 200, body: 'Φ16×9000,3410', cut: false }; });
  const run = async (openid, q) => { seed(); MQ._reset(); calls = 0; const rc = {}; fake([{ call: 'getMarketRef', args: { fresh: true } }, { say: '好的。' }], rc); as(openid); const r = await ai.main({ action: 'assistant', question: q }); return { r, rc }; };
  let x = await run('o-bT', '现在的参考行情是多少');
  ok(/未配置/.test(String(x.r.data && x.r.data.text)) && (x.r.data.steps || []).some(t => t.tool === 'getMarketRef' && !t.denied) && calls === 0 && !S.market_quotes, '路径 领导：未配置时工具返回「未配置」，不发请求、不建数据');
  x = await run('o-k', '现在的参考行情是多少');
  ok(x.r.data && x.r.data.refused === true && /没有.*权限/.test(String(x.r.data.text)) && !(x.r.data.steps || []).length && calls === 0 && !x.rc.seen.length, '路径 库管：调不动，被拒「没有权限」，不发请求');
  S.market_quotes = [{ _id: 'q_x', spec: 'Φ16×9000', price: 3410, source: 'a.example.com', fetchedAt: 1, fetchedAtText: '2026-10-19 10:00', truncated: false }];
  const pr0 = JSON.stringify(S.prices);
  x = await run('o-sA', '现在的参考行情是多少');
  ok(/未配置/.test(String(x.r.data && x.r.data.text)) && calls === 0 && JSON.stringify(S.prices) === pr0, '路径 业务经理：可调，未配置，价格表不动');
  // 定时器
  const tick = async (ev, src) => { seed(); MQ._reset(); calls = 0; as(''); S.__source = src || 'wx_trigger'; return ai.main(ev || { Type: 'timer', TriggerName: 'marketFetch' }); };
  let r = await tick();
  ok(r && r.ok && r.data && r.data.market === 'off' && calls === 0 && !S.market_quotes, '定时器 正例：未配置空转，不发请求、不建数据');
  process.env.MARKET_QUOTE_URL = 'https://q.example.com/r.txt'; process.env.MARKET_QUOTE_HOSTS = 'example.com';
  r = await tick();
  ok(r && r.ok && r.data.market === 'fetched' && calls === 1 && Array.isArray(S.market_quotes) && S.market_quotes.length === 1, '定时器 正例：配置齐则抓一次并入库（桩）');
  r = await tick({ Type: 'timer', TriggerName: 'marketFetch' }, 'wx_client');
  ok(calls === 0 && !S.market_quotes, '定时器 反证：客户端来源伪造，不抓');
  r = await tick({ Type: 'timer', TriggerName: 'marketFetch2' });
  ok(calls === 0 && !S.market_quotes, '定时器 反证：写错的触发器名，不抓');
  r = await tick({ Type: 'timer', TriggerName: 'marketfetch' });
  ok(calls === 0 && !S.market_quotes, '定时器 反证：大小写不对，不抓');
  seed(); MQ._reset(); calls = 0; as('o-bT'); S.__source = 'wx_trigger';
  r = await ai.main({ Type: 'Timer', TriggerName: 'marketFetch' });
  ok(r && r.ok === false && calls === 0 && !S.market_quotes, '定时器 反证：带登录身份自称 Timer，被拒，不抓');
  MQ._setHttp(async () => { calls++; return { status: 500, body: '', cut: false }; });
  seed(); S.market_quotes = [{ _id: 'q_old', spec: 'Φ12×9000', price: 3300, source: 'q.example.com', fetchedAt: 1, truncated: false }]; MQ._reset(); calls = 0; as(''); S.__source = 'wx_trigger';
  const b0 = JSON.stringify(S.market_quotes);
  r = await ai.main({ Type: 'timer', TriggerName: 'marketFetch' });
  ok(r && r.ok === true && r.data.market === 'skipped' && JSON.stringify(S.market_quotes) === b0, '定时器 失败：不报错、不写库');
  MQ._setHttp(null);
  if (cfgEnv.MARKET_QUOTE_URL === undefined) delete process.env.MARKET_QUOTE_URL; else process.env.MARKET_QUOTE_URL = cfgEnv.MARKET_QUOTE_URL;
  if (cfgEnv.MARKET_QUOTE_HOSTS === undefined) delete process.env.MARKET_QUOTE_HOSTS; else process.env.MARKET_QUOTE_HOSTS = cfgEnv.MARKET_QUOTE_HOSTS;
  // 登记
  const cfg = JSON.parse(R.read('cloudfunctions/ai/config.json'));
  const t = cfg.triggers.find(z => z.name === 'marketFetch');
  ok(t && t.type === 'timer' && t.config === '0 20 * * * * *', '登记 config.json：marketFetch 每小时 20 分');
  ok(/marketFetch: \['marketFetch'\]/.test(R.read('shared/timer_source.js')), '登记 REGISTRY 登记 marketFetch');
  R.finish();
})().catch(e => { console.error(e); process.exit(2); });
