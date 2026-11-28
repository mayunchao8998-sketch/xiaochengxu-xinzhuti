// 2026-10-19 问088 L409 合同附件：对照公司模板标出偏离项（付款条款、违约责任、验收期限），只标不改合同。
const { call } = require('../../../utils/api.js');

Page({
  data: { lite: false, loaded: false, error: '', c: null },
  onLoad(q) {
    this.setData({ lite: require('../../../utils/lite.js').lite() });
    call('qContractCheck', { id: q.id || '' }).then(d => this.setData({ loaded: true, c: (d && d.contract) || null }))
      .catch(err => this.setData({ loaded: true, error: String((err && err.message) || '没加载出来，请稍后再试').slice(0, 60) }));
  }
});
