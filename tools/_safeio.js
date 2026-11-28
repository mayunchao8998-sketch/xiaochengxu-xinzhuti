// 2026-10-04 R11-R5-d54：三个工具共用的输出路径护栏。realpath 整条路径、拒符号链接与多硬链接、权限 600。
'use strict';
const fs = require('fs'), path = require('path');
// 路径的真实位置：存在就整条 realpath（跟随符号链接）；不存在就解析所在目录再拼上文件名
function realOf(p) {
  p = path.resolve(p);
  try { return fs.realpathSync(p); } catch (e) {}
  let d = path.dirname(p), real;
  try { real = fs.realpathSync(d); } catch (e) { real = d; }
  return path.join(real, path.basename(p));
}
// o 是不是落在 dir（目录或单个文件）里面或就是它：两边 realpath 之后转小写比较
function insideDir(o, dir) {
  const ro = realOf(o).toLowerCase(), rd = realOf(dir).toLowerCase();
  return ro === rd || ro.indexOf(rd + path.sep) === 0;
}
// 写输出文件：符号链接、非普通文件、硬链接数 > 1 一律拒绝；打开用 O_NOFOLLOW，先检查再截断，权限 600
function writeSafe(p, text) {
  p = path.resolve(p);
  let ls = null; try { ls = fs.lstatSync(p); } catch (e) {}
  if (ls && ls.isSymbolicLink()) throw new Error('输出路径是符号链接，拒绝');
  const C = fs.constants; let fd;
  try { fd = fs.openSync(p, C.O_WRONLY | C.O_CREAT | (C.O_NOFOLLOW || 0), 0o600); }
  catch (e) { throw new Error(e.code === 'ELOOP' ? '输出路径是符号链接，拒绝' : '输出文件打不开'); }
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile()) throw new Error('输出路径不是普通文件，拒绝');
    if (st.nlink > 1) throw new Error('输出文件有多个硬链接，拒绝');
    fs.ftruncateSync(fd, 0); fs.writeSync(fd, text); fs.fchmodSync(fd, 0o600);
  } finally { fs.closeSync(fd); }
}
module.exports = { realOf, insideDir, writeSafe };
