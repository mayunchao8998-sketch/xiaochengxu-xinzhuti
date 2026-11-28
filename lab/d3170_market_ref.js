// d3170 · 2026-10-19 问088 L273／L403～L405：外网行情抓取（参考行情）——模块层
// 钉住（每条正例＋反证；全用桩，不联外网）：
//   L273 域名白名单只用 ASCII：非 ASCII、punycode（xn--）整张白名单作废；请求前校验主机名，跳转后的地址也校验；http、账号口令、非默认端口、IP 字面量不认
//   L403 抓取地址只来自配置（环境变量），默认空→整个功能不跑、返回「未配置」、不报错、不发请求；调用方传 url 无效
//   L404 字数上限：超了截断并标 truncated，返回给 AI 的数据带「已截断」；半截行丢掉
//   L405 每条结果带 fetchedAt；问「现在」（fresh）绕过缓存重抓，有冷却；否则读缓存并说明获取时刻
//   只作参考：抓取后 prices／orders／plans 一字不动，模块不碰 market_quotes 以外的集合，指导价、采购价照旧
//   失败不写库：超时、非 200、跳转出白名单、格式不符、零行、同规格两次、价格越界、内网地址，一律不写库、不抛、旧缓存原样
// 反证：D3170_MUT=<k>，撤掉对应一处，必须有断言变红
const fs = require('fs'), path = require('path'), Module = require('module');
const C = require('./d2320_common');
const MQF = 'cloudfunctions/ai/marketquote.js';
const MUTS = {
  xn_ok: [MQF, "l.indexOf('xn--') !== 0", 'true'],
  nonascii_ok: [MQF, 'const ASCII_RE = /^[\\x21-\\x7e]+$/;', 'const ASCII_RE = /^[\\s\\S]+$/;'],
  redirect_unchecked: [MQF, 'u = nx ? checkUrl(nx.href, cfg.hosts) : null;', 'u = nx;'],
  no_cut: [MQF, 'if (body.length > MAX_CHARS) { body = body.slice(0, MAX_CHARS); cut = true; }', ''],
  keep_partial: [MQF, 'if (truncated) lines = lines.slice(0, -1);', ''],
  no_cooldown: [MQF, 'if (now - Math.max(_lastTry, newest) < COOLDOWN_MS) return', 'if (false) return'],
  guest_role: [MQF, "const ROLES = ['boss', 'admin', 'purchase', 'sales'];", "const ROLES = ['boss', 'admin', 'purchase', 'sales', 'guest'];"],
  off_not_off: [MQF, "if (!url || !hs) return { state: 'off' };", ''],
  lenient_parse: [MQF, 'if (!m) return null;', 'if (!m) continue;'],
  any_status: [MQF, "if (r.status !== 200) return { ok: false, why: '状态码 ' + r.status };", ''],
  no_cut_note: [MQF, "(cut ? '内容已截断，可能不全。' : '')", "''"],
  no_fetchedat: [MQF, 'fetchedAt: now, fetchedAtText', 'fetchedAtText'],
  no_fresh: [MQF, "const fresh = a.fresh === true || a.fresh === 'true';", 'const fresh = false;'],
  private_ok: [MQF, "return p[0] === 10 || p[0] === 127 || p[0] === 0 ||", 'return false && p[0] === 127 ||'],
  price_range: [MQF, 'if (!spec || !(price >= PRICE_MIN && price <= PRICE_MAX) || seen[spec]) return null;', 'if (!spec || seen[spec]) return null;'],
  write_prices: [MQF, "await o.db.collection('market_quotes').doc(out[i]._id).set({ data: d });", "await o.db.collection('market_quotes').doc(out[i]._id).set({ data: d }); await o.db.collection('prices').add({ data: { date: '2026-09-20', items: [] } });"]
};
const R = C.mk('D3170_MUT', MUTS, __filename, 'd3170');
const ok = R.ok;
const { S, as, seed } = require('./d2050_common');
// 加载（可能被反证改过的）源码到模块缓存，保证 tools2 里 require('./marketquote.js') 拿到同一份
const mqPath = path.join(R.root, MQF);
const src = fs.readFileSync(mqPath, 'utf8');
const mod = new Module(mqPath, module); mod.filename = mqPath; mod.paths = Module._nodeModulePaths(path.dirname(mqPath)); mod._compile(src, mqPath); mod.loaded = true; require.cache[mqPath] = mod;
const MQ = mod.exports;
const cloud = require('wx-server-sdk');
const db = () => cloud.database();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const URLX = 'https://quotes.example.com/ref.txt';
const ENV = { MARKET_QUOTE_URL: URLX, MARKET_QUOTE_HOSTS: 'example.com' };
const BOSS = { role: 'boss', name: '总经理', _openid: 'o-bT' };
const BODY = 'Φ16×9000,3410\nΦ20×9000,3450.5\nΦ25×9000,3480';
const T0 = Date.UTC(2026, 9, 19, 2, 0, 0);
const resp = (status, body, extra) => Object.assign({ status, body: body === undefined ? '' : body, cut: false }, extra || {});
const mkGet = fn => { const g = async u => { g.calls.push(u.href); return fn(u, g.calls.length); }; g.calls = []; return g; };
(async () => {
  // ---------- L273 白名单 ----------
  console.log('\n【d3170】问088 行情抓取（参考行情）' + (R.MUT ? '（撤修：' + R.MUT + '）' : ''));
  ok(MQ.parseHosts('example.com').ok && MQ.parseHosts('example.com, data.example.org').ok, 'L273 正例：纯 ASCII 白名单通过');
  ok(!MQ.parseHosts('例子.com').ok && !MQ.parseHosts('example.com,例子.中国').ok, 'L273 反证：白名单里有非 ASCII 字符，整张作废');
  ok(!MQ.parseHosts('xn--fsq.com').ok && !MQ.parseHosts('example.com,a.xn--abc.org').ok && !MQ.parseHosts('EXAMPLE.com,XN--abc.com').ok, 'L273 反证：白名单里有 punycode（xn--，含大写、子域位置），整张作废');
  ok(!MQ.parseHosts('').ok && !MQ.parseHosts('localhost').ok && !MQ.parseHosts('10.0.0.1').ok, 'L273 反证：空白名单、单段主机名、IP 字面量不认');
  const H = ['example.com'];
  ok(MQ.hostAllowed('example.com', H) && MQ.hostAllowed('quotes.example.com', H) && MQ.hostAllowed('QUOTES.Example.COM', H), 'L273 正例：白名单域名本身与其子域通过');
  ok(!MQ.hostAllowed('evilexample.com', H) && !MQ.hostAllowed('example.com.evil.org', H) && !MQ.hostAllowed('other.org', H), 'L273 反证：只是结尾像、或夹在中间的域名不通过');
  ok(!MQ.hostAllowed('例子.example.com', H) && !MQ.hostAllowed('xn--fsq.example.com', H), 'L273 反证：请求主机名含非 ASCII／punycode 拒');
  ok(!!MQ.checkUrl(URLX, H), 'L273 正例：https＋白名单主机的地址通过');
  ok(!MQ.checkUrl('http://quotes.example.com/a', H) && !MQ.checkUrl('https://u:p@quotes.example.com/a', H) && !MQ.checkUrl('https://quotes.example.com:8443/a', H) && !MQ.checkUrl('https://例子.example.com/a', H) && !MQ.checkUrl('https://quotes.example.com/路径', H) && !MQ.checkUrl('https://10.1.2.3/a', H), 'L273 反证：http、账号口令、非默认端口、非 ASCII 主机／路径、IP 字面量一律拒');
  // 跳转：站内跳通过，跳出白名单不跟
  let g = mkGet((u, n) => n === 1 ? resp(302, '', { location: 'https://cdn.example.com/ref.txt' }) : resp(200, BODY));
  let r = await MQ.fetchBody(MQ.config(ENV), g);
  ok(r.ok && g.calls.length === 2 && g.calls[1] === 'https://cdn.example.com/ref.txt', 'L273 正例：跳转到白名单内的地址，跟过去取到正文');
  g = mkGet((u, n) => n === 1 ? resp(302, '', { location: 'https://evil.example.org/ref.txt' }) : resp(200, BODY));
  r = await MQ.fetchBody(MQ.config(ENV), g);
  ok(!r.ok && g.calls.length === 1, 'L273 反证：跳转到白名单之外，不跟、不请求第二跳');
  g = mkGet((u, n) => n === 1 ? resp(302, '', { location: 'http://cdn.example.com/ref.txt' }) : resp(200, BODY));
  r = await MQ.fetchBody(MQ.config(ENV), g);
  ok(!r.ok && g.calls.length === 1, 'L273 反证：跳转降级到 http 也不跟');
  g = mkGet(() => resp(302, '', { location: URLX }));
  r = await MQ.fetchBody(MQ.config(ENV), g);
  ok(!r.ok && g.calls.length <= 5, 'L273 反证：跳转死循环有次数上限（' + g.calls.length + ' 次）');
  ok(MQ.isPrivateIp('127.0.0.1') && MQ.isPrivateIp('10.2.3.4') && MQ.isPrivateIp('192.168.1.1') && MQ.isPrivateIp('172.16.0.9') && MQ.isPrivateIp('169.254.169.254') && MQ.isPrivateIp('::1') && !MQ.isPrivateIp('93.184.216.34'), 'L273 内网地址（环回、私网、链路本地）判为私有，公网不是');

  // ---------- L403 配置 ----------
  seed(); S.market_quotes = [];
  g = mkGet(() => resp(200, BODY));
  ok(MQ.config({}).state === 'off' && MQ.config({ MARKET_QUOTE_URL: URLX }).state === 'off' && MQ.config({ MARKET_QUOTE_HOSTS: 'example.com' }).state === 'off', 'L403 正例：地址、白名单任缺其一＝未配置');
  MQ._reset();
  let x = await MQ.refresh({ db: db(), now: T0, env: {}, get: g });
  ok(x.ok === false && x.off === true && g.calls.length === 0 && S.market_quotes.length === 0, 'L403 未配置：refresh 不发请求、不写库、不抛');
  x = await MQ.ask(BOSS, { fresh: true }, { db: db(), now: T0, env: {}, get: g });
  ok(/未配置/.test(x.text) && x.data && x.data.unconfigured === true && g.calls.length === 0, 'L403 未配置：AI 取数返回「未配置」，即使 fresh 也不发请求、不报错');
  ok(MQ.config({ MARKET_QUOTE_URL: URLX, MARKET_QUOTE_HOSTS: 'example.org' }).state === 'bad' && MQ.config({ MARKET_QUOTE_URL: 'http://quotes.example.com/a', MARKET_QUOTE_HOSTS: 'example.com' }).state === 'bad' && MQ.config({ MARKET_QUOTE_URL: URLX, MARKET_QUOTE_HOSTS: 'xn--abc.com' }).state === 'bad', 'L403 反证：地址不在白名单、非 https、白名单含 punycode＝配置有误，不跑');
  x = await MQ.refresh({ db: db(), now: T0, env: { MARKET_QUOTE_URL: URLX, MARKET_QUOTE_HOSTS: 'example.org' }, get: g });
  ok(x.ok === false && g.calls.length === 0 && S.market_quotes.length === 0, 'L403 配置有误：不发请求、不写库');
  // 调用方传 url 无效
  MQ._reset(); S.market_quotes = []; g = mkGet(() => resp(200, BODY));
  x = await MQ.ask(BOSS, { fresh: true, url: 'https://attacker.example.org/x', URL: 'https://attacker.example.org/y' }, { db: db(), now: T0, env: ENV, get: g });
  ok(g.calls.length === 1 && g.calls[0] === URLX, 'L403 调用方塞 url 参数无效：只请求配置里的地址');
  const stripC = t => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/[^\n]*/g, '$1');
  ok(!/https?:\/\//.test(stripC(src)), 'L403 源码里没有写死任何网址（注释除外）');
  ok(MQ.CFG.URL_ENV === 'MARKET_QUOTE_URL' && MQ.CFG.HOSTS_ENV === 'MARKET_QUOTE_HOSTS', 'L403 配置名固定（环境变量 MARKET_QUOTE_URL、MARKET_QUOTE_HOSTS）');

  // ---------- 正例：抓取入库 ----------
  MQ._reset(); S.market_quotes = []; g = mkGet(() => resp(200, BODY));
  x = await MQ.refresh({ db: db(), now: T0, env: ENV, get: g });
  const qs = S.market_quotes;
  ok(x.ok && qs.length === 3 && qs.every(q => q.spec && q.price > 0 && q.source === 'quotes.example.com' && typeof q.fetchedAt === 'number' && q.fetchedAt === T0 && /^2026-10-19 10:00$/.test(q.fetchedAtText) && q.truncated === false), '字段 正例：每行有 规格、价格、来源（只存域名）、fetchedAt、truncated');
  ok(qs.find(q => q.spec === 'Φ20×9000').price === 3450.5, '字段 价格按原样存（元/吨，两位小数内）');

  // ---------- L404 字数上限 ----------
  MQ._reset(); S.market_quotes = [];
  const line = i => 'Φ' + (10 + i) + '×9000,' + (3000 + i) + '\n';
  let big = ''; for (let i = 0; big.length < MQ.MAX_CHARS + 500; i++) big += line(i % 40 + 10 * 0) ;
  // 规格会重复，改用不重复的长规格名凑字数
  big = ''; let k = 0; while (big.length < MQ.MAX_CHARS + 500) { big += '规格' + String(k).padStart(5, '0') + ',' + (3000 + (k % 900)) + '\n'; k++; }
  g = mkGet(() => resp(200, big));   // 桩没替我们截（cut:false），模块自己要截
  x = await MQ.refresh({ db: db(), now: T0, env: ENV, get: g });
  ok(x.ok && x.truncated === true && S.market_quotes.length > 0 && S.market_quotes.every(q => q.truncated === true), 'L404 正例：超过上限截断，写库的每条带 truncated:true');
  ok(S.market_quotes.length <= MQ.MAX_ROWS, 'L404 行数不超过 ' + MQ.MAX_ROWS + ' 行（实际 ' + S.market_quotes.length + '）');
  g = mkGet(() => resp(200, 'a'.repeat(MQ.MAX_CHARS + 777)));
  r = await MQ.fetchBody(MQ.config(ENV), g);
  ok(r.ok && r.body.length === MQ.MAX_CHARS && r.truncated === true, 'L404 正文超上限：只留 ' + MQ.MAX_CHARS + ' 字并标截断');
  g = mkGet(() => resp(200, 'a'.repeat(MQ.MAX_CHARS)));
  r = await MQ.fetchBody(MQ.config(ENV), g);
  ok(r.ok && r.body.length === MQ.MAX_CHARS && r.truncated === false, 'L404 反证：正好等于上限不算截断');
  const cutBody = 'Φ16×9000,3410\nΦ20×9000,3450\nΦ25×900';   // 最后一行只有半截
  MQ._reset(); S.market_quotes = []; g = mkGet(() => resp(200, cutBody, { cut: true }));
  x = await MQ.refresh({ db: db(), now: T0, env: ENV, get: g });
  ok(x.ok && S.market_quotes.length === 2 && !S.market_quotes.some(q => q.spec === 'Φ25×900') && S.market_quotes.every(q => q.truncated === true), 'L404 半截行丢掉，不把「Φ25×900」这样的残行写进去');
  let a = await MQ.ask(BOSS, {}, { db: db(), now: T0, env: ENV, get: g });
  ok(/已截断/.test(a.text) && a.data.truncated === true && a.table.every(t => t.已截断 === '是'), 'L404 返回给 AI／界面的数据带「已截断」（文字、表格列、data.truncated）');
  MQ._reset(); S.market_quotes = []; g = mkGet(() => resp(200, BODY));
  await MQ.refresh({ db: db(), now: T0, env: ENV, get: g });
  a = await MQ.ask(BOSS, {}, { db: db(), now: T0, env: ENV, get: g });
  ok(!/已截断/.test(a.text) && a.data.truncated === false && a.table.every(t => t.已截断 === '否'), 'L404 反证：没超上限的不带「已截断」');

  // ---------- L405 fetchedAt、fresh、冷却 ----------
  MQ._reset(); S.market_quotes = []; g = mkGet(() => resp(200, BODY));
  await MQ.refresh({ db: db(), now: T0, env: ENV, get: g });
  const n0 = g.calls.length;
  a = await MQ.ask(BOSS, { spec: 'Φ16×9000' }, { db: db(), now: T0 + 3600000, env: ENV, get: g });
  ok(g.calls.length === n0 && /获取于 2026-10-19 10:00/.test(a.text) && a.table.length === 1 && a.table[0].获取时刻 === '2026-10-19 10:00', 'L405 正例：不问「现在」读缓存，不发请求，文字与表格都写明获取时刻');
  MQ._reset();
  g = mkGet(() => resp(200, 'Φ16×9000,3999\nΦ20×9000,3450.5\nΦ25×9000,3480'));
  a = await MQ.ask(BOSS, { fresh: true }, { db: db(), now: T0 + 3600000, env: ENV, get: g });
  ok(g.calls.length === 1 && /已重新抓取/.test(a.text) && /获取于 2026-10-19 11:00/.test(a.text) && a.table.some(t => t['参考价（元/吨）'] === '3,999.00'), 'L405 正例：问「现在」（fresh）绕过缓存重抓，拿到新价与新获取时刻');
  a = await MQ.ask(BOSS, { fresh: true }, { db: db(), now: T0 + 3600000 + 60000, env: ENV, get: g });
  ok(g.calls.length === 1 && /冷却/.test(a.text) && /获取于 2026-10-19 11:00/.test(a.text), 'L405 冷却：1 分钟后再问「现在」不再抓，说明冷却并用缓存');
  a = await MQ.ask(BOSS, { fresh: true }, { db: db(), now: T0 + 3600000 + MQ.COOLDOWN_MS + 1000, env: ENV, get: g });
  ok(g.calls.length === 2 && /已重新抓取/.test(a.text), 'L405 冷却过后可以再抓');
  // 新实例（内存冷却丢了）也认库里的 fetchedAt
  MQ._reset();
  a = await MQ.ask(BOSS, { fresh: true }, { db: db(), now: T0 + 3600000 + MQ.COOLDOWN_MS + 2000, env: ENV, get: g });
  ok(g.calls.length === 2 && /冷却/.test(a.text), 'L405 换了实例也按库里最近的 fetchedAt 算冷却');
  // 抓失败的 fresh：说明用缓存，且失败也进冷却（防刷）
  MQ._reset();
  const before = JSON.stringify(S.market_quotes);
  g = mkGet(() => { throw new Error('boom'); });
  a = await MQ.ask(BOSS, { fresh: true }, { db: db(), now: T0 + 7200000 + 99 * 60000, env: ENV, get: g });
  ok(g.calls.length === 1 && /没成功/.test(a.text) && JSON.stringify(S.market_quotes) === before, 'L405 重抓失败：说明用缓存，库里原样');
  a = await MQ.ask(BOSS, { fresh: true }, { db: db(), now: T0 + 7200000 + 99 * 60000 + 1000, env: ENV, get: g });
  ok(g.calls.length === 1, 'L405 失败也进冷却，连问不会连抓');

  // ---------- 失败不写库 ----------
  const seedOld = () => { MQ._reset(); S.market_quotes = [{ _id: 'q_old', spec: 'Φ12×9000', price: 3300, source: 'quotes.example.com', fetchedAt: T0 - 86400000 * 3, fetchedAtText: '2026-10-16 10:00', truncated: false, batch: 'b0' }]; return JSON.stringify(S.market_quotes); };
  const fails = [
    ['超时', () => { throw new Error('超时'); }],
    ['非 200（500）', () => resp(500, BODY)],
    ['非 200（404）', () => resp(404, BODY)],
    ['非 200（403）', () => resp(403, BODY)],
    ['正文不是文本', () => ({ status: 200, body: { a: 1 } })],
    ['响应缺状态', () => ({ body: BODY })],
    ['跳出白名单', () => resp(301, '', { location: 'https://evil.example.org/a' })],
    ['格式不符（HTML）', () => resp(200, '<html><body>维护中</body></html>')],
    ['格式不符（一行对不上）', () => resp(200, 'Φ16×9000,3410\n这行不对\nΦ25×9000,3480')],
    ['零行（空正文）', () => resp(200, '')],
    ['零行（只有空白）', () => resp(200, '  \n\n  ')],
    ['同一规格出现两次', () => resp(200, 'Φ16×9000,3410\nΦ16×9000,3420')],
    ['价格越界（太低）', () => resp(200, 'Φ16×9000,12')],
    ['价格越界（太高）', () => resp(200, 'Φ16×9000,99999')],
    ['价格是负数', () => resp(200, 'Φ16×9000,-3410')]
  ];
  for (const [nm, fn] of fails) {
    const base = seedOld();
    let thrown = false, res;
    try { res = await MQ.refresh({ db: db(), now: T0, env: ENV, get: mkGet(fn) }); } catch (e) { thrown = true; }
    ok(!thrown && res && res.ok === false && JSON.stringify(S.market_quotes) === base, '失败不写库：' + nm + '，不抛、旧缓存原样');
  }
  {
    const base = seedOld();
    const rs = []; const orig = console.error; console.error = (...z) => rs.push(z.join(' '));
    await MQ.refresh({ db: db(), now: T0, env: ENV, get: mkGet(() => resp(500, BODY)) });
    console.error = orig;
    ok(rs.length === 1 && /\[market\]/.test(rs[0]) && !/example\.com\/ref/.test(rs[0]), '失败记日志（带 [market]，只记域名，不记完整地址）');
    const a2 = await MQ.ask(BOSS, { fresh: true }, { db: db(), now: T0 + 999999999, env: ENV, get: mkGet(() => resp(500, BODY)) });
    ok(typeof a2.text === 'string' && !/500|boom|Error|example\.com/.test(a2.text) && JSON.stringify(S.market_quotes) === base, '失败不抛到前端：AI 取数返回的话里不带状态码、异常、地址');
  }
  {
    const base = seedOld();
    const bad = { collection() { throw new Error('库挂了'); } };
    const a3 = await MQ.ask(BOSS, {}, { db: bad, now: T0, env: ENV, get: mkGet(() => resp(200, BODY)) });
    ok(/暂时读不出/.test(a3.text) && a3.table.length === 0 && JSON.stringify(S.market_quotes) === base, '读缓存失败：回「暂时读不出」，不抛');
  }
  {
    seedOld();
    const r5 = await MQ.refresh({ db: { collection() { throw new Error('库挂了'); } }, now: T0, env: ENV, get: mkGet(() => resp(200, BODY)) });
    ok(r5 && r5.ok === false, '写库失败：refresh 返回失败，不抛');
  }

  // ---------- 权限：只有看得到指导价的岗位 ----------
  for (const rl of ['boss', 'admin', 'purchase', 'sales']) {
    MQ._reset(); S.market_quotes = []; g = mkGet(() => resp(200, BODY));
    const ar = await MQ.ask({ role: rl }, { fresh: true }, { db: db(), now: T0, env: ENV, get: g });
    ok(!ar.refused && g.calls.length === 1, '权限 正例：' + rl + ' 可用');
  }
  for (const rl of ['guest', 'keeper', 'customer', 'wenxi', '', undefined]) {
    MQ._reset(); S.market_quotes = []; g = mkGet(() => resp(200, BODY));
    const ar = await MQ.ask({ role: rl }, { fresh: true }, { db: db(), now: T0, env: ENV, get: g });
    ok(ar.refused === true && g.calls.length === 0 && S.market_quotes.length === 0 && !/Φ/.test(JSON.stringify(ar)), '权限 反证：' + (rl || '无岗位') + ' 被拒，不发请求、不返回行情');
  }
  ok((await MQ.ask(null, {}, { db: db(), now: T0, env: ENV, get: g })).refused === true, '权限 反证：没有身份被拒');

  // ---------- 只作参考 ----------
  seed(); S.market_quotes = [];
  const snap = () => JSON.stringify({ p: S.prices, o: S.orders, pl: S.plans, u: S.users, r: S.requests, c: S.counters, ol: S.oplogs });
  const s0 = snap();
  MQ._reset();
  await MQ.refresh({ db: db(), now: T0, env: ENV, get: mkGet(() => resp(200, 'Φ16×9000,9999\nΦ20×9000,8888')) });
  await MQ.ask(BOSS, { fresh: true }, { db: db(), now: T0 + 3600000, env: ENV, get: mkGet(() => resp(200, 'Φ16×9000,9998')) });
  ok(snap() === s0 && S.market_quotes.length >= 2, '只作参考：抓取与问答之后 prices／orders／plans／users／requests／counters／oplogs 一字不动');
  ok(!/collection\((?!'market_quotes')/.test(stripC(src)) && (stripC(src).match(/collection\(/g) || []).length === 2, '只作参考：模块里只有两处碰集合，且都是 market_quotes');
  ok(!/require\(['"]\.\/(price|core|fifo|kpi|stockagg|cents)\.js['"]\)/.test(stripC(src)), '只作参考：模块不引用价格、毛利、库存货值、先进先出的计算模块');
  console.log('');
  R.finish();
})().catch(e => { console.error(e); process.exit(2); });
