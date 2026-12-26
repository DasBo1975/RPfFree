// Separate provenance, editable classification and optional story cues.
// Only recognised axes can be offered to the existing direction editor.
import {check} from './media.js'
const words={"era":[["Present day","Past","Future","Middle Ages","Antiquity","Time travel"],["Gegenwart","Vergangenheit","Zukunft","Mittelalter","Antike","Zeitreise"]],"genre":[["Crime","Adventure","Western","Fantasy","Science fiction","Mystery","Thriller","Horror","Drama","Comedy"],["Krimi","Abenteuer","Western","Fantasy","Science-Fiction","Mystery","Thriller","Horror","Drama","Komödie"]],"themes":[["Family","Friendship","Romance","Eroticism between adults","Sport/Hobby","Work","Travel","Politics","War","Survival"],["Familie","Freundschaft","Romantik","Erotik zwischen Erwachsenen","Sport/Hobby","Beruf","Reisen","Politik","Krieg","Überleben"]],"mood":[["Realistic","Humorous","Emotional","Dark","Suspenseful","Relaxed","Mysterious","Dramatic"],["Realistisch","Humorvoll","Emotional","Düster","Spannend","Entspannt","Geheimnisvoll","Dramatisch"]]}
export const axes=Object.keys(words)
const aliases=new Map([['adventure/rpg','Adventure'],['sci-fi','Science fiction'],['sci fi','Science fiction'],['romantic','Romance'],['comedy','Comedy']])
const fold=x=>x.normalize('NFKC').toLowerCase().trim()
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x)
function text(x,n=256){
 check(typeof x==='string'&&x.length<=n&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]/u.test(x))
 return x
}
const strings=x=>{
 check(Array.isArray(x)&&x.length<=256)
 return x.map(w=>text(w))
}
const tags=['tags','categories','category','genre','genres','keywords','rating','classification','content_rating','nsfw','sfw','directions','play_styles']
const rights=['creator','author','copyright','license','licence','attribution','creator_notes','source','character_version','credit','rights','artist','original_author']
export function credits(raw){
 const out={}
 for(const k of rights){
   const v=raw?.[k]
   if(typeof v==='string')out[k]=text(v,65536)
   if(Array.isArray(v))out[k]=strings(v)
 }
 return out
}
function original(d){
 const out=credits(d)
 for(const k of tags){
   const x=d?.[k]
   if(x==null)continue
   if(typeof x==='boolean')out[k]=x
   else if(typeof x==='string')out[k]=text(x)
   else if(Array.isArray(x))out[k]=strings(x)
 }
 return out
}
export function catalog(raw){
 check(plain(raw))
 const rating=raw.rating??'unrated'
 check(['sfw','nsfw','unrated'].includes(rating))
 const out={rating,custom:strings(raw.custom??[]),originals:[]}
 if(raw.originals){
   check(Array.isArray(raw.originals)&&raw.originals.length<=8)
   out.originals=raw.originals.map(original)
 }
 for(const a of axes)out[a]=strings(raw[a]??[])
 return out
}
export function originalTerms(meta){
 return (meta?.originals||[]).flatMap(d=>tags.flatMap(k=>typeof d[k]==='string'?[d[k]]:Array.isArray(d[k])?d[k]:[]))
}
export function fromCard(...sources){
 const originals=sources.filter(plain).map(original).filter(d=>Object.keys(d).length)
 const result=catalog({originals})
 const ratings=new Set()
 for(const d of originals){
   if(typeof d.nsfw==='boolean')ratings.add(d.nsfw?'nsfw':'sfw')
   if(typeof d.sfw==='boolean')ratings.add(d.sfw?'sfw':'nsfw')
 }
 for(const value of originalTerms(result)){
   const word=fold(value)
   if(['sfw','nsfw'].includes(word)){ratings.add(word);continue}
   for(const axis of axes){
     const n=words[axis][0].findIndex((en,i)=>[fold(en),fold(words[axis][1][i])].includes(fold(aliases.get(word)||word)))
     if(n>=0&&!result[axis].includes(words[axis][0][n]))result[axis].push(words[axis][0][n])
   }
 }
 result.rating=ratings.size===1?[...ratings][0]:'unrated'
 return result
}
function localized(a,v,t){
 const index=words[a][0].indexOf(v)
 return index<0?v:t('dir_'+a+'List').split('|')[index]||v
}
export function keywords(meta,t){
 return [...new Set([...originalTerms(meta),...meta.custom,...axes.flatMap(a=>meta[a].flatMap(v=>{
   const n=words[a][0].indexOf(v)
   return n<0?[v]:[v,words[a][1][n],localized(a,v,t)]
 }))])]
}
export function suggestions(items,t){
 const out={}
 for(const a of axes){
   const terms=items.flatMap(o=>o?.catalog?.[a]||[]).filter(v=>words[a][0].includes(v))
   if(terms.length)out[a]=[...new Set(terms.map(v=>localized(a,v,t)))]
 }
 return out
}
export function libraryTools({t,esc,select}){
 const options=['unrated','sfw','nsfw']
 function editor(o){
   const c=catalog(o.catalog||{})
   return '<details class="catalog"><summary>'+t('classify')+'</summary><small>'+t('metadataOnly')+'</small>'+
    select('localRating',c.rating,options,'rating')+axes.map(a=>'<fieldset><legend>'+t('dir_'+a)+'</legend><div class="dirTags">'+
     [...new Set([...words[a][0],...c[a]])].map(v=>'<label class="check"><input type="checkbox" name="axis_'+a+'" value="'+esc(v)+'" '+(c[a].includes(v)?'checked':'')+'>'+esc(localized(a,v,t))+'</label>').join('')+'</div></fieldset>').join('')+
    '<label>'+t('customTags')+'<textarea name="customTags">'+esc(c.custom.join('\n'))+'</textarea></label>'+
    (c.originals.length?'<details><summary>'+t('rawTags')+'</summary><pre class="exchangeText">'+esc(JSON.stringify(c.originals,null,2))+'</pre></details>':'')+'</details>'
 }
 function read(o,d,f){
   const value={originals:o.catalog?.originals,rating:d.localRating,custom:[...new Set(d.customTags.split(/[\n,;]+/u).map(v=>v.trim()).filter(Boolean))]}
   for(const a of axes){value[a]=f.getAll('axis_'+a);delete d['axis_'+a]}
   delete d.customTags;delete d.localRating
   d.catalog=catalog(value)
 }
 function filters(items){
   const tags=[...new Set(items.flatMap(o=>o.catalog?keywords(o.catalog,t):[]))].sort((a,b)=>a.localeCompare(b))
   return '<details class="libraryFilters"><summary>'+t('filters35')+'</summary><div class="grid">'+
    select('libRating','',[['',t('all35')],...options],'rating')+
    select('libTag','',[['',t('all35')],...tags.map(v=>[v,v])],'tag35')+'</div></details>'
 }
 function filter(root,items){
   const find=k=>root.querySelector('[name="'+k+'"]')?.value
   const rating=find('libRating'),tag=find('libTag'),q=fold(root.querySelector('#search').value).split(/\s+/u)
   root.querySelectorAll('.card').forEach((el,i)=>{
     const o=items[i],c=o?.catalog,keys=c?keywords(c,t):[]
     const hay=fold([o?.name,...keys].join(' '))
     el.hidden=!!(rating&&rating!==(c?.rating||'unrated')||tag&&!keys.includes(tag)||q.some(x=>!hay.includes(x)))
   })
 }
 return {editor,read,filter,filters}
}
