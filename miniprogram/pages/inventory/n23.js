// 2026-10-16 N23 库存页 AI 说明三段式：问题一句（带数）→ 依据 ≤3 数格＋出处一行 → 下一步 1～2 颗胶囊。
// 全部来自页面已有的数，不新算、不编；某类没数据就不出那张。胶囊只跳现有页面／本页现有动作，不改任何单、不发通知。
//   卡：{ id, tag, title, cells:[{l,n,cls}], src, opts:[{t, a}] }；a：age 按库龄排（本页 setSort）｜approve 去审批页｜flow 去流水页｜again 清掉重选
//   额度卡只在页面本来就给了额度的岗位（公司领导／贸易分公司领导／运维，由 _capHas 裁）且已到红线或超额时出；闻喜库不进这页。
const T = n => (Number(n) || 0).toFixed(3);

// cap：页面 data.cap；over：[{spec,inW,outW,over}]（吨，数值）；o：{ n19On }
function build(cap, over, o) {
  o = o || {};
  const out = [];
  if (cap && !cap.unavailable && cap.limitWan !== undefined && (cap.warn || cap.over)) {
    const opts = [];
    if (o.n19On) opts.push({ t: '看压得最久的规格', a: 'age' });
    opts.push({ t: '看待审采购', a: 'approve' });
    out.push({ id: 'cap', tag: '额度',
      title: cap.over ? '预付额度已超出 ' + String(cap.leftWan).replace('−', '') + ' 万元' : '预付额度只剩 ' + cap.leftWan + ' 万元，快到红线',
      cells: [{ l: '额度', n: cap.limitWan, u: '万元', cd: 'quota' }, { l: '已使用', n: cap.usedWan, u: '万元', cls: 'dn', cd: 'used' }, { l: '存货占用', n: cap.stockWan, u: '万元', cd: 'occ' }],
      src: '预付台账、在库成本', opts: opts });
  }
  const ov = (over || []).filter(x => x && x.over > 0.0005).sort((a, b) => b.over - a.over || String(a.spec).localeCompare(String(b.spec)))[0];
  if (ov) {
    out.push({ id: 'over', tag: '超卖', title: ov.spec + ' 出库比入库多 ' + T(ov.over) + ' 吨',
      cells: [{ l: '入库', n: T(ov.inW), u: '吨' }, { l: '出库', n: T(ov.outW), u: '吨' }, { l: '超卖', n: T(ov.over), u: '吨', cls: 'dn' }],
      src: '入库单、出库单', opts: [{ t: '看这个规格的出入库', a: 'flow', spec: String(ov.spec || '') }] });
  }
  return out;
}

// 对清单批量查：服务端回「认出的规格」（total＝认出几项），若同时回 unknown（没认出规格的行数）就按预览说「N 行里有 M 行没认出规格」并给「按这个格式再查」；
// 没回 unknown 时不知道总行数，只说认出几项、对上结存几项、没货几项
function lookupCard(total, hit, unknown) {
  total = Number(total) || 0; hit = Number(hit) || 0; unknown = Math.max(0, Math.floor(Number(unknown) || 0));
  if (!(total > 0)) return null;
  const miss = Math.max(0, total - hit);
  if (unknown > 0) {
    return { id: 'lk', tag: '核对', title: '清单 ' + (total + unknown) + ' 行里有 ' + unknown + ' 行没认出规格',
      cells: [{ l: '认出（行）', n: String(total) }, { l: '对上结存（行）', n: String(hit) }, { l: '没认出（行）', n: String(unknown), cls: 'dn' }],
      src: '清单文件、库存结存', opts: [{ t: '按这个格式再查', a: 'again' }] };
  }
  return { id: 'lk', tag: '核对', title: '清单认出 ' + total + ' 项规格，' + hit + ' 项对上结存',
    cells: [{ l: '认出（项）', n: String(total) }, { l: '对上结存（项）', n: String(hit) }, { l: '没货（项）', n: String(miss), cls: miss > 0 ? 'dn' : '' }],
    src: '清单文件、库存结存', opts: [] };
}
// 清单逐行：吨一律 3 位（服务端旧数 18.6 也在页面补成 18.600）；没认出规格的行（服务端 unknownRows＝[{row}]）照预览排在后面「(空) 第 N 行 无规格 没认出」
const T3 = x => { const n = Number(x); return isFinite(n) ? n.toFixed(3) : String(x); };
function lookupRows(rows, unknownRows) {
  const out = (Array.isArray(rows) ? rows : []).map((r, i) => Object.assign({}, r, {
    k: 'r' + i, stock: T3(r.stock), qty: (r.qty === undefined || r.qty === null) ? '' : T3(r.qty),
    others: (r.others || []).map(o => ({ spec: o.spec, weight: T3(o.weight) }))
  }));
  (Array.isArray(unknownRows) ? unknownRows : []).forEach((u, i) => {
    out.push({ k: 'u' + i, unk: true, label: '(空)', note: '第 ' + u.row + ' 行　无规格', has: false, stock: '', others: [], hasOther: false });
  });
  return out;
}
function lookupFail() {
  return { id: 'lkf', tag: '核对', title: '清单里没认出规格', cells: [], src: '清单文件', opts: [{ t: '按这个格式再查', a: 'again' }] };
}
module.exports = { build: build, lookupCard: lookupCard, lookupFail: lookupFail, lookupRows: lookupRows };
