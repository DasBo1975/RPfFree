// Untrusted media stays in memory. Do not mount archives or resolve asset URLs.
export const MB=1024*1024
export function check(ok,code='badExchange'){if(!ok)throw Error(code)}
export const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b)
export function bytes(s){
 check(typeof s==='string'&&s.length>0&&s.length<=12*MB&&/^[A-Za-z0-9+/]+={0,2}$/.test(s))
 return Uint8Array.from(atob(s),x=>x.charCodeAt(0))
}
const table=Uint32Array.from({length:256},(_,i)=>{
 for(let j=0;j<8;j++)i=i&1?(i>>>1)^0xedb88320:i>>>1
 return i
})
export function crc(b){
 let x=-1
 for(const n of b)x=table[(x^n)&255]^(x>>>8)
 return (~x)>>>0
}
function dimensions(w,h){
 check(w>0&&h>0&&w<=8192&&h<=8192&&w*h<=16777216,'badPicture')
}
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength)
export function png(b){
 const v=view(b),chunks=new Map()
 chunks.pixels=[b.subarray(0,8)]
 chunks.assets=new Map()
 chunks.credits={}
 check(v.getUint32(0)===0x89504e47&&v.getUint32(4)===0x0d0a1a0a,'badPicture')
 let data=false
 for(let i=8,count=0;i+12<=b.length&&count++<4096;){
   const size=v.getUint32(i),end=i+8+size,type=decode(b.subarray(i+4,i+8))
   check(end+4<=b.length&&crc(b.subarray(i+4,end))===v.getUint32(end),'badPicture')
   if(i===8){
     check(type==='IHDR'&&size===13)
     dimensions(v.getUint32(16),v.getUint32(20))
   }else check(type!=='IHDR'&&type!=='acTL','badPicture')
   if(type==='IDAT')data=true
   if(['IHDR','PLTE','tRNS','IDAT','IEND','sRGB','gAMA','cHRM','pHYs','sBIT','bKGD'].includes(type))chunks.pixels.push(b.subarray(i,end+4))
   if(type==='tEXt'){
     const slice=b.subarray(i+8,end),zero=slice.indexOf(0)
     if(zero>0&&zero<=79){
       const tag=String.fromCharCode(...slice.subarray(0,zero)).toLowerCase()
       const value=slice.subarray(zero+1)
       if(tag.startsWith('chara-ext-asset_:')){
         const path=decode(slice.subarray(0,zero)).slice('chara-ext-asset_:'.length)
         check(!chunks.assets.has(path)&&chunks.assets.size<100)
         chunks.assets.set(path,value)
       }
       if(['author','copyright','license','artist','source'].includes(tag)){
         check(value.length<=65536)
         chunks.credits[tag]=new TextDecoder('latin1').decode(value)
       }
       if(['ccv3','chara','aicc','aicc_card'].includes(tag)){
         check(!chunks.has(tag))
         chunks.set(tag,slice.subarray(zero+1))
       }
     }
   }
   if(type==='IEND'){
     check(data&&!size&&end+4===b.length,'badPicture')
     return chunks
   }
   i=end+4
 }
 throw Error('badPicture')
}
export function dataUrl(b,type){
 let s=''
 for(let i=0;i<b.length;i+=16384)s+=String.fromCharCode(...b.subarray(i,i+16384))
 return 'data:image/'+type+';base64,'+btoa(s)
}
export async function artwork(b,type,meta={}){
 const preview=await picture(b,type)
 let original=b,rights=meta.credits
 if(type==='png'){
   const parts=png(b)
   original=new Uint8Array(await new Blob(parts.pixels).arrayBuffer())
   rights={...parts.credits,...rights}
 }
 return {preview,asset:{...meta,credits:rights||{},original:dataUrl(original,type)}}
}
function raster(b,type){
 const v=view(b)
 if(type==='png')return png(b)
 if(type==='webp'){
   check(decode(b.subarray(0,4))==='RIFF'&&v.getUint32(4,true)+8===b.length&&decode(b.subarray(8,12))==='WEBP','badPicture')
   const fmt=decode(b.subarray(12,16))
   if(fmt==='VP8 ')return dimensions(v.getUint16(26,true)&16383,v.getUint16(28,true)&16383)
   if(fmt==='VP8L')return dimensions(1+(v.getUint32(21,true)&16383),1+((v.getUint32(21,true)>>>14)&16383))
   check(fmt==='VP8X'&&!(b[20]&2),'badPicture')
   return dimensions(1+(v.getUint32(24,true)&0xffffff),1+(v.getUint32(27,true)&0xffffff))
 }
 check(type==='jpeg'&&v.getUint16(0)===0xffd8&&v.getUint16(b.length-2)===0xffd9,'badPicture')
 for(let i=2;i+8<b.length;){
   check(b[i]===255&&b[i+1]!==218,'badPicture')
   if([192,193,194].includes(b[i+1]))return dimensions(v.getUint16(i+7),v.getUint16(i+5))
   i+=2+v.getUint16(i+2)
 }
 throw Error('badPicture')
}
export async function picture(b,type){
 check(b.length<=8*MB,'badPicture')
 raster(b,type)
 const bmp=await createImageBitmap(new Blob([b],{type:'image/'+type}))
 try{
   dimensions(bmp.width,bmp.height)
   const canvas=document.createElement('canvas'),s=Math.min(1,768/Math.max(bmp.width,bmp.height))
   canvas.width=Math.max(1,Math.round(bmp.width*s))
   canvas.height=Math.max(1,Math.round(bmp.height*s))
   canvas.getContext('2d').drawImage(bmp,0,0,canvas.width,canvas.height)
   return canvas.toDataURL('image/webp',.94)
 }finally{bmp.close()}
}

// Strict subset of ZIP. Only inflate card.json and referenced images.
// Bound actual streamed output as well as advertised directory sizes.
export async function archive(b){
 const v=view(b),u=i=>v.getUint32(i,true),w=i=>v.getUint16(i,true)
 const end=b.length-22
 check(end>=0&&u(end)===0x06054b50&&!w(end+20)&&!u(end+4),'badArchive')
 const count=w(end+10),start=u(end+16),files=new Map(),names=new Set(),regions=[]
 check(count&&count<=100&&count===w(end+8)&&start+u(end+12)===end,'badArchive')
 let i=start,total=0
 for(let n=0;n<count;n++){
   check(i+46<=end&&u(i)===0x02014b50&&!w(i+34),'badArchive')
   const flags=w(i+8),method=w(i+10),sum=u(i+16),len=u(i+20),size=u(i+24),off=u(i+42)
   const path=decode(b.subarray(i+46,i+46+w(i+28)))
   check(path.length<=240&&path.replace(/\/$/,'').split('/').every(x=>x&&x!=='.'&&x!=='..')&&
     !/[\\:\x00-\x1f]/u.test(path)&&!names.has(path.toLowerCase())&&(w(i+40)&0xf000)!==0xa000,'badArchive')
   names.add(path.toLowerCase())
   check(!(flags&~0x080e)&&[0,8].includes(method)&&size<=8*MB&&(total+=size)<=32*MB&&size<=Math.max(65536,len*160),'badArchive')
   check(off+30<=start&&u(off)===0x04034b50&&w(off+6)===flags&&w(off+8)===method&&
     decode(b.subarray(off+30,off+30+w(off+26)))===path,'badArchive')
   if(!(flags&8))check(u(off+14)===sum&&u(off+18)===len&&u(off+22)===size,'badArchive')
   const p=off+30+w(off+26)+w(off+28)
   check(p+len<=start&&!regions.some(([a,z])=>off<z&&p+len>a),'badArchive')
   regions.push([off,p+len])
   files.set(path,async()=>{
     let output=b.subarray(p,p+len)
     if(method===8){
       const stream=new Blob([output]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
       output=new Uint8Array(size)
       let used=0
       for await(const part of stream){
         check(used+part.length<=size,'badArchive')
         output.set(part,used);used+=part.length
       }
       check(used===size,'badArchive')
     }
     check(output.length===size&&crc(output)===sum,'badArchive')
     return output
   })
   i+=46+w(i+28)+w(i+30)+w(i+32)
 }
 check(i===end&&(files.has('card.json')||files.has('manifest.json')),'badArchive')
 return files
}
