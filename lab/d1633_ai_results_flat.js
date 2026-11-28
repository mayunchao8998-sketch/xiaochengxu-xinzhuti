// d1633 · E13c 条3：执行结果空态（22 帧 4、8）＝一行平条「暂无执行结果」，不是图标大卡
const { frame } = require('./d1628_ai_t_results_dump.js');
const { pageHtml } = require('./e5b_expand.js');
const fx = d => (d.rb === null ? Object.assign({}, d, { rb: {} }) : d);
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  for (const n of [4, 8, 1]) {
    const h = pageHtml('pages/aitrade/list', fx((await frame(n)).data));
    const a = h.indexOf('class="ex"'), b = h.indexOf('class="seg '), seg = h.slice(a, b);
    if (n === 1) { ok(!/exnone/.test(seg), '帧1 有结果：没有平条'); continue; }
    ok(/class="exnone"[^>]*>暂无执行结果</.test(seg), '帧' + n + ' 空态：一行平条 .exnone「暂无执行结果」');
    ok(!/<canvas|class="ed[a-z]*"|emptydraw/.test(seg) && seg.length < 900, '帧' + n + ' 空态：块内没有图标大卡（块 ' + seg.length + ' 字符）');
  }
  console.log(bad ? '❌ d1633 失败 ' + bad + ' 项' : '✅ d1633 全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('ERR', e && e.stack || e); process.exit(1); });
