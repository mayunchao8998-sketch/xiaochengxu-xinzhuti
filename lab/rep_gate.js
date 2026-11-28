// 问1104-28：反证替换命中闸。给 String 加 .rg(a, b)：用法同 .replace，但替换后文本与原文相同
// （锚点过期／没找到）就当场记红退出——否则「撤修后仍绿」的反证是空转，会把无效反证当通过。
// 只用于撤修／反证／MUT 里改源码的替换；字符串整形仍用 .replace。
'use strict';
if (!String.prototype.rg) {
  Object.defineProperty(String.prototype, 'rg', {
    configurable: true, writable: true,
    value: function (a, b) {
      const s = String(this), t = s.replace(a, b);
      if (t === s) {
        require('fs').writeSync(1, '\n❌ 反证替换未命中（锚点过期或不在原文），反证无效，记红：' + String(a).replace(/\s+/g, ' ').slice(0, 80) + '\n');   // 直写 fd，防演练劫持 console.log 吞掉
        process.exit(1);
      }
      return t;
    }
  });
}
