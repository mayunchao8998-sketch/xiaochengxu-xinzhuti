// d8042 · 问869-13/14 邮件版镜像：每日导出邮件（dailyExportMail/exportCore.js）与小程序导出同口径——
//   流水合计按入库／出库／直发各一行不混加；台账批次行不写「期末结存」（纵向求和不翻倍）、期间写实际截止日、单位进列标题、带 FIFO 口径行。
//   a 流水：没有单行「合计」，每种出现的类型各一行「合计（类型）」，吨数＝本类各行之和，且没有哪行等于全部之和
//   b 台账：批次行期末结存为空；规格行期末结存纵向求和＝合计；表头带（吨）（元）；第 3 行有「先进先出（FIFO）」口径
//   c 列位不动：流水数据行列数＝表头列数（Mac 端按列位读）
// 用法：UNITSTOCK_LEGACY_NEW=1 perl -e 'alarm 300; exec @ARGV' node lab/d8042_q869_mail_mirror.js
// 反证：D8042_REVERT=1 把邮件版换回旧口径（单行合计混加、批次行写期末结存），必须红。
const C = require('./d1870_common');
const { seed, ok, U, as } = C;
const XLSX = require('xlsx-js-style');
const L = require('./load');
const REVERT = process.env.D8042_REVERT === '1';
const mail = L.load('cloudfunctions/dailyExportMail/exportCore.js', REVERT ? { replace: [
  { from: "rows.push(['合计（' + MODE_TEXT[m] + '）',", to: "rows.push(['合计',", all: false },
  { from: "'', '', '', '',   // 问869-14：批次行不写「期末结存」", to: "'', '', '', n3(L.leftMilli / 1000),   // 问869-14：批次行不写「期末结存」" }] } : {});
const store = {}, up0 = L.stub.uploadFile;
L.stub.uploadFile = async (o) => { store[o.cloudPath] = o.fileContent; return up0(o); };
(async () => {
  console.log('\n【d8042】问869-13/14 邮件版镜像');
  const range = { start: C.sh(-30), end: C.today };
  const num = v => { const n = Number(String(v).replace(/,/g, '')); return isFinite(n) ? n : 0; };
  seed(); as(U.b._openid);
  const wsF = await mail.buildFlowSheet(range.start, range.end, '定时任务');
  const af = XLSX.utils.sheet_to_json(wsF, { header: 1, defval: '' });
  const hi = af.findIndex(x => x.indexOf('单据编号') >= 0), head = af[hi] || [];
  const cT = head.indexOf('类型'), cW = head.indexOf('理论重量(吨)');
  const body = []; for (let i = hi + 1; i < af.length; i++) { if (af[i].every(v => v === '')) break; body.push(af[i]); }
  const tots = af.filter(x => /^合计/.test(String(x[0])));
  const modes = ['入库', '出库', '直发'].filter(m => body.some(x => x[cT] === m));
  ok('a1', modes.length >= 2, '夹具里至少两种类型（' + modes.join('、') + '）');
  ok('a2', !af.some(x => String(x[0]) === '合计'), '邮件流水没有混加的单行「合计」');
  ok('a3', modes.every(m => tots.some(x => x[0] === '合计（' + m + '）')) && tots.length === modes.length, '每种类型各一行合计：' + tots.map(x => x[0]).join('、'));
  const allW = body.reduce((a, x) => a + num(x[cW]), 0);
  ok('a4', modes.every(m => { const t = tots.find(x => x[0] === '合计（' + m + '）') || [], w = body.filter(x => x[cT] === m).reduce((a, x) => a + num(x[cW]), 0); return Math.abs(num(t[cW]) - w) < 0.0005; }) && tots.every(t => Math.abs(num(t[cW]) - allW) > 0.0005), '各类合计吨数＝本类之和，且没有哪行等于全部之和 ' + allW.toFixed(3));
  ok('c1', body.every(x => x.length === head.length), '流水数据行列数＝表头列数 ' + head.length + '（列位不动）');
  // 台账：邮件 main 的 ledger 分支
  seed(); as(U.b._openid);
  let r; try { r = await mail.main({ type: 'ledger', start: range.start, end: range.end }); } catch (e) { r = { ok: false, msg: e.message }; }
  if (!r || !r.ok) { ok('b0', false, '邮件版台账出表失败：' + (r && r.msg)); return C.done('d8042'); }
  const wb = XLSX.read(store[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer' });
  const al = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
  const lh = al.findIndex(x => x.indexOf('规格') >= 0), lhead = al[lh], cs = lhead.indexOf('规格'), ce = lhead.indexOf('期末结存（吨）');
  ok('b1', ce >= 0 && lhead.indexOf('本期采购金额（元）') >= 0 && lhead.indexOf('该批进价（元/吨）') >= 0, '台账表头带单位：' + lhead.join('｜'));
  ok('b2', /先进先出（FIFO）/.test(String(al[2][0])), '台账第 3 行有口径：' + al[2][0]);
  const lb = al.slice(lh + 1), isLot = x => /^　?第\d+批/.test(String(x[cs]).trim());
  const lots = lb.filter(isLot), specs = lb.filter(x => !isLot(x) && x[0] !== '' && x[0] !== '合计' && String(x[cs]) !== ''), tot = lb.find(x => x[0] === '合计');
  ok('b3', lots.length > 0 && lots.every(x => x[ce] === ''), '批次行（' + lots.length + ' 行）期末结存全为空');
  ok('b4', tot && Math.abs(specs.reduce((s, x) => s + num(x[ce]), 0) - num(tot[ce])) < 0.0015, '规格行期末结存纵向求和＝合计 ' + (tot && tot[ce]));
  C.done('d8042');
})();
