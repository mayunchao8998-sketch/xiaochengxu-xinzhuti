// 山晋智能体建议·页顶入口行（10-04 待办 T07，22 §4）：一行玻璃，✦＋名称＋范围小字＋右「N 待…」琥珀胶囊＋›。
// 只在后端认出的岗位等于 for 时出现（运维预览别的岗位不出）；关着不出；读不到只收起数字，不出 0 也不出「暂无」。
const C = require('../../utils/aiTradeCount.js');
const { aiKey } = require('../../utils/draft.js');
Component({
  properties: { for: { type: String, value: '' }, sheet: { type: Boolean, value: false }, plain: { type: Boolean, value: false } },   // 问173：plain＝无底无圆角，作欢迎态推荐问列表第 5 行   // sheet：点一下不跳问 AI，抛 open 给宿主（问141-08 审批页弹每日简报）
  data: { show: false, cap: '', scope: '', lite: false },
  lifetimes: {
    attached: function () {
      this.setData({ lite: require('../../utils/lite.js').lite() });
      this.refresh();
    },
    detached: function () { this._seq = (this._seq || 0) + 1; }
  },
  pageLifetimes: { show: function () { this.refresh(); } },
  methods: {
    forOk: function (role) { return String(this.properties.for || '').split(',').indexOf(String(role)) >= 0; },   // 问563：for 可写「boss,admin」——运维后端岗位是 admin，原先只认 boss 把运维挡在外面
    refresh: function () {
      const self = this, seq = (this._seq = (this._seq || 0) + 1);
      const key = aiKey();   // 10-10 Pc2路 P044②：胶囊 mineCount(true)＝不分类型，数服务端下发给本人的全部待办
      if (this._identity !== undefined && this._identity !== key) this.setData({ show: false, cap: '', scope: '' });
      this._identity = key;
      // 10-04 审核裁定：本地岗位读存储原值——getRole 在没存时默认回 keeper（role.js 冻结），拿它比 for 会让库管槽误开；空＝按关着
      let me = ''; try { me = wx.getStorageSync('user_role') || ''; } catch (e) { /* 取不到按空 */ }
      if (this._me !== undefined && this._me !== me) this.setData({ cap: '', show: false });   // 10-04 审核裁定：换身份立刻清掉旧的数字和入口，不等新请求回来
      this._me = me;
      return C.mineCount(true).then(function (r) {
        if (seq !== self._seq) return;
        if (key !== aiKey()) { self.setData({ show: false, cap: '', scope: '' }); return; }
        if (r.state === 'off' || (r.role && !self.forOk(r.role))) { self.setData({ show: false, cap: '' }); return; }
        if (r.state === 'fail') {   // 读不到：只有本地岗位＝for 才留入口，数字收起（审核裁定：宿主岗位不符不出）
          if (!self.forOk(me)) { self.setData({ show: false, cap: '' }); return; }
          self.setData({ show: true, cap: '', scope: r.scopeLabel || '' }); return;   // 10-10 P044①：范围只用服务端给的，不写死
        }
        self.setData({ show: true, scope: r.scopeLabel || '', cap: r.n > 0 ? r.n + ' ' + r.label : '' });
      });
    },
    tap: function () { if (this.properties.sheet) { this.triggerEvent('open'); return; } require('../../utils/aiTradeNav.js').openList(); }
  }
});
