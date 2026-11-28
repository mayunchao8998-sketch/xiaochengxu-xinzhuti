// d1622 · E13补 条3：业务经理详情不出「方案」块、运维详情不出「待核」块（定稿 22-AI贸易详情-岗位 这两帧没有；主仓 docs 全文 grep 无出处）；领导仍出方案与待核
// 只动页面：服务端回包照旧（d.scenarios／d.missing 仍在 data 里）。跑法 node lab/d1622_ai_detail_blocks.js
const H = require('./d1625_ai_t_rich_dump.js');
const { pageHtml } = require('./e5b_expand.js');
const fx = d => (d.rb === null ? Object.assign({}, d, { rb: {} }) : d);   // 微信里 null.x 取值为 undefined 不抛；展开器会抛，所以 null 换 {}（同 d1625）
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const secs = h => (h.match(/<div class="sec[^"]*"[^>]*>[\s\S]*?<\/div>/g) || []).map(x => x.replace(/<[^>]+>/g, '').trim());
// 问444：diagnose（系统故障）任务不进任何岗位列表，运维详情的诊断帧改直接按库里的 diagnose 任务取（取不到则 taskId 为空、下面断言必红）
async function html(who) {
  await H.seed(true); H.setCur('oT-' + H.WHO[who]); H.F.as('oT-' + H.WHO[who]);
  const l = await H.F.call({ action: 'tradeList', tab: who === 'boss' ? 'mine' : undefined });
  const i = await H.mk('detail', who, { taskId: who === 'admin' ? (H.F.S.ai_trade_tasks.find(x => x.taskKind === 'diagnose') || {})._id : l.data.items[0].taskId }); i.onShow(); await H.flush(); await H.flush(); await H.flush();
  return { i, h: pageHtml('pages/aitrade/detail', fx(i.data)) };
}
(async () => {
  const b = await html('boss');
  ok(/class="scn/.test(b.h) && secs(b.h).includes('方案'), '领导：方案块在（' + secs(b.h).join('／') + '）');
  ok(secs(b.h).includes('缺项') && !secs(b.h).includes('待核'), '领导：缺项块在（不出「待核」字样，问1305-21）');
  const s = await html('sales');
  ok(s.i.data.d.scenarios.length > 0, '业务经理：服务端回包里仍有方案（数据不动）');
  ok(!/class="scn/.test(s.h) && !secs(s.h).includes('方案'), '业务经理：页面不出方案块（' + secs(s.h).join('／') + '）');
  ok(secs(s.h).includes('确认需求') || /有需求/.test(s.h), '业务经理：确认需求分段仍在');
  const a = await html('admin');
  ok(a.i.data.d.missing.length > 0, '运维：服务端回包里仍有待核项（数据不动）');
  ok(!secs(a.h).includes('缺项'), '运维：页面不出缺项块（' + secs(a.h).join('／') + '）');
  ok(/诊断/.test(a.h) && /有界重试/.test(a.h), '运维：诊断块与坞按钮仍在');
  for (const w of ['purchase', 'keeper']) { const x = await html(w); ok(!secs(x.h).includes('方案') && !/class="scn/.test(x.h), w + '：E13c 审核裁定同样不出方案块（定稿无；见 d1630）'); }
  console.log(bad ? '❌ d1622 失败 ' + bad + ' 项' : '✅ d1622 全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('ERR', e && e.stack || e); process.exit(1); });
