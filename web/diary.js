// On demand only. The diary is never part of a model payload or template.
import {journal} from './memory.js'
import {enabled,entitled,roster,who,timeline,perceived} from './life.js'
import {interaction} from './bonds.js'

const fold=x=>(x||'').trim().normalize('NFC').toLowerCase()
const final=x=>['done','cancelled','broken'].includes(x)
const moments=/\b(?:heute Abend|heute|(?:über)?morgen|am (?:Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag))\b(?: um \d{1,2}(?::\d\d)? Uhr)?|\b(?:um |bis )\d{1,2}(?::\d\d)? Uhr\b/iu
const unsure=/[?]|\b(?:nicht|kein\p{L}*|vielleicht|wenn|falls|vermutlich|angeblich|könnte|würde|hätte|damals|gestern|früher|bevor|sollte|erinnere|möglicherweise)\b/iu
const important=/\b(?:entdeckt|entdecke|gefunden|gewonnen|verloren|unterschrieben|beschlossen|entschieden|vereinbart|verlobt|geheiratet|getrennt|gestorben|kennengelernt|übergeben|eingeladen|verraten|erfahren|enthüllt|versöhnt|gerettet|zugestimmt)\b/iu
const valid=m=>m?.text&&!m.thought&&!m.pic&&m.role!=='image'
const clean=line=>line.trim().replace(/^[„"“«]+|["“”»]+$/gu,'').trim()
const fields={plan:'planned',active:'running',stopped:'cancelled',result:'done'}
export const available=s=>enabled(s,'diary')||enabled(s,'threads')

// Only quoted commitments by their own speaker, not hearsay or prompts.
// Keep names ambiguous until a unique witnessed participant can be resolved.
function speech(s,m,people){
 const speaker=people.find(c=>c.id===m.role)
 const targets=people.filter(c=>c!==speaker&&entitled(m,c.id)&&(!m.participants||c.id==='player'||m.participants.includes(c.id)))
 function resolve(name){
   const peers=/^(dir|euch)$/iu.test(name)?targets:targets.filter(c=>[c.name,c.name.split(' ')[0]].some(n=>fold(n)===fold(name)))
   return peers.length===1?peers[0]:null
 }
 const result=[]
 if(!speaker||m.role==='ooc')return result
 for(const raw of m.text.split(/[*\n;]+|(?<=[.!?])\s+/u)){
   const text=clean(raw)
   if(!text||unsure.test(text)||text.length>360)continue
   const call=text.match(/^@?([\p{L}’-]+),\s+/u)
   const line=call?text.slice(call[0].length):text
   const promise=line.match(/^ich verspreche(?: (?!die |das |den |eine?n? )([\p{L}’-]+))?[, :]+(.+)/iu)
   const plan=line.match(/^(ich|wir) (vereinbare[n]?|verabreden|plane[n]?|beschließe[n]?|übernehme[n]?)(?: mit ([\p{L}’-]+))?[, :]+(.+)/iu)
   const task=line.match(/^(?:Aufgabe|Vorhaben|Termin|Vereinbarung|Versprechen):\s+(.+)/iu)
   if(!promise&&!plan&&!task)continue
   const target=promise?.[1]||plan?.[3]
   const other=resolve(target&&fold(target)!=='dir'?target:call?.[1]||target)
   if((target||call)&&!other)continue
   const body=promise?.[2]||plan?.[4]||task[1]
   if(!body||/^(?:nicht|nichts|es|dir|das|etwas|ich|wir)[.!…]*$/iu.test(body)||/\b(?:abzusagen|abzubrechen|abzuschließen)\b/iu.test(body)&&plan)continue
   const kind=promise||/^Versprechen:/iu.test(line)?'pledge':/vereinbar|verabred|Termin:/iu.test(line)?'agreement':
     /übernehme|Aufgabe:/iu.test(line)?'task':'intent'
   const subject=body.match(/(?:^|\s)(?:die|das|den|eine|einen|ein|meine|meinen|mein)\s+(?:[\p{Ll}-]+e[nrs]?\s+)?(\p{Lu}[\p{L}-]*)/u)?.[1]||body.replace(/[.!…]+$/u,'')
   if(!subject.trim())continue
   const persons=[speaker.id]
   if(other)persons.push(other.id)
   else if(fold(plan?.[1])==='wir'&&targets.length===1)persons.push(targets[0].id)
   const verb=body.match(/\bzu ([\p{Ll}-]+en)[.!…]*$/u)?.[1]
   const title=verb&&/^\p{Lu}[\p{L}-]+$/u.test(subject)?subject+' '+verb:''
   result.push({text,subject,title,persons,kind,status:'planned'})
 }
 return result
}

function phaseRow(s,m,step,people){
 const [type,subject]=step.key.split(':'),text=step.text
 if(!subject||!fields[type]||unsure.test(text))return
 if(subject.startsWith('anprobe ')){
   const actor=people.find(c=>subject.startsWith('anprobe '+fold(c.name)+' '))
   if(!actor||m&&!entitled(m,actor.id))return
   return {text,subject,persons:[actor.id],kind:'task',status:fields[type],title:text}
 }
 if(type==='result'&&!/\b(?:erledigt|repariert|fertig|fertiggestellt|abgeschlossen|beendet|vorbei|geschafft|vollendet|versendet|verschickt|erledige|beende|beenden|endet|enden|abgegeben|unterschrieben)\b|schließ\p{L}* .+ ab[.!…]*$/iu.test(text))return
 const word=fold(text.match(/^(?:(?:jetzt|dann|anschließend) )?([\p{L}’-]+)/iu)?.[1])
 const match=people.filter(c=>fold(c.name.split(' ')[0])===word)
 const actor=word==='ich'?people.find(c=>c.id===m?.role):match.length===1?match[0]:null
 if(m&&!['player','narrator','ooc'].includes(m.role)&&actor?.id!==m.role)return
 if(actor&&m&&!entitled(m,actor.id))return
 if(!actor&&!['wir','die','das','der',subject].includes(word)&&m?.role!=='ooc'&&m)return
 return {text,subject,persons:actor?[actor.id]:[],kind:type==='plan'?'intent':'task',status:fields[type]}
}

export function chronicle(s,id='player'){
 const trace=[],{events,current}=journal(s,id,trace)
 const people=roster(s),rows=[],threads=[],steps=new Map()
 const own=id==='player',entries=new Map(events.map(e=>[e.i,e]))
 const active=enabled(s,'threads')
 let sceneTime=''
 const visible=m=>valid(m)&&entitled(m,id)
 for(const x of trace){
   if(x.source==='manual'&&!current.some(c=>c.key===x.key&&c.source==='manual'&&c.text===x.text))continue
   const n=x.source==='opening'?-1:x.source==='manual'?x.at-.5:x.source
   if(!steps.has(n))steps.set(n,[])
   steps.get(n).push(x)
 }
 function append(holder,key,provided,at,source){
   const patch=own&&holder.diary?.[key]
   if(patch?.hide)return
   const entry={...provided,...patch}
   if(!entry.text)return
   const message=s.messages[at]
   const row={...entry,persons:entry.persons||[],date:entry.date??entry.text.match(moments)?.[0]??sceneTime,
     holder,key,at,source,manual:!!patch,private:!!message?.private}
   rows.push(row)
 }
 function manual(holder,at){
   if(own)for(const [k,v] of Object.entries(holder.diary||{}))if(k.startsWith('new-'))
     append(holder,k,v,holder===s?(v.after??0)-.25:at,holder===s?'manual':'message')
 }
 for(const [at,list] of steps)if(!Number.isInteger(at)||at<0){
   for(const step of list){
     if(step.key==='when'&&step.source==='opening')sceneTime=step.text
     const phase=phaseRow(s,null,step,people)
     if(!phase&&!['place','date','activity'].includes(step.key))continue
     if(step.source==='manual'&&!own)continue
     append(s,step.source+':'+step.key,phase||{text:step.text},at,step.source)
   }
 }
 if(own){
   for(const [n,line] of (s.memory||'').split('\n').entries()){
     const text=line.trim()
     if(text.startsWith('!')&&text.length>1)append(s,'memory:'+n,{text:text.slice(1).trim(),mark:true},-1,'memory')
   }
   manual(s,-1)
 }
 for(const [i,post] of s.messages.entries()){
   const m=perceived(post,id)
   if(m.silent)continue
   if(!visible(m))continue
   const memo=entries.get(i),auto=!m.manualOnly&&m.role!=='ooc'&&!m.ignoreMemory
   const batch=[]
   if(auto){
     batch.push(...speech(s,m,people))
     if(/Versprechen|Vereinbarung|Verabredung|Absprache/iu.test(m.text)){
       const witnesses=people.filter(c=>!m.participants||c.id==='player'||m.participants.includes(c.id))
       for(const e of interaction(s,m,witnesses,entitled,perceived(s.messages[i-1],id)))if(e.reason==='promise'){
         batch.push({text:e.text,kind:/Versprechen/iu.test(e.text)?'pledge':'agreement',
           persons:[e.to,e.owner],outcome:true,status:e.mode==='breach'?'broken':'done'})
       }
     }
   }
   if(auto||m.role==='ooc'&&!m.ignoreMemory)for(const step of steps.get(i)||[]){
     if(step.key==='when'&&!m.private)sceneTime=step.text
     const p=phaseRow(s,m,step,people)
     if(p&&!batch.some(x=>x.text===p.text||x.status===p.status&&fold(x.subject)===fold(p.subject)))batch.push(p)
     if(['place','date'].includes(step.key)||step.key.startsWith('where:'))
       batch.push({text:step.text,scene:true,date:step.when,persons:step.key.startsWith('where:')?[step.key.slice(6)]:[]})
   }
   if(memo&&(m.memo||m.star||memo.correction)){
     if(batch.length===1){batch[0].mark=!!m.star;if(m.memo)batch[0].text=m.memo}
     else if(!batch.length||m.memo)batch.push({text:memo.text,mark:!!m.star})
   }else if(!batch.length&&auto&&memo&&(m.visit||important.test(memo.text)&&!unsure.test(memo.text)))
     batch.push({text:memo.text})
   batch.forEach((v,n)=>append(m,'auto:'+n,v,i,v.scene?'scene':m.memo||m.star?'memory':'message'))
   manual(m,i)
 }
 rows.sort((a,b)=>a.at-b.at)
 if(active)for(const row of rows){
   if(!row.status)continue
   const actor=row.persons[0],partner=row.persons[1]
   const scope=row.private?'private:'+s.messages[row.at].seen?.slice().sort().join(','):'public'
   const matches=threads.filter(h=>h.scope===scope&&(!actor||!h.actor||actor===h.actor)&&
     (!partner||!h.partner||partner===h.partner)&&
     (row.outcome?h.kind===row.kind&&h.partner===partner:fold(h.subject)===fold(row.subject)))
   const unfinished=matches.filter(h=>!final(h.status))
   let h=unfinished.length===1?unfinished[0]:null
   // An unspecific outcome cannot choose between two outstanding promises.
   if(h&&row.outcome)row.subject=h.subject
   if(!h&&row.outcome){row.kind='';row.status='';continue}
   if(!h&&(!row.subject||matches.length&&!/\b(?:erneut|neue[snrm]?|wieder|noch einmal)\b/iu.test(row.text)))continue
   if(!h){
     h={scope,actor,partner,kind:row.kind,subject:row.subject,title:row.manual?'':row.title,history:[],persons:row.persons}
     threads.push(h)
   }
   if(h.status==='running'&&row.status==='planned')continue
   h.history.push(row);h.latest=row;h.status=row.status
   if(row.date&&(!h.date||row.manual||row.text.match(moments)))h.date=row.date
 }
 return {rows,threads,open:threads.filter(x=>!final(x.status)),closed:threads.filter(x=>final(x.status))}
}

export function diaryTools({story,t,esc,btn,select,field,toggle,modal,dialog,origin,uid,persist,render,reviews,social}){
 const phases=['planned','running','done','cancelled','broken']
 const kinds=['intent','pledge','agreement','task']
 function show(owner='player',section=''){
   const s=story(),people=roster(s)
   if(!s||!available(s))return
   if(!who(s,owner))owner='player'
   const own=owner==='player',book=enabled(s,'diary'),track=enabled(s,'threads')
   const {rows,open,closed}=chronicle(s,owner)
   const recent=track&&enabled(s,'recentDone')
   if(recent)closed.sort((a,b)=>b.latest.at-a.latest.at)
   const reveal=recent&&!open.length&&closed.length>0
   const histories=new Map()
   const link=r=>{
     if(!r.outcome||r.manual||!enabled(s,'bonds'))return ''
     const [to,from]=r.persons
     if(!own&&owner!==from)return ''
     if(!histories.has(from))histories.set(from,timeline(s,from).events)
     return histories.get(from).some(e=>e.kind==='bonds'&&e.i===r.at&&e.to===to&&e.text===r.text)?
       btn('logBond','↗ '+t('logBond'),'plain',rows.indexOf(r)):''
   }
   const phase=k=>t('log_'+k)
   const names=ids=>ids.map(id=>who(s,id)?.name).filter(Boolean).join(', ')
   const source=r=>Number.isInteger(r.at)&&r.at>=0?origin(r.at):'<small>'+t('log_'+r.source)+'</small>'
   const controls=r=>own?btn('logEdit',t('edit'),'plain',rows.indexOf(r)):''
   const entry=r=>'<div class="logItem">'+(r.mark?'★ ':'')+(r.private?'🔒 ':'')+esc(r.text)+
     '<small>'+esc([r.status&&track?phase(r.status):'',names(r.persons),r.date,r.manual?t('manual'):phase(r.source)].filter(Boolean).join(' · '))+'</small>'+
     '<div class="row">'+source(r)+link(r)+controls(r)+'</div></div>'
   const thread=h=>'<details class="logItem"><summary>'+(h.latest.mark?'★ ':'')+(h.latest.private?'🔒 ':'')+
     '<b>'+esc(h.title||h.subject[0].toUpperCase()+h.subject.slice(1))+'</b> · '+phase(h.status)+'<small>'+esc([phase(h.kind),names(h.persons),h.date].filter(Boolean).join(' · '))+
     '</small></summary>'+h.history.map(entry).join('')+'</details>'
   const block=(k,list,fn,expanded)=>'<details data-log="'+k+'" '+(section?section===k?'open':'':expanded?'open':'')+
     '><summary>'+t(k)+' · '+list.length+'</summary>'+(list.length?list.map(fn).join(''):'<p>'+t('logEmpty')+'</p>')+'</details>'
   modal(t(book?'diary':'threads'),'<div class="logView"><div class="grid">'+
     select('logView',owner,people.map(c=>[c.id,c.name]),'perspective')+
     (own?btn('logAdd','＋ '+t('logAdd'),'primary'):'')+'</div><p>'+t(own?'logHelp':'logOther')+'</p>'+
     (track?block('threads',open,thread,!reveal)+block('logClosed',closed,thread,reveal):'')+
     (book?block('logHistory',rows,entry,!open.length&&!reveal)+block('logMarked',rows.filter(r=>r.mark),entry,false):'')+
     '</div>',null,'',true)
   const view=dialog.querySelector('.logView')
   view.querySelector('select').onchange=e=>show(e.target.value)
   view.addEventListener('click',e=>{
     const action=e.target.closest('button')?.dataset
     if(action?.action==='logBond'){
       e.stopPropagation()
       const r=rows[action.id]
       if(link(r))social.overview(r.persons[1],r.at,'bonds',{at:r.at,to:r.persons[0],text:r.text})
       return
     }
     if(!own||!['logEdit','logAdd'].includes(action?.action))return
     e.stopPropagation()
     edit(rows[action.id],e.target.closest('[data-log]')?.dataset.log)
   })
 }
 function edit(row,section){
   const s=story(),track=enabled(s,'threads')
   const posts=s.messages.flatMap((m,i)=>valid(m)&&m.role!=='ooc'?
     [[String(i),'#'+(i+1)+' · '+(m.private?'🔒 ':'')+m.name+' · '+m.text.slice(0,55)]]:[]).reverse()
   const options=keys=>keys.map(k=>[k,t('log_'+k)])
   const attached=row&&row.at>=0&&Number.isInteger(row.at)
   const canCheck=attached&&!row.private&&!s.circle&&s.messages[row.at]?.role!=='ooc'
   modal(t(row?'edit':'logAdd'),'<p>'+t('logLocal')+'</p>'+
     (row?(attached?origin(row.at):'<small>'+t('log_'+row.source)+'</small>'):select('logSource','',[['',t('log_manual')],...posts],'basis'))+
     field('logText',row?.text,'area')+'<div class="grid">'+field('logDate',row?.date)+toggle('logMark',row?.mark)+'</div>'+
     '<details '+(row?.persons.length?'open':'')+'><summary>'+t('logPeople')+'</summary>'+
     roster(s).map(c=>'<label class="check"><input type="checkbox" name="logWho" value="'+esc(c.id)+'" '+
       (row?.persons.includes(c.id)?'checked':'')+'>'+esc(c.name)+'</label>').join('')+'</details>'+
     (track?'<div class="grid">'+select('logKind',row?.kind||'',[...(enabled(s,'diary')?[['',t('logOnly')]]:[]),...options(kinds)])+
       '<div class="logFields">'+select('logState',row?.status||'planned',options(phases))+'</div></div>'+
       '<div class="logFields">'+field('logSubject',row?.subject)+'<small>'+t('logMatch')+'</small></div>':'')+
     (canCheck?btn('logCheck',t('reviews'),'plain'):'')+(row?btn('logDelete',t('delete'),'plain danger'):''),
     async(d,f)=>{
       const text=d.logText.trim()
       if(!text||story()!==s)throw Error('invalidEntry')
       const kind=track?d.logKind:row?.kind
       const subject=track?d.logSubject?.trim():row?.subject
       const status=kind?(track?d.logState:row?.status):''
       if(kind&&!subject||status==='broken'&&kind!=='pledge')throw Error('logMissing')
       const holder=row?.holder||(d.logSource===''?s:s.messages[d.logSource])
       const key=row?.key||'new-'+uid()
       const ids=f.getAll('logWho')
       const persons=[...(row?.persons||[]).filter(id=>ids.includes(id)),...ids.filter(id=>!row?.persons.includes(id))]
       const patch={text,kind,status,subject,date:d.logDate.trim(),persons,mark:!!d.logMark}
       if(holder===s&&key.startsWith('new-'))patch.after=holder.diary?.[key]?.after??s.messages.length
       ;(holder.diary??={})[key]=patch
       await finish()
     },'save',true)
   const form=dialog.querySelector('form')
   async function finish(){
     await persist()
     if(story()!==s||!form.isConnected||!dialog.open)return
     render();show('player',section==='logMarked'?'logMarked':'')
   }
   if(track){
     const type=form.elements.namedItem('logKind')
     type.onchange=()=>{
       for(const el of form.querySelectorAll('.logFields'))el.hidden=!type.value
       const state=form.elements.namedItem('logState')
       state.querySelector('[value=broken]').disabled=type.value!=='pledge'
       if(type.value!=='pledge'&&state.value==='broken')state.value='cancelled'
     }
     type.onchange()
   }
   if(row)form.querySelector('[data-action=logDelete]').onclick=async e=>{
     e.stopPropagation()
     if(!confirm(t('logRemove')))return
     if(row.key.startsWith('new-'))delete row.holder.diary[row.key]
     else (row.holder.diary??={})[row.key]={hide:true}
     await finish()
   }
   if(canCheck)form.querySelector('[data-action=logCheck]').onclick=e=>{
     e.stopPropagation()
     if(!dialog.dataset.changed||confirm(t('loseEdits')))reviews.inspect({task:'phase',source:String(row.at),top:0})
   }
 }
 return show
}
