import {newId} from './ids.js'
import {check} from './media.js'

const bounded=(value,defaultValue,max=32768)=>{
 if(value==null||value==='')return defaultValue
 check(typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<=max)
 return value
}
export function bookSettings(raw={}){
 return {depth:bounded(raw.depth,3,100),budget:bounded(raw.budget,512)}
}
export function activation(e){
 const extra={}
 if(e.secondary!=null){check(typeof e.secondary==='string'&&e.secondary.length<=65536);extra.secondary=e.secondary}
 for(const k of ['strictKeys','selective','sensitive','partial','regex','originalEnabled']){
   if(e[k]!=null){check(typeof e[k]==='boolean');extra[k]=e[k]}
 }
 if(e.logic!=null)extra.logic=bounded(e.logic,0,3)
 for(const k of ['priority','order'])if(e[k]!=null)extra[k]=bounded(e[k],0,1000000)
 return extra
}
export function roleText(s,who,user){
 return s.replace(/\{\{\s*(user|char)\s*\}\}/giu,(_,k)=>k.toLowerCase()==='user'?user:who)
}
export function bindCard(c,user){
 for(const k of 'description appearance personality speech behavior background examples relations likes dislikes strengths weaknesses interests'.split(' ')){
   if(c[k])c[k]=roleText(c[k],c.name,user)
 }
 for(const m of c.motives||[])for(const k of ['text','effect'])if(m[k])m[k]=roleText(m[k],c.name,user)
}
// Only the selected scene and the single chosen message enter history.
export function openings(cast,player){
 const scenes=[],lines=[]
 for(const c of cast){
   const put=(a,text,key)=>{if(text?.trim())a.push({key:c.id+'-'+key,id:c.id,name:c.name,text:roleText(text,c.name,player.name)})}
   put(scenes,c.scenario,'scene')
   c.greetings?.forEach((v,i)=>put(lines,v,'g'+i))
   if(cast.length>1)c.groupGreetings?.forEach((v,i)=>put(lines,v,'team'+i))
 }
 return {scenes,lines}
}
export function matchKeys(e,history,depth){
 const fold=s=>{
   const value=s.normalize('NFC').replace(/\s+/gu,' ').trim()
   return e.sensitive?value:value.toLowerCase()
 }
 const recent=depth?history.slice(-depth).map(m=>fold(m.text||'')):[]
 const split=s=>(s||'').split(/[,;\n]/u).map(fold).filter(Boolean)
 const match=word=>recent.some(text=>e.partial?text.includes(word):
   (' '+text.replace(/[^\p{L}\d]+/gu,' ')+' ').includes(' '+word.replace(/[^\p{L}\d]+/gu,' ').trim()+' '))
 if(e.regex||!split(e.keywords).some(w=>/[\p{L}\d]/u.test(w)&&match(w)))return false
 if(!e.selective)return true
 const second=split(e.secondary)
 if(!second.length)return false
 return [()=>second.some(match),()=>!second.every(match),()=>!second.some(match),()=>second.every(match)][e.logic||0]()
}
// Mount snapshots, never follow live library records during inference.
export function mountBooks(s,worlds,links,copy,uid=()=>newId()){
 const entries=s.worldEntries??=[]
 const owners=new Map()
 for(const [id,owner] of links)if(owner){
   if(!owners.has(id))owners.set(id,new Set())
   owners.get(id).add(owner)
 }
 const books=new Map(worlds.map(b=>[b.id,b]))
 const seen=new Set([s.baseBookId,...entries.map(e=>e.origin?.id)]),ids=new Set(entries.map(e=>e.id))
 const attach=(id,owner)=>{
   if(seen.has(id))return
   seen.add(id)
   const b=books.get(id)
   check(b,'badLink')
   const settings=bookSettings(b.book)
   for(const e of copy(b)){
     delete e.passive
     check(entries.length<1500,'exchangeSize')
     if(ids.has(e.id))e.id=uid()
     ids.add(e.id)
     e.origin={id,name:b.name,...settings}
     const who=owners.get(id)?.size>1?'{{char}}':owner||'{{char}}'
     for(const k of ['text','keywords','secondary'])if(e[k])e[k]=roleText(e[k],who,s.player.name)
     entries.push(e)
   }
   for(const child of b.bookIds||[])attach(child,owner)
 }
 for(const [id,owner] of links)attach(id,owner)
 if(!entries.length)delete s.worldEntries
}
export function fitBooks(rows,skip){
 const used=new Map(),seen=new Set(),out=[]
 for(const {row,e} of rows.sort((a,b)=>(b.e.priority??b.e.order??0)-(a.e.priority??a.e.order??0)||b.row.rank-a.row.rank)){
   const key=row.text.trim().replace(/\s+/gu,' ')
   if(e.origin){
     const n=(used.get(e.origin.id)||0)+Math.ceil((row.text.length+3)/3)
     if(n>e.origin.budget){skip(e,'space');continue}
     if(seen.has(key)){skip(e,'duplicate');continue}
     used.set(e.origin.id,n)
   }
   seen.add(key)
   out.push(row)
 }
 return out
}
