// ============ 演练三十七 · 粘一次要把几辆车都认出来 ============
// 2026-09-02 用户截图：一单分了三辆车，粘贴之后只有车辆一填上了司机信息，
// 另外两辆还得挨个手填。查下来是**车牌中间带空格**——微信里转过来的
// 「晋 M06865D」按空白切词后成了「晋」和「M06865D」两截，两截都匹配不上任何规则，
// 整组被丢掉。旧数据里这种写法真实存在（utils/cars.js 的注释里就记着
// 「晋M05377D 晋 M06865D」）。修法是切词前先把省份简称和后面那截粘回去。
const fs = require('fs');
const src = fs.readFileSync(require('path').resolve(__dirname, '../..') + '/小程序-新主体/miniprogram/pages/planexport/index.js', 'utf8');
const head = src.slice(0, src.indexOf('function blankCar'));
const parse = new Function(head.replace(/^const (\{[^}]*\}|\w+) = require\([^)]*\);?.*$/gm, '') + '; return parseDriverList;')();

let bad = 0;
function chk(name, text, wantPlates) {
  const g = parse(text);
  const got = g.map(x => x.truck);
  const ok = got.length === wantPlates.length && got.every((p, i) => p === wantPlates[i]);
  if (!ok) bad++;
  console.log((ok ? '  ✔ ' : '  ✗ ') + name + '  认出 ' + got.length + ' 组 ' + JSON.stringify(got) +
              (ok ? '' : '  应为 ' + JSON.stringify(wantPlates)));
  return g;
}

console.log('① 车牌中间带空格（这次报的就是它）');
chk('省份后一个空格', '晋 M00343D\n张三\n13800001111\n晋 M12345D\n李四\n13900002222',
    ['晋M00343D', '晋M12345D']);
chk('省份后多个空格', '晋   M00343D 张三 13800001111', ['晋M00343D']);
chk('不间断空格 nbsp', '晋 M00343D 张三 13800001111', ['晋M00343D']);
chk('带空格 + 不带空格混着来', '晋M00343D 张三 13800001111\n晋 M12345D 李四 13900002222',
    ['晋M00343D', '晋M12345D']);

console.log('② 原来就能认的几种写法不许被这次改动弄坏');
chk('换行三辆', '晋M00343D\n货发吕梁\n13850000007\n142602199001011510\n晋M12345D\n张三\n13800001111\n142729199001013917\n晋M66666D\n李四\n13900002222\n142729199001013925',
    ['晋M00343D', '晋M12345D', '晋M66666D']);
chk('逗号分隔', '晋M00343D,张三,13800001111\n晋M12345D,李四,13900002222', ['晋M00343D', '晋M12345D']);
chk('带标签', '车牌：晋M00343D 司机：张三 电话：13800001111', ['晋M00343D']);

console.log('③ 别粘过头：不该粘的不能粘');
chk('省份字后面跟的是汉字，不是车牌', '晋 中南钢铁 晋M00343D 张三 13800001111', ['晋M00343D']);
chk('后面那截太长不像车牌', '晋 ABCDEFGHIJ 晋M00343D 张三', ['晋M00343D']);

console.log('④ 粘完要回报认出几组、还差几辆（不许静默）');
const has = /认出 .* 组/.test(src) && /还差/.test(src);
console.log((has ? '  ✔ ' : '  ✗ ') + 'onPaste 里有「认出 N 组 / 还差 M 辆」的提示');
if (!has) bad++;

console.log(bad ? '\n❌ d37 有 ' + bad + ' 处不对' : '\n✅ d37 全过');
process.exit(bad ? 1 : 0);
