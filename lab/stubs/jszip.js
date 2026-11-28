// 本机演练用的 jszip 最小替身（lab 里没装 jszip；线上云端按 package.json 装真的）
// 只实现 bizexport 冻结窗格用到的三个口：JSZip.loadAsync(buf)、zip.file(name)(.async('string'))、zip.file(name, str)、zip.generateAsync({type:'nodebuffer'})
// 底层用 lab/node_modules 里已有的 fflate，真解压真重打包，不是空桩
const fflate = require('fflate');
function Zip(files) { this.files = files; }
Zip.prototype.file = function (name, data) {
  if (data === undefined) {
    const raw = this.files[name];
    return raw ? { async: async (t) => (t === 'string' ? Buffer.from(raw).toString('utf8') : Buffer.from(raw)) } : null;
  }
  this.files[name] = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;
  return this;
};
Zip.prototype.generateAsync = async function () { return Buffer.from(fflate.zipSync(this.files, { level: 6 })); };
module.exports = { loadAsync: async (buf) => new Zip(Object.assign({}, fflate.unzipSync(new Uint8Array(buf)))) };
