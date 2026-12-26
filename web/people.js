import {certainty,switches,enabled,roster,who,timeline,annotate,lastEncounter,tones,entitled,bondView,changes,perceived} from './life.js'
import {setPresence} from './memory.js'
import {knownCast} from './guests.js'

// These controls edit either a library form or its independent story copy.
export function peopleTools({getStory,library,modal,btn,t,field,toggle,select,esc,persist,render,origin,dialog}){
 const options=(value,memory=false)=>{
   const keys=memory?['knowledge','meaning','diary','threads','recentDone','awayPlace','plausibility']:
     ['bonds','automatic','autonomy','motives','growth','chart','liveBonds','flash']
   return '<div class="grid">'+keys.map(k=>
     '<div>'+toggle('use_'+k,enabled(value,k),k)+'<small>'+t(k+'Hint')+'</small></div>').join('')+'</div>'+
     (memory?'':select('alerts',enabled(value,'alertAll')?'alertAll':enabled(value,'alertPlayer')?'alertPlayer':'off',
       ['off','alertPlayer','alertAll'],'bondAlerts')+'<small>'+t('alertsHint')+'</small>')
 }
 function settings(d){
   const flags=switches.filter(k=>d['use_'+k])
   if(!d.use_flash)flags.push('noFlash')
   if(!d.use_automatic)flags.push('manualOnly')
   if(!d.use_diary)flags.push('noDiary')
   if(!d.use_threads)flags.push('noThreads')
   if(['alertPlayer','alertAll'].includes(d.alerts))flags.push(d.alerts)
   d.features=flags.join(' ')
   delete d.alerts
   for(const k of [...switches,'automatic','flash','diary','threads'])delete d['use_'+k]
 }
 function agency(o,guest,targetsForPlayer){
   const people=targetsForPlayer??(guest?roster(getStory()).map(x=>x.id==='player'&&getStory().playerCardId?{...x,id:getStory().playerCardId}:x):library())
   const targets=people.filter(x=>x.id!==o.id)
   const forms=targets.map((c,i)=>{
     const a=o.forms?.find(x=>x.to===c.id)||{}
     return '<details class="addressPair" data-to="'+esc(c.id)+'"><summary>→ '+esc(c.name)+(a.call?' · '+esc(a.call):'')+'</summary>'+
       '<div class="grid">'+field('pair_link'+i,a.link,'text','fixedRole')+field('pair_call'+i,a.call,'text','preferred')+'</div>'+
       select('pair_form'+i,a.form||'',[['',t('natural')],['du',t('familiar')],['Sie',t('formal')]],'politeness')+'</details>'
   }).join('')
   return '<details class="addressEditor"><summary>'+t('addressTitle')+'</summary><p>'+t('addressHint')+'</p>'+
     (forms||'<small>'+t('addOthers')+'</small>')+'</details>'+
     '<details class="agencyEditor"><summary>'+t('agencyTitle')+'</summary><p>'+t(targetsForPlayer?'personalOnly':'agencyHelp')+'</p><div class="grid">'+
     ['values','boundaries','approach','development'].map(k=>field(k,o[k],'area')).join('')+'</div>'+
     (targetsForPlayer?'':toggle('noAgency',o.noAgency))+'</details>'
 }
 function readAgency(d,o){
   const forms=[...dialog.querySelectorAll('.addressPair')].map((row,i)=>({
     to:row.dataset.to,link:d['pair_link'+i].trim(),call:d['pair_call'+i].trim(),form:d['pair_form'+i]
   }))
   d.forms=[...(o.forms||[]).filter(a=>!forms.some(x=>x.to===a.to)),...forms.filter(a=>a.link||a.call||a.form)]
   d.noAgency=!!d.noAgency
   for(const k of Object.keys(d))if(k.startsWith('pair_'))delete d[k]
 }
 let viewId='',noticeTimer
 let flashes=[],flashTimer
 function reset(keepPerspective=false){
   flashes=[];clearTimeout(flashTimer)
   if(!keepPerspective)viewId=''
   clearTimeout(noticeTimer)
   document.querySelector('#bondNotice')?.remove()
 }
 function expire(){
   clearTimeout(flashTimer)
   const now=performance.now()
   flashes=flashes.filter(f=>f.until>now)
   for(const el of document.querySelectorAll('.bondLine[data-until]')){
     if(+el.dataset.until<=now){
       el.classList.remove('better','worse')
       delete el.dataset.until
     }
   }
   if(flashes.length)flashTimer=setTimeout(expire,Math.ceil(Math.min(...flashes.map(f=>f.until))-now)+1)
 }
 function notify(m){
   const s=getStory()
   if(!s)return
   if(enabled(s,'flash')&&enabled(s,'liveBonds')){
     const now=performance.now()
     flashes=flashes.filter(f=>f.until>now)
     const active=changes(s,m,true)
     for(const change of active){
       flashes=flashes.filter(f=>f.owner!==change.owner||f.to!==change.to)
       flashes.push({...change,until:now+1550})
     }
     if(active.length){
       for(const el of document.querySelectorAll('.liveBonds[open] .bondBody'))el.innerHTML=liveBody()
       expire()
     }
   }
   const items=changes(s,m)
   if(!items.length)return
   const bar=document.querySelector('#bondNotice')||document.createElement('div')
   bar.id='bondNotice';bar.setAttribute('role','status')
   bar.textContent=items.slice(0,3).map(x=>who(s,x.owner).name+' → '+who(s,x.to).name+' · '+t(x.trend)).join('  ·  ')
   document.body.append(bar)
   clearTimeout(noticeTimer)
   noticeTimer=setTimeout(()=>bar.remove(),3800)
 }
 function live(expanded=true){
   const s=getStory()
   if(!s||!enabled(s,'bonds')||!enabled(s,'liveBonds'))return ''
   if(viewId!=='incoming'&&!who(s,viewId))viewId='incoming'
   return '<details class="liveBonds" '+(expanded?'open':'')+'><summary>'+t('liveBonds')+'</summary><div class="bondBody">'+
     (expanded?liveBody():'')+'</div></details>'
 }
 function perspective(key='bondOwner'){
   const s=getStory()
   return select(key,viewId||'incoming',[['incoming',t('incoming')+' → '+s.player.name],...roster({...s,cast:knownCast(s)}).map(x=>[x.id,x.name+' →'])],'perspective')
 }
 function liveBody(){
   const s=getStory()
   const icon={better:'↗',worse:'↘',steady:'→'}
   const reverse=viewId==='incoming'
   const names=new Map(knownCast(s).map(c=>[c.id,c.name]))
   const view=reverse?s.cast.map(c=>({...bondView(s,c.id).find(x=>x.c.id==='player'),c})):bondView(s,viewId)
   return perspective()+
     view.map(({c,current,history,trend})=>{
       if(names.has(c.id))c={...c,name:names.get(c.id)}
       const points=history.slice(-9).map(e=>tones.indexOf(e.tone)).filter(p=>p>=0)
       const chart=enabled(s,'chart')&&points.length>1?'<svg class="bondHistory" aria-hidden="true" viewBox="0 0 64 18"><polyline points="'+
         points.map((p,i)=>(2+i*60/(points.length-1))+','+(16-p*3.5)).join(' ')+'"/></svg>':''
       const pulse=enabled(s,'flash')&&flashes.find(f=>f.owner===(reverse?c.id:viewId)&&f.to===(reverse?'player':c.id)&&f.until>performance.now())
       const attr=pulse?' '+pulse.trend+' fade'+Math.floor((performance.now()-pulse.until+1550)/250)+'" data-until="'+pulse.until:''
       const originLabel=current?.initial?'<small>'+t(current.inferred?'backgroundBond':'baseBond')+'</small>':current?source(current.i):''
       const label=t(current?.tone||'unknownTone')
       return '<div class="bondLine'+attr+'"><b title="'+esc(c.name)+'">'+esc(c.name)+'</b>'+
         '<span class="bondState">'+label+'</span><span class="bondTrend" title="'+(trend?t(trend):'')+'">'+
         (trend?'<span aria-hidden="true">'+icon[trend]+'</span><span class="bondSr">'+t(trend)+'</span>':'')+'</span>'+
         '<span class="bondTrack">'+scale(current?.tone,pulse&&points.at(-2))+chart+'</span><span class="bondSource">'+originLabel+'</span></div>'
     }).join('')+'<details><summary>'+t('explainBonds')+'</summary>'+
     (view.map(x=>description({...s,cast:s.cast.map(p=>({...p,name:names.get(p.id)}))},x.current)).join('')||'<small>'+t('noHistory')+'</small>')+
     '</details><details class="bondHelp"><summary>ⓘ '+t('bondLegend')+'</summary><small>'+t('bondExplanation')+'</small></details>'+btn('liveDetails',t('life'),'plain',reverse?'':viewId)
 }
 function expand(el){
   const body=el.querySelector('.bondBody')
   if(el.open&&!body.childElementCount)body.innerHTML=liveBody()
   if(!el.open)body.replaceChildren()
 }
 function choose(el){
   viewId=el.value
   el.closest('.bondBody').innerHTML=liveBody()
 }
 function motiveForm(o,guest,targetsForPlayer){
   const people=targetsForPlayer??(guest?roster(getStory()).map(x=>x.id==='player'&&getStory().playerCardId?{...x,id:getStory().playerCardId}:x):library())
   const list=dialog.querySelector('#motiveList')
   if(targetsForPlayer)list.closest('.motiveEditor').querySelector('p').textContent=t('personalOnly')
   const add=(m={})=>{
     const block=document.createElement('fieldset')
     block.className='wish'
     const targets=people.filter(c=>c.id!==o.id)
     const missing=(m.targets||[]).filter(id=>!targets.some(c=>c.id===id))
     block.innerHTML=field('wish_text',m.text,'area','wishText')+field('wish_effect',m.effect,'area','wishEffect')+
       '<details><summary>'+t('towards')+'</summary>'+targets.map(c=>'<label class="check"><input type="checkbox" name="wish_to" value="'+esc(c.id)+'" '+(m.targets?.includes(c.id)?'checked':'')+'>'+esc(c.name)+'</label>').join('')+
       missing.map(id=>'<label class="check"><input name="wish_to" type="checkbox" checked value="'+esc(id)+'">'+t('outsideCast')+'</label>').join('')+'</details>'+
       toggle('wish_secret',m.secret??true,'secret')+(targetsForPlayer?'':toggle('wish_allow',m.allow,'allowReveal'))+
       select('wish_status',m.status||'activeWish',['activeWish','stronger','fading','fulfilled','abandoned'],'wishStatus')+
       btn('removeWish',t('delete'),'plain danger')
     if(targetsForPlayer&&m.allow)block.dataset.keepAllow='yes'
     block.querySelector('button').onclick=e=>{e.stopPropagation();block.remove()}
     list.append(block)
   }
   for(const m of o.motives||[])add(m)
   dialog.querySelector('[data-action=addWish]').onclick=e=>{e.stopPropagation();add();list.lastChild.querySelector('textarea').focus()}
 }
 function readMotives(d){
   for(const k of Object.keys(d))if(k.startsWith('wish_'))delete d[k]
   return [...dialog.querySelectorAll('.wish')].map(b=>{
     const get=k=>b.querySelector('[name=wish_'+k+']')
     return {text:get('text').value.trim(),effect:get('effect').value.trim(),targets:[...b.querySelectorAll('[name=wish_to]:checked')].map(x=>x.value),
       secret:get('secret').checked,allow:!!get('allow')?.checked||b.dataset.keepAllow==='yes',status:get('status').value}
   }).filter(m=>m.text)
 }
 const motives=()=>'<details class="motiveEditor"><summary>'+t('motivesTitle')+'</summary><p>'+t('motivesTip')+
   '</p><div id="motiveList"></div>'+btn('addWish','＋ '+t('addWish'))+'</details>'
 async function save(){await persist();render()}
 function channel(clarify){
   const s=getStory()
   const cast=s.cast.filter(c=>c.mode!=='away')
   modal(t('audience'),(clarify?'<p class="notice">'+t('unclearWhisper')+'</p>':'')+select('scope',clarify?'privateGroup':!s.circle?'everyone':s.circle.length?'privateGroup':'thought',['everyone','privateGroup','thought'],'audience')+
     '<p>'+t('audienceHint')+'</p><fieldset id="recipients"><legend>'+t('recipients')+'</legend>'+
     cast.map(c=>'<label class="check"><input type="checkbox" name="recipient" value="'+esc(c.id)+'" '+(s.circle?.includes(c.id)?'checked':'')+'>'+esc(c.name)+'</label>').join('')+'</fieldset>',async(d,f)=>{
       const ids=f.getAll('recipient')
       if(d.scope==='privateGroup'&&!ids.length)throw Error('chooseCast')
       s.circle=d.scope==='everyone'?null:d.scope==='thought'?[]:ids
       clarify?.(d.scope==='everyone')
       await save()
     })
   const el=dialog.querySelector('[name=scope]')
   el.onchange=()=>{dialog.querySelector('#recipients').hidden=el.value!=='privateGroup'}
   el.onchange()
 }
 const source=i=>origin(i<0?'manual':i)
 const types=['bonds','knowledge','growth','meaning','feeling']
 function record(owner,prior=null,at=-1){
   const s=getStory()
   const people=roster(s)
   const kinds=types.filter(k=>enabled(s,k))
   if(!kinds.length)throw Error('featuresOff')
   const choices=[['-1',t('setByHand')]]
   s.messages.forEach((m,i)=>{
     if(perceived(m,owner).text&&entitled(m,owner)&&m.role!=='ooc')choices.push([String(i),'#'+(i+1)+' · '+m.name+' · '+perceived(m,owner).text.slice(0,55)])
   })
   if(prior)at=prior.i
   if(!choices.some(([key])=>key===String(at)))throw Error('invalidEntry')
   modal(who(s,owner).name+' · '+t('record'),'<p>'+t('recordHelp')+'</p>'+
     select('kind',prior?.kind??(at>=0&&kinds.includes('meaning')?'meaning':kinds[0]),kinds,'record')+
     select('to',prior?.to||'',[['',t('choose')],...people.filter(c=>c.id!==owner).map(c=>[c.id,c.name])],'towards')+
     select('level',prior?.level||'confirmedFact',Object.keys(certainty),'certainty')+
     field('entryText',prior?.text||'','area','description')+
     select('at',String(at),choices,'basis')+select('tone',prior?.tone||'',['',...tones].map(k=>[k,t(k||'unknownTone')]),'evaluation')+
     toggle('fixedBond',prior?.pin,'fixedBond'),async d=>{
       annotate(s,{kind:d.kind,...(d.kind==='knowledge'?{level:d.level}:{}),owner,to:d.to,text:d.entryText.trim(),tone:d.tone,pin:d.kind==='bonds'&&!!d.fixedBond},Number(d.at),prior)
       await save();overview(owner)
     },'save',true)
   const kind=dialog.querySelector('[name=kind]')
   kind.onchange=()=>{
     dialog.querySelector('[name=level]').closest('label').hidden=kind.value!=='knowledge'
     dialog.querySelector('[name=fixedBond]').closest('label').hidden=kind.value!=='bonds'
     dialog.querySelector('[name=tone]').closest('label').hidden=!['bonds','meaning'].includes(kind.value)
   }
   kind.onchange()
 }
 function description(s,e){
   if(!e||e.initial&&!e.inferred)return ''
   const from=who(s,e.owner),to=who(s,e.to)
   if(!from||!to)return ''
   const tone=tones.includes(e.tone)?t(e.tone).toLowerCase():''
   const words=t(tone?'directedTone':'directedEntry').replace(/\{(from|to|tone)\}/g,(_,key)=>({from:from.name,to:to.name,tone})[key])
   const basis=e.initial?t('backgroundBond'):t(e.auto?'detected':'entered')
   return '<p class="bondText">'+esc(words)+(e.text?' · '+esc(e.text):'')+'<br><small>'+basis+'</small> '+
     (e.initial?'':(s.messages[e.i]?.private?'🔒 ':'')+source(e.i))+'</p>'
 }
 function scale(tone,previous){
   const level=tones.indexOf(tone)
   if(level<0)return ''
   const from=Number.isInteger(previous)&&previous!==level?' from'+previous:''
   return '<span class="bondMeter tone'+level+from+'" aria-hidden="true"><i class="point"></i></span>'
 }
 function history(events,s){
   return '<div class="bondGraph">'+events.map(e=>{
     return '<div class="bondRow">'+source(e.i)+scale(e.tone)+'<small>'+t(e.tone||'unknownTone')+'</small></div>'
   }).join('')+'</div>'
 }
 function overview(owner,at=-1,section='',event=null){
   const s=getStory(),cast=knownCast(s),people=roster({...s,cast})
   owner=owner||s.cast[0]?.id||'player'
   const c=people.find(p=>p.id===owner)
   const {events,bonds,initial}=timeline(s,owner)
   const row=e=>{
     const index=events.indexOf(e)
     const focus=event&&e.i===event.at&&e.to===event.to&&e.text===event.text&&e.kind==='bonds'
     return '<div class="lifeRow'+(focus?' located':'')+'" tabindex="-1"><strong>'+esc(e.to?'→ '+people.find(p=>p.id===e.to).name:t(e.kind))+'</strong> '+(e.kind==='knowledge'?t(e.level||'confirmedFact')+' · ':'')+esc(e.text)+
       '<div class="row"><small>'+t(e.auto?'detected':e.pin?'fixedEntry':'entered')+'</small> '+(s.messages[e.i]?.private?'🔒 ':'')+source(e.i)+(e.tone?'<small>'+t(e.tone)+'</small>':'')+
       btn('editEntry',t('edit'),'plain',index)+btn('dropEntry',t('delete'),'plain danger',index)+'</div></div>'
   }
   const guests=cast.filter(x=>x.guest||x.dynamic)
   const since=lastEncounter(s,c)
   const visitors='<details><summary>'+t('knownGuests')+' · '+guests.length+'</summary>'+guests.map(g=>
     '<div class="row">'+btn('perspective',esc(g.name),'plain',g.id)+'<small>'+esc(g.job)+' · '+t(g.mode)+'</small>'+
      (g.mode==='away'?btn('returnGuest',t('returnGuest'),'',g.id):'')+btn('guest',t('edit'),'plain',g.id)+
      (!s.temp&&g.guest&&!g.savedTemplate?btn('keep',t('keep'),'plain',g.id):'')+'</div>').join('')+'</details>'
   const guest=c.guest||c.dynamic?'<p>'+esc(c.job)+' · '+t(c.mode)+' · '+t('encounter')+' '+(since<0?'—':source(since))+'</p>'+
     s.messages.flatMap((m,i)=>m.visit?.id===c.id||m.contacts?.includes(c.id)||m.reveals?.some(x=>x.id===c.id)||entitled(m,c.id)&&m.star&&m.text?[source(i)]:[]).slice(-5).join(' '):''
   const graph=enabled(s,'chart')&&enabled(s,'bonds')?'<details data-part="chart"><summary>'+t('chart')+'</summary><p>'+t('chartHint')+'</p>'+
     (bonds.map(b=>{
       const rows=events.filter(e=>e.kind==='bonds'&&e.to===b.to)
       return '<h4>'+esc(c.name+' → '+people.find(p=>p.id===b.to).name)+'</h4>'+history(rows,s)+
         '<details><summary>'+t('explainBonds')+'</summary>'+rows.map(e=>description({...s,cast},e)).join('')+'</details>'
     }).join('')||'<small>'+t('noHistory')+'</small>')+'</details>':''
   const basis=initial.size?'<details><summary>'+t('opening')+' · '+t('bonds')+'</summary>'+[...initial.values()].map(e=>'<p>→ '+esc(who(s,e.to).name)+' · '+t(e.tone)+' · '+t(e.inferred?'backgroundBond':'baseBond')+'</p>').join('')+'</details>':''
   const knowledge=enabled(s,'knowledge')?'<details data-part="observed"><summary>'+t('observed')+'</summary><p>'+t('observedHint')+'</p>'+
     s.messages.map(m=>perceived(m,owner)).flatMap((m,i)=>m.text&&m.role!=='ooc'&&entitled(m,owner)?['<div class="lifeRow">'+source(i)+' '+(m.private?'🔒 ':'')+esc((people.find(p=>p.id===m.role)?.name||m.name)+' · '+m.text.slice(0,140))+'</div>']:[]).reverse().join('')+'</details>':''
   const sections=types.filter(k=>enabled(s,k)).map(k=>{
     const entries=events.filter(e=>e.kind===k)
     if(!entries.length)return k==='growth'?'<details data-part="growth"><summary>'+t('growth')+'</summary><small>'+t('noGrowth')+'</small></details>':''
     return '<details data-part="'+k+'" '+(k==='bonds'?'open':'')+'><summary>'+t(k)+' · '+entries.length+'</summary>'+
       (k==='bonds'?bonds:entries).map(row).join('')+
       (k==='bonds'&&entries.length>bonds.length?'<details><summary>'+t('earlier')+'</summary>'+entries.filter(e=>!bonds.includes(e)).map(row).join('')+'</details>':'')+'</details>'
   }).join('')
   modal(t('life'),select('perspective',owner,people.map(x=>[x.id,x.name]),'perspective')+guest+basis+
     (c.relations?'<details><summary>'+t('relations')+' · '+t('opening')+'</summary><p>'+esc(c.relations)+'</p></details>':'')+
     (c.forms?.length?'<details><summary>'+t('addressTitle')+'</summary>'+c.forms.map(a=>{
       const target=who(s,a.to===s.playerCardId?'player':a.to)
       return target?'<p>'+esc([target.name,a.link,a.call,a.form].filter(Boolean).join(' · '))+'</p>':''
     }).join('')+'</details>':'')+
     '<div class="row">'+(types.some(k=>enabled(s,k))?btn('newEntry','＋ '+t('record'),'primary'):'')+
     (owner!=='player'?btn('guest',t('edit')+' · '+esc(c.name),'',owner):'')+'</div>'+
     (at>=0?'<p>'+t('basis')+' #'+(at+1)+'</p>':'')+sections+graph+knowledge+visitors+
     '<small>'+t('lifeHelp')+'</small>',null,'',true)
   dialog.querySelector('[name=perspective]').onchange=e=>overview(e.target.value,at,section)
   const target=section&&dialog.querySelector('[data-part="'+section+'"]')
   if(target){
     target.open=true
     target.querySelector('summary').focus()
     target.scrollIntoView({block:'nearest'})
   }
   const selected=event&&dialog.querySelector('.lifeRow.located')
   if(selected){
     for(let p=selected.parentElement;p&&p!==dialog;p=p.parentElement)if(p.matches('details'))p.open=true
     selected.focus({preventScroll:true})
     selected.scrollIntoView({block:'center'})
   }
   dialog.querySelector('section').onclick=async e=>{
     const b=e.target.closest('button')
     if(!b)return
     const {action,id}=b.dataset
     if(!['perspective','returnGuest','newEntry','editEntry','dropEntry'].includes(action))return
     e.stopPropagation()
     try{
       if(action==='perspective')overview(id)
       if(action==='returnGuest'){
         const g=who(s,id)
         setPresence(s,g,'active');delete g.manualMode
         await save();overview(id)
       }
       if(action==='newEntry')record(owner,null,at)
       if(action==='editEntry')record(owner,events[id])
       if(action==='dropEntry'&&confirm(t('confirm'))){
         annotate(s,null,-1,events[id]);await save();overview(owner)
       }
     }catch(err){const box=dialog.querySelector('#error');if(box)box.textContent=t(err.message)}
   }
 }
 return {perspective,setView:id=>{viewId=id},agency,readAgency,notify,live,expand,choose,reset,settings,options,motives,motiveForm,readMotives,channel,overview}
}
