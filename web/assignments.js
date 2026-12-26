import {enabled,entitled,roster} from './life.js'

export const tasks=['actor','phase','relation']
const codes={actor:['first','second'],phase:['plan','ongoing','done','stopped'],relation:['apology','help','conflict','thanks','closeness','distance']}
const defaults={mode:'rules',profile:'',budget:1536,tokens:32,seconds:20,auto:false,fallback:true}
export const settingsFor=(cfg,s,k)=>s?.assignments?.tasks?.[k]||cfg.assignments?.tasks?.[k]||defaults

export function selectedProfile(cfg,s,id){
 const main=s?.profileId||cfg.defaultProfile
 if(!s||!id)return main
 const c=s.cast.find(x=>x.id===id)
 const key=id==='narrator'?'narrator':c?.guest||c?.dynamic?'guests':'cast'
 const local=s.assignments?.roles||{},global=cfg.assignments?.roles||{}
 const person='person:'+id
 const value=(c&&local[person])||local[key]||(c&&!c.guest&&!c.dynamic&&global[person])||global[key]
 return !value||value==='main'?main:value
}

// Only one public, visible source. No notes, OOC, portraits, personal goals or secondary history.
export function candidate(s,index,k){
 const m=s.messages[index]
 if(!m?.text||m.limits?.length||m.private||m.thought||m.pic||s.circle||['ooc','image'].includes(m.role)||
    (k==='relation'&&!enabled(s,'bonds')))return
 const quote=m.text.trim()
 if(!quote||quote.length>400||quote.includes('\n'))return
 let names=[],people=[]
 if(k!=='phase'){
   const terms=quote.match(/[\p{L}’'-]+/gu)||[]
   const all=roster(s)
   for(const name of terms){
     const found=all.filter(p=>p.name.split(' ')[0]===name)
     if(!found.length||names.includes(name))continue
     if(found.length!==1||!entitled(m,found[0].id)||found[0].mode==='away')return
     names.push(name);people.push(found[0].id)
   }
   if(names.length!==2)return
 }
 const no=/\b(?:nicht|kein\p{L}*|vielleicht|wenn|ob|könnte|würde|angeblich|gestern)\b|[?„"“«»]/iu.test(quote)
 let rule=''
 if(k==='phase'){
   if(!no){
     const hits=[[/\b(?:will|möchte|plane|plant)\b/iu,'plan'],[/\b(?:beginne|beginnt|im Gange)\b/iu,'ongoing'],
       [/\b(?:fertig|abgeschlossen|beendet|erledigt)\b/iu,'done'],[/\b(?:abgebrochen|abgesagt)\b/iu,'stopped']]
       .filter(([rx])=>rx.test(quote))
     if(hits.length===1)rule=hits[0][1]
   }
 }else if(k==='actor'){
   if(!no&&new RegExp('^\\*?'+names[0]+' (?:nimmt|öffnet|trägt|legt|gibt|hilft) [^.,;!?*]+[.!*]*$','u').test(quote))rule='first'
 }else{
   // Do not guess the direction of a passive, reversed or multi-party encounter.
   const pair=quote.replace(/^\*|\*$/g,'')
   if(no||!pair.startsWith(names[0]+' ')||!pair.includes(' '+names[1])||
      /\b(?:von|durch|wurde|wird|hatte|sie|er|und|aber)\b|[,;]|[.!]\s/iu.test(pair))return
   const verb=pair.split(' ')[1]
   rule=new Map([['hilft','help'],['dankt','thanks'],['beschimpft','conflict']]).get(verb)||''
   if(!rule&&!/ (?:bietet|reicht|stützt|entschuldigt|bittet|überlässt|widerspricht|streitet|bedankt|entlastet|springt|verteidigt|nimmt|erleichtert|rettet|steht|greift|öffnet sich|distanziert sich|nähert sich|meidet|schätzt|bewundert|scheut) /u.test(pair))return
 }
 const trigger=k==='phase'?/\b(?:vorhaben|will|beginnt|möchte|abgeschlossen|fertig|sobald|beinahe|gerade|letzten|liegen|beendet|erledigt|pausiert|wartet|übrig|braucht|fehlt|weiter|abgebrochen|unterbricht|schafft|schon|geschafft)\b/iu.test(quote):
   k==='relation'||/\b(?:sie|er|ihm|ihr|dessen|diese|jene)\b/iu.test(quote)
 return {task:k,source:index,quote,names,people,rule,trigger}
}

export function accepts(s,src,out,id,profile){
 const now=candidate(s,src.source,src.task)
 return !!now&&JSON.stringify(now)===JSON.stringify(src)&&out.id===id&&out.source===src.source&&
   out.profile===profile&&out.task===src.task&&[...codes[src.task],'unknown'].includes(out.code)
}

export function assignments({get,protectedUI,story,library,modal,dialog,field,btn,select,t,toggle,esc,uid,post,save,saveGlobal,error,origin}){
 let revision=0,current=null,result=null
 const label=k=>t('review_'+k)
 const lookup=id=>get().profiles.find(p=>p.id===id)
 const profileName=p=>[p.name,p.model||t('notVerified'),p.text,p.temporary?t('tempOK'):t('onlyPermanent')].join(' · ')
 const name=k=>'route_'+k
 const status=()=>current?t('reviewBusy'):result?t('reviewReady'):''
 const draw=()=>{
   for(const el of document.querySelectorAll('.reviewStatus'))el.textContent=status()
   const box=dialog.querySelector('.reviewResult')
   if(box)box.innerHTML=details()
 }
 function invalidate(){
   revision++
   const job=current
   current=result=null
   if(job){
     clearTimeout(job.timer)
     if(job.controller){
       job.controller.abort()
       post('cancel',{id:job.id}).catch(()=>{})
     }
   }
   draw()
 }
 function settings(local){
   const cfg=get(),s=local?story():null
   const prior=local&&dialog.querySelector('[name=reviewTask]')
   const position=prior&&{task:prior.value,source:dialog.querySelector('[name=reviewSource]').value,
     top:dialog.querySelector('section').scrollTop}
   const saved=(s||cfg).assignments||{}
   const people=local?s.cast:library()
   const options=cfg.profiles.map(p=>[p.id,profileName(p)])
   const choices=[['',t(local?'inheritRoute':'autoRoute')],['main',t('mainForStory')],...options]
   const pick=(key,title)=>{
     const v=saved.roles?.[key]||''
     return select(name(key),v,v&&!choices.some(([id])=>id===v)?[...choices,[v,t('missingProfile')]]:choices,title)
   }
   const roles=['narrator','cast','guests']
   const peopleHtml=people.map(c=>{
     const key='person:'+c.id
     roles.push(key)
     return pick(key,esc(c.name)+(c.guest||c.dynamic?' · '+t('extra'):''))
   }).join('')
   const blocks=tasks.map(k=>{
     const x=settingsFor(cfg,s,k),key='r_'+k+'_'
     const inherit=local&&!saved.tasks?.[k]
     const modes=['off','rules','main','helper','hybrid'].map(v=>[v,label(v)])
     if(local)modes.unshift(['',t('inheritRoute')+' · '+label(settingsFor(cfg,null,k).mode)])
     const nums=['budget','tokens','seconds'].map(n=>field(key+n,x[n],'number','review_'+n)).join('')
     return '<details class="taskBlock"><summary>'+label(k)+' · '+label(x.mode)+'</summary>'+
       '<p>'+label(k+'Help')+'</p>'+select(key+'mode',inherit?'':x.mode,modes,'reviewMode')+'<small class="resolved"></small>'+
       '<div class="taskOptions"><div class="helperPick">'+select(key+'profile',x.profile,
       [['',t('choose')],...options],'reviewTarget')+'</div><div class="grid">'+nums+'</div>'+
       toggle(key+'fallback',x.fallback,'ruleFallback')+toggle(key+'auto',x.auto,'reviewAuto')+'</div></details>'
   }).join('')
   modal(t(local?'storyRoutes':'globalRoutes'),'<div class="assignment"><p>'+t(local?'routeStoryHelp':'routeGlobalHelp')+'</p>'+
    '<details open><summary>'+t('roleTargets')+'</summary>'+roles.slice(0,3).map(k=>pick(k,k==='guests'?'guestRoute':k)).join('')+
    (peopleHtml?'<details><summary>'+t('individual')+'</summary>'+peopleHtml+'</details>':'')+
    '<small class="routePreview"></small></details>'+
    '<h3>'+t('reviews')+'</h3><small>'+t('reviewHelp')+'</small>'+blocks+
    '<details><summary>'+t('reviewMode')+' · '+t('help')+'</summary><p>'+t('modeHelp')+'</p><p>'+t('limitHelp')+'</p></details>'+
    (!local&&protectedUI()?field('current','','password'):'')+'</div>',async d=>{
     const value={roles:{},tasks:{}}
     function allowed(id){
       const p=lookup(id)
       if(!p)throw Error('missingProfile')
       if(s?.temp&&!p.temporary)throw Error('tempBlocked')
     }
     for(const k of roles){
       const id=d[name(k)]
       if(!id)continue
       if(id!=='main')allowed(id)
       value.roles[k]=id
     }
     for(const k of tasks){
       const key='r_'+k+'_',mode=d[key+'mode']
       if(!mode)continue
       const x={...defaults,mode}
       if(['helper','hybrid'].includes(mode)){
         x.profile=d[key+'profile']
         allowed(x.profile)
       }
       if(['main','helper','hybrid'].includes(mode)){
         for(const [n,min,max] of [['tokens',8,128],['budget',512,8192],['seconds',1,90]]){
           x[n]=Number(d[key+n])
           if(!Number.isInteger(x[n])||x[n]<min||x[n]>max)throw Error('taskRange')
         }
         x.auto=!!d[key+'auto'];x.fallback=!!d[key+'fallback']
       }
       value.tasks[k]=x
     }
     if(s){
       s.assignments=value;await save()
       if(position&&s===story()&&dialog.open&&form.isConnected)inspect(position)
     }
     else await saveGlobal(value,d.current)
   },'save',true)
   const form=dialog.querySelector('form')
   const show=id=>lookup(id)?profileName(lookup(id)):t('missingProfile')
   const main=selectedProfile(cfg,s)
   function previewRoles(){
     const chosen=Object.fromEntries(roles.map(key=>[key,form.elements.namedItem(name(key)).value]))
     const draft={cast:people,profileId:main,assignments:{roles:chosen}}
     const effective=local?cfg:{...cfg,assignments:{}}
     const targets=new Map()
     function add(id,role){
       const p=lookup(id),key=p?JSON.stringify([p.adapter,p.text,p.model,!!p.temporary]):id
       if(!targets.has(key))targets.set(key,{p,profiles:new Map()})
       const group=targets.get(key).profiles
       if(!group.has(id))group.set(id,[])
       group.get(id).push(role)
     }
     add(main,t('mainForStory'))
     add(selectedProfile(effective,draft,'narrator'),t('narrator'))
     if(!local)for(const k of ['cast','guests'])add(!chosen[k]||chosen[k]==='main'?main:chosen[k],t(k==='cast'?'cast':'guestRoute'))
     for(const c of people)if(local||chosen['person:'+c.id])add(selectedProfile(effective,draft,c.id),c.name)
     form.querySelector('.routePreview').textContent=[...targets.values()].map(({p,profiles})=>{
       const rows=[...profiles].map(([id,items])=>(lookup(id)?.name||t('missingProfile'))+' → '+items.join(', '))
       if(p)rows.push([p.model||t('notVerified'),p.text,p.temporary?t('tempOK'):t('onlyPermanent')].join(' · '))
       return rows.join('\n')
     }).join('\n\n')
   }
   form.onchange=previewRoles;previewRoles()
   for(const [index,block] of [...dialog.querySelectorAll('.taskBlock')].entries()){
     const mode=block.querySelector('select')
     block.onchange=()=>{
       block.querySelector('.taskOptions').hidden=!['helper','main','hybrid'].includes(mode.value)
       block.querySelector('.helperPick').hidden=mode.value==='main'
       block.querySelector('summary').textContent=block.querySelector('summary').textContent.split(' · ')[0]+' · '+mode.selectedOptions[0].text
       const inherited=settingsFor(cfg,null,tasks[index])
       const selected=mode.value||inherited.mode
       const target=selected==='main'?main:mode.value?block.querySelector('.helperPick select').value:inherited.profile
       const remote=['helper','main','hybrid'].includes(selected)
       const shared=remote&&selected!=='main'&&lookup(target)?.text===lookup(main)?.text
       block.querySelector('.resolved').textContent=remote?show(target)+(shared?' · '+t('sameServer'):''):''
     }
     block.onchange()
   }
 }
 function details(){
   if(current)return '<p>'+t('reviewBusy')+'</p>'+btn('reviewStop',t('stop'))
   if(!result)return '<p>'+t('noReview')+'</p>'
   const {src,mode,out,model,reason,code,elapsed}=result
   const pair=src.task==='relation'?esc(src.names.join(' → '))+' · ':''
   const answer=src.task==='actor'&&['first','second'].includes(code)?esc(src.names[code==='first'?0:1]):label(code)
   return '<p>'+label(src.task)+' · '+label(mode)+' · '+elapsed+' s</p>'+
     (model?'<small>'+esc(model)+' · '+t('reported')+' '+esc(out?.reported||t('notVerified'))+'</small>':'')+
     '<p><b>'+pair+answer+'</b></p>'+(reason?'<p>'+esc(t(reason))+'</p>':'')+
     '<blockquote>'+esc(src.quote)+'</blockquote>'+origin(src.source)+'<p>'+t('proposalOnly')+'</p>'
 }
 async function run(s,src,x,job){
   if(current!==job||s!==story()||job.rev!==revision)return
   const start=performance.now(),cfg=get()
   const profile=x.mode==='main'?selectedProfile(cfg,s):x.profile
   const p=lookup(profile)
   const valid=()=>current===job&&story()===s&&job.rev===revision&&get()===cfg
   let code=src.rule||'unknown',reason='',mode='rules',out,model=''
   if(!src.rule&&x.mode!=='rules'&&(x.mode!=='hybrid'||src.trigger)){
     try{
       if(!p)throw Error('missingProfile')
       model=p.name
       if(s.temp&&!p.temporary)throw Error('tempBlocked')
       job.controller=new AbortController()
       job.timer=setTimeout(()=>{job.controller.abort();post('cancel',{id:job.id}).catch(()=>{})},x.seconds*1000)
       const reply=await post('review',{id:job.id,task:src.task,quote:src.quote,source:src.source,names:src.names,
         options:x,profileId:s.profileId||'',temporary:!!s.temp,profileRev:cfg.profileRev},job.controller.signal)
       if(!valid())return
       if(job.controller.signal.aborted||performance.now()-start>x.seconds*1000)throw Error('streamTimeout')
       if(!accepts(s,src,reply,job.id,profile))throw Error('badSuggestion')
       out=reply;mode=x.mode;code=out.code
       if(code==='unknown')throw Error('uncertainReview')
     }catch(e){
       if(!valid())return
       reason=e.name==='AbortError'?'streamTimeout':e.message
       mode=x.fallback?'fallback':'skipped'
       code='unknown'
     }finally{clearTimeout(job.timer)}
   }
   if(valid()){
     current=null
     result={src,mode,code,model,reason,out,elapsed:((performance.now()-start)/1000).toFixed(2)}
     draw()
   }
 }
 function schedule(first){
   const s=story()
   if(!s||s.circle||s.pendingGuest||current)return
   for(const k of tasks){
     const x=settingsFor(get(),s,k)
     if(!x.auto||!['helper','hybrid','main'].includes(x.mode))continue
     for(let i=first;i<s.messages.length;i++){
       const src=candidate(s,i,k)
       if(!src||src.rule||!src.trigger)continue
       const job=current={rev:revision,id:uid()}
       job.timer=setTimeout(()=>run(s,src,x,job),750)
       draw();return
     }
   }
 }
 function inspect(position){
   const s=story(),cfg=get()
   const choices=tasks.filter(k=>settingsFor(cfg,s,k).mode!=='off').map(k=>[k,label(k)])
   const off=tasks.filter(k=>settingsFor(cfg,s,k).mode==='off').map(label)
   const posts=s.messages.flatMap((m,i)=>m.text&&!m.private&&!m.thought&&!m.pic&&m.role!=='ooc'&&!s.circle?
     [[String(i),'#'+(i+1)+' · '+m.name+' · '+m.text.slice(0,48)]]:[]).reverse()
   modal(t('reviews'),'<div class="assignment"><div class="reviewResult" aria-live="polite">'+details()+'</div>'+
     (off.length&&!posts.length?'<small class="disabledReviews">'+off.join(', ')+' · '+t('reviewDisabled')+'</small>':'')+
     (posts.length?select('reviewTask',position?.task||choices[0]?.[0],tasks.map(k=>[k,label(k)+(off.includes(label(k))?' · '+label('off'):'')]),'reviewTask')+
       select('reviewSource',position?.source??posts[0][0],posts,'basis')+'<p class="reviewPreview"></p>'+btn('reviewRun',t('reviewRun'),'primary'):'<p>'+t('noSource')+'</p>')+
     btn('storyRoutes',t('storyRoutes'),'plain')+'</div>',null,'',true)
   const form=dialog.querySelector('form'),el=k=>form.elements.namedItem(k)
   if(!el('reviewTask'))return
   for(const option of el('reviewTask').options)option.disabled=settingsFor(cfg,s,option.value).mode==='off'
   if(position)el('reviewTask').value=position.task
   el('reviewTask').disabled=el('reviewSource').disabled=!choices.length
   function preview(){
     const k=el('reviewTask').value,x=settingsFor(cfg,s,k),src=candidate(s,Number(el('reviewSource').value),k)
     const p=lookup(x.mode==='main'?selectedProfile(cfg,s):x.profile)
     const local=src?.rule||x.mode==='rules'||x.mode==='hybrid'&&!src?.trigger
     const body=dialog.querySelector('.reviewPreview')
     body.classList.toggle('disabledReviews',x.mode==='off')
     if(x.mode==='off'){
       body.textContent=t('reviewDisabled')
       dialog.querySelector('[data-action=reviewRun]').disabled=true
       return {}
     }
     body.textContent=!src?t('noSource'):(local?label('rules'):label(x.mode)+' · '+(p?profileName(p):t('missingProfile')))+'\n'+src.quote
     dialog.querySelector('[data-action=reviewRun]').disabled=!src
     return {src,x}
   }
   form.onchange=preview;preview()
   if(position)dialog.querySelector('section').scrollTop=position.top
   dialog.querySelector('[data-action=reviewRun]').onclick=e=>{
     e.stopPropagation()
     if(current)return
     const {src,x}=preview()
     if(!src)return
     invalidate()
     const job=current={rev:revision,id:uid()}
     draw();run(s,src,x,job).catch(error)
   }
 }
 return {settings,invalidate,inspect,schedule,status}
}
