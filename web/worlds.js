import {newId} from './ids.js'
import {placeName} from './places.js'
import {activation,matchKeys,fitBooks,roleText} from './lore.js'

// World templates and story copies have the same schema. Category is editorial,
// never a permission. Missing or unrecognised audience IDs fail closed.
const clean=x=>typeof x==='string'?x.trim():''
const norm=x=>clean(x).normalize('NFC').toLowerCase().replace(/[^\p{L}\d]+/gu,' ').trim()
const split=x=>clean(x).split(/[,;\n]/u).map(norm).filter(Boolean)
const ids=x=>Array.isArray(x)?[...new Set(x.filter(k=>typeof k==='string'&&k.length))]:[]
const categories=['general','places','people','past','society','objects','knowledge']
export function worldCopy(source){
 return (Array.isArray(source?.worldEntries)?source.worldEntries:[]).filter(e=>e&&typeof e==='object').map(e=>({
   id:typeof e.id==='string'&&/^[a-z0-9-]{1,60}$/i.test(e.id)?e.id:newId(),
   category:clean(e.category),title:clean(e.title),text:clean(e.text),places:clean(e.places),keywords:clean(e.keywords),
   actors:ids(e.actors),known:ids(e.known),scope:e.scope==='all'?'all':'selected',
   pinned:e.pinned===true,disabled:e.disabled!=null&&e.disabled!==false,...activation(e),
   ...(e.origin?{origin:{...e.origin}}:{}),...(e.passive?{passive:e.passive}:{})
 }))
}

// Evaluate only the speaker's already filtered facts and recent history.
// Transfer neither rejected content nor lists of other recipients to the server.
export function worldFor(s,id,current,history,trace){
 if(!s.worldEntries?.length)return []
 const actor=id==='player'?s.playerCardId||'player':id
 const present=new Set([s.playerCardId||'player',...s.cast.filter(c=>c.mode!=='away').map(c=>c.id)])
 const places=new Set(current.filter(x=>x.key==='place'||x.key==='where:'+id&&!x.away)
   .flatMap(x=>x.source==='manual'?[norm(x.text)]:[norm(x.text),norm(placeName(x.text))]).filter(Boolean))
 const context=' '+norm(history.slice(-3).map(m=>m.text).join(' '))+' '
 const result=[]
 // Only store these reasons with the local answer. Never send rejected IDs to the model.
 function skip(e,reason){
   if(!trace)return
   const log=trace.excluded??={}
   if(reason==='private')log.private=(log.private||0)+1
   else (log[reason]??=[]).push(e.id)
 }
 const who=id==='player'?s.player?.name:s.cast.find(c=>c.id===id)?.name
 for(const source of s.worldEntries){
   let e=source
   if(e.scope!=='all'&&(e.scope!=='selected'||!e.known.includes(actor))){skip(e,'private');continue}
   if(e.disabled!==false||!e.text){skip(e,'inactive');continue}
   if([e.text,e.keywords,e.secondary].some(x=>x?.includes('{{'))){
     e={...source}
     if(!who&&[e.text,e.keywords,e.secondary].some(x=>/\{\{\s*char\s*\}\}/iu.test(x))){skip(e,'actors');continue}
     for(const k of ['text','keywords','secondary'])if(e[k])e[k]=roleText(e[k],who,s.player?.name)
   }
   const sites=split(e.places)
   if(sites.length&&!sites.some(site=>places.has(site))){skip(e,'place');continue}
   if(e.actors.length&&!e.actors.some(k=>present.has(k))){skip(e,'actors');continue}
   const trigger=split(e.keywords)
   const hit=trigger.some(word=>context.includes(' '+word+' '))
   const specific=sites.length||e.actors.length
   if(e.regex){skip(e,'inactive');continue}
   if(e.strictKeys||e.selective||e.sensitive||e.partial||e.origin&&trigger.length){
     if(!e.pinned&&!matchKeys(e,history,e.origin?.depth??s.book?.depth??3)){skip(e,'trigger');continue}
   }else if(!e.pinned&&!specific&&!hit){
     const title=norm(e.title)
     if(trigger.length||!title||!context.includes(' '+title+' ')){skip(e,'trigger');continue}
   }
   const rank=(e.pinned?32:0)+(sites.length?8:0)+(e.actors.includes(actor)?6:e.actors.length?4:0)+(hit?2:0)+(e.scope==='selected'?1:0)
   result.push({e:e.origin||!s.book?e:{...e,origin:{...s.book,id:'base'}},row:{ref:e.id,rank,text:e.text,forRole:e.scope==='all'?'*':id}})
 }
 return fitBooks(result,skip)
}

export function worldEditor({dialog,esc,t,btn,uid}){
 const shell=()=>'<details class="worldEditor"><summary>'+t('worldEntries')+' <span></span></summary>'+
   '<p>'+t('worldHelp')+'</p><datalist id="worldCategories">'+categories.map(k=>'<option value="'+esc(t('cat_'+k))+'"></option>').join('')+
   '</datalist><label class="worldSearch">'+t('worldSearch')+'<input type="search" autocomplete="off"></label>'+
   '<label class="check"><input type="checkbox" class="lockedOnly">'+t('lockedOnly')+'</label>'+
   '<small class="worldMatches" role="status"></small><div class="worldRows"></div>'+btn('worldAdd','＋ '+t('worldAdd'))+'</details>'
 function bind(source,people){
   const box=dialog.querySelector('.worldEditor'),list=box.querySelector('.worldRows')
   const search=box.querySelector('input[type=search]')
   const locked=box.querySelector('.lockedOnly')
   const counter=()=>{
     const n=list.querySelectorAll('[data-locked]').length
     box.querySelector('summary span').textContent='· '+list.children.length+(n?' · 🔒 '+n+' '+t('lockedCount'):'')
     const words=norm(search.value).split(' ')
     let count=0
     for(const row of list.children){
       const value=k=>row.querySelector('[data-key="'+k+'"]').value
       const hay=norm(value('title')+' '+(value('category')||t('cat_general')))
       row.hidden=locked.checked&&!row.hasAttribute('data-locked')||!words.every(w=>hay.includes(w))
       if(!row.hidden)count++
     }
     box.querySelector('.worldMatches').textContent=search.value||locked.checked?t('worldHits')+' '+count+' / '+list.children.length:''
   }
   search.oninput=counter
   locked.onchange=counter
   search.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()}
   const names=new Map(people.map(c=>[c.id,c.name]))
   names.set('narrator',t('narrator'))
   function add(item,fresh=false){
     const row=document.createElement('details')
     row.className='worldEntry'
     row.dataset.ref=item.id||uid()
     row.initialTitle=item.title||''
     row.initialText=item.text||''
     row.meta={...activation(item),...(item.origin?{origin:item.origin}:{}),...(item.passive?{passive:item.passive}:{})}
     const field=(k,type='text')=>'<label>'+t('we_'+k)+(type==='area'?
       '<textarea data-key="'+k+'" rows="3">'+esc(item[k])+'</textarea>':
       '<input type="'+type+'" data-key="'+k+'" value="'+esc(item[k])+'" '+(k==='category'?'list="worldCategories" placeholder="'+esc(t('cat_general'))+'"':'')+'>')+'</label>'
     const check=k=>'<label class="check"><input type="checkbox" data-key="'+k+'" '+(item[k]?'checked':'')+'>'+t('we_'+k)+'</label>'
     const choices=k=>[...new Set([...names.keys(),...ids(item[k])])].filter(id=>k!=='actors'||id!=='narrator').map(id=>
       '<label class="check"><input type="checkbox" data-key="'+k+'" value="'+esc(id)+'" '+
       (item[k]?.includes(id)?'checked':'')+'>'+esc(names.get(id)||t('outsideCast'))+'</label>').join('')
     row.innerHTML='<summary></summary><div class="grid">'+field('title')+field('category')+'</div>'+
       field('text','area')+'<div class="grid">'+check('disabled')+check('pinned')+'</div>'+
       '<div class="grid">'+field('places')+field('keywords')+'</div><small>'+t('we_example')+'</small>'+
       '<details><summary>'+t('we_trigger')+'</summary><div class="grid">'+field('priority','number')+field('secondary')+
       check('selective')+check('sensitive')+check('partial')+check('strictKeys')+'</div><label>'+t('we_logic')+
       '<select data-key="logic">'+t('we_modes').split('|').map((v,i)=>'<option value="'+i+'">'+v+'</option>').join('')+'</select></label>'+
       (item.regex?'<p class="notice">'+t('we_regex')+'</p>':'')+'</details>'+
       '<details><summary>'+t('we_actors')+'</summary><small>'+t('we_actorHelp')+'</small><div class="grid">'+choices('actors')+'</div></details>'+
       '<label>'+t('we_scope')+'<select data-key="scope"><option value="all">'+t('we_public')+'</option><option value="selected">'+t('we_private')+'</option></select></label>'+
       '<div class="grid audience">'+choices('known')+'</div>'+btn('worldRemove',t('delete'),'plain danger')
     list.append(row)
     const el=k=>row.querySelector('[data-key="'+k+'"]')
     el('scope').value=item.scope
     el('logic').value=item.logic||0
     el('priority').value=item.priority??item.order??0
     el('priority').min=0
     el('priority').max=1000000
     function update(){
       const hidden=el('scope').value==='selected'
       const reason=item.regex?'we_regex':el('disabled').checked?'we_disabled':
         hidden&&![...row.querySelectorAll('[data-key="known"]:checked')].some(x=>people.some(c=>c.id===x.value)||x.value==='narrator')?'noLoreAudience':''
       row.toggleAttribute('data-locked',!!reason)
       row.querySelector('.audience').hidden=!hidden
       row.querySelector('summary').textContent=[el('disabled').checked?'○':el('pinned').checked?'★':'',
         item.origin?.name,el('title').value.trim()||el('text').value.trim().slice(0,55)||t('worldAdd'),el('category').value.trim()].filter(Boolean).join(' · ')
       if(hidden||reason){
         const flag=document.createElement('small')
         flag.textContent='🔒 '+t(reason||'worldRestricted')+' '
         row.querySelector('summary').prepend(flag)
       }
     }
     row.oninput=update
     row.onchange=()=>{update();counter()}
     update()
     if(fresh){
       search.value='';locked.checked=false;counter()
       for(const old of list.children)old.open=old===row
       el('title').focus()
     }
   }
   worldCopy(source).forEach(item=>add(item))
   counter()
   box.onclick=e=>{
     const action=e.target.closest('button')?.dataset.action
     if(!action)return
     e.stopPropagation()
     if(action==='worldAdd')add({scope:'all'},true)
     if(action==='worldRemove'){
       e.target.closest('.worldEntry').remove()
       counter()
     }
     dialog.dataset.changed='yes'
   }
 }
 function read(){
   return [...dialog.querySelectorAll('.worldEntry')].map(row=>{
     const el=k=>row.querySelector('[data-key="'+k+'"]')
     const entry={id:row.dataset.ref,...row.meta,priority:Number(el('priority').value),secondary:el('secondary').value.trim(),logic:Number(el('logic').value)}
     for(const k of ['selective','sensitive','partial','strictKeys'])entry[k]=el(k).checked
     if(entry.regex&&!el('disabled').checked)throw Error('we_regex')
     for(const k of ['title','category','text','places','keywords','scope'])entry[k]=el(k).value.trim()
     entry.category||=t('cat_general')
     if(entry.text!==row.initialText||entry.title!==row.initialTitle)entry.id=uid()
     for(const k of ['pinned','disabled'])entry[k]=el(k).checked
     for(const k of ['actors','known'])entry[k]=[...row.querySelectorAll('[data-key="'+k+'"]:checked')].map(x=>x.value)
     if(!entry.text||entry.scope==='selected'&&!entry.known.length&&!entry.disabled){
       const search=dialog.querySelector('.worldSearch input')
       search.value='';search.oninput()
       row.closest('.worldEditor').open=row.open=true
       el(entry.text?'scope':'text').focus()
       throw Error(entry.text?'we_missing':'we_empty')
     }
     return entry
   })
 }
 return {shell,bind,read}
}
