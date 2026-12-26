import {focus,eligible,perceived} from './life.js'
import {worldFor} from './worlds.js'
import {directionCopy} from './directions.js'
import {visitorCue,knownCast,groupQuestion,contactProof} from './guests.js'
import {journal,worn,outfitDefaults,withoutClothes,visualAction,stateDirective,splitStage} from './memory.js'
// Build a per-story snapshot. The library and group always keep their original roles.
export function assignRoles(people,group,selected,take,persona,defaultName) {
  const ids=[...new Set([group?.playerCharacterId,...(group?.members||[]),...selected].filter(Boolean))]
  const card=people.find(c=>c.id===take)
  const usePersona=persona && (!card || (group?.playerCharacterId===take && group.playerId===persona.id))
  const snapshot=({artwork,catalog,archivedRules,passive,voice,scenario,greetings,groupGreetings,bookIds,...rest})=>rest
  const player=structuredClone(snapshot(usePersona?persona:card||{name:defaultName}))
  // A linked persona controls the role. Preserve missing public traits from
  // the card without importing motives, secrets or an AI's instructions.
  if(usePersona&&card){
    for(const k of ['age','relations','speech','personality','interests'])if(!player[k]&&card[k])player[k]=card[k]
  }
  const cast=ids.filter(id=>id!==take && selected.includes(id))
    .map(id=>people.find(c=>c.id===id)).filter(Boolean)
    .map(c=>({...structuredClone(snapshot(c)),mode:'active'}))
  return {player,cast}
}

// Keep a linked player card in the cast when someone else takes the lead.
// Groups from older versions may only specify a persona, without a card.
export function groupRoles(people,group,personas){
  const original=personas.find(p=>p.id===group?.playerId)
  const ids=[...new Set([group?.playerCharacterId,...(group?.members||[])].filter(Boolean))]
  const members=ids.map(id=>people.find(c=>c.id===id)).filter(Boolean)
  let link=members.find(c=>c.id===group?.playerCharacterId)
  if(original&&!link){
    link=members.find(c=>c.name.trim().toLowerCase()===original.name.trim().toLowerCase())
    if(!link){
      // Public traits only when a persona has to stand in for a missing AI card.
      link={id:'standin-'+original.id,...publicPlayer(original)}
      members.unshift(link)
    }
  }
  return {members,link,original}
}

const publicPlayer=c=>Object.fromEntries(['name','age','pic','appearance','speech','personality','relations','description',
  'strengths','weaknesses','interests','likes','dislikes','background'].filter(k=>c[k]).map(k=>[k,c[k]]))

export function playerTemplate(c,id){
  // A separate library operation, never copy a story graph or private notes.
  return {...publicPlayer(c),id,rev:0}
}

export function startRoles({people,personas,group,selected=[],source,take,personaId,custom,alias}){
  const {members,link,original}=groupRoles(people,group,personas)
  const all=[...new Map([...members,...people].map(c=>[c.id,c])).values()]
  const persona=source==='persona'?personas.find(p=>p.id===personaId):undefined
  const card=source==='member'?members.find(c=>c.id===take):source==='card'?people.find(c=>c.id===take):
    persona&&persona===original?link:undefined
  if((source==='member'||source==='card')&&!card||source==='persona'&&!persona||source==='custom'&&!custom)
    throw Error('pickPlayer')
  const ids=[...new Set([...members.map(c=>c.id),...selected])]
  const {player,cast}=assignRoles(all,{members:ids,playerCharacterId:link?.id,playerId:original?.id},ids,card?.id,
    persona||(source==='member'&&card===link?original:null),alias)
  const mine=source==='custom'?structuredClone(custom):player
  const present=new Set(cast.map(c=>c.id))
  // Never turn a targeted wish into an untargeted one by dropping its last recipient.
  if(mine.forms)mine.forms=mine.forms.filter(a=>present.has(a.to))
  if(mine.motives)mine.motives=mine.motives.filter(m=>!m.targets?.length||m.targets.some(id=>present.has(id)))
    .map(m=>({...m,targets:(m.targets||[]).filter(id=>present.has(id))}))
  return {player:{...mine,id:'player'},cast,playerCardId:card?.id||'',playerSource:source,
    roleOverride:!!link&&card?.id!==link.id}
}

// Choice is deterministic. Mere mentions in prose do not count as a summons.
export function addressed(cast,text,previous) {
  const found=[]
  const parts=splitStage(text)
  // Keep the address after a stage direction, but never summon a name
  // mentioned inside the action or turn surrounding prose into a summons.
  if(parts.length>1)text=parts.map((p,i)=>i%2?'*…*':p).join('')
  for(const c of cast){
    if(c.id===previous || !['active','direct'].includes(c.mode))continue
    const first=c.name.split(/\s+/)[0]
    const unique=cast.filter(o=>o.name.split(/\s+/)[0].toLowerCase()===first.toLowerCase()).length===1
    const aliases=unique?[c.name,first]:[c.name]
    if(c.family&&!cast.some(o=>o!==c&&[o.family,o.name.split(' ')[0]].includes(c.family)))aliases.push(c.family)
    if(c.baseName)aliases.push(c.baseName)
    if(c.dynamic&&c.job&&!cast.some(o=>o!==c&&[o.name,o.job].some(n=>n?.toLowerCase()===c.job.toLowerCase())))aliases.push(c.job)
    // A longer registered name takes precedence even if that person is away.
    const literal=n=>n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
    const name='(?:'+aliases.map(n=>{
      const tails=cast.filter(o=>o.name.toLowerCase().startsWith(n.toLowerCase()+' ')).map(o=>literal(o.name.slice(n.length)))
      return literal(n)+(tails.length?'(?!(?:'+tails.join('|')+')(?=$|[,!?:.\\s”»"]))':'')
    }).join('|')+')'
    const match=new RegExp('(?:\\*[^*\\n]+\\*\\s*(?='+name+'[,!?:])|^|[@“„"«\\n]|[.!?]\\s+|\\b(?:hey|hallo|hi|und|and|bitte|please)\\s+|,\\s+)'+
      name+'(?=$|[,!?:.\\s”»"])','iu').exec(text.trim())
    if(match) found.push([match.index,c.id])
  }
  return found.sort((a,b)=>a[0]-b[0]).map(x=>x[1])
}
// A collective question is addressed to the admitted participants, not
// every extra in the story. The existing per-turn ceiling still applies.
export function turnAddresses(s){
  const m=s.messages.at(-1)
  const cast=eligible({...s,cast:knownCast(s)})
  const named=addressed(cast,m?.text||'')
  if(named.length||m?.role!=='player'||s.circle||m.private||m.thought||m.limits||!groupQuestion(m.text))return named
  const audience=cast.filter(c=>c.mode==='active'&&m.seen?.includes(c.id))
  const ids=m.contacts||s.messages.findLast(x=>x.contacts&&!x.private&&!x.ignoreMemory)?.contacts
  if(!ids||!m.contacts&&audience.some(c=>!ids.includes(c.id)))return named
  const recipients=ids.filter(id=>audience.some(c=>c.id===id&&c.contact))
  return recipients.length>1?recipients:named
}
export function next(s,round,asked=[],remaining=Infinity,spoken=[]){
  const messages=s.messages.filter(m=>m.text&&!m.thought&&!m.silent)
  const last=messages.at(-1)
  const available=eligible(s).filter(c=>['active','direct'].includes(c.mode)&&!spoken.includes(c.id)&&
    (!last?.seen||last.seen.includes(c.id)&&perceived(last,c.id).text||asked.includes(c.id)||last.role==='ooc'||last.visit?.id===c.id))
  const pending=asked.filter(id=>available.some(c=>c.id===id))
  if(pending.length&&remaining<=pending.length)return pending[0]
  if(s.circle){
    const choices=available
    return addressed(choices,last?.text||'',last?.role)[0]||
      asked.find(x=>choices.some(c=>c.id===x))||(!round?choices[0]?.id:undefined)
  }
  const direct=addressed(knownCast(s),last?.text||'',last?.role).filter(id=>available.some(c=>c.id===id)&&
    (!last.limits||addressed(s.cast,perceived(last,id).text,last.role).includes(id)))
  const interject=available.find(c=>c.hearing&&c.mode==='active'&&!asked.includes(c.id))
  if(!round&&last?.role==='player'&&interject&&remaining>pending.length&&pending.length&&
    /\b(?:lauscht|hört .+ (?:zu|mit))\b/iu.test(last.text))return interject.id
  if(direct.length)return direct[0]
  if(pending.length)return pending[0]
  if(!round&&last?.contacts&&available.some(c=>last.contacts.includes(c.id)))return available.find(c=>last.contacts.includes(c.id)).id
  if(round)return null
  const active=available.filter(c=>c.mode==='active')
  if(visitorCue(s,last?.text||''))return 'narrator'
  if(s.narrator==='auto'&&(!active.length || /(?:szene|später|morgen|scene|later|umgebung|aufbruch|surroundings)/i.test(last?.text)||messages.length===1))return 'narrator'
  if(!active.length)return
  const prev=messages.findLast(m=>active.some(c=>c.id===m.role))
  return active[(active.findIndex(c=>c.id===prev?.role)+1)%active.length]?.id
}
export function clean(text,speaker,player){
  const lines=text.split('\n'),out=[]
  for(let l of lines){
    if([player,'Spieler','User','Player'].some(n=>l.trim().toLowerCase().startsWith(n.toLowerCase()+':')))break
    if(!out.length&&speaker&&l.trimStart().startsWith(speaker)){
      const rest=l.trimStart().slice(speaker.length)
      if(/^\s*[:|]/u.test(rest))l=rest.replace(/^\s*[:|]\s*/u,'')
    }
    out.push(l)
  }
  return out.join('\n').trim()
}
// Only repair a proven output-limit stop. Preserve ordinary dialogue verbatim.
export function finishReply(text,stats){
  if(!stats.limited)return text
  let end=0
  for(const hit of text.matchAll(/[.!?…]+[”’“»«"'*)\]]*(?=\s|$)/gu)){
    const pos=hit.index+hit[0].length
    const prefix=text.slice(0,pos)
    if(hit[0]==='.' && /(?:\b(?:Dr|Prof|Mr|Mrs|Ms|bzw|z\. B|ca|Nr|ggf|inkl|vgl|evtl|St)|\b[A-ZÄÖÜ]|\b\d+)\.$/iu.test(prefix))continue
    if(/^\s*[,;:]/.test(text.slice(pos)))continue
    end=pos
  }
  if(!end)throw Error('noSentence')
  let result=text.slice(0,end)
  // A limit may fall inside a multi-sentence action or quote.
  const pairs={'„':'“','“':'”','«':'»','»':'«','"':'"','*':'*'}
  const closers=[]
  for(const c of result){
    if(c===closers.at(-1))closers.pop()
    else if(pairs[c])closers.push(pairs[c])
  }
  result+=closers.reverse().join('')
  stats.repaired=result!==text
  return result
}
export const guestKeys={actorTalk:'guestTalk',actorEmotion:'guestEmotion',initiative:'guestInitiative',actorDetail:'guestDetail',actorVoice:'guestVoice',actorStrength:'guestStrength'}
export function effectiveStyle(s,id){
  const style=s.style||{}
  if(id==='narrator')return {directionLevel:style.directionLevel,narratorDetail:style.narratorDetail,
    narratorVoice:style.narratorVoice,narratorStrength:style.narratorStrength}
  const actor=s.cast.find(c=>c.id===id)
  const guest=actor?.guest||actor?.dynamic
  return Object.fromEntries(Object.entries(guestKeys).map(([key,fallback])=>
    [key,s.roleStyles?.[id]?.[key]||(guest&&style[fallback])||style[key]]))
}
// An encounter supplies no prior acquaintance. Only an introduction in this
// viewer's authorised transcript releases the parts actually disclosed.
function encounterView(view,s,id,history){
  const guest=s.cast.find(c=>c.id===id)
  if(!(guest?.dynamic||guest?.contact||guest?.guest||id==='narrator'&&!s.cast.some(c=>!c.dynamic&&!c.guest)))return view
  const name=s.player.name?.trim()
  if(!name)return view
  const parts=name.split(/\s+/u)
  let known=''
  for(const m of history){
    if(m.role!=='player'||m.thought||m.ignoreMemory||!m.seen?.includes(id)&&id!=='narrator')continue
    for(const line of m.text.replace(/\*[^*]*\*/gu,' ').split(/[\n.!?„“”"«»]+/u)){
      const answer=line.trim().match(/^(?:Ich heiße|Mein Name ist|Ich bin|Nenn mich|Nennt mich) (.+?)(?:,.*)?$/iu)?.[1]
      if(answer===name||answer===parts[0]&&!known)known=answer
    }
  }
  const label=known||'Spieler'
  view.player={name:label,...Object.fromEntries(['appearance','personality','speech'].filter(k=>view.player[k]).map(k=>[k,view.player[k]]))}
  for(const m of view.messages)if(m.role==='player')m.name=label
  if(!known)view.unintroduced=true
  // Derived labels also occur in location keys, recollections and attitudes.
  // Never rewrite identifiers, the original transcript or library records.
  const hidden=parts.filter(p=>!known.split(' ').includes(p))
  if(!hidden.length)return view
  const exp=new RegExp('(?<![\\p{L}\\p{N}])(?:'+hidden.map(p=>p.replace(/[.*+?^\x24{}()|[\]\\]/g,'\\$&')).join('|')+')(?:s|[’\u0027]s?)?(?![\\p{L}\\p{N}])','giu')
  function project(v,k){
    if(typeof v==='string')return ['id','role','mode','source','forRole','playerCardId'].includes(k)?v:v.replace(exp,()=>label)
    if(Array.isArray(v))return v.map(x=>project(x))
    return v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([field,x])=>[field,project(x,field)])):v
  }
  return project(view)
}
export function inputStory(s,id,trace){
  // Future editor sections are private until explicitly projected for a role.
  const allowed='id name mode job dynamic contact manualMode age appearance description personality speech behavior rules strengths weaknesses interests likes dislikes background relations notes examples'.split(' ')
  const profile=c=>{
    if(c.mode==='away'&&c!==s.player)return {id:c.id,name:c.name,mode:c.mode,dynamic:!!c.dynamic}
    const out=Object.fromEntries(allowed.filter(k=>Object.hasOwn(c,k)).map(k=>[k,c[k]]))
    if(c.contact&&!c.given&&!c.family)out.unnamed=true
    // Do not share observation text, source indices or other people's clues.
    if(c.contact&&c.anchor&&(id===c.id||id==='narrator'&&!s.circle)){
      const trait=contactProof(s,c.anchor)?.trait
      if(trait)out.encounter=worn(c,current)?withoutClothes(trait):trait
    }
    if(c===s.player){
      for(const k of ['notes','rules','examples'])delete out[k]
    }
    if(c!==s.player&&c.id!==id)delete out.rules
    if(c.id!==id||c===s.player)delete out.behavior
    if(c!==s.player&&!c.dynamic&&absent.has(c.id))out.returning=true
    // Keep the shared cast immutable across outfit changes. Starting wardrobe
    // belongs to the replaceable suffix, never to the cached profile.
    const original=new Set()
    for(const field of ['appearance','description'])if(out[field]){
      const clothes=outfitDefaults(out[field])
      if(clothes.length){
        for(const piece of clothes)original.add(piece)
        out[field]=withoutClothes(out[field])
      }
    }
    if(original.size&&!worn(c,current)&&c.mode!=='away'){
      continuity.current.push({key:'outfit:'+c.name.toLowerCase(),text:c.name+' · '+[...original].join(', '),source:'opening'})
    }
    return out
  }
  const story={id:s.id,narrator:s.narrator,narratorRules:s.narratorRules,playerCardId:s.playerCardId,style:effectiveStyle(s,id),
    world:s.world,lore:s.lore,constantLore:s.constantLore,guests:s.guests,roleOverride:!!s.roleOverride}
  if(s.style?.replySize)story.style.replySize=s.style.replySize
  const {history,current,plot,opening,memory,memoryLines}=journal(s,id)
  if(id==='narrator'&&!s.circle){
    const notes=s.messages.flatMap((m,i)=>m.silent&&m.text&&!m.ignoreMemory?[{i,text:m.text}]:[])
    if(notes.length)story.stageNotes=notes
  }
  // Resolve the label only. Preserve the wording of quotes and historical posts.
  const cast=knownCast(s,id)
  const names=new Map(cast.map(c=>[c.id,c.name]))
  names.set('player',s.player.name)
  if(s.directions)story.directions=directionCopy(s.directions)
  if(s.worldEntries?.length)story.worldFacts=worldFor(s,id,current,history,trace)
  // Only public attendance metadata. A whisper or an old post without a roster
  // cannot mark someone absent. Never store this projection on the card.
  const absent=new Set()
  for(const m of s.messages){
    if(!m.private&&!m.thought&&m.role!=='ooc'&&m.text&&m.participants&&m.seen)
      for(const participant of m.participants)if(!m.seen.includes(participant))absent.add(participant)
  }
  if(history.at(-1)?.role==='ooc')story.stateDirective=stateDirective(history.at(-1).text)
  story.memoryLines=memoryLines
  // Keep the offset only when the first retained post is still at the
  // same position in the new speaker's authorised transcript.
  if(trace)trace.history=history
  const filtered=history.length!==s.messages.filter(m=>m.text).length
  const prev=history.findLast(m=>m.stats)?.stats
  const aligned=prev&&Number.isInteger(prev.windowStart)?
    !!history[prev.omitted]&&history[prev.omitted]===s.messages[prev.windowStart]:
    !filtered&&!prev?.filtered
  const window=aligned&&prev?.omitted&&prev.budget?
    {budget:prev.budget,omitted:prev.omitted,size:prev.history+prev.omitted}:undefined
  // Free-form gestures are past dialogue, never a standing instruction.
  const state=current.filter(x=>!x.key.startsWith('where:')&&(x.key!=='situation'||x.forced)).map(item=>{
    if(!/^(?:outfit|condition|mood):/.test(item.key))return item
    const owner=cast.find(c=>c.baseName&&c.baseName.toLowerCase()===item.key.split(':')[1])
    return owner&&item.text.startsWith(owner.baseName+' ')?{...item,text:owner.name+item.text.slice(owner.baseName.length)}:item
  })
  // Only the speaker's witnessed or explicitly shared absence facts survive
  // transcript eviction. Never consult another role's journal here.
  const away=new Map(current.filter(x=>x.away&&(x.reason||x.due)).map(x=>[x.key.slice(6),x]))
  const absences={}
  for(const c of s.cast)if(c.mode==='away'&&away.has(c.id)){
    const item=away.get(c.id)
    absences[c.id]=[item.reason,item.due].filter(Boolean).join(', ')
  }
  if(Object.keys(absences).length)story.absences=absences
  for(const entry of current.filter(x=>x.key.startsWith('where:')&&(x.text||x.pose))){
    const target=entry.key.slice(6)
    if(!entry.away&&!entry.pose&&!entry.hearing&&current.some(x=>x.key==='place'&&x.text===entry.text))continue
    const c=target==='player'?s.player:cast.find(c=>c.id===target)
    if(c&&((c.mode==='away')===entry.away||target===id&&!absent.has(id)))state.push({...entry,key:entry.pose?'pose:'+c.name:'fact:ort '+c.name,
      text:entry.hearing?c.name+' · '+entry.text+' (nur in Hörweite, keine Sicht).':entry.pose?c.name+' '+entry.pose+'.':[c.name+(entry.away?' zuletzt':''),entry.text,entry.away&&entry.when].filter(Boolean).join(' · ')})
  }
  const continuity={current:state.map(({key,text,forced,source})=>({key,text,forced,source})),events:plot.filter(e=>e.pin||e.correction||!state.some(x=>x.source===e.i&&
      (x.key.startsWith('result:')||x.key.startsWith('outfit:'))&&e.text.split(/[.!?]/).filter(t=>t.trim()).length===1)),
    filtered}
  continuity.events=continuity.events.map(e=>{
    const m=s.messages[e.i]
    return m&&m.name===e.name&&names.has(m.role)?{...e,name:names.get(m.role)}:e
  })
  const perspective=focus({...s,cast},id,history,s)
  const agency=!!s.features?.split(' ').includes('autonomy')&&!s.cast.find(c=>c.id===id)?.noAgency&&id!=='narrator'
  return encounterView({...story,...(agency?{agency:true}:{}),...(perspective?{perspective}:{}),window,scene:opening,memory,continuity,player:profile(s.player),cast:cast.map(profile),messages:history
    .map(({name,text,role})=>({name:names.get(role)||name,text,role}))},s,id,history)
}
function brief(value,n){
  const text=(value||'').replace(/\s+/g,' ').trim()
  if(text.length<=n)return text
  const part=text.slice(0,n)
  const space=part.lastIndexOf(' ')
  return (space>n/2?part.slice(0,space):part).trim()
}
export function imagePrompt(s,who,limit=1500,sceneOnly=false,preparedScene,preparedState){
  const away=s.cast.filter(c=>c.mode==='away')
  const people=sceneOnly?[]:[s.player,...s.cast.filter(c=>c.mode!=='away')]
  // Drop entire sentences mentioning absent people, including older stage directions.
  const names=away.flatMap(c=>[c.name,c.name.split(/\s+/)[0],c.dynamic&&c.job])
    .filter(n=>n&&!people.some(c=>c.name.toLowerCase()===n.toLowerCase()))
  const absent=names.length?new RegExp('(?:^|[^\\p{L}\\p{N}])(?:'+
    names.map(n=>n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+
    ')(?=$|[^\\p{L}\\p{N}])','iu'):null
  const visible=value=>(value||'').split(/(?<=[.!?])\s+|\n+/)
    .filter(line=>!absent?.test(line)).join(' ').trim()
  const state=preparedState?null:journal(s)
  const current=(preparedState||state.current).filter(x=>!s.messages[x.source]?.private)
  const dressed=current.some(x=>x.key.startsWith('outfit:'))
  const appearance=c=>{
    if(!c)return ''
    const item=worn(c,current)
    const age=/^\d{1,3}$/.test(c.age)?'age '+c.age:''
    if(!item)return [age,c.appearance].filter(Boolean).join(', ')
    const prefix=c.name+' trägt '
    const outfit=/ abgelegt\.$/u.test(item.text)?'':item.text.startsWith(prefix)?
      item.text.slice(prefix.length).replace(/\.$/u,''):item.text
    return [age,outfit.split(' Abgelegt:')[0],withoutClothes(c.appearance)].filter(Boolean).join(', ')
  }
  const scene=visible(preparedScene??(dressed?current.filter(x=>!x.key.startsWith('outfit:')&&!x.key.startsWith('fact:')).map(x=>x.text).join('\n'):state.scene))
  if(sceneOnly)return brief(scene,limit)
  if(who){
    const c=s.cast.find(x=>x.id===who)
    return ['portrait',c?.name,appearance(c),scene].filter(Boolean).join('; ')
  }
  const heading=people.length===1?'cinematic scene, one person':
    'wide group shot, '+people.length+' distinct people, all visible together'
  // Reserve every name before allocating space to descriptions and recent actions.
  const place=brief(scene,Math.min(280,Math.floor(limit/4)))
  const fixed=[heading,...people.map(c=>c.name),place].filter(Boolean).join('; ')
  const share=Math.max(0,Math.floor((limit-fixed.length-2*people.length)/people.length))
  const figures=people.map(c=>[c.name,brief(visible(appearance(c)),Math.min(220,share))].filter(Boolean).join(', '))
  const parts=[heading,...figures,place].filter(Boolean)
  const recent=s.messages.filter(m=>m.text&&!m.thought&&!m.private&&!['image','ooc'].includes(m.role)&&
    !away.some(c=>c.id===m.role)).map(m=>visible(dressed?visualAction(m.text):m.text)).filter(Boolean).slice(-3)
  let room=limit-parts.join('; ').length
  const actions=[]
  for(const line of recent.reverse()){
    if(room<12)break
    const part=brief(line,Math.min(240,room-2))
    actions.unshift(part)
    room-=part.length+2
  }
  return parts.concat(actions).join('; ')
}
