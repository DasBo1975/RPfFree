// Release metadata is display-only. Never use a URL from release notes.
export async function systemDialog({modal,dialog,field,post,t,esc,error,playing,deviceView}){
 const send=(action,body={})=>post('maintenance',{action,...body})
 const state=await send('status')
 const action=(key,caption,disabled=false)=>'<button type="button" data-job="'+key+'"'+(disabled?' disabled':'')+'>'+t(caption)+'</button>'
 const repo=state.repository||''
 const tag=state.release||''
 const base=/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$/.test(repo)&&!repo.includes('..')?'https://github.com/'+repo+'/releases':''
 const link=base&&/^v\d+\.\d+\.\d+(?:-[a-z0-9.-]{1,48})?$/.test(tag)?base+'/tag/'+tag:base
 modal(t('maintTitle'),'<div id="maintenance"><p>'+t('maintInstalled')+' <b>'+esc(state.installed||'–')+'</b><br>'+
   t('maintAvailable')+' <b>'+esc(state.available||'–')+'</b><br>'+t('maintChannel')+' '+esc(state.channel||'–')+
   ' · '+t(state.automatic?'maintAutoOn':'maintAutoOff')+'</p>'+
   '<p role="status">'+t('maint_'+(state.result||'ready'))+'</p>'+
   (state.checked?'<small>'+esc(new Date(state.checked*1000).toLocaleString())+'</small>':'')+
   (state.changes?'<details open><summary>'+t('maintChanges')+'</summary><p>'+esc(state.changes)+'</p></details>':'')+
   (link?'<p><a href="'+esc(link)+'" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">'+t('maintRelease')+'</a></p>'+
    (state.release?'<small>'+t(state.immutable?'maintImmutable':'maintMutable')+'</small>':'')+'<p>'+t('maintManual')+'</p>':'')+
   '<p>'+t('maintBackup')+' '+esc(state.latestBackup||'–')+'</p>'+
   '<small>'+t('maintNote')+'</small>'+field('verify','','password','current')+
   '<div class="row">'+action('check','maintFind')+action(state.automatic?'disable':'enable',state.automatic?'maintDisable':'maintEnable')+
   action('backup','maintSave',playing)+'</div>'+
   (playing?'<p>'+t('maintenanceBusy')+'</p>':'')+action('status','maintRefresh')+
   '<details><summary>'+t('lookCategory')+'</summary><button type="button" id="deviceExport">'+t('exportDisplay')+'</button>'+
   (playing?'':'<label>'+t('importDisplay')+'<input type="file" id="deviceImport" accept=".json"></label>')+'</details></div>')
 const root=dialog.querySelector('#maintenance')
 const refresh=()=>systemDialog({modal,dialog,field,post,t,esc,error,playing,deviceView})
 root.querySelector('#deviceExport').onclick=()=>{
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([JSON.stringify(deviceView())],{type:'application/json'}))
   a.download='rpffree-layout.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 root.querySelector('#deviceImport')?.addEventListener('change',async e=>{
   const f=e.target.files[0]
   if(!f)return
   try{
     if(f.size>8192)throw Error()
     const value=JSON.parse(await f.text())
     if(root.isConnected&&confirm(t('importDisplay')+'?'))deviceView(value)
   }catch{error(Error('displayFileError'))}
 })
 for(const button of root.querySelectorAll('button[data-job]'))button.onclick=async()=>{
   try{
     const job=button.dataset.job
     if(job==='status')return await refresh()
     const input=root.querySelector('input')
     if(!input.value){input.focus();throw Error('password')}
     const current=input.value
     input.value=''
     button.disabled=true
     await send(job,{current})
     root.querySelector('[role=status]').textContent=t('maint_busy')
     for(const b of root.querySelectorAll('button'))b.disabled=true
     for(let i=0;i<60&&root.isConnected;i++){
       await new Promise(resolve=>setTimeout(resolve,1500))
       if(!root.isConnected)return
       try{
         const next=await send('status')
         if(next.result!=='busy'&&root.isConnected)return await refresh()
       }catch(e){
         if(!root.isConnected)return
         if(i===59)throw e
       }
     }
     if(root.isConnected)await refresh()
   }catch(e){if(root.isConnected){button.disabled=false;error(e)}}
 }
}
