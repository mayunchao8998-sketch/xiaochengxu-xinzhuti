// -*- coding: utf-8 -*-
// d6523 · 问841②：周报页 375 真渲染两态——周一（没有过完的整天，整块比较不出，库存比较行也不出）、周三（有比较）。页面数据取自真实 build＋页面 view。
// 每态出整页＋四角放大（左上、右上、左下、右下，各 375×375 取景放大 2 倍），不画红框；页检（重叠、undefined、被遮、横向溢出）必须零项。截图放 /Volumes/尿袋/渲染/问841②。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const root = path.join(__dirname, '..');
const { pageHtml } = require('./e5b_expand.js');
const fix = require('./d2860_fix.js');
const { prep, renderBatch } = require('./d2433_render_lib.js');
const WR = require('../cloudfunctions/api/weeklyreport.js');
const out = process.env.RENDER_OUT || '/Volumes/尿袋/渲染/问841②';
fs.mkdirSync(out, { recursive: true });
let FAIL = 0; const ok = (c, m) => { if (!c) FAIL++; console.log((c ? '  ✔ ' : '  ❌ ') + m); };

const src = rows => ({ complete: true, stable: true, rows });
const od = (id, date, w) => ({ _id: id, code: id, mode: 'out', date, orgUnit: '电商分公司', salesOpenid: 'fake-sales-a', payStatus: 'unpaid', items: [{ spec: 'Φ16×9000', weight: w, saleAmount: w * 3300 }] });
const docs = [
  { _id: 'in1', code: 'IN1', mode: 'in', date: '2026-09-01', items: [{ spec: 'Φ16×9000', weight: 1000, settled: true, costPrice: 3000, costAmount: 3000000 }] },
  od('a1', '2026-09-28', 10), od('a2', '2026-09-29', 20), od('a3', '2026-09-30', 40),
  od('b1', '2026-10-05', 1), od('b2', '2026-10-06', 2), od('b3', '2026-10-07', 4)
];
const input = today => ({ sources: { orders: src(docs), prices: src([]), plans: src([]), users: src([{ _id: 'm', _openid: 'fake-sales-a', role: 'sales', status: 'active' }]),
  millstock: src([{ _id: 'CONFIG', fundBatches: [{ id: 'f', date: '2026-09-01', amount: 2000000 }] }]) }, today, asOfMs: Date.parse(today + 'T01:00:00Z') });
function viewOf(r) {
  const c = { require: m => /weeklysay/.test(m) ? require('../miniprogram/pages/report/weeklysay.js') : (/reportjump/.test(m) ? { canJump: () => true } : { specShort: s => s }), Page() {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'miniprogram/pages/report/index.js'), 'utf8') + '\nthis.render = view;', c, { filename: 'report.js' });
  return c.render(r, { fundOk: true, cmpW: '比上周同期' });
}
const sips = a => cp.spawnSync('sips', a, { encoding: 'utf8' });
(async () => {
  const base = fix('report/index', false);
  const jobs = [];
  const states = [['周一', '2026-10-05'], ['周三', '2026-10-07']];
  for (const [name, today] of states) {
    const r = WR.build(Object.assign(input(today), { period: { kind: 'week' } }));
    const v = viewOf(r);
    ok(v && v.ok, name + '：真实 build＋view 出得来');
    const hasCmp = v.cards.some(c => c.cmp);
    ok(name === '周一' ? (!hasCmp && v.chg === null && v.factors === null && v.inv.every(x => !x.cmp)) : (hasCmp && !!v.chg && !!v.factors), name + (name === '周一' ? '：整块比较（含库存比较行）都不出' : '：比较块在'));
    const d = JSON.parse(JSON.stringify(base)); d.kind = 'week'; d.narrow = false; d.fundOk = true; d.v = v;
    const html = pageHtml('pages/report/index', d, true);
    ok(!/undefined|NaN/.test(html.replace(/<style[\s\S]*?<\/style>/g, '')), name + '：页面文本无 undefined／NaN');
    jobs.push({ tag: 'q841-' + name, w: 750, html: prep(html, 750), png: path.join(out, name + '-整页-375.png'), badge: null });
  }
  const res = await renderBatch(jobs, path.join(out, '_tmp'));
  for (const r of res) {
    const x = r.res, name = r.tag.replace('q841-', '');
    console.log(r.tag, 'scrollW', x.scrollW, 'scrollH', x.scrollH, 'over', JSON.stringify(x.over || []).slice(0, 200), 'squeeze', JSON.stringify(x.squeeze || []).slice(0, 200));
    ok(x.scrollW <= 750, name + '：无横向溢出');
    ok(!(x.over || []).length && !(x.squeeze || []).length, name + '：页检重叠／溢出／挤压零项');
    const png = path.join(out, name + '-整页-375.png');
    const info = sips(['-g', 'pixelWidth', '-g', 'pixelHeight', png]).stdout;
    const W = +/pixelWidth: (\d+)/.exec(info)[1], H = +/pixelHeight: (\d+)/.exec(info)[1];
    const S = 375;   // 取景边长（rpx）；四角各取一块再放大 2 倍
    const pos = { 左上: [0, 0], 右上: [0, W - S], 左下: [H - S, 0], 右下: [H - S, W - S] };
    for (const k of Object.keys(pos)) {
      const f = path.join(out, name + '-' + k + '放大.png');
      sips(['-c', String(S), String(S), '--cropOffset', String(pos[k][0]), String(pos[k][1]), png, '--out', f]);
      sips(['-z', String(S * 2), String(S * 2), f]);
      ok(fs.existsSync(f), name + '：' + k + '放大已出');
    }
  }
  fs.rmSync(path.join(out, '_tmp'), { recursive: true, force: true });
  console.log(FAIL ? '\n❌ d6523 失败 ' + FAIL + ' 项' : '\n✅ d6523 通过');
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
