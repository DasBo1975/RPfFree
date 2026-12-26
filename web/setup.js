// No background requests. A server list never proves that an entry is loaded.
export function describeProbe(r,p,t){
 const loaded=r.source==='/api/v1/model'
 return t(loaded?'loadedNow':'listedModels')+' · '+r.models.join(', ')+
   '\n'+(loaded?'':t('setupUnverified')+' ')+t(!p.model?'noModel':r.listed?'matchesModel':'mismatch')+' '+t('probeScope')
}
export function attachHelp(root,t){
 for(const [name,key] of Object.entries({text:'setupURLHelp',model:'modelTip',name:'profileNameTip',budget:'setupBudget',
    image:'setupImageHelp',sayUrl:'voiceServerHint',temporary:'privacyModel',adapter:'setupAdapterHelp',sayBackend:'voicePrivacy'})){
   const el=root.elements.namedItem(name)?.closest('label')
   if(!el||el.querySelector('.hintAnchor'))continue
   const wrapper=document.createElement('div')
   wrapper.className='hintField'
   el.before(wrapper);wrapper.append(el)
   const b=document.createElement('button'),tip=document.createElement('div')
   b.type='button';b.className='hintAnchor';b.textContent='i'
   b.setAttribute('aria-label',t('help')+' · '+(el.firstChild.textContent.trim()||el.textContent.trim()||t(key)))
   tip.id='hint-'+name
   b.setAttribute('aria-controls',tip.id)
   tip.className='hintText';tip.textContent=t(key)
   const show=v=>{tip.hidden=!v;b.setAttribute('aria-expanded',String(v))}
   show(false)
   b.onclick=()=>show(tip.hidden)
   wrapper.addEventListener('keydown',e=>{
     if(e.key==='Escape'&&!tip.hidden){e.preventDefault();e.stopPropagation();show(false);b.focus()}
   })
   wrapper.append(b,tip)
 }
}
export function listModels(output,r,field,t){
 if(!field)return
 const pick=document.createElement('select')
 pick.setAttribute('aria-label',t('pickModel'))
 pick.add(new Option(t('pickModel'),''))
 for(const id of r.models)pick.add(new Option(id,id))
 pick.onchange=()=>{
   if(!pick.value)return
   field.value=pick.value
   field.dispatchEvent(new Event('input',{bubbles:true}))
   field.focus()
 }
 output.append(pick)
}
export function wizard(ui){
 const {cfg,voice,modal,field,dialog,select,toggle,post,secured,t,done,skipped,report}=ui
 const p=cfg.profiles.find(x=>x.id===cfg.defaultProfile)
 const fresh=!p.text
 const step=(n,k)=>'<h3><span>'+n+'</span> '+t(k)+'</h3>'
 const button=(id,k)=>'<button type="button" class="setupButton" data-setup="'+id+'">'+t(k)+'</button>'
 const adapters=[['kobold','KoboldCpp · '+t('recommended')],['llama','llama.cpp'],['openai',t('compatibleAPI')]]
 const images=[['sd','Stable Diffusion WebUI'],['openai','OpenAI API'],['png','PNG · /st23/render']]
 const body='<div class="setupFlow"><p>'+t('setupIntro')+'</p>'+
   step(1,'setupServer')+select('adapter',p.adapter,adapters)+field('text',p.text,'url','setupURL')+
   '<small>'+t('setupExample')+'</small><div class="row">'+button('probe','probe')+'</div><output role="status" id="modelResult"></output>'+
   step(2,'setupChoice')+field('model',p.model,'text','setupId')+
   field('name',p.name,'text','setupName')+'<small>'+t('setupStandard')+'</small>'+
   toggle('temporary',fresh?false:p.temporary,'tempAllow')+'<small>'+t('privacyModel')+'</small>'+
   step(3,'setupExtras')+'<details><summary>'+t('imageCategory')+'</summary>'+
   select('imageAdapter',cfg.imageAdapter,images)+field('image',cfg.image,'url','imageURL')+
   button('image','probe')+'<output id="imageResult" role="status"></output></details>'+
   '<details><summary>'+t('voiceTitle')+'</summary>'+voice.html+'</details>'+
   (secured?field('current','','password'):'')+'<small>'+t('setupFinish')+'</small></div>'
 modal(t('setupTitle'),body,async d=>{
   const profile=read()
   if(!profile.text){el('text').focus();throw Error('setupNoTarget')}
   if(profile.adapter!=='kobold'&&!profile.model){el('model').focus();throw Error('setupNeedId')}
   if(profile.text!==p.text&&!confirm(t('sendTarget')+'\n'+profile.text))throw Error('notSaved')
   if(d.image.trim()&&d.image.trim()!==cfg.image&&!confirm(t('sendTarget')+'\n'+d.image.trim()))throw Error('notSaved')
   await post('config',{current:d.current,config:{...cfg,profiles:cfg.profiles.map(x=>x.id===p.id?profile:x),
     image:d.image.trim(),imageAdapter:d.imageAdapter,speech:voice.read(d)}})
   await done()
 },'setupSave',true)
 const form=dialog.querySelector('form'),el=k=>form.elements.namedItem(k)
 const result=form.querySelector('#modelResult'),image=form.querySelector('#imageResult')
 const close=form.querySelector('footer [data-action=close]')
 close.textContent=t('setupLater')
 close.removeAttribute('data-action')
 close.onclick=async()=>{try{await post('skip-setup');skipped()}catch(e){ui.error(e)}}
 const read=()=>{
   const q={...p,name:el('name').value.trim(),adapter:el('adapter').value,text:el('text').value.trim().replace(/\/+$/,''),
     model:el('model').value.trim(),temporary:el('temporary').checked}
   if(q.adapter!==p.adapter&&q.adapter==='openai')Object.assign(q,{top_k:null,min_p:null,repeat_penalty:null,thinking:'auto'})
   return q
 }
 let generation=0,imagesVersion=0,found
 function show(){
   result.textContent=describeProbe({...found,listed:found.models.includes(el('model').value)},read(),t)
   listModels(result,found,el('model'),t)
 }
 form.addEventListener('input',e=>{
   if(['text','adapter'].includes(e.target.name)){
     generation++;found=null;result.textContent='';el('temporary').checked=false
   }
   if(e.target.name==='model'&&found)show()
   if(['image','imageAdapter'].includes(e.target.name)){imagesVersion++;image.textContent=''}
 })
 for(const b of form.querySelectorAll('[data-setup]'))b.onclick=async()=>{
   const model=b.dataset.setup==='probe',box=model?result:image
   const key=model?'text':'image'
   if(!el(key).value.trim()){el(key).focus();box.textContent=t('setupNoAddress');return}
   const version=model?++generation:++imagesVersion
   const current=()=>form.isConnected&&version===(model?generation:imagesVersion)
   b.disabled=true;box.textContent=t('checking')
   try{
     if(model){
       const profile=read(),r=await post('probe',{profile})
       if(!current())return
       found=r
       if(!el('model').value&&r.source==='/api/v1/model')el('model').value=r.models[0]
       show();report(profile,r)
     }else{
       const r=await post('image-test',{image:el('image').value.trim(),imageAdapter:el('imageAdapter').value})
       if(current())box.textContent=t('imagesFound')+' '+r.count
     }
   }catch(e){if(current()){box.textContent=t(e.message);if(model){found=null;report(read(),null)}}}
   finally{b.disabled=false}
 }
 voice.bind()
 attachHelp(form,t)
 el('text').placeholder='https://model.example:8443'
 el('text').focus({preventScroll:true})
}
