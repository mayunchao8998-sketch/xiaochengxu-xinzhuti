// d2203 N15 ai_sessions 落库前打码（同 ailogs：手机号、身份证、银行卡号、邮箱、openid 等）。反证：撤打码，断言必须变红
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const src0 = fs.readFileSync(path.join(root, 'cloudfunctions/ai/history.js'), 'utf8');
const fake = require('./_n15_fake.js');
const load = src => { const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, q => (/^\./.test(q) ? require(path.join(root, 'cloudfunctions/ai', q)) : require(q))); return m.exports; };
let bad = 0, n = 0;
const ok = (name, c) => { n++; if (!c) { console.log('✗ ' + name); bad++; } };
const PHONE = '13812345678', ID = '11010519491231002X', MAIL = 'zhang@example.com';
const d = { text: '联系人 ' + PHONE + '，身份证 ' + ID + '，邮箱 ' + MAIL + '。在库 86.400 吨', steps: [], fups: [{ t: '打 ' + PHONE, q: '给 ' + MAIL }], readAt: '09:40' };
async function run(H) {
  const c = fake(), A = { _openid: 'oA', role: 'boss' };
  await H.save(c, A, 'sidMask001', '查 ' + PHONE + ' 的单', d);
  await H.save(c, A, 'sidMask001', '再问 ' + ID, d);
  return JSON.stringify(c.rows);
}
(async () => {
  const j = await run(load(src0)); if (process.env.DBG) console.log(j);
  ok('库里没有明文手机号', j.indexOf(PHONE) < 0);
  ok('库里没有明文身份证号', j.indexOf(ID) < 0);
  ok('库里没有明文邮箱', j.indexOf(MAIL) < 0);
  ok('吨数等业务数字不被误伤', /86\.400 吨/.test(j));
  ok('标题、结论、追问胶囊也打了码', !new RegExp(PHONE).test(j) && /\*|＊|•|…/.test(j));
  console.log('--- 反证 ---');
  const m = src0.replace("const mk = s => PII.maskText(String(s === undefined || s === null ? '' : s));", "const mk = s => String(s === undefined || s === null ? '' : s);");
  ok('反证：撤打码 → 明文进库，检查变红', m !== src0 && (await run(load(m))).indexOf(PHONE) >= 0);
  console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
  process.exit(bad ? 1 : 0);
})();
