import {bookSettings,openings,bindCard,mountBooks,roleText} from './lore.js'
import {worldCopy} from './worlds.js'
import {strings} from './formats.js'

export function libraryUI({t,esc,field,select,dialog,db}){
 const options=(chosen,exclude)=>[...new Set([...db().worlds.filter(b=>b.id!==exclude&&b.worldEntries?.length).map(b=>b.id),...chosen])]
   .map(id=>'<label class="check"><input type="checkbox" name="linkBook" value="'+esc(id)+'" '+(chosen.includes(id)?'checked':'')+'>'+
    esc(db().worlds.find(x=>x.id===id)?.name||t('lostBook'))+'</label>').join('')
 const links=(o={},exclude)=>{
   const boxes=options(o.bookIds||[],exclude)
   return boxes?'<details><summary>'+t('bookIds')+' · '+(o.bookIds?.length||0)+'</summary><small>'+t('bookHelp')+'</small>'+boxes+'</details>':''
 }
 function editor(o,kind){
   if(kind==='groups')return ''
   const pick=links(o,o.id)
   if(kind==='worlds')return pick+'<details><summary>'+t('book')+'</summary><small>'+t('limitsHelp')+'</small><div class="grid">'+
      field('scanDepth',o.book?.depth??3,'number')+field('bookBudget',o.book?.budget??512,'number')+'</div></details>'
   return pick+'<details><summary>'+t('entryFields')+'</summary><small>'+t('entryHelp')+'</small>'+
      field('behavior',o.behavior,'area')+field('scenario',o.scenario,'area')+
      ['greetings','groupGreetings'].map(k=>field(k,(o[k]||[]).join('\n---\n'),'area')).join('')+'</details>'
 }
 function read(o,kind,d,f){
   if(kind==='groups')return
   d.bookIds=f.getAll('linkBook');delete d.linkBook
   if(kind==='worlds'){
     if(o.book||d.scanDepth!=='3'||d.bookBudget!=='512')d.book=bookSettings({depth:Number(d.scanDepth),budget:Number(d.bookBudget)})
     delete d.scanDepth;delete d.bookBudget
   }else{
     for(const k of ['greetings','groupGreetings'])d[k]=strings(d[k].split(/\r?\n---\r?\n/u).map(s=>s.trim()).filter(Boolean))
   }
 }
 const original=(cast)=>cast.map(c=>db().people.find(o=>o.id===c.id)).filter(Boolean)
 function starters(cast,player,world,on){
   const el=dialog.querySelector('#cardStart')
   if(!on){el.replaceChildren();return}
   const {scenes,lines}=openings(original(cast),player)
   const prev=k=>el.querySelector('[name="'+k+'"]')?.value||''
   const selected=[...el.querySelectorAll('[name=linkBook]:checked')].map(e=>e.value)
   function list(name,values){
     const key=prev(name)
     const current=values.find(o=>o.key===key)
     return values.length?select(name,key,[['',t('noCardStart')],...values.map((o,i)=>[o.key,o.name+' · '+(i+1)+' · '+o.text.slice(0,74)])])+
       (current?'<p class="exchangeText">'+esc(current.text)+'</p>':''):''
   }
   const open=el.querySelector('details')?.open
   const picker=links({bookIds:selected.filter(id=>id!==world?.id)},world?.id)
   const html=list('takeScene',scenes)+list('takeGreeting',lines)
   el.innerHTML=(html?'<small>'+t('startHint')+'</small>'+html:'')+picker
   if(open&&el.querySelector('details'))el.querySelector('details').open=true
 }
 function apply(s,world,form){
   const own=original(s.cast),b=db(),f=new FormData(form)
   const {scenes,lines}=openings(own,s.player)
   const pick=scenes.find(o=>o.key===f.get('takeScene'))
   if(pick)s.scene=[s.scene,pick.text].filter(Boolean).join('\n')
   const greeting=lines.find(o=>o.key===f.get('takeGreeting'))
   const roles=[...own]
   const persona=b.players.find(o=>o.id===f.get('player'))
   if(s.playerSource==='persona'||s.playerSource==='member'&&persona&&s.player.name===persona.name)roles.push(persona)
   if(s.playerCardId)roles.push(b.people.find(o=>o.id===s.playerCardId))
   for(const c of [s.player,...s.cast])bindCard(c,s.player.name)
   const links=[]
   for(const c of roles)for(const id of c?.bookIds||[])links.push([id,c===persona||c.id===s.playerCardId?s.player.name:c.name])
   for(const id of [...(world?.bookIds||[]),...f.getAll('linkBook')])links.push([id])
   if(world?.book)s.book=bookSettings(world.book)
   if(world){
     s.baseBookId=world.id
     for(const e of s.worldEntries||[])delete e.passive
     s.world=roleText(s.world,'{{char}}',s.player.name)
     s.lore=roleText(s.lore,'{{char}}',s.player.name)
   }
   mountBooks(s,b.worlds,links,worldCopy)
   return greeting
 }
 return {editor,read,starters,apply,links}
}
export function reviewSelection(rows,form,t){
 const data=new FormData(form),selected=new Set(rows.filter((r,i)=>data.has('row'+i)).map(r=>r.ref))
 const names=new Map(rows.map(r=>[r.ref,r.item.name]))
 const missing=new Set()
 const targets=new Set()
 let pictures=0
 for(const [i,{ref,item}] of rows.entries()){
   if(!selected.has(ref))continue
   const require=id=>{if(id&&!['player','narrator'].includes(id)&&!selected.has(id)){
     missing.add(item.name+' → '+(names.get(id)||id))
     targets.add(id)
   }}
   for(const [k,v] of Object.entries(item)){
     if(!data.has(i+'_'+k))continue
     if(['playerId','playerCharacterId','worldId'].includes(k))require(v)
     if(['members','bookIds'].includes(k))v.forEach(require)
     if(k==='worldEntries')for(const e of v)[...e.actors,...e.known].forEach(require)
     if(k==='motives')for(const m of v)m.targets.forEach(require)
     if(k==='forms')for(const f of v)require(f.to)
   }
   for(const name of data.keys())if(name.startsWith('art'+i+'_'))pictures++
 }
 const box=form.querySelector('#importStatus')
 box.textContent=selected.size+' / '+rows.length+' '+t('selectedCopies')+' · '+t('artwork')+' · '+pictures+
   (missing.size?' · '+t('badLink')+' '+[...missing].join(', '):'')
 for(const ref of targets){
   const target=form.elements?.['row'+rows.findIndex(r=>r.ref===ref)]
   if(!target)continue
   const button=document.createElement('button')
   button.type='button';button.textContent='↗ '+names.get(ref)
   button.onclick=()=>{target.focus();target.scrollIntoView({block:'center'})}
   box.append(' ',button)
 }
 form.querySelector('footer .primary').disabled=!selected.size||!!missing.size
}
