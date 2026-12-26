import {attachHelp,describeProbe,listModels} from './setup.js'
import {operations,matchingPlans,verifiedPlan,reserveText} from './operations.js'
// Only portable profile data crosses the file boundary. Never spread a settings object here.
const defaults={name:'',description:'',server:'',adapter:'kobold',text:'',model:'',
 budget:4096,length:160,narratorLength:160,temperature:.75,top_p:.92,
 top_k:null,min_p:null,repeat_penalty:null,thinking:'auto',template:'',instructions:'',narratorInstructions:''}
const extra=['top_k','min_p','repeat_penalty']
const numeric=['budget','length','narratorLength','temperature','top_p',...extra]
export function portable(source){
 const p={}
 for(const [key,value] of Object.entries(defaults)){
   const v=Object.hasOwn(source,key)?source[key]:value
   if(numeric.includes(key)?!(Number.isFinite(v)||(extra.includes(key)&&v===null)):typeof v!=='string')throw Error('badProfile')
   p[key]=v
 }
 if(p.text){
   const url=new URL(p.text)
   if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.search||url.hash)throw Error('badAddress')
   p.text=url.origin
 }
 if(!['kobold','openai','llama'].includes(p.adapter)||!['auto','on','off'].includes(p.thinking))throw Error('badProfile')
 return p
}
export function manager({reportProbe,get,modal,field,toggle,select,t,btn,esc,uid,post,pick,dialog,save,error,rememberParent,finishChild}){
 const find=id=>get().profiles.find(p=>p.id===(id||get().defaultProfile))
 const target=p=>[p.server,p.text,p.model].filter(Boolean).map(esc).join(' · ')||t('notSet')
 function choice(id=''){
   const cfg=get(), options=[['',t('useDefault')+' · '+find().name],...cfg.profiles.map(p=>[p.id,p.name])]
   if(id&&!find(id))options.push([id,t('missingProfile')])
   return '<div class="modelChoice">'+select('profileId',id,options,'mainProfile')+'<small class="profileTarget">'+status(find(id))+'</small></div>'
 }
 function status(p){
   return p?target(p)+' · '+t(p.temporary?'tempOK':'onlyPermanent')+'<br>'+t('noSwitch'):t('missingProfile')
 }
 function bindChoice(){
   const el=dialog.querySelector('[name=profileId]')
   el.onchange=()=>{dialog.querySelector('.profileTarget').innerHTML=status(find(el.value))}
 }
 function requireProfile(id,temp){
   const p=find(id)
   if(!p)throw Error('missingProfile')
   if(temp&&!p.temporary)throw Error('tempBlocked')
 }
 const auth=()=>get().protected?field('current','','password'):''
 const action=(key,title=key,style='')=>btn('profile-'+key,t(title),style)
 function on(key,fn){
   const button=dialog.querySelector('[data-action="profile-'+key+'"]')
   if(button)button.onclick=async e=>{
     e.stopPropagation()
     button.disabled=true
     try{await fn()}catch(err){error(err)}finally{button.disabled=false}
   }
 }
 async function center(play){
   const cfg=get(),scope=play?'scopeHere':'scopeGlobal'
   modal(t('models'),'<p role="status" class="checkingHub">'+t('checking')+'</p>')
   const marker=dialog.querySelector('.checkingHub')
   const status=cfg.manage?await post('manager',{action:'status'}).catch(()=>null):null
   if(!dialog.open||!marker.isConnected)return
   if(cfg.manage)play?.report(status)
   const ready=status?.verified&&!status.changing,loaded=ready&&status.reported
   const here=p=>status&&p.text.replace(/\/$/,'')===status.target
   const label=p=>p.name+' · '+(p.model||p.server||t('notSet'))
   const state=!cfg.manage?'externalOnly':!status?'adminDown':status.changing?'loadingServer':
     status.phase==='manualRecovery'?'manualRecovery':!ready?'notVerified':status.idle?'readyShort':'busyShort'
   const blocked=!ready||!status.idle||status.phase==='manualRecovery'
   const options=cfg.profiles.map(p=>matchingPlans(p,status,play?.temp))
   const names=Object.entries(status?.models||{}).map(([file,m])=>{
     const p=cfg.profiles.find(x=>here(x)&&x.model===m.identifier)
     return '<li>'+esc(p?label(p):file)+' · '+t(m.identifier===loaded?'loadedNow':'availableOnly')+'</li>'
   }).join('')
   const open=operations({get,modal,dialog,field,btn,select,esc,t,post,error,play})
   const heading='<div class="statusSummary"><b>'+t(loaded?'loadedNow':'serverNow')+' · '+esc(loaded||t(state))+'</b>'+
     (loaded?'<small>'+esc(status.mode?.toUpperCase())+' · '+t(state)+'</small>':'')+
     '<div>★ '+t('defaultProfile')+' · '+esc(label(find()))+'</div>'+
     (play?'<div>'+t('wanted')+' · '+esc(play.wanted())+' · '+t(play.fixed()?'fixedHere':'useDefault')+'</div>':'')+
     (names?'<details><summary>'+t('availableList')+'</summary><ul>'+names+'</ul></details>':'')+'</div>'
   modal(t('models'),'<div class="hubModels modelChoice">'+heading+
     (!cfg.text?btn('setup',t('setupTitle'),'primary'):'')+
     '<div class="row">'+(cfg.manage?action('refresh','checkAgain'):'')+(play?action('follow','useDefault'):'')+btn(play?'storyRoutes':'globalRoutes',t(play?'storyRoutes':'globalRoutes'))+'</div>'+
     '<small>'+t(play?'storyProfileHint':cfg.manage?'useServerOnly':'setupUnverified')+'</small>'+
     cfg.profiles.map((p,i)=>{
       const plans=options[i],same=plans.length&&verifiedPlan(status,plans[0].plan)
       const isManaged=here(p)&&p.adapter==='kobold'
       const reason=play?.temp&&!p.temporary?'tempBlocked':isManaged&&blocked?'notIdle':
         isManaged&&!plans.length?'noPlan':same?'noRestart':plans.length?'needsRestart':'manualServer'
       const permitted=(!play?.temp||p.temporary)&&!!p.text&&(isManaged?!blocked&&plans.length:!!play)
       return '<section class="modelRow"><b>'+esc(p.name)+'</b> '+(p.id===cfg.defaultProfile?'★ ':'')+
         (here(p)&&loaded&&p.model===loaded?'<span class="tagged">'+t('loadedNow')+'</span>':'')+
         '<small>'+esc(p.model||p.server||t('notSet'))+'</small><small>'+t(reason)+'</small><div class="row">'+
         (permitted?action('now'+i,plans.length?'useNow':'chooseOnly','primary'):'')+
         action('details'+i,'settings')+(p.id!==cfg.defaultProfile?action('default'+i,'useProfile'):'')+action('test'+i,'probe')+
         '</div><output role="status"></output></section>'
     }).join('')+'<div class="row">'+action('advanced','expertProfiles')+(cfg.manage?action('admin','operate'):'')+'</div></div>',null,'save',true)
   on('refresh',()=>center(play))
   on('advanced',()=>{rememberParent();list()})
   on('admin',()=>{rememberParent();return open()})
   const prefer=async id=>{if(play)await play.use(id);finishChild();await center(play)}
   const choose=(p,follow=false)=>{
     requireProfile(p.id,play?.temp)
     const plans=options[cfg.profiles.indexOf(p)]
     const restart=plans.length&&!verifiedPlan(status,plans[0].plan)
     rememberParent()
     const affected=restart?cfg.profiles.filter(q=>here(q)&&q.model!==p.model).map(q=>q.name):[]
     const text=restart?t('sharedService')+' '+t('recoveryHint'):plans.length?t('noRestart'):t('manualServer')
     modal(t(restart?'needsRestart':plans.length?'useNow':'chooseOnly'),'<div class="modelChoice"><h3>'+esc(p.name)+'</h3><small>'+target(p)+'</small>'+
       '<p>'+t(scope)+' · '+t(play?'storyProfileHint':cfg.manage?'useServerOnly':'setupUnverified')+'</p><p>'+text+'</p>'+
       (affected.length?'<p>'+t('otherId')+' '+esc(affected.join(', '))+'</p>':'')+
       (plans.length>1?select('plan','',[[ '',t('choose')],...plans.map((x,i)=>[String(i),x.label||t('factory')])],'pickOperating'):'')+
       (plans.length?'<details><summary>'+t('expertCategory')+'</summary>'+plans.map(x=>'<p>'+esc(x.label??t('factory'))+' · '+esc(x.plan.model)+' · '+x.plan.context+' · '+x.plan.gpu+' GPU'+
         (x.plan.swa===undefined?'':' · '+t('swaTitle')+' '+reserveText(x.plan.swa,t))+'</p>').join('')+'</details>':'')+'</div>',async d=>{
       const id=follow?'':p.id
       if(!plans.length)return prefer(id)
       const choice=plans.length===1?plans[0]:plans[Number.parseInt(d.plan,10)]
       if(!choice)throw Error('choose')
       const confirmation=dialog.querySelector('form')
       const live=await post('manager',{action:'status'})
       play?.report(live)
       if(!dialog.open||!confirmation.isConnected||
          !live.idle||live.phase==='manualRecovery'||!verifiedPlan(live,status.active)||
          !matchingPlans(p,live,play?.temp).some(x=>Object.keys(choice.plan).every(k=>choice.plan[k]===x.plan[k])))
         throw Error('refreshPlan')
       if(!restart)return prefer(id)
       const result=await post('manager',{action:'apply',expected:live.active,plan:choice.plan,confirm:true})
       if(!result.started)throw Error('refreshPlan')
       play?.report({...live,verified:false,changing:true,phase:'loading'})
       await open('',choice.plan.model,'',{plan:choice.plan,profile:p,done:()=>prefer(id)})
     },restart?'restartOp':plans.length?'useNow':'chooseOnly')
   }
   if(play)on('follow',()=>{
     requireProfile('',play.temp)
     rememberParent()
     modal(t('useDefault'),'<p>'+esc(find().name)+'</p><p>'+t('storyProfileHint')+' '+t('noSwitch')+'</p>',()=>prefer(''))
   })
   cfg.profiles.forEach((p,i)=>{
     on('now'+i,()=>choose(p))
     on('test'+i,()=>probe(p,dialog.querySelectorAll('.modelRow output')[i]))
     on('details'+i,()=>{rememberParent();edit(p,false,()=>{finishChild();return center(play)})})
     on('default'+i,()=>{
       rememberParent()
       modal(t('useProfile'),'<p>'+esc(p.name)+'</p><p>'+t('scopeGlobal')+' · '+t('useHint')+' '+t('noSwitch')+'</p>'+auth(),async d=>{
         await save({defaultProfile:p.id},d.current)
         finishChild()
         await center(play)
       },'useProfile')
     })
   })
 }
 function list(selected=''){
   const cfg=get()
   modal(t('models'),'<div class="modelChoice"><p>'+t('noSwitch')+'</p><div class="row">'+
     action('new','newProfile','primary')+action('import','import')+btn('globalRoutes',t('globalRoutes'))+(cfg.manage?action('server','operate'):'')+'</div>'+
     cfg.profiles.map((p,i)=>'<section class="modelRow'+(selected===p.id?' savedRow':'')+'"><b>'+esc(p.name)+'</b> '+(p.id===cfg.defaultProfile?'<span class="tagged">★ '+t('defaultProfile')+'</span>':'')+
     '<small>'+target(p)+'</small><small>'+esc(p.description)+'</small><div class="row">'+
     action('edit'+i,'edit')+action('probe'+i,'probe')+action('copy'+i,'duplicate')+action('export'+i,'export')+
     (p.id===cfg.defaultProfile?'':action('use'+i,'useProfile')+action('delete'+i,'delete','danger'))+
     '</div><output role="status"></output></section>').join('')+'</div>',null,'save',true)
   dialog.querySelector('.savedRow button')?.focus()
   if(cfg.manage)on('server',()=>{rememberParent();return operations({modal,dialog,field,btn,select,esc,t,post,error,get})()})
   const child=(p,imported=false)=>{
     rememberParent()
     edit(p,imported,()=>{finishChild();list(p.id)})
   }
   on('new',()=>child({...defaults,id:uid()}))
   on('import',()=>pick('.json',async file=>{
     try{
       if(file.size>65536)throw Error('badProfile')
       const data=JSON.parse(await file.text())
       if(data.format!=='rpffree-main-1'||!data.profile)throw Error('badProfile')
       if(dialog.open&&dialog.querySelector('.modelRow'))child({...portable(data.profile),id:uid()},true)
     }catch{error(Error('badProfile'))}
   }))
   cfg.profiles.forEach((p,i)=>{
     on('edit'+i,()=>child(p))
     on('probe'+i,()=>probe(p,dialog.querySelectorAll('.modelRow output')[i]))
     on('copy'+i,()=>child({...p,id:uid(),name:p.name.slice(0,75)+' (2)',temporary:false}))
     on('export'+i,()=>{
       if(!confirm(t('profileWarning')))return
       const blob=new Blob([JSON.stringify({format:'rpffree-main-1',profile:portable(p)},null,2)],{type:'application/json'})
       const a=document.createElement('a')
       a.href=URL.createObjectURL(blob);a.download='RPfFree-'+p.name+'.json';a.click()
       setTimeout(()=>URL.revokeObjectURL(a.href),1000)
     })
     for(const op of ['use','delete'])on(op+i,()=>{
       const remove=op==='delete'
       rememberParent()
       modal(t(remove?'delete':'useProfile'),'<p class="modelChoice"><b>'+esc(p.name)+'</b><br>'+target(p)+'</p><p>'+
         t(remove?'removeModel':'useHint')+'</p>'+auth(),async d=>{
           await save(remove?{profiles:cfg.profiles.filter(x=>x.id!==p.id)}:{defaultProfile:p.id},d.current)
           finishChild()
           list()
         },remove?'delete':'useProfile')
     })
   })
 }
 async function probe(p,box){
   box.textContent=t('checking')
   try{
     const r=await post('probe',{profile:p})
     if(box.textContent!==t('checking'))return
     box.textContent=describeProbe(r,p,t)
     reportProbe?.(p,r)
       listModels(box,r,box.closest('.profileForm')?.querySelector('[name=model]'),t)
   }catch(e){if(box.textContent===t('checking'))box.textContent=t(e.message)}
 }
 function edit(p,imported=false,back){
   const help=(key,html)=>'<div>'+html+'<small>'+t(key+'Tip')+'</small></div>'
   const input=(key,type='text',title=key)=>help(key,field(key,p[key]??'',type,title))
   const num=k=>input(k,'number',k==='top_p'?'Top P':k)
   const grid=(...fields)=>'<div class="grid">'+fields.join('')+'</div>'
   const cfg=get()
   modal(t('mainProfile'),'<div class="profileForm"><small>'+t('scopeGlobal')+' · '+t('profileScope')+'</small>'+(imported?'<p class="notice">'+t('importHint')+'</p>':'')+
     grid(help('profileName',field('name',p.name)),input('server'))+input('description','area')+
     '<h3>'+t('connection')+'</h3>'+grid(help('adapter',select('adapter',p.adapter,[['kobold','KoboldCpp'],['llama','llama.cpp'],['openai','OpenAI API']])),input('model'))+
     input('text','url')+action('check','probe')+'<output role="status"></output>'+
     toggle('temporary',p.temporary,'tempAllow')+'<small>'+t('privacyModel')+'</small>'+
     '<details class="styleFields"><summary>'+t('localProfile')+'</summary>'+num('budget')+
     input('instructions','area','modelInstructions')+input('narratorInstructions','area')+input('template','area')+'</details>'+
     '<details class="styleFields"><summary>'+t('apiModel')+'</summary>'+grid(...numeric.filter(k=>k!=='budget').map(num),
     help('thinking',select('thinking',p.thinking,[['auto',t('serverDefault')],['on',t('thinkOn')],['off',t('thinkOff')]])))+
     '<small class="capabilities"></small></details><details class="styleFields"><summary>'+t('serverOnly')+'</summary><p>'+
     t('serverInfo')+'</p></details>'+toggle('primary',p.id===cfg.defaultProfile,'useProfile')+'<small>'+t('useHint')+'</small>'+
     auth()+'</div>',async d=>{
       const item=read(d)
       if((item.text!==p.text||imported)&&item.text&&!confirm(t('sendTarget')+'\n'+item.text))throw Error('notSaved')
       const rows=cfg.profiles.slice(),index=rows.findIndex(x=>x.id===item.id)
       rows[index<0?rows.length:index]=item
       await save({profiles:rows,defaultProfile:d.primary?item.id:cfg.defaultProfile},d.current)
       if(back)await back()
       else list(item.id)
     },'save',true)
   const form=dialog.querySelector('form'),el=k=>form.elements.namedItem(k)
   if(p.id===cfg.defaultProfile)el('primary').disabled=true
   const box=form.querySelector('output')
   function read(d){
     const result={id:p.id,temporary:!!d.temporary}
     for(const k of Object.keys(defaults)){
       if(numeric.includes(k))result[k]=(d[k]??'')===''?null:Number(d[k])
       else result[k]=d[k]??defaults[k]
     }
     return result
   }
   function sync(){
     const basic=el('adapter').value==='openai'
     for(const k of extra)el(k).disabled=basic
     el('thinking').disabled=basic||!!el('template').value
     form.querySelector('.capabilities').textContent=t(basic?'basicApi':el('template').value?'rawApi':'extraApi')
   }
   sync()
   form.oninput=e=>{
     box.textContent=''
     if(['text','adapter','model','template'].includes(e.target.name))el('temporary').checked=false
     sync()
   }
   attachHelp(form,t)
   on('check',()=>{if(!el('text').value.trim()){el('text').focus();box.textContent=t('setupNoAddress');return}
     return probe(read(Object.fromEntries(new FormData(form))),box)})
 }
 return {center,list,choice,bindChoice,requireProfile}
}
