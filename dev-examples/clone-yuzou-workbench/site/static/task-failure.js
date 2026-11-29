/* Shared task failure copy. Keep provider and implementation details out of user UI. */
(() => {
  function message(input) {
    const raw = String(input?.message || input || '');
    // 模型繁忙（503/429）后端已翻成大白话并说明等待时间，原样透出，别被兜底吞掉。
    if (/当前使用人数较多|稍等几分钟后重试/.test(raw)) return raw.slice(0,160);
    // 后端这几条写得清楚，但原文夹着「模型」「编号」这类词，翻成纯口语再给用户。
    // 顺序要紧：标题改写会同时带「模型服务暂不可用」和「模型未返回候选标题」，
    // 必须先判更具体的「没想出标题」，否则会被下面较泛的「人多排队」吞掉。
    if (/模型未返回候选标题|没有给出任何候选标题/.test(raw)) return '这次没能想出合适的标题，再点一次就好。';
    if (/模型服务暂不可用|模型服务暂时不可用/.test(raw)) return '用的人有点多，请稍等几分钟后重试。原稿已保留，这次没有扣你的积分。';
    if (/预检查编号无效|预检查已过期|内容不匹配/.test(raw)) return '刚才的检查过期了，请重新检查一下链接，这次没有扣你的积分。';
    if (/服务正在更新|服务这会儿正在更新|等\s*10\s*秒/.test(raw)) return '服务这会儿正在更新，等 10 秒再点一次就好，不是你链接的问题。';
    if (/部分图片/.test(raw)) return /超时|timeout|网络|network/i.test(raw)
      ? '部分图片没有完成，可能是网络不稳定。已生成的图片会保留，请稍后重试失败的图片。'
      : '部分图片没有完成。已生成的图片会保留，请稍后重试失败的图片。';
    if (/超时|timeout|timed out|断开|网络|network|failed to fetch|load failed|http\s*50[234]|网关|等待上限|AbortError|TimeoutError|错误码\s*[45]\d\d|[45]\d\d\s*(错误|冲突|失败)|状态\s*409|409\s*冲突/i.test(raw))
      return '网络不太稳定，请稍后重试。如果任务已提交，请先查看任务进度，避免重复提交。';
    if (/链接抓取失败|正文过短|反爬|粘过来/.test(raw)) return raw.slice(0,160);
    if (/粘贴的内容太长或格式不对|请只复制公众号文章链接/.test(raw)) return '粘贴的内容太长或格式不对，请只复制公众号文章链接（微信里打开文章，点右上角菜单复制链接），不要粘整篇正文';
    if (/保留原人物|取消勾选/.test(raw)) return raw.slice(0,160);
    if (/每次.{0,6}选择|最多选择|复刻功能暂不可用|图片已过期/.test(raw)) return raw.slice(0,120);
    if (/积分不足|积分不够|余额不足/.test(raw)) return '积分不足，请充值后再试。';
    if (/试用.*用完|需要会员|开通会员/.test(raw)) return '免费试用次数已用完，开通会员后可继续使用。';
    if (/登录.*失效|请先登录/.test(raw)) return '登录状态已失效，请重新登录后再试。';
    if (/参考图.*(过期|失效)|凭证.*过期/.test(raw)) return '参考图片已失效，请重新选择图片后再试。';
    if (/文字过长|标签过长|来源说明过长/.test(raw)) return '图片中的文字较多，请缩短文字或拆成多张图片后重试。';
    if (/数据.*(未能完整识别|缺失|不完整)|未提取到完整数据/.test(raw)) return '图片中的部分内容看不清，请换一张清晰图片或补充完整内容后重试。';
    if (/方案检查未通过|配图安排没通过检查|图位数量|文章类型不完整|不好安排配图|没能排出配图|安全交付/.test(raw))
      return '这篇文章文字偏短、缺少具体画面，暂时配不出合适的图。换一篇有具体人物或场景的文章重新拆解，成功率会高很多；也可以点「继续上次拆解」再试一次。这次没有扣你的积分。';
    if (/分页方案已更新/.test(raw)) return '方案已更新，请重新拆解并确认图片数量后再生成。';
    if (/账号已切换/.test(raw)) return '账号已切换，请回到原账号查看任务进度。';
    if (/这是贴图号图文/.test(raw)) return '这是贴图号图文，请使用贴图号内容提取功能。';
    if (/操作较频繁|操作过于频繁|秒后重试|Retry-After/i.test(raw)) return '操作太频繁了，请稍等几秒再试。';
    if (/优化次数已用完|请重新生成一组/.test(raw)) return '这一组图的优化次数已用完，请重新生成一组后再修改。';
    if (/内容太长|文字太长|字数.{0,6}(超过|太多)|String should have at most|string_too_long/i.test(raw)) return '内容太长了，请缩短一些再提交。';
    if (/只支持.{0,12}(PNG|JPG|WebP|图片格式)/i.test(raw)) return raw.slice(0,120);
    if (/请.{0,12}(填写|输入|选择|上传|粘贴|生成|确认|复制|检查|换个说法|重试|重新检查)|^先.{0,12}(填|写|选)|不能为空|至少需要|字数请填|格式不正确/.test(raw) && !/exception|traceback|https?:|\bapi\b|token|json|\bmodel\b|\bgpt-|request.?id|provider|分组|default/i.test(raw)) return raw.slice(0,120);
    return '这次没有完成，请稍后重试。已提交的任务可以先在创作记录查看进度；失败的任务不会扣你的积分。';
  }
  function show(input) {
    try { if (window.top !== window && window.top.TaskFailure) return window.top.TaskFailure.show(input); } catch (_) {}
    let box = document.getElementById('shared-task-failure');
    if (!box) {
      box = document.createElement('dialog'); box.id = 'shared-task-failure';
      box.setAttribute('aria-labelledby', 'shared-task-failure-title');
      box.style.cssText = 'border:0;border-radius:18px;padding:24px;width:min(420px,calc(100vw - 64px));box-shadow:0 18px 70px #163a2b3d;color:#173d30;font-family:system-ui,sans-serif';
      box.innerHTML = '<h2 id="shared-task-failure-title" style="font-size:19px;margin:0 0 12px">遇到一点问题</h2><p style="font-size:15px;line-height:1.7;margin:0 0 22px"></p><button type="button" style="display:block;margin-left:auto;padding:10px 24px;background:#246b4d;color:white;border:0;border-radius:9px;cursor:pointer">知道了</button>';
      box.querySelector('button').onclick = () => box.close(); document.body.appendChild(box);
      box.addEventListener('click', e => {if (e.target === box) box.close();});
    }
    box.querySelector('p').textContent = message(input);
    if (!box.open) box.showModal();
  }
  function shouldShow(input) {
    const raw = String(input?.message || input || '');
    return !/^(请先选择|请选择|请先输入|请先填写|请先上传|没有可复制|先填|先写|先选)/.test(raw) && !/每次.{0,6}选择/.test(raw);
  }
  window.TaskFailure = {message, show, shouldShow};
})();
