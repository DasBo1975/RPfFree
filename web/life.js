import {beginnings,interaction,outcome} from './bonds.js'
// Story-local projections. Never copy a timeline, model output or graph into a template.
export const switches=['bonds','knowledge','motives','growth','meaning','chart','autonomy','liveBonds','recentDone','awayPlace','plausibility']
export const enabled=(s,k)=>{
  const flags=(s.features??'knowledge').split(' ')
  if(k==='diary'||k==='threads')return !flags.includes(k==='diary'?'noDiary':'noThreads')
  if(k==='flash')return !flags.includes('noFlash')
  if(k==='automatic')return !flags.includes('manualOnly')
  if(k==='feeling')k='meaning'
  return flags.includes(k)
}
export const roster=s=>[{...s.player,id:'player'},...s.cast]
export const who=(s,id)=>id==='player'?s.player:s.cast.find(c=>c.id===id)
const norm=x=>(x||'').trim().normalize('NFC').toLowerCase()
const link=e=>e.owner+'>'+e.to
const compact=(v,n=130)=>String(v||'').replace(/\s+/g,' ').slice(0,n)
export const tones=['veryBad','strained','neutralTone','good','closeBond']

// Exclusions are offsets into the original post, never second transcripts.
// Suppress whole-post annotations on partial views as well.
export function perceived(m,id){
  if(!m?.limits||!id||id==='player'||id==='narrator'||id===m.role)return m
  const spans=m.limits.find(x=>x.id===id)?.skip
  if(!spans)return m
  let text='',at=0
  for(const [a,b] of spans){text+=m.text.slice(at,a);at=b}
  return {...m,text:(text+m.text.slice(at)).trim(),memo:'',star:false,effects:[],diary:undefined}
}

// A circle is a recipient list; an empty list means player thoughts only.
// Privacy and recorded absence remain binding even after disabling the controls.
export function entitled(m,id){
  if(m.thought)return false
  if(id==='player')return true
  if(m.private)return !!id&&id!=='narrator'&&(m.role===id||!!m.seen?.includes(id))
  return !id||id==='narrator'||m.role==='ooc'||m.role===id||!Array.isArray(m.seen)||m.seen.includes(id)
}
export function visibleTo(s,m,id){
  if(!entitled(m,id))return false
  if(!m.private)return true
  const audience=s.circle??[]
  return audience.length>0&&audience.every(x=>entitled(m,x))
}
export function eligible(s){
  if(!s.circle)return s.cast
  return s.cast.filter(c=>s.circle.includes(c.id)&&c.mode!=='away')
}
export const certainty={confirmedFact:'confirmed',assumption:'supposition, unconfirmed',rumour:'hearsay, unverified',mistaken:'mistaken belief, not a fact',unknownFact:''}
// Only explicit attributions. A speaker's claim is never a change to the world.
export function belief(line){
 const m=line.match(/^([\p{L}’-]+) (vermute|vermutet|glaube|glaubt|habe gehört|hat gehört|weiß nicht|weiss nicht|weiß sicher|weiß jetzt sicher|glaubt irrtümlich|glaube irrtümlich|halte irrtümlich für wahr|nimmt an|nehme an), (?:dass |ob |wo |wer |wie |wann )(.{3,220}?)[.!]*$/iu)
 if(!m)return
 const verb=norm(m[2])
 const level=verb.includes('nicht')?'unknownFact':verb.includes('irrtümlich')?'mistaken':verb.includes('gehört')?'rumour':verb.includes('sicher')?'confirmedFact':'assumption'
 return {subject:m[1],level,text:m[3]}
}
export function recognized(s,m,people=roster(s),previous=s.messages[s.messages.indexOf(m)-1]){
  if(!m.text||m.role==='ooc'||m.thought||m.role==='image')return []
  if(m.participants)people=people.filter(c=>c.id==='player'||m.participants.includes(c.id))
  const resolve=word=>{
    if(norm(word)==='ich')return people.find(c=>c.id===m.role)
    const matches=people.filter(c=>norm(c.name)===norm(word)||norm(c.name.split(' ')[0])===norm(word)||m.labels?.[c.id]?.includes(norm(word)))
    return matches.length===1?matches[0]:null
  }
  const found=[]
  const owner=word=>{
    const a=resolve(word)
    return a&&entitled(m,a.id)&&(m.role==='narrator'||a.id===m.role||m.role==='player')?a:null
  }
  for(const raw of m.text.split(/[*\n;]+|(?<=[.!?][“”"»«]?)\s+/u)){
    const line=raw.trim().replace(/^[„"“«]+|["“”»]+$/gu,'')
    const view=belief(line)
    if(view){
      const a=owner(view.subject)
      if(a)found.push({kind:'knowledge',owner:a.id,text:view.text,level:view.level})
      continue
    }
    const withdrawal=line.match(/^([\p{L}’-]+(?: [\p{L}’-]+)?) vertrau(?:e|t) ([\p{L}’-]+(?: [\p{L}’-]+)?) nicht mehr[.!]*$/iu)
    if(withdrawal){
      const a=owner(withdrawal[1]),b=resolve(withdrawal[2])
      if(a&&b&&a!==b)found.push({kind:'bonds',owner:a.id,to:b.id,text:line,tone:'strained'})
    }
    if(!line||/[?]|\b(?:nicht|kein\p{L}*|möchte|will|könnte|soll|sollte|würde|vielleicht|wenn|falls|vermutlich|bald|morgen|angeblich)\b/iu.test(line))continue
    // Only explicit statements. A request, an apology or the event itself
    // is never a verdict on trust. Keep transient feelings out of growth.
    const distress=line.match(/^([\p{L}’-]+) (?:(?:bin|ist|wirke|wirkt|fühle mich|fühlt sich) (?:völlig |zutiefst |sichtlich |wirklich |sehr |so |noch )*(?:verängstigt|verzweifelt|panisch|erschrocken|entsetzt|beruhigt|erleichtert|sicher|geborgen)|(?:habe|hat) (?:wirklich |große |solche |panische |schreckliche |so viel |noch )*(?:Angst|Furcht)|(?:zittere|zittert) vor Angst)(?: (?:vor|bei|wegen) [\p{L}’-]+)?[.!…]*$/iu)
    if(distress){
      const a=/^(Er|Sie)$/u.test(distress[1])&&m.role!=='player'&&m.text.includes('*'+line)?owner('ich'):owner(distress[1])
      if(a)found.push({kind:'feeling',owner:a.id,text:line})
      continue
    }
    const response=line.match(/^([\p{L}’-]+(?: [\p{L}’-]+)?) (?:bin|ist|fühle mich|fühlt sich) (?:jetzt |wieder |nun |noch |sehr )?(enttäuscht|wütend|traurig|ängstlich|erleichtert|froh|ruhig|unsicher|glücklich|besorgt|unwohl|verletzt)(?: (?:über|wegen|von|auf|nach) [^.!?]+)?[.!]*$/iu)
    if(response){
      const a=owner(response[1])
      if(a)found.push({kind:'feeling',owner:a.id,text:line})
    }
    const insight=line.match(/^([\p{L}’-]+(?: [\p{L}’-]+)?) (?:habe|hat) (?:daraus |inzwischen )?(?:erkannt|eingesehen|verstanden|gelernt), dass .+/iu)
    const memory=line.match(/^([\p{L}’-]+(?: [\p{L}’-]+)?) (?:werde|wird) .+ (?:immer in Erinnerung behalten|nie vergessen)[.!]*$/iu)
    if(insight||memory){
      const a=owner((insight||memory)[1])
      if(a)found.push({kind:insight?'growth':'meaning',owner:a.id,text:line})
    }
    const shift=line.match(/^([\p{L}’-]+(?: [\p{L}’-]+)?) (?:habe|hat) (?:nun |wieder )?(?:das |mein |sein |ihr )?Vertrauen (?:in|zu) ([\p{L}’-]+(?: [\p{L}’-]+)?) (verloren|zurückgewonnen|wiedergewonnen|gefasst)[.!]*$/iu)
    if(shift){
      const a=owner(shift[1]),b=resolve(shift[2])
      if(a&&b&&a!==b)found.push({kind:'bonds',owner:a.id,to:b.id,text:line,tone:norm(shift[3])==='verloren'?'strained':'good'})
    }
    const rel=line.match(/^([\p{L}’-]+(?: [\p{L}’-]+)?) (vertraue?t?|misstraue?t?|ist|bin|hat sich mit|habe mich mit) (?:wieder |nun )?([\p{L}’-]+(?: [\p{L}’-]+)?)(?: (dankbar|versöhnt|blind|wieder|sehr))?[.!]*$/iu)
    if(rel){
      const a=resolve(rel[1]),b=resolve(rel[3])||resolve(rel[3].replace(/ (?:dankbar|versöhnt|blind|wieder|sehr)$/iu,''))
      const verb=norm(rel[2]),bad=verb.startsWith('miss')
      const trust=/^(?:miss)?vertrau(?:e|t)$/u.test(verb)||/^misstrau(?:e|t)$/u.test(verb)
      const valid=trust||/^(ist|bin)$/u.test(verb)&&/\bdankbar[.!]*$/iu.test(line)||verb.endsWith('mit')&&/versöhnt[.!]*$/iu.test(line)
      if(valid&&a&&b&&a!==b&&entitled(m,a.id)&&(m.role==='narrator'||a.id===m.role||m.role==='player')){
        found.push({kind:'bonds',owner:a.id,to:b.id,text:line,tone:bad?'strained':/blind/iu.test(line)?'closeBond':'good'})
      }
    }
    const change=line.match(/^([\p{L}’-]+(?: [\p{L}’-]+)?) (?:habe?|hat) (?:gelernt[, ]|.* (?:gelernt|gemeistert|überwunden|erlernt|bestanden)[.!]*$)|^([\p{L}’-]+) (?:kann jetzt|kann nun|interessiert sich neuerdings für) .+/iu)
    if(change&&!insight){
      const c=resolve(change[1]||change[2])
      if(c&&entitled(m,c.id)&&(c.id===m.role||m.role==='narrator'||m.role==='player'))
        found.push({kind:'growth',owner:c.id,text:line})
    }
  }
  for(const e of interaction(s,m,people,entitled,previous)){
    if(e.reason==='feeling'){
      const prior=found.find(x=>x.kind==='bonds'&&x.owner===e.owner&&x.to===e.to)
      if(prior){
        if(prior.reason==='feeling'&&['warmth','rejection'].includes(e.mode))Object.assign(prior,e)
        continue
      }
    }else if(e.kind==='bonds'){
      const i=found.findIndex(x=>x.reason==='feeling'&&x.owner===e.owner&&x.to===e.to)
      if(i!==-1)found.splice(i,1)
    }
    if(!found.some(x=>x.kind==='bonds'&&x.owner===e.owner&&x.to===e.to&&x.text===e.text))found.push(e)
  }
  // Older corrections use numeric indices into the original two detectors.
  if(m.dismissed?.some(Number.isInteger))return found.filter(e=>
    e.kind==='bonds'&&!/nicht mehr|(?:nun|wieder) |Vertrauen /iu.test(e.text)||
    e.kind==='growth'&&!/erkannt|eingesehen|verstanden/iu.test(e.text))
  // Keep the most specific evidence per direction and contribution.
  // Several descriptions of a single incident are not separate grades.
  const best=new Map()
  function priority(e){
    if(!e.mode||tones.includes(e.mode))return 5
    if(['breach','rejection'].includes(e.mode))return 4
    if(['harm','repair','warmth'].includes(e.mode))return 3
    return e.mode==='kind'?1:2
  }
  for(const e of found)if(e.kind==='bonds'){
    const prior=best.get(link(e))
    if(!prior||priority(e)>=priority(prior))best.set(link(e),e)
  }
  return found.filter(e=>e.kind!=='bonds'||best.get(link(e))===e)
}
// Source-bound corrections are held on the message itself. Replacing or dropping
// that contribution also removes its annotations. Unlinked entries are foundations.
export function timeline(s,owner,forModel=false){
  const events=[],current=new Map(),people=roster(s)
  const initial=enabled(s,'bonds')?beginnings(s,people,owner):new Map()
  function put(e,i,index,auto=false){
    if(e.owner!==owner||!enabled(s,e.kind)||!e.text)return
    if(e.to&&!who(s,e.to))return
    const row={...e,i,index,auto}
    if(e.kind==='bonds'){
      const key=link(row)
      if(auto&&current.get(key)?.pin)return
      if(e.mode){
        const prior=current.get(key)||initial.get(e.to)
        // The listener's immediate acknowledgement of a deed can describe
        // the very same incident. Never collapse separate explicit verdicts.
        if(prior?.auto&&prior.i===i-1&&s.messages[prior.i].role===e.to&&s.messages[i].role===e.owner&&
           (e.reason==='statement'&&(e.mode===prior.mode||e.mode==='support'&&prior.mode==='kind')||
            e.reason==='feeling'&&e.mode==='hurt'&&['harm','breach'].includes(prior.mode)))return
        const remembered=events.findLast(x=>x.kind==='meaning'&&x.to===e.to&&x.tone&&(prior?.initial||x.i>(prior?.i??-2)))
        row.tone=outcome(e,prior,who(s,owner),enabled(s,'autonomy'),remembered)
      }
      current.set(key,row)
    }
    events.push(row)
  }
  s.foundation?.forEach((e,n)=>put(e,-1,n))
  const detect=enabled(s,'bonds')||enabled(s,'growth')||enabled(s,'meaning')||enabled(s,'knowledge')
  s.messages.forEach((post,i)=>{
    const m=perceived(post,owner)
    if(!m.text||m.thought||!entitled(m,owner)||(forModel==='public'?m.private:forModel&&!visibleTo(s,m,owner)))return
    if(detect&&!m.manualOnly)recognized(s,m,people,perceived(s.messages[i-1],owner)).forEach((e,n)=>{
      if(e.kind==='bonds'&&m.effects?.some(v=>v.kind==='bonds'&&v.owner===e.owner&&v.to===e.to&&norm(v.text)===norm(e.text)))return
      if(!m.dismissed?.includes(n)&&!m.dismissed?.includes(eventKey(e)))put(e,i,n,true)
    })
    m.effects?.forEach((e,n)=>put(e,i,n))
  })
  return {events,initial,bonds:[...current.values()]}
}
const eventKey=e=>[e.kind,e.owner,e.to||'',e.text].join('\u001f')
export function annotate(s,e,source,prior){
  const m=s.messages[source]
  if(e&&(!e.text.trim()||!who(s,e.owner)||source>=0&&(!m?.text||!entitled(m,e.owner))||
    e.kind==='bonds'&&(!e.to||e.owner===e.to||!who(s,e.to))))throw Error('invalidEntry')
  if(prior){
    const from=s.messages[prior.i]
    if(prior.auto)(from.dismissed??=[]).push(eventKey(prior))
    else (from?from.effects:s.foundation).splice(prior.index,1)
  }
  if(e){
    const list=m?(m.effects??=[]):(s.foundation??=[])
    list.push(e)
  }
}
export function lastEncounter(s,c){
  return s.messages.findLastIndex(m=>m.visit?.id===c.id||m.role===c.id||
    (m.role!=='ooc'&&!m.thought&&m.seen?.includes(c.id)))
}
export function bondView(s,owner){
  const {events,bonds,initial}=timeline(s,owner,'public')
  return roster(s).filter(c=>c.id!==owner).map(c=>{
    const history=events.filter(e=>e.kind==='bonds'&&e.to===c.id)
    const seed=initial.get(c.id)
    if(seed&&!history.some(e=>e.i<0))history.unshift(seed)
    const current=bonds.find(e=>e.to===c.id)||seed
    const now=tones.indexOf(current?.tone),prev=tones.indexOf(history.findLast(e=>e.i<current?.i)?.tone)
    const trend=now<0||prev<0?'':now>prev?'better':now<prev?'worse':'steady'
    return {c,history,current,trend}
  })
}
export function changes(s,message,visual=false){
  const all=enabled(s,'alertAll')
  if(!message||message.private||message.thought||message.role==='ooc'||!enabled(s,'bonds')||
    !visual&&!(all||enabled(s,'alertPlayer'))||s.messages.at(-1)!==message||message.manualOnly)return []
  const notices=[]
  for(const owner of new Set(recognized(s,message).filter(e=>e.kind==='bonds').map(e=>e.owner))){
    for(const {c,current,history} of bondView(s,owner)){
      if(!visual&&!all&&owner!=='player'&&c.id!=='player'||current?.i!==s.messages.length-1)continue
      const prior=history.findLast(e=>e.i<current.i)
      const before=tones.indexOf(prior?.tone),after=tones.indexOf(current.tone)
      if(before>=0&&after>=0&&before!==after)
        notices.push({owner,to:c.id,trend:after>before?'better':'worse'})
    }
  }
  return notices
}
export function focus(s,id,history,source=s){
  const actor=who(s,id)
  if(!actor||id==='player')return ''
  const context=norm(history.slice(-3).map(m=>m.text).join(' '))
  const words=new Set(context.match(/[\p{L}’-]+/gu))
  const relevant=c=>!!c&&(c.id==='player'||c===s.player||c.mode!=='away'&&(!s.circle||s.circle.includes(c.id))&&
    (words.has(norm(c.name.split(' ')[0]))||history.at(-1)?.role===c.id||s.circle?.includes(c.id)))
  const {events,bonds,initial}=timeline(source,id,true)
  const rows=[]
  if(s.circle)rows.push('Whisper only to '+['player',...s.circle.filter(x=>x!==id)].map(x=>who(s,x)?.name).filter(Boolean).join(', ')+'. Nobody else can hear. Do not involve anyone outside this circle, even in gestures.')
  const address=[]
  for(const a of actor.forms||[]){
    const c=who(s,a.to===s.playerCardId?'player':a.to)
    if(!c||!relevant(c)||c===actor)continue
    const terms=[a.link&&'role '+compact(a.link,42),a.call&&'address as “'+compact(a.call,36)+'”',a.form].filter(Boolean)
    if(terms.length)address.push(c.name+' → '+terms.join(', '))
  }
  if(address.length)rows.push('When speaking to '+address.slice(0,3).join('; ')+'.')
  if(enabled(s,'autonomy')&&!actor.noAgency){
    const ethics=[actor.values,actor.boundaries,actor.approach].filter(Boolean).map(x=>compact(x,72))
    if(ethics.length)rows.push('Principles, limits, choices: '+ethics.join(' / '))
  }
  const recent=new Set(history.slice(-4))
  const feeling=events.findLast(e=>e.kind==='feeling')
  if(feeling&&history.slice(-8).some(m=>m.role===s.messages[feeling.i]?.role&&m.text.includes(feeling.text))&&
     !history.at(-1)?.text?.includes(feeling.text)&&!bonds.some(e=>e.text===feeling.text))
    rows.push('Recent, may change: '+compact(feeling.text,84))
  // Use only the speaker's own directed edges in the permitted audience.
  const attitudes={veryBad:'very poor',strained:'strained',neutralTone:'neutral',good:'good',closeBond:'very close'}
  const influences={positive:'may confide or help without obeying',negative:'may verify or act independently'}
  const known=[...initial.values()].filter(e=>e.inferred&&!bonds.some(b=>b.to===e.to))
  const audience=new Set(['player',...eligible(s).filter(c=>c.mode!=='away'&&c.id!==id).map(c=>c.id)])
  const priority=e=>Number(relevant(who(s,e.to)))
  const edges=[...known,...bonds].filter(e=>audience.has(e.to)&&!(e.mode==='kind'&&e.tone==='neutralTone'))
    .sort((a,b)=>priority(b)-priority(a)||b.i-a.i)
  for(const e of edges.slice(0,2)){
    const impact=actor.noAgency?'':['good','closeBond'].includes(e.tone)?influences.positive:
      ['veryBad','strained'].includes(e.tone)?influences.negative:''
    const evidence=e.initial?'':e.reason==='feeling'?compact(e.text,84):e.mode||(!e.auto||e.pin||!recent.has(s.messages[e.i])?compact(e.text,84):'')
    const cue=[attitudes[e.tone],evidence,impact].filter(Boolean).join(', ')
    if(cue)rows.push('Toward '+who(s,e.to).name+(e.initial?'':' (current)')+': '+cue)
  }
  if(enabled(s,'motives')){
    const others=eligible(s).filter(c=>c.id!==id&&c.mode!=='away')
    for(const c of [actor,...others]){
      for(const m of c.motives||[]){
        if(!m.text||['fulfilled','abandoned'].includes(m.status)||m.secret&&c!==actor)continue
        const targets=(m.targets||[]).map(x=>who(s,x===s.playerCardId?'player':x)).filter(Boolean)
        if(m.targets?.length&&!targets.some(relevant))continue
        if(c!==actor&&!relevant(c))continue
        // Without permission only the explicitly supplied outward behaviour
        // can reach the model. The actual secret stays in the story.
        const idea=m.secret&&!m.allow?'':compact(m.text,105)
        const effect=c===actor?compact(m.effect,100):''
        if(!idea&&!effect)continue
        const mode=m.secret?(m.allow?'private; may reveal if natural':'behaviour only; never explain'):'open'
        rows.push(compact(c.name+' ('+mode+', '+(m.status||'active')+')'+
          (targets.length?' re '+targets.map(x=>x.name).join(', '):'')+': '+idea+' '+effect,245))
        if(rows.length>=5)break
      }
      if(rows.length>=5)break
    }
  }
  if(actor.development)rows.push('Experience: '+compact(actor.development,72))
  for(const kind of ['knowledge','growth','meaning']){
    const latest=new Map()
    for(const e of events)if(e.kind===kind&&(!e.to||relevant(who(s,e.to))))latest.set((e.to||'')+' '+norm(e.text),e)
    const items=[...latest.values()].filter(e=>kind!=='knowledge'||e.level!=='unknownFact')
    const scored=items.map(e=>({e,score:(e.text.toLowerCase().match(/[\p{L}]{5,}/gu)||[]).filter(w=>context.includes(w)).length}))
    const best=scored.reverse().sort((a,b)=>b.score-a.score)[0]
    if(best&&(kind==='knowledge'||!best.e.auto||!recent.has(s.messages[best.e.i]))&&(kind!=='meaning'||best.score||best.e.to&&relevant(who(s,best.e.to))))
      rows.push(kind+(kind==='knowledge'?' ('+(certainty[best.e.level]||'individual record')+')':'')+': '+compact(best.e.text))
  }
  return rows.length?('Only '+actor.name+'’s perspective. Use subtly when relevant; do not recite.\n'+rows.join('\n')).slice(0,660):''
}
