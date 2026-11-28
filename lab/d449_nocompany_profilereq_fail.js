// d449 · 计划页 noCompany：myProfileReq 读失败只 toast，不当「没提过」弹去补全（2026-10-04 审核定）
// index.js、logic.js 两份都覆盖；读成功的两条老路（有在等的 / 没提过）照旧。
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ERR = new Error('还没填公司全称，请先补全');

async function run(rel, reply) {
  const rec = { toast: [], modal: [], nav: [] };
  const wx0 = { showToast: globalThis.wx.showToast, navigateTo: globalThis.wx.navigateTo };
  globalThis.wx.showToast = o => rec.toast.push(o && o.title);
  globalThis.wx.navigateTo = o => rec.nav.push(o && o.url);
  const pg = mkPage(rel, {
    call: async a => { if (a !== 'myProfileReq') return null; if (reply === 'throw') throw new Error('读失败'); return reply; },
    modal: o => rec.modal.push(o && o.title), alert() {}
  });
  const fn = pg.noCompany || (pg.methods && pg.methods.noCompany); const hit = fn.call(pg, ERR);
  await new Promise(r => setTimeout(r, 20));
  globalThis.wx.showToast = wx0.showToast; globalThis.wx.navigateTo = wx0.navigateTo;
  return Object.assign({ hit }, rec);
}

(async function () {
  console.log('\n【d449】plan noCompany 读失败只 toast');
  for (const rel of ['pages/plan/index.js', 'pages/add-tool/pg-plan/index.js']) {
    console.log('\n' + rel);
    let r = await run(rel, 'throw');
    ok(r.hit === true, '读失败：仍接住这条拒绝（hit）');
    ok(r.toast.length === 1 && /没加载出来/.test(r.toast[0]), '读失败：调了 showToast「' + r.toast[0] + '」');
    ok(r.modal.length === 0 && r.nav.length === 0, '读失败：没弹窗、没 navigateTo（modal ' + r.modal.length + '、nav ' + r.nav.length + '）');
    r = await run(rel, { req: { _id: 'q1' } });
    ok(r.modal.length === 1 && /还不能提计划/.test(r.modal[0]) && r.toast.length === 0, '读成功、有在等的：弹「公司全称在等领导批」，不 toast');
    r = await run(rel, {});
    ok(r.modal.length === 1 && r.toast.length === 0, '读成功、没提过：弹「去补全」，不 toast');
  }
  console.log('\n【d449】' + (bad ? '❌ ' + bad + ' 条不过' : '✅ 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
