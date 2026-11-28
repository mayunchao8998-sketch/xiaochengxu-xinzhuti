// -*- coding: utf-8 -*-
// d7426 · 问1258-02 我的页身份卡左对齐：姓名主标题、单位／岗位／手机号左对齐，右上通知铃（红点）＋设置齿轮两枚 88 圆形玻璃钮；无头像；应收条仍独立；高度 312 不变。
// 反证：D7426_MUT=1 把钮改回穿透、去掉红点、去掉 openSettings、加回头像，演练必须红。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), MUT = !!process.env.D7426_MUT;
let n = 0, bad = 0; const t = (m, c) => { n++; if (!c) { bad++; console.log('  ❌ ' + m); } else console.log('  ✓ ' + m); };
let js = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/mine/index.js'), 'utf8');
let x = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/mine/index.wxml'), 'utf8'), c = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/mine/index.wxss'), 'utf8');
if (MUT) { js = js.replace('Number(n) > 0', 'true'); x = x.replace('catchtap="openNotice"', 'bindtap="openNotice"').replace('<view class="mh-dot"></view>', '').replace('catchtap="openSettings"', '').replace('<view class="mh-l">', '<view class="mh-avatar"></view><view class="mh-l">'); c = c.replace('min-height:312rpx', 'min-height:240rpx').replace('width:88rpx;height:88rpx;margin-left:16rpx', 'width:60rpx;height:60rpx;margin-left:16rpx'); }
console.log('\n【d7426】问1258-02 我的页身份卡左对齐');
const card = x.slice(x.indexOf('<view class="mh-card"'), x.indexOf('class="mh-ar"'));
const rule = s => { const i = c.indexOf('\n' + s + '{'); return i < 0 ? '' : c.slice(i, c.indexOf('}', i)); };
t('整卡仍进账号资料 goProfile', /class="mh-card" bindtap="goProfile"/.test(card));
t('左块：单位、姓名、岗位＋手机号 三行都在 mh-l 里', /<view class="mh-l">[\s\S]*mh-org[\s\S]*mh-name[\s\S]*mh-rn[\s\S]*mh-ph[\s\S]*<\/view>\s*<view class="mh-rb">/.test(card));
t('通知铃接现有 openNotice，用 catchtap 不穿透整卡', /catchtap="openNotice"/.test(card) && !/bindtap="openNotice"/.test(card));
t('设置齿轮接现有 openSettings，catchtap', /catchtap="openSettings"/.test(card));
t('铃上有红点', /mh-bell[\s\S]*mh-dot/.test(card));
t('红点只在 ntDot 为真时出（wx:if）', /class="mh-dot" wx:if="\{\{ntDot\}\}"/.test(card));
{ // 行为：unread=0 不显示、=3 显示、取数失败不抛
  const m = js.match(/loadNtDot\(\) \{([\s\S]*?)\n  \},/); t('找到 loadNtDot', !!m);
  const run = async n => { const st = {}; const th = { setData(o) { Object.assign(st, o); } };
    new Function('require', m[1]).call(th, () => ({ unread: () => (n === 'err' ? Promise.reject(new Error('x')) : Promise.resolve(n)) })); await new Promise(r => setImmediate(r)); return st; };
  (async () => { const a = await run(0), b = await run(3), c = await run('err');
    t('未读 0 → ntDot=false（不显示）', a.ntDot === false); t('未读 3 → ntDot=true', b.ntDot === true); t('取数失败 → 不设 true', c.ntDot !== true);
    t('data 初值 ntDot:false', /ntDot: false/.test(js));
    console.log(bad ? `\n❌ ${bad}/${n} 项失败` : `\n✅ 全部通过（${n} 项）`); process.exit(bad ? 1 : 0); })();
}
t('不放头像', !/avatar|mh-av\b/.test(card));
t('玻璃钮 88×88 圆形', /width:88rpx;height:88rpx[^}]*border-radius:50%/.test(rule('.mh-rbtn')));
t('卡高仍 312、顶对齐', /min-height:312rpx/.test(rule('.mh-card')) && /align-items:flex-start/.test(rule('.mh-card')));
t('岗位和手机号左对齐（不再 margin-left:auto 推右）', !/margin-left:auto/.test(rule('.mh-ph')));
t('应收条仍是独立一条（卡外）', /class="mh-ar"/.test(x) && !/mh-ar/.test(card));
t('页签 ROLE_TABS 没动', !/ROLE_TABS/.test(card));
