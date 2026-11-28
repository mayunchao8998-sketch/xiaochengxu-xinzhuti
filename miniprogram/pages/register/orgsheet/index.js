// 问092-7 R10：所属单位半屏。宿主（我的页、账号资料页）只管 show / me / pending / lite，选单位与提交都在这里。
// 单位清单取 utils/orgunits.js 的 REG_UNITS（注册页那份），去掉只能报错的 WUMAO_UNIT（内部岗选它提交必被 ORG_MSG 拦）；
// 提交走 submitFlow('applyOrgProfile')，参数、校验、已提交话术逐句同账号资料页补全表单（pages/register/index.js saveProfile 的 orgMode 分支）。
const { REG_UNITS, WUMAO_UNIT, ORG_MSG } = require('../../../utils/orgunits.js');
const { submitFlow } = require('../../../utils/submitFlow.js');
const AP = require('../../../utils/api.js');
const alert = (t, e, o) => (e && e.verify && AP.verifyModal) ? AP.verifyModal(e.actName) : AP.alert(t, e, o);

const UNITS = REG_UNITS.filter(function (u) { return u !== WUMAO_UNIT; });
function initial(me) { const u = String((me && me.orgUnit) || ''); return UNITS.indexOf(u) >= 0 ? u : ''; }

Component({
  properties: {
    show: { type: Boolean, value: false },
    lite: { type: Boolean, value: false },
    me: { type: Object, value: null },
    pending: { type: Boolean, value: false }   // 已有资料申请在等批：按钮置灰，点了说一句
  },
  data: { units: UNITS, sel: '', dirty: false, canSubmit: false, saving: false },
  observers: {
    show(v) { if (v) this._reset(); },
    'sel, pending, saving'(sel, pending, saving) {
      const init = initial(this.data.me);
      this.setData({ dirty: !!sel && sel !== init, canSubmit: !!sel && !pending && !saving });
    }
  },
  methods: {
    _reset() { this.setData({ sel: initial(this.data.me), saving: false }); },
    pick(e) { this.setData({ sel: e.currentTarget.dataset.u }); },
    onClose() { this.triggerEvent('close'); },
    submit() {
      const d = this.data, me = d.me || {};
      if (d.saving) return;
      if (UNITS.indexOf(d.sel) < 0) { wx.showToast({ title: ORG_MSG, icon: 'none' }); return; }
      if (!me.needsOrgProfile && d.sel === String(me.orgUnit || '')) { wx.showToast({ title: '所属单位没有改动', icon: 'none' }); return; }
      if (d.pending) { wx.showToast({ title: '已有申请在审批中', icon: 'none' }); return; }
      this.setData({ saving: true });
      submitFlow('applyOrgProfile', { company: String(me.company || '').trim(), orgUnit: d.sel }).then(r => {
        this.setData({ saving: false });
        this.triggerEvent('done', { id: (r && r.id) || '' });
        if (me.orgProfileBlocked) {
          AP.modal({ title: '已提交审批', content: '资料审批通过后才能继续使用小程序。', showCancel: false, confirmText: '知道了' });
        } else {
          AP.modal({ title: '已提交', content: '等领导批。审批期间照常使用。', showCancel: false, confirmText: '知道了' });
        }
        this.triggerEvent('close');
      }).catch(err => { this.setData({ saving: false }); alert('提交失败', err, { form: true }); });
    }
  }
});
