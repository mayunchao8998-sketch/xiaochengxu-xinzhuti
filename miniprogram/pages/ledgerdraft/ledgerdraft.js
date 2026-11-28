// 2026-10-16 G07 出账稿的显示格。数全部来自 ai 云函数 qLedgerDraft（只读封存周报快照）；这里只整理成格子，不算钱、不补数、不回落实时。
// 问1093-09（问898／问964）：元两位千分位、单位进标签；标签按所选期间写（per ＝ 本周／上周／本月／自选），角标同一个词
const m2 = fen => (fen < 0 ? '-' : '') + (Math.abs(fen) / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const fenOf = (fen, yuan) => Number.isSafeInteger(fen) ? fen : (Number.isSafeInteger(yuan) ? yuan * 100 : null);
function view(d, per) {
  if (!d || d.status !== 'ok') return null;
  const exact = [d.saleFen, d.cogsFen, d.grossFen].every(Number.isSafeInteger);   // 云端带分数就用分：元两位千分位、单位进标签；旧回包没带分就沿用整元
  const cells = exact ? [{ k: '收入（元）', v: m2(d.saleFen), c: '' }, { k: '先进先出成本（元）', v: m2(d.cogsFen), c: '' }, { k: (per || '本周') + '毛利（元）', v: m2(d.grossFen), c: d.grossFen < 0 ? 'dn' : '' }]
    : (d.cells || []).map(c => ({ k: c.k, v: c.v, c: c.c === 'neg' ? 'dn' : '' }));
  const lossN = d.loss && d.loss.status === 'ok' ? d.loss.n : null;
  const dropT = d.drop && d.drop.status === 'ok' ? d.drop.totalYuan : null;
  const dropFen = dropT === null ? null : fenOf(d.drop.totalFen, d.drop.totalYuan);
  const top = topCells(d, per || '本周', lossN, dropFen);
  return {
    periodText: d.periodText, basis: d.basis, src: d.src, asOf: d.asOfText, cells: cells,
    per: per || '本周',
    top: top, topCols: top.some(c => String(c.v).length > 11) ? 'c2' : 'c3',   // 数太长三列放不下就退两列，不切
    lossOk: !!(d.loss && d.loss.status === 'ok'), lossN: lossN, loss: (d.loss && d.loss.rows || []).map(x => ({ code: x.code, who: x.who, text: x.text, amt: m2(fenOf(x.grossFen, x.grossYuan)) })),
    dropOk: dropT !== null, dropRows: (d.drop && d.drop.rows || []).map(x => ({ spec: x.spec, text: x.text, amt: m2(fenOf(x.floatFen, x.floatYuan)) })),
    unbilledOk: !!(d.unbilled && d.unbilled.status === 'ok'), unbilled: d.unbilled && d.unbilled.status === 'ok' ? d.unbilled.text : '暂不可用',
    ub: require('./ubcells.js').ubView(d.unbilled),   // 问160：单位进标签、元两位
    diff: (d.diff || []).map(x => ({ k: x.k, ok: x.status === 'ok', text: x.status === 'ok' ? '上期 ' + x.prev + ' → 本期 ' + x.cur : '暂不可用', delta: x.delta || '', source: x.source })),
    text: d.text
  };
}
// 盈亏卡三格一行：毛利（元）／亏损单（张）／估算跌价（元）；有未计价吨数就另起一格（吨三位）
function topCells(d, per, lossN, dropFen) {
  const gf = fenOf(d.grossFen, (d.cells || []).filter(c => c.k === '毛利').length ? Number(String((d.cells.filter(c => c.k === '毛利')[0] || {}).v).replace(/,/g, '')) : NaN);
  const out = [{ k: per + '毛利（元）', v: gf === null ? '暂不可用' : m2(gf), c: gf < 0 ? 'dn' : '' },
    { k: '亏损单（张）', v: lossN === null ? '暂不可用' : String(lossN), c: lossN > 0 ? 'dn' : '' },
    { k: '估算跌价（元）', v: dropFen === null ? '暂不可用' : m2(dropFen), c: dropFen < 0 ? 'dn' : '' }];
  if (Number(d.pendingMilli) > 0) out.push({ k: '未计价（吨）', v: (Number(d.pendingMilli) / 1000).toFixed(3), c: '' });
  return out;
}
// 复制与导出：同一份文本；导出走微信文件转发，失败退回复制
function copy(text) { wx.setClipboardData({ data: String(text || ''), success: () => wx.showToast({ title: '已复制', icon: 'none' }) }); }
function exportText(text, name) {
  try {
    const fs = wx.getFileSystemManager(), path = wx.env.USER_DATA_PATH + '/' + (name || '出账稿') + '.txt';
    fs.writeFileSync(path, String(text || ''), 'utf8');
    if (wx.shareFileMessage) { wx.shareFileMessage({ filePath: path, fileName: (name || '出账稿') + '.txt', fail: () => copy(text) }); return; }
  } catch (e) {}
  copy(text);
}
module.exports = { view, copy, exportText };
