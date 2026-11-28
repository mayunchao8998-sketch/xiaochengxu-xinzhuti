// d1980 · 2026-10-16 G08 遗留：计划批准内嵌在 pages/planexport 的 components/pg-approve 时，遇亏损也弹确认卡（不再退回系统弹窗）。
// 原因：lossgate.hostCard 只问当前页 selectComponent，嵌套组件取不到；现由发起动作的模块（hostOf(page).card）自己取。
const path = require('path'), fs = require('fs');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = p => fs.readFileSync(path.join(MP, p), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
function stub(subs, modalLog, pageObj) {
  const ap = path.join(MP, 'utils/api.js'), sp = path.join(MP, 'utils/submitFlow.js'), lp = path.join(MP, 'utils/lossgate.js'), pp = path.join(MP, 'utils/planActs.js');
  require.cache[ap] = { id: ap, filename: ap, loaded: true, exports: { modal: o => { modalLog.push(o); setTimeout(() => o.success && o.success({ confirm: true }), 0); } } };
  require.cache[sp] = { id: sp, filename: sp, loaded: true, exports: { submitFlow: subs } };
  global.getCurrentPages = () => (pageObj ? [pageObj] : []);   // 宿主页（planexport）本身没有 #lossConfirm
  delete require.cache[lp]; delete require.cache[pp];
  return { LG: require(lp), PA: (() => { try { return require(pp); } catch (e) { return null; } })() };
}
(async () => {
  console.log('\n【d1980】G08 遗留：内嵌 pg-approve 弹确认卡');
  const loss = { bookFen: -270000, text: '这张计划按账面算是亏的 2,700', grid: { grossFen: -270000, beText: '1,000', afterFen: -280000, label: '账面成本层，不是实物批次' } };
  let asked = 0, last = null;
  const card = { open: o => { asked++; last = o; return Promise.resolve('ok'); } };
  const mod = { selectComponent: s => s === '#lossConfirm' ? card : null, setData() {}, data: {} };   // 模块自己（pg-approve）
  const planexport = { selectComponent: () => null };                                                    // 外壳页取不到嵌套组件
  let sent = [];
  const sub = (a, d) => { sent.push(d); return d.confirmLossFen === undefined ? Promise.reject(Object.assign(new Error('x'), { needLossConfirm: true, loss })) : Promise.resolve({ id: 'P' }); };
  const ml = [];
  let { LG, PA } = stub(sub, ml, planexport);
  ok(PA && typeof PA.hostOf === 'function', '1 planActs 可加载');
  const host = PA.hostOf(mod, () => {});
  ok(typeof host.card === 'function' && host.card() === card, '2 hostOf(模块).card() 取到模块里的确认卡');
  let res = await LG.lossSubmit('reviewPlan', { id: 'P' }, { card: true, host, sec: 'S', leftText: '驳回' });
  ok(asked === 1 && ml.length === 0 && sent.length === 2 && sent[1].confirmLossFen === -270000 && res.id === 'P', '3 内嵌路径遇亏：弹确认卡不弹系统弹窗，确认后带 confirmLossFen 重发');
  ok(last && last.loss === loss && last.leftText === '驳回' && last.sec === 'S', '4 卡拿到服务端 loss 原样、左键「驳回」');
  // 反证：不给 host（旧写法）外壳页取不到卡 → 系统弹窗
  asked = 0; sent = []; ml.length = 0;
  res = await LG.lossSubmit('reviewPlan', { id: 'P' }, { card: true, sec: 'S', leftText: '驳回' });
  ok(asked === 0 && ml.length === 1, '5 反证：不经模块自取（旧写法）外壳页拿不到卡，退回系统弹窗');
  const pa = rd('utils/planActs.js'), lg = rd('utils/lossgate.js');
  ok(/lossSubmit\('reviewPlan', args, \{ card: true, host: host/.test(pa), '6 approve 把 host 交给 lossSubmit');
  ok(/ctx\.host\.card\(\)/.test(lg), '7 askConfirm 先问发起模块');
  ok(/<loss-confirm id="lossConfirm"/.test(rd('components/pg-approve/index.wxml')) && /"loss-confirm"/.test(rd('components/pg-approve/index.json')), '8 pg-approve 模板放了确认卡并注册');
  console.log(bad ? '\n❌ ' + bad + ' 项失败' : '\n✅ d1980 全部通过'); process.exit(bad ? 1 : 0);
})();
