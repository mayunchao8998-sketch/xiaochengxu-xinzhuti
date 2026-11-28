// d203 · 2026-09-24 设计渲染复核第四批（审核派 4 条）
// 4-1 闻喜库只有一个页签、底栏整条不渲染：todoWx 死代码删掉（角标 = 提货任务页「待上传 N」，wxtask 不动）——见 d198 ③，这里只核 wxtask 没动
// 4-2 销项发票：不能回填的岗位进来原来整页空白 → 空态「暂无」；入口仍按 canWrite 藏
// 4-3 收发存：无权时删自造「‹ 返回」卡，统一「这一页你看不到」+ 所属列表出口（我的）；返回用原生导航栏
// 4-4 planapprove wxml 注释对齐现在的行为（办完当场移出「待审」）
const fs = require('fs'), path = require('path');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const R = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8');
(async () => {
  console.log('\n【d203】渲染复核第四批');
  const TB = R('custom-tab-bar/index.js').replace(/\/\/[^\n]*/g, '');
  ok(!/todoWx|qWenxiTasks/.test(TB) && !/todoWx/.test(R('custom-tab-bar/index.wxml')), '4-1 底栏没有闻喜库角标死代码');
  let SW = R('pages/saleinvoice/index.wxml');
  ok(/<block wx:elif="\{\{!canWrite\}\}">[\s\S]*wx:for="\{\{doneList\}\}" wx:key="no">[\s\S]*还没有识别过的发票/.test(SW) && !/text="暂无"/.test(SW) && /entrycard" wx:if="\{\{canWrite\}\}"/.test(SW), '4-2 销项发票（口径审查 3 照设计原文）：不能回填的岗位出已识别结果只读列表，没有就「还没有识别过的发票」；入口仍按 canWrite 藏');
  // 口径审查 1（审核定）：只读列表来自服务端 qSaleInvoiceDone（已回填过的销项发票，按本人 / 本单位）
  const asked = [];
  const pg = mkPage('pages/saleinvoice/index.js', { call: async (a) => { asked.push(a); return a === 'qSaleInvoiceDone' ? [{ no: '12345678', date: '2026-09-20', inc: 1000, incText: '1000.00', buyer: '甲公司', n: 2 }] : []; } });
  global.wx.setStorageSync('user_role', 'boss'); pg.onLoad({}); await new Promise(r => setTimeout(r, 20));
  ok(pg.data.canWrite === false && pg.data.step === 'pick' && asked.includes('qSaleInvoiceDone') && pg.data.doneList.length === 1, '领导进来：canWrite=false、取 qSaleInvoiceDone 出只读列表（' + pg.data.doneList.length + ' 张）');
  const FW = R('pages/sfc/index.wxml'), FJ = R('pages/sfc/index.js');
  ok(!/‹ 返回/.test(FW) && !/goBack|goOwner/.test(FJ) && /<view class="noperm" wx:if="\{\{!canUse\}\}">这一页你看不到<\/view>/.test(FW) && !/我的 ›/.test(FW), '4-3 收发存无权（口径审查 5）：和 dayin 一样只一行「这一页你看不到」，没有自造返回卡、没有「我的 ›」');
  const PW = R('components/pg-approve/index.wxml');
  ok(!/下拉刷新再移到「已处理」/.test(PW) && /办完卡当场移出「待审」/.test(PW), '4-4 planapprove 注释对齐现在的行为');
  console.log('\n第五批');
  let n1 = 0;
  const pg5 = mkPage('pages/saleinvoice/index.js', { call: async (a) => { if (a === 'qSaleInvoiceDone') { n1++; if (n1 === 1) throw new Error('网络断了'); return [{ no: '1', date: '', inc: 1, incText: '1.00', buyer: '', n: 1 }]; } return []; } });
  global.wx.setStorageSync('user_role', 'boss'); pg5.onLoad({}); await new Promise(r => setTimeout(r, 20));
  ok(pg5.data.doneErr === true && /wx:elif="\{\{doneErr\}\}" bindtap="loadDone">加载失败，重试/.test(SW = R('pages/saleinvoice/index.wxml')), '5-1 取列表出错：出「加载失败，重试」（不说「还没有识别过的发票」）');
  pg5.loadDone(); await new Promise(r => setTimeout(r, 20));
  ok(pg5.data.doneErr === false && pg5.data.doneList.length === 1, '　点了重试：取到了、错误行消失');
  const PT = require('../miniprogram/utils/permtable.js');
  ok(PT.userActOk({ role: 'admin' }, 'removeUser') && PT.userActOk({ role: 'boss', orgUnit: '公司领导' }, 'removeUser') && PT.userActOk({ role: 'boss', orgUnit: '' }, 'removeUser')
    && !PT.userActOk({ role: 'boss', orgUnit: '华东分公司' }, 'removeUser') && !PT.userActOk({ role: 'keeper' }, 'removeUser'), '5-2 权限表：删人只给运维、公司领导（分公司领导、库管不给）');
  const AW = R('pages/approve/index.wxml'), AJ = R('pages/approve/index.js'), APS = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
  ok(/class="(?:[\w-]+ )*del" wx:if="\{\{item\.canDel\}\}"/.test(AW) && /canDel: PT\.userActOk\(me, 'removeUser', u\)/.test(AJ) && /if \(!PT\.userActOk\(me, 'removeUser'\)\) return fail/.test(APS) && /if \(!PT\.userActOk\(me, 'removeUser', u\)\) return fail/.test(APS), '　「删除」前端逐行按它出、服务端按它拦（同一个判定）');
  ok(!PT.userActOk({ role: 'boss', orgUnit: '公司领导' }, 'removeUser', { role: 'boss' }) && !PT.userActOk({ role: 'boss', orgUnit: '' }, 'removeUser', { role: 'wenxi' })
    && PT.userActOk({ role: 'admin' }, 'removeUser', { role: 'boss' }) && PT.userActOk({ role: 'boss', orgUnit: '公司领导' }, 'removeUser', { role: 'keeper' }), '§98 复核 1：对象是领导 / 闻喜库的只有运维能删；公司领导删库管照常');
  const SWJ = R('pages/add-tool/sheets/saleinvoice-sheet/index.wxml').replace(/<!--[\s\S]*?-->/g, '');
  ok(!/只能查看识别结果/.test(SWJ), '§98 复核 5：销项发票半屏删了「只能查看识别结果」那句');
  const pg6 = mkPage('pages/saleinvoice/index.js', { call: () => new Promise(() => {}) });
  global.wx.setStorageSync('user_role', 'boss'); pg6.onLoad({}); await new Promise(r => setTimeout(r, 20));
  // 10-05批准24号B图加入emptydraw；权限及读取中不得显示空态的原断言保留。
  ok(pg6.data.doneLoading === true && /wx:elif="\{\{!doneLoading\}\}"><emptydraw[^>]*text="还没有识别过的发票"/.test(R('pages/saleinvoice/index.wxml')), '§98 复核 3：取数中不出「还没有识别过的发票」');

  console.log('\n§97 复核');
  const pgK = mkPage('pages/saleinvoice/index.js', { call: async () => { throw new Error('不该取'); } });
  global.wx.setStorageSync('user_role', 'keeper'); pgK.onLoad({}); await new Promise(r => setTimeout(r, 20));
  ok(pgK.data.noPerm === true && /<view class="noinv" wx:if="\{\{noPerm\}\}"><emptydraw[^>]*text="这一页你看不到"/.test(R('pages/saleinvoice/index.wxml')), '口径审查 6：库管进销项发票页：「这一页你看不到」，不取数、不说「还没有识别过的发票」');
  const PC = R('utils/pagecomp.js'), SPW = R('components/pg-spot/index.wxss');
  ok(/styleIsolation: 'isolated'/.test(PC) && !/addGlobalClass: true/.test(PC) && /^@import "\/app\.wxss";/.test(SPW), '口径审查 4：槽内模块样式隔离（isolated），全局样式显式 @import，宿主页同名类进不来');

  console.log(bad ? ('\n❌ d203 有 ' + bad + ' 处不对') : '\n✅ d203 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
