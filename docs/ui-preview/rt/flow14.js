module.exports = {
  title: '审核会看的三页 · browse / welcome / agreement',
  intro: '<div class="x-intro"><h1>微信审核会看的三页</h1><p>browse 是未登录落地页，welcome 是开屏，agreement 是协议。这三页出问题是审核驳回，不是体验问题。</p></div>',
  rows: [
    ['welcome 开屏', '正常 / 断网', 'x', [
      ['welcome#ok', '正常（2.8 秒后跳走）'],
      ['welcome#err', '断网：判不出身份'],
    ]],
    ['browse 未登录落地页', '正常 / 印章图挂了', 'x', [
      ['browse#ok', '正常'],
      ['browse#noimg', '印章图加载失败'],
    ]],
  ],
  x: { todo: 0,
    'welcome#ok':  { nav: '', data: { gx:0, gy:0, go:false, netErr:false } },
    'welcome#err': { nav: '', data: { gx:0, gy:0, go:false, netErr:true } },
    'browse#ok':   { nav: '山晋国贸', data: { gx:0, gy:0 } },
    'browse#noimg':{ nav: '山晋国贸', data: { gx:0, gy:0 }, extra: '<style>.x-row .x-phone:last-child .seal{visibility:hidden}</style>' },
  }
};
