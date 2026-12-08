(function (root) {
  'use strict';
  function text(id, value) { var el=document.getElementById(id); if(el)el.textContent=value; }
  function addPasswordChange(client, userId, anchor, isCurrent) {
    var panel = document.createElement('details');
    panel.className = 'email-change';
    panel.id = 'passwordChangePanel';
    panel.innerHTML = '<summary>修改密码</summary>' +
      '<form id="passwordChangeForm">' +
      '<label for="changeCurrentPassword">当前密码</label>' +
      '<input id="changeCurrentPassword" type="password" autocomplete="current-password" required>' +
      '<label for="changeNewPassword">新密码（至少 8 个字符）</label>' +
      '<input id="changeNewPassword" type="password" autocomplete="new-password" minlength="8" required>' +
      '<label for="changeConfirmPassword">确认新密码</label>' +
      '<input id="changeConfirmPassword" type="password" autocomplete="new-password" minlength="8" required>' +
      '<button type="submit">保存新密码</button></form>' +
      '<p class="small" id="passwordChangeStatus" role="status" aria-live="polite"></p>';
    anchor.after(panel);

    var form = panel.querySelector('form');
    var current = form.querySelector('#changeCurrentPassword');
    var next = form.querySelector('#changeNewPassword');
    var confirmation = form.querySelector('#changeConfirmPassword');
    var submit = form.querySelector('button');
    var pending = false;
    function say(message) { text('passwordChangeStatus', message); }
    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (pending || !isCurrent() || !form.reportValidity()) return;
      if (next.value !== confirmation.value) { say('两次新密码不一致。'); return; }
      if (next.value === current.value) { say('请输入与当前密码不同的新密码。'); return; }

      pending = true;
      submit.disabled = true;
      var currentPassword = current.value;
      var newPassword = next.value;
      form.reset();
      [current, next, confirmation].forEach(function (input) { input.disabled = true; });
      say('正在保存新密码…');
      try {
        var verified = await client.auth.getUser();
        if (!isCurrent()) return;
        if (verified.error || verified.data.user?.id !== userId) {
          say('登录状态失效。请重新登录后再试。');
          return;
        }
        var result = await client.auth.updateUser({current_password: currentPassword, password: newPassword});
        if (!isCurrent()) return;
        if (result.error || result.data.user?.id !== userId) {
          var code = result.error?.code;
          if (code === 'reauthentication_needed' || code === 'session_not_found') {
            say('请用当前密码重新登录，然后再修改密码。');
          } else if (code === 'weak_password') {
            say('新密码强度不足，请换一个更长、更难猜的密码。');
          } else if (code === 'invalid_credentials') {
            say('当前密码不正确，请确认后再试。');
          } else {
            say('未能确认密码已更新。请检查当前密码和网络后再试。');
          }
          return;
        }
        say('密码已更新。其他设备下次登录时请使用新密码。');
      } catch (error) {
        if (isCurrent()) say('未能确认密码已更新，请检查网络后再试。');
      } finally {
        pending = false;
        if (isCurrent()) {
          submit.disabled = false;
          [current, next, confirmation].forEach(function (input) { input.disabled = false; });
        }
      }
    });
  }
  async function open(options) {
    var client=null,user=null,controller=null,history=null,refresh=null,changing=false,ready=false,mergingGuest=false,initializing=true,observed=false,observedUser=null;
    var form=document.getElementById('syncLogin'),email=document.getElementById('syncEmail');
    var logout=document.getElementById('syncLogout'),manual=document.getElementById('syncNow');
    var importButton=document.getElementById('importGuest'),importPanel=document.getElementById('guestImportPanel');
    var config=root.GYM_CLOUD,personalOwner=null,blockedAccount=false;
    var personalOwnerKey='gym-personal.sync-owner.v1';
    try{personalOwner=root.localStorage.getItem(personalOwnerKey);}catch(error){}
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(personalOwner||''))personalOwner=null;
    function personalUser(next){
      if(!next){blockedAccount=false;return null;}
      if(personalOwner&&next.id!==personalOwner){blockedAccount=true;return null;}
      blockedAccount=false;
      if(!personalOwner){personalOwner=next.id;try{root.localStorage.setItem(personalOwnerKey,personalOwner);}catch(error){}}
      return next;
    }
    // Keep the existing personal account and its cloud sync; no profile switching.
    if(form&&form.querySelector('label'))form.querySelector('label').textContent='同步账号邮箱';
    if(logout)logout.textContent='退出登录';
    function status(message){text('syncStatus',message);}
    if(form && root.supabase && config && config.url && config.key){
      try {
        client=root.supabase.createClient(config.url,config.key);
        client.auth.onAuthStateChange(function(event,session){
          var next=personalUser(session&&session.user||null);observed=true;observedUser=next;
          if(!initializing){
            if((next&&next.id||null)!==(user&&user.id||null))freeze();
            else if(next&&user){
              user=next;identityText();

            }
          }
        });
        var result=await client.auth.getSession();
        if(result.error)throw result.error;
        user=personalUser(result.data.session&&result.data.session.user||null);
      } catch(error){status('暂时无法连接账号服务，可以先使用游客模式。');}
    }
    if(observed)user=observedUser;initializing=false;
    var emailPaused=!client || config.emailLoginPaused===true;
    var passwordForm=document.getElementById('passwordLogin'),passwordEmail=document.getElementById('passwordEmail');
    var passwordValue=document.getElementById('passwordValue'),passwordSubmit=document.getElementById('passwordSubmit');
    var passwordEnabled=!!client&&config.passwordLoginEnabled===true,signingIn=false;
    if(!root.GymAccountStore)throw Error('Account storage unavailable');
    var store=root.GymAccountStore.create({scope:user?'user:'+user.id:'guest',seedSettings:options.seedSettings});
    function importing(){
      if(!importPanel)return;
      var summary=store.guestSummary();
      importPanel.hidden=!user||!summary.hasData;
      text('guestImportSummary','本机游客记录：'+summary.weights+' 条重量、'+summary.calendar+' 个日历日期、'+summary.checkins+' 项打卡、'+summary.settings+' 项器械设置。导入会保留账号已有的同日训练和设置。');
      importButton.disabled=!ready||changing||mergingGuest;
    }
    function freeze(){
      if(changing)return;changing=true;
      // Keep all pending edits bound to the old, immutable scope before switching.
      if(history)history.flush();if(controller)controller.stop();
      document.documentElement.classList.add('account-switching');
      document.querySelectorAll('input,button,select').forEach(function(el){el.disabled=true;});
      text('accountMode','正在更新登录状态…');
      root.location.reload();
    }
    text('accountMode',user?'已登录 · 我的同步账号':'游客模式 · 仅保存在这台设备');
    function identityText(){
      text('accountName',user?(user.email||'我的账号'):'无需注册，直接开始训练');
      text('syncAccount',user?'当前账号：'+(user.email||'已登录'):'游客记录不会自动上传；登录后可自行选择导入。');

    }
    identityText();
    if(form)form.hidden=!!user||emailPaused;
    if(passwordForm)passwordForm.hidden=!!user||!passwordEnabled;
    text('accountOptionsLabel',user?'账号设置 / 同步':passwordEnabled?'邮箱＋密码登录 / 账号同步':emailPaused?'账号与同步 · 邮箱登录暂缓':'邮箱登录 / 账号同步');
    text('emailPausedNote',passwordEnabled?'使用已创建的邮箱和密码登录，无需接收邮件。游客记录仅在你选择导入后合并。':emailPaused?'邮箱登录暂缓配置。你可以直接训练，记录会自动保存在当前浏览器。':'登录后可在手机和电脑之间同步；游客记录需要手动选择导入。');
    if(passwordForm&&passwordEnabled&&!user){
      passwordEmail.disabled=false;passwordValue.disabled=false;passwordSubmit.disabled=false;
      passwordForm.addEventListener('submit',async function(event){
        event.preventDefault();
        if(changing||signingIn||!passwordForm.reportValidity())return;
        signingIn=true;passwordSubmit.disabled=true;passwordEmail.disabled=true;passwordValue.disabled=true;
        status('正在登录…');
        try{
          if(history)history.flush();
          var response=await client.auth.signInWithPassword({email:passwordEmail.value.trim(),password:passwordValue.value});
          if(response.error||!response.data||!response.data.session||!response.data.user)throw Error('Login unavailable');
          // Auth events normally freeze/reload first; keep a fallback for the same result.
          if(!changing)freeze();
        }catch(error){
          if(!changing)status('登录未成功。请检查邮箱和密码；账号被停用或网络不可用时也无法登录。游客记录仍保留。');
        }finally{
          passwordValue.value='';signingIn=false;
          if(!changing){passwordSubmit.disabled=false;passwordEmail.disabled=false;passwordValue.disabled=false;}
        }
      });
    }
    if(logout)logout.hidden=!user&&!blockedAccount;
    if(manual)manual.disabled=!user;
    var emailChangePanel = document.getElementById('emailChangePanel');
    if (emailChangePanel) emailChangePanel.remove();
    if (user && client) {
      var passwordOwnerId = user.id;
      addPasswordChange(client, passwordOwnerId, document.getElementById('syncStatus'), function () {
        return !changing && user?.id === passwordOwnerId;
      });
    }
    var guest=document.getElementById('guestContinue');
    if(guest){guest.hidden=!!user;guest.disabled=false;guest.addEventListener('click',function(){text('accountMode','游客模式 · 已启用');var panel=document.getElementById('cyclePanel');if(panel)panel.open=true;document.getElementById('cycle').scrollIntoView({behavior:'smooth',block:'start'});});}
    if(client && form && !emailPaused){
      email.disabled=false;document.getElementById('syncSend').disabled=false;
      form.addEventListener('submit',async function(event){
        event.preventDefault();if(!form.reportValidity())return;
        var send=document.getElementById('syncSend');send.disabled=true;status('正在发送登录邮件…');
        try {
          var response=await client.auth.signInWithOtp({email:email.value.trim(),options:{shouldCreateUser:false,emailRedirectTo:root.location.origin+root.location.pathname}});
          if(response.error)throw response.error;
          status('登录链接已发送，请在邮箱中打开。手机和电脑都使用原来的同一个同步账号；本机记录需要手动选择导入。');
        } catch(error){status('登录邮件暂时无法发送。请稍后重试；若是新邮箱，需要先完成网站的发信服务配置。游客记录已保留。');}
        send.disabled=false;
      });
    }
    if(logout)logout.addEventListener('click',async function(){
      if(changing)return;if(history)history.flush();if(controller)controller.stop();logout.disabled=true;
      try {var response=await client.auth.signOut({scope:'local'});if(response.error)throw response.error;freeze();}
      catch(error){logout.disabled=false;status('退出暂未成功，请重试。当前记录仍属于原账号。');if(controller){controller=makeSync();controller.sync();}}
    });
    if(importButton)importButton.addEventListener('click',async function(){
      if(!user||!ready||changing||mergingGuest||!controller)return;
      history.flush();mergingGuest=true;importButton.disabled=true;
      var disabled=[];
      document.querySelectorAll('.load,.done,[data-setting],#cyclePanel input,#cyclePanel button,#cyclePanel select,#importHistory,#importWorkout,#applyWorkoutImport').forEach(function(el){if(!el.disabled){disabled.push(el);el.disabled=true;}});
      try{
        var imported=await controller.importGuest(store.guestSnapshot());
        // The server preserves existing keys atomically, even if another device
        // saved a date/setting between our initial pull and this import request.
        if(imported&&!changing)freeze();
      }catch(error){status('游客记录暂时无法导入，原记录已保留；请先导出备份再重试。');}
      finally{mergingGuest=false;if(!changing){disabled.forEach(function(el){el.disabled=false;});importing();}}
    });
    function makeSync(){
      if(!user||!client||!root.GymAccountSync)return null;
      return root.GymAccountSync.create({client:client,user:user,store:store,history:history,onStatus:function(message){
        status(message);if(message.indexOf('已同步')===0){ready=true;importing();}
      },onState:function(keys){if(refresh)refresh(keys);}});
    }
    importing();
    return {store:store,user:user,isCurrent:function(){return !changing;},attach:function(api){
      if(changing)return;
      history=api.history;refresh=api.refresh;controller=makeSync();
      if(manual)manual.addEventListener('click',function(){if(controller)controller.sync();});
      if(controller)controller.sync();
      else status(blockedAccount?'请使用原来的同步账号。此浏览器不支持切换到其他账号；原来的记录已保留，其他账号不会开始同步。':user?'账号同步组件暂未加载；当前账号的记录先保存在本机。':'正在使用游客模式，重量、日历、打卡和设置仅保存在当前浏览器。');
      importing();
    }};
  }
  root.GymAccounts={open:open};
})(window);
