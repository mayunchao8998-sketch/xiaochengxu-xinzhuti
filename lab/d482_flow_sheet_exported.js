// d482 · 2026-09-29 代码：审核急件——流水页出库单浮层「这一车的单据」把已导出的提货单显示成「未导出」（真机 SJTH-202609-034，库里 exported:true）。
//   根因：fmt() 给浮层做的瘦身副本 _raw 漏抄 exported / ticketNo（sheetOf 按它们判导出），同时漏抄 mine（业务经理「标记已开票」按它判本人名下）。
//   修法：_raw 补抄这三样。只改小程序。
// 反证（临时副本撤修复，子进程重跑）：R1 撤补抄 → e1、e3 必须红。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const CHILD = process.env.D482_CHILD === '1';
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

async function main() {
  const { mkPage } = require('./mpload');
  const flush = () => new Promise(r => setTimeout(r, 0));
  const base = { mode: 'out', truck: '晋HW7176', planCode: 'JH-202609-026', date: '2026-09-29', totalWeight: 35.486, items: [{ spec: 'Φ20' }, { spec: 'Φ25' }], saleSettleStatus: 'settled', saleCode: 'XS-202609-034' };
  const rows = [
    Object.assign({ _id: 'a', code: 'SJTH-202609-034', exported: true, ticketNo: '', mine: false }, base),
    Object.assign({ _id: 'b', code: 'SJTH-202609-035', exported: false }, base),
    Object.assign({ _id: 'c', code: 'SJTH-OLD', ticketNo: 'T-1' }, base)
  ];
  wx.setStorageSync('user_role', 'keeper');
  const p = mkPage('pages/list/index.js', { call: async a => (a === 'qFlow' ? { list: rows, hasMore: false, next: null } : []) });
  p.setData({ ym: '2026-09', list: [], page: 0, done: false, loading: false, flt: 'all' });
  await new Promise(r => p.loadMore(r)); await flush();
  const line = id => { p.tapItem({ currentTarget: { dataset: { id: id } } }); return ((p.data.sheet && p.data.sheet.chain) || []).map(x => x.t).filter(t => /^提货单/.test(t))[0] || ''; };
  const la = line('a'), lb = line('b'), lc = line('c');
  ok('e1', la === '提货单 SJTH-202609-034', '★ 已导出（exported:true）→ 不带「未导出」（得「' + la + '」）');
  ok('e2', /　未导出$/.test(lb), '没导出 → 照旧「未导出」（得「' + lb + '」）');
  ok('e3', lc === '提货单 SJTH-OLD', '★ 老手工单有 ticketNo → 不带「未导出」（得「' + lc + '」）');
  const ra = p.data.list.find(x => x._id === 'a')._raw;
  ok('e4', ra.mine === false, 'mine 抄进浮层数据（得 ' + ra.mine + '）');
}

const MUTS = { R1: { want: ['e1', 'e3'], files: { 'miniprogram/pages/list/index.js': s => { const a = '      exported: o.exported, ticketNo: o.ticketNo, mine: o.mine\n'; if (s.indexOf(a) < 0) throw new Error('R1 没找到'); return s.rg(a, '      _x: 0\n'); } } } };
function mutate(key) {
  const M = MUTS[key], src = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd482-'));
  fs.mkdirSync(path.join(tmp, 'lab'));
  fs.readdirSync(__dirname).filter(f => /\.js$/.test(f)).forEach(f => fs.copyFileSync(path.join(__dirname, f), path.join(tmp, 'lab', f)));
  fs.cpSync(path.join(src, 'miniprogram'), path.join(tmp, 'miniprogram'), { recursive: true });
  Object.keys(M.files).forEach(f => { const fp = path.join(tmp, f); fs.writeFileSync(fp, M.files[f](fs.readFileSync(fp, 'utf8'))); });
  const r = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename))], { env: Object.assign({}, process.env, { D482_CHILD: '1' }), encoding: 'utf8', maxBuffer: 1 << 26 });
  fs.rmSync(tmp, { recursive: true, force: true });
  return { red: M.want.filter(id => (r.stdout || '').indexOf('RESULT ' + id + '=0') >= 0), out: r.stdout || '', err: r.stderr || '' };
}

(async () => {
  console.log('\n【d482】流水浮层：已导出的提货单不显示「未导出」');
  try { await main(); } catch (e) { console.error(e); bad++; }
  if (CHILD) { Object.keys(R).forEach(k => console.log('RESULT ' + k + '=' + (R[k] ? 1 : 0))); process.exit(0); }
  console.log('\n══ 反证：撤掉修复，目标项必须报红 ══');
  Object.keys(MUTS).forEach(k => {
    const x = mutate(k);
    ok('m' + k, x.red.length === MUTS[k].want.length, k + ' 报红 ' + x.red.length + '/' + MUTS[k].want.length + '（' + MUTS[k].want.join('、') + '）' + (x.red.length ? '' : ' 子进程末行：' + (x.out + x.err).trim().split('\n').slice(-2).join(' | ')));
  });
  console.log(bad ? `\n❌ d482 有 ${bad} 处不对` : '\n✅ d482 全部通过');
  process.exit(bad ? 1 : 0);
})();
