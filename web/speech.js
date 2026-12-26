import {newId} from './ids.js'
// Read only public display text. A delta never receives a model context.
export const speakable=m=>!!m?.text&&!m.silent&&!m.pic&&!['player','image','ooc','system'].includes(m.role)
const marks={'„':'“”','“':'”','"':'"','»':'«','«':'»','‚':'‘’','‘':'’',"'":"'","「":"」","『":"』","‹":"›","›":"‹","《":"》"}
const sanitize=s=>s.replace(/<\/?(?:laugh|breath|sigh)>/giu,'').replace(/[*_]+/gu,'').replace(/\s+/gu,' ').trim()
// Retain source offsets. A quote inside stage directions temporarily takes
// precedence over the surrounding stars. Apostrophes within words aren't delimiters.
function spans(text,final){
 const out=[]
 let from=0,quote='',stage=false
 const emit=(end,closed)=>{
   const kind=quote?'quote':stage?'stage':'plain'
   const raw=text.slice(from,end)
   let pos=0
   for(const hit of raw.matchAll(/[.!?…]+(?=\s+[^\s,;:])/gu)){
     const cut=hit.index+hit[0].length
     if(hit[0]==='.'&&/(?:\b(?:Dr|Prof|Mr|Mrs|Ms|bzw|ca|Nr|ggf|inkl|vgl|evtl|St)|\b[A-ZÄÖÜ]|\b\d+)\.$/iu.test(raw.slice(0,cut)))continue
     out.push({kind,text:raw.slice(pos,cut),end:from+cut})
     pos=cut
   }
   if(closed&&pos<raw.length)out.push({kind,text:raw.slice(pos),end})
 }
 for(let i=0;i<text.length;i++){
   const ch=text[i]
   if((ch==="'"||ch==='’')&&/\p{L}/u.test(text[i-1]||'')&&/\p{L}/u.test(text[i+1]||''))continue
   if(quote){
     if(!quote.includes(ch)||(!final&&i===text.length-1&&(ch==="'"||ch==='’')))continue
     emit(i,true);quote=''
   }else if(ch==='*'){emit(i,true);stage=!stage}
   else if(marks[ch]){emit(i,true);quote=marks[ch]}
   else continue
   from=i+1
 }
 emit(text.length,final)
 return out
}
export function reading(m,dialogue){
 if(!speakable(m))return ''
 if(!dialogue)return sanitize(m.text)
 if(m.role==='narrator')return ''
 return sanitize(spans(m.text,true).filter(p=>p.kind==='quote').map(p=>p.text).join(' '))
}
// Public display text only. Never infer a different speaker from a name in a quote.
export function catalog(text=''){
 return text.split('\n').map(line=>{
   const [id,kind='',age='',traits='']=line.split('|').map(v=>v.trim().toLowerCase())
   const range=/^(\d+)-(\d+)$/.exec(age)
   return {id:line.split('|')[0].trim(),kind,min:range?+range[1]:0,max:range?+range[2]:Infinity,
     traits:traits.split(/[\s,]+/u).filter(Boolean)}
 }).filter(x=>x.id).slice(0,128)
}

export function assignVoices(s,o){
 if(!o.enabled||!s?.cast?.length||o.missing)return
 const rows=new Map()
 for(const c of s.cast){
   const d=c.dubbing
   const p=d?.profile?o.servers?.find(x=>x.id===d.profile):o
   if(!p||!c.id||s.speech?.voices?.[c.id]||!(d?d.auto:p.match&&!p.voices[c.id]))continue
   const key='p:'+p.id
   if(s.voiceCast?.[key]?.['c:'+c.id])continue
   if(!rows.has(key))rows.set(key,catalog(p.catalog))
   const pool=rows.get(key)
   if(!pool.length)continue
   const map=(s.voiceCast??={})[key]??={}
   const used=new Set([...Object.values(map),...Object.values(p.voices),p.narrator,
     ...s.cast.filter(x=>(x.dubbing?.profile||o.id)===p.id).map(x=>x.dubbing?.voice)])
   const words=[c.gender,c.description,c.personality,c.speech,c.appearance,c.job].join(' ').toLowerCase().split(/[^\p{L}]+/u)
   const has=keys=>keys.some(w=>words.includes(w))
   const f=has(['weiblich','frau','female','mädchen','woman']),m=has(['männlich','mann','male','junge','man'])
   const kind=f===m?'':f?'f':'m'
   const age=Number.parseInt(c.age,10)
   const score=v=>(kind&&v.kind===kind?100:0)+(age>=v.min&&age<=v.max?20:0)
     +Math.min(12,v.traits.filter(x=>words.includes(x)).length*4)+(used.has(v.id)?0:3)
   const best=pool.map(v=>({...v,score:score(v)})).sort((a,b)=>b.score-a.score)[0]
   map['c:'+c.id]=best.id
   used.add(best.id)
 }
}

const cue=stage=>/\b(?:lacht|kichert|lächelt lachend|laughs|chuckles)\b/iu.test(stage)?'laugh':
 /\b(?:seufzt|seufzend|sighs)\b/iu.test(stage)?'sigh':
 /\b(?:atmet (?:tief |hörbar )?(?:ein|aus)|holt luft|breathes)\b/iu.test(stage)?'breath':''
function segments(m,o,mood,final){
 const mode=o.mode||(o.dialogue?'dialogue':'full')
 const parts=spans(m.text,final),out=[]
 const marked=parts.some(x=>x.kind==='quote')||/[„“"»«‚‘「『‹›《]/u.test(m.text)
 let stage=''
 for(const p of parts){
   let text=sanitize(p.text)
   if(!text||!/[\p{L}\d]/u.test(text))continue
   if(mode==='dialogue'&&(p.kind!=='quote'||m.role==='narrator'))continue
   // Bare prose can still turn out to be a lead-in to quoted dialogue.
   if(!final&&mode==='scene'&&m.role!=='narrator'&&!marked&&p.kind==='plain')break
   const narration=mode==='scene'&&(p.kind==='stage'||marked&&p.kind==='plain')
   const role=narration?'narrator':m.role
   const tone=role==='narrator'?text+(m.role==='narrator'?' '+mood:''):stage+' '+mood
   const pace=mode!=='scene'?1:/\b(ruhig|traurig|leise|flüstert|bedrückt|still|sanft|düster)\b/iu.test(tone)?.94:
     /\b(aufgeregt|atemlos|hektisch|eilig|hastig)\b/iu.test(tone)?1.05:role==='narrator'?.97:1
   const effect=/\b(nicht|kein|nie|ohne|niemals)\b/iu.test(stage)?'':cue(stage)
   if(role!=='narrator'&&effect&&o.effects?.includes(effect)&&o.backend!=='device')text='<'+effect+'> '+text
   stage=narration?text:''
   out.push({role,text,pace,end:p.end})
 }
 return out
}
export function sceneLines(m,o,mood=''){
 if(!speakable(m))return []
 const out=[]
 for(const {role,text,pace} of segments(m,o,mood,true)){
   if(out.at(-1)?.role===role&&out.at(-1).pace===pace)out.at(-1).text+=' '+text
   else out.push({role,text,pace})
 }
 return out
}

export function effective(base,story){
 const local=story?.speech
 if(!local&&!story?.voiceCast)return base
 if(local?.server){
   const chosen=base.servers?.find(x=>x.id===local.server)
   if(!chosen)return {...base,enabled:local.enabled,missing:true}
   base={...base,...chosen}
 }
 const assigned=story?.voiceCast?.['p:'+base.id]||{}
 base={...base,assigned}
 if(!local)return base
 const {enabled,auto,dialogue,rate,volume}=local
 const options={...base,enabled,auto,dialogue,rate,volume,mode:local.mode||(dialogue?'dialogue':'full')}
 // Changing backend must not send device labels or previous server voice names.
 if(local.backend===base.backend)return {...options,cast:local.cast,narrator:local.narrator,voices:{...base.voices,...local.voices}}
 return options
}
export function chunks(text){
 const parts=[]
 while(text.length>180){
   const prefix=text.slice(0,180)
   const cut=Math.max(prefix.lastIndexOf('. '),prefix.lastIndexOf('! '),prefix.lastIndexOf('? '))
   let n=cut>50?cut+1:prefix.lastIndexOf(' ')
   if(n<1)n=/[\uD800-\uDBFF]$/u.test(prefix)?179:180
   parts.push(text.slice(0,n))
   text=text.slice(n).trimStart()
 }
 if(text)parts.push(text)
 return parts
}
export function voiceFor(options,role){
 return role==='narrator'?options.narrator:(Object.hasOwn(options.voices,role)&&options.voices[role]||options.assigned?.['c:'+role]||options.cast)
}
const voices=()=>globalThis.speechSynthesis?.getVoices().filter(v=>v.localService===true)||[]
// A named story override wins. A card can refer only to a saved local
// profile. Never borrow a different profile's temporary-data permission.
export function speaker(base,story,role){
 const o=effective(base,story)
 const d=story?.cast?.find(c=>c.id===role)?.dubbing
 const result=(p,id,rate=o.rate,effects=p.effects)=>({...p,voice:id,rate,volume:o.volume,effects})
 if(!d||role==='narrator'||story.speech?.voices?.[role]||o.missing)return result(o,voiceFor(o,role))
 const p=d.profile?base.servers?.find(x=>x.id===d.profile):o
 if(!p)return {...o,missing:true,voice:''}
 const assigned=story.voiceCast?.['p:'+p.id]?.['c:'+role]
 const id=d.auto?assigned||p.cast:d.voice||voiceFor(p,role)
 return result(p,id,d.rate??o.rate,(p.effects||[]).filter(k=>!d.effects||d.effects.includes(k)))
}
function deviceVoice(id,lang){
 const available=voices()
 return id?available.find(x=>x.name===id):
   available.find(x=>x.lang.toLowerCase().startsWith(lang.slice(0,2)))||available[0]
}
export function playback({t,btn,toast,get,mood=()=>'',preview}){
 let active=null,epoch=0,muted=null
 const isMuted=()=>muted!==null&&muted===get().story
 function paint(){
   if(preview)return preview(active?.current?t(active.loading?'voiceLoading':'voicePlaying')+' · '+active.name:t('sayEnd'))
   const toggle=document.getElementById('voiceMute')
   if(toggle){
     toggle.setAttribute('aria-pressed',String(isMuted()))
     toggle.textContent=isMuted()?'🔇':'🔊'
     toggle.title=t(isMuted()?'voiceUnmute':'voiceMute')
     toggle.setAttribute('aria-label',toggle.title)
   }
   const bar=document.getElementById('voiceBar')
   if(!bar)return
   bar.hidden=!active?.current
   bar.innerHTML=bar.hidden?'':'<small role="status"></small>'+btn('voicePause',t(active.paused?'voiceResume':'voicePause'),'plain')+
     btn('voiceStop',t('stop'),'plain')
   if(!bar.hidden)bar.firstChild.textContent=t(active.paused?'voicePaused':active.loading?'voiceLoading':'voicePlaying')+' · '+active.name
 }
 function release(){
   const job=active
   active=null
   if(!job)return
   job.abort.abort()
   if(job.utter){
     job.utter.onend=job.utter.onerror=job.utter.onstart=null
     speechSynthesis.cancel()
     if(job.paused)speechSynthesis.resume()
   }
   if(job.source){job.source.onended=null;try{job.source.stop()}catch{}}
   if(job.context)job.context.close().catch(()=>{})
   job.current=null;job.parts.length=0
 }
 function stop(){epoch++;release();paint()}
 function reset(){muted=null;stop()}
 function mute(){muted=isMuted()?null:get().story;stop()}
 function fail(job,key){
   if(job!==active)return
   stop();toast(t(key))
 }
 async function load(job,part){
   const {text,voice,options:o}=part,signal=job.abort.signal
   try{
     if(!job.context){
       job.context=new AudioContext()
       if(!job.paused)await job.context.resume()
     }
     if(job!==active)return
     const r=await fetch(preview?'/api/speech-test':'/api/speech',{method:'POST',headers:{'X-RP':'1','Content-Type':'application/json'},
       cache:'no-store',signal,body:JSON.stringify(preview?{profile:{backend:o.backend,url:o.url,model:o.model,language:o.language},voice}:{text,voice,server:o.id,temporary:job.temp,profileRev:job.rev})})
     if(!r.ok)return {error:(await r.json()).error||'voiceError'}
     const bytes=await r.arrayBuffer()
     if(job===active)return {buffer:await job.context.decodeAudioData(bytes)}
   }catch{return {error:'voiceError'}}
 }
 // One FIFO, one decoded lookahead. Only next() can advance the playhead.
 function prepare(job){
   const head=job.parts[0]
   if(!head||job.paused||job.loading||head.error||head.options.backend==='device')return
   head.pending??=load(job,head)
 }
 async function next(job){
   if(active!==job)return
   job.utter=job.source=job.current=null
   if(job.paused){job.waiting=true;return}
   const part=job.current=job.parts.shift()
   if(!part){release();paint();return}
   if(part.error)return fail(job,part.error)
   const {text,voice,rate,name,options:o}=part
   job.name=name+(voice?' · '+voice:'');job.loading=true;paint()
   const current=()=>active===job&&job.current===part
   const ready=delay=>{
     if(!current())return
     job.loading=false
     part.onstart?.(delay)
     paint();prepare(job)
   }
   try{
     if(o.backend==='device'){
       const v=deviceVoice(voice,get().cfg.lang)
       if(!v)return fail(job,'voiceNone')
       job.name=name+' · '+v.name
       const line=job.utter=new SpeechSynthesisUtterance(text)
       line.voice=v;line.lang=v.lang;line.rate=rate;line.volume=o.volume
       const submitted=performance.now()
       let started=false
       line.onstart=()=>{started=true;ready(0)}
       line.onend=()=>{
         if(!current())return
         job.utter=null
         if(!started&&text.length>12&&performance.now()-submitted<120)return fail(job,'voiceError')
         next(job)
       }
       line.onerror=()=>{if(current())fail(job,'voiceError')}
       speechSynthesis.speak(line)
       return
     }
     const result=await (part.pending||load(job,part))
     if(!current())return
     if(!result?.buffer)return fail(job,result?.error||'voiceError')
     const ctx=job.context,buffer=result.buffer
     if(!job.paused&&ctx.state!=='running')return fail(job,'voiceError')
     const source=job.source=ctx.createBufferSource(), gain=ctx.createGain()
     source.buffer=buffer;source.playbackRate.value=rate;gain.gain.value=o.volume
     source.connect(gain);gain.connect(ctx.destination)
     source.onended=()=>{if(current())next(job)}
     // Signal onset at the browser output, not a microphone measurement.
     const samples=part.onstart&&buffer.getChannelData?.(0)
     const first=samples?.findIndex(x=>Math.abs(x)*o.volume>.001)??-1
     if(first<0||job.paused)part.onstart=null
     source.start();ready(first<0?0:first/buffer.sampleRate/rate+(ctx.outputLatency||0)+(ctx.baseLatency||0))
   }catch{fail(job,'voiceError')}
 }
 function enqueue(parts,story,cfg){
   if(!parts.length)return
   if(active){active.parts.push(...parts);prepare(active);return}
   active={parts,temp:!!story.temp,rev:cfg.profileRev,abort:new AbortController()}
   next(active)
 }
 function track(m,automatic=true,onstart){
   const {cfg,story}=get(),o=effective(cfg.speech,story)
   if(!story||isMuted()||!o.enabled||automatic&&(!o.auto||m.private||m.thought||m.circle))return
   if(!automatic)stop()
   const token=epoch,actor=speaker(cfg.speech,story,m.role)
   const tone=o.mode==='scene'?mood(m):''
   let end=0,prefix='',last='',done=false
   return (text,final=false)=>{
     if(done||token!==epoch||story!==get().story)return
     if(!text.startsWith(prefix)||automatic&&/(?:^nur (?:für|an)\s+|flüster\p{L}*\s+(?:nur\s+)?)[\p{L}-]+/iu.test(text)){
       done=true
       if(end)stop()
       return
     }
     done=final
     if(!final&&!/[.!?…]\s+\S|[*“”»«"'‘’」』‹›》]/u.test(text.slice(Math.max(0,last.length-6)))){last=text;return}
     last=text
     const parts=[]
     for(const p of segments({...m,text},{...o,effects:actor.effects,backend:actor.backend},tone,final)){
       if(p.end<=end)continue
       const opt=p.role===m.role?actor:speaker(cfg.speech,story,p.role)
       const error=opt.missing?'voiceMissing':opt.backend!=='device'&&story.temp&&!opt.allowTemp?'voiceDenied':''
       const name=p.role==='narrator'?t('narrator'):m.name
       for(const chunk of chunks(p.text))parts.push({name,text:chunk,voice:opt.voice,options:opt,error,
         rate:Math.min(2,Math.max(.5,opt.rate*p.pace)),onstart})
       end=p.end
     }
     prefix=text.slice(0,end)
     if(!end&&final&&!automatic)toast(t('voiceEmpty'))
     enqueue(parts,story,cfg)
   }
 }
 function play(m,automatic=false){
   if(speakable(m))track(m,automatic)?.(m.text,true)
 }
 function pause(){
   const job=active
   if(!job)return
   job.paused=!job.paused
   if(job.context)job.context[job.paused?'suspend':'resume']().catch(()=>fail(job,'voiceError'))
   if(job.utter)speechSynthesis[job.paused?'pause':'resume']()
   if(job.waiting&&!job.paused){job.waiting=false;next(job)}
   else prepare(job)
   paint()
 }
 return {play,track,stop,reset,mute,pause,paint}
}

export function actorVoiceForm({dialog,t,esc},base,c,story){
 const initial=c.dubbing,rows=base.servers||[base],o=effective(base,story)
 const pick=(k,label)=>'<label class="check"><input type="checkbox" data-v="'+k+'">'+t(label)+'</label>'
 const html='<details id="dubbing"><summary>'+t('dubbing')+'</summary>'+
   pick('own','voiceOwn')+'<fieldset><label>'+t('sayServer')+
   '<select data-v="profile"><option value="">'+t('voiceInherit')+'</option>'+
   rows.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('')+'</select></label>'+
   pick('auto','sayMatch')+'<div class="grid"><label>'+t('voiceId')+
   '<input data-v="voice" autocomplete="off" maxlength="128" list="actorNames"><datalist id="actorNames"></datalist></label>'+
   '<label>'+t('voiceRate')+'<input data-v="rate" type="number" step="any" min="0.5" max="2"></label></div>'+
   '<div class="row">'+['laugh','sigh','breath'].map(k=>pick(k,'say'+k)).join('')+'</div><small data-v="info"></small></fieldset>'+
   '<div class="row"><button type="button" data-v="sample">'+t('saySample')+'</button>'+
   '<button type="button" data-v="stop">'+t('stop')+'</button><small role="status" data-v="status"></small></div></details>'
 let box,sample
 const el=k=>box.querySelector('[data-v="'+k+'"]')
 const profile=()=>rows.find(x=>x.id===el('profile').value)||o
 const read=()=>{
   if(!el('own').checked)return
   const p=profile(),rate=Number(el('rate').value)
   if(!(rate>=.5&&rate<=2))throw Error('voiceInvalid')
   const auto=el('auto').checked
   return {profile:el('profile').value,voice:auto?'':el('voice').value.trim(),rate,auto,
     effects:p.effects.filter(k=>el(k).checked)}
 }
 function bind(){
   box=dialog.querySelector('#dubbing')
   el('own').checked=!!initial
   if(initial?.profile&&!rows.some(p=>p.id===initial.profile))el('profile').add(new Option(t('voiceMissing'),initial.profile))
   el('profile').value=initial?.profile||''
   el('rate').value=initial?.rate??o.rate
   el('auto').checked=initial?.auto??false
   el('voice').value=initial?.voice||''
   function resetEffects(keys){for(const k of ['laugh','sigh','breath'])el(k).checked=keys.includes(k)}
   resetEffects(initial?.effects||profile().effects)
   function stop(){
     sample?.stop();sample=null;el('status').textContent=''
   }
   function refresh(){
     stop()
     const p=profile()
     box.querySelector('fieldset').disabled=!el('own').checked
     el('voice').disabled=el('auto').checked
     el('voice').placeholder=p.cast||t('voiceFallback')
     el('info').textContent=el('profile').value&&p.id!==el('profile').value?t('voiceMissing'):t('actorHelp')
     const names=p.backend==='device'?voices().map(v=>v.name):catalog(p.catalog).map(v=>v.id)
     box.querySelector('datalist').replaceChildren(...names.map(x=>new Option(x,x)))
     for(const k of ['laugh','sigh','breath'])el(k).parentElement.hidden=!p.effects.includes(k)
   }
   el('profile').onchange=()=>{el('voice').value='';resetEffects(profile().effects)}
   box.onchange=refresh
   el('stop').onclick=stop
   dialog.addEventListener('close',stop,{once:true})
   el('sample').onclick=()=>{
     stop()
     try{
       const actor={...c,id:c.id||'demo',dubbing:read()}
       const s={cast:[actor],temp:false,voiceCast:structuredClone(story?.voiceCast||{})}
       const cfg={speech:{...o,enabled:true,mode:'full',dialogue:false},lang:document.documentElement.lang,profileRev:0}
       assignVoices(s,cfg.speech)
       const status=k=>{el('status').textContent=k}
       sample=playback({t,get:()=>({story:s,cfg}),toast:status,preview:status})
       sample.play({role:actor.id,name:actor.name,text:t('sayPhrase')})
     }catch{el('status').textContent=t('voiceInvalid')}
   }
   refresh()
 }
 return {html,bind,read}
}
export function speechForm({dialog,t,esc,toggle,field,select},base,people,story){
 const local=story?.speech,o=effective(base,story)
 const rows=structuredClone(base.servers||[base])
 let current=rows.find(p=>p.id===(local?.server||base.active))||rows[0]
 const opt=(key,label)=>'<button type="button" class="plain" data-sound="'+key+'">'+esc(t(label))+'</button>'
 const voice=(key,value,name)=>'<label>'+esc(name)+'<input autocomplete="off" list="voiceNames" name="say'+key+'" value="'+esc(value)+'" placeholder="'+esc(t('voiceFallback'))+'"></label>'
 const choices=()=>rows.map(p=>[p.id,p.name])
 const html=(story?toggle('sayLocal',!!local,'voiceLocal'):'')+'<fieldset class="sayFields">'+
   '<div class="grid">'+toggle('sayOn',o.enabled,'voiceOn')+toggle('sayAuto',o.auto,'voiceAuto')+
   select('sayMode',o.mode||'full',[['dialogue',t('voiceDialogue')],['full',t('sayFull')],['scene',t('sayScene')]],'sayMode')+
   field('sayRate',o.rate,'number','voiceRate')+field('sayVolume',Math.round(o.volume*100),'number','voiceVolume')+'</div>'+
   '<small>'+t('voiceHint')+'</small>'+select('sayServer',current.id,choices(),story?'sayServer':'sayDefault')+
   (story?'<small class="sayInfo"></small>':'<div class="row">'+opt('new','sayNew')+opt('clone','sayClone')+opt('remove','sayRemove')+'</div>'+
    '<div class="grid">'+field('sayName',current.name,'text','name')+
    select('sayBackend',current.backend,[['device',t('voiceDevice')],['piper','Piper HTTP'],['wav','OpenAI API · WAV'],['audio','audio.cpp · WAV']],'voiceBackend')+'</div>'+
    '<div class="serverFields">'+field('sayUrl',current.url,'url','voiceURL')+
    '<div class="grid">'+field('sayModel',current.model,'text','voiceModel')+field('sayLanguage',current.language,'text','sayLanguage')+'</div>'+
    toggle('sayTemp',current.allowTemp,'voiceAllow')+'<small>'+t('voicePrivacy')+'</small>'+
    '<details><summary>'+t('sayOptions')+'</summary>'+field('sayDiscovery',current.discovery,'text','sayDiscovery')+opt('scan','sayScan')+
    field('sayCatalog',current.catalog,'area','sayCatalog')+'<small>'+t('sayHelp')+'</small>'+
    '<div class="grid">'+['laugh','sigh','breath'].map(k=>toggle('say'+k,current.effects.includes(k),'say'+k)).join('')+'</div></details></div>'+
    toggle('sayMatch',current.match,'sayMatch'))+
   '<datalist id="voiceNames"></datalist><small class="voiceHelp"></small><div class="grid">'+
   voice('Cast',o.cast,t('voiceCast'))+voice('Narrator',o.narrator,t('narrator'))+'</div>'+
   (people.length?'<details><summary>'+t('voiceRoles')+'</summary>'+people.map((c,i)=>voice(i,story?local?.voices?.[c.id]:o.voices[c.id],c.name)).join('')+'</details>':'')+
   '<div class="row">'+voice('Demo','',t('sayDemo'))+opt('test','sayTest')+opt('sample','saySample')+opt('stop','stop')+'</div>'+
   '<small class="sayStatus" role="status" aria-live="polite"></small></fieldset>'
 let form,changed=false
 const el=k=>form.elements['say'+k]
 const val=k=>el(k).value.trim()
 const roleValues=()=>Object.fromEntries(people.flatMap((c,i)=>val(i)?[[c.id,val(i)]]:[]))
 function capture(){
   if(story)return
   const backend=val('Backend'),remote=backend!=='device'
   const voices={...current.voices}
   for(const c of people)delete voices[c.id]
   Object.assign(current,{backend,name:val('Name'),url:remote?val('Url'):'',model:remote?val('Model'):'',
     language:backend==='audio'?val('Language'):'',discovery:remote?val('Discovery'):'',catalog:remote?val('Catalog'):'',
     allowTemp:remote&&el('Temp').checked,match:el('Match').checked,
     effects:remote?['laugh','sigh','breath'].filter(k=>el(k).checked):[],
     cast:val('Cast'),narrator:val('Narrator'),voices:{...voices,...roleValues()}})
 }
 function bind(){
   const f=form=dialog.querySelector('form'),q=s=>f.querySelector(s)
   const controller=new AbortController()
   let trial
   const status=s=>q('.sayStatus').textContent=s
   function stop(){
     const p=trial;trial=null
     if(!p)return
     p.abort.abort()
     if(p.ctx)p.ctx.close().catch(()=>{})
     if(p.line){p.line.onend=p.line.onerror=null;speechSynthesis.cancel()}
     status('')
   }
   function refresh(){
     const dev=current.backend==='device'
     q('.sayFields').disabled=!!story&&!el('Local').checked
     if(!story){
       q('.serverFields').hidden=dev
       el('Url').disabled=dev
       el('Model').parentElement.hidden=['device','piper'].includes(current.backend)
       el('Language').parentElement.hidden=current.backend!=='audio'
       el('Match').parentElement.hidden=dev
       q('[data-sound=remove]').disabled=rows.length===1
     }else q('.sayInfo').textContent=o.missing&&current.id!==local?.server&&!changed?t('voiceMissing'):
       [current.backend,current.model,story.temp&&!dev&&!current.allowTemp?t('voiceDenied'):''].filter(Boolean).join(' · ')
     const list=dev?voices().map(v=>new Option(v.lang,v.name)):catalog(current.catalog).map(v=>new Option(v.traits.join(' '),v.id))
     q('#voiceNames').replaceChildren(...list)
     q('.voiceHelp').textContent=t(dev?(list.length?'voiceSelect':'voiceNone'):'voiceServerHint')
   }
   function show(p){
     stop();status('');current=p;changed=true
     el('Server').replaceChildren(...choices().map(([id,name])=>new Option(name,id,false,id===p.id)))
     if(!story){
       for(const k of ['Name','Backend','Url','Language','Model','Discovery','Catalog'])el(k).value=p[k.toLowerCase()]||''
       el('Temp').checked=p.allowTemp;el('Match').checked=p.match
       for(const k of ['laugh','sigh','breath'])el(k).checked=p.effects.includes(k)
     }
     el('Cast').value=p.cast;el('Narrator').value=p.narrator;el('Demo').value=''
     people.forEach((c,i)=>el(i).value=story?'':p.voices[c.id]||'')
     refresh();dialog.dataset.changed='yes'
   }
   dialog.addEventListener('close',()=>{stop();controller.abort()},{once:true})
   globalThis.speechSynthesis?.addEventListener('voiceschanged',()=>{if(f.isConnected)refresh()},{signal:controller.signal})
   if(story)el('Local').onchange=()=>{stop();refresh()}
   else{
     el('Backend').onchange=()=>{
       capture();show(Object.assign(current,{cast:'',narrator:'',voices:{},allowTemp:false,
          effects:[],catalog:'',discovery:'',match:false}))
     }
     for(const k of ['Url','Model','Language'])el(k).oninput=()=>{stop();status('');el('Temp').checked=false}
     el('Catalog').oninput=()=>{current.catalog=val('Catalog');refresh()}
     el('Name').oninput=()=>el('Server').selectedOptions[0].textContent=val('Name')
   }
   el('Server').onchange=()=>{capture();show(rows.find(x=>x.id===val('Server')))}
   async function run(action){
     stop();status('')
     if(action==='stop')return
     capture()
     if(action==='new'||action==='clone'){
       if(rows.length>=32)return status(t('voiceInvalid'))
       const p=structuredClone(action==='new'?{backend:'device',voices:{},effects:[],cast:'',narrator:'',match:false}:current)
       Object.assign(p,{id:newId(),name:(action==='new'?t('sayNew'):p.name)+' '+(rows.length+1),allowTemp:false})
       rows.push(p);show(p);return
     }
     if(action==='remove'){
       if(rows.length>1&&confirm(t('sayConfirm'))){rows.splice(rows.indexOf(current),1);show(rows[0])}
       return
     }
     const p=trial={abort:new AbortController()}
     const sample=action==='sample',id=val('Demo')||val('Cast')
     const done=key=>{if(p===trial){stop();status(t(key))}}
     try{
       status(t('voiceLoading'))
       if(current.backend==='device'){
         const v=id?voices().find(x=>x.name===id):voices().find(x=>x.lang.startsWith(document.documentElement.lang))||voices()[0]
         if(!v)return done('voiceNone')
         if(!sample)return done('sayAvailable')
         const line=p.line=new SpeechSynthesisUtterance(t('sayPhrase'))
         line.voice=v;line.lang=v.lang;line.rate=+val('Rate');line.volume=+val('Volume')/100
         line.onstart=()=>status(t('voicePlaying'))
         line.onend=()=>done('sayEnd');line.onerror=()=>done('voiceError')
         speechSynthesis.speak(line);return
       }
       if(sample){p.ctx=new AudioContext();await p.ctx.resume();if(trial!==p)return}
       const {backend,url,model,language,discovery}=current
       const r=await fetch('/api/speech-test',{method:'POST',headers:{'X-RP':'1','Content-Type':'application/json'},
         cache:'no-store',signal:p.abort.signal,body:JSON.stringify({profile:{backend,url,model,language,discovery},voice:id,discover:action==='scan'})})
       if(!r.ok)return done((await r.json()).error||'voiceError')
       if(action==='scan'){
         const result=await r.json()
         if(trial!==p)return
         if(result.model&&model&&model!==result.model)return done('sayMismatch')
         const existing=catalog(val('Catalog')).map(x=>x.id)
         el('Catalog').value=[val('Catalog'),...result.voices.filter(x=>!existing.includes(x))].filter(Boolean).join('\n')
         if(!model&&result.model)el('Model').value=result.model
         if(!language&&result.language)el('Language').value=result.language
         for(const k of ['laugh','sigh','breath'])el(k).checked=result.effects.includes(k)
         capture();refresh();done('sayAvailable');status(t('sayAvailable')+' · '+result.voices.length+' '+t('sayOptions'));return
       }
       const bytes=await r.arrayBuffer()
       if(!sample)return done('sayAvailable')
       const buffer=await p.ctx.decodeAudioData(bytes)
       if(trial!==p)return
       const src=p.ctx.createBufferSource(),gain=p.ctx.createGain()
       src.buffer=buffer;src.playbackRate.value=+val('Rate');gain.gain.value=+val('Volume')/100
       src.connect(gain);gain.connect(p.ctx.destination);src.onended=()=>done('sayEnd');src.start();status(t('voicePlaying'))
     }catch{done('voiceError')}
   }
   for(const b of f.querySelectorAll('[data-sound]'))b.onclick=()=>run(b.dataset.sound)
   refresh()
 }
 function read(d){
   if(story&&!d.sayLocal)return
   if(story&&o.missing&&!changed)throw Error('voiceMissing')
   capture()
   const rate=Number(d.sayRate),volume=Number(d.sayVolume)/100
   if(!d.sayRate||!d.sayVolume||!(rate>=.5&&rate<=2&&volume>=0&&volume<=1))throw Error('voiceInvalid')
   const common={enabled:!!d.sayOn,auto:!!d.sayAuto,mode:d.sayMode,dialogue:d.sayMode==='dialogue',rate,volume}
   return story?{...common,backend:current.backend,server:current.id,cast:val('Cast'),narrator:val('Narrator'),voices:roleValues()}:
     {...common,servers:rows,active:current.id}
 }
 return {html,bind,read}
}
