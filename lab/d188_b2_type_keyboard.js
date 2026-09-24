// d188 · 2026-09-23 返修 B2（用户真机连报两次：计划页「客户名称输不进去」+「和键盘打架」）
// ① 逐字输入客户名称，中间每个字都让候选列表重渲——一个字不丢（原来 onCustType 只存候选不存 customerName）
// ② 键盘让位两路（utils/kbd.js）：focus 立刻藏；换到下一个输入框（先 blur 后 focus）一直藏着不闪；
//    高度事件永远不来也行——失焦 150ms 后浮条一定回来（「提交」不会被永久藏掉）；高度事件来了照样认
// ③ 三个有页底浮条又有输入框的页都接上：plan .planbar、detail 两条 .actbar、outimport .foot；输入框都挂了焦点兜底
// ④ preflight【三十八】升级：bindinput 要真存回绑定值（反证：把 onCustType 改回只存候选 → 闸点名 plan:145）
const fs = require('fs'), path = require('path');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const W = globalThis.wx;
W.getStorageSync = k => (k === 'user_role' ? 'sales' : '');
W.setStorageSync = () => {}; W.removeStorageSync = () => {}; W.pageScrollTo = () => {};
let kbListeners = [];
W.onKeyboardHeightChange = fn => { kbListeners.push(fn); };
W.offKeyboardHeightChange = fn => { kbListeners = kbListeners.filter(x => x !== fn); };

(async () => {
  console.log('\n【d188】B2 客户名称逐字输入 + 键盘让位');
  const pg = mkPage('pages/plan/index.js', { call: async () => [], alert: () => {}, askNotice: async () => true });
  pg.onLoad && pg.onLoad({});
  pg._custAll = ['山西立昂钢铁有限公司', '山西建龙实业有限公司', '太原演练公司'];
  if (typeof pg._custMatch !== 'function') { ok(false, '_custMatch 不在'); process.exit(1); }

  console.log('\n① 逐字输入，候选每个字都重渲');
  const word = '山西立昂钢铁有限公司';
  let lost = '';
  pg.onCustFocus && pg.onCustFocus({ detail: {} });
  for (let i = 1; i <= word.length; i++) {
    const v = word.slice(0, i);
    pg.onCustType({ detail: { value: v } });
    if (pg.data.customerName !== v) { lost = '第 ' + i + ' 个字后 customerName=' + pg.data.customerName; break; }
  }
  ok(!lost, '逐字输完 10 个字，每一步 customerName 都跟着输入走（重渲不冲回旧值）' + (lost ? '：' + lost : ''));
  ok(pg.data.customerName === word, '输完就是整串：' + pg.data.customerName);
  pg.onCustType({ detail: { value: '山西' } });
  ok(pg.data.customerName === '山西' && Array.isArray(pg.data.custList), '删回两个字也跟着存（候选照常算）');

  // B2 追加（用户真机：候选点不上）：候选改 touchstart 选中——真机顺序是 touchstart → 输入框失焦（blur 里还是半截的字）
  W.hideKeyboard = () => {};
  pg.onCustFocus({ detail: {} });
  ['山', '山西'].forEach(v => pg.onCustType({ detail: { value: v } }));
  pg.pickCust({ currentTarget: { dataset: { n: '山西海锐建设有限公司' } } });
  pg.onCustBlur({ detail: { value: '山西' } });
  ok(pg.data.customerName === '山西海锐建设有限公司', '★ touchstart 选中候选、随后失焦带着半截「山西」：整名不被盖回（' + pg.data.customerName + '）');
  pg.onCustType({ detail: { value: ' 山西海锐 ' } }); pg.onCustBlur({ detail: { value: ' 山西海锐 ' } });
  ok(pg.data.customerName === '山西海锐', '手输的失焦去首尾空格照旧');

  console.log('\n② 键盘让位两路');
  const kbd = require('../miniprogram/utils/kbd.js');
  ok(kbListeners.length >= 1, 'plan onLoad 挂上了高度事件');
  pg.setData({ kb: false });
  pg.kbFocus();
  ok(pg.data.kb === true, 'focus：浮条立刻藏');
  pg.kbBlur(); await sleep(40); pg.kbFocus(); await sleep(200);
  ok(pg.data.kb === true, '从一格点到下一格（先 blur 后 focus）：一直藏着，不闪出来');
  pg.kbBlur(); await sleep(200);
  ok(pg.data.kb === false, '★ 高度事件一次都没来：失焦 150ms 后浮条也回来了（提交不会被永久藏掉）');
  kbListeners.forEach(fn => fn({ height: 300 }));
  ok(pg.data.kb === true, '高度事件来了（弹起）：藏');
  kbListeners.forEach(fn => fn({ height: 0 }));
  ok(pg.data.kb === false, '高度事件（收起）：回来');
  pg.onCustFocus({ detail: {} }); ok(pg.data.kb === true, '原有的 onCustFocus 也带上了藏浮条');
  pg.onCustBlur({ detail: { value: '山西' } }); await sleep(200); ok(pg.data.kb === false, '原有的 onCustBlur 失焦后放回来');
  pg.onUnload && pg.onUnload();
  ok(kbListeners.indexOf(pg._kb) < 0 && !pg._kb, '离开页面把高度事件摘掉（不留野监听）');

  console.log('\n③ 三页都接上');
  const rd = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  const pw = rd('pages/plan/index.wxml'), dw = rd('pages/detail/index.wxml'), ow = rd('pages/outimport/index.wxml');
  ok(/class="planbar \{\{kb \? 'kbhide' : ''\}\}"/.test(pw), 'plan 合计 + 提交浮条跟着 kb 让位');
  // 2026-09-23 待办 C1：detail 又多了两条（计划版、改单申请）——**每一条**都要跟着 kb 让位
  const nBar = (dw.match(/class="actbar /g) || []).length, nKb = (dw.match(/class="actbar (two )?\{\{kb \? 'kbhide' : ''\}\}/g) || []).length;
  ok(nBar >= 4 && nBar === nKb, 'detail 每条操作浮条都跟着 kb 让位（' + nKb + ' / ' + nBar + '，客户存货那条原来没有）');
  ok(/class="foot \{\{kb \? 'kbhide' : ''\}\}"/.test(ow) && /\.foot\.kbhide\{/.test(rd('pages/outimport/index.wxss')), 'outimport 页底浮条跟着 kb 让位（原来一点没处理）');
  for (const [n, w] of [['plan', pw], ['detail', dw], ['outimport', ow]]) {
    const tags = w.match(/<(input|textarea)\b[^>]*>/g) || [];
    ok(tags.length > 0 && tags.every(t => /bindfocus=/.test(t) && /bindblur=/.test(t)), n + '：' + tags.length + ' 个输入框都挂了焦点 / 失焦（兜底那一路）');
  }
  ok(/placeholder="客户单位"/.test(pw) && /cursor-spacing="260"[^>]*placeholder="客户单位"/.test(pw), '客户名称框 cursor-spacing 加大，候选整条露在键盘上面（占位字 §85-3 改成「客户单位」）');

  // B2 追加：输入框下方候选 / 「带入」一律 touchstart（preflight【四十】）
  const cw = rd('pages/custstock/index.wxml'), aw = rd('pages/add/index.wxml'), ew = rd('pages/planexport/index.wxml');
  ok(/bindtouchstart="pickCust"/.test(pw) && (pw.match(/bindtouchstart="pickDriver"/g) || []).length === 2 && /bindtouchstart="setCarCount"/.test(pw) && /bindtouchstart="useTruckHint"/.test(pw),
     'plan：客户候选、司机候选（两处）、车数、带入 都是 touchstart');
  ok(/bindtouchstart="useTruckHint"/.test(cw) && /bindtouchstart="useTruckHint"/.test(aw) && /bindtouchstart="useLockHint"/.test(ew), 'custstock / add / planexport 的「带入」也是');
  ok(/bindtap="pickParty"/.test(aw), '（add「常用客户」是横滑胶囊、不挂在输入框下，保留 tap——touchstart 会一滑就选中）');

  console.log(bad ? '\n❌ d188 有 ' + bad + ' 处不对' : '\n✅ d188 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
