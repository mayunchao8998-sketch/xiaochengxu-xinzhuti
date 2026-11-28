// d7976 · 问1145 批示页「锁货锁价」「待确认价」「查看 ›」三处不加色：与改前一字不差，只用中性灰／墨字令牌
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram');
const pa = fs.readFileSync(path.join(R, 'components/pg-approve/index.wxss'), 'utf8');
const pw = fs.readFileSync(path.join(R, 'components/pg-approve/index.wxml'), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ❌ ' + m); } else console.log('  ✅ ' + m); };
const NEUTRAL = /^var\(--(gray2?|ink[234]?|v2-ink[234]?|sand-1[012]|cel-ink)(,[^)]*)?\)$/;
// 取某选择器的所有 color 声明
const colors = sel => { const out = []; const re = /([^{}]+)\{([^}]*)\}/g; let m; while ((m = re.exec(pa))) { const sels = m[1].split(',').map(s => s.trim()); if (sels.some(s => s === sel || s.endsWith(' ' + sel) && !/:active|::/.test(s))) { const c = m[2].match(/(?:^|;)\s*color:([^;!]+)/); if (c) out.push(c[1].trim()); } } return out; };
['.pmeta', '.c1go'].forEach(sel => {
  const cs = colors(sel);
  ok(cs.length > 0 && cs.every(c => NEUTRAL.test(c)), sel + ' 字色全是中性令牌：' + cs.join(' ／ '));
});
ok(/<view class="pmeta" wx:if="\{\{p\.lockMode\}\}">锁货锁价<\/view>/.test(pw), '锁货锁价仍是 .pmeta，无另加类');
ok(/<view class="pmeta" wx:if="\{\{p\.priceConfirm\}\}">待确认价<\/view>/.test(pw), '待确认价仍是 .pmeta，无另加类');
ok(/<view class="c1go" data-id="\{\{p\._id\}\}" catchtap="openFullDoc">查看 <text class="zf"><\/text><\/view>/.test(pw), '查看 › 仍是 .c1go，无另加类');
ok(!/(\.pmeta|\.c1go)[^{]*\{[^}]*color:\s*(#|rgb)/i.test(pa), '三处样式里无字面色值');
// 反证
const pa2 = pa.replace('.pmeta{font-size:var(--fs-1);color:var(--gray2);', '.pmeta{font-size:var(--fs-1);color:#3B4FC4;');
const c2 = (() => { const m = pa2.match(/\.pmeta\{[^}]*\}/); return m[0].match(/color:([^;]+)/)[1]; })();
ok(!NEUTRAL.test(c2), '反证：给 .pmeta 加靛色，上面的判据会红');
console.log(bad ? '❌ d7976 有 ' + bad + ' 处失败' : 'd7976 全过 ' + n + ' 项');
process.exit(bad ? 1 : 0);
