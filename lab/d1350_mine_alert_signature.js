// d1350 · 2026-10-10 S 路（本版五优先「提交三态防重」）：我的页「单号自检」一带 alert 的调用签名。
//   api.alert(title, err, opt) 的内容取 String(err.message || err)；原来单参 alert('正文') 把 content 变成字符串 "undefined"，
//   catch 里 alert(String(msg)) 又把 err 摊成字符串、丢掉 err.unknown，结果未明时弹成「xxx失败：还没确认是否提交上」。
//   现在：全部按 (标题, 正文或 err) 调；err 原样交给共用的 alert，unknown 标记保住。
// 反证：M1 还原单参 alert 或字串化 catch → 对应条红。
const { mkPage } = require('./mpload');
let good = 0, bad = 0;
const ok = (n, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + n + ' ' + m); if (c) good++; else bad++; };
const tick = () => new Promise(r => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 40; i++) await tick(); };

// 照真 api.alert 的取字规则记下每次弹窗：结果未明一律换标题；否则内容 = String((err && err.message) || err)
function mk(callImpl) {
  const shown = [];
  const pg = mkPage('pages/mine/index.js', {
    call: callImpl,
    alert: (t, e) => { shown.push({ title: t, content: String((e && e.message) || e), unknown: t === '还没确认是否提交上' }); },
    modal: () => {},
  });
  pg.shown = shown;
  return pg;
}
const unk = () => Object.assign(new Error('cloud.callFunction:fail network'), { unknown: true, reqId: 'r' + 'a'.repeat(32) });

async function main() {
  // a1 自检：全部正常、无问题 → 末行弹 alert('正文')，正文不能是 "undefined"
  {
    const pg = mk(async a => (a === 'auditDupCode' ? { counters: { collection: true, keys: [] }, totalOrders: 3, totalPlans: 1 } : {}));
    wx.getFileSystemManager = () => ({ writeFileSync() {} });
    pg.auditDupCode(); await settle();
    const s = pg.shown[0];
    ok('a1', !!s && s.content !== 'undefined' && s.title !== '' && s.title !== s.content, '自检无问题：弹窗有标题、正文不是 "undefined"（得 ' + JSON.stringify(s) + '）');
  }
  // a2 自检请求失败：catch 把 err 交给 alert；结果未明保住 unknown
  {
    const pg = mk(async () => { throw unk(); });
    pg.auditDupCode(); await settle();
    const s = pg.shown[0];
    ok('a2', !!s && s.unknown === true, '自检结果未明：保住 unknown，标题「还没确认是否提交上」（得 ' + JSON.stringify(s) + '）');
  }
  {
    const pg = mk(async () => { throw new Error('服务端说不行'); });
    pg.auditDupCode(); await settle();
    const s = pg.shown[0];
    ok('a3', !!s && s.content === '服务端说不行' && s.title !== '' && s.title !== '服务端说不行', '自检明确失败：标题另给，正文是原话（得 ' + JSON.stringify(s) + '）');
  }
  // b 修复 JH003：成功弹正文；结果未明保 unknown；失败带原话
  {
    const pg = mk(async a => (a === 'fixJH003' ? {} : { counters: {} }));
    pg._fixJH003(); await settle();
    const s = pg.shown[0];
    ok('b1', !!s && /JH-202609-003/.test(s.content) && s.title !== '' && s.title !== s.content, '修复成功：标题＋正文分开（得 ' + JSON.stringify(s) + '）');
  }
  {
    const pg = mk(async () => { throw unk(); });
    pg._fixJH003(); await settle();
    const s = pg.shown[0];
    ok('b2', !!s && s.unknown === true && !/修复失败/.test(s.title), '修复结果未明：不说「修复失败」，保 unknown（得 ' + JSON.stringify(s) + '）');
  }
  {
    const pg = mk(async () => { throw new Error('没权限'); });
    pg._fixJH003(); await settle();
    const s = pg.shown[0];
    ok('b3', !!s && s.title === '修复失败' && s.content === '没权限', '修复明确失败：标题「修复失败」＋原话（得 ' + JSON.stringify(s) + '）');
  }
  // c 重挂：无可自动重挂 → 有标题有正文
  {
    const pg = mk(async () => ({}));
    pg._g8Data = [];
    pg._relinkG8(); await settle();
    const s = pg.shown[0];
    ok('c1', !!s && s.content === '没有可自动重挂的条目' && s.title !== '' && s.title !== s.content, '没有可重挂：标题＋正文分开（得 ' + JSON.stringify(s) + '）');
  }
  // d 重挂试跑 / 写入 结果未明：保 unknown
  {
    const pg = mk(async () => { throw unk(); });
    pg._g8Data = [{ planCode: 'JH-1', orderExists: false, relink: { status: 'auto', targetCode: 'SJ-1', targetId: 't1' } }];
    // modal 桩：立即点「试跑」
    const pg2 = mkPage('pages/mine/index.js', {
      call: async () => { throw unk(); },
      alert: (t, e) => { (pg2.shown = pg2.shown || []).push({ title: t, content: String((e && e.message) || e), unknown: t === '还没确认是否提交上' }); },
      modal: o => { o.success && o.success({ confirm: true }); },
    });
    pg2._g8Data = pg._g8Data;
    pg2._relinkG8(); await settle();
    const s = (pg2.shown || [])[0];
    ok('d1', !!s && s.unknown === true, '重挂试跑结果未明：保 unknown（得 ' + JSON.stringify(s) + '）');
  }
  console.log('\n结果 ' + good + ' 过 / ' + bad + ' 红');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.log('  ❌ 演练自身出错', e && e.stack || e); process.exit(2); });
