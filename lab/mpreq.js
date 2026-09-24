const fs=require('fs'),path=require('path'),vm=require('vm'),Module=require('module');
const ROOT = require('path').resolve(__dirname, '../..') + '/小程序-新主体/miniprogram';
const cache={};
function load(abs){
  const f = fs.existsSync(abs)&&fs.statSync(abs).isFile() ? abs : abs+'.js';
  if(cache[f]) return cache[f].exports;
  const m={exports:{}}; cache[f]=m;
  const fn=vm.runInThisContext(Module.wrap(fs.readFileSync(f,'utf8')),{filename:f});
  fn.call(m.exports,m.exports,(id)=>load(path.resolve(path.dirname(f),id)),m,f,path.dirname(f));
  return m.exports;
}
module.exports = { u: rel => load(path.join(ROOT, rel)), ROOT };
