// 问093-6 用价对账展开区排版；数来自服务端 qBoot recon，不自算。
const { SPEC_NAMES, specShort } = require('./specs.js');

const th = s => s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
function yuan(n) {   // 元：2 位小数 + 千分位
  const v = Number(n) || 0, a = (Math.round(Number((Math.abs(v) * 100).toPrecision(12))) / 100).toFixed(2).split('.');
  return (v < 0 ? '-' : '') + th(a[0]) + '.' + a[1];
}
const wan = n => ((Number(n) || 0) / 10000).toFixed(3);   // 万元 3 位
const ton = n => (Number(n) || 0).toFixed(3);              // 吨 3 位
const DASH = '—';

function cellA(lb, un, v, mut, bd) { return { lb: lb, un: un, v: v, mut: !!mut, bd: bd || '' }; }

// recon 缺（老服务端、无权）按空态画
function build(recon, fund) {
  const f = fund || {};
  const rows = recon && Array.isArray(recon.rows) ? recon.rows.slice() : [];
  rows.sort((a, b) => {
    const ia = SPEC_NAMES.indexOf(a.spec), ib = SPEC_NAMES.indexOf(b.spec);
    return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
  });
  const empty = !rows.length;
  const t = (recon && recon.tot) || {};
  const anyPend = rows.some(r => r.bzpend);
  const a = empty
    ? [cellA('在库货值', '', DASH, true), cellA('资金成本', '', DASH, true), cellA('保本货值', '', DASH, true), cellA('未计价（吨）', '', DASH, true)]
    : [cellA('在库货值', '', wan(t.val)), cellA('资金成本', '', wan(t.fund)),
       cellA('保本货值', '', wan((Number(t.val) || 0) + (Number(t.fund) || 0)), false, ''),
       cellA('未计价（吨）', '', ton(t.unp), !(Number(t.unp) > 0.0005))];
  const b = [cellA('直发', '', f.directAll || '0.000'), cellA('其中未回款', '', f.direct || '0.000')];
  if (!empty && Number(t.estRows) > 0) b.push(cellA('暂估（行）', '', String(Math.round(Number(t.estRows)))));
  const secs = rows.map(r => {
    const name = specShort(r.spec);
    // 问108-16：cells 是规格结存卡点开后的格，与上面各字段同一份数；t 是小签
    // 问595②（用户：不要均价，还是先进先出）：去「账本均价」格；问770：再去「保本价」格（那是剩余层加权均价＋资金成本）；差额（按吨加权平均库龄算的资金成本）也去，只留货值、库龄两格
    const cl = (v, c) => ({ v: v, c: c || '' });
    if (r.over) return { spec: r.spec, name: name, age: '库龄 ' + DASH, unp: '', k0: 'red', k: 'mut', tons: '-' + ton(-r.tons), val: DASH, estBd: '', bzBd: '',
      cells: [cl(DASH, 'mut'), cl(DASH, 'mut')], tags: [] };
    if (r.allunp) return { spec: r.spec, name: name, age: '库龄 ' + DASH, unp: '', k0: '', k: 'chk', tons: ton(r.tons), val: DASH, estBd: '', bzBd: '',
      cells: [cl(DASH, 'chk'), cl(DASH, 'mut')], tags: ['未计价 ' + ton(r.tons) + ' 吨'] };
    const ageN = String(Math.round(Number(r.age) || 0));
    const age = '库龄 ' + ageN + ' 天';
    const unpT = Number(r.unp) > 0.0005 ? '未计价 ' + ton(r.unp) + ' 吨' : '';
    const pend = !!r.bzpend;
    return { spec: r.spec, name: name, age: age, unp: unpT, k0: '', k: '',
      tons: ton(r.tons), val: wan(r.val), estBd: r.est ? '暂估' : '', bzBd: '',   // 问1166：旧 pend ? '待核' : ''

      cells: [cl(wan(r.val)), cl(ageN)],
      tags: (r.est ? ['暂估'] : []).concat(unpT ? [unpT] : []) };
  });
  const cov = Array.isArray(f.priceCov) ? f.priceCov : [];
  const last = cov.length ? cov[cov.length - 1].date : DASH;
  const gaps = (Array.isArray(f.missList) ? f.missList : []).map(m => ({ mk: m.mk, date: m.date, sshort: m.sshort }));
  return { empty: empty, a: a, b: b, secs: secs, gaps: gaps, pjN: String(cov.length), pjLast: last };
}

// 问108-18：未结算数格；数来自服务端 pendStat（只有 fundSeeOk 的人带），金额元→万元 3 位，天数取整；有未定价的单子金额不含它们、未结算格带「待核」
function pendView(ps, n) {
  if (!ps || typeof ps !== 'object') return null;
  return { amt: wan(ps.amt), n: String(Math.round(Number(n) || 0)), w: String(Math.round(Number(ps.wDays) || 0)), mx: String(Math.round(Number(ps.maxDays) || 0)), chk: Math.max(0, Math.round(Number(ps.unpricedN) || 0)) };   // 问431/432/445：待核带笔数（0＝无待核）
}

module.exports = { build: build, pendView: pendView, yuan: yuan, wan: wan, ton: ton };
