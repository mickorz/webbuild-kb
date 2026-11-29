/* 邀请好友领积分 V1 —— 真实数据渲染。所有数字来自服务端内嵌 JSON 或只读 API，
   本文件不含任何演示假数据，也不根据人数自行判断“已到账”。 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  // 邀请码不含敏感信息；脱昵与状态由服务端给定，前端只展示。
  var data = null;
  try { data = JSON.parse($('growth-data').textContent); } catch (e) { data = null; }

  function bjTime(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(0, 16).replace('T', ' ');
    var b = new Date(d.getTime() + 8 * 3600 * 1000);
    var p = function (n) { return n < 10 ? '0' + n : '' + n; };
    return b.getUTCFullYear() + '-' + p(b.getUTCMonth() + 1) + '-' + p(b.getUTCDate()) +
      ' ' + p(b.getUTCHours()) + ':' + p(b.getUTCMinutes());
  }

  var STATUS_LABEL = { paid: '已充值', registered: '已注册', review: '审核中' };
  var STATUS_CLASS = { paid: 'status-paid', registered: 'status-registered', review: 'status-review' };

  function renderRecords(records) {
    var body = $('record-body');
    var rows = (records || []).map(function (r) {
      var initial = (r.nickname || '好友').slice(0, 1);
      var cls = STATUS_CLASS[r.state] || 'status-registered';
      var label = STATUS_LABEL[r.state] || '已注册';
      return '<tr><td><div class="person"><span class="person-initial">' + esc(initial) +
        '</span><span class="name">' + esc(r.nickname) + '</span></div></td><td>' + esc(bjTime(r.registered_at)) +
        '</td><td><span class="status ' + cls + '">' + label + '</span></td></tr>';
    }).join('');
    body.innerHTML = rows;
    var empty = !records || records.length === 0;
    body.closest('.table-scroll').hidden = empty;
    $('records-footer').hidden = empty;
    $('empty-state').hidden = !empty;
    $('record-count').textContent = '共 ' + ((data && data.pagination && data.total) || (records || []).length) + ' 位好友';
  }

  function render(view) {
    var sum = view.summary || {};
    var camp = view.campaign || {};
    var targetInvite = camp.bonus_invite_threshold || 5;
    var targetPaid = camp.bonus_paid_threshold || 1;
    var valid = sum.valid_invite_count || 0;
    var paid = sum.recharged_friend_count || 0;
    var earned = sum.activity_earned_points || 0;

    $('invited-count').textContent = valid;
    $('paid-count').textContent = paid;
    $('points-count').textContent = earned;
    $('goal-invite-current').textContent = valid;
    $('goal-paid-current').textContent = paid;
    $('invite-track').setAttribute('aria-valuemax', String(targetInvite));
    $('invite-track').setAttribute('aria-valuenow', String(Math.min(targetInvite, valid)));
    $('invite-track-fill').style.width = (Math.min(targetInvite, valid) / targetInvite * 100) + '%';
    $('paid-track').setAttribute('aria-valuemax', String(targetPaid));
    $('paid-track').setAttribute('aria-valuenow', String(Math.min(targetPaid, paid)));
    $('paid-track-fill').style.width = (Math.min(targetPaid, paid) / targetPaid * 100) + '%';
    $('goal-invite-hint').textContent = valid >= targetInvite ? '邀请人数目标已完成' :
      ('再邀请 ' + (targetInvite - valid) + ' 位有效好友即可达标');
    $('goal-paid-hint').textContent = paid >= targetPaid ? '首充人数目标已完成' : '还差 1 位好友完成首次充值';

    var state = sum.campaign_bonus_state || 'locked';
    var pill = $('milestone-state');
    var copy = $('progress-copy');
    pill.className = 'pill';
    if (state === 'settled') {
      pill.classList.add('pill-success'); pill.innerHTML = '已解锁 <span aria-hidden="true">✓</span>';
      copy.textContent = '两个目标均已达成，额外 50 积分已到账。';
    } else if (state === 'review') {
      pill.classList.add('pill-review'); pill.textContent = '部分邀请审核中';
      copy.textContent = '有好友的邀请奖励等待审核，通过后按实际资格结算。';
    } else if (state === 'ended') {
      pill.classList.add('pill-muted'); pill.textContent = '活动已结束';
      copy.textContent = '本期活动已结束，历史数据保留。';
    } else if (state === 'pending' && valid >= targetInvite) {
      pill.classList.add('pill-waiting'); pill.textContent = '待解锁';
      copy.textContent = '邀请人数已达标，只差 1 位好友首次充值即可额外获得 50 积分。';
    } else {
      pill.classList.add('pill-waiting'); pill.textContent = '待解锁';
      copy.textContent = '还差 ' + (targetInvite - valid) + ' 位好友注册，就能解锁 5 人邀请任务。';
    }

    var tag = $('campaign-state');
    if (state === 'ended' || (camp.status && camp.status !== 'active')) {
      tag.innerHTML = '<span class="tag-dot"></span> 本期活动已结束';
      tag.style.background = '#eff1ee'; tag.style.color = '#728273';
    } else {
      tag.innerHTML = '<span class="tag-dot"></span> 限时活动进行中';
    }

    renderRecords(view.invitee_records || []);
    data = view;
  }

  // 顶部标题区文案与阈值取自服务端规则，避免与配置漂移。
  if (data && data.campaign) {
    var c = data.campaign;
    var signup = c.signup_points || 10, bonus = c.bonus_points || 50;
    var hero = document.querySelector('.hero-card h2');
    if (hero) hero.innerHTML = '每邀请 <strong>1 人</strong><br/>就送 <em>' + signup + ' 积分</em>';
    var heroP = document.querySelector('.hero-card p');
    if (heroP) heroP.innerHTML = '满 ' + (c.bonus_invite_threshold || 5) + ' 人，且其中 1 位好友首次充值<br class="desktop-break"/>额外再送 <b>' + bonus + ' 积分</b>，超过 ' + (c.bonus_invite_threshold || 5) + ' 人继续送。';
    document.querySelector('.progress-panel .section-title-row h2').textContent = '再进一步，解锁额外 ' + bonus + ' 积分';
  }

  if (data) render(data);
  else {
    $('copy-status').textContent = '数据加载失败，请刷新页面重试';
  }

  // 复制链接：服务端给出的真实 invite_url。失败时给出可手动选择的纯文本链接。
  var inviteUrl = (data && data.summary && data.summary.invite_url) || '';
  $('copy-invite').addEventListener('click', async function () {
    var status = $('copy-status');
    if (!inviteUrl) { status.textContent = '邀请链接暂不可用，请刷新重试'; return; }
    var ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(inviteUrl); ok = true;
      }
    } catch (e) { ok = false; }
    if (!ok) {
      var ta = document.createElement('textarea');
      ta.value = inviteUrl; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
    }
    status.textContent = ok ? '已复制邀请链接，快分享给好友吧' : ('请手动复制：' + inviteUrl);
  });

  // 刷新重试：重新拉取只读接口，失败时给出可感知状态，绝不静默显示成 0 人。
  var refresh = $('growth-refresh');
  if (refresh) refresh.addEventListener('click', async function () {
    refresh.disabled = true; refresh.textContent = '刷新中…';
    try {
      var res = await fetch('/api/referral-growth/summary', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var view = await res.json();
      if (view.status !== 'success' && !view.summary) throw new Error('bad payload');
      render(view); inviteUrl = view.summary.invite_url || '';
      $('copy-status').textContent = '数据已更新';
    } catch (e) {
      $('copy-status').textContent = '刷新失败，请稍后重试';
    } finally { refresh.disabled = false; refresh.textContent = '刷新'; }
  });
})();
