// ⚠️ lab 演练用的「adm-zip 替身」，不是真的 adm-zip 包（2026-09-11 总经理写）。
// settle 云函数解发票压缩包只用到三样：new AdmZip(buf)、getEntries()、entry.getData()，
// 外加 entry.entryName / entry.isDirectory。这里用 Node 自带 zlib 按 zip 中央目录逐条解，
// 不联网、不下载。只支持「不加密、存储或 deflate」两种压缩方式——钢厂发来的发票包就是这种。
// 云端部署用的是真的 adm-zip（package.json 里声明、云端安装依赖），跟这个替身无关。
const zlib = require('zlib');

function AdmZip(buf) {
  if (!(this instanceof AdmZip)) return new AdmZip(buf);
  this._buf = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  this._entries = null;
}

AdmZip.prototype.getEntries = function () {
  if (this._entries) return this._entries;
  const b = this._buf;
  // 找「中央目录结束」记录（签名 0x06054b50），从文件尾往前找
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
    if (b.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('不是有效的 zip（找不到中央目录）');
  const count = b.readUInt16LE(eocd + 10);
  let p = b.readUInt32LE(eocd + 16);
  const out = [];
  for (let n = 0; n < count; n++) {
    if (b.readUInt32LE(p) !== 0x02014b50) throw new Error('zip 中央目录损坏');
    const flags = b.readUInt16LE(p + 8);
    const method = b.readUInt16LE(p + 10);
    const csize = b.readUInt32LE(p + 20);
    const nlen = b.readUInt16LE(p + 28), xlen = b.readUInt16LE(p + 30), clen = b.readUInt16LE(p + 32);
    const lho = b.readUInt32LE(p + 42);
    const rawName = b.slice(p + 46, p + 46 + nlen);
    const name = (flags & 0x800) ? rawName.toString('utf8') : rawName.toString('utf8');
    p += 46 + nlen + xlen + clen;
    const lnlen = b.readUInt16LE(lho + 26), lxlen = b.readUInt16LE(lho + 28);
    const start = lho + 30 + lnlen + lxlen;
    const data = b.slice(start, start + csize);
    out.push({
      entryName: name,
      isDirectory: /\/$/.test(name),
      getData: function () {
        if (method === 0) return Buffer.from(data);
        if (method === 8) return zlib.inflateRawSync(data);
        throw new Error('lab 替身不支持的压缩方式 ' + method);
      }
    });
  }
  this._entries = out;
  return out;
};

module.exports = AdmZip;
