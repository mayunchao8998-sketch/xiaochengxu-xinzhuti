// x_aipagefuzz · 2026-09-17：识别页 + AI 校对的随机操作顺序演练
// 随机：换图、手改、AI 结果早到/晚到/失败、弹层采纳/关闭、取消、保存。
// 断言：保存出去的 = 人看到的（手改 + 只有「采纳」的格子换成 AI 值）；旧图的 AI 结果不串到新图；不抛错。
// 用法：node x_aipagefuzz.js [轮数=40] [种子]
const { mkPage } = require('./mpload');
const ROUNDS = Number(process.argv[2]) || 40;
let SEEDV = Number(process.argv[3]) || 917;
const rnd = () => { SEEDV = (SEEDV * 1103515245 + 12345) % 2147483648; return SEEDV / 2147483648; };
const pick = a => a[Math.floor(rnd() * a.length)];
const W = globalThis.wx;
// 时间压缩：页面和 utils/ai.js 里的轮询等待统统缩到 1/100
const realST = global.setTimeout;
global.setTimeout = (fn, ms, ...a) => realST(fn, Math.max(0, Math.round((ms || 0) / 100)), ...a);
const sleep = ms => new Promise(r => realST(r, ms));
let fails = 0, steps = 0;
const bad = (m) => { fails++; if (fails <= 25) console.log('  ❌ ' + m); };

let fileSeq = 0, aiMode = 'on', AIRES = {};   // fileID → { diffs, readyAfter }
W.cloud.uploadFile = async () => ({ fileID: 'cloud://e/millocr/' + (++fileSeq) + '.png' });
W.chooseMedia = o => o.success({ tempFiles: [{ tempFilePath: '/tmp/a.png' }] });
W.showModal = o => o && o.success && o.success({ confirm: true });
let OCR = null;
W.cloud.callFunction = async ({ name, data }) => {
  if (name === 'settle') return { result: OCR(data) };
  if (name !== 'ai') return { result: {} };
  if (aiMode === 'down') throw new Error('no ai');
  if (data.action === 'aiConfig') return { result: { ok: true, data: { on: aiMode === 'on' } } };
  if (data.action === 'docShadow') return { result: { ok: true, data: {} } };
  if (data.action === 'qDoc') {
    const x = AIRES[data.fileID];
    if (!x) return { result: { ok: true, data: { status: 'none' } } };
    if (x.fail) return { result: { ok: true, data: { status: 'failed' } } };
    if (--x.readyAfter > 0) return { result: { ok: true, data: { status: 'running' } } };
    return { result: { ok: true, data: { status: 'done', diffs: x.diffs, low: [] } } };
  }
  if (data.action === 'docConfirm') return { result: { ok: true } };
  return { result: { ok: false } };
};

async function millRound() {
  let saved = null;
  const pg = mkPage('pages/millstock/index.js', { call: async (a, d) => { if (a === 'saveMillStock') saved = d; return a === 'qMillStock' ? { rows: [] } : {}; } });
  pg.regroup = () => {}; pg.setAsOf = () => {};
  let model = null;   // 期望：{ file, rows(人看到的), rule(弹层依据) }
  for (let s = 0; s < 25; s++) {
    steps++;
    // 弹层有遮罩：开着的时候人只能采纳 / 关闭 / 干等（后台结果照样会回来）
    const act = pg.data.cfShow ? pick(['adopt', 'close', 'wait']) : pick(['pic', 'pic', 'edit', 'edit', 'adopt', 'close', 'cancel', 'save', 'wait', 'wait']);
    try {
      if (act === 'pic') {
        const n = 1 + Math.floor(rnd() * 3);
        const rows = Array.from({ length: n }, (_, i) => (rnd() < 0.7
          ? { cat: '螺纹钢', name: 'Φ' + (12 + i * 2) + '×9000', multi: true, e4: Math.floor(rnd() * 100), e5: Math.floor(rnd() * 100), ty: Math.floor(rnd() * 100) }
          : { cat: '盘螺', name: '盘螺Φ' + (6 + i * 2), multi: false, stock: Math.floor(rnd() * 100) }));
        OCR = () => ({ ok: true, sheetDate: '2026-09-17', rows: JSON.parse(JSON.stringify(rows)) });
        const file = 'cloud://e/millocr/' + (fileSeq + 1) + '.png';
        const diffs = [];
        rows.forEach((r, i) => (r.multi ? ['e4', 'e5', 'ty'] : ['stock']).forEach(k => { if (rnd() < 0.3) diffs.push({ field: 'rows.' + i + '.' + k, rule: r[k], ai: r[k] + 7 }); }));
        if (rnd() < 0.2) diffs.push({ field: 'rows.9.e4', rule: null, ai: 5 });   // 只有一边有的行
        AIRES[file] = { diffs, readyAfter: Math.floor(rnd() * 4), fail: rnd() < 0.1 };
        aiMode = pick(['on', 'on', 'on', 'off', 'down']);
        pg.choosePic();
        await sleep(5);
        model = { file, rows: JSON.parse(JSON.stringify(rows)).map((r, i) => Object.assign({ uid: 'm' + i }, r)), rule: rows, diffs };
      } else if (act === 'edit' && model && pg.data.step === 'ocrConfirm' && pg.data.ocrRows.length) {
        const i = Math.floor(rnd() * pg.data.ocrRows.length);
        const r = pg.data.ocrRows[i];
        const f = r.multi ? pick(['e4', 'e5', 'ty']) : 'stock';
        const v = Math.floor(rnd() * 200);
        pg.onOcrNum({ currentTarget: { dataset: { i, f } }, detail: { value: String(v) } });
        const mi = model.rows.findIndex(x => x.name === r.name);
        if (mi >= 0) model.rows[mi][f] = v;
      } else if (act === 'adopt' && pg.data.cfShow) {
        const fields = pg.data.cfFields;
        const ai = {}; model.diffs.forEach(d => { ai[d.field] = d.ai; });
        const cand = fields.filter(f => ai[f.key] !== undefined);
        const adopted = cand.filter(() => rnd() < 0.6).map(f => f.key);
        const values = {}; fields.forEach(f => { values[f.key] = adopted.indexOf(f.key) >= 0 ? String(ai[f.key]) : f.value; });
        pg.onCfConfirm({ detail: { values, adopted } });
        adopted.forEach(k => { const m = /^rows\.(\d+)\.(\w+)$/.exec(k); if (!m) return; const name = model.rule[Number(m[1])].name; const mi = model.rows.findIndex(x => x.name === name); if (mi >= 0) model.rows[mi][m[2]] = Number(ai[k]); });
        if (pg.data.cfShow) bad('采纳后弹层没关');
      } else if (act === 'close' && pg.data.cfShow) {
        pg.onCfClose();
      } else if (act === 'cancel') {
        pg.cancelOcr(); model = null;
      } else if (act === 'save' && pg.data.step === 'ocrConfirm') {
        saved = null;
        pg.confirmMill(); await sleep(3);
        if (!saved) { bad('点了保存没发出去'); continue; }
        const want = model.rows.map(r => r.multi ? [r.name, r.e4, r.e5, r.ty].join('/') : [r.name, r.stock].join('/')).join(' ');
        const got = saved.rows.map(r => r.multi ? [r.name, r.e4, r.e5, r.ty].join('/') : [r.name, r.stock].join('/')).join(' ');
        if (want !== got) bad('厂库存保存的和人看到的不一样\n     想要 ' + want + '\n     实际 ' + got);
        model = null;
      } else if (act === 'wait') {
        await sleep(Math.floor(rnd() * 30));
      }
      // 弹层只能属于当前这张图
      if (pg.data.cfShow && (!model || pg.data.cfFile !== model.file)) bad('弹层不是当前这张图的（' + pg.data.cfFile + ' vs ' + (model && model.file) + '）');
      if (pg.data.cfShow && !pg.data.cfFields.some(f => model.diffs.some(d => d.field === f.key))) bad('弹了一个没有可采纳项的空层');
      if (model && pg.data.step === 'ocrConfirm') {
        const a = pg.data.ocrRows.map(r => [r.name, r.e4, r.e5, r.ty, r.stock].join('/')).join(' ');
        const b = model.rows.map(r => [r.name, r.e4, r.e5, r.ty, r.stock].join('/')).join(' ');
        if (a !== b) bad('页面上的数和预期不一致（动作 ' + act + '）\n     页面 ' + a + '\n     预期 ' + b);
      }
    } catch (e) { bad('抛错 ' + act + '：' + (e && e.stack || e).toString().split('\n').slice(0, 2).join(' | ')); }
  }
  await sleep(40);
}

(async () => {
  console.log('\n【x_aipagefuzz】建龙库存页随机操作 ' + ROUNDS + ' 轮，种子 ' + SEEDV);
  for (let i = 0; i < ROUNDS; i++) await millRound();
  console.log(fails === 0 ? '\n✅ x_aipagefuzz 全部通过（' + steps + ' 步）' : '\n❌ x_aipagefuzz 有 ' + fails + ' 处问题（' + steps + ' 步）');
  process.exit(fails === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
