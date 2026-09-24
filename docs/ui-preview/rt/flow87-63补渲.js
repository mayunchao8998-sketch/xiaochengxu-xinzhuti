// 6.3 补渲：只有设计稿的页，按现代码重渲。从已有配置里取每页最新的一帧假数据。
const fs = require('fs'), path = require('path');
const PAGES = [['物采', ['settle', 'import', 'outimport', 'invoice']], ['库管', ['add', 'vehicle', 'dayin', 'binder', 'sfc']],
  ['领导 / 业务经理', ['inventory', 'prices', 'profit', 'climit', 'lookup', 'saleinvoice']],
  ['客户 / 未登录', ['plan', 'market', 'request', 'welcome', 'browse', 'agreement', 'aiask', 'aistats']]];
const files = fs.readdirSync(__dirname).filter(f => /^flow.*\.js$/.test(f) && !/flow8[5-7]/.test(f)).sort((a, b) => fs.statSync(path.join(__dirname, a)).mtimeMs - fs.statSync(path.join(__dirname, b)).mtimeMs);
const found = {};
for (const f of files) {
  let c; try { c = require('./' + f); } catch (e) { continue; }
  for (const g of Object.keys(c)) {
    const grp = c[g]; if (!grp || typeof grp !== 'object' || Array.isArray(grp)) continue;
    for (const k of Object.keys(grp)) {
      const pg = k.split('#')[0]; const fr = grp[k];
      if (fr && typeof fr === 'object' && fr.data) { (found[pg] = found[pg] || {})[k] = { fr, f, role: g }; }
    }
  }
}
const cfg = { title: '6.3 补渲', intro: '<div class="x-intro"><h1>6.3 补渲：按现代码重渲只有设计稿的页</h1><p>假数据取自各页最近一版渲染配置；页面结构是真代码。</p></div>', rows: [] };
const miss = [];
PAGES.forEach(([who, list], gi) => {
  list.forEach((pg, pi) => {
    const hit = found[pg]; if (!hit) { miss.push(pg); return; }
    const keys = Object.keys(hit).slice(-3); const key = 'g' + gi + '_' + pi;
    cfg[key] = { todo: 0 }; keys.forEach(k => cfg[key][k] = hit[k].fr);
    cfg.rows.push([who + ' · ' + pg, '取自 ' + [...new Set(keys.map(k => hit[k].f))].join('、'), key, keys.map(k => [k, k])]);
  });
});
cfg.miss = miss;
module.exports = cfg;
