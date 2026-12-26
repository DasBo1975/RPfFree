import {newId} from './ids.js'
import {check,decode,bytes,MB,artwork,dataUrl,png,archive} from './media.js'
import {axes,catalog,fromCard,credits} from './catalog.js'
import {fromAicc,strings,passive,voice} from './formats.js'
import {activation,bookSettings} from './lore.js'

const format='rpffree.library'
const people='age description appearance personality speech behavior strengths weaknesses interests likes dislikes background relations notes examples values boundaries approach development'
const schema={people,players:people,worlds:'world lore',groups:''}
const refs={playerId:'players',playerCharacterId:'people',worldId:'worlds'}
const norm=s=>s.trim().normalize('NFKC').toLowerCase()
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
function str(x,max=65536){
 check(typeof x==='string'&&x.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]/u.test(x))
 return x
}
function title(x){
 const name=str(x,80).trim()
 check(name&&!/[\r\n]/u.test(name))
 return name
}
const flag=(x,f=false)=>{check(x===undefined||typeof x==='boolean');return x??f}
const list=(x,n=128)=>{check(Array.isArray(x)&&x.length<=n);return x}
const key=x=>{check(typeof x==='string'&&/^[a-z0-9-]{1,80}$/iu.test(x),'badLink');return x}
const links=x=>[...new Set(list(x).map(key))]
function fields(raw,names){
 check(object(raw))
 const d={}
 for(const k of names.split(' '))if(k&&raw[k]!==undefined)d[k]=str(raw[k])
 return d
}
function inline(s){
 check(typeof s==='string'&&s.length<=11*MB&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(s),'badPicture')
 return s
}
// Whitelist at every nesting level. Never spread a library record or import
// executable/administrative fields. Archived instructions are inert metadata.
// Optional portable subset. No routing, paths, URLs or account data.
function portableVoice(v){
 const voice=typeof v?.voice==='string'&&/^[\p{L}\d _-]{1,96}$/u.test(v.voice)?v.voice:''
 return {voice,auto:v?.auto===true,rate:Number.isFinite(v?.rate)&&v.rate>=.5&&v.rate<=2?v.rate:1,
   effects:['laugh','sigh','breath'].filter(k=>Array.isArray(v?.effects)&&v.effects.includes(k))}
}
function project(kind,o,exporting=false,withVoice=false){
 check(Object.hasOwn(schema,kind)&&object(o)&&!o.temp&&!o.messages)
 const d={name:title(o.name),...fields(o,schema[kind])}
 if(o.catalog)d.catalog=catalog(o.catalog)
 if(kind!=='groups'){
   if(o.bookIds)d.bookIds=links(o.bookIds)
   if(o.passive)d.passive=passive(o.passive)
 }
 if(o.artwork&&kind!=='groups')d.artwork=list(o.artwork,24).map(art)
 if(kind!=='groups'&&o.pic&&!(exporting&&d.artwork?.some(a=>a.portrait)))d.pic=inline(o.pic)
 if(kind==='worlds'){
   if(o.book)d.book=bookSettings(o.book)
   if(o.worldPic)d.worldPic=inline(o.worldPic)
   if(o.constantLore!==undefined)d.constantLore=flag(o.constantLore)
   if(o.worldEntries)d.worldEntries=list(o.worldEntries,500).map(e=>{
     check(object(e)&&['selected','all'].includes(e.scope)&&typeof e.disabled==='boolean')
     return {...fields(e,'category title places keywords'),text:str(e.text),scope:e.scope,
       known:links(e.known),actors:links(e.actors),pinned:flag(e.pinned),disabled:e.disabled,...activation(e),
       ...(e.passive?{passive:passive(e.passive)}:{})}
   })
 }else if(kind==='groups'){
   if(o.narratorPic)d.narratorPic=inline(o.narratorPic)
   d.members=links(o.members)
   for(const k of Object.keys(refs))if(o[k])d[k]=key(o[k])
 }else{
   if(o.scenario)d.scenario=str(o.scenario)
   if(o.voice)d.voice=voice(o.voice)
   if(kind==='people'&&object(o.dubbing)&&(!exporting||withVoice))d.dubbing=portableVoice(o.dubbing)
   for(const k of ['greetings','groupGreetings'])if(o[k])d[k]=strings(o[k]).map(x=>str(x))
   if(o.noAgency!==undefined)d.noAgency=flag(o.noAgency)
   if(o.forms)d.forms=list(o.forms).map(f=>({...fields(f,'link call form'),to:key(f.to)}))
   if(o.motives)d.motives=list(o.motives).map(m=>{
     check(object(m)&&['active','activeWish','stronger','fading','fulfilled','abandoned'].includes(m.status??'activeWish'))
     return {text:str(m.text),effect:str(m.effect??''),targets:links(m.targets),secret:flag(m.secret,true),
       allow:flag(m.allow),status:m.status??'activeWish'}
   })
 }
 const rules=exporting&&(kind==='groups'?o.narratorRules:o.rules)||o.archivedRules
 if(rules&&kind!=='worlds')d.archivedRules=str(rules)
 return d
}
function rewire(kind,d,find){
 const person=id=>id==='player'?'player':find('people',id)
 if(d.bookIds)d.bookIds=d.bookIds.map(id=>find('worlds',id)).filter(Boolean)
 if(kind==='groups'){
   d.members=d.members.map(id=>find('people',id)).filter(Boolean)
   for(const [k,type] of Object.entries(refs))if(d[k]){
     const id=find(type,d[k])
     if(id)d[k]=id
     else delete d[k]
   }
 }
 if(d.forms)d.forms=d.forms.map(f=>({...f,to:person(f.to)})).filter(f=>f.to)
 if(d.motives)d.motives=d.motives.map(m=>({...m,targets:m.targets.map(person)})).filter(m=>m.targets.every(Boolean))
 if(d.worldEntries)d.worldEntries=d.worldEntries.map(e=>({...e,actors:e.actors.map(person),known:e.known.map(id=>id==='narrator'?id:person(id))}))
   .filter(e=>e.actors.every(Boolean)&&e.known.every(Boolean))
 return d
}
export function bundle(db,kind,id,linked=true,withVoice=false){
 const items=[],index=new Map(),missing=new Set()
 function include(k,r){
   const code=k+':'+r
   if(index.has(code))return index.get(code)
   if(!linked&&items.length){missing.add(code);return}
   check(Object.hasOwn(schema,k))
   const raw=db[k].find(o=>o.id===r)
   if(!raw){missing.add(code);return}
   check(items.length<80,'exchangeSize')
   const item=project(k,raw,true,withVoice),ref='r'+(items.length+1)
   index.set(code,ref)
   items.push({kind:k,ref,item})
   rewire(k,item,include)
   return ref
 }
 check(include(kind,id),'badLink')
 check(items.reduce((n,r)=>n+Number(!!r.item.pic)+Number(!!r.item.worldPic)+Number(!!r.item.narratorPic)+(r.item.artwork?.length||0),0)<=40,'exchangeSize')
 const data={format,version:1,items}
 check(new Blob([JSON.stringify(data)]).size<=24*MB,'exchangeSize')
 return {data,missing:missing.size}
}
export function copies(rows,db,uid=()=>newId()){
 list(rows,80)
 check(rows.length,'badLink')
 const ids=new Map(),taken=new Map()
 for(const {ref,kind} of rows){
   check(Object.hasOwn(schema,kind)&&!['player','narrator'].includes(ref)&&!ids.has(key(ref)),'badLink')
   ids.set(ref,{kind,id:uid()})
   if(!taken.has(kind))taken.set(kind,new Set(db[kind].map(o=>norm(o.name))))
 }
 function link(kind,ref){
   const match=ids.get(ref)
   check(match?.kind===kind,'badLink')
   return match.id
 }
 return rows.map(({kind,ref,item})=>{
   const d=rewire(kind,project(kind,item),link)
   for(const e of d.worldEntries||[])e.id=uid()
   d.id=link(kind,ref)
   const names=taken.get(kind),base=d.name
   for(let i=2;names.has(norm(d.name));i++)d.name=base.slice(0,70)+' ('+i+')'
   names.add(norm(d.name))
   return {kind,item:d}
 })
}
function book(raw,name){
 const entries=raw.entries
 check(Array.isArray(entries)||object(entries))
 const settings=bookSettings({depth:raw.scan_depth,budget:raw.token_budget})
 const rights=raw.extensions?.rpffree?.credits
 const info=rights?catalog({originals:list(rights,8).map(credits)}):fromCard(raw)
 return {name:title(raw.name||name),book:settings,catalog:info,passive:passive(raw.extensions?.rpffree?.passive||raw.extensions),worldEntries:list(Object.values(entries),500).map(e=>{
   const keywords=list(e.keys??e.key??[]).map(x=>str(x,160)).join(', ')
   const secondary=list(e.secondary_keys??e.keysecondary??[]).map(x=>str(x,160)).join(', ')
   const x=e.extensions||{}
   // Foreign triggers/permissions cannot be mapped faithfully. Start locked.
   return {title:str(e.name||e.comment||keywords.slice(0,80)),text:str(e.content),category:'general',
     keywords,scope:'selected',known:[],actors:[],disabled:true,pinned:e.constant===true,passive:passive(x.rpffree?.passive||x),
     ...activation({strictKeys:true,selective:!!e.selective&&!!secondary,secondary,logic:x.selectiveLogic??e.selectiveLogic??0,
       priority:e.priority??e.insertion_order??e.order??100,order:e.insertion_order??e.order??100,
       partial:(x.match_whole_words??e.matchWholeWords)!==true,sensitive:(e.case_sensitive??e.caseSensitive)===true,
       regex:e.use_regex===true,originalEnabled:e.enabled!==false&&!e.disable})}
 })}
}
function parse(text){
 return JSON.parse(text,(k,v)=>{
   check(!['__proto__','prototype','constructor'].includes(k))
   return v
 })
}
function art(a){
 check(object(a))
 return {name:str(a.name??'',160),type:str(a.type??'image',64),portrait:flag(a.portrait),credits:credits(a.credits),original:inline(a.original)}
}
async function unpack(file){
 check(!file.size||file.size<=24*MB,'exchangeSize')
 if(!file.arrayBuffer)return {raw:parse(await file.text())}
 const b=new Uint8Array(await file.arrayBuffer())
 check(b.length&&b.length<=24*MB,'exchangeSize')
 if(b[0]===137){
   const chunks=png(b),tag=['aicc','aicc_card','ccv3','chara'].find(k=>chunks.has(k))
   check(chunks.has(tag),'badPicture')
   const encoded=decode(chunks.get(tag))
   const raw=parse(encoded.trimStart().startsWith('{')?encoded:decode(bytes(encoded)))
   if(tag==='ccv3')check(raw?.spec==='chara_card_v3')
   return {raw,outer:b,chunks,container:'PNG'}
 }
 if(b[0]===80&&b[1]===75){
   const files=await archive(b)
   if(files.has('manifest.json')){
     const manifest=parse(decode(await files.get('manifest.json')()))
     if(manifest.aicc_bundle===1)return {manifest,files,container:'AICC'}
   }
   check(files.has('card.json'),'badArchive')
   const raw=parse(decode(await files.get('card.json')()))
   check(raw?.spec==='chara_card_v3','badArchive')
   return {raw,files,container:'CHARX'}
 }
 return {raw:parse(decode(b)),container:'JSON'}
}
async function assets(d,source,notes){
 const {files,outer,chunks}=source
 const all=[],skip=a=>{notes.push('skippedAssets');source.skipped?.push(String(a?.name||a?.type||'…').slice(0,100))}
 let used=0
 const add=(b,type,asset,portrait)=>{
   check((used+=b.length)<=16*MB&&all.length<24,'exchangeSize')
   all.push(art({name:asset.name||asset.type,type:asset.type,credits:{...credits(asset.extensions),...credits(asset)},
     portrait,original:dataUrl(b,type)}))
 }
 const declared=list(d.assets??[])
 if(outer)add(outer,'png',declared.find(a=>a?.uri==='ccdefault:'&&a.type==='icon')||{type:'icon'},true)
 for(const a of declared){
   if(!object(a)||typeof a.uri!=='string'){skip(a);continue}
   if(a.uri==='ccdefault:'&&outer&&a.type==='icon')continue
   const uri=a.uri,ref=uri.startsWith('embeded://')?uri.slice(10):uri.startsWith('__asset:')?uri.slice(8):''
   let image,type
   if(/^data:image\/(jpeg|png|webp);base64,/.test(uri)){
     const [header,data]=inline(uri).split(',')
     image=bytes(data);type=header.slice(11,-7)
   }else if(ref){
     type=(a.ext||ref.split('.').at(-1)).toLowerCase()
     if(type==='jpg')type='jpeg'
     if(!['jpeg','webp','png'].includes(type)){skip(a);continue}
     if(files?.has(ref))image=await files.get(ref)()
     else if(chunks?.assets.has(ref))image=bytes(decode(chunks.assets.get(ref)))
   }
   if(!image){skip(a);continue}
   add(image,type,a,a.type==='icon'&&!all.some(x=>x.portrait))
 }
 if(!source.manifest&&files?.size>1+all.length||chunks?.assets.size>all.length-1)skip()
 return all
}
async function collection(source,kind){
 const {files,manifest}=source,rows=[],notes=[],ignored=[],skipped=[]
 const names=new Set()
 const read=async path=>{
   check(files.has(path),'badArchive')
   const data=await files.get(path)(),hash=manifest.integrity?.files?.[path]
   if(hash){
     check(crypto.subtle,'integrityHTTPS')
     const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',data))
     check([...digest].map(n=>n.toString(16).padStart(2,'0')).join('')===hash,'badArchive')
   }
   return parse(decode(data))
 }
 const cards=list(manifest.cards,24)
 check(cards.length&&['card','collection'].includes(manifest.kind)&&(manifest.kind==='collection'||cards.length===1),'badArchive')
 let pictures=0
 for(const {slug} of cards){
   check(/^[a-z0-9-]{1,60}$/.test(slug)&&!names.has(slug),'badArchive')
   names.add(slug)
   const raw=await read('cards/'+slug+'/aicc.json')
   check(raw.spec==='aicc_card','badArchive')
   const images=[]
   for(const path of files.keys()){
     if(!path.startsWith('assets/')||path.endsWith('/'))continue
     const [,type,media,...parts]=path.split('/')
     if(manifest.kind==='collection'&&parts.shift()!==slug)continue
     if(media!=='images'){skipped.push(type);notes.push('skippedAssets');continue}
     check(++pictures<=40,'exchangeSize')
     const name=parts.join('/').replace(/\.[^.]+$/,'')
     images.push({uri:'embeded://'+path,type:type==='icon'&&name!=='main'?'image':type,name})
   }
   raw.data.assets=images
   const r=await prepare(null,kind,{...source,raw})
   const offset=rows.length
   for(const row of r.rows){
     if(row.item.bookIds)row.item.bookIds=row.item.bookIds.map(v=>'r'+(Number(v.slice(1))+offset))
     rows.push({...row,ref:'r'+(rows.length+1)})
   }
   notes.push(...r.notes);ignored.push(...r.ignored);skipped.push(...r.skipped)
 }
 const shared=[]
 for(const info of list(manifest.lorebooks||[],24)){
   const slug=typeof info==='string'?info:info.slug
   check(/^[a-z0-9-]{1,60}$/.test(slug),'badArchive')
   const b=await read('lorebooks/'+slug+'.json')
   rows.push({kind:'worlds',ref:'r'+(rows.length+1),item:book(b.data||b,slug)})
   shared.push(rows.at(-1).ref);notes.push('lockedLore')
 }
 if(shared.length)for(const r of rows)if(r.kind===kind)r.item.bookIds=[...(r.item.bookIds||[]),...shared]
 const members=rows.filter(r=>r.kind==='people').map(r=>r.ref)
 if(members.length>1)rows.push({kind:'groups',ref:'r'+(rows.length+1),item:{name:title(manifest.name||'AICC'),members}})
 return {rows,notes:[...new Set(notes)],ignored:[...new Set(ignored)],skipped,label:'AICC · '+cards.length}
}
async function prepare(file,kind,source){
 source??=await unpack(file)
 const {raw,container='JSON'}=source
 if(source.manifest&&!raw)return collection(source,kind==='groups'?'people':kind)
 source.skipped=[]
 check(object(raw)&&!raw.messages&&!raw.temp&&!raw.stories&&!raw.profiles)
 const notes=[],ignored=new Set()
 let rows=[],label=container
 const add=(k,item)=>rows.push({kind:k,item,ref:'r'+(rows.length+1)})
 if(raw.format!==undefined){
   check(raw.format===format&&raw.version===1&&container==='JSON','exchangeVersion')
   label='RPfFree · 1'
   rows=list(raw.items,80).map(r=>{
     check(object(r))
     const item=project(r.kind,r.item)
     for(const k of Object.keys(r.item))if(!Object.hasOwn(item,k))ignored.add(k)
     return {ref:key(r.ref),kind:r.kind,item}
   })
   notes.push('onlyKnown')
 }else if(raw.spec==='lorebook_v3'){
   add('worlds',book(raw.data,file.name||'Lorebook'));notes.push('lockedLore')
 }else if(raw.entries&&!raw.spec){
   add('worlds',book(raw,file.name||'Lorebook'));notes.push('lockedLore')
 }else if(kind==='worlds'&&!raw.spec&&(raw.world!==undefined||raw.lore!==undefined||raw.worldEntries)){
   const item=project(kind,raw)
   item.catalog??=fromCard(raw)
   for(const e of item.worldEntries||[])if(e.known.length||e.actors.length){e.known=[];e.actors=[];e.scope='selected';e.disabled=true;notes.push('lockedLore')}
   add(kind,item)
   notes.push('onlyKnown')
 }else{
   check(kind==='people'||kind==='players','cardSection')
   const aicc=raw.spec==='aicc_card'
   const v=raw.spec===undefined?1:raw.spec==='chara_card_v2'?2:raw.spec==='chara_card_v3'?3:aicc?4:0
   check(v&&(aicc||v===1||raw.spec_version===v+'.0'),'exchangeVersion')
   const d=aicc?fromAicc(raw):v===1?raw:raw.data
   check(object(d)&&['description','personality','scenario','mes_example','first_mes','appearance','speech','age','background','relations','notes'].some(k=>typeof d[k]==='string'))
   label+=' · '+(aicc?'AICC 1.0':v===1&&!Object.hasOwn(d,'first_mes')?'Legacy':'Character Card V'+v)
   if(v>1)for(const k of ['description','personality','scenario','mes_example','first_mes'])str(d[k])
   const extra=d.extensions?.rpffree
   const item={...fields(v===1?d:object(extra)?extra:{},people),...fields(d,'description personality'),name:title(d.name)}
   Object.assign(item,fields(d,'speech behavior appearance background'))
   if(object(extra?.dubbing))item.dubbing=portableVoice(extra.dubbing)
   if(d.voice||extra?.voice)item.voice=voice(d.voice||extra.voice)
   if(d.scenario)item.scenario=str(d.scenario)
   const greetings=strings([d.first_mes||'',...strings(d.alternate_greetings??[])]).filter(Boolean)
   if(greetings.length)item.greetings=greetings
   const group=strings(d.group_only_greetings??extra?.groupGreetings??[])
   if(group.length)item.groupGreetings=group
   const meta=passive({...extra?.passive,...(aicc&&raw.data.metadata?.char_ui_name?{displayName:raw.data.metadata.char_ui_name}:{}),
     ...(passive(d.extensions)?{foreign:passive(d.extensions)}:{}),...(d.nickname?{nickname:d.nickname}:{})})
   if(meta)item.passive=meta
   if(d.mes_example)item.examples=str(d.mes_example)
   item.catalog=extra?.catalog?catalog(extra.catalog):fromCard(d,d.extensions,raw===d?null:raw)
   if(extra?.catalog){
     const current=exportCard(item,'people').data
     const imported=fromCard(d,d.extensions,raw===d?null:raw)
     for(const row of imported.originals){
       if(item.catalog.originals.some(o=>JSON.stringify(o)===JSON.stringify(row)))continue
       const changes=Object.fromEntries(Object.entries(row).filter(([k,v])=>JSON.stringify(current[k])!==JSON.stringify(v)))
       if(Object.keys(changes).length&&!item.catalog.originals.some(o=>JSON.stringify(o)===JSON.stringify(changes)))item.catalog.originals.push(changes)
     }
     check(item.catalog.originals.length<=8,'exchangeSize')
   }
   item.artwork=await assets(d,source,notes)
   if(extra?.artwork)item.artwork.push(...list(extra.artwork,24).map(art))
   const image=extra?.pic||d.pic
   if(!item.artwork.some(a=>a.portrait)&&image){
     if(typeof image==='string'&&image.startsWith('data:image/'))item.artwork.push(art({original:image,type:'icon',portrait:true}))
     else notes.push('noRemote')
   }
   add(kind,item)
   const books=[...(d.character_book?[d.character_book]:[]),...list(extra?.additionalBooks||[],20)]
   for(const b of books){
     add('worlds',book(b,item.name.slice(0,65)+' · Lorebook'))
     ;(item.bookIds??=[]).push(rows.at(-1).ref)
     notes.push('lockedLore')
   }
   const used=new Set(['name','description','personality','scenario','mes_example','character_book','tags','categories','creator','creator_notes','license','copyright','assets',...(v===1?people.split(' '):[])])
   for(const k of 'appearance speech behavior voice background first_mes alternate_greetings group_only_greetings character_version'.split(' '))used.add(k)
   for(const [k,x] of Object.entries(d))if(!used.has(k)&&x!==''&&x!=null&&(!Array.isArray(x)||x.length))ignored.add(k)
   notes.push('noRemote')
 }
 check(rows.length)
 let images=0
 for(const {item} of rows){
   if(item.archivedRules)notes.push('rulesArchive')
   let primary=false
   for(const a of item.artwork||[]){
     check(++images<=40,'exchangeSize')
     const [mime,s]=a.original.split(',')
     const {preview,asset}=await artwork(bytes(s),mime.slice(11,-7),a)
     Object.assign(a,asset)
     if(a.portrait){
       check(!primary,'badPicture')
       primary=true
       item.pic=preview
     }
   }
   for(const k of ['pic','worldPic','narratorPic'])if(item[k]&&!(primary&&k==='pic')){
     check(++images<=40,'exchangeSize')
     const [mime,s]=inline(item[k]).split(',')
     const {preview,asset}=await artwork(bytes(s),mime.slice(11,-7),{type:k==='pic'?'icon':'background',name:'',portrait:k==='pic'})
     if(k==='pic')(item.artwork??=[]).push(asset)
     item[k]=k==='pic'?preview:asset.original
   }
 }
 return {rows,label,notes:[...new Set(notes)],ignored:[...ignored].slice(0,30),skipped:source.skipped}
}
export async function inspectFile(file,kind){
 try{return await prepare(file,kind)}
 catch(e){
   if(['badArchive','badPicture','exchangeVersion','cardSection','badLink','exchangeSize','badExchange'].includes(e.message))throw e
   throw Error('badExchange')
 }
}
export function exportCard(item,kind,withVoice=false){
 const d=project(kind,item,true,withVoice)
 // Template memory and past experiences have no public card field.
 delete d.notes
 delete d.development
 if(kind!=='people')return d
 return {spec:'chara_card_v2',spec_version:'2.0',data:{name:d.name,description:d.description||'',
   personality:d.personality||'',scenario:d.scenario||'',first_mes:d.greetings?.[0]||'',mes_example:d.examples||'',
   creator_notes:d.catalog?.originals.find(o=>typeof o.creator_notes==='string')?.creator_notes||'',system_prompt:'',post_history_instructions:'',alternate_greetings:d.greetings?.slice(1)||[],
   tags:[...new Set([...(d.catalog?.originals.flatMap(o=>Array.isArray(o.tags)?o.tags:[])||[]),...(d.catalog?.custom||[]),...axes.flatMap(a=>d.catalog?.[a]||[])])],
   creator:d.catalog?.originals.find(o=>typeof o.creator==='string')?.creator||'',character_version:d.catalog?.originals.find(o=>typeof o.character_version==='string')?.character_version||'',
   extensions:{rpffree:{...fields(d,people),passive:d.passive,voice:d.voice,...(d.dubbing?{dubbing:d.dubbing}:{}),groupGreetings:d.groupGreetings,catalog:d.catalog,artwork:d.artwork,...(d.pic&&!d.artwork?.some(a=>a.portrait)?{pic:d.pic}:{})}}}}
}
export async function portrait(file){
  if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('PNG / JPEG / WebP')
  const bmp=await createImageBitmap(file),c=document.createElement('canvas'),s=Math.min(1,768/Math.max(bmp.width,bmp.height))
  c.width=bmp.width*s;c.height=bmp.height*s
  c.getContext('2d').drawImage(bmp,0,0,c.width,c.height)
  bmp.close()
  return c.toDataURL('image/webp',.88)
}
