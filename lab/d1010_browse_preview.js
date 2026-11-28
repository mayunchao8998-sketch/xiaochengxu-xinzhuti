const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..'), base = path.join(root, 'miniprogram/pages/browse/index');
let p, notices = [], nav = [], saved = false;
const app = { globalData: { lastVerdict: { msg: '账号还在等审批', diag: '身份：等待审批' } } };
vm.runInNewContext(fs.readFileSync(base + '.js', 'utf8'), {
  Page: x => { p = x; }, getApp: () => app,
  wx: { getStorageSync: () => saved, setStorageSync: () => { saved = true; }, showModal: o => notices.push(o) },
  require: name => name.endsWith('/go.js') ? { go: (...x) => nav.push(x) } : { lite: () => true }
});
p.setData = d => Object.assign(p.data, d);
p.onLoad(); p.onLoad();
assert.strictEqual(notices.length, 1, '首次进入弹窗每台设备只一次');
assert.strictEqual(p.data.vmsg, '账号还在等审批');
assert.strictEqual(app.globalData.lastVerdict, null);
assert.strictEqual(p.data.lite, true);
p.goLogin(); p.openService(); p.openPrivacy();
assert.strictEqual(nav[0][2].hard, true);
assert.strictEqual(nav[1][2].hard, undefined);
assert(nav[1][1].endsWith('type=service') && nav[2][1].endsWith('type=privacy'));
const c = fs.readFileSync(base + '.wxss', 'utf8');
assert(/\.ph text\{[^}]*color:var\(--ink2\)/.test(c));
assert(/\.lite \.vbar\{[^}]*box-shadow:none[^}]*backdrop-filter:none/.test(c));
const global = fs.readFileSync(path.join(root, 'miniprogram/app.wxss'), 'utf8');
assert(global.includes('.v10.v10 .cta'));
assert(/\.lite\{[^}]*--psh:none[^}]*--af:none/.test(global));
console.log('d1010：落地页六帧弹窗、判定、导航分档、墨灰正文和lite代码契约通过；真机未验');
