// d4077 · 问183 对话页防挤间距：实渲后量真实盒子间距（不读 CSS 文本）。205-75，只加严。
// 判据（docs/设计/问183-防挤间距规矩-20261029.md）：块＝32±8；跟＝16±8（操作行紧贴回答）；组＝48～64（回答／操作行→下一轮提问）；
// 组÷块 ≥1.5；跟<块<组；玻璃面（表格卡）上下 ≥16 不贴别的元素。750 宽与 640 宽各一次；撤修反证：删组距规则、把操作行上距归 0。
// 用法：UNITSTOCK_LEGACY_NEW=1 node lab/d4077_q183_chat_spacing_render.js
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const ROOT = path.join(__dirname, '..'), WXSS = path.join(ROOT, 'miniprogram/pages/aiask/index.wxss');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('✓ ' + m); } else { fail++; console.log('✗ ' + m); } };
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'd4077-'));
function measure(narrow, withActs, tag) {
  const { pageHtml } = require('./e5b_expand');
  const aiText = require('../miniprogram/pages/aiask/aiText.js');
  const TBL = [{ 品种: '三级螺纹 25', 可用: '58.4', 本周计划: '28.0' }, { 品种: '三级螺纹 32', 可用: '15.5', 本周计划: '12.5' }];
  const SRC = [{ code: 'RK-0001', id: 'o1', t: 12.3 }];
  const ai = { id: 'a1', who: 'ai', kind: 'answer', text: '本周能提 2 个品种。', blocks: [{ t: 'p', segs: [{ s: '本周能提 2 个品种。', b: true }] }], options: [], tbl: TBL, tbv: aiText.tblView(TBL), origin: aiText.originOf([{ tool: 'getStock' }], ''), grid: [{ k: '合计', v: '46.500', u: '吨', src: SRC }, { k: '待出库', v: '8.000', u: '吨', src: SRC }], rows: [], files: {}, pick: null, cfm: null, form: null, sh: null, wk: null, long: false, done: true, foot: true, tsig: 'x', ttl: '品种可用与本周计划', used: '库存', readAt: '09:41', pk: { questions: [] }, rmd: {} };   // 问1305-143 续：真页无 pk 时 pick-list 不渲；夹具给 pk 只为让操作行条件在展开器里成立，空宿主在 .acts 与 .me 之间会断开 .acts + .me 相邻，量前剔掉   // 问1305-143：wxml 操作行条件读 item.pk.questions，夹具缺 pk 则操作行不渲、跟／组反证全落空；提醒卡循环读 item.rmd，缺或空数组则宽松展开器灌示例卡插在回答与提问之间，故给空对象
  const data = Object.assign({ lite: false, narrow, on: true, ready: true, live: false, quicks: [], welcome: [], small: false, chips: [], incog: false, actsId: withActs ? 'a1' : '' }, { msgs: [{ id: 'u1', who: 'me', text: '本周能提哪些' }, ai, { id: 'u2', who: 'me', text: '再按客户拆' }] });
  const html = pageHtml('pages/aiask/index', data, true).replace(/<div data-host="pages_aiask_components_pick_list"[^>]*><\/div>/g, '').replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"');
  const js = `<script>window.addEventListener('load',()=>{const R=e=>e?e.getBoundingClientRect():null;const o={};
  const ai=document.querySelector('.ai'),tcg=document.querySelector('.tcg'),grid=document.querySelector('.grid.fin'),acts=document.querySelector('.acts'),mes=document.querySelectorAll('.me');
  const t=e=>e?Math.round(R(e).top*10)/10:null,b=e=>e?Math.round(R(e).bottom*10)/10:null;
  o.ok=!!(ai&&tcg&&grid&&mes.length===2);o.acts=!!acts;
  if(o.ok){o.blk=t(grid)-b(tcg);o.tcgPrev=t(tcg)-b(tcg.previousElementSibling||tcg.parentElement.previousElementSibling||ai);
    o.follow=acts?t(acts)-b(ai):null;o.grp=t(mes[1])-(acts?b(acts):b(ai));o.dom=acts?mes[1].previousElementSibling===acts:mes[1].previousElementSibling===ai;}
  const p=document.createElement('pre');p.id='__m';p.textContent=JSON.stringify(o);document.body.appendChild(p);});</script>`;
  const f = path.join(TMP, tag + '.html'); fs.writeFileSync(f, require('./_rpxfit.js').fit(html, narrow ? 640 : 750) + js);   // 问1049：640＝320pt，按 1rpx＝640÷750 px 缩
  const r = cp.spawnSync(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + path.join(TMP, 'ud' + tag), '--window-size=' + (narrow ? 640 : 750) + ',1600', '--virtual-time-budget=1000', '--dump-dom', 'file://' + f], { timeout: 45000, killSignal: 'SIGKILL', maxBuffer: 1 << 28 });
  const m = /<pre id="__m">([^<]*)<\/pre>/.exec(String(r.stdout || ''));
  if (!m) return null;
  const o = JSON.parse(m[1]), W = narrow ? 640 : 750, { px2rpx } = require('./_rpxfit.js');   // 问1049：量到的是物理像素，折回 rpx 再与 rpx 阈值比
  Object.keys(o).forEach(k => { if (typeof o[k] === 'number') o[k] = Math.round(px2rpx(o[k], W) * 10) / 10; });
  return o;
}
function judge(o, name) {
  ok(!!(o && o.ok), name + '：实渲拿到回答块、表格卡、数格、两条提问');
  if (!(o && o.ok)) return;
  ok(o.blk >= 24 && o.blk <= 40, name + '：块 表格卡→数格 ＝ ' + o.blk + '（应 32±8）');
  ok(o.tcgPrev >= 16, name + '：玻璃面上沿不贴上一元素 ＝ ' + o.tcgPrev + '（≥16）');
  ok(o.dom, name + '：下一轮提问紧跟在回答（或其操作行）之后');
  ok(o.grp >= 48 && o.grp <= 64, name + '：组 回答→下一轮提问 ＝ ' + o.grp + '（应 48～64）');
  ok(o.grp / o.blk >= 1.5, name + '：组÷块 ＝ ' + (o.grp / o.blk).toFixed(2) + '（≥1.5）');
  if (o.follow !== null) { ok(o.follow >= 8 && o.follow <= 24, name + '：跟 回答→操作行 ＝ ' + o.follow + '（应 16±8）'); ok(o.follow < o.blk && o.blk < o.grp, name + '：跟<块<组 ＝ ' + o.follow + '/' + o.blk + '/' + o.grp); }
}
function runAll(tag, quick) {
  // 每轮重载展开器：它按页缓存 wxss，不重载则撤修反证改盘上样式不生效（合并后实测 0 条转红）
  delete require.cache[require.resolve('./e5b_expand')];
  const out = []; [[false, true, '750 有操作行'], [false, false, '750 无操作行'], [true, true, '640 有操作行'], [true, false, '640 无操作行']].slice(0, quick ? 1 : 4).forEach(([n, a, nm], i) => { const o = measure(n, a, tag + i); out.push([o, nm]); }); return out; }
const base = runAll('b'); base.forEach(([o, nm]) => judge(o, nm));
// 撤修反证：临时改盘上 wxss（finally 还原），改后至少一条判据转红
const orig = fs.readFileSync(WXSS, 'utf8');
function withEdit(edit, fn) { try { fs.writeFileSync(WXSS, edit(orig)); return fn(); } finally { fs.writeFileSync(WXSS, orig); } }
function redCount(res) { let n = 0; const save = [pass, fail]; const log = console.log; console.log = () => {}; res.forEach(([o, nm]) => judge(o, nm)); console.log = log; n = fail - save[1]; pass = save[0]; fail = save[1]; return n; }
if (!process.env.D4077_NO_REVERSE) {
  const a = withEdit(s => s.replace(/\n\.acts \+ \.me[^\n]*/g, ''), () => redCount(runAll('r1', true)));
  ok(a > 0, '反证：删掉「操作行后的提问」组距规则 → 判据转红（' + a + ' 条）');
  // 合并后实测：归 0 只比原值少 8，仍落在 16±8 内不转红，故改为压到 -16（回答与操作行贴死）与撑到 64（跟 > 块）两向都要红
  const b = withEdit(s => s + '\n.acts{ margin-top:-16rpx !important; }\n', () => redCount(runAll('r2', true)));
  ok(b > 0, '反证：操作行上距压到 -16 → 判据转红（' + b + ' 条）');
  const b2 = withEdit(s => s + '\n.acts{ margin-top:64rpx !important; }\n', () => redCount(runAll('r4', true)));
  ok(b2 > 0, '反证：操作行上距撑到 64 → 判据转红（' + b2 + ' 条）');
  const c = withEdit(s => s + '\n.ai + .me, .acts + .me{ margin-top:32rpx !important; }\n', () => redCount(runAll('r3', true)));
  ok(c > 0, '反证：组距压成 32 → 判据转红（' + c + ' 条）');
}
fs.rmSync(TMP, { recursive: true, force: true });
console.log(fail ? '红 ' + fail : '全绿 ' + pass);
process.exit(fail ? 1 : 0);
