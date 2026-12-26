import {credits} from './catalog.js'
import {newId} from './ids.js'
import {check,bytes,png,crc,MB,dataUrl} from './media.js'

const text=new TextEncoder()
const encode=s=>text.encode(s)
const json=d=>encode(JSON.stringify(d))
const record=x=>x&&typeof x==='object'&&!Array.isArray(x)
export function strings(v){
 check(Array.isArray(v)&&v.length<=128&&v.every(s=>typeof s==='string'&&s.length<=65536))
 return v.slice()
}
// Preserve small unknown extension data in a non-executable namespace only.
// Do not copy prompts, credentials, scripts, resource URIs or runtime state.
export function passive(d){
 if(!record(d))return
 const clean=(v,depth)=>{
   if(depth>8)return
   if(typeof v==='string')return v.length<=8192&&!/^(?:data|javascript|https?):/i.test(v)?v:undefined
   if(v==null||typeof v==='boolean'||Number.isFinite(v))return v
   if(Array.isArray(v))return v.slice(0,128).map(x=>clean(x,depth+1)).filter(x=>x!==undefined)
   const result={}
   for(const [k,x] of Object.entries(v).slice(0,128)){
     if(k.length>80||/proto|constructor|passw|credent|auth|token|key|cookie|secret|script|prompt|system|rule|instructions?|html|css|code|trigger|commands?|model|server|endpoint|url|uri|assets?|history|memori|memory|message|session|chat|privat|notes|knowledge|motive|story|relation|rpffree|^on\w+/i.test(k))continue
     const value=clean(x,depth+1)
     if(value!==undefined)result[k]=value
   }
   return result
 }
 const result=clean(d,0)
 if(Object.keys(result).length&&json(result).length<=65536)return result
}
export function speech(v){
 return [v.tone,v.verbosity,v.format,...v.patterns].filter(Boolean).join(' · ')
}
export function voice(v={}){
 const {tone='',verbosity='',format='',patterns=[]}=v
 check([tone,verbosity,format].every(s=>typeof s==='string'&&s.length<=8192))
 return {tone,verbosity,format,patterns:strings(patterns)}
}
export function fromAicc(raw){
 check(raw.spec_version==='1.0'&&record(raw.data),'exchangeVersion')
 const d=raw.data,p=d.personality||{},a=d.dialogue||{},m=d.metadata||{},w=d.world||{}
 check(record(p)&&record(a)&&record(m)&&record(w))
 const v=voice(p.speech_style),g=strings(a.greetings||[])
 const extra=d.extensions?.rpffree
 const book=w.worldbook_entries?.length?{name:w.worldbook_name||d.name,entries:w.worldbook_entries,token_budget:w.token_budget,scan_depth:w.scan_depth}:undefined
 return {name:d.name,description:d.general_description??'',personality:p.core??'',speech:speech(v),voice:v,
   behavior:strings(p.behavior_rules||[]).join('\n'),appearance:d.appearance??'',background:d.background_history??'',
   scenario:d.world_setting_context??'',first_mes:g[0]||'',alternate_greetings:g.slice(1),group_only_greetings:a.group_only_greetings,
   mes_example:strings(a.dialogue_examples||[]).join('\n<START>\n'),creator:m.creator,creator_notes:m.notes,tags:m.tags,
   character_version:m.version,license:m.license,copyright:m.copyright,assets:d.assets,character_book:book,
   extensions:{...d.extensions,rpffree:extra},...(d.prompts?{prompts:d.prompts}:{}),...(d.generators?{generators:d.generators}:{})}
}
export function toAicc(d){
 const x=d.extensions.rpffree,v=x.voice&&speech(x.voice)===x.speech?x.voice:voice({tone:x.speech||''})
 const b=d.character_book
 return {spec:'aicc_card',spec_version:'1.0',id:newId(),data:{name:d.name,general_description:d.description,
   appearance:x.appearance||'',background_history:x.background||'',world_setting_context:d.scenario,
   personality:{core:d.personality,behavior_rules:(x.behavior||'').split('\n').filter(Boolean),speech_style:v},
   dialogue:{greetings:[d.first_mes,...d.alternate_greetings].filter(Boolean),group_only_greetings:d.group_only_greetings||[],
     dialogue_examples:d.mes_example.split(/\s*<START>\s*/u).filter(Boolean)},
   world:b?{worldbook_name:b.name,worldbook_entries:b.entries,token_budget:b.token_budget,scan_depth:b.scan_depth}:{worldbook_name:'',worldbook_entries:[]},
   assets:d.assets,
   metadata:{card_format:'AICC-Chat',char_ui_name:x.passive?.displayName||'',creator:d.creator,notes:d.creator_notes,version:d.character_version,tags:d.tags},
   extensions:d.extensions}}
}
// A foreign consumer cannot enforce RPfFree's role IDs. Never include a
// restricted fact in a generic lorebook. Native packages retain private scopes.
export function worldInfo(b){
 return {...b,entries:Object.fromEntries(b.entries.map((e,i)=>[i,{
   ...e,uid:i,key:e.keys,keysecondary:e.secondary_keys,disable:!e.enabled,order:e.insertion_order,
   position:e.position==='before_char'?0:1,caseSensitive:e.case_sensitive,
   matchWholeWords:e.extensions.match_whole_words,selectiveLogic:e.extensions.selectiveLogic
 }]))}
}
export function toLorebook(b){
 const entries=(b.worldEntries||[]).filter(e=>e.scope==='all'&&!e.actors?.length&&!e.places&&e.disabled===false&&!e.regex).map((e,i)=>({
   id:i,name:e.title||'',comment:e.title||'',content:e.text,constant:!!e.pinned,enabled:e.disabled===false&&!e.regex,
   keys:(e.keywords||'').split(/[,;\n]/).map(s=>s.trim()).filter(Boolean),secondary_keys:(e.secondary||'').split(/[,;\n]/).map(s=>s.trim()).filter(Boolean),
   selective:!!e.selective,case_sensitive:!!e.sensitive,use_regex:false,insertion_order:e.order??e.priority??100,
   priority:e.priority??e.order??100,position:'after_char',extensions:{selectiveLogic:e.logic||0,match_whole_words:!e.partial,rpffree:{passive:e.passive}}
 }))
 const rights=(b.catalog?.originals||[]).map(credits).filter(x=>Object.keys(x).length)
 return {name:b.name,extensions:{rpffree:{passive:passive(b.passive),credits:rights.length?rights:undefined}},scan_depth:b.book?.depth??3,token_budget:b.book?.budget??512,recursive_scanning:false,entries}
}
function chunk(tag,body){
 const data=encode('tEXt'+tag+'\0'+dataUrl(body,'png').split(',')[1])
 const out=new Uint8Array(data.length+8),v=new DataView(out.buffer)
 v.setUint32(0,data.length-4);out.set(data,4);v.setUint32(out.length-4,crc(data))
 return out
}
async function pixels(image){
 check(image,'needPortrait')
 const [prefix,s]=image.split(','),b=bytes(s)
 if(prefix==='data:image/png;base64')return png(b).pixels
 const bmp=await createImageBitmap(new Blob([b],{type:prefix.slice(5,-7)}))
 try{
   const c=document.createElement('canvas')
   c.width=bmp.width;c.height=bmp.height
   c.getContext('2d').drawImage(bmp,0,0)
   const data=await new Promise(resolve=>c.toBlob(resolve,'image/png'))
   check(data&&data.size<=8*MB,'badPicture')
   return png(new Uint8Array(await data.arrayBuffer())).pixels
 }finally{bmp.close()}
}
// ZIP32, stored files only. Names are generated locally, never from untrusted paths.
export function zip(files){
 const parts=[],directory=[]
 let offset=0,size=0
 for(const [path,b] of files){
   check(b.length<=8*MB,'exchangeSize')
   const n=encode(path),l=new Uint8Array(30+n.length),c=new Uint8Array(46+n.length)
   const lv=new DataView(l.buffer),cv=new DataView(c.buffer)
   lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(12,33,true)
   lv.setUint32(14,crc(b),true);lv.setUint32(18,b.length,true);lv.setUint32(22,b.length,true);lv.setUint16(26,n.length,true)
   l.set(n,30);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true)
   c.set(l.subarray(4,30),6);cv.setUint32(42,offset,true);c.set(n,46)
   parts.push(l,b);directory.push(c);size+=c.length;offset+=l.length+b.length
 }
 const end=new Uint8Array(22),v=new DataView(end.buffer)
 v.setUint32(0,0x06054b50,true);v.setUint16(8,files.length,true);v.setUint16(10,files.length,true)
 v.setUint32(12,size,true);v.setUint32(16,offset,true)
 return new Blob([...parts,...directory,end],{type:'application/zip'})
}
export async function portable(card,type){
 const d=card.data,x=d.extensions.rpffree
 if(type==='v2')return new Blob([json(card)],{type:'application/json'})
 d.group_only_greetings=x.groupGreetings||[]
 const v3={spec:'chara_card_v3',spec_version:'3.0',data:d}
 const art=[...(x.artwork||[])]
 if(x.pic&&!art.some(a=>a.portrait))art.unshift({portrait:true,type:'icon',name:'main',original:x.pic})
 delete x.artwork;delete x.pic
 const files=[],chunks=[]
 let total=0
 d.assets=art.map((a,i)=>{
   const [header,data]=a.original.split(','),b=bytes(data),ext=header.slice(11,-7)
   check((total+=b.length)<=16*MB,'exchangeSize')
   const kind=a.portrait?'icon':a.type==='icon'?'image':/^[a-zA-Z0-9_-]{1,32}$/.test(a.type)?a.type:'image'
   const path='assets/'+kind+'/images/'+(a.portrait?'main':String(i))+'.'+ext
   let uri
   if(type==='png'&&a.portrait)uri='ccdefault:'
   else if(type==='png'){uri='__asset:'+path;chunks.push(chunk('chara-ext-asset_:'+path,b))}
   else if(type==='charx'){uri='embeded://'+path;files.push([path,b])}
   else uri=a.original
   return {type:kind,name:a.portrait?'main':a.name||kind,ext:type==='png'&&a.portrait?'png':ext,uri,extensions:a.credits}
 })
 if(type==='aicc')return new Blob([json(toAicc(d))],{type:'application/json'})
 if(type==='charx')return zip([['card.json',json(v3)],...files])
 if(type==='png'){
   const parts=await pixels(art.find(a=>a.portrait)?.original)
   const end=parts.pop()
   const blob=new Blob([...parts,...chunks,chunk('ccv3',json(v3)),end],{type:'image/png'})
   check(blob.size<=8*MB,'exchangeSize')
   return blob
 }
 return new Blob([json(v3)],{type:'application/json'})
}
