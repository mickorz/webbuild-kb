/* /pricing V4.1: production payments, the V4.1 design is presentation-only. */
(function(){
  'use strict';
  const root=document.querySelector('.page');
  if(!root)return;
  const packs=[...root.querySelectorAll('.pack[data-pack]')];
  if(!packs.length)return;
  const byId=id=>document.getElementById(id);
  const wallet=root.querySelector('[data-wallet-balance]');
  const payButtons=[byId('desktop-pay'),byId('mobile-pay-button')].filter(Boolean);
  const fmt=n=>Number(n).toLocaleString('zh-CN');
  let selected=root.getAttribute('data-default-pack')||'pro';
  let busy=false;
  let balance=null;
  const status=document.createElement('div');
  status.className='payment-status';status.hidden=true;
  status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const checkout=root.querySelector('.checkout');if(checkout)checkout.appendChild(status);
  const mobileStatus=status.cloneNode(false);
  const mobileBar=document.querySelector('.mobile-pay');if(mobileBar)mobileBar.appendChild(mobileStatus);
  function current(){return packs.find(p=>p.dataset.pack===selected)||packs[0];}
  function render(){
    const p=current();if(!p)return;
    const member=p.dataset.group==='card';
    const num=Number(p.dataset.credits)||0,price=p.dataset.price,days=Number(p.dataset.days)||0;
    packs.forEach(x=>{const yes=x===p;x.classList.toggle('is-selected',yes);x.setAttribute('aria-pressed',String(yes));});
    byId('sum-name').textContent=p.dataset.name;
    byId('sum-credits').textContent=fmt(num)+' 积分';
    byId('sum-credit-label').textContent=member?'购卡赠送积分':'本次到账积分';
    byId('sum-perk').hidden=!member;
    byId('sum-benefit').textContent=member?'5 项会员权益 · '+days+' 天':'单买积分 · 不含会员权益';
    ['sum-price','button-price','mobile-price'].forEach(id=>byId(id).textContent=price);
    byId('mobile-pack').textContent=p.dataset.name+' · '+(member?'赠送 ':'到账 ')+fmt(num)+' 积分';
    const sub=byId('mobile-sub');if(sub)sub.textContent=member?'一键起号免费 · 权益期内不限次':'付款后立即到账 · 不自动续费';
    payButtons.forEach(btn=>{btn.disabled=busy;});
    const payLabel=byId('desktop-pay');if(payLabel)payLabel.setAttribute('aria-label',busy?'正在打开支付宝':'支付宝支付 ¥'+price);
  }
  function say(message,error){
    [status,mobileStatus].forEach(el=>{el.hidden=false;el.className='payment-status'+(error?' is-error':'');el.textContent=message;});
  }
  function reset(){[status,mobileStatus].forEach(el=>{el.hidden=true;el.textContent='';});}
  async function pay(){
    if(busy)return;
    const p=current();if(!p)return;
    busy=true;render();say('正在创建支付宝订单…',false);
    let submitted=false;
    try{
      const url=p.dataset.group==='card'?'/api/viral-insights/orders':'/api/pay/alipay/orders';
      const response=await fetch(url,{method:'POST',credentials:'same-origin',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({package_id:p.dataset.pack})});
      if(response.status===401){location.href='/?register=1';return;}
      const data=await response.json().catch(()=>null);
      if(!response.ok||!data||!data.form_html){
        let detail=data&&data.detail;
        if(detail&&typeof detail==='object')detail=detail.message||detail.reason||'';
        say(typeof detail==='string'&&detail?detail:'未能打开支付宝，请先核对订单状态后重试。',true);
        return;
      }
      const holder=document.createElement('div');holder.hidden=true;holder.innerHTML=data.form_html;
      const form=holder.querySelector('form');
      if(!form){say('支付表单无效，请刷新页面后重试。',true);return;}
      document.body.appendChild(holder);form.submit();submitted=true;
    }catch(err){say('网络异常，若已经提交过订单，请先核对支付状态再重试。',true);}
    finally{if(!submitted)busy=false;render();}
  }
  packs.forEach(p=>p.addEventListener('click',()=>{if(busy)return;selected=p.dataset.pack;reset();render();}));
  payButtons.forEach(b=>b.addEventListener('click',pay));
  render();
  fetch('/api/wallet',{credentials:'same-origin',cache:'no-store'}).then(r=>{
    if(r.status===401){if(wallet){wallet.textContent='登录查看';}return null;}
    return r.ok?r.json():null;
  }).then(d=>{if(d&&d.wallet&&Number.isFinite(Number(d.wallet.balance))&&wallet){
    balance=Number(d.wallet.balance);wallet.textContent=fmt(balance);
  }}).catch(()=>{if(wallet)wallet.textContent='暂不可用';});
})();
