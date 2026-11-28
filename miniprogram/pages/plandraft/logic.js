// 2026-10-23 问088 L431 客户需求表草稿：纯函数（规格对照、缺项判定、分档计数、提交体）。不碰网络。
// 口径：草稿只是草稿，「核对无误」之后才计入；缺项草稿不能核对、不能提交；付款只认先款后货。
const { SPECS, SPEC_NAMES, MAX_CAR_TONS } = require('../../utils/specs.js');
const PAY_OK = '先款后货';
const PREPAY = /^(先款后货|先款|预付|预付款|款到发货|全款|现款)$/;

function milliOf(raw) {   // 吨数文本 → 千分位整数；kg／公斤、负数、非数、超三位小数一律 null（页面当缺项，不猜）
  const s = String(raw === undefined || raw === null ? '' : raw).replace(/\s/g, '').replace(/(吨|t|T)$/, '').replace(/,/g, '');
  if (!/^\d+(\.\d{1,3})?$/.test(s)) return null;
  const p = s.split('.'), m = Number(p[0]) * 1000 + Number(((p[1] || '') + '000').slice(0, 3));
  return Number.isSafeInteger(m) && m > 0 ? m : null;
}
function tonsFmt(m) { return (Math.round(m || 0) / 1000).toFixed(3); }
function priceOf(raw) {
  const s = String(raw === undefined || raw === null ? '' : raw).replace(/[,\s元]/g, '');
  const n = /^\d+(\.\d{1,2})?$/.test(s) ? Number(s) : NaN;
  return n > 0 ? n : 0;
}
// 规格对照：全名直接对上；「盘螺 8」→ 盘螺Φ8；「三级螺纹 25」只有一种定尺才定下，9／12 米都有就给候选让人选，不替人猜
function resolveSpec(raw) {
  const s = String(raw || '').replace(/\s/g, '');
  if (!s) return { spec: '', cands: [] };
  if (SPEC_NAMES.indexOf(s) >= 0) return { spec: s, cands: [] };
  const m = String(raw).match(/(?:^|\D)(\d{1,2})(?!\d)/);
  if (!m) return { spec: '', cands: [] };
  const d = m[1];
  if (/盘螺|盘圆/.test(s)) { const n = '盘螺Φ' + d; return SPEC_NAMES.indexOf(n) >= 0 ? { spec: n, cands: [] } : { spec: '', cands: [] }; }
  if (/螺纹|钢筋|三级|Φ|φ/.test(s)) {
    const len = /9000|9米|9m/i.test(s) ? 9000 : (/12000|12米|12m/i.test(s) ? 12000 : 0);
    const c = SPECS.filter(x => x.cat === '螺纹钢' && x.name.indexOf('Φ' + d + '×') === 0 && (!len || x.name.slice(-4) === String(len).slice(0, 4) || x.name.indexOf('×' + len) > 0)).map(x => x.name);
    if (c.length === 1) return { spec: c[0], cands: [] };
    return { spec: '', cands: c };
  }
  return { spec: '', cands: [] };
}
function payOf(raw) {
  const s = String(raw || '').replace(/\s/g, '');
  if (!s) return { pay: '', bad: false };
  return PREPAY.test(s) ? { pay: PAY_OK, bad: false } : { pay: '', bad: true };
}
const YMD = /^\d{4}-\d{2}-\d{2}$/;
// 云端 planbatch.parse 的一张草稿 → 页面草稿
function fromRaw(raw, i) {
  const p = payOf(raw.payRaw);
  return {
    id: 'd' + (i + 1), n: i + 1, customer: String(raw.customer || ''), project: String(raw.project || ''), address: String(raw.address || ''),
    date: String(raw.date || ''), manager: String(raw.manager || ''), pay: p.pay, payBad: p.bad, payRaw: String(raw.payRaw || ''),
    items: (raw.items || []).map(it => { const r = resolveSpec(it.specRaw); return { specRaw: it.specRaw, spec: r.spec, cands: r.cands, milli: milliOf(it.tonsRaw), tonsRaw: it.tonsRaw, price: priceOf(it.priceRaw), row: it.row }; }),
    srcRows: (raw.srcRows || []).slice(), ok: false, st: 'idle', code: '', err: ''
  };
}
function missingOf(d, role) {
  const m = [];
  if (!String(d.customer || '').trim()) m.push('客户');
  if (!d.items.length || d.items.some(it => !it.spec)) m.push('规格');
  if (d.items.some(it => !it.milli)) m.push('吨数');
  if (d.items.some(it => !(it.price > 0))) m.push('单价');
  if (d.payBad) m.push('付款须先款后货'); else if (!d.pay) m.push('付款方式');
  if (!String(d.project || '').trim()) m.push('项目名称');
  if (!String(d.address || '').trim()) m.push('项目地点');
  if (d.date && !YMD.test(d.date)) m.push('提货日');
  if (role === 'admin' && !String(d.manager || '').trim()) m.push('业务经理');
  if (d.items.reduce((a, it) => a + (it.milli || 0), 0) > MAX_CAR_TONS * 1000) m.push('超一车上限');
  return m;
}
// 状态：done 已提交｜busy 提交中｜missing 缺项｜checked 已核对｜todo 待核对
function stateOf(d, role) {
  if (d.st === 'done') return 'done';
  if (d.st === 'busy') return 'busy';
  if (missingOf(d, role).length) return 'missing';
  return d.ok ? 'checked' : 'todo';
}
function totalMilli(d) { return d.items.reduce((a, it) => a + (it.milli || 0), 0); }
function view(drafts, role) {
  return drafts.map(d => {
    const m = missingOf(d, role), st = stateOf(d, role);
    return { id: d.id, n: d.n, customer: d.customer || '（缺客户）', specs: d.items.map(it => it.spec || it.specRaw).filter((x, i, a) => x && a.indexOf(x) === i).join('、'),
      tons: tonsFmt(totalMilli(d)), st, tag: st === 'done' ? '已提交' : st === 'busy' ? '提交中' : st === 'missing' ? (m.length === 1 ? '缺' + m[0] : '缺 ' + m.length + ' 项') : st === 'checked' ? '已核对' : '待核对',
      pick: st === 'checked' || st === 'done', canPick: st === 'checked', err: d.err || '' };
  });
}
function counts(drafts, role) {
  const c = { total: drafts.length, checked: 0, todo: 0, missing: 0, done: 0 };
  drafts.forEach(d => { const s = stateOf(d, role); if (s === 'checked') c.checked++; else if (s === 'todo') c.todo++; else if (s === 'missing') c.missing++; else if (s === 'done') c.done++; });
  return c;
}
// 只返回「已核对」的草稿；缺项、待核对、提交中、已提交一律不进（没有全选）
function submitList(drafts, role) { return drafts.filter(d => stateOf(d, role) === 'checked'); }
// 提交体：和问 AI 草稿卡的 submitPlan 同形（一份计划一辆车，付款走服务端先款后货）
function bodyOf(d) {
  return {
    trucks: [{ truckNo: '', driver: '', driverPhone: '', driverIdNo: '',
      rows: d.items.map(it => ({ cat: (SPECS.filter(x => x.name === it.spec)[0] || {}).cat || '螺纹钢', spec: it.spec, weight: it.milli / 1000, pieces: 0, quotePrice: it.price })) }],
    mode: 'out', delivery: 'self', customerName: String(d.customer).trim(), projectName: String(d.project).trim(), address: String(d.address).trim(),
    salesManager: String(d.manager || '').trim(), planDate: d.date || ''
  };
}
// 存入云端草稿：转成提计划页表单的形状（一辆车、多行规格），客户需求表来的行不带件数
function formOf(d) {
  const b = bodyOf(d);
  return { mode: 'single', carCount: 1, carCountInput: '1', cars: [{ prov: '晋', plateBody: '', driver: '', driverPhone: '', driverIdNo: '', rows: b.trucks[0].rows }],
    customerName: b.customerName, projectName: b.projectName, addrDetail: b.address, payMode: d.pay || '', planDate: b.planDate, salesManager: b.salesManager };
}
module.exports = { formOf, milliOf, tonsFmt, priceOf, resolveSpec, payOf, fromRaw, missingOf, stateOf, totalMilli, view, counts, submitList, bodyOf, PAY_OK };
