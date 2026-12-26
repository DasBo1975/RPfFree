import {forgetSource, journal, syncPlaces, removeMessage, splitStage} from './memory.js'
import {applyGuest,guestMode} from './guests.js'
import {imagePrompt} from './roles.js'

// Preserve a distinguishing middle segment when variants share family and quantisation.
export function modelLabel(model,profiles){
  const base=name=>(name||'').split('/').at(-1).replace(/\.gguf$/i,'')
  const name=base(model)
  if(name.length<=24)return name
  const short=value=>value.slice(0,10)+'…'+value.slice(-12)
  const peers=profiles.map(p=>base(p.model)).filter(v=>v!==name&&short(v)===short(name))
  if(!peers.length)return short(name)
  const at=Math.max(...peers.map(v=>[...name].findIndex((c,i)=>v[i]!==c)))
  return at<0?name:name.slice(0,7)+'…'+name.slice(Math.max(7,at-2),at+12)+'…'
}

export function lastReply(s){
  return s.messages.findLastIndex(m=>m.text&&!m.pic&&!['player','ooc','image'].includes(m.role))
}

// Format the view only. Keep the original text, including newlines, for
// editing, memories and subsequent model turns. Never interpret model HTML.
export function formatted(text,escape){
  return splitStage(text).map((part,i,parts)=>{
    if(i%2){
      const before=parts[i-1],after=parts[i+1]
      const lead=i>1&&!before||before.trim()&&!/\n\s*$/u.test(before)
      const end=after.trim()&&!/^\s*\n/u.test(after)
      return (lead?'<br>':'')+'<em>'+escape(part.slice(1,-1))+'</em>'+(end?'<br>':'')
    }
    return escape(part).replace(/(?:„|&quot;|“)(.*?)(?:“|”|&quot;)/g,'<q>$1</q>')
  }).join('')
}

export function replayState(s){
  const i=s.messages.findLastIndex(m=>m.role==='player')
  if(i<0)return {i}
  const m=s.messages[i],audience=x=>JSON.stringify([...(x.circle??x.seen??[])].sort())
  if(m.thought||!m.text)return {i,reason:'resendThought'}
  for(const next of s.messages.slice(i+1)){
    if(next.role==='ooc')return {i,reason:'resendDirection'}
    if(next.pic||!next.text||next.role==='image')return {i,reason:'resendImage'}
    if(!!next.private!==!!m.private||m.private&&audience(next)!==audience(m))
      return {i,reason:'resendCircle'}
  }
  return {i}
}
export function lastInput(s){
  const {i,reason}=replayState(s)
  return reason?-1:i
}

// Replace the response branch only after the new reply and the save succeed.
// Neither the original turn nor its audience is reconstructed from draft text.
export async function resendInput(s,i,produce,save){
  if(i<0||i!==lastInput(s))return false
  const original=s.messages[i],length=s.messages.length
  const trial=structuredClone(s)
  while(trial.messages.length>i+1)removeMessage(trial,trial.messages.length-1)
  const audience=original.circle??(original.private?original.seen:undefined)
  trial.circle=audience?.slice()
  const result=await produce(trial)
  if(!result?.message?.text?.trim()||s.messages[i]!==original||s.messages.length!==length)return false
  commitReply(trial,undefined,result)
  syncPlaces(trial)
  trial.circle=s.circle
  if(!trial.temp)await save(trial)
  if(!trial.pendingGuest)delete s.pendingGuest
  Object.assign(s,trial)
  return true
}

// Keep the live story untouched until generation and any required save
// have both succeeded. Independent notes and subsequent user turns survive.
export async function replaceReply(s,index,original,candidate,save){
  if(!candidate?.message?.text?.trim()||candidate.message.role!==original?.role||
     s.messages[index]!==original||lastReply(s)!==index)return false
  const updated=structuredClone(s)
  commitReply(updated,index,candidate)
  syncPlaces(updated)
  if(!updated.temp)await save(updated)
  if(!updated.pendingGuest)delete s.pendingGuest
  Object.assign(s,updated)
  return true
}

// Candidates live in the comparison dialog, never on a story object.
export function commitReply(s,index,{message,change}){
  const at=index??s.messages.length
  if(index!==undefined){
    forgetSource(s,index)
    invalidateSources(s,index)
  }
  s.messages[at]=message
  if(!change||s.pendingGuest||at!==s.messages.length-1)return
  if(guestMode(s)==='confirm'||guestMode(s)==='auto'&&(change.uncounted||change.ambiguous))s.pendingGuest={...change,source:at}
  else if(guestMode(s)==='auto')return applyGuest(s,change,message)
}

// Indices in historical diagnostics must not point at different text after edits.
export function invalidateSources(s,from=0){
  for(let i=from+1;i<s.messages.length;i++){
    const a=s.messages[i].stats
    if(a?.windowStart>=from)delete a.windowStart
    if(a?.sources?.some(ref=>ref.source>=from||!Number.isInteger(ref.source)))delete a.sources
  }
}
export function lookup(messages,query='',role='',type=''){
  const needle=query.trim().toLowerCase(),results=[]
  for(let i=messages.length-1;i>=0;i--){
    const m=messages[i]
    if(role&&m.role!==role)continue
    if(type==='pin'&&!m.star||type==='image'&&!m.pic||type==='ooc'&&m.role!=='ooc')continue
    const text=[m.name,m.text,m.memo].filter(Boolean).join(' ')
    const at=text.toLowerCase().indexOf(needle)
    if(at<0)continue
    const start=Math.max(0,at-45)
    results.push({i,excerpt:(start?'…':'')+text.slice(start,start+145)+(text.length>start+145?'…':'')})
  }
  return results
}

export const cameras={wide:'wide shot',medium:'medium shot',closeUp:'close-up',above:'high angle',eye:'eye level'}
export function picturePlan(s,motif,camera,ids,detail=''){
  const all=[{...s.player,id:'player'},...s.cast]
  const selected=all.filter(c=>c.mode!=='away'&&ids.includes(c.id))
  const count=selected.length
  const sceneOnly=['setting','detail'].includes(motif)
  if(!sceneOnly&&(!count||motif==='solo'&&count!==1||motif==='pair'&&count!==2))return ''
  const visible=sceneOnly?[]:selected
  const omitted=all.filter(c=>!visible.includes(c)).map(c=>({...c,mode:'away'}))
  // Strip speech before projecting the scene. Keep original message positions
  // so manual corrections still apply at their recorded boundaries.
  const strip=text=>(text||'').replace(/„[^“”\n]*(?:[“”]|$)|“[^”\n]*(?:”|$)|"[^"\n]*(?:"|$)|«[^»\n]*(?:»|$)/gu,'')
    .split(/\n|(?<=[.!?])\s+/u).filter(l=>!/(?:flüster|geheimnis|kennwort|passwort|nur für|whisper|secret|sagt |sagte |fragt |says |asks )/iu.test(l)).join('\n')
  const messages=s.messages.map(m=>{
    if(m.private||m.role==='ooc'||!m.text||omitted.some(c=>c.id===m.role))return {}
    const text=m.role==='narrator'?m.text:[...m.text.matchAll(/\*([^*\n]+)\*/gu)].map(a=>a[1]).join('\n')
    return {role:m.role,name:m.name,text:strip(text)}
  })
  // Respect manual and OOC corrections without reproducing free-form instructions.
  const {current,opening}=journal(s)
  const scene=opening||current.filter(x=>{
    const source=s.messages[x.source]
    return !source?.private&&!/^(?:outfit:|mood|condition)/.test(x.key)&&!x.key.startsWith('fact:')&&x.key!=='topic'&&
      !(source?.role==='ooc'&&!x.forced)&&!omitted.some(c=>c.id===source?.role&&x.key.startsWith('outfit'))
  }).map(x=>x.text).join('\n')
  const prefix=[cameras[camera],{solo:'single portrait',pair:'two-shot',setting:'environment only, no people',detail:'object detail, no people'}[motif],detail.trim()].filter(Boolean).join('; ')
  const projected={player:visible[0]||{name:''},cast:[...visible.slice(1),...omitted],messages}
  return prefix+'; '+imagePrompt(projected,null,Math.max(0,1498-prefix.length),sceneOnly,strip(scene),current)
}

// A view filter, never the source of model memory. No speculation about absent people.
export function stateGroup(entry){
  const [type,subject]=entry.key.split(':')
  if(type==='plan')return 'plannedState'
  if(['activity','active','situation'].includes(type))return 'ongoingState'
  if(type==='stopped'||type==='result'&&!subject?.startsWith('ort ')&&
    /\b(?:verzehrt|erledigt|repariert|fertig|fertiggestellt|abgeschlossen|beendet|vorbei|geschafft|vollendet|versendet|verschickt|erledige|beende|beenden|endet|enden|repariere|reparieren|abgegeben|unterschrieben)\b/iu.test(entry.text))return 'endedState'
  return 'actualState'
}
export function activityRows(story,current){
  const rows=[],seen=new Set()
  const away=new Set(story.cast.filter(c=>c.mode==='away').flatMap(c=>[c.name,c.name.split(' ')[0]]).map(x=>x.toLowerCase()))
  for(const entry of current){
    const kind=entry.key.split(':')[0]
    if(!['activity','situation','topic','object','outfit','mood','condition'].includes(kind))continue
    if(entry.source==='opening'&&story.messages.length>10)continue
    if(kind==='activity'&&!entry.forced&&current.some(x=>x.key==='situation'&&x.at>entry.at))continue
    const m=story.messages[entry.source]
    if(m){
      if(m.private||m.role==='player'||m.role==='ooc'||(m.role!=='narrator'&&
        !story.cast.some(c=>c.id===m.role&&c.mode!=='away')))continue
      if(!entry.forced&&(entry.source===story.messages.length-1||entry.source<story.messages.length-10))continue
    }
    const words=entry.text.toLowerCase().split(/[^\p{L}-]+/u)
    if(words.some(w=>away.has(w))||seen.has(entry.text))continue
    seen.add(entry.text)
    rows.push(entry)
  }
  return rows.slice(0,3)
}
export function budgetRows(stats){
  if(!stats.parts)return []
  const total=stats.usage?.prompt_tokens??stats.tokens??stats.estimate
  const chars=Object.values(stats.parts).reduce((a,b)=>a+b,0)
  let cumulative=0,used=0
  return Object.entries(stats.parts).map(([name,value])=>{
    cumulative+=value
    const n=Math.round(total*cumulative/chars)-used
    used+=n
    return {name,n}
  })
}
