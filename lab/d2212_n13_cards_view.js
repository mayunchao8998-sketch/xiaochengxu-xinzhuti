// d2212 N13-v4 视图数据 cards.js：数字全来自传入数据；吨 3 位；数格不串点；入场与卡内动效 3 秒内收尾；无数据的卡不出。反证：改源码，对应断言必须变红
const path = require('path'), fs = require('fs'), Module = require('module');
const F = path.join(__dirname, '../miniprogram/pages/approve/aisug/cards.js');
const SRC = fs.readFileSync(F, 'utf8');
const loadSrc = s => { const m = new Module(F); m.filename = F; m.paths = []; m._compile(s, F); return m.exports; };
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const D = { approved: 7, rejected: 2, tons: 123.4567, days: [1, 0, 3, 2, 1], today: 4, types: { plan: 4, out: 2, data: 1 }, wait: { customer: '丙客户', tons: 8.5, days: 3, cars: 2 } };
function run(C) {
  const cs = C.build(D), out = {};
  ok(cs.length === 3 && cs.map(c => c.k).join() === 'k1,k2,k3', '1 三张卡都出，顺序 已批 / 占比 / 待出库');
  const [a, b, c] = cs;
  out.a = a.cells.map(x => x.text).join('|') === '7|123.457|2';
  ok(out.a, '2 卡 1 数格 = 已批 7 / 计划吨数 123.457（3 位）/ 驳回 2，全部来自数据（实得 ' + a.cells.map(x => x.text).join('|') + '）');
  out.a2 = a.days.map(d => d.text).join('') === '10321' && a.days.filter(d => d.mx).length === 1 && a.days[2].mx && a.days[4].td;
  ok(out.a2, '3 卡 1 五日柱 = 1,0,3,2,1，最多的周三带 mx，今天周五带 td');
  out.b = b.cells.map(x => x.text).join('|') === '4|2|1' && b.prop.reduce((s, p) => s + p.c, 0) === 7 && /计划单/.test(b.title);
  ok(out.b, '4 卡 2 三类 4/2/1，占比条合计 7，标题取最多的计划单');
  out.c = c.cells[0].text === '8.500' && c.cells[1].text === '3' && c.cells[2].text === '2' && /丙客户 8\.500 吨批后 3 天没出库/.test(c.title);
  ok(out.c, '5 卡 3 待出库 8.500 吨 / 已等 3 天 / 2 辆，标题 ' + c.title);
  const tms = cs.map(x => { let mx = 0; const re = /animation-delay:([^;]*);animation-duration:([\d.]+)s/g;
    JSON.stringify(x, null, 0); const strs = []; (function w(o) { if (o && typeof o === 'object') Object.keys(o).forEach(k => w(o[k])); else if (typeof o === 'string') strs.push(o); })(x);
    strs.forEach(s => { let m; while ((m = re.exec(s))) { const dl = m[1]; let t = 0; const bm = /var\(--(b|d)\) \+ \.?([\d.]+)s/.exec(dl.replace(/calc\(|\)$/g, m => m)) ; const base = /--b/.test(dl) ? Number(x.b) : Number(x.d); const add = (/\+ *(\.?[\d.]+)s/.exec(dl) || [0, 0])[1]; t = base + Number(add) + Number(m[2]); if (t > mx) mx = t; } });
    return mx; });
  out.t = Math.max.apply(null, tms) <= 3.0;
  ok(out.t, '6 卡内数字动效最晚收尾 ' + tms.map(t => t.toFixed(2)).join(' / ') + ' 秒，均在 3 秒内');
  out.p = cs.every(x => x.cells.every(y => y.parts.every(p => p.s !== '·')));
  ok(out.p, '7 数格里没有「·」串联');
  const z = C.build({ approved: 0, rejected: 0, types: {}, days: [], wait: null });
  const e1 = C.build(null).length === 0 && z.length === 1 && z[0].k === 'k1' && /本周已批 0 单/.test(z[0].title) && z[0].cells[1].text === '0.000';
  out.e = e1; ok(e1, '8 取不到数据（null）不出卡；服务端回了数但本周一单没批，也出卡 1「本周已批 0 单」（问137）');
  const w0 = C.build({ approved: 0, rejected: 0, wait: { customer: '', tons: 2, days: 0, cars: 0 } });
  out.w = w0.length === 2 && w0[1].k === 'k3' && w0[1].cells[2].text === '—' && /^2\.000 吨批后待出库$/.test(w0[1].title);
  ok(out.w, '9 本周没批但有等出库：出卡 1＋卡 3；0 天写「批后待出库」、0 车显示「—」（' + (w0[1] && w0[1].title) + '）');
  return out;
}
const real = run(loadSrc(SRC));
console.log('--- 反证 ---');
const mut = (name, from, to, key) => {
  if (SRC.indexOf(from) < 0) { ok(false, '反证前提丢了：' + name); return; }
  let r; const orig = console.log; const buf = []; const ob = bad, on = n;
  console.log = x => buf.push(x); try { r = run(loadSrc(SRC.replace(from, to))); } catch (e) { r = {}; } console.log = orig;
  bad = ob; n = on;
  ok(r[key] === false || r[key] === undefined, '反证：' + name + ' → 对应断言变红');
};
mut('吨数写死', "r3(d.tons).toFixed(3)", "'0.000'", 'a');
mut('已等天数写死', "const tons = r3(w.tons).toFixed(3), days = n0(w.days)", "const tons = r3(w.tons).toFixed(3), days = 9", 'c');
mut('吨数改 2 位', "r3(w.tons).toFixed(3)", "r3(w.tons).toFixed(2)", 'c');
mut('周几错位', "i === today", "i === today - 1", 'a2');
mut('数格改点号串', "text: String(c),", "text: String(c) + '·',", 'a2');
mut('卡 3 动效拖到 3 秒外', "Math.min(1.2, Math.max(0.4, days * 0.4))", "9", 't');
mut('无数据也出卡', "if (!d || typeof d !== 'object') return [];", "if (!d || typeof d !== 'object') d = { approved: 1, rejected: 0, types: {}, days: [] };", 'e');
mut('问137 回退：本周没批就不出卡', "  cs.push(card1(d));", "  if (n0(d.approved) + n0(d.rejected) > 0) cs.push(card1(d));", 'e');
mut('0 车不写破折号', "cars > 0 ? stepCell", "true ? stepCell", 'w');
console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
process.exit(bad ? 1 : 0);
