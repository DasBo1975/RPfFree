// The model supplies values, never identities, permissions, markup or storage paths.
const group=k=>k.replace(/\d+$/,'')
const number=k=>Number(k.match(/\d+$/)?.[0]||0)
const person=['name','age','appearance','personality']
const columns={world:['genTitle','world'],place:['genLocation','genDetail'],lore:['we_title','genFact'],
 player:person,actor:person,link:['relations'],wish:['motives','genGoal','genEffect'],secret:['genKnowledge'],
 scene:['genOpening'],hook:['genImpulse'],portrait:['prompt'],view:['prompt']}
const options=['world','place','lore','player','actor','link','wish','secret','scene','hook','portrait','view']
const image=k=>['portrait','view'].includes(group(k))
// The transport preserves excess columns in the last field. Only a literal
// repetition is safe to remove automatically. Other values need a decision.
export function checkColumns(data){
 const result=[...data],tail=result.pop().split('|').map(v=>v.trim()).filter(Boolean)
 const [last='',...extra]=[...new Set(tail)]
 return {fields:[...result,last],extra}
}
const byRole=k=>['actor','link','wish','secret','portrait'].includes(group(k))
export function planParts(chosen,count){
 const list=[]
 for(const k of options){
   if(!chosen.includes(k))continue
   if(['place','lore'].includes(k))list.push(k+'1',k+'2')
   else if(byRole(k)){
     if(k==='portrait')list.push('portrait0')
     for(let i=1;i<=count;i++)list.push(k+i)
   }else list.push(k)
 }
 return list
}
const owner=k=>number(k)?'actor'+number(k):'player'
const defaultTarget=k=>group(k)==='lore'?'place'+number(k):number(k)>1?'actor'+(number(k)-1):'player'
const asPerson=([name,age,appearance,personality],id)=>({id,name,age,appearance,personality})
function privateOverlap(rows,seed,scene,add){
 const folded=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
 for(const [k,[fact]] of Object.entries(rows))if(group(k)==='secret'){
   const needle=folded(fact)
   if(!needle)continue
   for(const [key,data] of Object.entries({world:[seed],scene:[scene],...rows})){
     if(key===k||key==='wish'+number(k))continue
     const col=data.findIndex(v=>v&&(' '+folded(v)+' ').includes(' '+needle+' '))
     if(col>=0){
       add(k,'genOverlap')
       if(rows[key])add(key,'genOverlap',col)
     }
   }
 }
}
// Shared by preview and start. Report field positions, never the private text.
export function draftIssues({rows,targets={},own,seed,scene}){
 const issues=[]
 const add=(key,code,col=0)=>issues.push({key,code,col})
 for(const [k,data] of Object.entries(rows)){
   const col=data.findIndex(v=>!v.trim())
   if(col!==-1)add(k,'genIncomplete',col)
 }
 privateOverlap(rows,seed,scene,add)
 const names=new Set()
 for(const k of ['player',...Object.keys(rows).filter(k=>group(k)==='actor')]){
   const name=(rows[k]?.[0]??own?.name??'').trim().toLowerCase()
   if(!name||names.has(name))add(k,'duplicateName')
   names.add(name)
 }
 if(rows.place1&&rows.place2&&rows.place1[0].trim().toLowerCase()===rows.place2[0].trim().toLowerCase())add('place2','genSamePlace')
 for(const k of Object.keys(rows)){
   if(group(k)==='lore'){
     const site=targets[k]??defaultTarget(k)
     if(site&&!rows[site])add(k,'genMissingPlace',-1)
   }
   if(group(k)==='link'&&rows[owner(k)]){
     const target=targets[k]||defaultTarget(k)
     if(target!=='player'&&(group(target)!=='actor'||!rows[target]||target===owner(k)))add(k,'genMissingTarget',-1)
   }
 }
 return issues
}
export function assembleDraft({rows,targets={},pics={},own,seed,scene,save=[],temp},uid,t){
 const [issue]=draftIssues({rows,targets,own,seed,scene})
 if(issue)throw Error(issue.code)
 const ids={player:'player'},entries=[],cast=[],copies=[]
 const player=rows.player?asPerson(rows.player,'player'):structuredClone(own)
 player.id='player'
 if(pics.portrait0)player.pic=pics.portrait0
 const actors=Object.keys(rows).filter(k=>group(k)==='actor').sort()
 for(const k of actors){
   const c=asPerson(rows[k],uid())
   ids[k]=c.id
   cast.push({...c,mode:'active',pic:pics['portrait'+number(k)]||''})
 }
 const fact=(title,text,category,places='',known=[])=>entries.push({id:uid(),title,text,category,places,keywords:'',
    scope:known.length?'selected':'all',known,actors:[],pinned:true,disabled:false})
 const places=['place1','place2'].filter(k=>rows[k])
 for(const k of places)fact(rows[k][0],rows[k][1],t('cat_places'),rows[k][0])
 for(const k of ['lore1','lore2'])if(rows[k]){
   const site=targets[k]??defaultTarget(k)
   fact(...rows[k],t('cat_knowledge'),rows[site]?.[0]||'')
 }
 actors.forEach((key,i)=>{
   const n=number(key),c=cast[i],rel=rows['link'+n],wish=rows['wish'+n],secret=rows['secret'+n]
   if(rel){
     const target=targets['link'+n]||defaultTarget('link'+n)
     c.forms=[{to:ids[target],link:rel[0],call:'',form:''}]
   }
   if(wish)c.motives=[{text:wish[0]+' · '+t('genGoal')+' – '+wish[1],effect:wish[2],secret:true,allow:false,targets:[],status:'active'}]
   if(secret)fact(t('genKnowledge')+' · '+c.name,secret[0],t('cat_knowledge'),'', [c.id])
 })
 const world=rows.world?.join(' — ')||seed
 const opening=[places.length?t('state_place')+': '+rows[places[0]][0]:'',rows.scene?.[0]??scene,
   rows.hook?t('genOptional')+' – '+rows.hook[0]:''].filter(Boolean).join('\n')
 const roles={player,playerSource:'custom',playerCardId:'',cast,world,worldEntries:entries,scene:opening,worldPic:pics.view||''}
 if(!temp){
   const savedIds=new Set(actors.filter(k=>save.includes(k)).map(k=>ids[k]))
   for(const c of cast)if(savedIds.has(c.id)){
     const {mode,...item}=structuredClone(c)
     item.forms=item.forms?.filter(f=>savedIds.has(f.to))
     copies.push({kind:'people',item})
   }
   if(save.includes('player'))copies.push({kind:'players',item:{...player,id:uid()}})
   if(save.includes('world'))copies.push({kind:'worlds',item:{id:uid(),name:rows.world?.[0]||seed.slice(0,80)||t('world'),
     world,pic:roles.worldPic,worldEntries:entries.filter(e=>e.scope==='all'||e.known.every(id=>savedIds.has(id)))}})
 }
 return {roles,copies}
}

export function generator({form,btn,t,esc,uid,post,error,models,getCfg,readDirections,manual}){
 const el=k=>form.elements.namedItem(k),val=k=>el(k).value.trim(),q=s=>form.querySelector(s)
 const active=()=>val('entry')==='ai',submit=q('footer .primary')
 const panel=q('#generator'),preview=q('#genPreview')
 const button=(key,kind='')=>btn(key,t(key),kind)
 const input=(key,example)=>'<label>'+t(key)+'<textarea rows="2" name="'+key+'" maxlength="700" placeholder="'+esc(t(example))+'"></textarea></label>'
 panel.innerHTML='<small>'+t('genHelp')+'</small>'+input('genWorld','genWorldEx')+input('genExtra','genExtraEx')+
   '<div class="grid"><label>'+t('genCount')+'<select name="genCount"><option value="">'+t('genAuto')+'</option>'+
   [1,2,3,4,5].map(n=>'<option>'+n+'</option>').join('')+'</select></label>'+
   '<label>'+t('genModel')+'<select name="genModel"><option value="">'+t('genDefault')+'</option>'+
   getCfg().profiles.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('')+'</select></label></div>'+
   '<small>'+t('genModelHint')+'</small><details><summary>'+t('genParts')+'</summary><div class="grid">'+
   options.map(k=>'<label class="check"><input type="checkbox" data-part="'+k+'" '+(image(k)?'':'checked')+'>'+t('gen_'+k)+'</label>').join('')+
   '</div><small>'+t('genImages')+'</small></details>'
 preview.innerHTML='<div class="row">'+button('genBuild','primary')+button('genRandom')+button('genStop','danger')+'</div>'+
    '<p role="status" aria-live="polite"></p><div class="genNav">'+
    '<select data-jump aria-label="'+t('genJump')+'" hidden></select>'+
    '<select data-check aria-label="'+t('genReview')+'" hidden></select>'+
    '<select data-veil aria-label="'+t('genVisibility')+'"><option value="all">'+t('genShow')+'</option><option value="hide">'+t('genHide')+'</option></select></div>'+
    '<small>'+t('genVeilHelp')+'</small><div class="genCards"></div>'
 const cards=q('.genCards'),status=preview.querySelector('[role=status]'),stop=q('[data-action=genStop]')
 const jump=q('[data-jump]'),review=q('[data-check]'),veil=q('[data-veil]')
 const revealed=new Set()
 const part=k=>q('[data-part="'+k+'"]'),temp=()=>el('temp').checked
 let work=null,plan=[],pics={},wasTemp=false,random='',draftReady=false,showReview=false
 const row=k=>cards.querySelector('[data-key="'+k+'"]')
 const values=k=>[...row(k).querySelectorAll('[data-col]')].map(e=>e.value.trim())
 const use=k=>row(k)?.querySelector('[data-use]').checked
 const own=()=>manual()
 const masked=new Set()
 const name=k=>masked.has(k)?t('gen_'+group(k))+' '+number(k):
   (row(k)&&use(k)&&values(k)[0])||(k==='player'?own().name:t('gen_'+group(k))+' '+number(k))
 function hint(k){
   const type=group(k)
   if(type==='actor'||type==='player'||type==='world'||type==='place'||type==='lore')return values(k)[0]
   if(type==='link')return name(owner(k))+' → '+name(row(k).querySelector('select').value)
   if(byRole(k))return name(owner(k))
   return values(k)[0]?.slice(0,50)
 }
 function go(key,issue){
   const box=row(key)
   if(!box||box.hidden)return
   box.open=true
   const field=issue?.col===-1?box.querySelector('select'):box.querySelectorAll('[data-col]')[issue?.col??0]
   const target=!box.querySelector('[data-action=genReveal]').hidden?box.querySelector('[data-action=genReveal]'):field||box.querySelector('summary')
   box.style.scrollMarginTop=veil.parentElement.offsetHeight+8+'px'
   box.scrollIntoView({block:'start'})
   target.focus({preventScroll:true})
   if(target.getBoundingClientRect().bottom>form.querySelector('footer').getBoundingClientRect().top)target.scrollIntoView({block:'center'})
 }
 function selectedDraft(){
   const rows={},targets={},save=[],images={}
   for(const k of plan){
     const box=row(k)
     if(!use(k)||box.hidden)continue
     if(image(k))images[k]=pics[k]
     else rows[k]=values(k)
     if(box.querySelector('select'))targets[k]=box.querySelector('select').value
     if(box.querySelector('[data-copy]')?.checked)save.push(k)
   }
   const {customPlayer,...mine}=own()
   return {rows,targets,pics:images,own:mine,scene:val('scene'),seed:val('genWorld'),save,temp:temp()}
 }
 function problems(draft){
   const issues=draftIssues(draft)
   for(const [k,pic] of Object.entries(draft.pics))if(!pic||!values(k)[0])issues.push({key:k,code:'genIncomplete'})
   return issues
 }
 function navigation(){
   const issues=problems(selectedDraft())
   const byKey=new Map()
   for(const issue of issues)if(!byKey.has(issue.key))byKey.set(issue.key,issue)
   // A repeated private fact may also occur inside a public field. Mask the
   // conflicting card as well, without changing its selection or data.
   masked.clear()
   if(veil.value==='hide'){
     // Unchecked suggestions are still visible. Include them in display
     // protection only, never in validation of the selected story.
     const rows=Object.fromEntries(plan.map(k=>[k,[...values(k),row(k).querySelector('.notice')?.textContent]]))
     for(const k of plan)if(['wish','secret'].includes(group(k)))masked.add(k)
     privateOverlap(rows,null,null,k=>masked.add(k))
     for(const k of revealed)if(!masked.has(k))revealed.delete(k)
   }
   const sections=[],checks=[],optional=[]
   for(const k of plan){
     const box=row(k)
     if(box.hidden)continue
     const locked=masked.has(k)&&!revealed.has(k)
     for(const o of box.querySelectorAll('option[value]'))if(o.value){
       o.textContent=name(o.value)
       o.disabled=o.value!=='player'&&!use(o.value)
     }
     const title=t('gen_'+group(k))+(byRole(k)&&number(k)?' · '+t('genFigure')+' '+number(k):number(k)?' '+number(k):'')
     const who=byRole(k)?owner(k):k==='player'?k:null
     const publicName=who&&!masked.has(who)&&use(who)?values(who)[0]:''
     const issue=byKey.get(k)||(!use(k)&&box.dataset.pending?{code:box.dataset.pending}:null)
     const required=byKey.has(k)
     const label=issue?t(required?'genRequired':'genUnused')+' · '+t(issue.code):''
     const reveal=box.querySelector('[data-action=genReveal]')
     reveal.hidden=!masked.has(k)
     reveal.textContent=t(locked?'genReveal':'genCover')
     box.querySelector('.genFields').hidden=locked
     const warning=box.querySelector('.genWarning')
     warning.hidden=!label
     warning.textContent=label
     box.classList.toggle('needsCheck',!!issue)
     const option='<option value="'+k+'">'+esc(title+(publicName?' · '+publicName:''))
     sections.push(option+'</option>')
     if(issue)(required?checks:optional).push(option+' · '+esc(t(issue.code))+'</option>')
     const detail=masked.has(k)?(locked?t('genCovered'):t('genRevealed')):hint(k)
     box.querySelector('summary').textContent=(required?'⚠ ':use(k)?'✓ ':'○ ')+title+' · '+(detail||'—')
   }
   jump.hidden=!sections.length
   review.hidden=!checks.length&&!optional.length
   jump.innerHTML='<option value="">'+t('genJump')+'</option>'+sections.join('')
   const groupOptions=(list,key)=>list.length?'<optgroup label="'+t(key)+'">'+list.join('')+'</optgroup>':''
   const heading=checks.length?t('genFix'):t('genOptionalCheck')
   review.innerHTML='<option value="">'+heading+' ('+(checks.length||optional.length)+')</option>'+
     groupOptions(checks,'genRequired')+groupOptions(optional,'genUnused')
   review.classList.toggle('needsCheck',!!checks.length)
   if(showReview&&!work){
     const message=[checks.length?t('genRequired')+' ('+checks.length+')':t('genReady'),optional.length?t('genUnused')+' ('+optional.length+')':''].filter(Boolean).join(' · ')
     if(status.textContent!==message)status.textContent=message
   }
   for(const select of [jump,review])select.onchange=e=>{
     e.stopPropagation()
     const k=select.value
     select.value=''
     if(k)go(k,select===review?byKey.get(k):null)
   }
 }
 veil.onchange=()=>{revealed.clear();update()}
 function update(){
   const on=active()
   panel.disabled=panel.hidden=preview.hidden=!on
   el('name').required=!on
   el('name').placeholder=on?t('genNameEx'):''
   el('scene').placeholder=on?t('genSceneEx'):''
   submit.disabled=!!work||on&&!draftReady
   submit.textContent=t(on?'genStart':'start')
   stop.hidden=!work
   if(!on)return
   if(temp()&&draftReady)wasTemp=true
   const manualPlayer=!!val('alias')||own().customPlayer
   part('player').disabled=!!work||manualPlayer
   if(manualPlayer){
     part('player').checked=false
     if(row('player'))row('player').querySelector('[data-use]').checked=false
   }
   for(const k of ['link','wish','secret'])part(k).disabled=!part('actor').checked
   for(const k of plan){
     const box=row(k)
     const enabled=k==='player'?!manualPlayer:!byRole(k)||!number(k)||group(k)==='actor'||use(owner(k))
     box.hidden=!enabled
     const save=box.querySelector('[data-copy]')
     if(save){
       save.closest('label').hidden=temp()||!use(k)
       if(temp()||!use(k))save.checked=false
     }
   }
   const note=cards.querySelector('.genLibrary')
   if(note)note.hidden=temp()
   if(plan.length)navigation()
 }
 function paint(k,data,selected=true,extra=[]){
   const box=row(k),kind=group(k)
   const target=box.querySelector('select')?.value??(kind==='lore'&&!plan.includes(defaultTarget(k))?'':defaultTarget(k))
   const choices=kind==='link'?['player',...plan.filter(x=>group(x)==='actor'&&x!==owner(k))]:
     kind==='lore'?['',...plan.filter(x=>group(x)==='place')]:[]
   revealed.delete(k)
   box.dataset.pending=extra.length?'genReviewExtra':selected?'':'genIncomplete'
   box.innerHTML='<summary></summary><p class="genWarning" hidden></p><label class="check"><input data-use type="checkbox" '+(selected?'checked':'')+'>'+t('genUse')+'</label>'+
     button('genReveal')+'<div class="genFields">'+
     (extra.length?'<p class="notice">'+t('genColumns')+' '+esc(extra.join(' · '))+'</p>':'')+
     (choices.length?'<label>'+t(kind==='link'?'genTo':'genSite')+'<select>'+choices.map(x=>'<option value="'+x+'" '+(target===x?'selected':'')+'>'+esc(x?name(x):t('genAny'))+'</option>').join('')+'</select></label>':'')+
     columns[kind].map((f,i)=>'<label>'+t(f)+'<textarea rows="'+(f==='age'||f==='name'||f==='genLocation'?1:2)+'" maxlength="800" data-col>'+esc(data[i])+'</textarea></label>').join('')+
     (pics[k]?'<img class="genPic" alt="'+t('image')+'" src="'+esc(pics[k])+'">':'')+
     (['actor','player','world'].includes(kind)?'<label class="check"><input type="checkbox" data-copy>'+t('genLibraryCopy')+'</label>':'')+
     '</div><div class="row">'+button('genAgain')+button('genDrop','plain danger')+'</div>'
   box.open=!selected
 }
 function init(keys,rows,extra){
   plan=keys;pics={};wasTemp=temp()
   revealed.clear()
   cards.innerHTML='<h3>'+t('genPreview')+'</h3><small>'+t('genCheck')+'</small><p class="genLibrary">'+t('genLibraryHelp')+'</p>'+
      plan.map(k=>'<details class="genCard" data-key="'+k+'"></details>').join('')
   for(const k of plan)paint(k,rows[k]||[],!!rows[k]&&!extra[k],extra[k])
   draftReady=true
 }
 function pack(){
   const draft=selectedDraft()
   const [issue]=problems(draft)
   if(issue){go(issue.key,issue);throw Error(issue.code)}
   if(!draftReady||work||!Object.keys(draft.rows).length&&!Object.keys(draft.pics).length)throw Error('genIncomplete')
   if(!temp()&&wasTemp&&!confirm(t('allowPersistent')))throw Error('cancelled')
   return assembleDraft(draft,uid,t)
 }
 function brief(keys,one){
   const b={world:val('genWorld'),opening:val('scene'),requests:val('genExtra'),random}
   if(!keys.includes('player')&&(!one||!use('player'))){
     const p=own()
     b.player=[p.name,p.age,p.appearance,p.personality].filter(Boolean).join(' | ')
   }
   if(one){
     // No private notes or previous hidden drafts in unrelated regeneration requests.
     b.established=plan.filter(k=>k!==one&&use(k)&&!row(k).hidden&&!image(k)&&!['secret','wish'].includes(group(k)))
       .map(k=>k+' = '+values(k).join(' | ')).join('\n')
     if(['player','actor','place'].includes(group(one))&&values(one)[0])b.established+='\nKeep name: '+values(one)[0]
   }
   b.assignments=keys.filter(k=>['link','wish','secret','lore'].includes(group(k))).map(k=>{
     const target=one?row(k).querySelector('select')?.value:defaultTarget(k)
     return k+' = '+(group(k)==='lore'?(target&&(one||keys.includes(target))?target:'world'):
       owner(k)+(group(k)==='link'?' to '+target:''))
   }).join(', ')
   return b
 }
 function lock(on){
   if(on){
     for(const e of form.querySelectorAll('input,textarea,select,button')){
       if(!e.disabled&&e!==stop&&e.dataset.action!=='close'){e.disabled=true;e.dataset.locked='1'}
     }
   }else for(const e of form.querySelectorAll('[data-locked]')){e.disabled=false;delete e.dataset.locked}
   stop.hidden=!on
 }
 function cancel(){
   if(!work)return
   const old=work
   work=null
   old.controller.abort()
   if(old.id)post('cancel',{id:old.id}).catch(()=>{})
   status.textContent=t(old.id?'cancelled':'genImageStop')
   lock(false);update()
 }
 const close=()=>{cancel();window.removeEventListener('pagehide',close)}
 form.closest('dialog').addEventListener('close',close,{once:true})
 window.addEventListener('pagehide',close,{once:true})
 function picturePrompt(k){
   if(k==='view')return ['cinematic landscape',val('genWorld'),...plan.filter(x=>['place','world'].includes(group(x))&&use(x)).flatMap(values)].filter(Boolean).join(', ').slice(0,800)
   const p=owner(k),c=own()
   const [label,age,look]=use(p)?values(p):[c.name,c.age,c.appearance]
   return ['single portrait',label,age,look].filter(Boolean).join(', ').slice(0,800)
 }
 async function run(one,surprise){
   if(work)return
   if(!one&&draftReady&&!confirm(t('genReplace')))return
   const chosen=options.filter(k=>part(k).checked&&!part(k).disabled)
   const count=chosen.includes('actor')?Number(val('genCount')||2+Math.floor(Math.random()*2)):0
   const keys=one?[one]:planParts(chosen,count)
   if(!keys.length)throw Error('genChoose')
   const directions=readDirections()
   const profileId=val('genModel')||val('profileId')
   const words=keys.filter(k=>!image(k)),images=keys.filter(image)
   if(words.length)models.requireProfile(profileId,temp())
   if(images.length&&!getCfg().image)throw Error('genNoImage')
   if(!one)random=surprise?'Surprise me. Invent a fresh, unexpected setting and premise within any supplied constraints. Variation '+uid().slice(0,6):''
   const request={controller:new AbortController()}
   showReview=false
   work=request
   const valid=()=>request===work&&form.isConnected&&form.closest('dialog')?.open
   const total=Number(!!words.length)+images.length
   let step=0
   const progress=key=>{status.textContent=(++step)+' / '+total+' · '+t(key);status.scrollIntoView({block:'center'})}
   q('#error').textContent=''
   const result={},extra={}
   lock(true)
   try{
     if(words.length){
       progress('genThinking')
       request.id=uid()
       const response=await post('compose',{id:request.id,keys:words,profileId,temporary:temp(),profileRev:getCfg().profileRev,
         directions,brief:brief(words,one)},request.controller.signal)
       if(!valid())return
       request.id=null
       for(const key of words){
         if(!response.rows[key])continue
         const checked=checkColumns(response.rows[key])
         result[key]=checked.fields
         if(checked.extra.length)extra[key]=checked.extra
       }
     }
     if(!one)init(keys,result,extra)
     else if(words.length&&result[one]){
       const data=result[one]
       if(['actor','player','place'].includes(group(one))&&values(one)[0])data[0]=values(one)[0]
       paint(one,data,!extra[one],extra[one]);row(one).open=true
     }
     update();lock(true)
     for(const k of images){
       progress('gen_'+group(k))
       const prompt=values(k)[0]||picturePrompt(k)
       const res=await post('picture',{prompt},request.controller.signal)
       if(!valid())return
       pics[k]=res.pic
       paint(k,[prompt]);row(k).open=true
       update();lock(true)
     }
     if(one&&words.length&&!result[one])status.textContent=t('genPartial')+' 1'
     else showReview=true
     if(one)go(one)
     else{
       cards.style.scrollMarginTop=veil.parentElement.offsetHeight+6+'px'
       cards.scrollIntoView({block:'start'})
     }
   }catch(e){
     if(valid()){status.textContent=t('genFailed');throw e}
   }finally{
     if(work===request){work=null;lock(false);update()}
   }
 }
 panel.onchange=update
 preview.onchange=update
 preview.oninput=e=>{if(e.target.matches('[data-col]'))update()}
 preview.onclick=e=>{
   const b=e.target.closest('button')
   if(!b)return
   e.stopPropagation()
   const k=b.closest('[data-key]')?.dataset.key,a=b.dataset.action
   if(a==='genStop')return cancel()
   if(a==='genReveal'){
     if(revealed.has(k))revealed.delete(k)
     else revealed.add(k)
     update();return
   }
   if(a==='genDrop'){
     delete pics[k];paint(k,[],false);row(k).dataset.pending='';row(k).open=false;update();return
   }
   if(a==='genAgain'||a==='genBuild'||a==='genRandom')run(k,a==='genRandom').catch(error)
 }
 return {update,pack,active}
}
