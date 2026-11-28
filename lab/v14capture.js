'use strict';
// 可选 NODE_OPTIONS 预加载：保留 runall 原脚本丢弃的每个 Node 子进程原文，不改测试断言。
// 不记录环境变量、调用载荷或身份；目录由调用者显式指定。
const fs = require('fs'), path = require('path');
const dir = process.env.V14_RAW_DIR;
if (dir && process.argv[1]) {
  fs.mkdirSync(dir, { recursive: true });
  const name = path.basename(process.argv[1]).replace(/[^A-Za-z0-9_.-]/g, '_') + '-' + process.pid + '.txt';
  const fd = fs.openSync(path.join(dir, name), 'wx');
  fs.writeSync(fd, 'PROGRAM=' + path.basename(process.argv[1]) + '\n');
  for (const stream of [process.stdout, process.stderr]) {
    const write = stream.write;
    stream.write = function (chunk, encoding, callback) {
      try { fs.writeSync(fd, Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), typeof encoding === 'string' ? encoding : 'utf8')); } catch (_) {}
      return write.apply(this, arguments);
    };
  }
  process.on('exit', code => { fs.writeSync(fd, '\nEXIT=' + code + '\n'); fs.closeSync(fd); });
}
