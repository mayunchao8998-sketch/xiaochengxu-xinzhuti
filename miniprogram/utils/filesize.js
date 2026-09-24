// 选文件之后、上传之前的大小闸（2026-09-20）。**全项目只留这一份。**
//
// 由来：七处 `wx.chooseMessageFile` 一处都没查过大小。选了一个几十兆的文件会怎样——
// 上传那一步慢得像卡死，真传上去了云函数解析时也会超时，**而他看到的只是转圈然后一句解析失败**，
// 不知道是文件太大、还是表格格式不对、还是网断了。三种原因一个说法，他只能一遍遍重试。
//
// 限额为什么是 10MB 而不是云存储那个 50MB：**卡口要卡在"还能办成"的那条线上，不是接口的物理上限**。
// 这几张表（建龙结算单、发货表、发票清单）正常都是几十 KB 到几百 KB；
// 超过 10MB 的基本只有两种：选错文件了（选成视频/安装包），或者表里嵌了一堆图片。
// 两种都不是"传上去就能办成"的，早说比晚说好。
const MAX_MB = 10;
const MAX = MAX_MB * 1024 * 1024;

// f：wx.chooseMessageFile 回的 tempFiles[0]（有 size、name）
// 返回 true = 可以往下走；返回 false = 已经当面说过话了，调用方直接 return
function okSize(f, what) {
  const n = Number(f && f.size) || 0;
  // 取不到 size 就放行：宁可让他试一次，也不要因为读不到一个字段就把路堵死
  if (!n || n <= MAX) return true;
  const mb = (n / 1024 / 1024).toFixed(1);
  // 弹窗按钮色走 utils/api.js 那一份（preflight 第三十一条）——
  // **今天这已经是第二次**：browse 那处我也自己写了色号，被同一条闸判红。别再写死。
  // 延迟 require：api.js 会 require 别的 utils，顶层引容易绕回来。
  const o = {
    title: '这个文件太大了',
    // 说三件事：多大、限多少、下一步干什么。不说「上传失败」——那是结果不是原因。
    content: '「' + String((f && f.name) || '所选文件') + '」有 ' + mb + ' MB，超过了 ' + MAX_MB + ' MB。\n'
      + (what || '这类表') + '正常只有几百 KB，这么大多半是选错了文件，或者表里嵌了图片。\n'
      + '换一个文件再试，或者把表里的图片删掉另存一份。',
    showCancel: false, confirmText: '知道了', warn: true
  };
  try { require('./api.js').modal(o); }
  catch (e) { delete o.warn; wx.showModal(o); }
  return false;
}

module.exports = { okSize: okSize, MAX_MB: MAX_MB };
