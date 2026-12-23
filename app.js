
(function () {
  'use strict';
  var days=['mon','wed','fri'],key='gym.view.training.v1',active='mon';
  var sections=days.map(function(id){return document.getElementById(id);});
  if(sections.some(function(section){return !section;}))return;
  function fromHash(hash){var match=/^#(mon|wed|fri)(?:-|$)/.exec(hash);return match&&match[1];}
  function show(id){
    if(days.indexOf(id)<0)return;
    active=id;
    sections.forEach(function(section){section.hidden=section.id!==id;});
    document.querySelectorAll('.quicknav > a').forEach(function(link){
      if(link.hash==='#'+id)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
    });
    try{localStorage.setItem(key,id);}catch(error){}
  }
  let follow = !location.hash;
  function stopFollowing(){follow=false;}
  ['pointerdown','keydown','hashchange','popstate'].forEach(type=>window.addEventListener(type,stopFollowing,{once:true,capture:true}));
  document.addEventListener('gym-plan',e=>{
    if(follow&&!location.hash){show(e.detail);rememberEntry();}
  });
  var extras = ['posture', 'diet', 'history'];
  var menu = document.querySelector('.extras-menu');
  function reveal(hash){
    var id=fromHash(hash);if(id)show(id);
    var target = document.getElementById(hash.slice(1));
    extras.forEach(function(id){
      var panel = document.getElementById(id);
      panel.hidden = !panel.contains(target);
    });
    if(hash==='#sync')document.getElementById('sync').open=true;
  }
  var saved=null;try{saved=localStorage.getItem(key);}catch(error){}
  function entryDay(){return history.state&&days.indexOf(history.state.gymTrainingView)>=0?history.state.gymTrainingView:null;}
  function rememberEntry(){try{history.replaceState(Object.assign({},history.state,{gymTrainingView:active}),'');}catch(error){}}
  function navigate(){show(fromHash(location.hash)||entryDay()||active);reveal(location.hash);rememberEntry();}
  show(fromHash(location.hash)||entryDay()||(days.indexOf(saved)>=0?saved:'mon'));
  reveal(location.hash);
  rememberEntry();
  document.addEventListener('click',function(event){
    if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    var link=event.target.closest('a[href]');
    if(link&&link.target!=='_blank'&&link.origin===location.origin&&link.pathname===location.pathname){reveal(link.hash);if(menu && menu.contains(link))menu.open=false;if(link.hash===location.hash)rememberEntry();}
  });
  window.addEventListener('hashchange',navigate);
  window.addEventListener('popstate',navigate);
})();

(async function () {
  'use strict';
  var fields={row:['fore_aft','height'],chest:['seat','adjustment'],triceps:['seat'],abs:['height'],glute:['position'],legpress:['position'],legcurl:['roller','start'],abductor:['position']};
  var seedSettings={},settingInputs=[];
  document.querySelectorAll('[data-machine-profile]').forEach(function(profile,index){
    var machine=profile.dataset.machineProfile,box=profile.querySelector('.fixed-settings');
    if(!box)return;
    var editor=document.createElement('details');editor.className='setting-editor';
    var summary=document.createElement('summary');summary.textContent='修改我的设置';editor.appendChild(summary);
    box.querySelectorAll('dl>div').forEach(function(row,position){
      if(!fields[machine]||!fields[machine][position])return;
      var key=machine+'.'+fields[machine][position],dd=row.querySelector('dd'),value=dd.textContent.trim();
      if(value!=='待记录')seedSettings['gym-compatible.setting.'+key]=value;
      dd.dataset.settingValue=key;
      var label=document.createElement('label'),input=document.createElement('input');
      label.textContent=row.querySelector('dt').textContent;input.type='text';input.maxLength=80;input.placeholder='待记录';input.autocomplete='off';input.dataset.setting=key;
      input.id='setting-'+index+'-'+position;label.htmlFor=input.id;label.appendChild(input);editor.appendChild(label);settingInputs.push(input);
    });box.appendChild(editor);
  });
  var account=await window.GymAccounts.open({seedSettings:seedSettings}),accountStore=account.store;
  if(!account.isCurrent())return;

    function initWeightHistory(read, write, loads, localDay) {
    var names = {pulldown:'高位下拉',row:'坐姿划船',chest:'坐姿胸推',triceps:'三头肌训练机',abs:'腹肌训练机',legpress:'腿举机',glute:'臀部训练机',legcurl:'卧姿腿弯举',abductor:'髋外展机'};
    var historyKey = 'gym-compatible.history.v1';
    var pendingKey = 'gym-compatible.pending.v1';
    var raw = read(historyKey), entries = [], locked = false, timers = {}, pending = {};
    var message = document.getElementById('historyStatus');
    var filter = document.getElementById('historyFilter');
    var rows = document.getElementById('historyRows');
    function valid(entry) {
      if (!entry || !Object.prototype.hasOwnProperty.call(names,entry.exercise) || typeof entry.id !== 'string' || entry.id.length>120) return false;
      if (typeof entry.kg !== 'number' || !Number.isFinite(entry.kg) || entry.kg<0 || entry.kg>9999) return false;
      if (typeof entry.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) return false;
      var date = new Date(entry.date+'T00:00:00Z');
      return !isNaN(date) && date.toISOString().slice(0,10)===entry.date && typeof entry.at==='string' && !isNaN(Date.parse(entry.at)) && typeof entry.time==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(entry.time);
    }
    try {
      if (raw) { entries = JSON.parse(raw); if (!Array.isArray(entries) || !entries.every(valid)) throw new Error('Invalid history'); }
    } catch(error) { entries=[]; locked=true; }
    function render() {
      rows.replaceChildren();
      var shown = entries.slice().reverse().filter(function(e){return !filter.value || e.exercise===filter.value;}).slice().sort(function(a,b){return Date.parse(b.at)-Date.parse(a.at);});
      drawProgress(filter.value,shown);
      // Render the recent 100 entries; exports always include the complete history.
      shown.slice(0,100).forEach(function(entry){
        var row = document.createElement('tr');
        [entry.date+' '+(entry.id.indexOf('date-only:')===0?'时间未记录':entry.time),names[entry.exercise],entry.kg+' kg'].forEach(function(value){var cell=document.createElement('td');cell.textContent=value;row.appendChild(cell);});
        rows.appendChild(row);
      });
      document.getElementById('historyEmpty').hidden=shown.length>0;
      message.textContent=locked ? '历史数据暂时无法读取，已保留原数据。请先导出备份；导入有效备份可恢复记录功能。' : '共 '+entries.length+' 条记录'+(shown.length>100?'；当前显示最近 100 条，完整历史可导出。':'。');
      for(var i=0;i<loads.length;i++) {
        var field=loads[i], key=field.getAttribute('data-key');
        var latest=entries.filter(function(e){return e.exercise===key;}).reverse().sort(function(a,b){return Date.parse(b.at)-Date.parse(a.at);})[0];
        var hint=field.closest('.finish-row').querySelector('.weight-saved');
        document.querySelectorAll('[data-last-weight="'+key+'"]').forEach(function(el){el.textContent=latest?latest.kg+' kg':'待记录';});
        document.querySelectorAll('[data-last-date="'+key+'"]').forEach(function(el){el.textContent=latest?latest.date:'待记录';});
        hint.textContent=latest ? '最近记录：'+latest.date+' '+(latest.id.indexOf('date-only:')===0?'时间未记录':latest.time)+' · '+latest.kg+' kg' : '填写后自动保存日期和重量';
      }
    }
    Object.keys(names).forEach(function(key){var option=document.createElement('option');option.value=key;option.textContent=names[key];filter.appendChild(option);});
    filter.disabled=false;filter.addEventListener('change',render);
    for(var i=0;i<loads.length;i++) {
      var hint=document.createElement('p');hint.className='weight-saved';loads[i].closest('.finish-row').appendChild(hint);
    }
    function storePending(){write(pendingKey,JSON.stringify(pending));}
    var listeners=[];
    function notify(){listeners.forEach(function(fn){fn();});}
    function refreshWeights(changed){
      changed.forEach(function(key){
        var latest=entries.filter(function(e){return e.exercise===key;}).reverse().sort(function(a,b){return Date.parse(b.at)-Date.parse(a.at);})[0];
        if(latest){write('gym-compatible.load.'+key,String(latest.kg));for(var i=0;i<loads.length;i++)if(loads[i].getAttribute('data-key')===key && document.activeElement!==loads[i])loads[i].value=latest.kg;}
      });
    }
    function commit(key) {
      window.clearTimeout(timers[key]);
      var entry=pending[key]; if(!entry) return;
      if(locked) return;
      if (!entries.some(e=>e.exercise===key && e.date===entry.date && e.kg===entry.kg)) {
        entries.push(entry);write(historyKey,JSON.stringify(entries));
      }
      delete pending[key];storePending();render();notify();
    }
    function flush(){Object.keys(pending).forEach(commit);}
    try { var saved=JSON.parse(read(pendingKey)||'{}');Object.keys(saved).forEach(function(key){if(valid(saved[key]) && saved[key].exercise===key) pending[key]=saved[key];});flush(); } catch(error) { /* A malformed draft cannot disable existing history. */ }
    function queue(field) {
      var key=field.getAttribute('data-key');window.clearTimeout(timers[key]);
      if(!field.validity.valid || field.value===''){delete pending[key];storePending();return;}
      var now=new Date();
      pending[key]={id:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10),exercise:key,kg:Number(field.value),date:localDay(),time:('0'+now.getHours()).slice(-2)+':'+('0'+now.getMinutes()).slice(-2),at:now.toISOString()};
      // Persist the draft immediately so closing or reloading before debounce cannot lose it.
      storePending();timers[key]=window.setTimeout(function(){commit(key);},1000);
    }
    for(var j=0;j<loads.length;j++){
      loads[j].addEventListener('input',function(){queue(this);});
      loads[j].addEventListener('blur',function(){commit(this.getAttribute('data-key'));});
    }
    window.addEventListener('pagehide',flush);
    document.addEventListener('visibilitychange',function(){if(document.hidden)flush();});
    function download(content,type,extension){
      var url=URL.createObjectURL(new Blob([content],{type:type}));var link=document.createElement('a');link.href=url;link.download='浅草训练记录-'+localDay()+extension;document.body.appendChild(link);link.click();link.remove();window.setTimeout(function(){URL.revokeObjectURL(url);},30000);
    }
    var exportButton=document.getElementById('exportHistory');exportButton.disabled=false;
    exportButton.addEventListener('click',function(){
      flush();var latest={};Object.keys(names).forEach(function(key){var value=read('gym-compatible.load.'+key);if(value!==null)latest[key]=value;});
      download(JSON.stringify({app:'asakusa-fitness',version:1,exportedAt:new Date().toISOString(),entries:entries,sets:setRecords(),latest:latest,unreadableHistory:locked?raw:null},null,2),'application/json;charset=utf-8','.json');
    });
    var csvButton=document.getElementById('exportCsv');csvButton.disabled=false;
    csvButton.addEventListener('click',function(){flush();var lines=['日期,时间,器械,重量(kg)'];entries.slice().sort(function(a,b){return Date.parse(b.at)-Date.parse(a.at);}).forEach(function(e){lines.push([e.date,e.id.indexOf('date-only:')===0?'':e.time,names[e.exercise],e.kg].join(','));});download('\ufeff'+lines.join('\r\n'),'text/csv;charset=utf-8','.csv');});
    var importer=document.getElementById('importHistory');importer.disabled=false;
    importer.addEventListener('change',function(){
      var file=this.files[0];if(!file)return;
      if(file.size>5000000){message.textContent='备份过大，请选择 5 MB 以内的 JSON 备份。';this.value='';return;}
      var reader=new FileReader();
      reader.onload=function(){
        try {
          var data=JSON.parse(reader.result);
          if(data.app!=='asakusa-fitness'||data.version!==1||!Array.isArray(data.entries)||data.entries.length>10000||!data.entries.every(valid))throw new Error('Invalid backup');
          const importedSets=data.sets||[];
          if(!Array.isArray(importedSets)||!importedSets.every(s=>s&&validSet(s.key,s.value)))throw Error('Invalid sets');
          var latest=data.latest||{};
          Object.keys(latest).forEach(function(key){var value=latest[key];if(!Object.prototype.hasOwnProperty.call(names,key)||typeof value!=='string'||(value!==''&&(!/^\d+(\.\d+)?$/.test(value)||!Number.isFinite(Number(value))||Number(value)>9999)))throw new Error('Invalid weight');});
          flush();var ids=new Set(entries.map(function(e){return e.id;})),added=0;
          data.entries.forEach(function(entry){if(!ids.has(entry.id)){entries.push({id:entry.id,exercise:entry.exercise,kg:entry.kg,date:entry.date,time:entry.time,at:entry.at});ids.add(entry.id);added++;}});
          if(locked&&raw)write(historyKey+'.recovery',raw);
          locked=false;write(historyKey,JSON.stringify(entries));
          Object.keys(names).forEach(function(key){
            var newest=entries.filter(function(e){return e.exercise===key;}).reverse().sort(function(a,b){return Date.parse(b.at)-Date.parse(a.at);})[0];
            var value=newest?String(newest.kg):Object.prototype.hasOwnProperty.call(latest,key)?latest[key]:null;
            if(value!==null){write('gym-compatible.load.'+key,value);for(var n=0;n<loads.length;n++)if(loads[n].getAttribute('data-key')===key)loads[n].value=value;}
          });
          for(const s of importedSets)if(read('gym-compatible.setting.'+s.key)===null)write('gym-compatible.setting.'+s.key,s.value);
          refreshSets();render();notify();message.textContent='已导入 '+added+' 条新记录；重复备份不会重复添加。';
        } catch(error){message.textContent='导入失败：备份格式或记录内容无效，原有记录未被更改。';}
        importer.value='';
      };
      reader.onerror=function(){message.textContent='无法读取文件，请重新选择备份。';importer.value='';};reader.readAsText(file);
    });
    render();
    return {
      flush:flush,
      refreshFromStore:function(){
        try{var saved=JSON.parse(read(historyKey)||'[]');if(!Array.isArray(saved)||!saved.every(valid))throw Error('Invalid history');entries=saved;locked=false;}catch(error){locked=true;}
        render();
      },
      capture(field){queue(field);commit(field.dataset.key);},
      redraw:render,
      getEntries:function(){return entries.map(function(e){return Object.assign({},e);});},
      subscribe:function(fn){listeners.push(fn);return function(){listeners=listeners.filter(function(old){return old!==fn;});};},
      merge:function(incoming,imported){
        if(locked)throw new Error('本机历史无法读取，请先导出备份并恢复。');
        if(!Array.isArray(incoming)||!incoming.every(valid))throw new Error('云端记录格式无效。');
        var before={};Object.keys(names).forEach(function(key){var last=entries.filter(function(e){return e.exercise===key;}).reverse().sort(function(a,b){return Date.parse(b.at)-Date.parse(a.at);})[0];before[key]=last&&last.id;});
        var ids=new Set(entries.map(function(e){return e.id;}));
        incoming.forEach(function(e){if(!ids.has(e.id)){entries.push({id:e.id,exercise:e.exercise,kg:e.kg,date:e.date,time:e.time,at:e.at});ids.add(e.id);}});
        var changed=Object.keys(names).filter(function(key){var last=entries.filter(function(e){return e.exercise===key;}).reverse().sort(function(a,b){return Date.parse(b.at)-Date.parse(a.at);})[0];return last&&last.id!==before[key];});
        write(historyKey,JSON.stringify(entries));refreshWeights(changed);render();if(imported)notify();
      }
    };
  }

  function initPersonalImport(history,schedule,read,write,localDay){
    var input=document.getElementById('importWorkout'),apply=document.getElementById('applyWorkoutImport'),preview=document.getElementById('workoutImportPreview'),status=document.getElementById('workoutImportStatus'),bundle=null;
    if(!input||!schedule)return;
    var names={pulldown:'高位下拉',row:'坐姿划船',chest:'胸推',triceps:'三头肌',abs:'腹肌机',glute:'臀部训练机',legpress:'腿举',legcurl:'卧姿腿弯举',abductor:'髋外展'};
    function dateOK(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;var d=new Date(s+'T00:00:00Z');return !isNaN(d)&&d.toISOString().slice(0,10)===s&&s<=localDay();}
    function known(s){return Object.prototype.hasOwnProperty.call(names,s);}
    input.disabled=false;
    input.addEventListener('change',function(){
      bundle=null;apply.hidden=true;preview.textContent='';var file=input.files[0];if(!file)return;
      if(file.size>5000000){status.textContent='文件过大，请选择5 MB以内的档案。';return;}
      var reader=new FileReader();reader.onload=function(){try{
        var data=JSON.parse(reader.result);
        if(data.app!=='asakusa-personal-profile'||data.version!==1||!Array.isArray(data.entries)||data.entries.length>10000||!Array.isArray(data.sessions)||data.sessions.length>10000)throw Error('Invalid file');
        if(!data.entries.every(function(e){return e&&known(e.exercise)&&typeof e.id==='string'&&e.id.length>0&&e.id.length<=120&&typeof e.kg==='number'&&Number.isFinite(e.kg)&&e.kg>=0&&e.kg<=9999&&dateOK(e.date)&&typeof e.at==='string'&&!isNaN(Date.parse(e.at))&&typeof e.time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time);}))throw Error('Invalid weights');
        if(!data.sessions.every(function(s){return s&&dateOK(s.date)&&/^[abc]$/.test(s.plan)&&Array.isArray(s.completed)&&s.completed.every(known)&&s.skipped&&typeof s.skipped==='object'&&!Array.isArray(s.skipped)&&Object.keys(s.skipped).every(function(k){return known(k)&&typeof s.skipped[k]==='string'&&s.skipped[k].length<=200&&s.completed.indexOf(k)===-1;});})||new Set(data.sessions.map(function(s){return s.date;})).size!==data.sessions.length)throw Error('Invalid sessions');
        if(!schedule.canImport())throw Error('Schedule unreadable');
        bundle=data;preview.textContent=data.sessions.map(function(s){return s.date+' · '+s.plan.toUpperCase()+' · 完成'+s.completed.length+'项'+(Object.keys(s.skipped).length?'（含跳过动作说明）':'');}).join('；')+'。重量记录 '+data.entries.length+' 条。同日期训练将以档案为准，其余记录保留。';apply.hidden=false;apply.disabled=false;status.textContent='档案已读取，确认后导入。';
      }catch(e){status.textContent='无法导入：档案无效或本机日历不可读；原有记录未改变。';}};
      reader.onerror=function(){status.textContent='文件无法读取，请重试。';};reader.readAsText(file);
    });
    apply.addEventListener('click',function(){if(!bundle)return;try{
      // Validate everything before the first mutation. History remains append-only.
      if(!schedule.canImport())throw Error('Schedule unreadable');
      history.merge(bundle.entries,true);schedule.importSessions(bundle.sessions);
      bundle.sessions.forEach(function(s){var prefix={a:'mon',b:'wed',c:'fri'}[s.plan];s.completed.forEach(function(k){write('gym-compatible.done.'+s.date+'.'+prefix+'-'+k,'yes');});Object.keys(s.skipped).forEach(function(k){write('gym-compatible.done.'+s.date+'.'+prefix+'-'+k,'no');});});
      window.dispatchEvent(new Event('gym-checkins-imported'));status.textContent=document.getElementById('syncStatus')?'已导入训练日期与重量。重量沿用账号同步；训练完成情况保存在本机。':'已导入训练日期与重量，保存在当前浏览器。';apply.hidden=true;bundle=null;input.value='';
    }catch(e){status.textContent='导入未完成：请先导出本机备份，检查历史数据后重试。';}});
  }

    function initFlexibleSchedule(read, write, localDay) {
    var select=document.getElementById('cycleNext');if(!select)return;
    var key='gym-compatible.rotation.v1',state={version:1,next:'a',sessions:[],busy:[]},locked=false;
    var plans={a:{name:'背＋手臂＋腹',anchor:'mon'},b:{name:'臀腿＋腹',anchor:'wed'},c:{name:'背＋臀综合',anchor:'fri'}};
    var dateInput=document.getElementById('cycleDate'),complete=document.getElementById('cycleComplete');
    var edit=document.getElementById('cycleEdit'),remove=document.getElementById('cycleUndo'),cancel=document.getElementById('cycleCancel');
    var busy=document.getElementById('busyToggle'),restore=document.getElementById('cycleRestore'),status=document.getElementById('cycleStatus');
    var selectedDay=localDay(),selectedPlan='a',editing=false,shownDay=localDay(),lastState=null;
    function validDate(d){if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d))return false;var p=new Date(d+'T00:00:00Z');return !isNaN(p)&&p.toISOString().slice(0,10)===d;}
    function dayString(d){return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);}
    function monday(d){var p=new Date(d+'T12:00:00');p.setDate(p.getDate()-(p.getDay()+6)%7);return dayString(p);}
    function offset(d,n){var p=new Date(d+'T12:00:00');p.setDate(p.getDate()+n);return dayString(p);}
    function next(plan){return{a:'b',b:'c',c:'a'}[plan];}
    function session(d){return state.sessions.find(function(s){return s.date===d;});}
    function ordered(){return state.sessions.slice().sort(function(a,b){return a.date.localeCompare(b.date);});}
    try{
      var raw=read(key);
      if(raw){var saved=JSON.parse(raw);
        if(!saved||saved.version!==1||!Object.prototype.hasOwnProperty.call(plans,saved.next)||!Array.isArray(saved.sessions)||!Array.isArray(saved.busy)||saved.sessions.length>10000||saved.busy.length>10000)throw new Error('Invalid schedule');
        if(!saved.sessions.every(function(s){return s&&validDate(s.date)&&Object.prototype.hasOwnProperty.call(plans,s.plan)&&typeof s.at==='string'&&!isNaN(Date.parse(s.at));})||!saved.busy.every(validDate))throw new Error('Invalid entries');
        if(new Set(saved.sessions.map(function(s){return s.date;})).size!==saved.sessions.length)throw new Error('Repeated day');
        state={version:1,next:saved.next,sessions:saved.sessions.map(function(s){return{date:s.date,plan:s.plan,at:s.at,completed:Array.isArray(s.completed)?s.completed:[],skipped:s.skipped&&typeof s.skipped==='object'?s.skipped:{}};}),busy:Array.from(new Set(saved.busy))};
      }
    }catch(error){locked=true;}
    selectedPlan=state.next;var week=monday(selectedDay);
    function text(el,value){if(el.textContent!==value)el.textContent=value;}
    function remember(){lastState=JSON.stringify(state);}
    function save(){if(!locked)write(key,JSON.stringify(state));}
    function recalculate(fallback){var items=ordered();state.next=items.length?next(items[items.length-1].plan):fallback;}
    function recordSession(date, plan, entry, now) {
      remember();
      if (entry) entry.plan = plan;
      else state.sessions.push({ date: date, plan: plan, at: now.toISOString() });
      selectedDay = date;
      week = monday(date);
      recalculate(plan);
      save();
      editing = false;
      selectedPlan = state.next;
      render();
      text(status, '已记录 ' + date + ' 的 ' + plan.toUpperCase() + '；下一次 ' + state.next.toUpperCase() + '。');
    }
    function recordTime(entry) {
      if (entry.at === entry.date + 'T00:00:00.000Z') return '';
      var date = new Date(entry.at);
      var time = new Intl.DateTimeFormat('zh-CN', {hour:'2-digit', minute:'2-digit', hourCycle:'h23'}).format(date);
      return ' · ' + (dayString(date) === entry.date ? '' : dayString(date) + ' ') + time + ' 记录';
    }
    function chooseDay(d){selectedDay=d;editing=false;selectedPlan=state.next;if(validDate(d))week=monday(d);render();}
    function chooseAnotherDay(){selectedDay='';selectedPlan=state.next;editing=false;render();dateInput.focus();status.textContent='请选择 '+state.next.toUpperCase()+' 实际完成的日期。还没训练时，可以先查看动作，在训练当天回来记录。';}
    function beginEdit(d){var found=session(d);if(!found||locked)return;selectedDay=d;selectedPlan=found.plan;week=monday(d);editing=true;render();dateInput.focus();}
    function calendar(){
      var grid=document.getElementById('cycleCalendar');grid.replaceChildren();
      text(document.getElementById('cycleWeekTitle'),week+' 至 '+offset(week,6)+' · 点日期查看或记录');
      for(var i=0;i<7;i++){
        var d=offset(week,i),s=session(d),isBusy=state.busy.indexOf(d)!==-1,button=document.createElement('button');
        button.type='button';button.dataset.date=d;button.disabled=locked;
        button.className=(d===selectedDay?'is-selected ':'')+(d===localDay()?'is-today ':'')+(s?'has-session ':isBusy?'is-busy ':'');
        button.setAttribute('aria-pressed',String(d===selectedDay));button.setAttribute('aria-label',d+' '+(s?s.plan.toUpperCase()+'已完成':isBusy?'忙碌':'未记录'));
        var day=document.createElement('small'),num=document.createElement('strong'),mark=document.createElement('span');
        day.textContent=['一','二','三','四','五','六','日'][i];num.textContent=String(Number(d.slice(-2)));mark.textContent=s?s.plan.toUpperCase()+'完成':isBusy?'忙碌':d===localDay()?'今天':'—';
        button.appendChild(day);button.appendChild(num);button.appendChild(mark);
        button.addEventListener('click',function(){chooseDay(this.dataset.date);});grid.appendChild(button);
      }
    }
    function render(){
      var today=localDay(),entry=session(selectedDay),isBusy=state.busy.indexOf(selectedDay)!==-1,future=validDate(selectedDay)&&selectedDay>today;
      dateInput.value=selectedDay;dateInput.disabled=locked;select.value=selectedPlan;select.disabled=locked;
      text(document.getElementById('cycleRecommendation'),'下一次：'+state.next.toUpperCase()+' · '+plans[state.next].name);
      const current=session(localDay());
      const todayCards=current?Array.from(document.querySelectorAll('#'+plans[current.plan].anchor+' .done')):[];
      const inProgress=todayCards.some(box=>!box.checked)&&todayCards.some(box=>box.checked||box.indeterminate);
      document.dispatchEvent(new CustomEvent('gym-plan',{detail:plans[inProgress?current.plan:state.next].anchor}));
      text(document.getElementById('cycleCompactNext'),'下一次：'+state.next.toUpperCase()+' · '+plans[state.next].name);
      document.querySelectorAll('#cycleTrack button').forEach(function(button){var p=button.dataset.plan;button.disabled=locked;button.className=(p===state.next?'is-next ':'')+(p===selectedPlan?'is-selected':'');button.setAttribute('aria-pressed',String(p===selectedPlan));var last=ordered().filter(function(s){return s.plan===p;}).pop();text(button.querySelector('.cycle-plan-state'),p===state.next?'下一次':last?'最近 '+last.date.slice(5):'尚未记录');});
      var go=document.getElementById('cycleGo');go.href='#'+plans[selectedPlan].anchor;text(go,'查看 '+selectedPlan.toUpperCase()+' 的动作 ↓');
      var hint=document.getElementById('cycleSelectedStatus');
      text(hint,entry&&!editing?selectedDay+' 已完成 '+entry.plan.toUpperCase()+'。下一次练 '+state.next.toUpperCase()+'：训练当天选择当天日期，再点记录；也可补记过去的训练。':editing?'正在更正 '+selectedDay+' 的记录。保存后会更新日历；重量记录不会改变。':future?'这是未来日期，不能预记为完成。请在实际训练结束后记录；可以先标记忙碌日。':isBusy?'这天已标记忙碌。取消忙碌标记后才能记录训练。':selectedDay?'将记录 '+selectedDay+' 的 '+selectedPlan.toUpperCase()+' 训练。只记录实际完成的训练。':'请选择这次训练实际完成的日期，再记录 '+selectedPlan.toUpperCase()+'。');
      complete.disabled=locked||!validDate(selectedDay)||future||(isBusy&&!entry);
      text(complete,entry&&!editing?'为 '+state.next.toUpperCase()+' 选择训练日期':editing?'保存更正为 '+selectedPlan.toUpperCase():future?'未来日期不能记为完成':!selectedDay?'选择日期后记录 '+selectedPlan.toUpperCase():isBusy?'先取消这天的忙碌标记':'记录 '+selectedDay.slice(5)+' 的 '+selectedPlan.toUpperCase()+' 已完成');
      edit.hidden=!entry||editing;edit.disabled=locked;remove.hidden=!entry||!editing;remove.disabled=locked;cancel.hidden=!editing;cancel.disabled=locked;
      busy.disabled=locked||!validDate(selectedDay);text(busy,isBusy?'取消这天的忙碌标记':'标记这天忙碌');
      ['cyclePrevWeek','cycleNextWeek','cycleToday'].forEach(function(id){document.getElementById(id).disabled=locked;});
      restore.hidden=!lastState;restore.disabled=locked||!lastState;
      var count=state.sessions.filter(function(s){return s.date>=monday(today)&&s.date<=today;}).length;
      text(document.getElementById('cycleWeek'),'本周已完成 '+count+' 次；每周2次或3次都可以，下一周继续循环。');
      text(document.getElementById('cycleBusyList'),state.busy.length?'忙碌日：'+state.busy.slice().sort().slice(-30).join('、'):'暂无忙碌日记录。');
      var list=document.getElementById('cycleLog');list.replaceChildren();
      ordered().reverse().slice(0,12).forEach(function(s){var li=document.createElement('li'),button=document.createElement('button');li.textContent=s.date+' · '+s.plan.toUpperCase()+' · '+plans[s.plan].name+recordTime(s);var skipped=s.skipped||{},labels={pulldown:'高位下拉',row:'划船',chest:'胸推',triceps:'三头肌',abs:'腹肌机',glute:'臀部机',legpress:'腿举',legcurl:'腿弯举',abductor:'髋外展'};if(Array.isArray(s.completed)&&s.completed.length)li.textContent+=' · '+s.completed.length+'项完成';Object.keys(skipped).forEach(function(k){li.textContent+=' · '+(labels[k]||k)+'跳过：'+String(skipped[k]).slice(0,200);});button.type='button';button.textContent='更正';button.dataset.date=s.date;button.disabled=locked;button.addEventListener('click',function(){beginEdit(this.dataset.date);});li.appendChild(button);list.appendChild(li);});
      if(!state.sessions.length){var li=document.createElement('li');li.textContent='尚未记录训练。';list.appendChild(li);}
      text(status,locked?'循环记录无法读取，已保留原数据；可继续查看A/B/C，重量与计时不受影响。':'日历和记录按实际训练日期保存；补记不会覆盖已有日期。器械打卡不自动推进循环。');calendar();
    }
    document.querySelectorAll('#cycleTrack button').forEach(function(button){button.addEventListener('click',function(){if(locked)return;selectedPlan=this.dataset.plan;render();});});
    select.addEventListener('change',function(){if(!locked){selectedPlan=select.value;render();}});
    function dateChanged(){if(dateInput.value!==selectedDay)chooseDay(dateInput.value);}
    // Input updates before a date field loses focus. The change handler is a
    // no-op for the same value, preserving the touched target in WebKit.
    dateInput.addEventListener('input',dateChanged);dateInput.addEventListener('change',dateChanged);
    complete.addEventListener('click',function(){
      if(locked)return;var entry=session(selectedDay);
      if(entry&&!editing){chooseAnotherDay();return;}
      if(!validDate(selectedDay)||selectedDay>localDay()||state.busy.indexOf(selectedDay)!==-1)return;
      recordSession(selectedDay, selectedPlan, entry, new Date());
    });
    var recordDialog = document.getElementById('workoutRecordDialog');
    if (recordDialog && typeof recordDialog.showModal === 'function') {
      var pendingWorkout = null;
      var recordTitle = document.getElementById('workoutRecordTitle');
      function canRecordToday(date) {
        return account.isCurrent() && !locked && !session(date) && !state.busy.includes(date);
      }
      document.querySelectorAll('.quicknav > a').forEach(function(link) {
        link.addEventListener('click', function(event) {
          if (!event.isTrusted || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          if (recordDialog.open || !canRecordToday(localDay())) return;
          var plan = Object.keys(plans).find(function(key) { return '#' + plans[key].anchor === link.hash; });
          if (!plan) return;
          event.preventDefault();
          pendingWorkout = { plan: plan, link: link };
          recordTitle.textContent = '记录 ' + plan.toUpperCase() + ' · ' + plans[plan].name + '？';
          recordDialog.returnValue = '';
          recordDialog.showModal();
        });
      });
      recordDialog.addEventListener('close', function() {
        var workout = pendingWorkout;
        pendingWorkout = null;
        if (!workout) return;
        var now = new Date(), date = dayString(now);
        if (recordDialog.returnValue === 'record' && canRecordToday(date)) {
          recordSession(date, workout.plan, null, now);
        }
        workout.link.click();
      });
    }
    edit.addEventListener('click',function(){beginEdit(selectedDay);});
    cancel.addEventListener('click',function(){editing=false;selectedPlan=state.next;render();});
    remove.addEventListener('click',function(){var entry=session(selectedDay);if(locked||!editing||!entry)return;remember();var previousPlan=entry.plan;state.sessions=state.sessions.filter(function(s){return s.date!==selectedDay;});recalculate(previousPlan);save();editing=false;selectedPlan=state.next;render();text(status,'已删除该日期的循环记录，可点“撤销上一步操作”恢复；重量历史未改变。');});
    restore.addEventListener('click',function(){if(locked||!lastState)return;state=JSON.parse(lastState);lastState=null;save();selectedPlan=state.next;editing=false;render();text(status,'已恢复上一步操作前的记录。');});
    busy.addEventListener('click',function(){
      if(locked||!validDate(selectedDay))return;if(session(selectedDay)){text(status,'这天已记录训练，请用“更正这天的记录”，不会被忙碌标记覆盖。');return;}
      remember();if(state.busy.indexOf(selectedDay)!==-1)state.busy=state.busy.filter(function(d){return d!==selectedDay;});else state.busy.push(selectedDay);save();render();
    });
    document.getElementById('cyclePrevWeek').addEventListener('click',function(){week=offset(week,-7);calendar();});
    document.getElementById('cycleNextWeek').addEventListener('click',function(){week=offset(week,7);calendar();});
    document.getElementById('cycleToday').addEventListener('click',function(){chooseDay(localDay());});
    function rollover(){var today=localDay();if(today!==shownDay){if(selectedDay===shownDay){selectedDay=today;week=monday(today);editing=false;selectedPlan=state.next;}shownDay=today;render();}}
    window.addEventListener('focus',rollover);document.addEventListener('visibilitychange',function(){if(!document.hidden)rollover();});window.setInterval(rollover,30000);render();
    return {refresh:function(){
      try{var saved=JSON.parse(read(key)||'{"version":1,"next":"a","sessions":[],"busy":[]}');
        if(saved.version!==1||!Object.prototype.hasOwnProperty.call(plans,saved.next)||!Array.isArray(saved.sessions)||!Array.isArray(saved.busy)||!saved.sessions.every(function(s){return s&&validDate(s.date)&&Object.prototype.hasOwnProperty.call(plans,s.plan)&&typeof s.at==='string'&&!isNaN(Date.parse(s.at));})||!saved.busy.every(validDate))throw Error('Invalid schedule');
        function comparable(value){return JSON.stringify({next:value.next,sessions:value.sessions.slice().sort(function(a,b){return a.date.localeCompare(b.date);}).map(function(s){return {date:s.date,plan:s.plan,at:s.at,completed:s.completed||[],skipped:s.skipped||{}};}),busy:value.busy.slice().sort()});}
        if(comparable(state)!==comparable(saved))lastState=null;
        state=saved;locked=false;if(!editing)selectedPlan=state.next;render();
      }catch(error){locked=true;render();}
    },canImport:function(){return !locked;},importSessions:function(incoming){if(locked)throw Error('Schedule unreadable');remember();incoming.forEach(function(s){state.sessions=state.sessions.filter(function(old){return old.date!==s.date;});state.sessions.push({date:s.date,plan:s.plan,at:s.date+'T00:00:00.000Z',completed:s.completed.slice(),skipped:Object.assign({},s.skipped)});state.busy=state.busy.filter(function(d){return d!==s.date;});});recalculate(state.next);save();selectedPlan=state.next;editing=false;render();}};
  }

  // Keep native <details> working independently of script and storage.
  var status = document.getElementById('storageStatus');
  function storageMessage() {
    status.hidden = !accountStore.isVolatile();
    status.textContent = status.hidden ? '' : '当前只能临时记录，刷新前请导出备份。';
  }
  function read(key){return accountStore.get(key);}
  function write(key,value){accountStore.set(key,value);storageMessage();}
  function refreshSettings(){settingInputs.forEach(function(input){var value=read('gym-compatible.setting.'+input.dataset.setting)||'';if(document.activeElement!==input)input.value=value;document.querySelectorAll('[data-setting-value="'+input.dataset.setting+'"]').forEach(function(dd){dd.textContent=value||'待记录';});});}
  settingInputs.forEach(function(input){input.addEventListener('input',function(){write('gym-compatible.setting.'+this.dataset.setting,this.value);refreshSettings();});});
  accountStore.correctLegacyPhotoSettings();
  refreshSettings();
  function localDay() {
    var now = new Date();
    return now.getFullYear() + '-' + ('0' + (now.getMonth() + 1)).slice(-2) + '-' + ('0' + now.getDate()).slice(-2);
  }
  var done = document.querySelectorAll('input.done');
  var loads = document.querySelectorAll('input.load');
  var day = localDay();
  function doneKey(el) { return 'gym-compatible.done.' + day + '.' + el.getAttribute('data-key'); }
  function updateDay() {
    day = localDay();
    for (var i = 0; i < done.length; i++) done[i].checked = read(doneKey(done[i])) === 'yes';
    if(setReady){refreshSets();if(restFrom&&!restFrom.box.checked)stopRest();}
  }
  function ensureDay() { if (day !== localDay()) updateDay(); }
  updateDay();
  for (var i = 0; i < done.length; i++) {
    done[i].disabled = false;
    done[i].addEventListener('change', function () {
      var checked = this.checked;
      ensureDay();
      this.checked = checked;
      write(doneKey(this), checked ? 'yes' : 'no');
    });
  }
  for (var j = 0; j < loads.length; j++) {
    loads[j].disabled = false;
    var storedWeight = read('gym-compatible.load.' + loads[j].getAttribute('data-key'));
    loads[j].value = storedWeight === null ? '' : storedWeight;
    loads[j].addEventListener('input', function () {
      var value = this.value;
      if (!this.validity.valid) {
        this.setAttribute('aria-invalid', 'true');
        document.getElementById('weightStatus').textContent = '重量请输入 0～9999 kg 之间的数字，可填写 3.75、11.25 等小配重；无效数值不会保存。';
        return;
      }
      this.removeAttribute('aria-invalid');
      document.getElementById('weightStatus').textContent = '';
      var key = this.getAttribute('data-key');
      write('gym-compatible.load.' + key, value);
      for (var n = 0; n < loads.length; n++) {
        if (loads[n].getAttribute('data-key') === key && loads[n] !== this) {
          loads[n].value = value;
          loads[n].removeAttribute('aria-invalid');
        }
      }
    });
  }
  // Keep set details in the existing per-account, revisioned machine settings.
  var setReady=false;
  const panels=[],days=['mon','wed','fri'];
  const pref=k=>'gym-compatible.ui.'+k;
  const rest=document.createElement('aside');
  rest.className='gym-rest';rest.hidden=true;
  rest.innerHTML='<div><strong role="timer"></strong><span></span></div><button>−15秒</button><button>+15秒</button><button>跳过</button>';
  document.body.append(rest);
  let until=0,restTick,restFrom;
  function stopRest(){clearInterval(restTick);rest.hidden=true;restFrom=null;}
  function paintRest(){
    const left=Math.ceil((until-Date.now())/1000);
    if(left<=0)return stopRest();
    rest.querySelector('strong').textContent=format(left);
  }
  rest.querySelectorAll('button').forEach((button,i)=>button.onclick=()=>{
    if(i===2)return stopRest();
    until+=(i?15000:-15000);paintRest();
  });
  function beginRest(panel,row){
    stopRest();
    const seconds=Number(read(pref('rest'))??90);
    const nextRow=panel.rows.find(r=>!r.box.checked);
    if(!nextRow||!seconds)return;
    restFrom=row;until=Date.now()+seconds*1000;
    rest.querySelector('span').textContent='休息 · 接下来 '+nextRow.title;
    rest.hidden=false;paintRest();restTick=setInterval(paintRest,250);
  }
  function validSet(key,value){
    if(typeof key!=='string'||typeof value!=='string'||value.length>80)return false;
    const m=/^(pulldown|row|chest|triceps|abs|legpress|glute|legcurl|abductor)\.set_(\d{4}-\d\d-\d\d)_(mon|wed|fri)_[123]$/.exec(key);
    if(!m||isNaN(Date.parse(m[2])))return false;
    const parts=value.split('|');
    return parts.length===3&&/^[01]$/.test(parts[0])&&(!parts[1]||(/^\d+(\.\d+)?$/.test(parts[1])&&Number(parts[1])<=9999))&&/^([1-9]\d{0,2})?$/.test(parts[2]);
  }
  function setRecords(){
    return accountStore.stateEntries().filter(s=>s.kind==='setting'&&!s.deleted&&validSet(s.key,s.value)).map(({key,value})=>({key,value}));
  }
  function drawProgress(machine,entries){
    let card=document.getElementById('gymTrend');
    if(!card){
      card=document.createElement('div');card.id='gymTrend';
      document.getElementById('historyStatus').before(card);
    }
    card.replaceChildren();card.hidden=!machine;if(!machine)return;
    const logs=new Map();
    for(const {key,value} of setRecords().sort((a,b)=>a.key.localeCompare(b.key))){
      if(!key.startsWith(machine+'.')||!value.startsWith('1|'))continue;
      const [,date,plan,n]=key.split('_'),[,kg,reps]=value.split('|');
      const label=days.indexOf(plan),id=date+' · '+'ABC'[label];
      if(!logs.has(id))logs.set(id,[]);
      logs.get(id).push((machine==='row'?(n==='1'?'正握':'对握'):n+'组')+' '+(kg?kg+' kg':'—')+' × '+(reps||'—'));
    }
    const dates=new Set(entries.map(e=>e.date));
    for(const id of logs.keys())dates.add(id.slice(0,10));
    const stats=document.createElement('div');stats.className='gym-stats';
    const peak=entries.reduce((v,e)=>Math.max(v,e.kg),0);
    for(const [name,value] of [['最近 kg',entries[0]?.kg??'—'],['最高 kg',entries.length?peak:'—'],['记录天数',dates.size]]){
      const cell=document.createElement('div'),num=document.createElement('strong');
      num.textContent=value;cell.append(name,num);stats.append(cell);
    }
    card.append(stats);
    const end=Date.parse(localDay()),start=new Date(end);
    const dayNo=start.getUTCDate();start.setUTCMonth(start.getUTCMonth()-3);
    if(start.getUTCDate()!==dayNo)start.setUTCDate(0);
    const points=new Map();
    for(const e of entries)if(Date.parse(e.date)>=start&&Date.parse(e.date)<=end)points.set(e.date,Math.max(points.get(e.date)||0,e.kg));
    const series=Array.from(points).sort(([a],[b])=>a.localeCompare(b));
    const caption=document.createElement('p');caption.textContent=series.length?'近三个月 · 每日最高重量 (kg)':'近三个月暂无重量记录';card.append(caption);
    if(series.length){
      const values=series.map(p=>p[1]),lo=Math.max(0,Math.min(...values)-1),hi=Math.max(...values)+1;
      const coords=series.map(([d,k])=>[38+246*(Date.parse(d)-start)/(end-start),94-82*(k-lo)/(hi-lo)]);
      const elem=(tag,attrs,text='')=>{const el=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const k in attrs)el.setAttribute(k,attrs[k]);el.textContent=text;return el;};
      const svg=elem('svg',{viewBox:'0 0 300 120',role:'img','aria-label':series.map(([d,k])=>d+' '+k+'kg').join('，')});
      for(const y of [12,53,94])svg.append(elem('path',{d:'M38 '+y+' H284',stroke:'#d6e5db'}),elem('text',{x:0,y:y+4},+((94-y)*(hi-lo)/82+lo).toFixed(2)));
      svg.append(elem('polyline',{points:coords.join(' '),stroke:'#316c55','stroke-width':2.5,fill:'none'}));
      coords.forEach(([cx,cy])=>svg.append(elem('circle',{cx,cy,r:3.5,fill:'#316c55'})));
      svg.append(elem('text',{x:34,y:115},start.toISOString().slice(5,10)),elem('text',{x:255,y:115},localDay().slice(5)));
      card.append(svg);
    }
    if(logs.size){
      const detail=document.createElement('details'),summary=document.createElement('summary');summary.textContent='逐组明细 · '+logs.size+' 次训练';detail.append(summary);
      for(const [date,list] of Array.from(logs).reverse()){
        const line=document.createElement('p'),title=document.createElement('b');title.textContent=date;
        line.append(title,document.createElement('br'),list.join('　'));detail.append(line);
      }
      card.append(detail);
    }
  }
  function setKey(panel,r){return 'gym-compatible.setting.'+panel.key+'.set_'+day+'_'+panel.plan+'_'+r.n;}
  function saveSet(panel,r){
    const key=setKey(panel,r),value=[+r.box.checked,r.kg.value,r.rep.value].join('|');
    if(validSet(key.slice('gym-compatible.setting.'.length),value))write(key,value);
  }
  function progress(){
    for(const id of days){
      const list=panels.filter(p=>p.plan===id),total=list.reduce((s,p)=>s+p.rows.length,0);
      const count=list.reduce((s,p)=>s+p.rows.filter(r=>r.box.checked).length,0);
      const bar=document.querySelector('#'+id+' .gym-progress');
      bar.querySelector('span').textContent='今天已完成 '+list.filter(p=>p.all.checked).length+' / '+list.length+' 项 · '+count+' / '+total+' 组';
      bar.querySelector('progress').max=total;bar.querySelector('progress').value=count;
    }
    for(const p of panels){
      const n=p.rows.filter(r=>r.box.checked).length;
      p.summary.textContent='逐组记录　'+n+' / '+p.rows.length;
      p.all.indeterminate=n>0&&n<p.rows.length;
    }
  }
  function refreshSets(){
    if(!setReady)return;
    const previous={};
    for(const {key,value} of setRecords()){
      const [prefix,date,,index]=key.split('_'),[checked,weight]=value.split('|');
      if(prefix!=='row.set'||date>=day||checked!=='1'||!weight)continue;
      if(!previous[index]||date>previous[index].date)previous[index]={date,weight};
    }
    for(const p of panels){
      for(const r of p.rows){
        const raw=read(setKey(p,r)),[checked,kg,reps]=(raw||'').split('|');
        const grip=p.key==='row'&&previous[r.n];
        const fallback=grip&&grip.date===p.load.closest('.machine').querySelector('[data-last-date]').textContent?grip.weight:p.load.value;
        r.edited=(raw?kg:fallback)!==p.load.value;
        r.box.checked=raw?checked==='1':p.all.checked;
        if(document.activeElement!==r.kg)r.kg.value=raw?kg:fallback;
        if(document.activeElement!==r.rep)r.rep.value=reps||'';
      }
      p.all.checked=p.rows.every(r=>r.box.checked);
    }
    progress();
  }
  function setupSets(){
    const shortcuts=document.querySelector('.page-shortcuts');
    function avoidControls(){
      if(!shortcuts||document.body.classList.contains('timer-focus-active'))return;
      const rect=shortcuts.getBoundingClientRect();
      if(!rect.width)return;
      const bottom=rect.bottom+Number(shortcuts.dataset.lift||0);
      let lift=0;
      const inputs=Array.from(document.querySelectorAll('.gym-grid input,.finish-row input,.gym-progress select'))
        .map(input=>input.getBoundingClientRect()).filter(b=>b.width&&b.right>=rect.left-6)
        .sort((a,b)=>b.top-a.top);
      for(const b of inputs){
        if(b.bottom>=bottom-lift-rect.height-6&&b.top<=bottom-lift+6)lift=Math.ceil(bottom-b.top+8);
      }
      if(bottom-lift-rect.height<70)lift=0;
      shortcuts.dataset.lift=lift;
      shortcuts.style.transform='translateY(-'+lift+'px)';
    }
    if(window.ResizeObserver)new ResizeObserver(avoidControls).observe(document.body);
    window.addEventListener('scroll',avoidControls,{passive:true});
    window.addEventListener('resize',avoidControls);
    document.addEventListener('toggle',avoidControls,true);
    document.addEventListener('click',()=>requestAnimationFrame(avoidControls));
    requestAnimationFrame(avoidControls);
    for(const id of days){
      const bar=document.createElement('div');bar.className='gym-progress';
      bar.innerHTML='<span></span><label>组间休息 <select><option value="0">关闭</option>'+[30,45,60,75,90,105,120,150,180].map(n=>'<option value="'+n+'">'+n+' 秒</option>').join('')+'</select></label><progress aria-label="今日组数"></progress>';
      document.querySelector('#'+id+' .day-heading').append(bar);
      const select=bar.querySelector('select');select.value=read(pref('rest'))??'90';
      select.onchange=()=>{write(pref('rest'),select.value);document.querySelectorAll('.gym-progress select').forEach(s=>s.value=select.value);stopRest();};
    }
    for(const load of loads){
      const line=load.closest('.finish-row'),machine=line.closest('.machine'),all=line.querySelector('.done');
      const [count,target]=machine.querySelector('.reps').textContent.split('组 × ');
      const detail=document.createElement('details');detail.className='gym-sets';detail.open=load.dataset.key==='row';
      detail.innerHTML='<summary></summary><div class="gym-grid"><span>完成</span><span>组别</span><span>重量 kg</span><span>次数</span></div>';
      line.after(detail);
      const panel={load,all,key:load.dataset.key,plan:machine.closest('.workout-day').id,rows:[],summary:detail.firstChild};
      panels.push(panel);
      const propagate=()=>panel.rows.forEach(r=>{if(!r.box.checked&&!r.edited&&document.activeElement!==r.kg)r.kg.value=load.value;});
      load.addEventListener('input',()=>{for(const p of panels.filter(p=>p.key===panel.key))for(const r of p.rows)if(!r.box.checked){r.edited=false;r.kg.value=load.value;}});
      all.addEventListener('change',()=>{
        propagate();stopRest();
        if(all.checked&&load.value&&panel.rows.some(r=>r.kg.value===load.value))historyApi.capture(load);
        for(const r of panel.rows){r.box.checked=all.checked;saveSet(panel,r);if(all.checked&&r.kg.value&&r.kg.value!==load.value)historyApi.capture(r.kg);}
        progress();historyApi.redraw();
      });
      for(let n=1;n<=Number(count);n++){
        const title=panel.key==='row'?(n===1?'上方正握':'下方对握'):'第 '+n+' 组';
        const line=document.createElement('div');line.className='gym-grid';
        line.innerHTML='<input type="checkbox"><span></span><input type="number" min="0" max="9999" step="any" inputmode="decimal"><input type="number" min="1" max="999" inputmode="numeric">';
        line.querySelector('span').textContent=title;
        const [box,kg,rep]=line.querySelectorAll('input'),r={box,kg,rep,n,title};panel.rows.push(r);
        [box,kg,rep].forEach((el,i)=>el.setAttribute('aria-label',title+['完成','重量 kg','次数'][i]));
        kg.dataset.key=panel.key;kg.placeholder='待记录';rep.placeholder=target.replace('次','');
        function update(){
          if(!kg.reportValidity()||!rep.reportValidity()){refreshSets();return;}
          saveSet(panel,r);
          all.checked=panel.rows.every(row=>row.box.checked);
          write(doneKey(all),all.checked?'yes':'no');
          if(box.checked&&kg.value){
            historyApi.capture(kg);
            write('gym-compatible.load.'+panel.key,kg.value);
            loads.forEach(l=>{if(l.dataset.key===panel.key)l.value=kg.value;});
          }
          progress();historyApi.redraw();
        }
        box.onchange=()=>{update();if(box.checked)beginRest(panel,r);else if(restFrom===r)stopRest();};
        kg.onchange=()=>{r.edited=true;update();};rep.onchange=update;
        detail.append(line);
      }
    }
    setReady=true;refreshSets();
  }

  var historyApi=initWeightHistory(read, write, loads, localDay);
  storageMessage();

  var scheduleApi=initFlexibleSchedule(read, write, localDay);
  initPersonalImport(historyApi,scheduleApi,read,write,localDay);
  window.addEventListener('gym-checkins-imported',updateDay);
  function refreshAccountViews(){
    historyApi.refreshFromStore();
    updateDay();scheduleApi.refresh();refreshSettings();
    loads.forEach(function(input){if(document.activeElement!==input){var value=read('gym-compatible.load.'+input.dataset.key);input.value=value===null?'':value;}});
    refreshSets();storageMessage();
  }
  setupSets();
  account.attach({history:historyApi,refresh:refreshAccountViews});
  var storageRefreshTimer=null;
  window.addEventListener('storage',function(event){
    if(event.key && event.key.indexOf('gym-account.v2|'+accountStore.scope+'|')!==0)return;
    window.clearTimeout(storageRefreshTimer);
    storageRefreshTimer=window.setTimeout(function(){if(account.isCurrent()){accountStore.refreshFromStorage();refreshAccountViews();}},80);
  });

  // TIMER_ADJUSTMENT_V2_START
  var segments = [
    { name: '热身', grade: 3, speed: 4, seconds: 360 },
    { name: '上坡①', grade: 7, speed: 5, seconds: 360 },
    { name: '上坡②', grade: 5, speed: 5, seconds: 600 },
    { name: '上坡③', grade: 8, speed: 4, seconds: 240 },
    { name: '放松', grade: 0, speed: 3.5, seconds: 240 }
  ];
  var phases = [], total = 0, exerciseTotal = 1800000;
  for (var segmentIndex = 0; segmentIndex < segments.length; segmentIndex++) {
    if (segmentIndex > 0) {
      phases.push({ index: segmentIndex, gap: true, start: total, end: total + 10000 });
      total += 10000;
    }
    phases.push({ index: segmentIndex, gap: false, start: total, end: total + segments[segmentIndex].seconds * 1000 });
    total += segments[segmentIndex].seconds * 1000;
  }
  var elapsed = 0, running = false, deadline = 0, interval = null;
  var play = document.getElementById('play');
  var next = document.getElementById('next');
  var reset = document.getElementById('reset');
  var timerLabel = document.getElementById('timerLabel');
  var timerBox = timerLabel.closest('.timer-box');
  var timerFocusButton = document.getElementById('timerFocus');
  var timerFocusShortcut = document.getElementById('timerFocusShortcut');
  var timerFocusClose = document.getElementById('timerFocusClose');
  var focusSnapshot = null;
  const clockKey='gym.climb.v1.'+accountStore.scope;
  let sentinel=null,requesting=false,lastPhase=null,lastSnapshot='',audio=null;
  const sound=document.createElement('button');
  sound.type='button';sound.className='gym-tone';
  timerBox.querySelector('.timer-focus-toolbar span').remove();timerFocusClose.after(sound);
  const inlineSound=sound.cloneNode();
  timerFocusButton.after(inlineSound);
  let audible=read(pref('tone'))==='yes';
  function showSound(){
    for(const el of [sound,inlineSound]){
      el.textContent=audible?'提示音 · 开':'提示音 · 关';el.setAttribute('aria-pressed',String(audible));
    }
  }
  function tone(){
    if(!audible||!audio||audio.state!=='running')return;
    const osc=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime;
    gain.gain.setValueAtTime(.12,t);gain.gain.exponentialRampToValueAtTime(.001,t+.36);
    osc.frequency.value=740;osc.connect(gain);gain.connect(audio.destination);osc.start();osc.stop(t+.36);
  }
  function unlock(){
    if(!audible)return;
    try{audio=audio||new (window.AudioContext||window.webkitAudioContext)();audio.resume().catch(()=>{});}catch{}
  }
  for(const el of [sound,inlineSound])el.onclick=()=>{
    audible=!audible;write(pref('tone'),audible?'yes':'no');showSound();unlock();if(audio)audio.resume().then(tone).catch(()=>{});
  };
  showSound();play.addEventListener('click',unlock);timerBox.addEventListener('pointerdown',unlock,{passive:true});
  async function awake(){
    if(!running||document.hidden){
      if(sentinel){sentinel.release().catch(()=>{});sentinel=null;}
      return;
    }
    if(requesting||sentinel||!navigator.wakeLock)return;
    requesting=true;
    try{
      const lock=await navigator.wakeLock.request('screen');
      if(!running||document.hidden)await lock.release();
      else{sentinel=lock;lock.addEventListener('release',()=>{if(sentinel===lock)sentinel=null;});}
    }catch{}finally{requesting=false;}
  }
  function syncClock(current,complete){
    const phase=complete?'end':current.start;
    if(lastPhase!==null&&lastPhase!==phase&&elapsed>0)tone();
    lastPhase=phase;
    const state=complete||(!running&&!elapsed)?'':JSON.stringify({deadline:running?deadline:0,paused:running?0:elapsed});
    if(state===lastSnapshot)return;
    lastSnapshot=state;awake();
    try{if(state)sessionStorage.setItem(clockKey,state);else sessionStorage.removeItem(clockKey);}catch{}
  }
  document.addEventListener('visibilitychange',awake);
  window.addEventListener('pageshow',awake);
  function restoreClock(){
    try{
      const old=JSON.parse(sessionStorage.getItem(clockKey));
      if(!old)return;
      sessionStorage.removeItem(clockKey);
      if(old.deadline>Date.now()&&old.deadline<=Date.now()+total){
        running=true;deadline=old.deadline;sample();interval=setInterval(tick,250);
      }else if(old.paused>0&&old.paused<total)elapsed=Number(old.paused);
    }catch{}
  }

  function focusElement(element) {
    if (!element || !element.focus) return;
    try { element.focus({ preventScroll: true }); } catch (error) { element.focus(); }
  }
  function enterTimerFocus(trigger) {
    if (focusSnapshot || !timerFocusClose) return;
    var theme = document.querySelector('meta[name="theme-color"]');
    focusSnapshot = {
      x: window.scrollX, y: window.scrollY, active: trigger,
      top: document.body.style.top, left: document.body.style.left,
      role: timerBox.getAttribute('role'), modal: timerBox.getAttribute('aria-modal'), label: timerBox.getAttribute('aria-label'),
      theme: theme, color: theme ? theme.getAttribute('content') : null, siblings: []
    };
    document.body.style.top = -focusSnapshot.y + 'px';
    document.body.style.left = -focusSnapshot.x + 'px';
    document.body.classList.add('timer-focus-active');
    timerBox.classList.add('is-focus');
    timerBox.setAttribute('role', 'dialog');timerBox.setAttribute('aria-modal', 'true');timerBox.setAttribute('aria-label', '专注爬坡计时');
    timerFocusButton.setAttribute('aria-expanded', 'true');
    if (theme) theme.setAttribute('content', '#203c32');
    // Keep the existing timer in place; only the surrounding page becomes inert.
    for (var node = timerBox; node && node !== document.body; node = node.parentElement) {
      var parent = node.parentElement;
      if (!parent) break;
      Array.prototype.forEach.call(parent.children, function (sibling) {
        if (sibling === node || /^(SCRIPT|STYLE|LINK)$/.test(sibling.tagName)) return;
        focusSnapshot.siblings.push({ node: sibling, inert: sibling.getAttribute('inert') });
        sibling.setAttribute('inert', '');
      });
    }
    stopRest();tick();focusElement(timerFocusClose);
  }
  function leaveTimerFocus() {
    if (!focusSnapshot) return;
    var saved = focusSnapshot;focusSnapshot = null;
    timerBox.classList.remove('is-focus');document.body.classList.remove('timer-focus-active');
    document.body.style.top = saved.top;document.body.style.left = saved.left;
    [['role', saved.role], ['aria-modal', saved.modal], ['aria-label', saved.label]].forEach(function (pair) { if (pair[1] === null) timerBox.removeAttribute(pair[0]); else timerBox.setAttribute(pair[0], pair[1]); });
    saved.siblings.forEach(function (item) { if (item.inert === null) item.node.removeAttribute('inert'); else item.node.setAttribute('inert', item.inert); });
    if (saved.theme) { if (saved.color === null) saved.theme.removeAttribute('content'); else saved.theme.setAttribute('content', saved.color); }
    timerFocusButton.setAttribute('aria-expanded', 'false');
    var smooth = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo(saved.x, saved.y);
    focusElement(saved.active && saved.active !== document.body && saved.active.isConnected ? saved.active : timerFocusButton);
    window.scrollTo(saved.x, saved.y);
    document.documentElement.style.scrollBehavior = smooth;
    requestAnimationFrame(()=>{if(!focusSnapshot)window.scrollTo(saved.x,saved.y);});
    tick();
  }
  if (timerFocusButton && timerFocusClose) {
    timerFocusButton.disabled = false;timerFocusClose.disabled = false;
    timerFocusButton.setAttribute('aria-haspopup', 'dialog');timerFocusButton.setAttribute('aria-expanded', 'false');
    timerFocusButton.addEventListener('click', function () { enterTimerFocus(timerFocusButton); });
    if (timerFocusShortcut) {
      timerFocusShortcut.setAttribute('aria-haspopup', 'dialog');
      timerFocusShortcut.setAttribute('aria-label', '打开满屏爬坡计时');
      timerFocusShortcut.addEventListener('click', function (event) {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        enterTimerFocus(timerFocusShortcut);
      });
    }
    timerFocusClose.addEventListener('click', leaveTimerFocus);
    document.addEventListener('keydown', function (event) {
      if (!focusSnapshot) return;
      if (event.key === 'Escape') { event.preventDefault();leaveTimerFocus();return; }
      if (event.key !== 'Tab') return;
      var buttons = Array.prototype.filter.call(timerBox.querySelectorAll('button'), function (button) { return !button.disabled && button.getClientRects().length; });
      if (!buttons.length) return;
      var first = buttons[0], last = buttons[buttons.length - 1], active = document.activeElement;
      if (!timerBox.contains(active) || (event.shiftKey && active === first) || (!event.shiftKey && active === last)) {
        event.preventDefault();focusElement(event.shiftKey ? last : first);
      }
    });
  }
  function format(seconds) { return ('0' + Math.floor(seconds / 60)).slice(-2) + ':' + ('0' + (seconds % 60)).slice(-2); }
  function sample() { if (running) elapsed = Math.min(total, Math.max(0, total - (deadline - Date.now()))); }
  function stage() {
    for (var index = 0; index < phases.length; index++) if (elapsed < phases[index].end) return phases[index];
    return phases[phases.length - 1];
  }
  function exerciseRemaining() {
    var done = 0;
    for (var index = 0; index < phases.length; index++) {
      var phase = phases[index];
      if (!phase.gap) done += Math.max(0, Math.min(elapsed, phase.end) - phase.start);
    }
    return Math.ceil((exerciseTotal - done) / 1000);
  }
  function clearTicker() { if (interval !== null) window.clearInterval(interval); interval = null; }
  function render() {
    var complete = elapsed >= total;
    if (complete) { running = false; clearTicker(); }
    var current = stage(), item = segments[current.index];
    syncClock(current,complete);
    var label = complete ? '30分钟爬坡已完成' : (current.gap ? '调整参数 · 即将进入第' : '第') + (current.index + 1) + '/5段 · ' + item.name;
    if (timerLabel.textContent !== label) timerLabel.textContent = label;
    timerBox.classList.toggle('is-adjusting', !complete && current.gap);
    document.getElementById('timerGrade').textContent = String(item.grade);
    document.getElementById('timerSpeed').textContent = String(item.speed);
    document.getElementById('clock').textContent = format(complete ? 0 : Math.ceil((current.end - elapsed) / 1000));
    document.getElementById('totalClock').textContent = '训练剩余 ' + format(exerciseRemaining()) + ' / 30:00 · 全程剩余 ' + format(Math.ceil((total - elapsed) / 1000)) + ' / 30:40';
    document.getElementById('timerHint').textContent = focusSnapshot ? complete ? '30分钟训练完成，调参另计40秒。' : current.gap ? '调整到上方参数，倒计时后自动开始。' : '每段之间留10秒调参 · 全程30:40。' : complete ? '已完成30分钟训练；4次参数调整另计40秒。' : current.gap ? '先把跑步机调到上方参数。倒计时结束后开始下一段；调好后也可直接点下方按钮。' : '本段按上方坡度与速度训练；下一段前会留10秒调整参数。';
    play.textContent = complete ? '已完成' : running ? '❚❚ 暂停' : elapsed > 0 ? '▶ 继续' : '▶ 开始';
    next.textContent = current.gap && !complete ? focusSnapshot ? '调好，开始' : '参数已调好，开始本段' : current.index === segments.length - 1 ? '结束训练' : '下一段';
    play.disabled = complete;
    next.disabled = complete;
    reset.disabled = false;
  }
  function tick() { sample(); render(); }
  play.addEventListener('click', function () {
    sample();
    if (running) { running = false; clearTicker(); }
    else if (elapsed < total) { running = true; deadline = Date.now() + total - elapsed; interval = window.setInterval(tick, 250); }
    render();
  });
  next.addEventListener('click', function () {
    sample();
    if (elapsed < total) elapsed = stage().end;
    if (running) deadline = Date.now() + total - elapsed;
    render();
  });
  reset.addEventListener('click', function () { clearTicker(); running = false; elapsed = 0; render(); });
  restoreClock();
  // TIMER_ADJUSTMENT_V2_END
  document.addEventListener('visibilitychange', function () { ensureDay(); tick(); });
  window.addEventListener('pageshow', function () { ensureDay(); tick(); });
  window.addEventListener('focus', function () { ensureDay(); tick(); });
  window.setInterval(ensureDay, 30000);
  render();
  document.getElementById('runtimeStatus').textContent = '交互已启用：点器械图片或名称可展开／收起；打卡、重量与爬坡计时可用。';
  document.getElementById('runtimeStatus').className = 'runtime-ready';
})().catch(function(){var status=document.getElementById('runtimeStatus');if(status){status.hidden=false;status.textContent='记录组件暂未加载，请刷新重试。';}});
