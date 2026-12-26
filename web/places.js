// Derive a location only from a bounded, literal action. Never advance an absent
// character from a clock tick or infer an arrival from a plan.
const fold=s=>(s||'').trim().normalize('NFC').toLowerCase()
const trim=s=>(s||'').trim().replace(/[.!…]+$/u,'')
const clock=/^(?:[01]?\d|2[0-3])(?::[0-5]\d)? Uhr$/u
const later=/^(?:(eine?|zwei|drei|vier|\d{1,3}) (Stunden?|Minuten?) später|eine halbe Stunde später)$/iu
export function advance(line,previous){
 const words=trim(line).match(later)
 if(!words)return
 const value=trim(previous)
 if(!clock.test(value))return trim(line)
 const [h,m=0]=value.split(' ')[0].split(':').map(Number)
 const count=({ein:1,eine:1,zwei:2,drei:3,vier:4})[fold(words[1])]??Number(words[1])
 const total=h*60+m+(words[1]?count*(/^Stunde/iu.test(words[2])?60:1):30)
 if(total>=1440)return trim(line)+' (ab '+value+')'
 return Math.floor(total/60)+':'+String(total%60).padStart(2,'0')+' Uhr'
}
const endPlace=/(?:^| )(?:in den|in die|in das|in der|in dem|ins|im|zum|zur|nach|am|an den|ans|auf den|auf die|auf dem|auf der|auf das|aufs|bei der|beim|vor dem|vor der|den|die|das) ((?:[\p{Ll}-]+ )?\p{Lu}[\p{L}-]*)$/u
const dubious=/\b(?:nicht|nie|falls|bevor|später|morgen|gestern|damals|vielleicht|wenn|bald|gleich|erst|angeblich|künftig|vermutlich|will|wollen|möchte|soll|würde|könnte|werde|wird|werden|plane|plant)\b|[?]/iu
const idiom=/^(?:Wort|Gespräch|Detail|Plan|Falle|Sinn|Irre|Sache|Ruhe|Ende|Kopf|Herz|Hand|Auge|Leben|Gedanken|Blick|Schlaf|Richtung|Ruhestand|Bett|Arbeit|Gang der Dinge)$/iu
export const placeName=v=>trim(v).match(endPlace)?.[1]||trim(v)
export const samePlace=(a,b)=>!!a&&!!b&&fold(placeName(a))===fold(placeName(b))

// Furniture and fixtures are positions within the current scene. Keep a
// completed transition as its resulting pose, not a command to repeat it.
const fixture=/^(?:[\p{Ll}-]+ )?(?:Stuhl|Sessel|Sofa|Couch|Bett|Bank|[\p{L}-]+bank|Brunnen|Geländer|Laterne|Hocker|Boden|Fenster|Tür|Tisch|Schreibtisch|Lesetisch|Werkbank|Tresen|Regal|Schrank|Wand|Tafel|Theke)$/u
function position(text){
 // Relative directions never establish a destination or split the audience.
 // Drop the previous pose, retaining the current room and its occupants.
 const relative=text.match(/^([\p{L}’-]+(?: und [\p{L}’-]+)?) (?:geh[et]|gehen|trete|tritt|treten|laufe|läuft|laufen|weiche|weicht|weichen|rücke|rückt|rücken) (?:(?:etwas|langsam|vorsichtig|einen Schritt|ein Stück) )?(?:zur (?:Seite|Mitte)|an (?:die Seite|den Rand)|in die Mitte|nach (?:links|rechts|vorn|vorne|hinten|oben|unten))(?: aus)?(?:$|[, ]+und |,)/iu)
 if(relative)return {subject:relative[1],place:''}
 const rise=text.match(/^([\p{L}’-]+) (?:stehe|steht|stehen) (?:(?:vom|von der|aus dem) [\p{L}-]+ )?auf(?: und (.+))?$/iu)
 if(rise&&(!rise[2]||/^(?:gehe|geht|gehen)$/iu.test(rise[2])))return {subject:rise[1],pose:'steht',place:''}
 if(rise)text=rise[1]+' '+rise[2]
 const m=text.match(/^([\p{L}’-]+) (sitze|sitzt|sitzen|stehe|steht|stehen|liege|liegt|liegen|setze mich|setzt sich|lege mich|legt sich|gehe|geht|gehen|trete|tritt|treten|stelle mich|stellt sich) (?:jetzt |nun |wieder )?(am|ans|an den|an die|auf dem|auf der|auf den|auf die|auf das|aufs|im|ins|zum|zur|zu der|zu dem|vor dem|vor der|neben dem|neben der|neben den|neben die) (.+)$/iu)
 if(!m||!fixture.test(m[4])||/^zur Bank$/u.test(m[3]+' '+m[4]))return
 const prep=fold(m[3]).replace(/^zu der$/u,'zur').replace(/^zu dem$/u,'zum')
 const at=({zum:'am',zur:'an der',ans:'am','an den':'am','an die':'an der','auf den':'auf dem','auf die':'auf der','auf das':'auf dem',aufs:'auf dem',ins:'im','neben den':'neben dem','neben die':'neben der'})[prep]||prep
 const verb=/^(sitz|setz)/iu.test(m[2])?'sitzt':/^(lieg|leg)/iu.test(m[2])?'liegt':'steht'
 return {subject:m[1],place:m[4],pose:verb+' '+at+' '+m[4]}
}

// A duration or a return condition is evidence of absence, never an arrival.
// Only bind an adjacent pronoun to an unambiguous departure in this post.
export function absence(line,m,s,prior){
 if(m.private||m.thought||m.manualOnly||!m.participants||line.length>180||
   !['player','narrator','ooc'].includes(m.role)||/[?]|\b(?:nicht|vielleicht|angeblich|gestern|damals|vermutlich|wären|sollen|könnten|wohl)\b/iu.test(line))return
 const text=trim(line)
 const trip=text.match(/^(.+?) (?:ist|sind|bleibt|bleiben|fährt|fahren|verreist|verreisen) ((?:(?:noch |erst )?(?:bis |für |seit )?(?:[\p{L}\d-]+ ){1,4})?(?:auf (?:einer )?(?:Klassen(?:reise|fahrt)|Reise|Dienstreise|Exkursion|Fortbildung|Montage|Tour)|im (?:Urlaub|Ferienlager|Krankenhaus|Ausland|Schullandheim)|verreist|abwesend|unterwegs|außer Haus|weg))((?: (?:bis|für|nach|wegen|seit|in) [^,;]+?)?)(?:,? und ((?:komm|kehr)\p{L}* .+ zurück))?$/iu)
 // "in drei Tagen" is a deadline, "in die Werkstatt" a destination.
 const due=!trip&&text.match(/^(.+?) ((?:kommt|kommen|kehrt|kehren) (?:erst |frühestens )?(?:(?:am|sobald|wenn|nachdem|nächsten|nach der|nach dem) .+|(?:in|nach) (?:[\p{L}\d-]+ ){1,3}(?:Minuten?|Stunden?|Tagen?|Wochen?|Monaten?)|um \d{1,2}(?::\d\d)? Uhr|(?:Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag|morgen|übermorgen)(?: \p{L}+)?) (?:zurück|wieder)|(?:kommt|kommen|kehrt|kehren) (?:erst )?zurück, (?:wenn|sobald|nachdem) .+)$/iu)
 if(!trip&&!due)return
 if(trip&&/\b(?:morgen|bald|gleich|demnächst|später|erst ab|nächste\p{L}*)\b/iu.test(trip[2])&&!/\b(?:bis|seit|für)\b/iu.test(trip[2]))return
 const subject=(trip||due)[1]
 const ids=[]
 if(due&&prior&&/^(?:sie|beide|die beiden|er)$/iu.test(subject)){
   if(/beide/iu.test(subject)&&prior.ids.length!==2)return
   ids.push(...prior.ids)
 }else for(const token of subject.split(/ und |, /u)){
   const matches=s.cast.filter(c=>m.participants.includes(c.id)&&[c.name,c.name.split(' ')[0]].some(n=>fold(n)===fold(token)))
   if(matches.length!==1||ids.includes(matches[0].id))return
   ids.push(matches[0].id)
 }
 return {ids,reason:trip?trip[2]+trip[3]:'',due:due?.[2]||trip?.[4]||''}
}

// Weather modifies a scene. Remove it only from the location projection,
// never from a message, the opening text or an explicit place correction.
const weather=/(?:^|\s)(?:im|bei|bei dem|in der|unter|unter dem|unter einem|durch den|trotz|trotz des) (?:[\p{Ll}-]+(?:em|er|en|es|e) ){0,2}?(?:[\p{L}-]*(?:regen|schnee|nebel|wind|sturm|gewitter|wetter|hagel|sonnenschein|schneefall|schneegestöber)|sonne|hitze|kälte|dunkelheit|dämmerung|himmel)(?=[\s,.!…]|$)/giu
export function spatial(line){
 return line.replace(weather,' ').replace(/\s+([.!…,])/gu,'$1').trim().replace(/^,\s*/u,'').replace(/\s+/gu,' ')
   .replace(/^(stehen|sitzen|warten|sind|bleiben|gehen) (wir|alle|beide) /iu,'$2 $1 ')
}
export function openingPlace(line){
 const t=spatial(line)
 if(!/^(?:im|am|in|auf|bei|vor)\s+/iu.test(t))return ''
 const place=t.match(/^(?:[Ii]m|[Aa]m|[Ii]n (?:der|dem)|[Aa]uf (?:dem|der)|[Bb]ei (?:der|dem)|[Vv]or (?:dem|der)) (?:\p{Ll}[\p{L}-]* ){0,2}\p{Lu}[\p{L}-]*(?: (?:des|der) (?:\p{Ll}[\p{L}-]* )?\p{Lu}[\p{L}-]*)?/u)
 return place?.[0]||''
}
// Separate the setting from the clause around it. A future appointment,
// condition or quoted story is not evidence of the current time or location.
export function setting(line,m){
 if(m.private||m.thought||m.manualOnly||!['player','narrator'].includes(m.role)||
    /[?]|\b(?:nicht|kein\p{L}*|möchte|könnte|würde|war|wäre|wenn|gestern|morgen|damals|früher|lese|denke|erinnere|soll|werde|sage|frage|vielleicht|bevor|später|wollte|plane|bis|ab)\b/iu.test(line))return
 const text=trim(spatial(line))
 const clock=text.match(/(?:^|[\s,])(?:[Uu]m |[Gg]egen )?((?:[01]?\d|2[0-3])(?::[0-5]\d)? Uhr|(?:[01]?\d|2[0-3]):[0-5]\d)(?=$|[\s,.!–-])/u)
 const rest=(clock?text.replace(clock[0],' '):text).trim().replace(/^(?:[Ee]s ist (?:jetzt |bereits |schon )?|[,–-]\s*)/u,'').trim()
 const here=rest.match(/^(?:ich (?:bin|sitze|stehe|warte|gehe|laufe|befinde mich|spaziere)|wir (?:sind|sitzen|stehen|warten|gehen|laufen|befinden uns)|(?:bin|sitze|stehe|warte|gehe|laufe|spaziere) ich|(?:sind|gehen|warten|stehen) wir)(?: (?:allein|noch|jetzt|gerade|gemeinsam|zusammen|langsam)){0,2} (.+)$/iu)
 const area=here?here[1]:rest
 const place=openingPlace(area)
 const tail=area.slice(place.length).trim()
 const grounded=place&&(here||!tail||/^(?:sitze|stehe|bin|warte|gehe|laufe|spaziere) ich\b|^(?:ist es|sind wir|warten wir)\b/iu.test(tail))
 const stamp=clock&&(!rest||grounded||/^[Ee]s ist\b/u.test(text))?clock[1].replace(/(\d:\d\d)$/u,'$1 Uhr'):''
 if(!grounded&&!stamp)return
 return {place:grounded?place:'',when:stamp}
}
export function timeLabel(raw,t){
 const m=trim(raw)
 if(!clock.test(m))return raw
 const h=parseInt(m,10)
 return m+' · '+t(h<5||h>=22?'atNight':h<11?'inMorning':h<14?'atNoon':h<18?'inAfternoon':'inEvening')
}
export function journey(line,m,s){
 line=spatial(line)
 if(m.private||m.thought||m.manualOnly||!m.participants||line.length>180||dubious.test(line)||/\b(?:früher|zuvor|damals|erinner\p{L}*|hätte|sollte|nachher|demnächst|übermorgen)\b/iu.test(line))return
 const timed=trim(line).match(/^(?:Um|Jetzt um) ((?:[01]?\d|2[0-3])(?::[0-5]\d)? Uhr) (\p{L}+) ([\p{L}’-]+(?: und [\p{L}’-]+)?) (.+)$/u)
 let text=timed?timed[3]+' '+timed[2]+' '+timed[4]:trim(line).replace(/^(?:Jetzt|Nun|Dann|Anschließend|Gemeinsam|Zusammen|Danach) /u,'')
 text=text.replace(/^(gehen|geht|gehe|laufen|fahren|betreten|wechseln|tritt|treten|kommt|kommen|kehrt|kehren|läuft|erreichen) (wir|ich|alle|[\p{L}’-]+(?: und [\p{L}’-]+)?) (.+)$/u,'$2 $1 $3')
   .replace(/^(.+?) (geht|läuft|tritt|kehrt|kommt) (.+?) (?:hinein|herein|weiter|hinüber|hinaus)$/u,'$1 $2 $3')
   .replace(/^(.+?) (verlässt|verlasse|verlassen) (?:den|die|das) .+? und (?:geht|gehe|gehen|läuft|laufe|laufen|tritt|trete|treten) (.+)$/u,'$1 geht $3')
   .replace(/^(.+?) (geht|läuft|kommt|kehrt|tritt) (?:aus dem|aus der|vom|von der) (?:[\p{Ll}-]+ )?\p{Lu}[\p{L}-]+ (?=ins |in |zum |zur |nach )/u,'$1 $2 ')
   .replace(/ (wartet|sitzt|steht|arbeitet|wohnt) (?:der|die|mein|meine|unser|unsere) (?:[\p{Ll}-]+ )?\p{Lu}[\p{L}-]* (\p{Lu}[\p{L}’-]*)(?=$|,| und )/u,' $1 $2')
   .replace(/^(.+?) (?:gemeinsam |zusammen )?mit (mir|[\p{L}’-]+(?: und [\p{L}’-]+)?) ((?:in |ins |zum |zur |nach |auf |ans |an ).+)$/iu,(full,prefix,others,rest)=>{
     const parts=prefix.match(/^(.+?) (gehe|geht|laufe|läuft|fahre|fährt|trete|tritt|komme|kommt|kehre|kehrt)$/iu)
     return parts?parts[1]+' und '+(fold(others)==='mir'?'ich':others)+' '+parts[2]+' '+rest:full
   })
   .replace(/^(.+?) (gehen|laufen|fahren|treten|wechseln|wechselt|wechsel|wechsle) (?:gemeinsam |zusammen )?(?:aus der|aus dem|vom|von der) [\p{L}-]+ (?=ins |in |zum |zur |nach )/iu,'$1 $2 ')
   .replace(/^(.+?) (?:wechseln|wechselt|wechsel|wechsle|schlendern|schlender(t|e)|begeben uns|begeben sich) /iu,'$1 gehen ')
 // Strip a relational title only when its final token resolves to
 // one registered participant. Keep genitive room qualifiers intact.
 text=text.replace(/^(?:Mein|Meine|Unser|Unsere|Der|Die) \p{Lu}[\p{L}-]+ (\p{Lu}[\p{L}’-]+) (?=\p{Ll})/u,
   (full,name)=>s.cast.filter(c=>m.participants.includes(c.id)&&fold(c.name.split(' ')[0])===fold(name)).length===1?name+' ':full)
 const qualified=text.match(/(?:^| )(\p{Lu}[\p{L}-]*) (der|des|von der|von dem|vom) ((?:[\p{Ll}-]+ )?\p{Lu}[\p{L}-]*)(?=$| und |, )/u)
 if(qualified)text=text.replace(qualified[0],qualified[0].startsWith(' ')?' '+qualified[1]:qualified[1])
 // Resolve inverted descriptions and compound actions before parsing the
 // destination. A possessive identifies the room, not its current occupant.
 text=text.replace(/^(Im|In der|In dem|Am|Auf der|Auf dem) ((?:[\p{Ll}-]+ )?\p{Lu}[\p{L}-]*) (sitzt|sitze|steht|stehe|wartet|warte|arbeitet|arbeite|bin|ist|sind|sitzen|stehen) ([\p{L}’-]+)(?=$|,| und )/u,
   (_,prep,room,verb,actor)=>actor+' '+verb+' '+fold(prep)+' '+room)
   .replace(/^(.+?) (?:befinde mich|befindet sich|befinden uns|arbeite|arbeitet|arbeiten) (?=im |in der |in dem |am |auf der |auf dem )/iu,'$1 ist ')
   .replace(/^(.+?) (betrete|betritt|betreten|erreiche|erreicht|erreichen) (?=\p{Lu}[\p{L}’-]*s \p{Lu})/u,'$1 $2 das ')
   .replace(/^(.*?) (in|ins|im) (meinem|meine|mein|ihrem|ihre|ihr|seinem|sein|seine) (\p{Lu}[\p{L}-]*)/u,
     (whole,lead,prep,poss,noun)=>{
       const actor=lead.split(' ')[0]
       const candidates=[{...s.player,id:'player'},...s.cast].filter(c=>fold(actor)==='ich'?c.id===m.role:fold(c.name.split(' ')[0])===fold(actor))
       if(candidates.length!==1||/^mein/u.test(poss)!==(fold(actor)==='ich'))return whole
       const name=candidates[0].name.split(' ')[0]
       return lead+(/em$/u.test(poss)?' im ':' ins ')+name+(/[sxzß]$/iu.test(name)?'’':'s')+' '+noun
     })
   .replace(/ ((?:im|am|in der|in dem|ins|in die|in den|in das|auf dem|auf der|das|die|den|zum|zur) (?:[\p{Ll}-]+ |\p{Lu}[\p{L}’-]*(?:s|’) )?\p{Lu}[\p{L}-]*)(?:, | und | am | an der | vor dem | auf dem | neben dem | beim ).+$/u,' $1')
 const hearing=text.match(/^([\p{L}’-]+) (?:steht |bleibt |wartet )?((?:(?:vor|hinter|neben|in|an) (?:der|dem)|im|am|auf dem|auf der) (?:[\p{L}-]+ )?[\p{L}-]+|draußen|nebenan) (?:stehen )?(?:und )?(?:lauscht|hört (?:uns |mir |dem Gespräch |alles |unser Gespräch )?(?:zu|mit))$/iu)
 const spot=hearing?{subject:hearing[1],place:hearing[2]}:position(text)
 const travel=text.replace(/^([\p{L}’-]+) (?:stehe|steht|stehen) (?:(?:vom|von der|aus dem) [\p{L}-]+ )?auf und (?=geh|lauf|betret|betritt|verlass|verlässt)/iu,'$1 ')
 const move=spot?null:travel.match(/^(.+?) (gehe|geht|gehen|laufe|läuft|laufen|fahre|fährt|fahren|betrete|betritt|betreten|komme|kommt|kommen|kehre|kehrt|kehren|trete|tritt|treten|verlasse|verlässt|verlassen|bin|ist|sind|bleibe|bleibt|bleiben|erreiche|erreicht|erreichen|stehe|steht|stehen|sitze|sitzt|sitzen|warte|wartet|warten) (.+)$/iu)
 if(!move&&!spot)return
 const subject=spot?.subject||move[1].replace(/ (?:gemeinsam|zusammen)$/iu,'')
 let back=false,exit=false,stationary=true,detail=true,place=spot?.place,pose=spot?.pose
 if(move){
   const [,,verb,tail]=move
   back=/\b(?:zurück|wieder da|herein)\b/iu.test(tail)
   const rest=tail.replace(/^(?:(?:nun|jetzt|gemeinsam|zusammen|allein|alleine|gerade|wieder|zurück) )+/iu,'').replace(/ (?:zurück|angekommen)$/iu,'')
   exit=/^verlass|^verlässt/iu.test(verb)||/^(?:hinaus|davon|fort|weg|raus)$/iu.test(rest)
   detail=/^(?:steh|sitz|wart)/iu.test(verb)&&/^(?:am|vor dem|vor der|beim|an der|auf dem|auf der) /iu.test(rest)
   stationary=detail||/^(?:bin|ist|sind|bleibe|bleibt|bleiben|steh\p{L}*|sitz\p{L}*|wart\p{L}*)$/iu.test(verb)
   const dest=rest.match(/^(?:im|ins|in der|in die|in das|das|die|den) (\p{Lu}[\p{L}’-]*(?:s|’) \p{Lu}[\p{L}-]*)$/u)||rest.match(endPlace)
   if(dest&&dest.index!==0||dest&&idiom.test(dest[1]))return
   if(dest&&fixture.test(dest[1])&&!/^zur Bank$/u.test(rest))detail=true
   if(!dest&&!(back&&/^(?:zurück|da|hier|herein)$/iu.test(rest))&&!(exit&&/^(?:hinaus|davon|fort|weg|raus)$/iu.test(rest)))return
   if(stationary&&dest&&!/^(?:im|am|in der|in dem|auf dem|auf der|beim|bei der|vor dem|vor der) /iu.test(rest))return
   if(!exit&&!stationary&&dest&&/^(die|das|den) /iu.test(rest)&&!/^betre|^betritt|^erreich/iu.test(verb))return
   // A stationary landmark can describe a position without proving a move.
   if(detail&&stationary&&dest&&!exit){
     const stance=/^wart/iu.test(verb)?'wartet':/^sitz/iu.test(verb)?'sitzt':'steht'
     pose=stance+' '+rest
   }
   place=exit?'':dest?.[1]||''
   if(qualified&&place.split(' ').at(-1)===qualified[1])place+=' '+qualified[2]+' '+qualified[3]
 }
 const cast=s.cast.filter(c=>m.participants.includes(c.id))
 const people=[{name:s.player.name,id:'player'},...cast]
 const group=/^(wir|wir alle|alle|die Gruppe|wir beide)$/iu.test(subject)
 const ids=[]
 if(group){
   if(!['player','narrator','ooc'].includes(m.role))return
   ids.push('player',...cast.filter(c=>m.seen?.includes(c.id)).map(c=>c.id))
   if(/^wir beide$/iu.test(subject)&&ids.length!==2)return
 }else for(const token of subject.split(/ und |, /u)){
   const label=fold(token.replace(/^(?:Der|Die|der|die) /u,'').replace(/^(erste|zweite|dritte|vierte) (.+)$/u,
     (_,rank,n)=>n+' '+(['erste','zweite','dritte','vierte'].indexOf(rank)+1)))
   const found=people.filter(c=>label==='ich'?c.id===m.role:
     fold(c.name)===label||fold(c.name.split(' ')[0])===label||m.labels?.[c.id]?.includes(label))
   if(found.length!==1||ids.includes(found[0].id))return
   ids.push(found[0].id)
 }
 if(!['player','narrator','ooc'].includes(m.role)&&(ids.length!==1||ids[0]!==m.role))return
 if(ids.some(id=>id===m.visit?.id&&!(m.visit.type==='exit'&&place&&!detail&&!stationary)||id===s.pendingGuest?.id&&s.messages[s.pendingGuest.source]===m))return
 return {ids,group,back,exit,stationary,detail,when:timed?.[1],place,pose,hearing:hearing?.[2]}
}

// Use the existing journal fields and the existing per-source history. Offstage
// entries carry only their last witnessed place and time, never an itinerary.
export function locations(s,fields,trace,viewer){
 const value=k=>fields.get(k)?.text
 const scene=()=>placeName(value('place'))
 const stamp=()=>['date','when'].map(k=>trim(value(k))).filter(Boolean).join(' · ')
 const put=(id,place,away,source,at,when=stamp(),last=false)=>{
   const key='where:'+id
   const c=id==='player'?s.player:s.cast.find(c=>c.id===id)
   if(!c)return
   const entry={key,text:place,away,when,at,source,last,forced:source==='manual'}
   fields.set(key,entry)
   if(trace&&Number.isInteger(source)&&!last&&place)trace.push(entry)
 }
 function manual(k,v,at){
   const id=k.slice(6)
   // An editorial correction to a person's location is not public dialogue.
   if(viewer&&viewer!=='player'&&viewer!=='narrator'&&viewer!==id)return
   put(id,v.text||'',!v.here,'manual',at,v.when??stamp())
 }
 function apply(move,m,i){
   const at=i==='opening'?0:i+1
   const {ids,back,exit,place,group,stationary,detail}=move
   const here=scene()
   if(move.hearing){
     for(const id of ids)if(id!=='player'){
       put(id,move.hearing,false,i,at)
       fields.get('where:'+id).hearing=true
     }
     return
   }
   if(detail){
     for(const id of ids)if(id==='player'||m.seen?.includes(id)){
       if(fields.get('where:'+id)?.away||fields.get('where:'+id)?.hearing)continue
       put(id,place||here,false,i,at)
       if(move.pose)fields.get('where:'+id).pose=move.pose
     }
     return
   }
   if(ids.includes('player')){
     for(const [key,item] of fields)if(key.startsWith('where:')&&item.away&&!item.last&&!item.reason&&samePlace(item.text,place))put(key.slice(6),place,false,i,at)
     for(const id of ids)if(id!=='player'&&(!fields.get('where:'+id)?.away||back))put(id,place,false,i,at)
     if(place)put('player',place,false,i,at)
     if(!group&&!stationary&&!samePlace(here,place))for(const id of m.seen||[]){
       const prior=fields.get('where:'+id)
       if(!ids.includes(id)&&!prior?.away&&!samePlace(prior?.text,place))put(id,here,true,i,at,stamp(),true)
     }
     return
   }
   for(const id of ids){
     const old=fields.get('where:'+id)
     if(stationary&&!back&&i!=='opening'&&m.role===id&&here&&!samePlace(place,here))continue
     const present=m.seen?.includes(id)||m.role==='ooc'&&!old?.away
     const returning=back&&(!place||!here||samePlace(place,here))||samePlace(place,here)
     if(!present&&!returning&&!(m.role==='player'&&stationary&&!old?.reason))continue
     if(stationary&&!back&&!here&&!old&&!exit){put(id,place,false,i,at);continue}
     const away=exit||!returning
     const name=place||(exit?old?.text||here:here)
     if(old&&old.away===away&&samePlace(old.text,name)&&stationary)continue
     put(id,name,away,i,at,stamp(),exit)
   }
 }
 function shared(source,at,place){
   if(source==='opening')return
   for(const [key,item] of fields)if(key.startsWith('where:')&&!item.away)
     fields.set(key,{...item,text:place||'',pose:undefined,hearing:false,when:stamp(),at,source,forced:false})
 }
 function visit(m,i){
   if(!m.visit||m.private)return
   const {id,type}=m.visit
   const prior=fields.get('where:'+id)
   if(type==='exit'&&prior?.source===i&&prior.away&&prior.text)return
   if(type==='enter'&&!scene()&&!prior?.away)return
   put(id,scene(),type==='exit',i,i+1,stamp(),true)
 }
 function absent(info,i){
   for(const id of info.ids){
     const old=fields.get('where:'+id)
     if(!info.reason&&!old?.away)continue
     if(info.reason)put(id,'',true,i,i==='opening'?0:i+1)
     const item=fields.get('where:'+id)
     if(info.reason)item.reason=info.reason
     if(info.due){item.due=info.due;item.dueSource=i}
   }
 }
 return {manual,apply,shared,visit,absent}
}
