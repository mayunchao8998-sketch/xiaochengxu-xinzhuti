// d3887 · 2026-10-29 问169 经营明细多 sheet 导出（本地桩，不连云，不调模型）
//   1 老板问「本月经营」带 bx＋bsig；exportBiz 出 6 个 sheet；汇总的入库／出库／直发／毛利 吨与万元与回答里的表逐格相等
//   2 出库明细按单号去重＝回答 data.src 的出库单数；明细吨合计＝汇总吨（3 位小数内）；入库同理
//   3 出库明细毛利列合计＝汇总毛利；明细合计行与逐行相加一致
//   4 改起、改止、改取数截至、换人、过 30 分钟：全拒；摘要对不上：回「数已变」；同签名 30 分钟内重放回同一份文件、只上传一次
//   5 业务经理只看自己的单、入库明细没有供应商列但留进价列、没有成本毛利列；分公司领导没有入库明细、没有成本毛利与上期对比；库管、客户拒；运维全给
//   6 全程没调模型、导出留痕 refunded 且 tokens 为 0
// 撤修反证：不校验签名；不比对摘要；签名不绑身份；库管放进 ALLOW；业务经理不滤本人单；分公司领导也给入库明细；
//   入库明细不隐藏供应商；出库明细少一行；毛利合计算错；导出时调模型；留痕不退次数。每一条撤回后套件必须变红
const fs = require('fs'), path = require('path');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
// 问169-续：lab 没装 jszip，指到 lab/stubs/jszip.js（fflate 真压缩的最小替身），冻结窗格这一步才真走到、不再往 stderr 喊找不到模块
require('module')._resolveFilename = ((orig) => function (req) { return req === 'jszip' ? require('path').join(__dirname, 'stubs', 'jszip.js') : orig.apply(this, arguments); })(require('module')._resolveFilename);
const K = require('./d1900_common');
const TODAY = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);   // 问169-续：与 cloudfunctions/ai/index.js today() 同口径，演练不随运行当天漂移
const { U, ok, S } = K;
const XL = require('xlsx-js-style');
const llm = require('../cloudfunctions/ai/llm.js');
const ROOT = path.join(__dirname, '..');
const TMP = path.join(require('os').tmpdir(), 'd3887_mut'); fs.mkdirSync(TMP, { recursive: true });   // 问169-续：不写死别人的草稿区
U.a = { _id: 'a', _openid: 'o-a', name: '运维甲', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' };
const reseed = () => { K.seed(); S.users.push(Object.assign({}, U.a)); };
let modelN = 0;
llm._setModel(async () => { modelN++; return { text: '（模型）', usage: { total_tokens: 1 } }; });

// 复制一份 bizexport.js 改坏一处（相对 require 改绝对），返回 index.js 要换的那一对 replace
let mutN = 0;
const mutBE = (from, to) => {
  let t = fs.readFileSync(path.join(ROOT, 'cloudfunctions/ai/bizexport.js'), 'utf8');
  if (t.indexOf(from) < 0) throw new Error('bizexport 撤修锚点没找到：' + from);
  t = t.split(from).join(to).replace(/require\('\.\//g, "require('" + path.join(ROOT, 'cloudfunctions/ai') + '/');
  const p = path.join(TMP, 'bx_mut_' + (++mutN) + '.js'); fs.writeFileSync(p, t);
  return { file: p, rep: { from: "require('./bizexport.js')", to: "require('" + p + "')" } };
};
const sheetsOf = f => {
  const wb = XL.read(K.store[String(f.fileID).replace('cloud://lab/', '')], { type: 'buffer' });
  const o = {}; wb.SheetNames.forEach(n => { o[n] = XL.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' }); });
  return { names: wb.SheetNames, s: o, wb };
};
const r3 = v => (Math.round(Number(v) * 1000) / 1000).toFixed(3);
const hdr = (sh, n) => (sh.s[n] && sh.s[n][1]) || [];
const col = (sh, n, h) => { const i = hdr(sh, n).indexOf(h); return i < 0 ? [] : sh.s[n].slice(2).map(r => r[i]); };
const body = (sh, n) => (sh.s[n] || []).slice(2).filter(r => r[0] !== '合计');
const sum = a => a.reduce((x, y) => x + (Number(y) || 0), 0);
const dayOf = n => new Date(Date.parse(TODAY + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const BX0 = { from: dayOf(-10), to: TODAY, asOf: TODAY + ' 14:04', dg: '', pf: '', pt: '' };   // 问169-续：窗口随运行当天走（种子单都落在昨天），不写死 10-29
const E = async (ai, who, bx, bsig) => { K.as(who._openid); return ai.main({ action: 'exportBiz', bx, bsig }); };
const MEo = who => S.users.find(u => u._openid === who._openid) || who;   // 签名绑身份：用库里那份用户，不用演练常量
const gotFile = r => !!(r && r.ok && r.data && r.data.file);

async function suite(tag, mk) {
  const ai = mk.ai;
  const asstH = K.mkAsst().bizH;
  reseed(); K.as(U.b._openid); modelN = 0;
  const q = await ai.main({ action: 'assistant', quick: 'month' });
  const d = q.data || {};
  ok('0', q.ok && d.bx && typeof d.bsig === 'string' && d.bsig.length > 8, tag + '0 经营回答带取数参数 bx 与签名 bsig');
  let ups = 0; const up0 = K.L.stub.uploadFile; K.L.stub.uploadFile = async o => { ups++; return up0(o); };
  const ex = await E(ai, U.b, d.bx, d.bsig);
  ok('1a', gotFile(ex), tag + '1a 老板导出成功（' + ((ex.data && ex.data.text) || ex.msg || '') + '）');
  const f = gotFile(ex) ? ex.data.file : null;
  const sh = f ? sheetsOf(f) : { names: [], s: {} };
  const want = ['汇总', '入库明细', '出库明细', '按客户', '按规格', '口径说明'];
  ok('1b', want.length === sh.names.length && want.every(n => sh.names.indexOf(n) >= 0), tag + '1b 老板 6 个 sheet：' + sh.names.join('/'));
  ok('1d', !!f && /<pane ySplit="\d+"[^>]*state="frozen"/.test(Object.values(require('fflate').unzipSync(new Uint8Array(K.store[String(f.fileID).replace('cloud://lab/', '')]))).map(b => Buffer.from(b).toString('utf8')).join('')), tag + '1d 表头冻结窗格真写进了文件（<pane state=frozen>）');
  ok('1c', !!f && f.fileName === '经营明细-' + d.bx.from.replace(/-/g, '') + '-' + d.bx.to.replace(/-/g, '') + '-' + TODAY.replace(/-/g, '') + '.xlsx', tag + '1c 文件名＝经营明细-起-止-导出日（' + (f && f.fileName) + '）');
  const sm = sh.s['汇总'] || [];
  const rowOf = n => sm.find(r => r[0] === n) || [];
  const t = k => (d.table || []).find(r => r['项目'] === k) || {};
  const pair = (sheetName, key) => { const a = rowOf(sheetName), b = t(key); return a[1] !== '' && r3(a[1]) === b['吨'] && r3(a[2]) === b['万元']; };
  const cellsOk = pair('采购入库', '入库') && pair('销售出库', '出库') && pair('直发', '直发') && r3(rowOf('毛利')[2]) === t('毛利')['万元'];
  ok('1d', cellsOk, tag + '1d 汇总 入库／出库／直发／毛利 吨与万元与回答的表逐格相等');
  ok('1e', JSON.stringify(sm[1]) === JSON.stringify(['项目', '本期吨', '本期万元', '单数', '平均单价(元/吨)', '上期吨', '上期万元', '差额吨', '环比%']) && String((sm[sm.length - 1] || []).join('|')).indexOf('取数截至') > 0, tag + '1e 汇总表头九列、末行写期间／取数截至／口径');
  // 2
  const outRows = body(sh, '出库明细'), inRows = body(sh, '入库明细');
  const codes = (rs, i) => { const m = {}; rs.forEach(r => { m[r[i]] = 1; }); return Object.keys(m).sort(); };
  const srcOut = ((d.data && d.data.src && d.data.src.out) || []).map(x => x.code).sort(), srcIn = ((d.data && d.data.src && d.data.src.in) || []).map(x => x.code).sort();
  ok('2a', srcOut.length > 0 && JSON.stringify(codes(outRows, 1)) === JSON.stringify(Array.from(new Set(srcOut)).sort()), tag + '2a 出库明细的单号集＝回答来源单号集（' + codes(outRows, 1).join(',') + '）');
  ok('2b', srcIn.length > 0 && JSON.stringify(codes(inRows, 1)) === JSON.stringify(Array.from(new Set(srcIn)).sort()), tag + '2b 入库明细的单号集＝回答来源单号集');
  ok('2c', r3(sum(col(sh, '出库明细', '吨').slice(0, -1).filter((_, i) => outRows[i] !== undefined))) === r3(rowOf('销售合计')[1]) && r3(sum(outRows.map(r => r[hdr(sh, '出库明细').indexOf('吨')]))) === r3(rowOf('销售合计')[1]), tag + '2c 出库明细吨合计＝汇总销售合计吨');
  ok('2d', r3(sum(inRows.map(r => r[hdr(sh, '入库明细').indexOf('吨')]))) === r3(rowOf('采购入库')[1]), tag + '2d 入库明细吨合计＝汇总采购入库吨');
  const totOut = (sh.s['出库明细'] || []).find(r => r[0] === '合计') || [];
  const gi = hdr(sh, '出库明细').indexOf('毛利(万元)');
  ok('3a', gi > 0 && r3(sum(outRows.map(r => r[gi]))) === r3(rowOf('毛利')[2]) && r3(totOut[gi]) === r3(rowOf('毛利')[2]), tag + '3a 出库明细毛利列逐行相加＝合计行＝汇总毛利');
  ok('3b', outRows.length > 0 && outRows.every(r => r[hdr(sh, '出库明细').indexOf('状态')] === '已核' || r[gi] === ''), tag + '3b 待核行的金额格留空不写 0');
  // 4
  const bad = async (bx, sig, who) => gotFile(await E(ai, who || U.b, bx, sig)) ? 1 : 0;
  const mod = o => Object.assign({}, d.bx, o);
  const leak = (await bad(mod({ from: dayOf(-60) }), d.bsig)) + (await bad(mod({ to: dayOf(-1) }), d.bsig)) + (await bad(mod({ asOf: TODAY + ' 14:05' }), d.bsig)) + (await bad(mod({ pf: dayOf(-90) }), d.bsig));
  ok('4a', leak === 0, tag + '4a 改起、改止、改取数截至、改上期：全拒（漏 ' + leak + '）');
  ok('4b', (await bad(d.bx, d.bsig, U.a)) === 0, tag + '4b 换人拿别人的签名：拒');
  const realNow = Date.now; Date.now = () => realNow() + 31 * 60 * 1000;
  let old; try { old = await E(ai, U.b, d.bx, d.bsig); } finally { Date.now = realNow; }
  ok('4c', !gotFile(old), tag + '4c 过 30 分钟：拒');
  const bx9 = mod({ dg: d.bx.dg.replace(/^\d+/, m => String(Number(m) + 1)) });
  const r9 = await E(ai, U.b, bx9, ai._t.bizSign(MEo(U.b), bx9));
  ok('4d', !gotFile(r9) && /数已变/.test(String((r9.data && r9.data.text) || r9.msg || '')), tag + '4d 签名有效但摘要与重算不符：回「数已变」（' + ((r9.data && r9.data.text) || r9.msg || '') + '）');
  const rp = await E(ai, U.b, d.bx, d.bsig);
  ok('4e', gotFile(rp) && rp.data.reused === true && rp.data.file.fileID === f.fileID && !!rp.data.report && ups === 2, tag + '4e 同签名重放回同一份文件与报告、各只上传一次（明细簿加报告共 2 次，实际 ' + ups + ' 次）');
  // 5 岗位
  const signFor = async (who, extra) => {
    const bx = Object.assign({}, BX0, extra || {});
    const me = MEo(who);
    const B = await mk.BE.build(me, ai._t.envLazy(me), asstH, bx, TODAY);   // 问169-续：取数当天跟服务端 today() 同源，不写死日期
    bx.dg = B.dg || ''; bx.asOf = BX0.asOf;
    return { bx, sig: ai._t.bizSign(me, bx) };
  };
  const mine = async who => { const g = await signFor(who); return E(ai, who, g.bx, g.sig); };
  const rs = await mine(U.s);
  ok('5a', gotFile(rs), tag + '5a 业务经理能导（' + ((rs.data && rs.data.text) || rs.msg || '') + '）');
  const ss = gotFile(rs) ? sheetsOf(rs.data.file) : { names: [], s: {} };
  const sOut = body(ss, '出库明细'), mineCodes = S.orders.filter(o => (o.mode === 'out' || o.mode === 'direct') && o.salesOpenid === U.s._openid).map(o => o.code);
  ok('5b', sOut.length > 0 && sOut.every(r => mineCodes.indexOf(r[1]) >= 0) && body(ss, '按客户').every(r => ['客户甲', '客户丙'].indexOf(r[0]) >= 0), tag + '5b 业务经理出库明细与按客户只有自己的单（' + codes(sOut, 1).join(',') + '）');
  const sh0 = hdr(ss, '入库明细');
  ok('5c', sh0.indexOf('供应商') < 0 && sh0.indexOf('进价(元/吨)') > 0 && ss.names.indexOf('入库明细') >= 0, tag + '5c 业务经理入库明细没有供应商列、保留进价列');
  const hs = hdr(ss, '出库明细').join('|') + '|' + hdr(ss, '按客户').join('|') + '|' + hdr(ss, '按规格').join('|');
  ok('5d', /FIFO成本/.test(hs) && /毛利/.test(hs), tag + '5d 业务经理有成本、毛利列（问736 金额全开，范围仍本人名下）');
  const ru = await mine(U.u);
  ok('5e', gotFile(ru), tag + '5e 分公司领导能导（' + ((ru.data && ru.data.text) || ru.msg || '') + '）');
  const us = gotFile(ru) ? sheetsOf(ru.data.file) : { names: [], s: {} };
  const uh = ['汇总', '出库明细', '按客户', '按规格'].map(n => (n === '汇总' ? (us.s[n] || []).map(r => r[0]).concat(hdr(us, n)) : hdr(us, n)).join('|')).join('|');
  ok('5f', us.names.indexOf('入库明细') < 0 && us.names.length === 5 && !/FIFO|毛利|上期|环比|差额|均进价/.test(uh), tag + '5f 分公司领导没有入库明细、成本毛利、上期对比（' + us.names.join('/') + '）');
  { const ku = S.users.find(u => u._openid === U.k._openid); if (ku) ku.orgUnit = '公司领导'; }   // 问169-续：两单位栅栏（BLOCK_ACTIONS）会先把无单位账号挡在导出外，库管挂公司领导单位后才只剩岗位白名单这一道闸，撤修反证才有牙
  const rk = await mine(U.k), rg = await mine(U.g);
  ok('5g', !gotFile(rk) && !gotFile(rg), tag + '5g 库管、客户即使手里有自己的有效签名也拒');
  const ra = await mine(U.a);
  const as_ = gotFile(ra) ? sheetsOf(ra.data.file) : { names: [] };
  ok('5h', as_.names.length === 6, tag + '5h 运维 6 个 sheet 全给');
  // 6
  K.L.stub.uploadFile = up0;
  ok('6a', modelN === 0, tag + '6a 导出全程没调模型（调了 ' + modelN + ' 次）');
  const lg = (S.ailogs || []).filter(l => l.action === 'exportBiz');
  ok('6b', lg.length > 0 && lg.every(l => l.refunded === true && Number(l.tokens || 0) === 0), tag + '6b 导出留痕 refunded 且 tokens 为 0（' + lg.length + ' 条）');
}

(async () => {
  console.log('\n【d3887】问169 经营明细多 sheet 导出');
  K.setExport();
  const BE0 = require('../cloudfunctions/ai/bizexport.js');
  await suite('', { ai: K.mkAi(), BE: BE0 });
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = async (name, mk) => {
    const b0 = K.badN(), log = console.log, lines = [];
    console.log = x => lines.push(x);
    try { await suite('', mk()); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log;
    const red = lines.filter(l => /❌/.test(l)); K.resetBad(b0);
    ok('r', red.length > 0, '反证 ' + name + '：撤回后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 60) + '…）');
  };
  const viaIdx = rep => () => ({ ai: K.mkAi(rep), BE: BE0 });
  const viaBE = (from, to) => () => { const m = mutBE(from, to); return { ai: K.mkAi([m.rep]), BE: require(m.file) }; };
  await rev('不校验签名', viaIdx([{ from: "if (!bizOk(me, bx, e.bsig)) return fail('这张表已过期，请重新问一次');", to: '' }]));
  await rev('不比对摘要', viaIdx([{ from: "if (B.dg !== bx.dg) return fail('数已变，请重新问');", to: '' }]));
  await rev('签名不绑身份', viaIdx([{ from: ".update('biz|' + idFp(me) + '|'", to: ".update('biz|' + '|'" }]));
  await rev('库管放进 ALLOW', viaIdx([{ from: "exportBiz:    ['boss', 'admin', 'sales']", to: "exportBiz:    ['boss', 'admin', 'sales', 'keeper']" }]));
  await rev('留痕不退次数', viaIdx([{ from: "logCall(me, 'exportBiz', { ok: true, refunded: true,", to: "logCall(me, 'exportBiz', { ok: true, refunded: false," }]));
  await rev('导出时调模型', viaIdx([{ from: "const BE = require('./bizexport.js');", to: "const BE = require('./bizexport.js'); try { await require('./llm.js').chat({ messages: [{ role: 'system', content: 'x' }, { role: 'user', content: 'y' }] }); } catch (e1) { /* 反证 */ }" }]));
  await rev('业务经理不滤本人单', viaBE("osB = await H.ownOrdersOf(env, me);\n    filter = o => (o.mode === 'out' || o.mode === 'direct') && H.own(me, o);", "osB = allB;\n    filter = o => (o.mode === 'out' || o.mode === 'direct');"));
  await rev('分公司领导也给入库明细', viaBE('const showIn = !unit;', 'const showIn = true;'));
  await rev('入库明细不隐藏供应商', viaBE('const showSupp = !sales && !unit;', 'const showSupp = true;'));
  await rev('业务经理不给成本毛利', viaBE('const showCost = !unit;', 'const showCost = !sales && !unit;'));
  await rev('出库明细少一行', viaBE('const D = details(P);', 'const D = details(P); D.outs = D.outs.slice(0, -1);'));
  await rev('毛利合计算错', viaBE('const sum = (arr, f) => arr.reduce((n, x) => n + (Number(f(x)) || 0), 0);', 'const sum = (arr, f) => arr.reduce((n, x) => n + (Number(f(x)) || 0), 0) + 100;'));
  K.setExport();
  K.done('d3887');
})().catch(e => { console.error(e); process.exit(2); });
