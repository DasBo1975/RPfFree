// Explicit operator actions only. Poll status while an accepted restart is pending.
export function compatibleProfiles(cfg,status,plan,temp){
 const expected=status.models[plan.model]?.identifier
 return cfg.profiles.filter(p=>expected&&p.model===expected&&p.text.replace(/\/$/,'')===status.target&&
   p.budget<=plan.context&&(!temp||p.temporary))
}
export function reserveText(value,t){
 return Number.isInteger(value)?(value?value+' '+t('swaTokens'):t('swaOff')):t('notVerified')
}
function reserveOK(l,p){
 return l.swaMax===undefined?p.swa===undefined:
   Number.isInteger(p.swa)&&p.swa>=0&&p.swa<=Math.min(l.swaMax,p.context)
}
export function verifiedPlan(status,plan){
 return status.verified&&!status.changing&&status.reported===status.models[plan.model]?.identifier&&
   (plan.swa===undefined?status.active.swa===undefined:plan.swa===status.liveSwa)&&
   Object.keys(plan).every(k=>status.active[k]===plan[k])
}
// Only exact server/model pairs with a complete, known configuration.
// Never synthesise a hardware plan from a different model's settings.
export function matchingPlans(profile,status,temporary){
 if(!status?.models||profile.adapter!=='kobold'||temporary&&!profile.temporary)return []
 const {limits:l,active,factory,saved}=status,choices=[]
 for(const [label,p] of [['',active],[null,factory],...Object.entries(saved||{})]){
   const model=p&&status.models[p.model]
   if(!model||!compatibleProfiles({profiles:[profile]},status,p,temporary).length)continue
   if(!reserveOK(l,p)||!Number.isInteger(p.context)||p.context<l.minContext||p.context>model.context||
     !Number.isInteger(p.gpu)||p.gpu<0||p.gpu>model.layers||
     [p.threads,p.blas].some(x=>!Number.isInteger(x)||x<1||x>l.threads)||
     !l.batches.includes(p.batch)||!l.batches.includes(p.micro)||p.micro>p.batch||p.batch>p.context||
     typeof p.flash!=='boolean'||!l.caches.includes(p.cache)||!p.flash&&p.cache!=='auto')continue
   if(choices.some(x=>Object.keys(p).every(k=>p[k]===x.plan[k])))continue
   choices.push({label,plan:p})
   if(verifiedPlan(status,p))break
 }
 return choices
}
export function operations({modal,dialog,field,btn,select,esc,t,post,error,get,play}){
 const send=data=>post('manager',data)
 const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
 const button=(key,css='')=>btn('op-'+key,t(key),css)
 const lookup=k=>dialog.querySelector('[data-action="op-'+k+'"]')
 const describe=p=>esc(p.model)+' · '+p.context+' · '+p.threads+'/'+p.blas+' T · '+p.batch+'/'+p.micro+' B · '+p.gpu+' GPU · FA '+(p.flash?t('yesFA'):t('noFA'))+' · KV '+esc(p.cache)
 const summary=p=>describe(p)+(p.swa===undefined?'':' · '+t('swaTitle')+' '+reserveText(p.swa,t))
 function bind(key,fn){
   const el=lookup(key)
   if(el)el.onclick=async e=>{
     e.stopPropagation()
     el.disabled=true
     try{await fn()}catch(err){error(err)}finally{el.disabled=false}
   }
 }
 async function open(note='',requested='',selected='',pair=null){
   const since=Date.now()
   modal(t('operate'),'<p class="opLoading" role="status">'+t('checking')+'</p>')
   const loading=dialog.querySelector('.opLoading')
   try{
     let status=await send({action:'status'})
     for(let i=0;status.changing&&i<160&&dialog.open&&loading.isConnected;i++){
       play?.report(status)
       const model=status.phase==='restoring'?status.active.model:requested||status.active.model
       loading.textContent=t(status.phase==='loading'?'loadingServer':status.phase)+' · '+model+' · '+
         Math.floor((Date.now()-since)/1000)+' s\n'+t('pleaseWait')
       await delay(3000)
       if(!dialog.open||!loading.isConnected){play?.report({});return}
       status=await send({action:'status'})
     }
     if(!dialog.open||!loading.isConnected){play?.report(status);return}
     play?.report(status)
     if(pair?.done){
       if(!verifiedPlan(status,pair.plan)||status.phase!=='applied'||
          !matchingPlans(pair.profile,status,play?.temp).some(x=>verifiedPlan(status,x.plan))){
         display(status,t('refreshPlan'),'')
         return
       }
       await pair.done()
       return
     }
     if(pair&&verifiedPlan(status,pair.plan)&&status.phase==='applied'&&
        compatibleProfiles(get(),status,pair.plan,play.temp).some(p=>p.id===pair.id)){
       await play.use(pair.id)
       note=t('paired')
     }
     if(dialog.open&&loading.isConnected)display(status,note,selected)
   }catch(e){if(loading.isConnected)loading.textContent=t(e.message);play?.report(null)}
 }
 function display(s,note,selected){
   const {models,active,limits,saved}=s
   const blocked=!s.idle||s.changing||!s.verified||s.phase==='manualRecovery'
   const modelList=Object.keys(models).map(n=>[n,t(s.verified&&models[n].identifier===s.reported?'loadedNow':'availableOnly')+' · '+n])
   const list=Object.keys(saved)
   const affected=get().profiles.filter(p=>p.text.replace(/\/$/,'')===s.target)
   const different=affected.filter(p=>p.model&&p.model!==s.reported)
   const label=(k,input)=>'<div>'+input+'<small>'+t(k+'Info')+'</small></div>'
   const options=values=>values.map(v=>[String(v),String(v)])
   const n=k=>label(k,field(k,active[k],'number','op'+k))
   const pick=(k,values)=>label(k,select(k,String(active[k]),values,'op'+k))
   const supported=Number.isInteger(limits.swaMax)&&limits.swaMax>0
   const reserve=supported?'<div>'+select('swaEnabled',active.swa?'on':'off',[['off',t('swaOff')],['on',t('swaOn')]],'swaTitle')+
     '<small>'+t('swaInfo')+'</small></div><div>'+field('swaSize',active.swa||'','number','swaAmount')+
     '<small class="swaLimit"></small></div>':'<small>'+t('swaUnavailable')+'</small>'
   const header='<div class="notice modelStatus"><b>'+t(s.verified?'loadedNow':'notVerified')+'</b><br>'+esc(s.reported||t('notSet'))+
     '<br>'+esc(s.target)+' · '+esc(s.mode)+' · '+t(s.changing?s.phase:!s.verified?'notVerified':s.idle?'readyShort':'busyShort')+
     '<br>'+t('opcontext')+' '+active.context+' · '+t('opgpu')+' '+active.gpu+
     (limits.swaMax===undefined?'':'<br>'+t('swaLive')+' · '+reserveText(s.changing?null:s.liveSwa,t))+'</div>'
   modal(t('operate'),'<div class="profileForm operation">'+header+
     (play?'<p>'+t('wanted')+' · '+esc(play.wanted())+'</p>':'')+
     '<p role="status">'+esc(note||t(!s.verified&&s.phase==='applied'?'notVerified':s.phase))+'</p>'+
     (s.verified&&different.some(p=>!play||p.id===play.id())?'<p>'+t('otherId')+' '+esc(different.filter(p=>!play||p.id===play.id()).map(p=>p.name).join(', '))+'</p>':'')+button('checkAgain')+
     '<h3>'+t('opsProfiles')+'</h3>'+select('pick','',[['',t('fromActive')],['base',t('factory')],...list.map((x,i)=>[String(i),x])],'pickOperating')+
     '<div class="row">'+field('opName','','text','opsName')+button('saveOp')+button('removeOp','danger')+'</div>'+
     select('model',active.model,modelList,'availableFile')+'<small>'+t('selectionOnly')+'</small><small class="bounds"></small>'+
     (play?'<div class="pairing"></div>'+button('pairOnly')+'<small>'+t('pairInfo')+'</small>':'')+
     '<details class="styleFields"><summary>'+t('performance')+'</summary><div class="grid">'+
     n('context')+n('gpu')+n('threads')+n('blas')+pick('batch',options(limits.batches))+pick('micro',options(limits.batches))+
     pick('flash',[['true',t('yesFA')],['false',t('noFA')]])+pick('cache',options(limits.caches))+
     reserve+'</div><small class="invalidOp" role="alert"></small></details><p>'+t('sharedService')+'</p><div class="row">'+button('applyOp','primary')+
     (s.previous?button('undoOp'):'')+'</div><small class="planCheck"></small></div>',null,'save',true)
   const form=dialog.querySelector('form'),el=k=>form.elements.namedItem(k)
   let unavailable=active.swa
   const amount=()=>!supported?unavailable:el('swaEnabled').value==='off'?0:Number(el('swaSize').value)||NaN
   const read=()=>Object.fromEntries(Object.keys(active).map(k=>[k,k==='swa'?amount():k==='flash'?el(k).value==='true':
     ['cache','model'].includes(k)?el(k).value:Number(el(k).value)]))
   function pairing(plan){
     const options=compatibleProfiles(get(),s,plan,play.temp)
     const chosen=options.find(p=>p.id===play.id())||options[0]
     return select('pairedId',chosen?.id||'',options.length?options.map(p=>[p.id,p.name]):[['',t('noPair')]],'mainProfile')
   }
   let lastPair=''
   function check(){
     const p=read(), spec=models[p.model]
     if(supported){
       const size=el('swaSize')
       size.disabled=el('swaEnabled').value!=='on'
       size.min=1
       size.max=Math.min(limits.swaMax,p.context)
       form.querySelector('.swaLimit').textContent=t('swaAmount')+' · 1–'+size.max
     }
     let issue=!spec?'modelUnavailable':!Number.isInteger(p.context)||p.context<limits.minContext||p.context>spec.context||
       !Number.isInteger(p.gpu)||p.gpu<0||p.gpu>spec.layers||
       [p.threads,p.blas].some(x=>!Number.isInteger(x)||x<1||x>limits.threads)?'outOfRange':
       !reserveOK(limits,p)?'swaRange':p.micro>p.batch||p.batch>p.context?'batchRange':!p.flash&&p.cache!=='auto'?'kvConflict':''
     form.querySelector('.bounds').textContent=spec?t('opcontext')+' '+limits.minContext+'–'+spec.context+
       ' · GPU 0–'+spec.layers+' · Threads 1–'+limits.threads+' · '+(spec.bytes/1073741824).toFixed(2)+' GiB':''
     const same=Object.keys(active).every(k=>active[k]===p[k])
     if(play){
       const key=JSON.stringify([p.model,p.context])
       if(lastPair!==key){
         form.querySelector('.pairing').innerHTML=pairing(p)
         lastPair=key
       }
       lookup('pairOnly').disabled=blocked||!same||!el('pairedId').value||el('pairedId').value===play.id()
       if(!el('pairedId').value)issue='noPair'
     }
     form.querySelector('.invalidOp').textContent=issue?t(issue):''
     form.querySelector('.planCheck').textContent=t(issue||(blocked?'notIdle':same?'noRestart':'needsRestart'))
     lookup('applyOp').disabled=!!issue||blocked||same
     lookup('saveOp').disabled=!!issue||!el('opName').value.trim()
     lookup('removeOp').disabled=!list.includes(el('opName').value.trim())
     if(lookup('undoOp'))lookup('undoOp').disabled=blocked||!reserveOK(limits,s.previous)
   }
   function preview(plan,undo){
     const pairs=play?compatibleProfiles(get(),s,plan,play.temp):[]
     const chosen=play&&(undo?pairs[0]:pairs.find(p=>p.id===el('pairedId').value))
     if(play&&!chosen)return error(Error('noPair'))
     const conflict=affected.filter(p=>p.budget>plan.context)
     const mismatch=affected.filter(p=>p.model&&p.model!==models[plan.model]?.identifier)
     modal(t('needsRestart'),'<div class="operation"><h3>'+t('fromActive')+'</h3>'+summary(active)+
       '<h3>'+t('planned')+'</h3>'+summary(plan)+'<p>'+t('sharedService')+'</p>'+
       (conflict.length?'<p class="notice">'+t('overBudget')+' '+esc(conflict.map(p=>p.name).join(', '))+'</p>':'')+
       (chosen?'<p class="notice">'+t('mainProfile')+' → '+esc(chosen.name)+' · '+t('pairInfo')+'</p>':
         mismatch.length?'<p class="notice">'+t('otherId')+' '+esc(mismatch.map(p=>p.name).join(', '))+'</p>':'')+
       '<p>'+t('restartHelp')+'</p></div>',async()=>{
       await send({action:undo?'undo':'apply',expected:active,plan,confirm:true})
       play?.report({...s,phase:'loading',changing:true,verified:false})
       await open('',plan.model,'',chosen?{plan,id:chosen.id}:null)
     },'restartOp')
   }
   function setReserve(value){
     unavailable=value
     if(!supported)return
     el('swaEnabled').value=value?'on':'off'
     el('swaSize').value=value||''
   }
   el('pick').onchange=()=>{
     const k=el('pick').value,name=list[Number(k)]
     const p=k===''?active:k==='base'?s.factory:saved[name]
     el('opName').value=k===''||k==='base'?'':name
     for(const key of Object.keys(active))if(key!=='swa')el(key).value=String(p[key])
     setReserve(p.swa)
     check()
   }
   el('model').onchange=()=>{
     if(supported)setReserve(0)
     const spec=models[el('model').value]
     el('context').value=Math.min(spec.context,Number(el('context').value))
     el('gpu').value=Math.min(spec.layers,Number(el('gpu').value))
     check()
   }
   form.oninput=check
   form.onchange=check
   bind('pairOnly',async()=>{
     const id=el('pairedId').value
     const live=await send({action:'status'})
     if(!dialog.open||!form.isConnected)return
     play.report(live)
     if(!live.idle||!verifiedPlan(live,active)||!compatibleProfiles(get(),live,active,play.temp).some(p=>p.id===id))throw Error('refreshPlan')
     await play.use(id)
     display(live,t('paired'),'')
   })
   bind('checkAgain',()=>open())
   bind('saveOp',async()=>{
     const name=el('opName').value.trim()
     if(list.includes(name)&&!confirm(t('replaceOp')))return
     await send({action:'save',plan:read(),name})
     await open(t('savedOnly'),'',name)
   })
   bind('removeOp',async()=>{
     const name=el('opName').value.trim()
     if(!confirm(t('removeSaved')+' '+name))return
     await send({action:'remove',name})
     await open()
   })
   bind('applyOp',()=>preview(read(),false))
   bind('undoOp',()=>preview(s.previous,true))
   if(selected&&list.includes(selected)){
     el('pick').value=String(list.indexOf(selected))
     el('pick').onchange()
   }else check()
 }
 return open
}
