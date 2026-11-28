// d2728 · 问088 L257：模型版本一变就要求全跑回归卷（离线探针）。
// 反证：删掉 aieval/tools/modelwatch.js 重跑，崩溃（全红）；第 3、4、6 项靠真改模型名反证。
// 末行「共 N 项，通过 M，失败 K」。
const W = require('./aieval/tools/modelwatch'), fs = require('fs'), path = require('path'), cp = require('child_process');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const src = fs.readFileSync(W.LLM, 'utf8'), base = JSON.parse(fs.readFileSync(W.FP, 'utf8'));
const cur = W.read(src, {});
ok(cur['文字'] && cur['文字'].model === 'hy3' && cur['文字'].provider === 'cloudbase' && cur['看图'] && cur['看图'].model === 'hunyuan-vision', '1 从 llm.js 读出文字 cloudbase/hy3、看图 hunyuan-vision');
ok(W.compare(cur, base).length === 0, '2 与封存指纹一致，无差异');
const env = W.read(src, { AI_MODEL: 'hy4' });
ok(W.compare(env, base).length === 1 && /文字：封存 cloudbase\/hy3，现在 cloudbase\/hy4/.test(W.compare(env, base)[0]), '3 环境变量 AI_MODEL 换成 hy4：差异报出，写明前后');
const src2 = src.replace("process.env.AI_MODEL || 'hy3'", "process.env.AI_MODEL || 'hy3-pro'");
ok(W.compare(W.read(src2, {}), base).length === 1, '4 llm.js 默认模型被改：差异报出');
const src3 = src.replace('const TEXT =', 'const TEXTX =');
ok(W.compare(W.read(src3, {}), base).some(x => /定义找不到/.test(x)), '5 llm.js 写法变了读不到：报「定义找不到」，不静默通过');
const run = (e) => cp.spawnSync('node', [path.join(__dirname, 'aieval/tools/modelwatch.js')], { encoding: 'utf8', env: Object.assign({}, process.env, e) });
const a = run({ AI_MODEL: '' }), b = run({ AI_MODEL: 'hy4' });
ok(a.status === 0 && /模型未变/.test(a.stdout) && b.status === 1 && /须全跑回归卷/.test(b.stdout), '6 命令行：未变退出码 0；AI_MODEL=hy4 退出码 1 并提示全跑回归卷');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
