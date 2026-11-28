// render_jc2 · C02 回答不套气泡 + 收尾「查了：… · 数据截至」在最上方：普通＋lite 各一帧。产出 c02-{ans}[-lite].png
const path = require('path'), fs = require('fs'), cp = require('child_process');
const { pageHtml } = require('./e5b_expand');
const OUT = process.argv[2] || '/tmp/jbr'; fs.mkdirSync(OUT, { recursive: true });
const jobs = [];
const aiText = require('../miniprogram/pages/aiask/aiText.js');
// 真数据形状：服务端 table 是 [{列名: 值}]；格里的来源是服务端按核验口径给的 [{code,id,t}]
const TBL = [{ 品种: '三级螺纹 25', 可用: '58.4', 本周计划: '28.0' }, { 品种: '三级螺纹 32', 可用: '15.5', 本周计划: '12.5' }, { 品种: '盘螺 8', 可用: '9.0', 本周计划: '6.0' }];
const SRC = [{ code: 'RK-0001', id: 'o1', t: 12.3 }];
const common = { on: true, ready: true, live: false, quicks: [], welcome: [], small: false, chips: [], incog: false, actsId: 'a1' };
const ai = { id: 'a1', who: 'ai', kind: 'answer', text: 'FAKE_华澳 这周能提 3 个品种。', blocks: [{ t: 'p', segs: [{ s: 'FAKE_华澳 这周能提 3 个品种。', b: true }] }], options: [], tbl: TBL, tbv: aiText.tblView(TBL), origin: aiText.originOf([{ tool: 'getStock' }], ''), grid: [{ k: '合计（吨）', v: '46.5', src: SRC }, { k: '待出库（吨）', v: '8.0', src: SRC }, { k: '本周计划（单）', v: '3', src: SRC }], rows: [], files: {}, pick: null, cfm: null, form: null, sh: null, wk: null, long: false, done: true, foot: true, tsig: 'x', ttl: '品种可用与本周计划', used: '库存、待出库', readAt: process.env.NO_ASOF ? '' : '09:41' };
for (const lite of [false, true]) {
  const sfx = lite ? '-lite' : '';
  const f = path.join(OUT, 'c02-ans' + sfx + '.html');
  fs.writeFileSync(f, pageHtml('pages/aiask/index', Object.assign({ lite }, common, { msgs: [{ id: 'u1', who: 'me', text: 'FAKE_华澳 这周能提哪些货' }, ai] }), true));
  jobs.push(f, path.join(OUT, 'c02-ans' + sfx + '.png'));
}
cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1000' }) });
process.exit(0);
