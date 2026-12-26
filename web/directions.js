// Shared vocabulary and independent story snapshot. No link to model profiles.
export const axes=['era','genre','themes','mood']
const term=v=>typeof v==='string'?v.normalize('NFC').trim().replace(/\s+/gu,' '):''
const key=v=>term(v).toLowerCase()
export function directionCopy(source){
 const result={},seen=new Set()
 for(const axis of axes){
   if(!Array.isArray(source?.[axis]))continue
   const words=[]
   for(const value of source[axis]){
     const text=term(value)
     if(!text||seen.has(key(text)))continue
     seen.add(key(text))
     words.push(text)
   }
   if(words.length)result[axis]=words
 }
 return result
}

export function directionEditor({dialog,t,btn,esc,uid,library,saveItem,post,error}){
 const options=axis=>t('dir_'+axis+'List').split('|')
 function shell(open=false){
   return '<details class="directions" '+(open?'open':'')+'><summary>'+t('dirTitle')+' <span></span></summary>'+
    '<small>'+t('dirTip')+'</small><label>'+t('dirLoad')+'<select class="dirLoad"></select></label>'+
    btn('dirJump','↳ '+t('dirManage'),'plain')+
    axes.map(axis=>'<fieldset data-axis="'+axis+'"><legend>'+t('dir_'+axis)+'</legend>'+
     '<div class="dirTags"></div><div class="row"><input autocomplete="off" maxlength="48" placeholder="'+t('dirCustom')+
     '" aria-label="'+t('dirCustom')+' · '+t('dir_'+axis)+'">'+btn('dirAdd','＋ '+t('dirAdd'))+'</div></fieldset>').join('')+
    '<div class="row">'+btn('dirClear',t('dirClear'),'plain')+'</div>'+
    '<details class="dirManage"><summary>'+t('dirManage')+'</summary><small>'+t('dirStorage')+'</small>'+
    '<label>'+t('dirName')+'<input autocomplete="off" maxlength="80"></label><div class="row">'+
    btn('dirSave',t('dirSave'))+btn('dirUpdate',t('dirUpdate'))+btn('dirClone',t('dirClone'))+btn('dirDelete',t('delete'),'plain danger')+
    '</div></details><small role="status"></small></details>'
 }
 function bind(initial){
   const box=dialog.querySelector('.directions'),q=s=>box.querySelector(s),choice=q('.dirLoad'),name=q('.dirManage input')
   const group=axis=>q('[data-axis="'+axis+'"]'),input=a=>group(a).querySelector('input')
   const control=a=>q('[data-action="'+a+'"]'),status=q('[role=status]')
   const entries=library(),find=()=>entries.find(p=>p.id===choice.value)
   let state=directionCopy(initial),busy=false
   function header(){
     const words=Object.values(state).flat()
     const sample=words.slice(0,2).map(w=>w.length>20?w.slice(0,19)+'…':w).join(', ')
     q('summary span').textContent=words.length?' · '+sample+(words.length>2?' +'+(words.length-2):''):''
     status.textContent=''
   }
   function paint(axis){
     const tags=group(axis).querySelector('.dirTags'),values=state[axis]||[]
     const display=new Map(options(axis).map(w=>[key(w),w]))
     for(const w of values)display.set(key(w),w)
     tags.replaceChildren()
     for(const word of display.values()){
       const b=document.createElement('button')
       b.type='button';b.textContent=word
       b.setAttribute('aria-pressed',String(values.some(w=>key(w)===key(word))))
       tags.append(b)
     }
   }
   function choose(axis,text,remove=false){
     const word=term(text)
     if(!word)return
     if(remove)state[axis]=state[axis].filter(w=>key(w)!==key(word))
     else {
       const other=axes.find(a=>state[a]?.some(w=>key(w)===key(word)))
       if(other){status.textContent=t('dirExists')+' · '+t('dir_'+other);return}
       ;(state[axis]??=[]).push(word)
     }
     dialog.dataset.changed='yes'
     header()
   }
   function flush(a){
     if(!input(a).value)return
     choose(a,input(a).value);input(a).value='';paint(a)
   }
   function read(){
     if(busy)throw Error('dirBusy')
     axes.forEach(flush)
     const copy=directionCopy(state),words=Object.values(copy).flat()
     if(words.length>64||words.join('').length>480)throw Error('dirLimit')
     return copy
   }
   function profile(id){
     choice.innerHTML='<option value="">'+t('dirOwn')+'</option>'+entries.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('')
     choice.value=id
     name.value=find()?.name||''
     for(const a of ['dirUpdate','dirClone','dirDelete'])control(a).hidden=!find()
   }
   function reset(value){
     state=directionCopy(value)
     for(const a of axes){input(a).value='';paint(a)}
     dialog.dataset.changed='yes'
     header()
   }
   async function manage(action){
     const old=find(),title=term(name.value)
     let item
     if(action==='dirDelete'){
       if(!old||!confirm(t('dirRemove')+' „'+old.name+'“?'))return
     }else{
       const directions=read()
       if(!Object.keys(directions).length)throw Error('dirEmpty')
       const edit=action==='dirUpdate',clone=action==='dirClone'
       if((edit||clone)&&!old)return
       let label=title
       const taken=s=>entries.some(p=>(!edit||p!==old)&&key(p.name)===key(s))
       if(clone&&(!label||key(label)===key(old.name))){
         let n=1
         do{label=old.name.slice(0,60)+' · '+t('dirCopy')+' '+n++}while(taken(label))
       }
       if(!label||taken(label))throw Error('dirDuplicate')
       if(edit&&!confirm(t('dirReplace')+' „'+old.name+'“?'))return
       item={id:edit?old.id:uid(),rev:edit?old.rev:0,name:label,directions}
     }
     busy=true
     const controls=box.querySelectorAll('button,select,input')
     controls.forEach(el=>el.disabled=true)
     try{
       if(item)await saveItem('directions',item)
       else await post('save',{kind:'directions',id:old.id,rev:old.rev})
       if(!item||action==='dirUpdate')entries.splice(entries.indexOf(old),1)
       if(item)entries.unshift(item)
       profile(item?.id||'')
       status.textContent=item?t('saved')+' · '+item.name:t('dirRemoved')
     }finally{
       busy=false
       controls.forEach(el=>el.disabled=false)
     }
   }
   box.onchange=e=>{
     e.stopPropagation()
     if(e.target!==choice)return
     const p=find()
     profile(choice.value)
     reset(p?.directions)
   }
   box.onkeydown=e=>{
     if(e.key!=='Enter'||e.target.tagName!=='INPUT'||e.isComposing)return
     e.preventDefault()
     const a=e.target.closest('fieldset')?.dataset.axis
     if(a)flush(a)
   }
   box.onclick=e=>{
     e.stopPropagation()
     const b=e.target.closest('button')
     if(!b||busy)return
     const a=b.closest('fieldset')?.dataset.axis,action=b.dataset.action
     dialog.querySelector('#error').textContent=''
     if(action==='dirJump'){
       q('.dirManage').open=true
       name.focus()
       q('.dirManage').scrollIntoView({block:'center'})
       return
     }
     if(action==='dirAdd'){flush(a);input(a).focus();return}
     if(action==='dirClear'){profile('');reset();return}
     if(a){
       const on=b.getAttribute('aria-pressed')==='true'
       choose(a,b.textContent,on)
       b.setAttribute('aria-pressed',String(state[a]?.some(w=>key(w)===key(b.textContent))||false))
       return
     }
     manage(action).catch(error)
   }
   profile('')
   axes.forEach(paint);header()
   read.include=values=>{
     for(const a of axes){
       for(const w of values[a]||[])if(!state[a]?.some(x=>key(x)===key(w)))choose(a,w)
       paint(a)
     }
     box.open=true
   }
   return read
 }
 return {shell,bind}
}
