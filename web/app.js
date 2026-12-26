import {systemDialog} from './maintenance.js'
import {wizard,attachHelp} from './setup.js'
import {newId} from './ids.js'
import {playback,speaker,actorVoiceForm,speechForm,effective,speakable,assignVoices} from './speech.js'
import {guestKeys,turnAddresses,next,clean,finishReply,inputStory,startRoles,groupRoles,playerTemplate} from './roles.js'
import {journal,witness,whisper,forgetSource,removeMessage,beforeReply,syncPlaces,setPresence} from './memory.js'
import {placeName,timeLabel} from './places.js'
import {worldCopy,worldEditor} from './worlds.js'
import {directionEditor} from './directions.js'
import {generator} from './generator.js'
import {identityLabel,identitySources,addressChoices,selectContact,applyGuest,guestMode,contactProof,contactRanges,needsChoice,reviewContact,admitContact,proposal,prose,introduction,openingChoices,unknownAddress,encounter,recoverMeeting,joinGroup,knownCast,reveal} from './guests.js'
import {commitReply,invalidateSources,lookup,picturePlan,cameras,budgetRows,activityRows,stateGroup} from './comfort.js'
import {peopleTools} from './people.js'
import {manager} from './profiles.js'
import {operations} from './operations.js'
import {lastReply,lastInput,replayState,resendInput,replaceReply,modelLabel,formatted} from './comfort.js'
import {assignments,selectedProfile,tasks,settingsFor} from './assignments.js'
import {diaryTools,available} from './diary.js'
import {enabled,eligible,who as participant} from './life.js'
import {inspectFile,bundle,copies,portrait,exportCard} from './cards.js'
import {libraryTools,suggestions,credits,catalog} from './catalog.js'
import {libraryUI,reviewSelection} from './library-ui.js'
import {portable,toLorebook,worldInfo} from './formats.js'
import {mountBooks} from './lore.js'
import {MB} from './media.js'
const $=s=>document.querySelector(s), app=$('#app'), dialog=$('dialog')
const uid=()=>newId(), copy=value=>structuredClone(value)
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
const kinds=['people','players','worlds','groups'], symbols=['♙','◇','◎','♧']
let dict, db, cfg, secured, manage=false, page='home', story=null, running, ooc=false, timer, dirty=false
const t=k=>dict?.[k]||k
const btn=(a,title,style='',id='')=>`<button type="button" class="${style}" data-action="${a}" data-id="${esc(id)}">${title}</button>`
const label=(k,input)=>`<label>${t(k)}${input}</label>`
function field(k,v='',type='text',title=k){
 const a=`name="${k}" autocomplete="off"`
 return label(title,type==='area'?`<textarea ${a} rows="3">${esc(v)}</textarea>`:`<input ${a} type="${type}" value="${esc(v)}" ${type==='number'?'step="any"':''} ${k==='name'?'required maxlength="80"':''}>`)
}
function select(k,v,options,title=k){
 return label(title,`<select name="${k}">${options.map(o=>{
 const [key,name]=Array.isArray(o)?o:[o,t(o)]
 return `<option value="${esc(key)}" ${v===key?'selected':''}>${esc(name)}</option>`}).join('')}</select>`)
}
const toggle=(k,on=false,title=k)=>`<label class="check"><input type="checkbox" name="${k}" ${on?'checked':''}>${t(title)}</label>`
const choices=k=>[['',t('choose')],...db[k].map(o=>[o.id,o.name])]
const find=(k,id)=>db[k].find(o=>o.id===id)
function toast(msg){
 clearTimeout(timer);$('#toast').textContent=msg;$('#toast').hidden=false
 timer=setTimeout(()=>$('#toast').hidden=true,4800)
}
function error(e){
 const msg=t(e.message==='budget'?'budgetSettings':e.message)
 if(dialog.open&&$('#error'))$('#error').textContent=msg
 else toast(msg)
}
window.onunhandledrejection=e=>error(e.reason)
const tabId=uid()
let maintenanceEnabled=false,tabPlaying=false
async function post(route,data={},signal){
 if(route==='list')data={...data,playing:!!(story||parked)}
 const r=await fetch('/api/'+route,{method:'POST',headers:{'X-RP':'1','X-RP-Tab':tabId,'Content-Type':'application/json'},body:JSON.stringify(data),signal,keepalive:route==='cancel'||route==='tab'})
 if(r.status===401&&route!=='login'){lock();throw Error('login')}
 if(r.ok&&route==='chat')return r
 const obj=await r.json()
 if(!r.ok)throw Error(obj.error||r.status)
 return obj
}
// Detach the parent instead of serialising drafts, credentials or selection.
const parents=[]
function returnToParent(){
 const old=parents.pop()
 if(!old){dialog.close();return}
 dialog.replaceChildren(old.form)
 dialog.className=old.css
 dialog.onclick=old.click;dialog.oninput=old.input;dialog.oncancel=old.cancel
 dialog.dataset.changed=old.changed
 old.focus?.focus({preventScroll:true})
 old.form.querySelector('section').scrollTop=old.top
}
function rememberParent(){
 const form=dialog.querySelector('form')
 if(!dialog.open||!form)return
 parents.push({form,top:form.querySelector('section').scrollTop,focus:document.activeElement,
   changed:dialog.dataset.changed,css:dialog.className,click:dialog.onclick,input:dialog.oninput,cancel:dialog.oncancel})
}
function modal(title,body,save,action='save',wide=false){
 dialog.className=wide?'wide':''
 dialog.dataset.changed=''
 dialog.oninput=save?()=>{dialog.dataset.changed='yes'}:null
 dialog.innerHTML=`<form autocomplete="off" spellcheck="false"><header><h2>${esc(title)}</h2>${btn('close','×','plain')}</header><section>${body}</section><p id="error" role="alert"></p>${save?`<footer>${btn('close',t('cancel'))}<button class="primary">${t(action)}</button></footer>`:''}</form>`
 dialog.onclick=e=>{if(e.target.closest('[data-action="close"]'))returnToParent()}
 dialog.oncancel=e=>{e.preventDefault();returnToParent()}
 dialog.querySelector('form').onsubmit=async e=>{
   e.preventDefault();if(!save)return
   const f=e.currentTarget, data=new FormData(f)
   const submit=f.querySelector('footer .primary')
   submit.disabled=true
   try{await save(Object.fromEntries(data),data);if(f.isConnected)dialog.close()}catch(err){error(err)}finally{submit.disabled=false}
 }
 if(!dialog.open)dialog.showModal()
 dialog.querySelector('section').scrollTop=0
}
let lan=false, checkedModel
function reportProbe(p,r){
 checkedModel=r?.source==='/api/v1/model'?{target:p.text,adapter:p.adapter,model:r.models[0],at:new Date().toLocaleTimeString()}:null
 if(story&&!manage)showModel()
}
function setupWizard(){
 const voice=speechForm(voiceUI,cfg.speech,db.people)
 wizard({cfg,voice,modal,field,dialog,select,toggle,post,secured,t,error,report:reportProbe,
  skipped:()=>{dialog.close();parents.length=0;render()},
  done:async()=>{reviews.invalidate();speech.stop();parents.length=0;await load();toast(t('setupSaved'))}})
}
async function load(){
 const r=await post('list')
 maintenanceEnabled=!!r.maintenance;db=r.items;cfg=r.config;secured=r.protected;manage=!!r.manage;lan=!!r.lan
 dict=await (await fetch(cfg.lang+'.json')).json()
 document.documentElement.lang=cfg.lang
 if(r.welcome&&secured&&!story)setupWizard()
 render()
}
function projectInfo(){
 return `<div class="projectInfo">
 <small>${t('developerCredit')} · DasBo1975<br>${t('projectContact')} · dasbo1975@outlook.de</small>
 <details><summary>${t('projectLicence')} · GNU AGPL-3.0-only</summary>
 <p>© 2026 DasBo1975 · ${t('ownContributions')}</p>
 <p>${t('projectLicenceHelp')}</p></details>
 <details><summary>${t('projectDisclaimer')}</summary><p>${t('projectDisclaimerHelp')}</p></details>
 <a href="https://github.com/DasBo1975/RPfFree/tree/v0.9.24-beta1" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${t('projectSource')}</a>
 </div>`
}
function lock(){
 speech.reset();voiceState=null
 parents.length=0
 parked=null;app.classList.remove('inPlay')
 reviews.invalidate()
 social.reset();draft='';publicDraft=null;ooc=false;app.innerHTML='';checkedModel=null;story=db=cfg=null
 modal('RPfFree – RolePlay for Free',field('password','','password')+projectInfo(),async d=>{await post('login',d);await load()},'login')
 dialog.oncancel=e=>e.preventDefault()
 dialog.querySelectorAll('button[type=button]').forEach(x=>x.remove())
}
const social=peopleTools({getStory:()=>story,library:()=>db.people,modal,btn,t,field,toggle,select,esc,persist,render,origin,dialog})
const worlds=worldEditor({dialog,esc,t,btn,uid})
const directions=directionEditor({dialog,esc,t,btn,uid,library:()=>db.directions,saveItem,post,error})
function editDirections(){
 const s=story
 modal(t('dirTitle'),directions.shell(true),async()=>{
   s.directions=read()
   await persist();render()
 },'save',true)
 const read=directions.bind(s.directions)
}
const worldFields=o=>((o.worldPic||o.pic)?'<details><summary>'+t('gen_view')+'</summary><img class="genPic" alt="" src="'+esc(o.worldPic||o.pic)+'"></details>':'')+
 field('world',o.world,'area')+field('lore',o.lore,'area')+toggle('constantLore',o.constantLore)+'<small>'+t('hint')+'</small>'+worlds.shell()
function editWorld(){
 const s=story
 modal(t('storyWorld'),'<p>'+t('storyWorldHelp')+'</p>'+worldFields(s)+libraryCards.links(),async(d,f)=>{
   const worldEntries=worlds.read()
   const extra={worldEntries,player:s.player,baseBookId:s.baseBookId}
   mountBooks(extra,db.worlds,f.getAll('linkBook').filter(id=>!worldEntries.some(e=>e.origin?.id===id)).map(id=>[id]),worldCopy)
   Object.assign(s,{world:d.world,lore:d.lore,constantLore:f.has('constantLore'),worldEntries})
   await persist();render()
 },'save',true)
 worlds.bind(s,[{id:s.playerCardId||'player',name:s.player.name+' · '+t('player')},...s.cast])
}
const detailLevels=['minimal','brief','balanced','detailed','atmospheric','rich']
const voices=['voiceAuto','voiceNeutral','voiceFormal','voiceCasual','voiceRough','voiceHistoric','voiceTechnical','voiceEmotional','voiceSensual']
const strengths=['subtle','natural','pronounced']
const styles={initiative:['natural','reactive','lively','dynamic'],directionLevel:['natural','calm','lively','adventurous'],
 actorTalk:['natural','reservedTalk','expansiveTalk'],actorEmotion:['natural','containedEmotion','openEmotion'],
 actorDetail:detailLevels,narratorDetail:detailLevels,actorVoice:voices,narratorVoice:voices,
 actorStrength:strengths,narratorStrength:strengths}
styles.replySize=['asUsual','shortReply','mediumReply','longReply']
const styleKeys=[...Object.keys(styles),...Object.values(guestKeys)]
const groupBox=(key,scope,content)=>'<details class="settingGroup" data-section="'+key+'"><summary>'+t(key)+'<small>'+t(scope)+'</small></summary><div>'+content+'</div></details>'
function playSettings(global=false){
 const value=global?cfg:story,source=global?cfg:story.style||{}
 const scope=global?'scopeNew':'scopeHere'
 const control=k=>{
   const levels=styles[k]
   const fallback=levels===detailLevels?'balanced':levels===voices?'voiceAuto':k==='replySize'?'asUsual':'natural'
   const basic=select(k,source[k]??fallback,levels)
   if(k==='actorTalk'||k==='actorEmotion')return '<div>'+basic+'<small>'+t(k+'Help')+'</small></div>'
   if(k==='replySize')return '<div>'+basic+'<small>'+t('replyHelp')+'</small></div>'
   if(levels===voices||levels===strengths)return basic
   return '<div>'+basic+'<details class="styleHelp"><summary>'+t('examplesHelp')+'</summary><p>'+t(k+'Help')+'</p>'+
     levels.map(level=>'<p><b>'+t(level)+'</b> · '+t(k==='directionLevel'&&level==='natural'?'example_narratorNatural':
       k==='directionLevel'&&level==='lively'?'example_narratorLively':(levels===detailLevels?'detailExample_':'example_')+level)+'</p>').join('')+'</details></div>'
 }
 const overrides=(title,values,prefix)=>'<details class="styleFields"><summary>'+esc(title)+' · '+t(prefix?'scopePerson':'scopeGuests')+'</summary><div class="grid">'+
   Object.entries(guestKeys).map(([k,guest])=>{
     const key=prefix?k:guest
     return select(prefix+key,values?.[key]||'',[['',t('inheritRoute')],...styles[k]],k)
   }).join('')+'</div></details>'
 const grid=keys=>'<div class="grid">'+keys.map(control).join('')+'</div>'
 const overridesHtml=overrides(t('guestRoute'),source,'')+
   (global?'':knownCast(story).map((c,i)=>overrides(c.name,story.roleStyles?.[c.id],'role'+i+'_')).join(''))
 return groupBox('playCategory',scope,grid(['initiative','directionLevel'])+
   (global?'<div class="scopeNote">'+t('scopeGlobal')+field('limit',cfg.limit,'number')+'<small>'+t('limitTip')+'</small></div>':
    '<div class="grid">'+select('narrator',story.narrator,['auto','manual','off'])+guestSelect(guestMode(story))+'</div><small>'+t('guestHint')+'</small>'))+
   groupBox('languageCategory',scope,control('replySize')+grid(['actorTalk','actorEmotion','actorDetail','narratorDetail','actorVoice','narratorVoice','actorStrength','narratorStrength'])+
    '<small>'+t('voiceHelp')+'</small><p>'+t('inheritStyle')+'</p>'+overridesHtml)+
   groupBox('bondCategory',scope,social.options(value))+
   groupBox('memoryCategory',scope,'<p>'+t('memoryAlways')+'</p>'+social.options(value,true)+(global?'':btn('notes',t('memory'))))
}
// A story takes a snapshot at creation. Show differences from today's
// defaults without silently applying global edits to an existing story.
function bindDefaults(section){
 const form=dialog.querySelector('form')
 for(const el of form.querySelectorAll('select,input[type=checkbox]')){
   const k=el.name,flag=k.startsWith('use_')
   const fallback=flag?enabled(cfg,k.slice(4)):k==='alerts'?enabled(cfg,'alertAll')?'alertAll':enabled(cfg,'alertPlayer')?'alertPlayer':'off':
     /^role\d+_/u.test(k)?'':styleKeys.includes(k)?cfg[k]:undefined
   if(fallback===undefined)continue
   const reset=document.createElement('button')
   reset.type='button';reset.className='plain resetOne'
   const label=el.closest('label')
   label.after(reset)
   const refresh=()=>{
     const diff=(flag?el.checked:el.value)!==fallback
     reset.hidden=!diff
     reset.textContent='↶ '+t('resetOne')+' · '+(flag?t(fallback?'activeSetting':'off'):t(fallback||'inheritRoute'))
   }
   reset.onclick=()=>{if(flag)el.checked=fallback;else el.value=fallback;el.dispatchEvent(new Event('input',{bubbles:true}));refresh()}
   el.addEventListener('change',refresh)
   refresh()
 }
 const area=[...form.querySelectorAll('.settingGroup')].find(x=>x.dataset.section===section)
 if(area){area.open=true;area.scrollIntoView({block:'start'})}
}
function storyStyle(section='playCategory'){
 modal(t('storySettings'),'<div class="configSections"><small>'+t('scopeHelp')+'</small>'+playSettings()+'</div>',async d=>{
   social.settings(d)
   if(story.circle&&!d.features.split(' ').includes('knowledge'))throw Error('leaveCircle')
   story.features=d.features
   if(guestMode(story)!==d.guests)delete story.pendingGuest
   story.guests=d.guests;story.narrator=d.narrator
   if(recoverMeeting(story))syncPlaces(story)
   story.style=Object.fromEntries(styleKeys.map(k=>[k,d[k]]))
   story.roleStyles=Object.fromEntries(story.cast.map((c,i)=>[c.id,Object.fromEntries(Object.keys(guestKeys)
     .map(k=>[k,d['role'+i+'_'+k]]).filter(([,v])=>v))]).filter(([,values])=>Object.keys(values).length))
   await persist();render()
   toast(t('saved'))
 },'save',true)
 bindDefaults(section)
}
const models=manager({reportProbe,rememberParent,finishChild:()=>parents.pop(),get:()=>({...cfg,protected:secured,manage}),modal,field,toggle,select,t,btn,esc,uid,post,pick,dialog,error,
 save:async (changes,current)=>{
   reviews.invalidate()
   await post('config',{config:{...cfg,...changes},current})
   await load()
   toast(t('profileSaved'))
 }})
const reviews=assignments({get:()=>cfg,protectedUI:()=>secured,story:()=>story,library:()=>db.people,modal,dialog,field,btn,select,t,toggle,esc,uid,post,error,origin,
 save:async()=>{await persist();render();toast(t('profileSaved'))},
 saveGlobal:async(assignments,current)=>{
   await post('config',{config:{...cfg,assignments},current})
   reviews.invalidate();await load();toast(t('profileSaved'))
 }})
const showDiary=diaryTools({story:()=>story,t,esc,btn,select,field,toggle,modal,dialog,origin,uid,persist,render,reviews,social})
const diaryButton=()=>available(story)?btn('diary',t(enabled(story,'diary')?'diary':'threads')):''
function routing(s,id){
 return {profileId:selectedProfile(cfg,s,id),temporary:!!s?.temp,profileRev:cfg.profileRev}
}
// No background polling. Refresh on entering play, on demand, and after
// a management operation. Only display verified server data as loaded.
let liveModel, watching, probe=0
const mainChoice=()=>cfg.profiles.find(p=>p.id===selectedProfile(cfg,story))
function showModel(){
 const el=$('[data-action=liveModel]')
 if(!el||!story)return
 const wanted=mainChoice(),live=liveModel
 const local=wanted&&live&&wanted.text.replace(/\/$/,'')===live.target
 const report=local&&live.verified?live.reported:''
 const mismatch=report&&wanted.model&&report!==wanted.model
 const last=story.messages.findLast(m=>m.stats?.profileId===wanted?.id&&m.stats?.reportedModel)
 // A freely chosen profile name may itself mean default. Use the reported model ID here.
 const snapshot=checkedModel?.target===wanted?.text&&checkedModel?.adapter===wanted?.adapter?checkedModel:null
 const short=modelLabel(report||last?.stats.reportedModel||snapshot?.model,cfg.profiles)
 const changing=local&&live.changing
 const state=local&&live.phase==='manualRecovery'?t('manualRecovery'):changing?t(live.phase==='restoring'?'restoring':'loadingServer'):
   !report?t(live?.failed?'adminDown':manage&&!live?'checking':'notVerified'):
   running&&!running.saving||!live.idle?t('busyShort'):t('readyShort')
 const backend=report&&live.mode?live.mode.toUpperCase():''
 const title=[report?t('loadedNow')+' · '+report:last&&t('lastReport')+' · '+last.stats.reportedModel,
   t('wanted')+' · '+(wanted?.name||t('missingProfile')),backend,state].filter(Boolean).join(' — ')
 el.title=title
 el.setAttribute('aria-label',title)
 el.classList.toggle('different',!!mismatch)
 el.classList.toggle('unconfirmed',!report&&!live?.failed)
 el.classList.toggle('serviceError',!!live?.failed||live?.phase==='manualRecovery')
 const loaded=report?t('loadedNow')+' · '+short:!changing&&short?(last?t('lastSuccess'):t('lastProbe')+' '+snapshot?.at)+' · '+short:''
 el.innerHTML='<span>'+esc([loaded,backend,state].filter(Boolean).join(' · '))+'</span>'+
   (mismatch||!report?'<span>'+esc(t('wanted')+' · '+(wanted?.name||t('missingProfile')))+'</span>':'')
}
let lastCheck=0
function recoverStatus(){
 if(manage&&story&&!running&&!dialog.open&&!document.hidden&&Date.now()-lastCheck>10000&&
     (!liveModel?.verified||!liveModel.idle||liveModel.failed))checkModel(story)
}
window.addEventListener('online',recoverStatus)
window.addEventListener('focus',recoverStatus)
document.addEventListener('visibilitychange',recoverStatus)
async function checkModel(s,afterReply=false){
 lastCheck=Date.now()
 const token=++probe
 let status
 try{status=await post('manager',{action:'status'})}catch{status={failed:true}}
 if(s!==story||token!==probe)return
 liveModel=status;showModel()
 // The gate can still be releasing the completed request. One follow-up,
 // never a permanent timer or a reason to interrupt someone else's job.
 if(afterReply&&status.verified&&!status.idle&&!status.changing)
   setTimeout(()=>{if(story===s&&token===probe&&!running&&!dialog.open)checkModel(s)},3000)
}
function playModels(expert=false){
 const s=story
 reviews.invalidate()
 ++probe
 const play={temp:s.temp,fixed:()=>!!s.profileId,id:()=>selectedProfile(cfg,s),wanted:()=>mainChoice()?.name||t('missingProfile'),
   report:status=>{if(story===s){liveModel=status||{failed:true};showModel()}},
   use:async id=>{
     if(story!==s||running||dirty)throw Error('refreshPlan')
     models.requireProfile(id,s.temp)
     const old=s.profileId
     s.profileId=id
     try{await persist()}catch(e){s.profileId=old;throw e}
     if(story===s){render();toast(t('selectionSaved'))}
   }}
 if(!expert)return models.center(play)
 return operations({modal,dialog,field,btn,select,esc,t,post,error,get:()=>cfg,play})()
}
let voiceState
const speech=playback({t,btn,toast,get:()=>({story,cfg}),mood:m=>{
 if(m.text&&story.messages.at(-1)!==m||!voiceState||voiceState.id!==story.id)return ''
 const who=story.cast.find(c=>c.id===m.role)
 const key=who?'mood:'+who.name.toLowerCase():'situation'
 return voiceState.current.find(x=>x.key===key&&!story.messages[x.source]?.private&&!story.messages[x.source]?.thought)?.text||''
}})
const voiceUI={dialog,t,esc,toggle,field,select}
function storySpeech(){
 speech.stop()
 const s=story
 const view=speechForm(voiceUI,cfg.speech,knownCast(s),s)
 modal(t('voiceTitle'),view.html,async d=>{
   const value=view.read(d)
   speech.stop()
   if(value)s.speech=value
   else delete s.speech
   await persist();render()
 },'save',true)
 view.bind()
}
function config(){
 speech.stop()
 const speechFields=speechForm(voiceUI,cfg.speech,db.people)
 const nums=['limit','steps','cfg']
 modal(t('settings'),'<div class="configSections">'+
   groupBox('lookCategory','scopeDevice',btn('theme',t('theme'))+' '+btn('layout',t('lookCategory'))+
     '<div class="scopeNote">'+t('scopeGlobal')+select('lang',cfg.lang,[['de','Deutsch'],['en','English']])+'</div>')+
   playSettings(true)+groupBox('voiceTitle','scopeGlobal',speechFields.html)+
   groupBox('modelCategory','scopeGlobal','<p>'+t('defaultProfile')+' · '+esc(cfg.profiles.find(p=>p.id===cfg.defaultProfile).name)+'</p>'+
     btn('models',t('models'),'primary')+' '+btn('globalRoutes',t('globalRoutes')))+
   groupBox('imageCategory','scopeGlobal',select('imageAdapter',cfg.imageAdapter,[['png','PNG · /st23/render'],['sd','SD · /sdapi/v1/txt2img'],['openai','OpenAI · /v1/images/generations']])+
     field('image',cfg.image,'url','imageURL')+field('vision',cfg.vision,'url','visionURL')+field('visionModel',cfg.visionModel)+
     '<div class="grid">'+field('steps',cfg.steps,'number')+field('cfg',cfg.cfg,'number','CFG')+'</div><small>'+t('imageTuning')+'</small>')+
   (maintenanceEnabled?btn('maintenance',t('maintTitle')):'')+
   groupBox('accessCategory','scopeGlobal','<p>'+t('unsafe')+'</p>'+(secured&&!lan?toggle('disable'):lan?'<small>'+t('lanProtected')+'</small>':'')+field('password','','password','newPass'))+
   groupBox('expertCategory','scopeGlobal','<p>'+t('expertHelp')+'</p>'+btn('expertProfiles',t('expertProfiles'))+
     (manage?' '+btn('expertServer',t('operate')):''))+'</div>'+(secured?field('current','','password'):''),async({password,current,disable,...config})=>{
  social.settings(config)
  config.speech=speechFields.read(config)
  for(const k of Object.keys(config))if(k.startsWith('say'))delete config[k]
  for(const k of nums)config[k]=Number(config[k])
  await post('config',{config:{...cfg,...config},password,current,disable})
  speech.stop()
  if(password)await post('login',{password})
  await load();toast(t('saved'))
 },'save',true)
 speechFields.bind()
 attachHelp(dialog.querySelector('form'),t)
}
function theme(){
 const mode=document.documentElement.dataset.theme==='light'?'dark':'light'
 document.documentElement.dataset.theme=mode;localStorage.setItem('rp-theme',mode)
}
document.documentElement.dataset.theme=localStorage.getItem('rp-theme')||'dark'
const avatar=o=>o.pic?`<img class="avatar" alt="" src="${esc(o.pic)}">`:`<span class="avatar">${esc(o.name?.slice(0,1).toUpperCase()||'✦')}</span>`
const date=o=>new Date(o.modified*1000).toLocaleDateString(cfg.lang,{day:'2-digit',month:'short',year:'numeric'})
function render(){
 if(maintenanceEnabled&&tabPlaying!==!!(story||parked)){
   tabPlaying=!!(story||parked)
   post('tab',{playing:tabPlaying}).catch(()=>{})
 }
 const positions=new Map([...app.querySelectorAll('.chat>.panel')].map(el=>[el.dataset.side,el.scrollTop]))
 const closed=[...app.querySelectorAll('.chat>.panel>details[data-block]:not([open])')].map(el=>el.dataset.block)
 app.classList.toggle('inPlay',!!story)
 app.dataset.layout=layout.view
 app.classList.toggle('compactActions',layout.compactActions)
 app.classList.toggle('stillBonds',layout.stillBonds)
 app.classList.toggle('hasHidden',blockKeys.some(k=>layout[k]==='hideBlock'))
 app.style.setProperty('--left-size',layout.left+'px')
 app.style.setProperty('--right-size',layout.right+'px')
 const oldFeed=$('#feed'),oldTop=oldFeed?.scrollTop
 const retain=oldFeed&&story===watching&&!followLatest&&(pageStart!==null||oldFeed.scrollHeight-oldFeed.clientHeight-oldTop>20)
 const anchor=retain&&visibleAnchor(oldFeed)
 followLatest=false
 const openFigures=new Set([...app.querySelectorAll('.figure[open]')].map(el=>el.dataset.figure))
 const collapsed=app.querySelector('.figures')?.open===false
 const statusOpen=!!app.querySelector('.playStatus[open]')
 const nav=(k,icon)=>btn('page',`<i>${icon}</i>${t(k)}`,'nav '+(!story&&page===k?'selected':''),k)
 app.innerHTML=`<aside><div class="logo"><img src="mark.svg" alt=""><div>RPfFree<small>RolePlay for Free</small></div></div>
 ${story?btn('manage',t('manageMode'),'primary start'):parked?btn('resumePlay',t('resumePlay'),'primary start'):btn('start','＋ '+t('newStory'),'primary start')}${nav('home','⌂')}${nav('stories','▤')}<h4>${t('library')}</h4>
 ${kinds.map((k,i)=>nav(k,symbols[i])).join('')}<div class="grow"></div>
 ${nav('help','?')}${btn('models','<i>◈</i>'+t('models'),'nav')}${btn('settings','<i>⚙</i>'+t('settings'),'nav')}
<small><b class="dot">●</b> ${t('private')} · 0.9.24</small></aside>
 <article><header>${btn('menu','☰','plain menu')}<strong>${story?esc(story.name):t(page)}</strong>
 ${parked?btn('resumePlay',t('resumePlay'),'primary'):''}
 ${story?`<small class="tag">${t(story.temp?'temp':'permanent')}</small>`:''}
 <span class="grow"></span>${story?btn('tools','<span aria-hidden="true">⚒</span><span class="toolName">'+t('tools')+'</span>','quick')+btn('scene','☷ '+t('sceneShort')+'<span>'+t('sceneSuffix')+'</span>','compact')+btn('end',t('clear')):''}
 ${btn('theme','◐','plain')}${secured?btn('logout',t('logout'), 'plain'):''}</header>
 ${story?chatView():library()}</article>`
 speech.paint()
 if(!story){watching=liveModel=null;probe++}
 if(story){
   if(watching!==story){
     watching=story;liveModel=null
     if(manage)checkModel(story)
   }
   showModel()
   showDelivery()
   $('aside').setAttribute('aria-label',t('manageMode'))
   $('header .menu').setAttribute('aria-label',t('manageMode'))
   if(collapsed&&app.querySelector('.figures'))app.querySelector('.figures').open=false
   if(statusOpen&&app.querySelector('.playStatus'))app.querySelector('.playStatus').open=true
   app.querySelector('.playStatus summary')?.addEventListener('click',e=>{
     const block=e.currentTarget.parentElement
     if(!block.open)requestAnimationFrame(()=>block.scrollIntoView({block:'nearest'}))
   })
   const strip=app.querySelector('.composer .row')
   const checkOverflow=()=>strip.classList.toggle('swipe',strip.scrollWidth>strip.clientWidth+4&&strip.scrollLeft<5)
   strip.onscroll=checkOverflow
   checkOverflow()
   for(const el of app.querySelectorAll('.chat>.panel>details[data-block]'))if(closed.includes(el.dataset.block))el.open=false
   for(const el of app.querySelectorAll('.figure'))if(openFigures.has(el.dataset.figure))el.open=true
   for(const el of app.querySelectorAll('.chat>.panel'))el.scrollTop=positions.get(el.dataset.side)||0
   $('[data-action=tools]').title=t('tools')
   $('header .compact').title=t('details')
   $('header .compact').setAttribute('aria-label',t('details'))
   $('[data-action=tools]').setAttribute('aria-label',t('tools'))
   if(retain)restoreAnchor(anchor,oldTop)
   else bottom()
 }
 document.querySelectorAll('[data-action="theme"]').forEach(b=>b.title=t('theme'))
}
const catalogs=libraryTools({t,esc,select})
const libraryCards=libraryUI({t,esc,field,select,dialog,db:()=>db})
function library(){
 const home=page==='home', k=home?'stories':page
 return `<section class="library">${home?`<div class="hero"><small>RPfFree &nbsp; / &nbsp; 0.9.24</small><h1>${t('first')}</h1><p>${t('welcome')}</p><div class="row">${btn('start','＋ '+t('newStory'),'primary')}${btn('newPerson',t('newCharacter'),'glass')}</div></div>
 ${!cfg.text?'<div class="setupNotice">'+t('setupNoTarget')+' '+btn('setup',t('setupTitle'),'primary')+'</div>':btn('setup',t('setupTitle'),'plain')}
 <h3>${t('library')}</h3><div class="counts">${kinds.map((x,i)=>btn('page',`<i>${symbols[i]}</i><span>${t(x)}</span><b>${db[x].length}</b>`,'count',x)).join('')}</div>`:''}
 <div class="row"><h2>${t(home?'recent':page)}</h2><span class="grow"></span>${home?'':`<input id="search" placeholder="${t('search')}">${kinds.includes(k)?btn('import',t('import')):''}${btn(k==='stories'?'start':'new','＋ '+t('new'),'primary')}`}</div>
 ${kinds.includes(k)?catalogs.filters(db[k]):''}
 <div class="cards">${(home?db[k].slice(0,6):db[k]).map(o=>`<div class="card" data-title="${esc(o.name.toLowerCase())}">
 ${btn('open',avatar(o)+`<span>${esc(o.name)}<small>${date(o)}${o.catalog?' · '+t(o.catalog.rating):''}</small></span>`,'cardTitle',o.id)}
 <div class="row">${k==='stories'?btn('open',t('continue')+' →','plain',o.id):btn('open',t('edit'),'plain',o.id)+btn('copy',t('duplicate'),'plain',o.id)+btn('export',t('export'),'plain',o.id)}
 ${btn('delete',t('delete'),'plain danger',o.id)}</div></div>`).join('')}</div>
 ${db[k].length?'':`<div class="empty">${t('empty')} · ${btn(k==='stories'?'start':'new',t(k==='stories'?'newStory':'new'),'plain')}</div>`}</section>`
}
function saveItem(kind,item){
 return post('save',{kind,id:item.id,rev:item.rev||0,item}).then(r=>Object.assign(item,r))
}
let pending=Promise.resolve()
async function persist(){
 reviews.invalidate()
 if(story)assignVoices(story,effective(cfg.speech,story))
 if(story&&!story.temp){
   dirty=true
   const s=story
   pending=pending.catch(()=>{}).then(async()=>{await saveItem('stories',s)})
   const current=pending
   await current
   if(current!==pending)return
   dirty=false
   const {id,name,rev,modified}=s
   db.stories=[{id,name,rev,modified},...db.stories.filter(o=>o.id!==id)]
 }
}
const checks=(ids=[])=>db.people.map(o=>`<label class="check"><input type="checkbox" name="members" value="${o.id}" ${ids.includes(o.id)?'checked':''}>${avatar(o)}${esc(o.name)}</label>`).join('')
const modes=['active','direct','silent','away']
function editorLinks(){
 const section=dialog.querySelector('section')
 const nav=document.createElement('nav')
 nav.className='editorLinks'
 for(const [key,selector] of [['relations','[name=relations]'],['addressTitle','.addressEditor'],['motivesTitle','.motiveEditor'],
   ['dubbing','#dubbing'],['playerPrivate','[name=ownKnowledge]'],['more','#extras']]){
   const el=section.querySelector(selector)
   if(!el)continue
   const link=document.createElement('button')
   link.type='button';link.textContent=t(key)
   link.onclick=()=>{
     const box=el.closest('details')
     if(box)box.open=true
     const target=el.matches('details')?el.querySelector('summary'):el
     target.focus({preventScroll:true});target.scrollIntoView({block:'center'})
   }
   nav.append(link)
 }
 section.prepend(nav)
}
function editor(kind,item={},guest=false){
 const o=copy(item), person=['people','players'].includes(kind)
 let pic=o.pic||''
 const fields=keys=>keys.split(' ').map(k=>field(k,o[k], 'area')).join('')
 const sound=kind==='people'?actorVoiceForm(voiceUI,cfg.speech,o,guest?story:null):null
 const browse=!guest?catalogs.editor(o)+libraryCards.editor(o,kind)+(person?artEditor(o):''):''
 modal(t(guest?'extra':kind),`<div class="grid">${field('name',o.name)}${person?field('age',o.age):''}</div>
 ${browse}
 ${person?`<div class="row"><div id="preview">${avatar(o)}</div>${btn('upload',t('addImage'))}${btn('erasePic','×')}${cfg.vision?btn('vision',t('vision')):''}</div>
 <p>${t('visionTip')}</p><div class="grid">${fields('appearance personality speech relations')}</div>
 ${btn('suggest',t('suggest'))}<div id="suggestion" hidden><p></p>${btn('append',t('append'))}</div>
 <details><summary>${t('pic')} · ${t('generate')}</summary><textarea id="portraitPrompt" placeholder="${t('prompt')}"></textarea>
 ${btn('portrait','✧ '+t('generate'))}</details>
 ${kind==='people'?social.agency(o,guest)+social.motives():''}
 ${sound?.html||''}
 <details id="extras" ${o.description||o.rules?'open':''}><summary>${t('more')}</summary>${fields('description rules')}<div class="grid">${fields('strengths weaknesses interests likes dislikes background notes examples')}</div></details>`:
 kind==='worlds'?worldFields(o):
 select('playerId',o.playerId,choices('players'),'players')+select('worldId',o.worldId,choices('worlds'),'worlds')+
 select('playerCharacterId',o.playerCharacterId,choices('people'),'linkedRole')+fields('narratorRules')+checks(o.members)}
 `,async(d,f)=>{
   if(!d.name.trim())throw Error('name')
   if(!guest){catalogs.read(o,d,f);libraryCards.read(o,kind,d,f)}
   if(sound){
     social.readAgency(d,o);d.motives=social.readMotives(d)
     const setting=sound.read()
     if(setting)o.dubbing=setting
     else delete o.dubbing
   }
   const record={...o,...d,id:o.id||uid(),name:d.name.trim()}
   if(person)record.pic=pic
   if(kind==='worlds'){
     record.constantLore=f.has('constantLore')
     record.worldEntries=worlds.read()
   }
   if(kind==='groups')record.members=f.getAll('members')
   if(guest){
     record.mode??='active'
     const cast=o.id?story.cast.map(c=>c.id===record.id?record:c):story.cast.concat(record)
     validate(cast,story.player)
     story.cast=cast;syncPlaces(story);await persist();render()
   }else{
     await saveItem(kind,record);await load()
     if(page===kind){
       const saved=[...app.querySelectorAll('.cardTitle')].find(x=>x.dataset.id===record.id)
       saved?.classList.add('selected')
       saved?.scrollIntoView({block:'nearest'})
     }
   }
 },'save',true)
 if(kind==='worlds')worlds.bind(o,db.people)
 if(!person)return
 sound?.bind()
 editorLinks()
 if(kind==='people')social.motiveForm(o,guest)
 const preview=$('#preview')
 const result=$('#suggestion'),form=dialog.querySelector('form')
 const suggest=form.querySelector('[data-action=suggest]')
 let job
 const cancelDraft=()=>{
   if(!job)return
   const request=job
   job=null
   cancelRequest(request)
 }
 // close is queued. A previous dialog can still deliver it after this editor opens.
 function editorClosed(){
   if(dialog.open&&form.isConnected)return
   dialog.removeEventListener('close',editorClosed)
   cancelDraft()
 }
 dialog.addEventListener('close',editorClosed)
 suggest.onclick=async()=>{
   if(job){cancelDraft();suggest.textContent=t('suggest');return}
   const fields=Object.fromEntries(['name','age','appearance','personality','speech','relations','description']
     .map(k=>[k,form.elements.namedItem(k).value.trim()]))
   if(!Object.values(fields).some(Boolean))return error(Error('name'))
   result.hidden=true
   const request=job={id:uid(),controller:new AbortController()}
   suggest.textContent=t('waiting')+' · '+t('stop')
   try{
     const answer=await post('draft',{id:request.id,fields,...routing(story)},request.controller.signal)
     if(request!==job||!form.isConnected)return
     result.querySelector('p').textContent=answer.text
     result.hidden=false
   }catch(e){if(request===job&&!request.controller.signal.aborted)error(e)}
   finally{if(request===job){job=null;suggest.textContent=t('suggest')}}
 }
 result.querySelector('button').onclick=()=>{
   const area=form.elements.namedItem('description')
   area.value=[area.value,result.querySelector('p').textContent].filter(Boolean).join('\n')
   result.hidden=true
   $('#extras').open=true
   area.focus()
 }
 const setPic=(p,index=-1)=>{pic=p;preview.innerHTML=avatar({...o,pic});o.artwork?.forEach((a,i)=>a.portrait=i===index)}
 for(const b of dialog.querySelectorAll('[data-action="setPortrait"]'))b.onclick=async e=>{
   e.stopPropagation()
   const i=Number(b.dataset.id),data=o.artwork[i].original
   const blob=new Blob([Uint8Array.from(atob(data.split(',')[1]),x=>x.charCodeAt(0))],{type:data.slice(5,data.indexOf(';'))})
   setPic(await portrait(blob),i)
   preview.scrollIntoView({block:'center'})
 }
 $('[data-action="portrait"]').onclick=async e=>{
   const appearance=dialog.querySelector('[name=appearance]').value
   const prompt=['portrait',appearance,$('#portraitPrompt').value].filter(Boolean).join(', ')
   const b=e.currentTarget,old=b.textContent
   b.disabled=true;b.textContent=t('loading')
   try{setPic((await post('picture',{prompt})).pic);preview.scrollIntoView({block:'center'})}
   finally{b.disabled=false;b.textContent=old}
 }
 $('[data-action="upload"]').onclick=()=>pick('image/png,image/jpeg,image/webp',async f=>setPic(await portrait(f)))
 $('[data-action="erasePic"]').onclick=()=>setPic('')
 if(cfg.vision)$('[data-action="vision"]').onclick=async e=>{
   if(!pic)return
   e.target.disabled=true
   const target=dialog.querySelector('[name=appearance]')
   try{target.value=(await post('vision',{pic})).text}finally{e.target.disabled=false}
 }
}
function imagePicker(item,i){
 const pictures=[...(item.artwork||[]).map((a,j)=>[j,a.original,a.name||a.type,a.credits,a.portrait])]
 if(item.pic&&!item.artwork?.some(a=>a.portrait))pictures.push(['pic',item.pic,t('pic')])
 if(item.worldPic)pictures.push(['worldPic',item.worldPic,t('worldPic')])
 if(item.narratorPic)pictures.push(['narratorPic',item.narratorPic,t('narratorPic')])
 return pictures.length?'<div class="artGrid">'+pictures.map(([key,url,name,rights,primary])=>
   '<label><img loading="lazy" src="'+esc(url)+'" alt=""><input type="checkbox" checked name="art'+i+'_'+key+'">'+
   esc((primary?t('pic')+' · ':'')+name)+'<small>'+esc(Object.values(rights||{}).join(' · '))+'</small></label>').join('')+'</div>':''
}
function selectImages(dest,item,i,data){
 if(item.artwork){
   dest.artwork=item.artwork.filter((a,j)=>data.has('art'+i+'_'+j))
   if(!dest.artwork.length)delete dest.artwork
 }
 if(item.pic&&(item.artwork?.some(a=>a.portrait)?dest.artwork?.some(a=>a.portrait):data.has('art'+i+'_pic')))dest.pic=item.pic
 if(item.worldPic&&data.has('art'+i+'_worldPic'))dest.worldPic=item.worldPic
 if(item.narratorPic&&data.has('art'+i+'_narratorPic'))dest.narratorPic=item.narratorPic
}
function artEditor(o){
 if(!o.artwork?.length)return ''
 return '<details><summary>'+t('artwork')+' · '+o.artwork.length+'</summary><small>'+t('artHelp')+'</small><div class="artGrid">'+
 o.artwork.map((a,i)=>'<div><img loading="lazy" src="'+esc(a.original)+'" alt=""><small>'+esc([a.name||a.type,...Object.values(a.credits||{})].join(' · '))+
 '</small>'+btn('setPortrait',t('setPortrait'),'plain',i+'')+'</div>').join('')+'</div></details>'
}
async function importLibrary(file,kind){
 const {rows,label,notes,ignored,skipped}=await inspectFile(file,kind)
 const names=copies(rows,db)
 const human=Object.fromEntries(rows.map((r,i)=>[r.ref,names[i].item.name]))
 human.narrator=t('narrator');human.player=t('player')
 const show=(k,v)=>{
   if(['book','passive','voice','dubbing'].includes(k))return '<details><summary>'+t('details')+'</summary><pre class="exchangeText">'+esc(JSON.stringify(v,null,2))+'</pre></details>'
   if(k==='catalog')return '<details><summary>'+t(v.rating)+' · '+t('rawTags')+'</summary><pre>'+esc(JSON.stringify(v,null,2))+'</pre></details>'
   if(['playerId','playerCharacterId','worldId'].includes(k))return esc(human[v])
   if(Array.isArray(v)){
     const text=JSON.stringify(v,(key,value)=>{
       if(Array.isArray(value)&&['actors','known','targets','members','bookIds'].includes(key))return value.map(r=>human[r])
       return key==='to'?human[value]:value
     },2)
     return '<details><summary>'+v.length+' · '+t('details')+'</summary><pre>'+esc(text)+'</pre></details>'
   }
   return '<div class="exchangeText">'+esc(typeof v==='boolean'?t(v?'on':'off'):v)+'</div>'
 }
 const body='<div class="exchange"><strong>'+esc(label)+'</strong><p>'+t('reviewCards')+'</p>'+
   '<p id="importStatus" class="notice" role="status"></p>'+
   (skipped?.length?'<details><summary>'+t('skippedAssets')+' · '+skipped.length+'</summary><ul>'+skipped.map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul></details>':'')+
   notes.filter(k=>k!=='skippedAssets'||!skipped?.length).map(k=>'<p class="notice">'+t(k)+'</p>').join('')+
   (ignored.length?'<p>'+t('unmapped')+' · '+esc(ignored.join(', '))+'</p>':'')+
   rows.map(({item,kind},i)=>{
     const name=names[i].item.name
     return '<fieldset><legend><label class="check"><input type="checkbox" checked name="row'+i+'">'+t(kind)+' · '+esc(name)+'</label></legend>'+
       (name!==item.name?'<p class="notice">'+t('renamedCopy')+' · '+esc(item.name)+' → '+esc(name)+'</p>':'')+
       '<details '+(rows.length===1?'open':'')+'><summary>'+t('chooseFields')+'</summary>'+
       imagePicker(item,i)+
       Object.entries(item).filter(([k,v])=>!['name','pic','artwork','worldPic','narratorPic'].includes(k)&&v!==''&&(!Array.isArray(v)||v.length)).map(([k,v])=>
       '<div><label class="check"><input type="checkbox" name="'+i+'_'+k+'" '+(k==='dubbing'?'':'checked')+'>'+esc(t(k))+'</label>'+show(k,v)+'</div>').join('')+
       '</details></fieldset>'
   }).join('')+'</div>'
 modal(t('previewCard'),body,async(_,data)=>{
   const chosen=rows.flatMap(({ref,kind,item},i)=>{
     if(!data.has('row'+i))return []
     const value={name:item.name}
     selectImages(value,item,i,data)
     for(const k of Object.keys(item))if(data.has(i+'_'+k))value[k]=item[k]
     if(!value.catalog&&item.catalog){
       const originals=item.catalog.originals.map(credits).filter(c=>Object.keys(c).length)
       if(originals.length)value.catalog=catalog({originals})
     }
     if(kind==='groups')value.members??=[]
     return [{kind,ref,item:value}]
   })
   const fresh=copies(chosen,db)
   await post('import-library',{copies:fresh})
   dialog.close()
   page=fresh[0].kind
   await load();toast(t('importedNew')+' · '+fresh.length)
 },'createCopies',true)
 const previewForm=dialog.querySelector('form')
 previewForm.onchange=()=>reviewSelection(rows,previewForm,t)
 previewForm.onchange()
}
function exportLibrary(kind,o){
 const one=bundle(db,kind,o.id,false,true)
 const types=[['single',t('oneCard')]]
 if(one.missing)types.push(['linked',t('wholeSet')])
 if(kind==='people')types.push(['v2','Character Card V2 · JSON'],['v3','Character Card V3 · JSON'],['png','Character Card V3 · PNG'],['charx','Character Card V3 · CHARX'],['aicc','AICC 1.0 · JSON'])
 if(kind==='worlds'&&o.worldEntries?.length)types.push(['lore','Lorebook V3 · JSON'],['wi','World Info · JSON'])
 let selected
 modal(t('export')+' · '+o.name,select('packageType',kind==='groups'&&one.missing?'linked':'single',types,'exportFormat')+
   '<div class="exchange" id="packageContents"></div><p>'+t('exportLibraryHint')+'</p>',async (d,f)=>{
     if(!selected||selected.type!==d.packageType)throw Error('badExchange')
     if(selected.sensitive&&!f.has('sharePrivate'))throw Error('sharePrivate')
     const payload=structuredClone(selected.data)
     const targets=payload.items?.map(r=>r.item)||(selected.books?[payload.data.extensions.rpffree]:[])
     targets.forEach((v,i)=>{
       const item={...v}
       if(!f.has("includeVoice"))delete v.dubbing
       delete v.pic;delete v.worldPic;delete v.artwork;delete v.narratorPic
       selectImages(v,item,i,f)
     })
     let file
     if(selected.books){
       const books=selected.books.filter((b,i)=>f.has('includeBook'+i)).map(toLorebook)
       if(books.length)payload.data.character_book=books[0]
       if(books.length>1)payload.data.extensions.rpffree.additionalBooks=books.slice(1)
       file=await portable(payload,selected.type)
     }else file=new Blob([JSON.stringify(payload)],{type:'application/json'})
     if(file.size>24*MB)throw Error('exchangeSize')
     const url=URL.createObjectURL(file)
     const link=document.createElement('a')
     const suffix={single:'.rpffree.json',linked:'.rpffree.json',png:'.png',charx:'.charx',aicc:'.aicc.json',lore:'.lorebook.json'}
     link.download=o.name.replace(/[^\p{L}\d_-]+/gu,'-').slice(0,80)+(suffix[selected.type]||'.json')
     link.href=url;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
   },'downloadSet')
 const type=dialog.querySelector('[name=packageType]'),el=dialog.querySelector('#packageContents')
 function preview(){
   selected=null
   try{
     if(['v2','v3','png','charx','aicc'].includes(type.value)){
       const books=(o.bookIds||[]).map(id=>find('worlds',id)).filter(Boolean)
       selected={type:type.value,data:exportCard(o,kind,true),books}
       el.innerHTML=(o.dubbing?toggle('includeVoice',false,'shareVoice'):'')+t('v2Loss')+
         '<p>'+t(type.value==='v2'?'extensionPic':type.value==='aicc'?'aiccPic':'standardPic')+'</p>'+imagePicker(selected.data.data.extensions.rpffree,0)+
         (type.value==='png'?'<p>'+t('needPortrait')+'</p>':'')+
         (o.bookIds?.length?'<p>'+t('publicOnly')+'</p>'+books.map((b,i)=>{
           const n=toLorebook(b).entries.length
           return '<label class="check"><input type="checkbox" name="includeBook'+i+'" '+(n?'':'disabled')+'>'+esc(b.name)+' · '+n+' / '+(b.worldEntries?.length||0)+'</label>'
         }).join('')+(o.bookIds.length!==books.length?'<p>'+t('lostBook')+'</p>':''):'')
       return
     }
     if(['lore','wi'].includes(type.value)){
       const b=toLorebook(o)
       el.textContent=t('publicOnly')+' · '+b.entries.length+' / '+o.worldEntries.length
       if(!b.entries.length)return
       selected={type:type.value,data:type.value==='lore'?{spec:'lorebook_v3',data:b}:worldInfo(b)}
       return
     }
     const {data,missing}=type.value==='linked'?bundle(db,kind,o.id,true,true):one
     const sensitive=data.items.some(({item:v})=>v.notes||v.development||v.archivedRules||v.motives?.some(m=>m.secret)||
       v.worldEntries?.some(e=>e.scope!=='all'||e.disabled||e.actors?.length||e.places))
     selected={type:type.value,data,sensitive}
     el.innerHTML=(sensitive?toggle('sharePrivate'):'')+(data.items.some(r=>r.item.dubbing)?toggle('includeVoice',false,'shareVoice'):'')+'<ul>'+data.items.map((r,i)=>'<li>'+t(r.kind)+' · '+esc(r.item.name)+imagePicker(r.item,i)+'</li>').join('')+'</ul>'+
       (missing?'<p class="notice">'+t('missingRefs')+' · '+missing+'</p>':'')
   }catch(e){el.textContent=t(e.message)}
   finally{dialog.querySelector('footer .primary').disabled=!selected}
 }
 type.onchange=preview;preview()
}
function pick(accept,fn){
 const input=document.createElement('input');input.type='file';input.accept=accept
 input.hidden=true;document.body.append(input)
 input.oncancel=()=>input.remove()
 input.onchange=()=>{const f=input.files[0];input.remove();if(f)fn(f)}
 input.click()
}
function download(name,url){
 if(!confirm(t('exportWarning')))return
 let a=document.createElement('a');a.download=name;a.href=url;a.click()
}
function validate(cast,player){
 const names=[player,...cast].map(c=>c.name.trim().toLowerCase())
 if(new Set(names).size!==names.length)throw Error('duplicateName')
}
// Edit the story copy in memory. Keep the start form (including unsaved choices)
// detached until the editor is accepted or cancelled. No model or library write.
function editMine(){
 const s=story
 playerEditor(s.player,knownCast(s),s.temp,async record=>{
   if(s!==story||running)throw Error('cancelled')
   validate(knownCast(s),record)
   const original=s.player
   s.player={...original,...record,id:original.id||'player'}
   try{await persist()}catch(err){s.player=original;throw err}
   render();toast(t('saved'))
 },true)
}
function playerEditor(item,targets,temporary,done,live=false){
 const parent=live?null:dialog.querySelector('form'),section=parent?.querySelector('section'),top=section?.scrollTop
 const restore={onclick:dialog.onclick,oncancel:dialog.oncancel,oninput:dialog.oninput}
 const o=copy(item),fields=keys=>keys.split(' ').map(k=>field(k,o[k],'area')).join('')
 let pic=o.pic||''
 function back(record){
   if(!dialog.open||!form.isConnected)return
   dialog.replaceChildren(parent)
   Object.assign(dialog,restore)
   section.scrollTop=top
   if(record)done(record)
 }
 modal(t(live?'editMine':'makePlayer'),'<p class="notice">'+t(temporary?'volatilePlayer':'savedPlayer')+'</p>'+
   '<div class="grid">'+field('name',o.name)+field('age',o.age)+'</div>'+
   '<div class="row"><div id="preview">'+avatar(o)+'</div>'+btn('upload',t('addImage'))+btn('erasePic','×')+'</div>'+
   '<p>'+t('publicTraits')+'</p><div class="grid">'+fields('appearance personality speech relations')+'</div>'+
   '<details id="extras"><summary>'+t('more')+'</summary><div class="grid">'+field('strengths',o.strengths,'area','abilities')+fields('description weaknesses interests likes dislikes background')+'</div></details>'+
   social.agency(o,false,targets)+social.motives()+
   '<details><summary>'+t('playerPrivate')+'</summary><p>'+t('personalOnly')+'</p>'+fields('ownKnowledge notes rules examples')+'</details>',
   d=>{
     if(!d.name.trim())throw Error('name')
     social.readAgency(d,o)
     d.motives=social.readMotives(d)
     const record={...d,id:'player',name:d.name.trim(),pic}
     if(live){
       delete record.noAgency
       return done(record)
     }
     back(record)
   },live?'save':'usePlayer',true)
 const form=dialog.querySelector('form')
 social.motiveForm(o,false,targets)
 editorLinks()
 if(!live)dialog.oncancel=e=>{e.preventDefault();back()}
 if(!live)dialog.onclick=e=>{if(e.target.closest('[data-action=close]')){e.stopPropagation();back()}}
 let version=0
 const picture=p=>{pic=p;form.querySelector('#preview').innerHTML=avatar({pic,name:form.elements.namedItem('name').value})}
 form.querySelector('[data-action=upload]').onclick=()=>{
   const v=++version
   pick('image/png,image/jpeg,image/webp',async f=>{
     const image=await portrait(f)
     if(form.isConnected&&dialog.open&&v===version)picture(image)
   })
 }
 form.querySelector('[data-action=erasePic]').onclick=()=>{version++;picture('')}
 form.elements.namedItem('name').focus()
}
function start(){
 let custom,volatile=false
 const accepted=new Map()
 modal(t('newStory'),'<div class="roleGrid">'+['free','templates','ai'].map(k=>
   '<label class="check"><input type="radio" name="entry" value="'+k+'" '+(k==='free'?'checked':'')+'>'+t('entry_'+k)+'</label>').join('')+'</div>'+
   '<small>'+t('groupEntryHelp')+'</small>'+field('name','','text','storyTitle')+toggle('temp')+'<small>'+t('tempTip')+'</small>'+
   '<fieldset id="fromLibrary" hidden disabled><legend>'+t('library')+'</legend><div class="grid">'+
   select('group','',choices('groups'),'groups')+select('world','',choices('worlds'),'worlds')+'</div>'+
   '<details id="moreCast"><summary>'+t('extraCast')+'</summary>'+checks()+'</details></fieldset>'+
   '<h3>'+t('myRole')+'</h3><div id="freeStart">'+field('alias','','text','myName')+'<small>'+t('freeHelp')+'</small></div>'+
   '<div id="playerSources"></div><div id="roleChoices" class="roleGrid"></div>'+
   '<div id="cardPick">'+select('card','',choices('people'),'people')+'</div>'+
   '<div id="personaPick">'+select('player','',choices('players'),'players')+'</div>'+
   '<div id="customPick">'+btn('makePlayer',t('makePlayer'))+'<small id="playerScope"></small></div>'+
   '<div id="lineup" class="notice" role="status"></div><fieldset id="generator" hidden disabled></fieldset>'+
   field('scene','','area')+'<div id="suggestCast"></div><div id="cardStart"></div><div id="catalogCues"></div>'+directions.shell()+'<details><summary>'+t('options')+' · '+t('mainProfile')+'</summary>'+
   select('narrator','auto',['auto','manual','off'])+models.choice()+guestSelect('confirm')+'<small>'+t('guestHint')+'</small></details><div id="genPreview" hidden></div>',async d=>{
     models.requireProfile(d.profileId,d.temp)
     const generated=builder.active()?builder.pack():null
     const roles=generated?.roles||resolve(),{cast,player}=roles,world=free()?null:find('worlds',d.world),group=currentGroup()
     validate(cast,player)
     if(!cast.length&&d.narrator==='off')throw Error('chooseCast')
     if(!d.temp&&roles.playerSource==='custom'&&volatile&&!confirm(t('allowPersistent'))){el('temp').checked=true;refresh();throw Error('volatilePlayer')}
     const next={id:uid(),features:cfg.features,style:Object.fromEntries(styleKeys.map(k=>[k,cfg[k]])),name:d.name,...roles,world:world?.world||'',lore:world?.lore||'',scene:d.scene,narrator:d.narrator,messages:[],memory:'',temp:!!d.temp,
       profileId:d.profileId,guests:d.guests,constantLore:!!world?.constantLore,narratorRules:group?.narratorRules||'',narratorPic:group?.narratorPic||''}
     if(world?.worldEntries?.length)next.worldEntries=worldCopy(world)
     if(!generated&&!free()){
       const greeting=libraryCards.apply(next,world,form)
       if(greeting)next.messages.push(witness(next,{role:greeting.id,name:greeting.name,text:greeting.text,manualOnly:true}))
     }
     if(world?.pic)next.worldPic=world.pic
     if(generated)Object.assign(next,roles,{name:d.name.trim()||roles.world.split(' — ')[0].slice(0,80)||t('genDefaultTitle')})
     const selected=readDirections()
     if(Object.keys(selected).length)next.directions=selected
     syncPlaces(next)
     assignVoices(next,effective(cfg.speech,next))
     if(!next.temp&&generated){
       const copies=generated.copies
       const saved=await post('start-draft',{item:next,copies})
       Object.assign(next,saved.pop())
       copies.forEach(({kind,item},i)=>db[kind].unshift(Object.assign(item,saved[i])))
     }else if(!next.temp)await saveItem('stories',next)
     if(!form.isConnected||!dialog.open)return
     if(!next.temp){
       const {id,name,rev,modified}=next
       db.stories.unshift({id,name,rev,modified})
     }
     story=next;render()
   },'start',true)
 models.bindChoice()
 const readDirections=directions.bind()
 const form=dialog.querySelector('form'),el=k=>form.elements.namedItem(k),val=k=>el(k)?.value
 const free=()=>val('entry')!=='templates',currentGroup=()=>free()?null:find('groups',val('group'))
 const members=[...form.querySelectorAll('[name=members]')]
 const source=()=>free()?(useDraft?'custom':'alias'):val('source')
 let useDraft=false
 const builder=generator({form,btn,t,esc,uid,post,error,models,getCfg:()=>cfg,readDirections,
   manual:()=>({...resolve('alias').player,...(useDraft?custom:{}),customPlayer:useDraft})})
 form.addEventListener('keydown',e=>{
   if(builder.active()&&e.key==='Enter'&&e.target.tagName==='INPUT')e.preventDefault()
 })
 el('alias').maxLength=80
 function resolve(force){
   const intro=introduction(val('scene')||'')
   const roles=startRoles({people:db.people,personas:db.players,group:currentGroup(),source:force||source(),custom,
     alias:val('alias').trim()||intro.own||t('player'),take:source()==='member'?val('take'):val('card'),personaId:val('player'),
     selected:free()?[]:members.filter(b=>b.checked).map(b=>b.value)})
   if(!force&&!builder.active()){
     const {names,group}=openingChoices(roles,val('scene'),val('guests'))
     for(const r of group?.rows||[])if(accepted.has(r.name))
       roles.cast.push({...r,id:accepted.get(r.name),guest:true,contact:true,dynamic:true,mode:'active'})
     for(const name of names)if(accepted.has(name))roles.cast.push({name,id:accepted.get(name),guest:true,mode:'active'})
   }
   return roles
 }
 function refresh(){
   const mode=source(),simple=free()
   $('#fromLibrary').disabled=$('#fromLibrary').hidden=simple
   $('#freeStart').hidden=mode!=='alias'
   $('#playerSources').hidden=simple
   $('#roleChoices').hidden=mode!=='member'
   $('#cardPick').hidden=mode!=='card'
   $('#personaPick').hidden=mode!=='persona'
   $('#customPick').hidden=!simple&&mode!=='custom'
   $('#playerScope').textContent=t(el('temp').checked?'volatilePlayer':'savedPlayer')
   form.querySelector('[data-action=makePlayer]').textContent=custom?t('editPlayer'):t('makePlayer')
   form.querySelector('[data-action=useAlias]').hidden=!simple||!useDraft
   for(const box of members)box.disabled=box.dataset.member==='yes'||(mode==='card'&&box.value===val('card'))
   const line=$('#lineup')
   line.hidden=builder.active()
   $('#suggestCast').replaceChildren()
   $('#catalogCues').replaceChildren()
   try{
     const {player,cast}=resolve()
     libraryCards.starters(cast,player,find('worlds',val('world')),!simple&&!builder.active())
     validate(cast,player)
     line.textContent=t('player')+' · '+player.name+'\n'+t('aiCast')+' · '+(cast.map(c=>c.name).join(', ')||'—')+'\n'+t('narrator')+' · '+t(val('narrator'))+
     '\n'+t('guests')+' · '+el('guests').selectedOptions[0].textContent
     if(!builder.active()){
       if(!free()){
         const options=suggestions([currentGroup(),find('worlds',val('world')),find('players',val('player')),find('people',val('card')),
           ...cast.map(c=>find('people',c.id)),find('people',val('take'))],t)
         const words=Object.values(options).flat()
         if(words.length){
           const add=document.createElement('button')
           add.type='button';add.className='plain';add.textContent=t('takeCues')+' · '+words.join(', ')
           add.onclick=()=>readDirections.include(options)
           $('#catalogCues').append(add)
         }
       }
       const {names,group}=openingChoices({player,cast:cast.filter(c=>!c.guest)},val('scene'),val('guests'))
       if(group)names.push(...group.rows.map(r=>r.name))
       if(names.length)$('#suggestCast').innerHTML='<small>'+t(group?.ambiguous?'meetResolve':'candidateTip')+'</small><div class="row">'+names.map(n=>{
         const row=group?.rows.find(x=>x.name===n)
         const proof=contactProof({messages:[],scene:val('scene')},row?.anchor)
         const exclusive=row&&group.ambiguous?' data-exclusive':''
         return '<label class="check"><input type="checkbox"'+exclusive+' data-candidate="'+esc(n)+'" '+(accepted.has(n)?'checked':'')+'>'+esc(n)+(proof?' · '+esc(proof.excerpt):'')+'</label>'
       }).join('')+'</div>'
     }
   }catch(e){line.textContent=t(e.message)}
   builder.update()
 }
 function chooseGroup(){
   const group=currentGroup(),{members:cards,link,original}=groupRoles(db.people,group,db.players)
   el('world').value=group?.worldId||''
   el('player').value=original?.id||''
   el('card').value=''
   for(const box of members){
     box.checked=cards.some(c=>c.id===box.value)
     box.dataset.member=box.checked?'yes':'no'
   }
   const options=[...(cards.length?['member']:[]),'card','persona','custom','alias']
   const initial=link?'member':'alias'
   $('#playerSources').innerHTML=select('source',initial,options.map(k=>[k,t('source_'+k)]),'playerSource')
   $('#roleChoices').innerHTML=cards.map(c=>'<label class="check"><input type="radio" name="take" value="'+esc(c.id)+'" '+
     (c===(link||cards[0])?'checked':'')+'>'+avatar(c)+esc(c.name)+'</label>').join('')
   refresh()
 }
 $('#customPick').insertAdjacentHTML('beforeend',btn('useAlias',t('source_alias'),'plain'))
 form.querySelector('[data-action=useAlias]').onclick=e=>{e.stopPropagation();useDraft=false;refresh()}
 form.querySelector('[data-action=makePlayer]').onclick=e=>{
   e.stopPropagation()
   playerEditor(custom||{name:val('alias')},resolve('alias').cast,el('temp').checked,record=>{
     custom=record;useDraft=true;volatile=volatile||el('temp').checked
     refresh()
   })
 }
 el('group').onchange=chooseGroup
 form.onchange=e=>{
   if(e.target.name==='linkBook')return
   if(['alias','scene'].includes(e.target.name))return
   const name=e.target.dataset.candidate
   if(name){
     if(e.target.checked&&e.target.hasAttribute('data-exclusive'))
       for(const other of form.querySelectorAll('[data-exclusive]'))accepted.delete(other.dataset.candidate)
     if(e.target.checked)accepted.set(name,uid())
     else accepted.delete(name)
   }
   if(el('temp').checked&&custom)volatile=true
   refresh()
 }
 el('alias').oninput=refresh
 el('scene').oninput=()=>{accepted.clear();refresh()}
 $('#suggestCast').after($('#lineup'))
 chooseGroup()
}
let draft='',publicDraft=null
function delivery(){
 if(story.circle)return story.circle
 if(ooc||draft.trim().startsWith('/ooc ')||publicDraft===story.id)return null
 return whisper(story,draft.trim())
}
function chooseDelivery(){
 const s=story
 const implicit=!s.circle&&whisper(s,draft.trim())
 social.channel(implicit?all=>{publicDraft=all?s.id:null}:undefined)
}
function showDelivery(){
 const hint=$('#delivery')
 if(!hint||!story)return
 const ids=delivery(),thought=story.circle?.length===0
 const directing=ooc||draft.trim().startsWith('/ooc ')
 hint.textContent=thought?'🔒 '+t('oneThought'):ids?.length?'🔒 '+t('privateGroup')+' · '+ids.map(id=>participant(story,id)?.name||'…').join(', '):
   ids?'🔒 '+t('unclearWhisper'):directing?t('direction'):publicDraft===story.id?t('everyone'):''
 const button=$('.write [data-action=send]')
 if(button)button.textContent=thought?t('saveThought'):ids&&!ids.length?t('audience'):t('send')+' ↑'
}
const modeText=()=>t(guestMode(story)==='off'?'onlyManual':guestMode(story)==='confirm'?'askGuest':'auto')
function contactReview(){
 const s=story,options=[]
 for(let i=s.messages.length-1;i>=Math.max(0,s.messages.length-24);i--){
   const m=s.messages[i]
   if(!['player','narrator'].includes(m.role)||!m.text||m.private||m.limits||m.circle||m.thought||m.ignoreMemory||m.silent)continue
   options.push([String(i),'#'+(i+1)+' · '+t(m.role)+' · '+m.text.slice(0,68)])
 }
 if(!options.length||s.circle)return modal(t('contactReview'),t('meetBarrier'))
 modal(t('contactReview'),'<small>'+t('guests')+' · '+esc(modeText())+'</small><p>'+t('meetInstruction')+'</p>'+
   select('meetOrigin',options[0][0],options)+'<div id="meetDecision"></div>',async d=>{
     const i=Number(d.meetOrigin)
     if(story!==s||!admitContact(s,i,Number(d.meetNumber)))throw Error('guestConflict')
     syncPlaces(s);await persist();render()
   },'meetAdd')
 const source=dialog.querySelector('[name=meetOrigin]')
 source.onchange=()=>{
   const {reason,slots,evidence}=reviewContact(s,Number(source.value))
   dialog.querySelector('#meetDecision').innerHTML=fullContactSource(Number(source.value))+(slots?
     select('meetNumber','1',Array.from({length:slots},(_,i)=>[String(i+1),String(i+1)])):'<p>'+t(reason)+'</p>')+
     '<details><summary>'+t('meetWhy')+'</summary>'+(slots||evidence?'<p>'+t(evidence||reason)+'</p>':'')+'<small>'+t('meetNote')+'</small></details>'
   dialog.querySelector('footer .primary').disabled=!slots
 }
 source.onchange()
}
function guestSettings(){
 storyStyle('playCategory')
 const control=dialog.querySelector('select[name=guests]')
 control.focus({preventScroll:true})
 control.scrollIntoView({block:'center'})
}
const guestSelect=value=>select('guests',value,[['off',t('onlyManual')],['confirm',t('askGuest')],['auto',t('auto')]])
function fullContactSource(i,anchor){
 const m=story.messages[i]
 if(!m?.text||story.circle||m.private||m.circle||m.limits||m.thought||m.silent||m.ignoreMemory||!['player','narrator'].includes(m.role))return ''
 let at=0,html=''
 for(const [a,b] of contactRanges(m,anchor)){
   html+=esc(m.text.slice(at,a))+'<mark>'+esc(m.text.slice(a,b))+'</mark>'
   at=b
 }
 return '<details class="contactText"><summary>'+t('meetFullText')+' · #'+(i+1)+'</summary><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+html+esc(m.text.slice(at))+'</p>'+origin(i)+'</details>'
}
function contactClue(r,brief=false){
 const proof=contactProof(story,r.anchor,draft.trim())
 if(!proof)return ''
 const {at,kind}=r.anchor
 const where=at===story.messages.length?t('meetDraft'):at===-1?t('opening'):'#'+(at+1)
 return '<small>'+esc(t(kind))+' · '+esc(where)+(proof.excerpt?' · „'+esc(proof.excerpt)+'“':'')+'</small>'+
   (!brief&&at>=0?fullContactSource(at,r.anchor):'')
}
function groupChoices(group,after){
 const alternative=group.ambiguous
 const options=group.rows.map((r,i)=>{
   const input=alternative?'<input type="radio" name="candidate" value="'+i+'">':
     '<input type="checkbox" '+(group.uncounted?'':'checked')+' name="meet'+i+'">'
   return '<div><label class="check">'+input+esc(r.name)+'</label>'+contactClue(r)+'</div>'
 }).join('')
 const known=alternative?knownCast(story).filter(c=>['active','direct'].includes(c.mode)&&
   (!after||story.messages[group.source]?.seen?.includes(c.id))).map(c=>
   '<label class="check"><input type="radio" name="candidate" value="known-'+esc(c.id)+'">'+t('meetExisting')+' · '+esc(c.name)+'</label>').join(''):''
 const contact=after&&!group.rows.some(r=>r.anchor?.at===group.source)?fullContactSource(group.source):''
 return '<p>'+t(alternative?'meetResolve':group.uncounted?'contactCount':'contactHint')+'</p>'+options+known+contact
}
function offerGroup(group,after=false){
 const s=story
 modal(t('meetGroup'),groupChoices(group,after)+(after?'':btn('declineMeet',t('withoutGuests'),'plain')),async d=>{
   if(s!==story||running)throw Error('cancelled')
   if(group.ambiguous&&d.candidate?.startsWith('known-')){
     const c=s.cast.find(x=>x.id===d.candidate.slice(6)&&['active','direct'].includes(x.mode))
     if(!c)throw Error('guestConflict')
     if(!after){dialog.close();return send('existingRole',null,c)}
     const m=s.messages[group.source]
     if(s.pendingGuest!==group||!m?.seen?.includes(c.id))throw Error('guestConflict')
     m.declinedContact=true
     delete s.pendingGuest;await persist();render()
     return
   }
   const selection={...group,uncounted:false,ambiguous:false,rows:group.rows.filter((_,i)=>
     group.ambiguous?d.candidate===String(i):d['meet'+i])}
   if(!selection.rows.length)throw Error('choose')
   if(after){
     if(s.pendingGuest!==group||!joinGroup(s,selection,s.messages[group.source]))throw Error('guestConflict')
     delete s.pendingGuest;syncPlaces(s);await persist();render()
   }else{
     dialog.close()
     await send('meet',selection)
   }
 },after?'acceptGuest':'meetSend')
 const no=dialog.querySelector('[data-action=declineMeet]')
 if(no)no.onclick=e=>{e.stopPropagation();dialog.close();send('withoutGuests').catch(error)}
}
function identityEditor(c){
 const s=story,actor=knownCast(s).find(x=>x.id===c.id)
 const sources=s.messages.flatMap((m,i)=>m.text&&!m.private&&!m.thought&&!m.limits&&!m.ignoreMemory&&m.role!=='ooc'&&
   (m.seen?.includes(c.id)||m.role===c.id)?[[String(i),'#'+(i+1)+' · '+m.text.slice(0,75)]]:[]).reverse()
 const trail=identitySources(s,c.id).map(({i,fact})=>'<li>'+origin(i)+' · '+(fact?['given','family','work','detail','reportedAge','observedAge','looks'].filter(k=>fact[k]).map(k=>t('known_'+k)+' · '+esc(fact[k])).join(' / '):esc(c.name))+'</li>').join('')
 if(!sources.length)return toast(t('noContactSource'))
 modal(t('identity')+' · '+actor.name,'<small>'+t('identityHint')+'</small>'+
   contactClue(actor)+(trail?'<details><summary>'+t('idTrail')+'</summary><ol>'+trail+'</ol></details>':'')+
   select('basis',sources[0][0],sources,'basis')+'<div class="grid">'+
   ['given','family','work','detail'].map(k=>field('known_'+k,'','text','known_'+k)).join('')+'</div>'+
   toggle('removeIdentity',false,'removeIdentity'),async d=>{
     const m=s.messages[Number(d.basis)]
     if(d.removeIdentity)m.reveals=m.reveals?.filter(x=>x.id!==c.id)
     else{
       const f={id:c.id}
       for(const k of ['given','family','work','detail'])if(d['known_'+k].trim())f[k]=d['known_'+k].trim()
       if(!reveal(s,m,f))throw Error('identityConflict')
     }
     reviews.invalidate();syncPlaces(s);await persist();render()
   })
 const form=dialog.querySelector('form'),source=form.elements.namedItem('basis')
 source.onchange=()=>{
   const facts=s.messages[Number(source.value)].reveals?.find(f=>f.id===c.id)
   for(const k of ['given','family','work','detail'])form.elements.namedItem('known_'+k).value=facts?.[k]||''
   form.elements.namedItem('removeIdentity').checked=false
 }
 source.onchange()
}
function advisory(hints){
 if(!hints?.length)return ''
 return '<details class="notice"><summary>'+t('plausibility')+' · '+hints.length+'</summary><small>'+t('plausibilityHint')+'</small>'+
  hints.map(h=>'<div class="row">'+t(h.kind)+' '+(h.source!==undefined?origin(h.source)+' → ':'')+origin(h.i)+btn('edit',t('edit'),'plain',h.i)+btn('dismissHints',t('dismissHints'),'plain',h.i)+'</div>').join('')+'</details>'
}
function guestNotice(change){
 if(!change)return ''
 if(change.type==='group')return '<div class="notice guest" role="status">'+(change.ambiguous?t('meetResolve'):change.uncounted?t('contactCount'):esc(change.rows.map(x=>x.name).join(' · ')))+contactClue(change.rows[0],true)+'<div class="row">'+btn('selectGroup',t('meetGroup'),'primary')+btn('rejectGuest',t('rejectGuest'))+'</div></div>'
 return `<div class="notice guest" role="status"><b>${esc(change.name)} · ${t(change.type==='enter'?'joinGuest':'leaveGuest')}</b>
 ${fullContactSource(change.source)}${change.type==='enter'?`<p>${esc(change.job)} · ${esc(change.description)}</p>`:''}
 <div class="row">${btn('acceptGuest',t('acceptGuest'),'primary')}${btn('rejectGuest',t('rejectGuest'))}</div></div>`
}
function figure(c,state,player=false){
 const id=player?'player':c.id, name=c.name.toLowerCase(),away=c.mode==='away'
 const findState=key=>state.current.find(x=>x.key===key&&!story.messages[x.source]?.private)
 const item=findState('where:'+id)
 const location=away||item?.text?item:findState('place')
 const clock=away?item?.when:['date','when'].map(k=>timeLabel(findState(k)?.text,t)?.replace(/[.!]+$/u,'')).filter(Boolean).join(' · ')
 const locationText=location?.source==='manual'?location.text:placeName(location?.text)
 const label=[item?.pose? [placeName(findState('place')?.text),item.pose].filter(Boolean).join(' · '):locationText||item?.reason||t('unknownPlace'),clock,item?.due].filter(Boolean).map(esc).join(' · ')
 const spot='<div class="where"><small>'+t(away?'lastPlace':'state_place')+'</small> '+
   btn('where',label+' <span class="placeEdit">✎ '+t('placeEdit')+'</span>','plain',id)+
   [...new Set([item?.text||item?.pose||item?.reason?item.source:undefined,item?.dueSource,locationText?location?.source:undefined,...(away?[]:[findState('when')?.source,findState('date')?.source])])].filter(x=>x!==undefined).map(origin).join(' ')+'</div>'
 const mood=findState('mood:'+name)
 const fact=(k,item)=>'<div><small>'+t(k)+'</small> '+(item?esc(item.text)+' '+origin(item.source):'—')+'</div>'
 const visibleName=identityLabel((state.displayCast??=knownCast(story)).find(x=>x.id===id)||c)
 const clue=contactProof(story,c.anchor)
 const sound=!player&&effective(cfg.speech,story).enabled?speaker(cfg.speech,story,id):null
 const role=player?t('player'):c.guest||c.dynamic?t('extra'):t('people')
 const short=away&&enabled(story,'awayPlace')&&locationText?'<span class="awayPlace"> · '+esc(locationText)+'</span>':''
 return '<details class="figure" data-figure="'+esc(id)+'"><summary>'+esc(visibleName)+'<small>'+role+' · '+t(away?'away':item?.hearing?'hearingOnly':'present')+short+'</small></summary>'+
   spot+fact('state_mood',mood)+(findState('outfit:'+name)?fact('state_outfit',findState('outfit:'+name)):'')+
   (sound?'<small>'+t('voiceTitle')+' · '+esc(sound.missing?t('voiceMissing'):[sound.name,sound.voice||t('voiceFallback'),sound.rate+'×'].join(' · '))+'</small>':'')+
   '<div class="row">'+(player?btn('editMine',t('editMine')):'')+btn('figureInfo',t('figureInfo'),'plain',id)+btn('figureLife',t('life'),'plain',id)+
   (enabled(story,'chart')&&enabled(story,'bonds')?btn('figureGraph',t('chart'),'plain',id):'')+
   (enabled(story,'knowledge')?btn('figureMemory',t('memory'),'plain',id)+btn('observed',t('observed'),'plain',id):'')+
   (enabled(story,'growth')?btn('figureGrowth',t('growth'),'plain',id):'')+'</div>'+
   (player?'<div class="row">'+avatar(c)+esc(c.name)+'</div>':`<div class="actor">
 ${btn('speak',avatar(c)+esc(visibleName),'plain',c.id)}${clue?.trait?'<small>'+esc(clue.trait)+'</small>':''}${(c.guest?btn('identity',t('identity'),'plain',c.id):'')}${btn('guest','✎','plain',c.id)}
 ${c.dynamic?`<small class="occupation">${esc(c.job)}</small>`:''}
 ${select('mode-'+c.id,c.mode,modes,'')}${btn('remove','×','plain danger',c.id)}
 ${c.guest&&!story.temp&&!c.savedTemplate?btn('keep',t('keep'),'plain',c.id):''}</div>`)+
   '</details>'
}
function playStatus(){
 const row=(key,value,action='storyStyle',section='bondCategory')=>btn(action,'<span>'+t(key)+'</span><b>'+esc(value)+'</b>','plain statusLink',section)
 const on=b=>t(b?'activeSetting':'off')
 const helper=tasks.some(k=>{
   const task=settingsFor(cfg,story,k)
   return ['helper','hybrid'].includes(task.mode)&&(k!=='relation'||enabled(story,'bonds'))&&
     cfg.profiles.some(p=>p.id===task.profile&&(!story.temp||p.temporary))
 })
 const mode=k=>{
   const task=settingsFor(cfg,story,k)
   if(k==='relation'&&!enabled(story,'bonds'))return t('off')
   if(task.mode==='off'||task.mode==='rules')return t('review_'+task.mode)
   const profile=cfg.profiles.find(p=>p.id===(task.mode==='main'?selectedProfile(cfg,story):task.profile))
   if(!profile)return t('missingProfile')
   if(story.temp&&!profile.temporary)return t('blockedHere')
   return t('review_'+task.mode)+' · '+t(task.auto?'auto':'manual')
 }
 const visible=!!sideFor('liveBonds')&&enabled(story,'liveBonds')&&enabled(story,'bonds')
 const individual=story.cast.some(c=>c.noAgency||story.roleStyles?.[c.id]?.initiative)||story.style?.guestInitiative
 return '<details class="playStatus"><summary>'+t('playStatus')+'</summary><small>'+t('gameRules')+'</small>'+
   row('memory',t('alwaysOn'),'notes')+row('continuity',t('alwaysOn'),'storyStyle','memoryCategory')+
   row('guests',modeText(),'guestSettings','')+
   row('plausibility',on(enabled(story,'plausibility')),'storyStyle','memoryCategory')+
   row('automatic',on(enabled(story,'automatic')))+row('bonds',on(enabled(story,'bonds')))+
   row('initiative',t(story.style?.initiative||'natural')+(individual?' · '+t('customRole'):'') ,'storyStyle','playCategory')+
   row('autonomy',on(enabled(story,'autonomy')))+row('knowledge',on(enabled(story,'knowledge')),'storyStyle','memoryCategory')+
   row('motives',on(enabled(story,'motives')))+row('diary',on(enabled(story,'diary')),'storyStyle','memoryCategory')+
   '<small>'+t('taskStatus')+'</small>'+row('review_helper',on(helper),'storyRoutes')+
   tasks.map(k=>row('review_'+k,mode(k),'storyRoutes')).join('')+
   '<small>'+t('viewOnly')+'</small>'+row('liveBonds',on(visible),sideFor('liveBonds')?'quickPlay':'layout')+
   row('activityBar',on(!app.classList.contains('hideActivity')),'layout')+'</details>'
}
function panel(state=journal(story),side='all'){
 const blocks={
 scene:()=>`<details data-block="scene" open><summary>${t('scene')}</summary>${overview(state)}</details>`,
 figures:()=>`<details open class="figures"><summary>${t('figures')} · ${story.cast.length+1}</summary>
${figure(story.player,state,true)}${story.cast.map(c=>figure(c,state)).join('')}
<div class="row">${btn('add','＋ '+t('add'))}${btn('guest','＋ '+t('extra'))}${btn('contacts',t('contactReview'),'plain')}</div>
</details>`,
 liveBonds:()=>social.live(!layout.foldBonds),
 actionStates:()=>{
   const html=overview(state,true)
   return html?'<details data-block="actionStates" open><summary>'+t('actionStates')+'</summary>'+html+'</details>':''
 },
 memory:()=>btn('notes','✧ '+t('memory')),
 diary:()=>enabled(story,'diary')?btn('diary',t('diary')):'',
 threads:()=>enabled(story,'threads')?btn('openThreads',t('threads')):'',
 options:()=>`<details><summary>${t('options')}</summary>${select('narrator',story.narrator,['auto','manual','off'])}
${btn('guestSettings',t('guests')+' · '+esc(modeText()),'plain statusLink')}</details>`
 }
 const content=Object.keys(blocks).filter(k=>side==='all'||sideFor(k)===side).map(k=>blocks[k]()).join('')
 const showStatus=side==='all'||(side==='right'&&content)||(side==='left'&&!blockKeys.some(k=>sideFor(k)==='right'))
 const status=showStatus?playStatus():''
 return content?'<div class="panel" data-side="'+side+'">'+content+status+'</div>':''
}
function format(s){
 return formatted(s,esc)
}
function recipients(ids){
 return !ids?t('everyone'):!ids.length?'🔒 '+t('thought'):'🔒 '+ids.map(id=>esc(participant(story,id)?.name||'…')).join(', ')
}
function message(m,i,last,replay,cast){
 if(m.silent)return '<details id="post-'+i+'" tabindex="-1" class="oocNote"><summary>✧ '+t('silentCue')+'</summary><div class="text">'+esc(m.text)+'</div>'+btn('edit',t('edit'),'plain',i)+btn('drop',t('delete'),'plain danger',i)+'</details>'
 if(m.role==='ooc')return `<details id="post-${i}" tabindex="-1" class="oocNote"><summary>OOC – ${t('direction')}</summary>
 <div class="text">${esc(m.text)}</div><div class="tools">${btn('edit',t('edit'),'plain',i)+btn('remember',t('remember'),'plain',i)+btn('drop',t('delete'),'plain danger',i)}</div></details>`
 const who=cast.find(c=>c.id===m.role)|| (m.role==='player'?story.player:{name:'✧',pic:m.role==='narrator'?story.narratorPic:''})
 const a=m.stats
 const reason=replay.reason||(running?.saving?'savingTurn':running?'busy':dirty?'unsaved':'')
 const repeat=i!==replay.i?'':reason?
   '<span class="replayNote">'+t('resend')+' · '+t(reason)+'</span>':btn('resend','↻ '+t('resend'),'plain',i)
 return `<div id="post-${i}" tabindex="-1" class="msg ${m.role==='player'?'mine':''}">${avatar(who)}<div><div class="row"><b>${esc(who.name==='✧'?m.name:who.name)}</b>${m.private?'<small>'+recipients(m.circle||m.seen)+'</small>':''}
 ${a?`<small>${esc(a.seconds)} s</small>`:''}</div>${m.pic?`<button class="photo" data-action="view" data-id="${i}"><img src="${esc(m.pic)}" alt="${t('image')}"></button>`:`<div class="text">${format(m.text)}</div>`}
 ${a?`<details data-stats="${i}"><summary>${t('diagnostics')} · ${esc(a.usage?.prompt_tokens??a.tokens??'≈ '+a.estimate)} Tokens</summary><div></div></details>`:''}
 <div class="tools${repeat?' withReplay':''}">${speakable(m)&&effective(cfg.speech,story).enabled?btn('readPost','▷ '+t('voiceRead'),'plain',i):''}${repeat}${i===last&&!running?btn('regenerate','↻ '+t('regenerate'),'plain',i):''}${m.pic?'':btn('edit',t('edit'),'plain',i)+(m.private?'':btn('remember',t('remember'),'plain',i))+
   btn('postMenu',t('postMenu'),'plain moreActions',i)+
   (!m.thought&&['bonds','growth','knowledge','meaning'].some(k=>enabled(story,k))?btn('noteLife',t('record'),'plain',i):'')}
 ${!['player','ooc','image'].includes(m.role)?btn('retry','↔ '+t('variants'),'plain',i):''}${btn('drop',t('delete'),'plain danger',i)}</div></div></div>`
}
let expandedActivity=true
function activityBar(state){
 if(app.classList.contains('hideActivity'))return ''
 const rows=activityRows(story,state.current)
 return '<details id="activityBar" '+(expandedActivity?'open':'')+'><summary>'+t('activityBar')+'</summary><div>'+
   (rows.map(x=>btn('correct',esc(stateLabel(x.key))+' · '+esc(x.text),'activityLine',x.key)).join('')||
    '<small>'+t('noActivity')+'</small>')+'</div></details>'
}
function directOnly(s){
 const choices=eligible(s)
 return choices.some(c=>c.mode==='direct')&&!choices.some(c=>c.mode==='active')
}
const pageSize=48
let pageStart=null,followLatest=false
function visibleAnchor(feed){
 const top=feed.getBoundingClientRect().top
 const el=[...feed.querySelectorAll('[id^="post-"]')].find(x=>x.getBoundingClientRect().bottom>top)
 if(el)return {id:el.id,delta:el.getBoundingClientRect().top-top}
}
function restoreAnchor(anchor,fallback){
 const feed=$('#feed'),el=anchor&&document.getElementById(anchor.id)
 if(el)feed.scrollTop+=el.getBoundingClientRect().top-feed.getBoundingClientRect().top-anchor.delta
 else feed.scrollTop=fallback
}
function chatView(){
 const state=journal(story)
 voiceState=effective(cfg.speech,story).enabled?{id:story.id,current:state.current.filter(x=>x.key==='situation'||x.key.startsWith('mood:'))}:null
 const last=lastReply(story),replay=replayState(story)
 const size=story.messages.length
 if(pageStart!==null&&pageStart+pageSize>=size)pageStart=null
 const from=pageStart??Math.max(0,size-pageSize),end=Math.min(size,from+pageSize)
 const pages=(from?btn('earlier','↑ '+t('olderPosts')):'')+
    (end<size?btn('later','↓ '+t('newerPosts'))+btn('latest',t('latestPost')):'')
 const cast=state.displayCast=knownCast(story)
 const posts=story.messages.slice(from,end).map((m,n)=>message(m,n+from,last,replay,cast)).join('')
 return `<div class="chat">${panel(state,'left')}<div class="conversation">
 <div id="feed">${pages?'<div class="pageNav">'+pages+'</div>':''}${!from&&story.temp?'<p class="notice">'+t('tempTip')+'</p>':''}
 ${!from&&story.scene?`<section class="opening"><small>${t('originalScene')}</small><p>${esc(story.scene)}</p></section>`:''}
 ${posts||(!story.scene?`<div class="intro">✧<h2>${esc(story.name)}</h2><p>${t('startHint')}</p></div>`:'')}${end<size?'<div class="pageNav">'+pages+'</div>':guestNotice(story.pendingGuest)+advisory(state.hints)}<div id="stream" aria-live="polite"></div></div>
 ${activityBar(state)}
 <div class="composer"><div id="voiceBar" hidden></div><small id="replyNote" role="status">${feedback?.id===story.id?esc(feedback.message):''}</small><div class="row">
 ${enabled(story,'knowledge')||story.circle?btn('audience',recipients(story.circle),story.circle?'selected':''):''}
 ${btn('ooc','OOC',ooc?'selected':'')}${story.narrator!=='off'?btn('speak','✧ '+t('narrator'),'','narrator'):''}${btn('image','▧ '+t('image'))}${btn('notes',t('memory'))}
 ${eligible({...story,cast}).filter(c=>['active','direct'].includes(c.mode)).map(c=>btn('speak','@'+esc(c.name),'plain',c.id)).join('')}</div>
 <small id="delivery" role="status"></small>
 <div class="write">${voiceState?'<button type="button" class="plain" id="voiceMute" data-action="voiceMute"></button>':''}<textarea id="draft" spellcheck="false" autocomplete="off" rows="2" placeholder="${t(ooc?'direction':'type')}">${esc(draft)}</textarea>
 ${running?.saving?'':running?btn('stop','■ '+t('stop'),'primary'):btn('send',t('send')+' ↑','primary')}</div>
 <button class="plain reviewStatus" type="button" data-action="reviews">${reviews.status()}</button>
 <div class="modelLine">${directOnly(story)?'<small class="directHint">'+t('directHint')+'</small>':'<small>'+t('shortcut')+'</small>'}${btn('liveModel','','modelChip')}</div></div></div>${panel(state,'right')}</div>`
}
function bottom(){
 const feed=$('#feed');if(feed)feed.scrollTop=feed.scrollHeight
}
function toolsMenu(){
 const group=(key,actions)=>'<div><h3>'+t(key)+'</h3>'+actions+'</div>'
 modal(t('tools'),'<div class="toolGroups">'+
   group('quickPlay',btn('quickPlay',t('quickPlay'),'primary')+btn('storyStyle',t('storySettings'))+btn('scene',t('details')))+
   group('worldCategory',btn('storyWorld',t('storyWorld'))+btn('storyDirections',t('dirTitle'))+diaryButton()+btn('notes',t('memory'))+
     (story.narrator==='off'?'':btn('regie','✧ '+t('regie'))+btn('silent',t('silentCue'))))+
   group('castCategory',btn('editMine',t('editMine'))+btn('contacts',t('contactReview'))+btn('life',t('life'))+btn('guest','＋ '+t('extra'))+btn('add','＋ '+t('add')))+
   group('viewCategory',btn('storySpeech',t('voiceTitle'))+btn('layout',t('lookCategory'))+btn('findPost',t('findPost'))+(document.fullscreenEnabled?btn('fullView',t('fullView')):''))+
   group('modelCategory',btn('storyModel',t('models'))+btn('storyRoutes',t('storyRoutes'))+btn('reviews',t('reviews')))+'</div>',null,'save',true)
}
function origin(source){
 if(Number.isInteger(source))return btn('jump','↗ '+t('jump')+' #'+(source+1),'plain source',source)
 return '<small>'+t(source==='manual'?'setByHand':'opening')+'</small>'
}
function jump(i){
 if(!document.getElementById('post-'+i)&&story.messages[i]){
   if(dialog.open&&dialog.dataset.changed==='yes'&&!confirm(t('loseEdits')))return
   dialog.close()
   pageStart=Math.max(0,Number(i)-12)
   render()
 }
 const el=document.getElementById('post-'+i)
 if(!el)return
 if(dialog.open){
   if(dialog.dataset.changed==='yes'&&!confirm(t('loseEdits')))return
   dialog.close()
 }
 document.querySelector('.located')?.classList.remove('located')
 if(el.matches('.oocNote'))el.open=true
 el.classList.add('located')
 el.focus({preventScroll:true})
 el.scrollIntoView({block:'center'})
}
function stateLabel(key){
 if(key.startsWith('fact:ort '))return t('state_place')+' · '+key.slice(9)
 const [kind,subject]=key.split(':')
 return t('state_'+kind)+(subject?' · '+subject:'')
}
const stateGroups=['actualState','ongoingState','plannedState','endedState']
function overview({current},actions=false){
 const line=key=>{
   const raw=current.find(x=>x.key===key)?.text
   const value=key==='when'?timeLabel(raw,t):key==='place'?[raw,current.find(x=>x.key==='where:player')?.pose].filter(Boolean).join(' · '):raw
   return btn('correct','<small>'+esc(stateLabel(key))+'</small>'+esc(value||'＋'),'fact',key)
 }
 const fixed=['place','when',...(current.some(x=>x.key==='date')?['date']:[])]
 if(!actions)return fixed.map(line).join('')
 return stateGroups.map(group=>{
   const parts=current.filter(x=>!x.key.startsWith('where:')&&!fixed.includes(x.key)&&stateGroup(x)===group)
   return parts.length?'<details><summary>'+t(group)+' · '+parts.length+'</summary>'+
     parts.map(x=>line(x.key)+origin(x.source)).join('')+'</details>':''
 }).join('')
}
function correct(key){
 const item=journal(story).current.find(x=>x.key===key)
 modal(stateLabel(key),field('value',item?.text,'area','correctionLabel')+(item?origin(item.source):''),async d=>{
   if(d.value.trim()===(item?.text||''))return
   story.changes??={}
   story.changes[key]={after:story.messages.length,text:d.value.trim()}
   if(story.diary)delete story.diary['manual:'+key]
   if(key==='place'||key==='when'||key==='date')syncPlaces(story)
   await persist();render()
 })
 dialog.querySelector('textarea').focus()
}
function searchStory(){
 const all=['',t('all')]
 const roles=[...new Map(story.messages.map(m=>[m.role,m.name]))]
 modal(t('findPost'),field('query','','search','search')+'<div class="grid">'+
   select('speaker','',[all,...roles],'speaker')+select('filter','',[all,['ooc','OOC'],'pin','image'],'filter')+
   '</div><div id="results"></div>',null,'',true)
 const f=dialog.querySelector('form'),results=$('#results')
 function search(){
   const data=new FormData(f)
   const hits=lookup(story.messages,data.get('query'),data.get('speaker'),data.get('filter'))
   results.replaceChildren()
   const summary=document.createElement('small')
   summary.textContent=hits.length?t('hits')+' · '+hits.length:t('searchEmpty')
   results.append(summary)
   let limit=0
   function show(){
     const html=hits.slice(limit,limit+50).map(({i,excerpt})=>
       btn('jump','<b>#'+(i+1)+'</b> '+esc(excerpt),'result',i)).join('')
     results.insertAdjacentHTML('beforeend',html)
     limit+=50
     if(limit<hits.length){
       const b=document.createElement('button')
       b.type='button';b.textContent=t('more')
       b.onclick=()=>{b.remove();show()}
       results.append(b)
     }
   }
   show()
 }
 f.oninput=search
 search()
 f.elements.namedItem('query').focus()
}
function quickPlay(){
 const levels=['replySize','initiative','actorTalk','actorDetail','actorEmotion','directionLevel','narratorDetail']
 modal(t('quickPlay'),'<p>'+t('scopeHere')+' · '+t('quickHint')+'</p><div class="grid">'+toggle('liveBonds',enabled(story,'liveBonds'))+social.perspective('quickPerspective')+
   levels.map(k=>select(k,story.style?.[k]||cfg[k],styles[k])).join('')+'</div><small>'+t('inheritStyle')+'</small>',async d=>{
   const flags=new Set((story.features??'knowledge').split(' '))
   if(d.liveBonds)flags.add('liveBonds')
   else flags.delete('liveBonds')
   story.features=[...flags].join(' ')
   social.setView(d.quickPerspective)
   story.style={...story.style,...Object.fromEntries(levels.map(k=>[k,d[k]]))}
   await persist();render()
 })
 bindDefaults()
}
function silentNote(){
 modal(t('silentCue'),'<p>'+t('silentHint')+'</p>'+field('text','','area','direction'),async d=>{
   if(!d.text.trim())throw Error('empty')
   reviews.invalidate()
   story.messages.push(witness(story,{role:'ooc',silent:true,name:t('silentCue'),text:d.text.trim()}))
   await persist();render()
 })
}
function directNarrator(){
 if(story.narrator==='off')return
 const options=['passTime','relocate','describeScene','reunite','conclude','surprise','pauseScene']
 modal(t('regie'),select('cue',options[0],options,'direction')+field('detail','','area','optional'),async d=>{
   const text=[t(d.cue+'Cue'),d.detail.trim()].filter(Boolean).join(' ')
   story.messages.push(witness(story,{role:'ooc',name:'OOC',text}))
   dialog.close()
   await persist();await generate('narrator')
 },'narrator')
}
const choicesDisplay={fontSize:['14','16','18','20','22','24'],spacing:['1.4','1.6','1.75','2'],width:['600','720','800','960','1120']}
function applyDisplay(d){
 for(const [k,allowed] of Object.entries(choicesDisplay)){
   if(allowed.includes(d[k]))app.dataset[k]=d[k]
 }
 app.classList.toggle('reading',!!d.readMode)
 app.classList.toggle('hideActivity',!!d.hideActivity)
}
const blockKeys=['scene','figures','options','liveBonds','actionStates','memory','diary','threads']
const defaultLayout={view:'extended',left:265,right:265,scene:'left',figures:'left',liveBonds:'right',actionStates:'right',memory:'right',diary:'right',threads:'right',options:'left',compactActions:false,stillBonds:false}
let layout={...defaultLayout},parked=null,display={}
function sideFor(k){
 if(layout.view==='immersive'||layout[k]==='hideBlock')return ''
 return layout.view==='classic'?'right':layout[k]
}
function readLayout(data){
 const result={...defaultLayout}
 if(['classic','extended','immersive'].includes(data.view))result.view=data.view
 for(const side of ['left','right'])if(Number.isInteger(+data[side]))result[side]=Math.min(400,Math.max(220,+data[side]))
 for(const k of blockKeys)if(['left','right','hideBlock'].includes(data[k]))result[k]=data[k]
 if(data.scene&&!data.actionStates)result.actionStates=result.scene
 if(data.diary&&!data.threads)result.threads=result.diary
 result.foldBonds=!!data.foldBonds
 for(const k of ['compactActions','stillBonds'])result[k]=!!data[k]
 return result
}
function deviceView(value){
 const read=value||{theme:document.documentElement.dataset.theme,layout,display}
 if(value&&(value.type!=='rpffree-layout-1'||!value.layout||!value.display||!['dark','light'].includes(value.theme)))throw Error('displayFileError')
 const cleaned={readMode:read.display.readMode===true,hideActivity:read.display.hideActivity===true}
 for(const [k,allowed] of Object.entries(choicesDisplay))if(allowed.includes(read.display[k]))cleaned[k]=read.display[k]
 const safe={type:'rpffree-layout-1',theme:read.theme,layout:readLayout(read.layout),display:cleaned}
 if(value){
   layout=safe.layout;display=cleaned
   localStorage.setItem('rp-theme',safe.theme);rememberDisplay()
   location.reload()
 }
 return safe
}
function rememberDisplay(){
 localStorage.setItem('rp-display',JSON.stringify({...display,layout}))
}
try{
 const saved=JSON.parse(localStorage.getItem('rp-display')||'{}')
 layout=readLayout(saved.layout||{})
 display=Object.fromEntries([...Object.keys(choicesDisplay),'readMode','hideActivity'].filter(k=>saved[k]).map(k=>[k,saved[k]]))
 applyDisplay(display)
}catch{}
function layoutOptions(){
 const width=k=>'<label>'+t(k+'Width')+' <output>'+layout[k]+' px</output><input type="range" min="220" max="400" name="'+k+'" value="'+layout[k]+'"></label>'
 modal(t('lookCategory'),'<small>'+t('scopeDevice')+'</small>'+displayFields()+select('view',layout.view,['classic','extended','immersive'],'playView')+
   '<small id="layoutTip"></small><div class="grid">'+width('left')+width('right')+'</div>'+
   '<div class="grid">'+blockKeys.map(k=>select(k,layout[k],['left','right','hideBlock'])).join('')+'</div>'+
   toggle('compactActions',layout.compactActions)+toggle('stillBonds',layout.stillBonds)+
   '<small>'+t('layoutLocal')+'</small>'+btn('resetLayout',t('resetLayout'),'plain'),async d=>{
     layout=readLayout({...d,foldBonds:layout.foldBonds})
     display=Object.fromEntries([...Object.keys(choicesDisplay),'readMode','hideActivity'].map(k=>[k,d[k]]))
     applyDisplay(display)
     rememberDisplay()
     render()
   },'save',true)
 const form=dialog.querySelector('form'),control=k=>form.elements.namedItem(k)
 const refresh=()=>{
   const view=control('view').value
   $('#layoutTip').textContent=t(view+'Tip')
   for(const k of ['left','right']){
     const slider=control(k)
     slider.previousElementSibling.textContent=slider.value+' px'
     slider.closest('label').hidden=view==='immersive'||k==='left'&&view==='classic'
   }
   for(const k of blockKeys){
     const el=control(k)
     el.closest('label').hidden=view==='immersive'
     el.options[0].textContent=t(view==='classic'?'leftExtended':'leftPanel')
   }
 }
 form.oninput=refresh
 form.querySelector('[data-action=resetLayout]').onclick=e=>{
   e.stopPropagation()
   for(const [k,v] of Object.entries(defaultLayout)){
     const el=control(k)
     if(el.type==='checkbox')el.checked=v
     else el.value=v
   }
   refresh()
 }
 refresh()
}
function displayFields(){
 const current={fontSize:'16',spacing:'1.75',width:'800',...display}
 return '<details class="styleFields"><summary>'+t('style')+'</summary><div class="grid">'+
   Object.entries(choicesDisplay).map(([k,v])=>select(k,current[k],v.map(x=>[x,x+(k==='spacing'?'':' px')]))).join('')+
   toggle('hideActivity',app.classList.contains('hideActivity'))+toggle('readMode',app.classList.contains('reading'))+'</div><small>'+t('readTip')+'</small></details>'
}
const soundTiming=new WeakMap()
// Expand technical details only on demand, even in very long stories.
app.addEventListener('toggle',e=>{
 const el=e.target
 if(el.id==='activityBar'&&el.isConnected){expandedActivity=el.open;return}
 if(!el.open||!el.matches('details[data-stats]')||el.lastElementChild.hasChildNodes())return
 const a=story?.messages[el.dataset.stats]?.stats
 if(a)el.lastElementChild.innerHTML=`${contextInfo(a)}
 ${a.profileName?esc(a.profileName)+' · '+t('requested')+' '+esc(a.requestedModel||'—')+' · '+t('reported')+' '+esc(a.reportedModel||t('notVerified'))+'<br>':''}
 ${a.max_tokens?`${esc(a.usage?.completion_tokens??a.last_token_count??"–")}/${esc(a.max_tokens)} Tokens · ${esc(a.finish_reason)}${a.limited?" · "+t("limited"):""}${a.repaired?" · "+t("repaired"):""}<br>`:""}
 ${t('firstText')} ${esc(a.visible??a.first)} s · ${t('total')} ${esc(a.seconds)} s${soundTiming.get(a)?.()!=null?' · '+t('firstSound')+' ≈ '+soundTiming.get(a)()+' s':''}${a.last_eval_speed!=null?' · '+Number(a.last_eval_speed).toFixed(1)+' '+t('speed'):''}<br>
 ${a.processed_estimate!=null?`${t('processed')} ≈ ${esc(a.processed_estimate)} / ${esc(a.usage.prompt_tokens)} · ≈ ${esc(a.processing_estimate)} s<br>`:''}
 ${esc(a.history)} ${t('messages')} · ${esc(a.omitted)} ${t('omitted')} · ${esc(a.recall)}/${esc(a.notes)} ${t('memory')}<details><summary>Backend</summary>${esc(JSON.stringify(a))}</details>`
},true)
function contextInfo(a){
 if(!a.parts)return ''
 const total=a.usage?.prompt_tokens??a.tokens??a.estimate
 const rows=budgetRows(a).map(({name,n})=>'<div>'+t(name)+' <meter min="0" max="'+Number(a.budget)+'" value="'+n+'"></meter> ≈ '+n+'</div>').join('')
 const merged=(a.merged||[]).map(group=>'<div>'+group.map(([kind,line])=>
   esc(t(kind==='memory'?'ownNotes':'lore'))+' #'+esc(line)).join(' + ')+'</div>').join('')
 const titleOf=ref=>{
   const n=story.worldEntries?.findIndex(e=>e.id===ref)??-1
   return n<0?t('worldChanged'):story.worldEntries[n].title||'#'+(n+1)
 }
 const skipped=Object.entries(a.worldExcluded||{}).map(([why,refs])=>{
   const detail=why==='private'?Number(refs):refs.map(titleOf).map(esc).join(', ')
   return '<div>'+esc(t('skip_'+why))+' · '+detail+'</div>'
 }).join('')
 const facts=(a.worldRefs||[]).map(ref=>{
   return '<div>'+t('worldEntry')+' · '+esc(titleOf(ref))+'</div>'
 }).join('')
 const selected=facts+(a.worldOmitted?'<div>'+t('worldOmitted')+' '+Number(a.worldOmitted)+'</div>':'')+merged+(a.sources||[]).map(x=>{
   const sender=story.messages[x.source]?.name
   const label=x.field?stateLabel(x.field):t('plot')
   return '<div>'+esc(label+(sender?' · '+sender:''))+' '+origin(x.source)+'</div>'
 }).join('')
 const exact=a.usage?.prompt_tokens!=null||a.tokens!=null
 return '<section class="context"><b>'+t('inputTokens')+' '+(exact?'':'≈ ')+esc(total)+' / '+esc(a.budget)+
   '</b> · '+t('free')+' '+(exact?'':'≈ ')+Math.max(0,a.budget-total)+'<br>'+t('estimated')+rows+
   (a.window_shift>0?'<div>'+t('shifted')+' · '+Number(a.window_shift)+'</div>':'')+
   (selected?'<b>'+t('usedSources')+'</b>'+selected:'')+
   (skipped?'<details><summary>'+t('skipWorld')+'</summary>'+skipped+'</details>':'')+
   (a.directionCues?'<details><summary>'+t('dirSent')+'</summary>'+esc(a.directionCues.replace(/(^| \| )(era|genre|themes|mood)=/g,
     (_,sep,k)=>sep+t('dir_'+k)+' · '))+'</details>':'')+
   (a.recall>a.plot?'<div>'+t('notesUsed')+' '+(a.recall-a.plot)+'</div>':'')+
   (a.processed_estimate!=null?'<div>'+t('cache')+' ≈ '+Math.max(0,total-a.processed_estimate)+' Tokens</div>':'')+'</section>'
}
function variants(i,items=[{message:story.messages[i]}],pos=items.length-1){
 const original=story.messages[i]
 const s=story
 modal(t('variants')+' · '+original.name,'<div class="row">'+btn('previous','◀')+
   '<b>'+(pos+1)+' / '+items.length+'</b>'+btn('following','▶')+(pos===0?t('original'):'')+
   '</div><div class="text">'+format(items[pos].message.text)+'</div>'+
   (i<s.messages.length-1?'<p>'+t('laterUnchanged')+'</p>':'')+
   btn('another','＋ '+t('another'))+'<p>'+t('variantHint')+'</p>',async()=>{
    if(!pos||story!==s||s.messages[i]!==original)return
    commitReply(s,i,items[pos])
    syncPlaces(s)
    await persist();render();dialog.close();jump(i)
 },'acceptVariant',true)
 const prev=dialog.querySelector('[data-action=previous]'),next=dialog.querySelector('[data-action=following]')
 prev.disabled=pos===0;next.disabled=pos===items.length-1
 prev.onclick=()=>variants(i,items,pos-1)
 next.onclick=()=>variants(i,items,pos+1)
 dialog.querySelector('[data-action=another]').onclick=async()=>{
   dialog.close()
   const candidate=await generate(original.role,i)
   if(story!==s||s.messages[i]!==original)return
   if(candidate){items.push(candidate);pos=items.length-1}
   variants(i,items,pos)
   if(!candidate)$('#error').textContent=$('#toast').hidden?t('cancelled'):$('#toast').textContent
 }
}
function notes(){
 const {current,events}=journal(story)
 const keys=[...new Set(['place','when','date','activity','topic','situation',...current.filter(x=>!x.key.startsWith('where:')).map(x=>x.key),
   ...['outfit','object'].filter(k=>!current.some(x=>x.key.startsWith(k+':')))])]
 const values=keys.map(k=>current.find(x=>x.key===k)?.text||'')
 const roster=away=>[...(away?[]:[story.player]),...story.cast.filter(c=>(c.mode==='away')===away)]
   .map(c=>esc(c.name)).join(', ')||'—'
 const state=stateGroups.map(group=>{
   const items=keys.map((key,i)=>{
   const [label,subject]=key.split(':')
   const item=current.find(x=>x.key===key)
   if(stateGroup(item||{key})!==group)return ''
   return '<div>'+field('state'+i,values[i],values[i].length>65?'area':'text',t('state_'+label)+(subject?' · '+esc(subject):''))+
     (item?origin(item.source):'')+'</div>'
   }).join('')
   return items?'<details '+(group==='actualState'?'open':'')+'><summary>'+t(group)+'</summary><div class="grid">'+items+'</div></details>':''
 }).join('')
 const rows=events.reverse().map(e=>
   '<fieldset><legend>'+esc(e.name)+' · #'+(e.i+1)+'</legend>'+
   origin(e.i)+field('event'+e.i,e.text,'area','')+'<div class="row">'+
   (e.correction?t('correction'):toggle('star'+e.i,e.pin,'pin'))+
   toggle('erase'+e.i,false,'delete')+'</div></fieldset>').join('')
 modal(t('memory'),'<h3>'+t('scene')+'</h3><p>'+t('present')+' · '+roster(false)+'<br>'+t('away')+' · '+roster(true)+'</p>'+
   state+'<p>'+t('stateHint')+'</p>'+
   field('memory',story.memory,'area','ownNotes')+'<small>'+t('hint')+'</small>'+
   '<h3>'+t('plot')+' · '+events.length+'</h3><small>'+t('plotHint')+'</small>'+rows+
   '<details><summary>'+t('opening')+'</summary>'+field('scene',story.scene,'area','opening')+
   field('world',story.world,'area')+field('lore',story.lore,'area')+field('narratorRules',story.narratorRules,'area')+'</details>',async d=>{
    story.changes??={}
    keys.forEach((key,i)=>{
      const text=d['state'+i].trim()
      if(text!==values[i].trim()){
        story.changes[key]={after:story.messages.length,text}
        if(story.diary)delete story.diary['manual:'+key]
      }
    })
    for(const e of events){
      const m=story.messages[e.i],text=d['event'+e.i].trim()
      if(m.diary&&(text!==e.text||d['erase'+e.i]||!e.correction&&!!d['star'+e.i]!==e.pin))
        for(const key of Object.keys(m.diary))if(key.startsWith('auto:'))delete m.diary[key]
      if(!text||d['erase'+e.i]){
        m.ignoreMemory=true;delete m.memo;delete m.star
      }else{
        const pin=!!d['star'+e.i]
        if(text!==e.text||(!e.correction&&pin!==e.pin))m.memo=text
        if(!e.correction&&pin!==e.pin)m.star=pin
      }
    }
    for(const key of Object.keys(story.diary||{})){
      if(key.startsWith('opening:')&&story.scene!==d.scene||key.startsWith('memory:')&&story.memory!==d.memory)delete story.diary[key]
    }
    for(const key of ['scene','memory','world','lore','narratorRules'])story[key]=d[key]
    syncPlaces(story)
    await persist();render()
 },'save',true)
}
async function cancelRequest(r){
 try{
   const reply=await post('cancel',{id:r.id},AbortSignal.timeout?.(5500))
   return reply.status||'stopLocal'
 }catch{return 'stopLocal'}
 finally{r.controller.abort()}
}
async function released(r,s,status){
 if(!['stopAccepted','stopBefore','stopPending'].includes(status))return false
 const deadline=performance.now()+15000
 while(running===r&&story===s&&performance.now()<deadline){
   try{
     if((await post('ready',routing(story,r.speaker),AbortSignal.timeout(2600))).ready)return true
   }catch{if(running!==r||story!==s)return false}
   await new Promise(resolve=>setTimeout(resolve,150))
 }
 return false
}
function stop(){
 const r=running
 if(!r||r.stopping||r.saving)return
 speech.stop()
 if(!r.id){r.controller.abort();return}
 clearInterval(r.timer)
 const button=$('[data-action=stop]')
 if(button){button.disabled=true;button.textContent=t('stopping')}
 r.stopping=cancelRequest(r)
 $('#stream').textContent=t('stopping')
}
let feedback
function generationNote(s,key){
 const message=t(key)
 feedback={id:s.id,message:dict[key]?message:t('replyFailed')}
 const el=$('#replyNote')
 if(el&&story===s)el.textContent=feedback.message
}
async function generate(role,idx,trial,tellOnly=false){
 if(running)return
 reviews.invalidate()
 const live=story,s=trial||live,r={controller:new AbortController(),trial}
 feedback=null
 const first=role?s.messages.length:Math.max(0,s.messages.length-1)
 running=r
 const signal=r.controller.signal
 try{
  render()
  const asked=role?[]:turnAddresses(s)
  const spoken=[]
  for(let turn=0;turn<(role?1:cfg.limit)&&!signal.aborted;turn++){
   const id=role||next(s,turn,asked,cfg.limit-turn,spoken)
   if(!id){if(!turn)generationNote(live,directOnly(s)?'noAddress':'none');break}
   const contextStory=beforeReply(s,idx)
   if(idx!==undefined){
     const old=s.messages[idx]
     contextStory.circle=old.circle??(old.private?old.seen.filter(x=>x!=='player'):null)
   }
   if(contextStory.circle&&!eligible(contextStory).some(c=>c.id===id))throw Error('leaveCircle')
   const actor=contextStory.cast.find(c=>c.id===id)
   if(id!=='narrator'&&!['active','direct'].includes(actor?.mode)){generationNote(live,'none');break}
   spoken.push(id)
   if(asked.includes(id))asked.splice(asked.indexOf(id),1)
   const name=knownCast(contextStory,id).find(c=>c.id===id)?.name||t('narrator')
   const trace={}
   const context=inputStory(contextStory,id,trace)
   if(tellOnly)context.guests='off'
   const box=$('#stream')
   const status=document.createElement('small'),output=document.createElement('div')
   output.className='text'
   box.replaceChildren(status,output)
   let phase=t('waiting')
   const update=()=>{status.textContent=name+' · '+phase+' · '+Math.floor((performance.now()-start)/1000)+' s'}
   const start=performance.now()
   clearInterval(r.timer)
   r.timer=setInterval(update,1000);update();bottom()
   r.id=uid()
   r.speaker=id
   const route=routing(s,id)
   models.requireProfile(route.profileId,s.temp)
   if(!cfg.profiles.find(p=>p.id===(route.profileId||cfg.defaultProfile))?.text)throw Error('setupNoTarget')
   let buf='',text='',stats,visible,audioStart
   const read=voiceState&&!trial&&idx===undefined&&!contextStory.circle?
     speech.track({role:id,name},true,delay=>{audioStart??=+((performance.now()-start)/1000+delay).toFixed(2)}):null
   const res=await post('chat',{id:r.id,story:context,speaker:id,...route},signal)
   const reader=res.body.pipeThrough(new TextDecoderStream()).getReader()
   while(!signal.aborted&&!r.stopping){
     const {value,done}=await reader.read()
     if(done||r.stopping)break
     buf+=value
     const parts=buf.split('\n');buf=parts.pop()
     for(const line of parts){
       const event=JSON.parse(line)
       if(event.error)throw Error(event.error)
       if(event.stats)stats=event.stats
       if(event.delta){
         text+=event.delta
         const part=clean(guestMode(s)==='off'?text:prose(text),name,s.player.name)
         if(part)visible??=+((performance.now()-start)/1000).toFixed(2)
         if(part){
           const feed=$('#feed'),follow=feed.scrollHeight-feed.scrollTop-feed.clientHeight<36
           phase=t('receiving');update();output.innerHTML=format(part)
           read?.(part)
           if(follow)bottom()
         }
       }
     }
   }
   if(signal.aborted||r.stopping)return
   r.id=null
   const rawTag=text.slice(prose(text).length).trimStart()
   const rawLineBreaks=(text.match(/\n/g)||[]).length
   text=clean(guestMode(s)==='off'?text:prose(text),name,s.player.name)
   if(!stats)throw Error('streamFailed')
   if(!text)throw Error('emptyReply')
   stats.rawLineBreaks=rawLineBreaks
   const used=cfg.profiles.find(p=>p.id===route.profileId)
   if(manage&&used?.id===mainChoice()?.id&&(!liveModel?.verified||!liveModel.idle||
      stats.reportedModel&&used.text.replace(/\/$/,'')===liveModel.target&&stats.reportedModel!==liveModel.reported)){
     liveModel=null
     r.refreshStatus=true
   }
   if(trace.excluded){
     const log=stats.worldExcluded??={}
     for(const [key,value] of Object.entries(trace.excluded))log[key]=Array.isArray(value)?[...value,...(log[key]||[])]:value
   }
   text=finishReply(text,stats)
   let change=!tellOnly&&(idx===undefined||idx===s.messages.length-1)&&!contextStory.pendingGuest?proposal(contextStory,id,text+' '+rawTag):null
   // A machine-readable tag is not a public introduction or evidence
   // of a hidden occupation. Use only what reached the visible scene.
   if(change?.type==='enter'&&!change.id){
     const words=text.toLowerCase().split(/[^\p{L}’-]+/u)
     if(!change.name.toLowerCase().split(' ').every(n=>words.includes(n)))change=null
     else change={...change,job:words.includes(change.job.toLowerCase())?change.job:change.name,description:change.name}
   }
   if(stats.omitted>0)stats.windowStart=contextStory.messages.indexOf(trace.history[stats.omitted])
   const prior=idx===undefined?null:s.messages[idx]
   const audience=prior?.audience||prior?.seen
   const m=witness(contextStory,{role:id,name:actor?.name||name,text,circle:contextStory.circle??undefined,stats:{...stats,visible},...(audience?{audience}: {})})
   if(idx!==undefined||trial)return {message:m,change}
   const guest=commitReply(s,idx,{message:m,change})
   if(guest){
     if(change.type!=='group')toast(guest.name+' · '+t(change.type==='enter'?'joined':'left'))
     if(change.type==='enter')asked.push(guest.id)
     else if(asked.includes(guest.id))asked.splice(asked.indexOf(guest.id),1)
   }
   syncPlaces(s)
   await persist();render()
   if(read){
     if(m.private||m.thought)speech.stop()
     else read(text,true)
     soundTiming.set(m.stats,()=>audioStart)
   }
   social.notify(m)
   if(s.pendingGuest||m.private||change?.type==='group')break
  }
  if(idx===undefined&&!signal.aborted&&!r.stopping)reviews.schedule(first)
 }catch(e){
   if(voiceState)speech.stop()
   if(story===live&&!signal.aborted&&!r.stopping)
     generationNote(live,e.message==='empty'?'emptyReply':e.name==='TypeError'?'backend':e.message)
 }
 finally{
   clearInterval(r.timer)
   let nextRole
   if(r.stopping){
     const status=await r.stopping
     const free=await released(r,live,status)
     if(story===live&&running===r){
       if(free&&!trial)nextRole=r.queued
       if(!nextRole)toast(t(free?'stopAccepted':r.queued?'switchFailed':status==='stopAccepted'?'stopPending':status))
     }
   }
   if(running===r){
     running=null
     if(story===live){
       if(r.refreshStatus)checkModel(live,true)
       if(nextRole)await generate(nextRole)
       else{render();if(!matchMedia('(pointer:coarse)').matches)$('#draft')?.focus({preventScroll:true})}
     }
   }
 }
}
function offerRole(name){
 const {known,choices}=addressChoices(story,name)
 const existing=choices.map(c=>btn('useKnown',esc(identityLabel(c))+(c.mode==='away'?' · '+t('returnKnown'):''),'',c.id)).join('')
 const s=story
 modal(t('unknownRole'),'<b>'+esc(name)+'</b><p>'+t(known?'pickKnown':'unknownHint')+'</p><small>'+t('guests')+' · '+t(guestMode(s)==='off'?'onlyManual':guestMode(s)==='confirm'?'askGuest':'auto')+'</small><div class="menuList">'+
    (existing?'<small>'+t(known?'pickKnown':'linkKnown')+'</small>'+existing:'')+(known?'':btn('addNamed',t('addNamed')))+(s.narrator==='off'?'':btn('tellNamed',t('tellNamed')))+btn('skipNamed',t('skipNamed'))+'</div>')
 for(const b of dialog.querySelectorAll('.menuList button'))b.onclick=async e=>{
   e.stopPropagation()
   if(story!==s||running)return
   const choice=b.dataset.action
   dialog.close()
   try{
     if(choice==='useKnown')return await send(choice,null,{id:b.dataset.id,name})
     if(choice==='addNamed'){
       const c={id:uid(),name,mode:'active',guest:true}
       validate([...s.cast,c],s.player)
       s.cast.push(c);syncPlaces(s)
     }
     await send(choice)
   }catch(err){error(err)}
 }
}
async function send(choice,group,selected){
 let text=draft.trim()
 if(!text)return
 if(running){toast(t('waitSend'));return}
 feedback=null
 const direction=ooc||text.startsWith('/ooc ')
 if(story.circle&&(direction||text==='/n'))throw Error('leaveCircle')
 if(story.circle?.some(id=>!eligible(story).some(c=>c.id===id)))throw Error('pickAgain')
 const ids=delivery()
 if(!story.circle&&ids&&!ids.length)return chooseDelivery()
 const contact=!direction&&!ids&&!choice&&guestMode(story)!=='off'&&encounter(story,text)
 if(contact&&(guestMode(story)==='confirm'||needsChoice(contact)))return offerGroup(contact)
 if(contact)group=contact
 const name=!direction&&!ids&&!choice&&unknownAddress(story,text)
 if(name&&!group)return offerRole(name)
 draft=''
 pageStart=null;followLatest=true
 if(text==='/n'&&story.narrator!=='off')return generate('narrator')
 if(text==='/mem'){render();return notes()}
 if(text==='/img'){render();return image()}
 const m=witness(story,{role:direction?'ooc':'player',name:direction?'OOC':story.player.name,text:text.replace(/^\/ooc /,'')},publicDraft===story.id)
 publicDraft=null
 if(choice==='withoutGuests'||choice==='existingRole')m.declinedContact=true
 if(selected&&choice!=='existingRole'&&!selectContact(story,m,selected.name,selected.id)){draft=text;throw Error('identityConflict')}
 if(group&&!joinGroup(story,group,m)){draft=text;throw Error('guestConflict')}
 story.messages.push(m)
 syncPlaces(story)
 if(m.thought)story.circle=null
 else if(m.private)story.circle=m.circle
 const s=story
 ooc=false
 if(!s.temp){
   running={saving:true}
   generationNote(s,'savingTurn')
   render()
   try{await persist()}
   catch{generationNote(s,'unsaved');return}
   finally{running=null;if(story===s)render()}
   if(story!==s)return
   feedback=null
 }
 if(m.thought||choice==='skipNamed'){render();return}
 social.notify(m)
 await generate(selected?.id||(choice==='tellNamed'?'narrator':undefined),undefined,undefined,choice==='tellNamed'||choice==='withoutGuests')
}
function image(){
 const people=[{...story.player,id:'player'},...story.cast.filter(c=>c.mode!=='away')]
 const peopleHtml=people.map(c=>'<label class="check"><input type="checkbox" name="visible" checked value="'+esc(c.id)+'">'+esc(c.name)+'</label>').join('')
 const formats=cfg.imageAdapter==='sd'?select('size','512x512',[['512x512','512 × 512'],['640x384','640 × 384'],['384x640','384 × 640']],'imageSize'):'<small>'+t('fixedSize')+'</small>'
 modal(t('image'),'<div class="grid">'+select('motif','groupShot',['groupShot','solo','pair','setting','detail'])+
   select('camera','medium',Object.keys(cameras))+'</div><fieldset id="visible"><legend>'+t('visible')+'</legend>'+
   peopleHtml+'</fieldset>'+field('subject','','text','subject')+formats+
   btn('refreshImage',t('refreshImage'))+field('prompt','','area')+'<small id="promptCount"></small>',async d=>{
   if(!build())throw Error('checkPeople')
   if(!d.prompt.trim()||(cfg.imageAdapter==='png'&&[...d.prompt].length>1500))throw Error('checkPrompt')
   dialog.close()
   const r=running={controller:new AbortController()}
   render();$('#stream').textContent=t('loading');bottom()
   try{
    const {pic}=await post('picture',{prompt:d.prompt,size:d.size},r.controller.signal)
    if(!r.controller.signal.aborted)view(pic)
   }catch(e){if(!r.controller.signal.aborted)toast(t(e.message))}
   finally{running=null;render()}
 },'generate',true)
 const prompt=dialog.querySelector('[name=prompt]')
 const count=()=>$('#promptCount').textContent=t('previewHint')+' · '+[...prompt.value].length+
   (cfg.imageAdapter==='png'?' / 1500':'')
 prompt.rows=7
 const f=dialog.querySelector('form')
 function build(){
   const data=new FormData(f)
   return picturePlan(story,data.get('motif'),data.get('camera'),data.getAll('visible'),data.get('subject'))
 }
 let manual=false
 prompt.oninput=()=>{manual=true;count()}
 function refresh(){
   const valid=build()
   $('#error').textContent=valid?'':t('checkPeople')
   if(!manual)prompt.value=valid
   else $('#error').textContent+=' '+t('manualPrompt')
   count()
 }
 f.onchange=e=>{
   if(['prompt','size'].includes(e.target.name))return
   const motif=f.elements.namedItem('motif').value
   const hide=['setting','detail'].includes(motif)
   $('#visible').hidden=hide
   if(e.target.name==='motif'&&!hide){
     f.querySelectorAll('[name=visible]').forEach((el,i)=>el.checked=i<({solo:1,pair:2}[motif]||people.length))
   }
   refresh()
 }
 f.querySelector('[data-action=refreshImage]').onclick=()=>{
   if(!manual||confirm(t('replacePrompt'))){manual=false;refresh()}
 }
 refresh()
}
function view(pic,stored=false){
 modal(t('image'),`<img class="large" src="${esc(pic)}" alt=""><div class="row">${btn('download',t('download'))}${btn('asPic',t('asPic'))}</div>`,stored?null:async()=>{
   story.messages.push({role:'image',name:t('image'),pic});await persist();render()
 })
 $('[data-action=download]').onclick=()=>download('rpffree.png',pic)
 $('[data-action=asPic]').onclick=()=>editor('people',{pic,guest:true},true)
}
function leave(){
 if(story?.temp&&!confirm(t('discard')))return false
 if(dirty){toast(t('unsaved'));return false}
 reviews.invalidate();social.reset();clearTimeout(timer);$('#toast').hidden=true;$('#toast').textContent=''
 dialog.close();dialog.innerHTML='';dialog.onclick=null;dialog.oninput=null
 pageStart=null
 speech.reset();voiceState=null;story=null;draft='';publicDraft=null;ooc=false;return true
}
function openManagement(target){
 if(dirty)throw Error('unsaved')
 reviews.invalidate()
 speech.stop()
 parked={story,draft,ooc,pageStart,top:$('#feed').scrollTop}
 pageStart=null
 story=null;draft='';publicDraft=null;ooc=false
 page=target
 dialog.close()
 render()
}
async function action(a,id){
 if(a==='voiceMute')return speech.mute()
 if(a==='voiceStop')return speech.stop()
 if(a==='voicePause')return speech.pause()
 if(a==='readPost')return speech.play(story.messages[Number(id)])
 if(a==='stop')return stop()
 if(a==='fullView'){
   dialog.close()
   return document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
 }
 if(['earlier','later','latest'].includes(a)&&story&&!running){
   const from=pageStart??Math.max(0,story.messages.length-pageSize)
   const target=a==='earlier'?Math.max(0,from-pageSize):from+pageSize
   pageStart=a==='latest'||target+pageSize>=story.messages.length?null:target
   render()
   if(a==='latest')bottom()
   else if(a==='earlier')$('#feed').scrollTop=0
   else jump(target)
   return
 }
 if(a==='theme')return theme()
 if(a==='menu')return $('aside').classList.toggle('show')
 if(running?.stopping&&story&&!running.trial&&a==='speak'){
   const name=id==='narrator'&&story.narrator!=='off'?t('narrator'):
     eligible(story).find(c=>c.id===id&&['active','direct'].includes(c.mode))?.name
   if(!name)return toast(t('none'))
   running.queued=id
   dialog.close()
   $('#stream').textContent=t('stopping')+' · '+t('queuedRole')+' '+name
   return
 }
 if(running?.stopping&&story&&a==='scene')return modal(t('scene'),panel())
 if(running){toast(t('busy'));return}
 if(dialog.open&&dialog.querySelector('.toolGroups,.configSections,.panel .playStatus,.modelChoice')&&
   ['maintenance','storySpeech','models','globalRoutes','expertProfiles','expertServer','storyModel','quickPlay','scene','layout','storyStyle','guestSettings','editMine','contacts','storyWorld','storyDirections','notes','guest','add','regie','silent','life','findPost','reviews','storyRoutes','diary','where','correct','figureLife','figureInfo'].includes(a))rememberParent()
 $('aside')?.classList.remove('show')
 if(a==='maintenance')return systemDialog({modal,dialog,field,post,t,esc,error,playing:!!(story||parked||running||dirty),deviceView})
 if(a==='storySpeech')return storySpeech()
 if(['regenerate','edit','drop','retry','resend'].includes(a))speech.stop()
 if(a==='resumePlay'&&parked){
   const saved=parked
   ;({story,draft,ooc,pageStart}=saved)
   parked=null
   render()
   $('#feed').scrollTop=saved.top
   return
 }
 if(a==='layout')return layoutOptions()
 if(a==='postMenu'){
   const actions=document.getElementById('post-'+id).querySelectorAll('.moreActions ~ button')
   modal(t('postMenu'),'<div class="menuList">'+[...actions].map(b=>b.outerHTML).join('')+'</div>')
   dialog.querySelector('.menuList').onclick=()=>dialog.close()
   return
 }
 if(story&&a==='manage')return openManagement('home')
 if(story&&a==='page'&&id!=='help')return openManagement(id)
 const k=page==='home'?'stories':page,o=find(k,id)
 if(parked&&(['logout','start'].includes(a)||k==='stories'&&['new','open','delete'].includes(a))){
   if(a==='open'&&id===parked.story.id)return action('resumePlay')
   return toast(t('finishFirst'))
 }
 const c=story?.cast.find(x=>x.id===id),m=story?.messages[id]
 if(a==='identity'&&c?.guest)return identityEditor(c)
 if(a==='selectGroup'&&story.pendingGuest?.type==='group')return offerGroup(story.pendingGuest,true)
 if(a==='dismissHints'&&m){m.dismissHints=true;await persist();return render()}
 if(['page','start','end'].includes(a)){
  if(id==='help')return modal(t('help'),'<p>'+t('guide')+'</p><p>'+t('shortcut')+'</p><h3>RPfFree – RolePlay for Free</h3>'+projectInfo())
  if(!parked&&!leave())return
  page=a==='page'?id:'home';render()
  if(a==='start')start()
 }
 if(a==='logout'&&leave()){await post('logout');lock()}
 if(a==='setup')return setupWizard()
 if(a==='settings')config()
 if(a==='globalRoutes')reviews.settings(false)
 if(a==='storyRoutes')reviews.settings(true)
 if(a==='reviews')reviews.inspect()
 if(a==='reviewStop')reviews.invalidate()
 if(['image','models','settings','retry'].includes(a))reviews.invalidate()
 if(a==='models')return models.center()
 if(a==='expertProfiles')return models.list()
 if(a==='expertServer'&&manage)return operations({modal,dialog,field,btn,select,esc,t,post,error,get:()=>cfg})()
 if(a==='storyModel'||a==='liveModel')return playModels()
 if(a==='newPerson')editor('people')
 if(a==='new')editor(k)
 if(a==='copy')editor(k,{...o,name:o.name+' (2)',id:uid(),rev:0})
 if(a==='open'){
  if(k!=='stories')return editor(k,o)
  story=await post('story',{id})
  if(recoverMeeting(story))syncPlaces(story)
  render()
 }
 if(a==='export'&&kinds.includes(k)&&!story)return exportLibrary(k,o)
 if(a==='import'&&kinds.includes(k)&&!story)pick('.json,.png,.charx,.aicc',f=>importLibrary(f,k).catch(error))
 if(a==='delete'&&confirm(t('confirm'))){await post('save',{kind:k,id,rev:o.rev});await load()}
 if(a==='scene')modal(t('details'),panel())
 if(a==='notes')notes()
 if(a==='acceptGuest'||a==='rejectGuest'){
   if(a==='rejectGuest'&&story.pendingGuest?.type==='group'){
     const source=story.messages[story.pendingGuest.source]
     if(source)source.declinedContact=true
   }
   if(a==='acceptGuest'&&!applyGuest(story,story.pendingGuest,story.messages[story.pendingGuest.source]))toast(t('guestConflict'))
   delete story.pendingGuest
   await persist();render()
 }
 if(a==='guest')editor('people',c||{guest:true},true)
 if(a==='add'){
   const available=db.people.filter(x=>x.id!==story.playerCardId&&x.name.toLowerCase()!==story.player.name.toLowerCase()&&!story.cast.some(c=>c.id===x.id))
   modal(t('cast'),select('person','',[['',t('choose')],...available.map(x=>[x.id,x.name])],'people')+select('group','',choices('groups'),'groups'),async d=>{
    const ids=[d.person,...(find('groups',d.group)?.members||[])]
    const cast=story.cast.concat(available.filter(x=>ids.includes(x.id)).map(x=>({...copy(x),mode:'active'})))
    validate(cast,story.player);story.cast=cast;await persist();render()
   })
 }
 if(a==='remove'&&confirm(t('confirm'))){story.cast=story.cast.filter(x=>x!==c);dialog.close();await persist();render()}
 if(a==='keep'&&!story.temp&&c.guest&&!c.savedTemplate&&confirm(t('keepAsk'))){
   const {mode,guest,dynamic,contact,anchor,manualMode,travelBase,job,motives,forms,...entry}=c
   await saveItem('people',{...entry,id:uid(),rev:0})
   c.savedTemplate=true;dialog.close();await persist();await load();toast(t('saved'))
 }
 if(a==='life')social.overview()
 if(a==='liveDetails')social.overview(id)
 if(a==='figureLife')social.overview(id)
 if(a==='observed'&&enabled(story,'knowledge'))social.overview(id,-1,'observed')
 if(a==='storyWorld')editWorld()
 if(a==='storyDirections')editDirections()
 if(a==='figureInfo'){
   const person=id==='player'?story.player:knownCast(story).find(c=>c.id===id)
   const outfit=journal(story).current.find(x=>x.key==='outfit:'+participant(story,id).name.toLowerCase())
   modal(person.name,['age','job','appearance','personality','speech','relations','description','interests','background']
     .filter(k=>person[k]).map(k=>'<h4>'+t(k)+'</h4><p class="bondText">'+esc(person[k])+'</p>').join('')+
     (outfit?'<p>'+esc(outfit.text)+' '+origin(outfit.source)+'</p>':'')+
     (id==='player'?btn('editMine',t('editMine'))+(story.playerSource==='custom'?
       '<details><summary>'+t('playerPrivate')+'</summary>'+['ownKnowledge','notes','rules','examples','values','boundaries','approach','development','strengths','weaknesses','likes','dislikes']
         .filter(k=>person[k]).map(k=>'<h4>'+t(k)+'</h4><p class="bondText">'+esc(person[k])+'</p>').join('')+
         (person.motives||[]).map(m=>'<p class="bondText">'+esc([m.secret?t('secret'):'',m.text,
           (m.targets||[]).map(key=>participant(story,key)?.name||t('outsideCast')).join(', '),m.effect,t(m.status)].filter(Boolean).join(' · '))+'</p>').join('')+'</details>'+
         btn('keepPlayer',t('keep'),'plain'):''):btn('guest',t('edit'),'',id))+btn('figureLife',t('life'),'plain',id))
 }
 if(a==='keepPlayer'&&story?.playerSource==='custom'){
   const source=story
   modal(t('keep'),'<p>'+t('copyPublic')+'</p>'+field('name',source.player.name),async d=>{
     if(!d.name.trim())throw Error('name')
     if(story!==source)throw Error('cancelled')
     const entry=playerTemplate(source.player,uid())
     entry.name=d.name.trim()
     await saveItem('people',entry)
     if(story===source){db.people.unshift(entry);toast(t('saved'))}
   },'saveLibrary')
 }
 if(a==='figureGraph')social.overview(id,-1,'chart')
 if(a==='figureMemory')social.overview(id,-1,'observed')
 if(a==='figureGrowth')social.overview(id,-1,'growth')
 if(a==='noteLife')social.overview(story.cast.find(x=>m.seen?.includes(x.id))?.id||'player',Number(id))
 if(a==='audience'){ooc=false;render();chooseDelivery()}
 if(story?.circle&&['regie','ooc'].includes(a))throw Error('leaveCircle')
 if(a==='send')await send()
 if(a==='ooc'){ooc=!ooc;render();$('#draft').focus()}
 if(a==='speak'){dialog.close();await generate(id)}
 if(a==='resend'){
   const s=story,i=Number(id)
   if(i!==lastInput(s)||dirty)return toast(t('unsaved'))
   if(i<s.messages.length-1&&!confirm(t('replaceBranch')))return
   const first=s.messages[i+1]?.role
   try{
     const done=await resendInput(s,i,async trial=>{
       const id=next(trial,0)||(!trial.circle&&first==='narrator'&&trial.narrator!=='off'?'narrator':
         eligible(trial).find(c=>c.id===first&&c.mode==='direct')?.id)
       if(!id){generationNote(s,directOnly(trial)?'noAddress':'none');return}
       const result=await generate(id,undefined,trial)
       if(story!==s||running||!result)return
       running={saving:true}
       if(!s.temp){generationNote(s,'savingTurn');render()}
       return result
     },updated=>saveItem('stories',updated))
     if(done&&story===s){
       feedback=null
       if(!s.temp){
         const {id,name,rev,modified}=s
         db.stories=[{id,name,rev,modified},...db.stories.filter(o=>o.id!==id)]
       }
       social.reset(true);social.notify(s.messages.at(-1));speech.play(s.messages.at(-1),true)
       reviews.schedule(i)
     }
   }catch(e){generationNote(s,e.message)}
   finally{
     if(running?.saving)running=null
     if(story===s){render();bottom()}
   }
   return
 }
 if(a==='regenerate'){
   const s=story,i=Number(id),original=s.messages[i]
   if(lastReply(s)!==i||dirty)return toast(t('unsaved'))
   const candidate=await generate(original.role,i)
   if(!candidate||story!==s||running||s.messages[i]!==original)return
   const saving=running={saving:true}
   try{
     if(!await replaceReply(s,i,original,candidate,updated=>saveItem('stories',updated)))return
     if(!s.temp){
       const {id,name,rev,modified}=s
       db.stories=[{id,name,rev,modified},...db.stories.filter(o=>o.id!==id)]
     }
     if(story===s){social.reset(true);social.notify(s.messages[i]);speech.play(s.messages[i],true)}
   }finally{
     if(running===saving)running=null
     if(story===s){render();jump(i)}
   }
   return
 }
 if(a==='retry')variants(Number(id))
 if(a==='tools')toolsMenu()
 if(a==='quickPlay')quickPlay()
 if(a==='silent')silentNote()
 if(a==='diary')showDiary()
 if(a==='openThreads')showDiary('player','threads')
 if(a==='findPost')searchStory()
 if(a==='guestSettings')return guestSettings()
 if(a==='contacts')return contactReview()
 if(a==='editMine')return editMine()
 if(a==='storyStyle')storyStyle(id||'playCategory')
 if(a==='regie')directNarrator()
 if(a==='jump')jump(id)
 if(a==='correct')correct(id)
 if(a==='where'&&(c||id==='player')){
   const item=journal(story).current.find(x=>x.key==='where:'+id)
   modal((c||story.player).name+' · '+t('state_place'),'<p>'+t('whereHelp')+'</p>'+
     (c?select('presence',c.mode,modes,'whereMode'):'')+
     field('whereText',item?.text,'text','state_place')+
     '<div id="outside">'+field('whereTime',item?.away?item.when:'','text','state_when')+'</div>'+
     (item?origin(item.source):''),async d=>{
       setPresence(story,c||{id:'player'},d.presence||'active',d.whereText.trim(),d.presence==='away'?d.whereTime.trim():undefined)
       if(c?.dynamic)c.manualMode=['direct','silent'].includes(c.mode)
       await persist();render()
     })
   const choice=dialog.querySelector('[name=presence]')
   dialog.querySelector('#outside').hidden=choice?.value!=='away'
   if(choice)choice.onchange=()=>{
     dialog.querySelector('#outside').hidden=choice.value!=='away'
     if((choice.value==='away')!==(c.mode==='away'))dialog.querySelector('[name=whereText]').value=''
   }
 }
 if(a==='edit')modal(t('edit'),field('text',m.text,'area','messages'),async d=>{if(d.text!==m.text){
   if(m.role==='player'&&!m.private&&whisper(story,d.text)?.length===0)throw Error('unclearWhisper')
   invalidateSources(story,Number(id));forgetSource(story,Number(id));m.text=d.text;delete m.stats
   m.audience??=m.seen||story.cast.filter(x=>x.mode!=='away').map(x=>x.id)
   witness(story,m)
   syncPlaces(story)
  }
  await persist();render()})
 if(a==='drop'&&confirm(t('confirm'))){invalidateSources(story,Number(id));removeMessage(story,Number(id));await persist();render()}
 if(a==='remember'){m.star=true;delete m.ignoreMemory;await persist();notes()}
 if(a==='image')image()
 if(a==='view')view(m.pic,true)
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-action]')
 if(!b||['close','upload','erasePic','portrait','vision','download','asPic','suggest','append','previous','following','another','refreshImage'].includes(b.dataset.action))return
 action(b.dataset.action,b.dataset.id).catch(error)
})
document.addEventListener('toggle',e=>{
 const el=e.target
 if(el.matches?.('.liveBonds')&&el.isConnected&&story){
   social.expand(el)
   if(!!layout.foldBonds!==!el.open){
     layout.foldBonds=!el.open
     rememberDisplay()
     for(const other of document.querySelectorAll('.liveBonds'))if(other!==el)other.open=el.open
   }
 }
},true)
document.addEventListener('change',async e=>{
 const el=e.target
 if(!el.closest('.panel'))return
 if(el.name==='bondOwner')return social.choose(el)
 if(running){el.value=el.name==='narrator'?story.narrator:story.cast.find(c=>c.id===el.name.slice(5)).mode;return}
 if(el.name==='narrator')story.narrator=el.value
 else{
   const c=story.cast.find(c=>c.id===el.name.slice(5))
   if((c.mode==='away')!==(el.value==='away'))setPresence(story,c,el.value)
   else c.mode=el.value
   if(c.dynamic)c.manualMode=el.value!=='active'
 }
 await persist();render()
})
document.addEventListener('input',e=>{
 if(e.target.id==='draft'){draft=e.target.value;publicDraft=null;showDelivery()}
 if(kinds.includes(page)&&(e.target.id==='search'||e.target.closest('.libraryFilters')))catalogs.filter(app,db[page])
 else if(e.target.id==='search')document.querySelectorAll('.card').forEach(x=>x.hidden=!x.dataset.title.includes(e.target.value.toLowerCase()))
})
app.addEventListener('click',e=>{
 if(!e.target.closest('button,details'))e.target.closest('.msg')?.classList.toggle('expanded')
})
function fitWindow(){
 const v=window.visualViewport
 if(!v||v.scale!==1)return
 const feed=$('#feed'),anchor=feed&&visibleAnchor(feed)
 const follow=feed&&feed.scrollHeight-feed.scrollTop-feed.clientHeight<24
 app.style.setProperty('--view-height',v.height+'px')
 $('.composer .row')?.onscroll?.()
 if(follow)bottom()
 else if(anchor)restoreAnchor(anchor,feed.scrollTop)
}
window.visualViewport?.addEventListener('resize',fitWindow)
fitWindow()
app.onkeydown=e=>{
 if(e.target.id==='draft'&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send().catch(error)}
}
dialog.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!e.isComposing&&!e.defaultPrevented&&parents.length&&dialog.oncancel){
   e.preventDefault()
   if(!e.repeat)dialog.oncancel(e)
 }
})
dialog.addEventListener('close',()=>{
 if(!dialog.open){parents.length=0;dialog.replaceChildren();dialog.onclick=null;dialog.oninput=null}
})
window.addEventListener('pagehide',()=>{
 if(maintenanceEnabled)post('tab',{close:true}).catch(()=>{})
 speech.reset();voiceState=null
 parents.length=0
 parked=null
 reviews.invalidate()
 social.reset();stop();story=null;db=null;draft='';publicDraft=null;ooc=false;dialog.close();dialog.onclick=dialog.oninput=null
 clearTimeout(timer);$('#toast').textContent='';dialog.innerHTML='';app.innerHTML=''
})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
dict=await (await fetch('de.json')).json()
await load()
