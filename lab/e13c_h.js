// E13c 演练共用：d1625 的真服务端样本＋展开器；detail(who) 取详情页真本 data 与展开后的 html 文本
const H = require('./d1625_ai_t_rich_dump.js');
const { pageHtml } = require('./e5b_expand.js');
const fx = d => (d.rb === null ? Object.assign({}, d, { rb: {} }) : d);
const plain = h => h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
let hook = null;
async function detail(who) {
  await H.seed(true); if (hook) hook(H.F.S); H.setCur('oT-' + H.WHO[who]); H.F.as('oT-' + H.WHO[who]);
  const l = await H.F.call({ action: 'tradeList', tab: who === 'boss' || who === 'unitboss' ? 'mine' : undefined });
  const i = await H.mk('detail', who, { taskId: l.data.items[0].taskId }); i.onShow(); await H.flush(); await H.flush(); await H.flush();
  return { i, h: pageHtml('pages/aitrade/detail', fx(i.data)) };
}
const secs = h => (h.match(/<div class="sec[^"]*"[^>]*>[\s\S]*?<\/div>/g) || []).map(x => x.replace(/<[^>]+>/g, '').trim());
const done = (n) => { console.log(bad ? '❌ ' + n + ' 失败 ' + bad + ' 项' : '✅ ' + n + ' 全部通过'); process.exit(bad ? 1 : 0); };
module.exports = { setHook: f => { hook = f; }, H, pageHtml, fx, plain, ok, detail, secs, done, bad: () => bad };
