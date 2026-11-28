// -*- coding: utf-8 -*-
// d7441 · 问1064 marketBrief 静态守卫：副本与正本一致；不开 HTTP、不碰钥匙、不调混元；不引用 pages/wxtask；小程序端只许 read。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const root = path.join(__dirname, '..');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rd = p => fs.readFileSync(path.join(root, p), 'utf8');
const chk = cp.spawnSync('python3', ['tools/build_marketbrief_runtime.py', '--check'], { cwd: root, encoding: 'utf8' });
ok(chk.status === 0, '运行副本与 cloudfunctions/ai 正本逐字一致：' + String(chk.stdout).trim().split('\n').pop());
const own = ['index.js', 'brief.js'].map(f => rd('cloudfunctions/marketBrief/' + f)).join('\n');
const code = own.replace(/\/\/.*$/gm, '');
// 问1065 只放宽这两处：①唯一的环境变量是 EXPERT_INGEST_KEY（只在 index.js 读一次，钥匙值不进代码）②HTTP 入口只在 brief.handleHttp 里，且只认 prep、write
const envUse = code.match(/process\.env[^;,)\s]*/g) || [];
ok(envUse.length === 1 && envUse[0] === 'process.env.EXPERT_INGEST_KEY' && !/process\.env/.test(rd('cloudfunctions/marketBrief/brief.js').replace(/\/\/.*$/gm, '')), '代码里只有 process.env.EXPERT_INGEST_KEY 一处环境变量，且只在 index.js');
ok(!/api_?key|secret|token|password|['"][A-Za-z0-9_-]{24,}['"]/i.test(code), '代码里没有别的钥匙、令牌、口令，也没有写死的长串');
ok(!/cloud\.ai\(|generateText|hunyuan|混元|callFunction/.test(code), '不调混元、不调别的云函数');
ok(/b\.action !== 'prep' && b\.action !== 'write'/.test(code), 'HTTP 入口只放 prep、write（read 一律拒）');
const cfg = JSON.parse(rd('cloudfunctions/marketBrief/config.json'));
ok(JSON.stringify(cfg.permissions) === '{"openapi":[]}', 'config 不开任何开放接口权限');
ok(!fs.existsSync(path.join(root, 'cloudfunctions/marketBrief/.env')), '没有 .env');
const front = cp.spawnSync('grep', ['-rl', 'marketBrief', 'miniprogram', '--include=*.js'], { cwd: root, encoding: 'utf8' }).stdout.trim();
ok(!/wxtask/.test(front), '闻喜库 pages/wxtask 没引用 marketBrief（冻结）');
const w = /action: *['"](write|prep)['"]/.test(front);
ok(!w, '小程序端没有任何 write／prep 调用');
console.log(bad ? '❌ d7441 有 ' + bad + ' 项没过' : '全部通过 · d7441 marketBrief 守卫');
process.exit(bad ? 1 : 0);
