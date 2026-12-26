import {newId} from './ids.js'
// Model output can only propose one bounded, story-local change. Never execute commands.
const key=s=>s.trim().replace(/\s+/g,' ').normalize('NFKC').toLowerCase()
const first=s=>key(s).split(' ')[0]
const tag=/\[\s*(?:ENTER|EXIT)\b/i
const occupation=/\b(Paketbotin|Paketbote|Postbotin|Postbote|Lieferantin|Lieferant|Kurierin|Kurier|Kellnerin|Kellner|Taxifahrerin|Taxifahrer|Briefträgerin|Briefträger|Polizistin|Polizist|Besucherin|Besucher|Fahrerin|Fahrer|Bote|Botin)\b/iu
export function guestMode(s){
  return ['auto','confirm'].includes(s.guests)?s.guests:'off'
}
export function visitorCue(s,text){
  return guestMode(s)!=='off'&&s.narrator==='auto'&&
    /(?:klingel[tn]|klopft|klopfen|türglocke|türklingel|tritt herein|betritt|kommt herein|steht (?:vor|an) der (?:haus)?tür|doorbell|knock(?:s|ing)? (?:on|at)|walks in)/iu.test(text)
}
export function prose(text){
  // A marker may arrive across multiple stream chunks.
  return text.split(tag,1)[0].replace(/\[\s*(?:E(?:N(?:T(?:E(?:R)?)?)?|X(?:I(?:T)?)?)?)?$/i,'').trimEnd()
}
function matches(c,name){
  return [c.name,c.job,c.family,c.baseName].some(n=>n&&(key(n)===key(name)||first(n)===key(name)))
}

// Candidates are suggestions, never cast mutations. Consume a name only
// in an introduction, an actor position or an explicit spoken salutation.
const filler=/^(?:ich|du|er|sie|es|ihr|wir|man|alle|beide|niemand|jemand|der|die|das|ein|eine|heute|morgen|jetzt|dann|dort|hier|draußen|drinnen|nebenan|später|bitte|danke|ja|nein|also|ach|hey|hallo|hi|moin|servus|willkommen|entschuldigung|verzeihung|entschuldigt|na|nun|gut|klar|okay|ok|warte|komm|stopp|vorsicht|hilfe|warum|wer|was|wo|wie|wann|falls|aber|wenn|übrigens|erzähler|narrator|spieler|player|ooc)$/iu
const possible=n=>n&&!filler.test(n)&&/^\p{Lu}[\p{L}’'-]{1,39}$/u.test(n)
// Public contact is not the same as scenery. Do not assign an ID to a crowd.
// Counted groups can be selected together. Never guess the size of a crowd.
const groups=new Map(Object.entries({
 Frauen:'Frau',Männer:'Mann',Personen:'Person',Leute:'Person',Menschen:'Person',Reisenden:'Reisende',
 Reisende:'Reisende',Fremden:'Fremde',Fremde:'Fremde',Unbekannten:'Unbekannte',Unbekannte:'Unbekannte',
 Gäste:'Gast',Gästen:'Gast',Männern:'Mann',Leuten:'Person',Besuchern:'Besucher',Händlern:'Händler',Passantinnen:'Passantin',Wanderern:'Wanderer',Fischern:'Fischer',Technikern:'Techniker',Arbeitern:'Arbeiter',Reitern:'Reiter',Besucher:'Besucher',Passanten:'Passant',Wanderer:'Wanderer',
 Händler:'Händler',Händlerinnen:'Händlerin',Wachen:'Wache',Fischer:'Fischer',Fahrgäste:'Fahrgast',
 Techniker:'Techniker',Arbeiter:'Arbeiter',Soldaten:'Soldat',Matrosen:'Matrose',Piloten:'Pilot',
 Kundinnen:'Kundin',Kunden:'Kunde',Nachbarn:'Nachbar',Reiter:'Reiter',Gestalten:'Gestalt',Boten:'Bote'
}))
const persons=new Set([...groups.values(),'Fremder','Unbekannter','Reisender','Passantin','Besucherin','Pilotin','Technikerin','Kollegin','Kollege','Gast','Wächter','Wächterin','Fahrerin','Fahrer','Helferin','Helfer','Frau','Mann','Kind','Kapitän','Ärztin','Arzt','Lehrling','Schützling','Flüchtling','Häftling','Zwilling','Jüngling','Prüfling'])
const personal=n=>persons.has(n)||occupation.test(n)||/(?:istin|erin|mann|frau|meister|wächter|führer|arbeiter|soldat)$/u.test(n)
const countOf={beiden:2,beide:2,zwei:2,drei:3,vier:4,2:2,3:3,4:4}
const contact=/\b(?:ich (?:spreche|rede|unterhalte mich|begrüße|grüße|frage|bitte|treffe|wende mich|rufe)|wir (?:sprechen|fragen|begrüßen|treffen)|(?:spricht|sprechen|grüßt|grüßen|begrüßt|begrüßen|fragt|fragen|ruft|rufen|wendet sich|wenden sich|tritt|treten) (?:mich|uns|dich|euch|mir|dir|an mich|an dich|an uns|auf mich|auf dich|zu mir|zu dir|zu uns)|(?:du|ihr) (?:sprichst|sprecht|begrüßt|fragst|fragt)|hallo ihr|entschuldigt|guten tag ihr)\b/iu
const unreal=/\b(?:nicht|niemand|nie|kein\p{L}*|möchte|würde|könnte|werde|wollte|vielleicht|wenn|falls|plane|überlege|morgen|damals|gestern)\b/iu
const abstract=/^(?:Kontakt|Gruppe|Menge|Menschenmenge|Publikum|Passantenstrom|Ansammlung|Masse|Leute|Team|Hintergrund)$/u
export const roomNoun=n=>/(?:raum|saal|halle|zimmer|keller|kammer|büro|werkstatt|küche|archiv|korridor|labor|gebäude|bahnhof|station|bibliothek|flur|garten|hof|balkon|terrasse|lager|platz|markt|hafen|taverne|kantine|garage|scheune|kabine|schleuse)$/iu.test(n)
function mentioned(text,phrases){
 const labels=[]
 text=text.replace(/\b(?:die|den|der|mit den) (?:beiden?|zwei|drei|vier|[234])\b/giu,m=>m.split(' ').at(-1))
 for(const m of text.matchAll(/\b([Zz]wei|[Dd]rei|[Vv]ier|[Bb]eide[n]?|[234]|[Ee]in(?:e|em|en|er)?|[Dd]e[nmr]|[Dd]ie) (?:[\p{Ll}-]+e[nrs]? ){0,3}(\p{Lu}[\p{L}-]+)(?![\p{L}-])/gu)){
   const n=m[2],count=countOf[key(m[1])]
   const add=job=>{
     labels.push(job)
     if(!phrases)return
     // Restrict the model-facing phrase to the role and visible identifiers.
     const accessory=text.slice(m.index+m[0].length).match(/^ (?:mit|in) (?:(?:dem|der|einem|einer) )?(?:(?:rot|blau|gelb|grün|schwarz|weiß|braun|grau|dunkel|hell|golden|silbern|violett|orange|gestreift|kariert)e[nmrs]? ){0,2}[\p{L}-]*(?:hut|mantel|schal|jacke|mütze|uniform|kleid|hemd|tasche|brille|kappe|haaren|haar|bart|weste|umhang|helm|stiefeln|tuch)\b/iu)?.[0]
     const bare=m[0].split(' ').filter((x,i,a)=>i===0||i===a.length-1||/^(?:weitere|andere|zweite|neue|dritte|große|kleine|blonde|grauhaarige|vermummte|maskierte|bärtige|dunkle|helle)\p{L}*$/u.test(x)).join(' ')
     phrases.push((bare+(accessory||'')).slice(0,88))
   }
   if(abstract.test(n)&&!count||roomNoun(n))continue
   const job=groups.get(n)||(/innen$/u.test(n)?n.slice(0,-3):n)
   if(!personal(job)&&!groups.has(n))continue
   if(!count&&/^(?:den|einen|einem)$/iu.test(m[1])&&/^(?:Fremden|Reisenden|Unbekannten)$/u.test(n)){
     if(!/^\s+\p{Lu}/u.test(text.slice(m.index+m[0].length)))add(job+'r')
     continue
   }
   if(!count&&groups.has(n)&&job!==n&&!/^(?:E|e)in/u.test(m[1]))continue
   // A noun after a counted plural may be an object of the verb.
   // Preserve the name guard for a singular role or an explicit list of names.
   const rest=text.slice(m.index+m[0].length)
   if(/^\s+\p{Lu}[\p{L}-]+/u.test(rest)&&(!count||/^\s+\p{Lu}[\p{L}-]+(?:,| und| oder)\s+\p{Lu}/u.test(rest)))continue
   for(let i=0;i<(count||1);i++)add(job)
 }
 return labels.slice(0,5)
}
// An unspecified group stays a selection, never an inferred head count.
// A description can establish a referent. Only a separate contact cue activates it.
const collective=/\b(?:(?:[\p{L}-]*gruppe|trupp|team|pärchen|duo)(?![\p{L}-])|(?:die|der|eine|einer) (?:kleine[n]? |gesellige[n]? )?runde|die leute|den leuten|(?:ein paar|mehrere[n]?|einige[n]?) (?:personen|menschen|leute[n]?|gäste[n]?|fremde[n]?|reisende[n]?))\b/iu
const crowd=/\b(?:menschenmenge|menschenmasse|publikum|menge|masse|gedränge|passantenstrom|zuschauermenge|menschenauflauf|schar|hunderte|dutzende)\b/iu
const indirect=/\b(?:frage mich|ich (?:denke|lese|erinnere|träume|stelle mir vor|beobachte[,]? wie|sehe[,]? wie)|im buch|im fernsehen|auf dem bild|in der ferne|im hintergrund)\b/iu
const boundary=/\b(?:verlassen|verlässt|verlasse|betrete|wechsle|verschwinden|verschwunden|gehe (?:ins|weg|weiter)|nicht mehr da|allein zurück|stunden später|am nächsten)\b/iu
const exchange=/\b(?:(?:fange|fangen|beginne|beginnen) (?:an,? )?(?:(?:mich |uns )?mit [^.!?]{1,60} )?zu (?:unterhalten|reden|plaudern|sprechen)|ins gespräch (?:komm|verwick)|ins plaudern (?:komm|gerat)|(?:gespräch|unterhaltung|kontakt|dialog|smalltalk) (?:mit|an|auf|beginn|start|eröffn)|plaudere mit|unterhalte mich mit|spreche .{1,80} an|sage (?:hallo|guten tag)|stelle (?:mich|uns) .{0,55}vor|lade .{1,55} ein|spricht (?:dich|mich|uns) an)/iu
const approach=/\b(?:setz\p{L}* (?:mich|uns|dich)|gesell\p{L}* (?:mich|uns|dich)|(?:gehe|trete|komme|gegangen|gekommen|gehst) (?:an|zu|auf|näher)|(?:stehe|sitze|stehst|sitzt) (?:neben|bei|gegenüber)|wende mich|trete näher|stelle mich (?:zu|neben))\b/iu
const salutation=/^(?:hallo|hi|hey|moin|servus|grüß(?:t)? (?:euch|dich|gott)|guten (?:tag|abend|morgen)|tag zusammen|entschuldig(?:ung|e|t|en sie)|verzeihung|seid gegrüßt|schönen (?:guten )?(?:tag|abend|morgen)|darf ich|kann ich|ist (?:hier|da|der platz)|ist noch|habt ihr|haben sie|könnt ihr|können sie)\b/iu
const greeting=text=>salutation.test(text.trim().replace(/^[„"“«»\s]+/u,''))
function referent(line){
 if(crowd.test(line)||indirect.test(line))return
 // People discussed with someone else are not conversation partners.
 line=line.replace(/\s+(?:über|nach)\s+.*/iu,'').replace(/\s+von\s+(?!zwei|drei|vier|[234]).*/iu,'')
 const labels=mentioned(line)
 if(labels.length)return {labels}
 if(/\b(?:jemand|jemanden|jemandem|eine[nmr]? unbekannte[nmr]? person)\b/iu.test(line))return {labels:['Person']}
 if(/\b(?:ein(?:em|en)?|das|dem) (?:paar|duo|pärchen)(?!\s+\p{Lu})\b/u.test(line))return {labels:['Person','Person']}
 if(/\b(?:mehrere[n]?|ein paar|einige[n]?|ein paar der|eine handvoll|die|den) (?:[\p{L}-]+e[n]? ){0,3}(?:menschen|personen|leuten?|reisenden?|gästen?|fremden?|unbekannten?|männern?|frauen|jugendlichen?|passanten|gestalten|wanderern?|händlern?)\b/iu.test(line))return {uncounted:true}
 if(collective.test(line)||/\b(?:die|den|mit|zu) (?:anderen|fremden|reisenden|unbekannten|personen|gästen|männern|frauen)\b/iu.test(line))return {uncounted:true}
}
// Rebuild the encounter from public evidence. No second conversation log or
// model request. A participant and an interaction are independent observations.
const depth=24
const blocked=m=>!m||m.private||m.circle||m.thought||m.limits||m.silent||m.ignoreMemory||m.contacts||m.visit||m.declinedContact||
 !['player','narrator'].includes(m.role)||!m.text||/flüster|^nur (?:für|an) |^\/|^ooc\b/iu.test(m.text)
const distant=/\b(?:am folgetag|später am|wochen später|inzwischen woanders|zurück zu hause|auf dem rückweg|sind weg|geht davon|gehen davon|verschwinde[nt]?|entferne mich|gehe nach hause|gehen weiter|lasse .{1,40} zurück)\b/iu
const quote=/„[^“”]*[“”]|"[^"]*"|»[^«]*«|«[^»]*»|“[^”]*”/gu
const dialogue=text=>text.replace(/\*[^*]*\*/gu,' ').trim()
const direct=/\b(?:[Dd]ich|[Dd]u|[Dd]ir|[Dd]ein\p{L}*|euch|euer|eure\p{L}*)\b|\b(?:Sie|Ihnen|Ihr\p{L}*)\b/u
const plural=/\b(?:ihr|euch|beide[n]?|zusammen|miteinander|allerseits|alle|anderen|leute)\b/iu
const bystander=/\b(?:untereinander|einander|miteinander|sich gegenseitig|am telefon|ins telefon|vor mich hin|zu mir selbst|denke ich|frage ich mich)\b/iu
const plan=/\b(?:möchte|würde|könnte|werde|wollte|vielleicht|wenn|falls|plane|überlege|damals|gestern|niemand)\b/iu
const recipient=/\b(?:sie|ihnen|ihm|ihn|ihr|euch|alle|beide[n]?|zusammen|leute|dazu|runde|gruppe|anwesenden)\b/iu
const towardMe=/\b(?:dir|dich|euch|mir|mich|uns|(?:dein|mein|eur)\p{L}* (?:gruß|frage|worte|ansprache|hand|arm|weg|blick))(?!\p{L})/iu
const answer=/\b(?:antwort|erwider|entgegn|reagier|zurückgrüß|verweiger|schweig|zöger|schüttel|nick|lächel|wink|grins|sag|frag|ruf|flüster)\p{L}*/iu
const gesture=/\b(?:reich|übergeb|übergib|geb|gib|biet|zeig|halt|hält|tipp|berühr|drück|schieb|werf|wirf|leg|wink|nick|lächel|deut|helf|hilf|pack|greif|versperr|blockier|konfrontier|bedroh|forder|stopp|stell|streck|tausch|zwing|zieh|stoß|stöß|schieb|sprich|sprech|grüß|begrüß|wend|tret|tritt|klopf)\p{L}*/iu
const speechAct=/\b(?:ich|wir|du|ihr|und|dann|daraufhin|dabei|anschließend|nun|jetzt) (?:sie |ihn |ihnen |mich |uns )?(?:sprech(?:e|en)|red(?:e|en)|begrüß(?:e|en)|grüß(?:e|en)|frag(?:e|en)|bitt(?:e|en)|sag(?:e|en) (?:zu|ihnen|ihr|ihm)|wend(?:e|en) (?:mich|uns) an|unterhalte(?:n)? (?:mich|uns) mit|(?:beginn|fang|start|eröffn|such|knüpf|nehm)\p{L}* [^.!?]{0,80}\b(?:gespräch|unterhaltung|kontakt|dialog|smalltalk)|komm\p{L}* [^.!?]{0,80}\bins gespräch)\b/iu
function socialCue(text){
 const words=dialogue(text)
 return !!words&&!indirect.test(words)&&!bystander.test(words)&&
   (greeting(words)||direct.test(words)||plural.test(words)||/[?!]["“”«»]?$/.test(words))
}
const many=ref=>ref?.uncounted||ref?.labels?.length>1
// An anchor addresses one public mention, never an identity inferred from
// a profession. Re-read only that source, never store transcript excerpts.
function partsOf(text){
 return prose(text).replace(quote,' ').replaceAll('*',' ').replace(/\s+/g,' ').trim().split(/(?<=[.!?;])\s+/u)
}
export function contactProof(s,anchor,draft=''){
 if(!anchor)return
 const {at,part,slot}=anchor
 const m=at===-1?{role:'player',text:s.scene}:at===s.messages.length?{role:'player',text:draft}:s.messages[at]
 if(!m||blocked({...m,contacts:undefined}))return
 const line=partsOf(m.text)[part]
 if(!line)return
 const phrases=[]
 mentioned(line,phrases)
 const trait=phrases[slot]||''
 const start=Math.max(0,line.indexOf(trait)-32)
 const excerpt=(start?'…':'')+line.slice(start,start+140)+(line.length>start+140?'…':'')
 return {excerpt,trait}
}
// Pool independent mentions instead of replacing all candidates whenever
// several nouns occur in the same sentence. Never merge across role labels.
// Return offsets only. Keep the original text, escaping and privacy guard in
// the renderer. Resolve repeated descriptions by sentence and mention slot.
export function contactRanges(m,anchor){
 if(blocked({...m,contacts:undefined}))return []
 const clean=prose(m.text).replace(quote,x=>' '.repeat(x.length)).replaceAll('*',' ')
 const spans=[]
 let offset=0
 for(const [part,line] of partsOf(m.text).entries()){
   const pattern=x=>x.replace(/[.*+?^\x24{}()|[\]\\]/g,'\\$&').replace(/\s+/g,'\\s+')
   const match=clean.slice(offset).match(new RegExp(pattern(line),'u'))
   if(!match)continue
   const start=offset+match.index
   offset=start+match[0].length
   if(anchor&&anchor.part!==part)continue
   const phrases=[]
   mentioned(line,phrases)
   let from=0,last='',span
   if(!phrases.length)phrases.push(line.match(collective)?.[0])
   for(const [slot,phrase] of phrases.entries()){
     if(!phrase)continue
     const hit=match[0].slice(from).match(new RegExp(pattern(phrase),'u'))
     if(hit){
       const begin=start+from+hit.index
       span=[begin,begin+hit[0].length]
       from=span[1]-start
     }else if(last!==phrase)continue
     if(span&&(!anchor||anchor.slot===slot)&&span!==spans.at(-1))spans.push(span)
     last=phrase
   }
 }
 return spans
}
function pool(prior,mentions){
 const signature=x=>key(x.phrase).replace(/^(?:ein(?:e|en|em|er)?|der|die|dem|den) /u,'')
   .replace(/ (mit|in) (?:dem|der|einer|einem) /u,' $1 ')
   .replace(/e[nmrs]? (?=\p{L}+$)/u,'e ')
 const result=[...prior]
 for(const a of mentions){
   const same=result.filter(x=>x.job===a.job)
   const hit=same.find(x=>signature(x)===signature(a))||
     (same.length===1&&/^[Dd](?:er|ie|en|em) \p{Lu}[\p{L}-]+$/u.test(a.phrase)?same[0]:null)
   if(hit){
     result.splice(result.indexOf(hit),1)
     result.unshift(hit)
   }else result.unshift(a)
 }
 return result.slice(0,6)
}
function track(state,e,at,part){
 const ref=e.ref,phrases=[]
 mentioned(e.part,phrases)
 const prior=state.singles||[]
 const anchors=(ref.labels||['Person']).map((job,slot)=>{
   const phrase=phrases[slot]||''
   const distinct=e.distinct&&/^ein\p{L}* (?:\p{L}+ ){0,2}(?:weitere|andere|zweite|neue|dritte)\p{L}* /iu.test(phrase)
   const kind=distinct?'meetSeparate':!e.active?'meetSight':'meetParticipant'
   return {job,phrase,anchor:{at,part,slot,kind}}
 })
 ref.anchors=anchors
 e.distinct=anchors.some(a=>a.anchor.kind==='meetSeparate')
 if(many(ref)){
   // Only an explicit count or a coordinated list establishes a group.
   if(phrases.length>1&&!Object.hasOwn(countOf,key(phrases[0]).split(' ')[0])&&
      !/\bund\s+(?:ein\p{L}*|de[nrm]|die)\s+/iu.test(e.part)){
     const fresh=anchors.filter(a=>a.anchor.kind==='meetSeparate')
     state.singles=pool(prior,[...anchors].reverse())
     if(e.active&&fresh.length===1){
       ref.labels=[fresh[0].job];ref.anchors=fresh
     }else ref.options=state.singles
   }
   return
 }
 const a=anchors[0]
 state.singles=pool(prior,anchors)
 const first=state.singles[0]
 ref.anchors=[first]
 if(state.singles.length>1&&!e.distinct){
   const exact=state.singles.filter(x=>x.job===a.job)
   if(!e.active||first===a||exact.length!==1)ref.options=state.singles
 }
}
function evidence(m){
 const raw=prose(m.text),player=m.role==='player',words=player?dialogue(raw):''
 const parts=partsOf(raw)
 const spoken=raw.match(quote)||[]
 const implicit=player&&socialCue(words)&&!/^Sie\s+\p{Ll}+[nt]\b[^?!]*[.]$/u.test(words)&&!/^ich (?:sehe|höre|beobachte|denke|möchte|würde|stelle mir)/iu.test(words)
 const facts=[]
 for(const [partIndex,part] of parts.entries()){
   if(boundary.test(part)||distant.test(part))facts.push({reset:'meetScene'})
   if(crowd.test(part)||indirect.test(part)){facts.push({reset:'meetScenery'});continue}
   const incoming=towardMe.test(part)&&!/\b(?:ich|wir) (?:setze|stelle|wende|nehme|lege|sehe|bewege|geselle)\b/iu.test(part)
   let ref=referent(part)
   // A directed human-to-human act supplies a participant even if the
   // profession/designation isn't in the role dictionary. Use a neutral label.
   const noun=part.match(/\b(?:[Ee]ine[nrm]?|[Dd]en|[Dd]ie|[Dd]em) (?:[\p{Ll}-]+e[nrs]? ){0,3}(\p{Lu}[\p{L}-]+)(?=[,.!?* ]|$)/u)?.[1]
   if(!ref&&noun&&!roomNoun(noun)&&!abstract.test(noun)&&!indirect.test(part)&&
      /\b(?:ich|wir) (?:konfrontier|befrag|bedräng|verhör|begrüß|bedroh|ermahn|bitt|umarm|rett|warn|beschuldig|unterstütz)\p{L}*/iu.test(part))ref={labels:['Person']}
   const target=recipient.test(part)||ref
   const talk=/\b(?:ich|wir|du|ihr)\b/iu.test(part)&&!/\b(?:über|von|nach)\b/iu.test(part.split(recipient)[0])&&speechAct.test(part)||exchange.test(part)||contact.test(part)
   const action=(gesture.test(part)||answer.test(part))&&!/\b(?:stelle mich (?:zu|neben)|trete näher|trittst näher|sich selbst|beobachte|schaue zu)\b/iu.test(part)
   const reply=answer.test(part)&&!/\b(?:ihm|ihr|ihnen)\b/iu.test(part)
   // Negation of an action is not the same as a negative response.
   const denied=(unreal.test(part)||/\bnichts\b/iu.test(part))&&!(incoming&&/\b(?:verweiger|erwider|antwort|entgegn)\p{L}*/iu.test(part)&&!plan.test(part)&&!/\b(?:nicht|nie)\s*[.!?]*$/iu.test(part))
   if(plan.test(part)||bystander.test(part)||denied){
     facts.push({skip:true})
     continue
   }
   if(!ref&&incoming&&action){
     const count=part.match(/\b(?:die|der|den) (beiden|zwei|drei|vier)\b/iu)
     if(count)ref={labels:Array(countOf[key(count[1])]).fill('Person')}
     else if(noun&&!roomNoun(noun)&&/^(?:ein[e]?|jemand)\b/iu.test(part))ref={labels:['Person']}
   }
   const near=approach.test(part)||/\b(?:platz|hinüber|gegenüber|daneben)\b/iu.test(part)
   // Preserve the difference between seeing a participant and being the addressee.
   const active=incoming&&action||talk&&!!target||player&&action&&!!target&&/\b(?:ich|wir)\b/iu.test(part)&&!near
   const distinct=/\b(?:weitere[nmrs]?|andere[nmrs]?|zweite[nmrs]?|dritte[nmrs]?|neue[nmrs]?)\b/iu.test(part)
   facts.push({ref,near,reply,active,incoming,distinct,partIndex,plural:/\b(?:gruppe|runde|ihnen|beide[n]?)\b/iu.test(part),part})
 }
 const addressedQuestion=direct.test(words)&&/\?[“”«»"]?$/u.test(words)&&!indirect.test(words)
 if(implicit&&!facts.at(-1)?.reset&&(!facts.at(-1)?.skip||addressedQuestion)&&!/\b(?:über|von|nach) (?:das|die|dem|den|eine|einer|einem|einen) /iu.test(words)){
   facts.push({voice:true,plural:plural.test(words)&&!/^Ihr\s+\p{Lu}/u.test(words),direct:direct.test(words)||greeting(words)||plural.test(words),part:words})
 }
 if(!player&&spoken.length&&!bystander.test(parts.join(' '))&&!facts.at(-1)?.skip&&!facts.at(-1)?.reset){
   facts.push({quote:true,direct:spoken.some(x=>direct.test(x)||greeting(x))})
 }
 return facts
}
function evaluate(s,end,latest){
 const all=s.messages||[],here=s.cast.filter(c=>c.mode!=='away')
 const start=Math.max(0,end-depth,s.changes?.place?.after||0)
 let state={reason:'meetNone'},roster
 for(let i=start===0&&s.scene?-1:start;i<end;i++){
   const m=i<0?{role:'scene',text:s.scene}:i===all.length?latest:all[i]
   if(i>=0&&blocked(m)){
     state={reason:m?.declinedContact?'meetRejected':m?.contacts||m?.visit?'meetKnown':'meetBarrier'}
     continue
   }
   let anchored=false
   for(const e of evidence(m)){
     if(e.reset){state={reason:e.reset};anchored=false;continue}
     if(e.skip){state.reason='meetScenery';continue}
     if(e.ref){
       track(state,e,i,e.partIndex)
       if(!e.ref.uncounted||!state.group||!e.plural)state.focus=e.ref
       else state.focus=state.group
       if(many(state.focus))state.group=state.focus
       anchored=true
       state.reason='meetObserved'
     }
     if(e.near)state.near=true
     if(i<0)continue
     let ref=e.plural?state.group:state.focus
     const reply=m.role==='narrator'&&(e.quote&&(e.direct||state.asked)||e.reply&&state.asked)
     const directed=e.voice&&(e.direct||state.near||anchored)
     if(e.voice)state.asked=true
     // A normal exchange is evidence even without a lexical role. Require
     // both turns, an explicit addressee and no competing speaker.
     if(!ref&&!here.length&&state.asked&&e.quote&&e.direct&&!state.group&&
        !['meetScenery','meetBarrier','meetRejected'].includes(state.reason)){
       ref={labels:['Person'],anchors:[{anchor:{at:i,part:0,slot:0,kind:'meetParticipant'}}]}
     }
     if(!ref||!(e.active||directed||reply))continue
     // A pre-existing audience makes bare conversation ambiguous. Don't
     // manufacture a second identity from a changed description.
     if(!e.ref&&(!many(ref)||ref.options)&&state.singles?.length>1)ref={...ref,options:state.singles}
     const words=(e.part||m.text).split(/[^\p{L}’-]+/u)
     const familiar=s.cast.length&&(roster??=knownCast(s)).some(c=>words.includes(c.given||c.name.split(' ')[0])&&(!c.contact||c.given))
     if(familiar&&!e.distinct||here.length&&(!anchored||here.some(c=>c.contact)&&!e.distinct&&!e.incoming||e.voice&&!state.near)||
        e.voice&&unknownAddress(s,e.part)&&(!direct.test(e.part)||greeting(e.part))){
       state.reason='meetAmbiguous';continue
     }
     if(state.found?.source===i&&!e.active&&!e.plural)continue
     state.found={ref,uncertain:!!s.cast.length&&!e.distinct,source:i,reason:reply||e.incoming?'meetIncoming':e.active?'meetAction':'meetSpeech'}
   }
 }
 return state
}
function decision(s,end,latest){
 const state=evaluate(s,end,latest),f=state.found
 if(!f||latest&&f.source!==end-1)return {reason:state.reason}
 const group=groupFor(s,f.ref,f.uncertain)
 return group?{reason:f.reason,group:{...group,source:f.source,recovered:true}}:{reason:'meetKnown'}
}
export function recentMeeting(s,latest){
 if(guestMode(s)==='off'||s.pendingGuest||s.circle)return
 return decision(s,(s.messages||[]).length+(latest?1:0),latest).group
}
export function encounter(s,text,opening=false,role='player'){
 if(!text||s.guests==='off'||s.circle||s.pendingGuest)return
 if(opening)s={...s,messages:[],scene:'',changes:{}}
 const g=decision(s,(s.messages||[]).length+1,{role,text}).group
 if(!g)return
 const {source,recovered,...choice}=g
 if(opening)for(const r of choice.rows)if(r.anchor)r.anchor.at=-1
 return role==='narrator'?g:choice
}
function groupFor(s,ref,uncertain=false){
 const slots=4-s.cast.filter(c=>c.dynamic&&c.mode!=='away').length
 const {uncounted=false,labels=Array(Math.max(0,slots)).fill('Person')}=ref
 const options=ref.options
 if(!slots||!labels.length||!options&&labels.length>slots)return
 const people=[s.player,...knownCast(s)]
 const rows=[]
 const candidates=options||labels.map((job,i)=>({job,phrase:ref.anchors?.[i]?.phrase,anchor:ref.anchors?.[i]?.anchor||ref.anchors?.[0]?.anchor}))
 for(const {job,anchor,phrase} of candidates){
   const taken=people.some(c=>key(c.job||'')===key(job)||first(c.baseName||c.name)===key(job))
   if(taken&&anchor?.kind!=='meetSeparate')continue
   if(taken){
     const ordinal=phrase?.match(/\b(zweite|dritte)\p{L}* /iu)?.[1]?.toLowerCase()
     const peers=s.cast.filter(c=>first(c.name)===key(job)||key(c.job||'')===key(job))
     if(ordinal&&peers.length>=(ordinal==='zweite'?2:3))continue
   }
   let n=rows.filter(c=>c.job===job).length+1
   if(taken&&people.some(c=>key(c.baseName||c.name)===key(job)))n++
   let name=!taken&&candidates.filter(l=>l.job===job).length===1?job:job+' '+n
   while(n<=4&&[...people,...rows,...s.cast].some(c=>key(c.name)===key(name)))name=job+' '+(++n)
   if(n>4)continue
   rows.push({job,name,...(anchor?{anchor}:{})})
 }
 if(rows.length)return {type:'group',rows,...(uncounted?{uncounted:true}:{}),
   ...(options||uncertain||rows.length!==candidates.length?{ambiguous:true}:{})}
}
export const needsChoice=g=>!!(g?.uncounted||g?.ambiguous)
// A review is an explanation from current public evidence, never a saved log.
export function reviewContact(s,index){
 const m=s.messages[index]
 // Replay an already accepted public source without the IDs added by that
 // very acceptance. Explain it without ever offering a second admission.
 if(!s.circle&&m?.contacts&&!blocked({...m,contacts:undefined})){
   const prior={...s,cast:s.cast.filter(c=>!m.contacts.includes(c.id)),messages:s.messages.slice(0,index)}
   const result=decision(prior,index+1,{...m,contacts:undefined})
   return {reason:'meetKnown',evidence:result.group?result.reason:undefined}
 }
 if(s.circle||blocked(m))return {reason:m?.contacts||m?.visit?'meetKnown':m?.declinedContact?'meetRejected':'meetBarrier'}
 if(s.pendingGuest)return {reason:'meetPending',evidence:s.pendingGuest.source===index?decision(s,index+1).reason:undefined}
 const result=decision(s,index+1)
 const later=s.messages.slice(index+1)
 if(index<s.messages.length-depth||index<(s.changes?.place?.after||0)||
    later.some(x=>blocked(x)||boundary.test(x.text)||distant.test(x.text)))return {reason:'meetScene'}
 const slots=4-s.cast.filter(c=>c.dynamic&&c.mode!=='away').length
 if(slots<=0)return {reason:'meetFull'}
 return {reason:result.group?.source===index?result.reason:result.group?'meetEarlier':result.reason,slots}
}
export function admitContact(s,index,count){
 const {slots}=reviewContact(s,index)
 if(!Number.isInteger(count)||count<1||!(count<=slots))return
 const job='Person',rows=[],taken=new Set([s.player,...s.cast,...knownCast(s)].map(c=>key(c.name)))
 for(let i=1;rows.length<count&&i<=4;i++)if(!taken.has('person '+i))rows.push({job,name:job+' '+i})
 if(rows.length!==count)return
 return joinGroup(s,{type:'group',rows},s.messages[index],true)
}
// Re-evaluate only on explicit mode selection / opening an existing story.
export function recoverMeeting(s){
 const group=recentMeeting(s)
 if(!group)return false
 if(guestMode(s)==='auto'&&!needsChoice(group))return !!joinGroup(s,group,s.messages[group.source])
 s.pendingGuest=group
 return true
}
export function joinGroup(s,group,source,manual=false){
 if(s.circle||!manual&&guestMode(s)==='off'||needsChoice(group)||!group?.rows?.length||group.rows.length>4||
    group.rows.length+s.cast.filter(c=>c.dynamic&&c.mode!=='away').length>4||
    source&&blocked(source))return
 const rows=group.rows
 if(new Set(rows.map(r=>key(r.name))).size!==rows.length||rows.some(r=>!possible(r.job)||
   ![r.job,...[1,2,3,4].map(n=>r.job+' '+n)].includes(r.name)||
   [s.player,...s.cast].some(c=>key(c.name)===key(r.name)||!manual&&r.anchor?.kind!=='meetSeparate'&&(first(c.name)===key(r.job)||key(c.job||'')===key(r.job)))))return
 const guests=rows.map(({name,job,anchor})=>({id:newId(),name,job,...(anchor?{anchor}:{}),contact:true,guest:true,dynamic:true,mode:'active'}))
 s.cast.push(...guests)
 if(source){
   source.contacts=guests.map(c=>c.id)
   // Only the directly answered, public utterance may predate the acknowledgement.
   // Do not share observation turns, notes or a mixed block of backstory.
   const prev=group.recovered&&source.role==='narrator'&&s.messages[s.messages.indexOf(source)-1]
   if(prev?.role==='player'&&!blocked(prev)&&prev.seen&&!prev.star&&!prev.memo&&
      /^[^*.\n!?]{1,180}[?!][“”«»"]?$/u.test(prev.text.trim())&&socialCue(prev.text)){
     prev.seen.push(...source.contacts)
     source.heardBefore=true
   }
   for(const c of guests){
     if(source.seen&&!source.seen.includes(c.id))source.seen.push(c.id)
     if(source.participants&&!source.participants.includes(c.id))source.participants.push(c.id)
   }
   if(!source.manualOnly)traits(s,source,guests)
 }
 return guests[0]
}

// Identity updates live on their source. A viewer who missed the introduction
// still sees the neutral story label. No changes to the card or old messages.
export function knownCast(s,viewer='player'){
 const updates=new Map()
 for(const m of s.messages||[]){
   if(!m.reveals||m.ignoreMemory||m.thought||m.private)continue
   if(viewer!=='player'&&viewer!=='narrator'&&(!m.seen?.includes(viewer)&&viewer!==m.role||m.limits?.some(x=>x.id===viewer)))continue
   for(const fact of m.reveals){
     const data=updates.get(fact.id)||{}
     for(const k of ['given','family','work','detail','reportedAge','observedAge'])if(fact[k])data[k]=fact[k]
     if(fact.looks)data.looks=[...new Set([...(data.looks||[]),fact.looks])].slice(-4)
     updates.set(fact.id,data)
   }
 }
 return s.cast.map(c=>{
   const data=updates.get(c.id)
   if(!data)return c
   const name=[data.given||(!c.contact&&data.family?c.name.split(' ')[0]:''),data.family].filter(Boolean).join(' ')||c.name
   return {...c,...data,name,baseName:c.name,job:data.work||c.job,
     age:c.age||data.observedAge||(data.reportedAge?data.reportedAge+' (Eigenangabe)':''),
     appearance:[c.appearance,...(data.looks||[])].filter(Boolean).join(' · '),
     description:[c.description,data.detail].filter(Boolean).join(' · ')}
 })
}
export function reveal(s,m,fact){
 const c=s.cast.find(c=>c.id===fact.id&&(c.guest||c.dynamic))
 if(!c||!m?.text||m.private||m.thought||m.limits||!m.seen?.includes(c.id)&&m.role!==c.id||!['given','family','work','detail'].some(k=>fact[k]))return false
 if([fact.given,fact.family].some(n=>n&&!possible(n))||[fact.work,fact.detail].some(n=>n&&!valid(n,120)))return false
 const cast=knownCast(s)
 const old=cast.find(x=>x.id===c.id)
 const firstName=fact.given||old.given||(!c.contact?first(old.name):'')
 const lastName=fact.family||old.family
 const name=[firstName,lastName].filter(Boolean).join(' ')
 if(name&&[s.player,...cast].some(p=>p.id!==c.id&&(key(p.name)===key(name)||
   first(p.name)===key(firstName)&&(!lastName||!p.name.includes(' ')))))return false
 m.reveals=[...(m.reveals||[]).filter(x=>x.id!==c.id),{...m.reveals?.find(x=>x.id===c.id),...fact}]
 return true
}
// Public evidence is attached to its source, never to the card. A self-report
// is a claim, not verification (in particular it cannot change a known age).
function traits(s,m,cast){
 const here=cast.filter(c=>c.id===m.role||m.seen?.includes(c.id))
 if(!m.text||m.ignoreMemory||m.private||m.limits||m.thought)return
 const speaker=here.find(c=>c.id===m.role)
 const speech=dialogue(m.text)
 const put=(c,kind,value)=>{
   if(!c||!value)return
   const list=m.reveals??=[]
   let row=list.find(r=>r.id===c.id)
   if(!row){row={id:c.id};list.push(row)}
   row[kind]=value
 }
 if(speaker){
   const age=speech.match(/(?:^|[„"“»«.!]\s*|,\s*(?:und )?)(?:[Ii]ch bin |bin |[Ii]ch bin jetzt |[Ii]ch bin bereits |[Ii]ch bin schon )([1-9]\d{0,2})(?: Jahre?(?: alt)?)?(?=[.,!“”"»«…]| und |$)/u)
   if(age)put(speaker,'reportedAge',age[1])
 }
 for(const raw of m.text.replace(quote,' ').split(/[*;\n]+|(?<=[.!?])\s+/u)){
   const line=raw.trim()
   if(!line||/[?]|\b(?:nicht|kein\p{L}*|vielleicht|wenn|scheint|wohl|angeblich|könnte|soll|vermutlich|wirkt|fast|etwa|ungefähr|gegen|früher)\b/iu.test(line))continue
   const p=line.match(/^(?:(?:Die|Der) )?([\p{L}’-]+(?: [1-4])?) (hat|ist|bin|habe) (.+?)[.!…]*$/u)
   if(!p)continue
   const action=m.text.includes('*'+line)
   if(speaker&&!action)continue
   if(m.role==='player'&&!action)continue
   const hits=here.filter(c=>action&&speaker&&/^(?:Ich|Er|Sie)$/u.test(p[1])?c===speaker:
      [c.name,c.baseName,c.given,c.job].some(n=>n&&key(n)===key(p[1])))
   if(hits.length!==1||speaker&&hits[0]!==speaker)continue
   const age=p[3].match(/^([1-9]\d{0,2}) Jahre alt$/u)
   if(age&&m.role==='narrator')put(hits[0],'observedAge',age[1])
   const details=p[3].split(/, | und /u).filter(x=>/^(?:[\p{Ll}-]+ ){0,4}(?:Augen|Haare?|Bart|Sommersprossen|Haut|Locken|Zopf|Glatze|Narbe|[0-2][,.]\d\d (?:Meter )?groß|groß|klein|schlank|kräftig|muskulös|blond|dunkelhaarig)$/u.test(x))
   if(details.length)put(hits[0],'looks',details.join(', ').slice(0,120))
 }
}
export function identityLabel(c){
 const note=c.contact&&!c.given&&!c.family&&[c.work,c.detail,c.appearance,c.description].find(v=>v&&v!==c.name)
 return note?c.name+' · '+note.slice(0,44):c.name
}
export function identitySources(s,id){
 return s.messages.flatMap((m,i)=>{
   if(m.private||m.thought||m.ignoreMemory||m.limits)return []
   const fact=m.reveals?.find(x=>x.id===id)
   return fact||m.contacts?.includes(id)||m.visit?.id===id&&m.visit.type==='enter'?[{i,fact}]:[]
 })
}
// Only an actual, witnessed question followed by the guest's own spoken answer.
export function groupQuestion(text){
 const words=text.replace(/\*[^*]*\*/gu,' ')
 return /\b(?:ihr|euch|eure|beide|zusammen)\b[^?]*\?/iu.test(words)
}
function shortIntroduction(s,m,c){
 let i=s.messages.length-1
 while(i>=0&&s.messages.length-i<=4){
   const a=s.messages[i]
   if(!a.contacts&&!a.private&&!a.thought&&!a.silent&&!a.limits&&a.role!==m.role&&
      a.seen?.includes(m.role)&&s.cast.some(x=>x.contact&&x.id===a.role))i--
   else break
 }
 if(s.messages[i]?.heardBefore&&s.messages[i].contacts?.includes(m.role))i--
 const q=s.messages[i]
 if(i<s.messages.length-1&&(!q||q.role!=='player'||!groupQuestion(q.text)||
    !s.messages.slice(i+1).every(a=>a.heardBefore&&a.contacts?.includes(m.role)||a.reveals?.some(f=>f.id===a.role&&f.given))))return
 if(!c||!(c.contact||/^(?:unbekannte[rn]? )?(?:person|fremde[rn]?|unbekannte[rn]?) ?[1-9]?$/iu.test(c.name))||c.given||c.family||!q||q.private||q.thought||q.silent||q.ignoreMemory||
    q.role===c.id||q.role==='ooc'||!q.seen?.includes(c.id)||q.limits?.some(x=>x.id===c.id))return
 const ask=q.text.replace(/\*[^*]*\*/gu,' ').trim()
 if(!/(?:wie (?:heißt|heisst) (?:du|ihr)(?: (?:beide|alle|zusammen))?|wie heißen sie|wie (?:ist|lautet) (?:dein|ihr|euer) (?:vor)?name|wie (?:darf|soll|kann) ich (?:dich|euch|sie) nennen|(?:dein|ihr|euer) (?:vor)?name|wer bist du)\s*(?:bitte|denn|eigentlich|noch mal)?\s*\?[“"«»”]*$/iu.test(ask))return
 const targets=knownCast(s).filter(x=>[x.name,x.baseName,x.given,x.job].some(n=>n&&key(ask).startsWith(key(n)+',')))
 if(targets.length&&(!targets.some(x=>x.id===c.id)||targets.length!==1))return
 const reply=m.text.replace(/\*[^*]*\*/gu,' ').trim()
 // A guest may go on speaking after a self-contained answer. Never
 // infer their name from a later sentence or a third-party introduction.
 const label=reply.match(/^(\p{Lu}[\p{L}’'-]+(?: \p{Lu}[\p{L}’'-]+)?)\s*[:|]\s*/u)
 const spoken=reply.slice(label?.[0].length||0)
 const opening=spoken.split(/(?<=[.!…][“"»«”]?)\s+(?=\p{Lu})/u,2)
 // With no matching speaker label, only expand a short answer for a
 // clear continuation. A label alone is never a name disclosure.
 if(!label&&opening.length>1){
   const follow=opening[1]
   const qualified=/^(?:Wenn|Falls)\b/u.test(follow)&&direct.test(follow)&&
     !/\b(?:nicht|kein\p{L}*|nennt|heißt|Name|Namen)\b/iu.test(follow)
   if(!qualified&&!/^(?:Und\b|Freut mich\b|Angenehm\b|Schön, dich\b)/u.test(follow))return
 }
 const match=opening[0].match(/^[„"«»“”]?\s*(?:Einfach |Nur |Nenn mich |Nennt mich )?(\p{Lu}[\p{L}’'-]+)(?: (\p{Lu}[\p{L}’'-]+))?[.!…“"»«”\s]*$/u)
 if(!match)return
 const [,given,family]=match
 if(label&&label[1]!==[given,family].filter(Boolean).join(' '))return
 if([given,family].some(n=>n&&(!possible(n)||personal(n)||roomNoun(n)||/^(?:Egal|Niemand|Geheimnis|Geheim|Unbekannt|Vielleicht|Später|Kein|Keine|Nichts|Verzeihung|Natürlich|Nein|Lieber|Unsinn|Nur|Einfach|Gerne|Leider|Name|Fremder|Keine Ahnung|Ruhe|Sicher|Genau|Gewiss|Richtig|Schön|Abend|Niemals|Unwichtig|Vergiss|Pardon|Privatsache|Privat|Anonym|Datenschutz|Vertraulich|Uninteressant)$/iu.test(n))))return
 reveal(s,m,{id:c.id,given,shortAnswer:true,...(family?{family}:{})})
}
export function introductionAt(s,m){
 if(!m.text||m.private||m.thought||m.limits||m.role==='ooc'||m.manualOnly||m.ignoreMemory)return
 const cast=knownCast(s)
 traits(s,m,cast)
 const here=cast.filter(c=>(c.guest||c.dynamic)&&(m.seen?.includes(c.id)||m.role===c.id))
 if(!here.length)return
 shortIntroduction(s,m,here.find(c=>c.id===m.role))
 const voice=here.some(c=>c.id===m.role)?dialogue(m.text):m.text.replace(quote,' ')
 for(const raw of voice.split(/[*\n„“”"»«]+|(?<=[.!?…])\s+/u)){
   let line=raw.trim().replace(/^[„"»«“]|[«"“”»]$/gu,'')
   line=line.replace(/^(?:(?:Also|Gut|Okay|Ja|Nein|Na gut|Hallo|Ähm|Äh)[,…! ]+)+ich /u,'Ich ')
     .replace(/^(?:Man nennt mich|Nenn(?:t|en Sie)? mich|Du kannst mich) (\p{Lu}[\p{L}’-]+)(?: nennen)?[.!]*$/u,'Ich heiße $1')
     .replace(/^(Ich heiße|Mein Name ist|Ich bin|Mein Vorname ist) (?:übrigens |wirklich )?(\p{Lu}[\p{L}’-]+(?: \p{Lu}[\p{L}’-]+)?)(?:, | und | – |\.{3} |… ).+$/u,'$1 $2')
   // A clearly introduced name is still evidence before a salutation.
   if(/^(?:Ich heiße|Mein Name ist) /u.test(line))line=line.split(/,\s+(?:(?:und )?(?:du|ihr|Sie)\?|freut mich\b|angenehm\b)/u)[0]
   if(unreal.test(line)||/[?]|\b(?:angeblich|behauptet|vermutlich|vielleicht)\b/iu.test(line))continue
   const match=line.match(/^(Ich|Mein Name|Mein Nachname|Mein Vorname|(?:(?:Der|Die|Ein|Eine) )?(?:(?:erste|zweite|dritte|vierte) )?[\p{L}’-]+(?: [1-4])?) (heiße|heißt|ist|bin|arbeite als|arbeitet als|stellt sich als) (\p{Lu}[\p{L}’-]+)(?: (\p{Lu}[\p{L}’-]+))?(?: vor)?[.!…]*$/u)
   if(!match)continue
   const [,subject,verb,a,b]=match
   if(/^(?:Angst|Hunger|Durst|Zeit|Pech|Glück|Schuld|Niemand|Niemanden|Jemand|Keiner|Keine|Gast|Mensch|Opfer|Freund|Feind|Allein|Müde|Bereit|Hier|Geheim|Privatsache)$/u.test(a))continue
   const own=/^(Ich|Mein )/u.test(subject)
   const part=subject.replace(/^(Der|Die|Ein|Eine) /u,'').replace(/^(erste|zweite|dritte|vierte) (.+)$/u,(_,rank,n)=>n+' '+(['erste','zweite','dritte','vierte'].indexOf(rank)+1))
   const hits=here.filter(c=>own?c.id===m.role:['narrator','player'].includes(m.role)&&[c.name,c.baseName,c.job].some(n=>n&&key(n)===key(part)))
   if(hits.length!==1)continue
   const c=hits[0],fact={id:c.id,...m.reveals?.find(f=>f.id===c.id)}
   if(verb.includes('arbeite')||['ist','bin'].includes(verb)&&personal(a)&&!b){if(!c.work)fact.work=a;else continue}
   else if(subject==='Mein Nachname'){if(c.family)continue;fact.family=a}
   else{
     if(verb==='ist'&&!own||verb==='bin'&&!b&&(!c.contact||personal(a))||!c.contact&&first(c.name)!==key(a)||c.given&&key(c.given)!==key(a)||c.family&&b&&key(c.family)!==key(b))continue
     fact.given=a
     if(b)fact.family=b
   }
   reveal(s,m,fact)
 }
}
export function introduction(text){
 const own=text.match(/(?:^|[\n.!*]\s*)(?:Ich bin|Ich heiße|Mein Name ist) (\p{Lu}[\p{L}’'-]+)(?=[,.!*]|\s*$)/u)?.[1]
 const names=new Set()
 const add=name=>{
   if(names.size<12&&possible(name)&&!abstract.test(name)&&!collective.test(name)&&!crowd.test(name)&&!roomNoun(name)&&!personal(name)&&!groups.has(name)&&name!==own)names.add(name)
 }
 // Opening proposals are opt-in. A coordinated subject or named object
 // can share one verb, with the verb either before or after the names.
 const participant=String.raw`(?:(?:der|die|den|mein|meine|meinen|unser|unsere|Der|Die|Mein|Meine)\s+(?:\p{Ll}+\s+)?\p{Lu}[\p{L}’-]+\s+)?\p{Lu}[\p{L}’'-]+`
 const list=new RegExp('(?<![\\p{L}’-])'+participant+'(?:(?:,\\s*|\\s+(?:und|sowie|&)\\s+)'+participant+'){0,11}','gu')
 const plain=text.replace(/(?<=\p{L})\s*\(\s*\d{1,3}(?:\s+Jahre(?: alt)?)?\s*\)/gu,'')
 for(const part of plain.split(/[.!?;*\n]+/u)){
   for(const hit of part.matchAll(list)){
     const before=part.slice(0,hit.index).trimEnd(),after=part.slice(hit.index+hit[0].length).trimStart()
     const items=hit[0].split(/,\s*|\s+(?:und|sowie|&)\s+/u)
     const addressed=/(?:^|\s)(?:namens|heißen|heissen|begrüße|begrüßen|treffe|treffen|besuche|besuchen|befrage|befragen|begleite|begleiten|erwarte|erwarten|spreche mit|rede mit|zusammen mit|unterhalte mich mit|Personen:|Figuren:|Anwesend:|Gäste:)$/iu.test(before)
     const shared=items.length>1&&(/^(?:sind|sitzen|stehen|warten|reden|sprechen|liegen|leben|arbeiten|wohnen|gehen|kommen|laufen|spielen|reisen|fragen|lächeln|lesen|rufen|treten|betreten|fahren|schauen|unterhalten sich|befinden sich)\b/u.test(after)||
       /\b(?:sind|sitzen|stehen|warten|arbeiten|wohnen|gehen|kommen|laufen|spielen|reisen|treten|fahren|befinden sich|begegnen mir|Frauen|Männer|Menschen|Personen|Gäste)$/u.test(before))
     if(!addressed&&!shared&&!(items.length>1&&/\b(?:mit|neben|bei|zwischen|gegenüber von)$/iu.test(before)))continue
     for(const item of items)add(item.split(/\s+/u).at(-1))
   }
 }
 // In locative inversion the noun preceding the verb is a location.
 text=text.replace(/\b(?:Im|Am|Beim|In der|In dem|Auf der|Auf dem|Vor dem|Vor der|Hinter dem|Neben der) (?:[\p{Ll}-]+ )?\p{Lu}[\p{L}-]*(?: (?:des|der) (?:[\p{Ll}-]+ )?\p{Lu}[\p{L}-]*)? (wartet|sitzt|steht|liegt|arbeitet|wohnt|bleibt|schläft|liest|lauscht|läuft|kommt) (?:(?:der|die|mein|meine|unser|unsere) (?:[\p{Ll}-]+ )?\p{Lu}[\p{L}-]* )?(\p{Lu}[\p{L}’'-]+)/gu,'$2 $1')
   .replace(/\b(?:[Ii]m|[Aa]m|[Bb]eim|[Ii]n der|[Aa]uf dem|[Vv]or der) (?:[\p{Ll}-]+ )?\p{Lu}[\p{L}-]*(?= (?:wartet|steht|sitzt|liegt|arbeitet|bleibt|schläft|liest|lauscht|läuft|kommt)\b)/gu,'')
 for(const m of text.matchAll(/\b(?:namens|heißt|heisst)\s+(\p{Lu}[\p{L}’'-]+)|(\p{Lu}[\p{L}’'-]+)(?= (?:wartet|sitzt|steht|liegt|arbeitet|wohnt|bleibt|geht|kommt|betritt|läuft|ruft|fragt|antwortet|sagt|sucht|lächelt|liest|schläft|repariert|lauscht|hört|befindet sich|ist (?:im|in|am|auf|bei))\b)|(?:wartet|sitzt|steht|arbeitet|kommt|läuft|wohnt|schläft) (\p{Lu}[\p{L}’'-]+)(?=[,.!*]|\s*$)/gu)){
   const name=m[1]||m[2]||m[3]
   add(name)
   if(names.size>=12)break
 }
 return {own:possible(own)?own:'',names:[...names]}
}
export function openingChoices(roles,scene,guests){
 const {player,cast}=roles
 const found=introduction(scene).names
 const names=found.filter(n=>![player,...cast].some(c=>matches(c,n)))
 let group=guests!=='off'&&encounter({player,cast,messages:[]},scene,true)
 // Avoid offering an anonymous duplicate for the very same named gathering.
 if(group&&found.length&&group.rows.some(r=>{
   const line=partsOf(scene)[r.anchor?.part]||''
   return found.some(n=>{
     const at=line.indexOf(n)
     return at>=0&&/(?:\bnamens|\bheißen|\b(?:Frauen|Männer|Menschen|Personen|Gäste|Leute|Reisende|Fremde))\s*$/u.test(line.slice(0,at))
   })
 }))group=null
 return {names,group}
}
export function unknownAddress(s,text){
 if(s.circle||s.pendingGuest||text.startsWith('/'))return
 const speech=text.replace(/\*[^*]*\*/gu,' ').trim()
 const name=speech.match(/^[„"»]?(?:(?:Hallo|Hey|Hi|Bitte)[, ]+\s*)?@?(\p{Lu}[\p{L}’'-]+)(?=[,:!?])/u)?.[1]||
   speech.match(/^@(\p{Lu}[\p{L}’'-]+)(?=\s|$)/u)?.[1]
 if(!possible(name)||matches(s.player,name))return
 if(s.cast.some(c=>c.contact&&c.mode!=='away'&&key(speech).replace(/^@/,'').split(/[,!?:]/u)[0]===key(c.name)))return
 const hits=knownCast(s).filter(c=>matches(c,name))
 if(!hits.length||hits.length>1||hits[0].mode==='away')return name
}
export function addressChoices(s,name){
 const cast=knownCast(s)
 const exact=cast.filter(c=>matches(c,name))
 return {known:!!exact.length,choices:(exact.length?exact:cast.filter(c=>c.guest&&c.contact&&!c.given&&!c.family)).filter(c=>c.mode!=='silent')}
}
export function selectContact(s,m,name,id){
 const {known,choices}=addressChoices(s,name)
 const c=s.cast.find(x=>x.id===id)
 if(!c||!choices.some(x=>x.id===id)||m.private||m.thought||m.limits)return false
 if(c.mode==='away'&&c.dynamic&&s.cast.filter(x=>x.dynamic&&x.mode!=='away').length>=4)return false
 if(!m.seen.includes(id))m.seen.push(id)
 if(!known&&!reveal(s,m,{id,given:name}))return false
 if(c.mode==='away'){
   m.visit={id,name:c.name,type:'enter',before:'away',created:false,selected:true}
   c.mode='active'
 }
 return true
}
function valid(value,max){
  return value&&value.length<=max&&!/[\[\]<>|\r\n\x00-\x1f]/u.test(value)
}
function resolve(s,change){
  const {type,name,job,description}=change
  if(!valid(name,64)||!/^['’\p{L}][\p{L}\p{M} .’'-]*$/u.test(name))return
  const exact=s.cast.filter(c=>key(c.name)===key(name))
  const hits=exact.length?exact:s.cast.filter(c=>matches(c,name))
  if(type==='exit'){
    if(hits.length!==1||!hits[0].dynamic||hits[0].mode==='away'||hits[0].manualMode)return
    return {...change,id:hits[0].id,name:hits[0].name}
  }
  if(type!=='enter'||!valid(job,50)||!valid(description,180))return
  if(['narrator','erzähler','player','spieler','ooc','user'].includes(first(name))||
     [s.player,...s.cast.filter(c=>!c.dynamic)].some(c=>first(c.name)===first(name)||matches(c,job)))return
  if(knownCast(s).some(c=>c.contact&&(matches(c,name)||matches(c,job)||first(c.baseName||c.name)===key(job))))return
  const old=s.cast.filter(c=>c.dynamic&&key(c.name)===key(name))
  if(s.cast.filter(c=>c.dynamic&&c.mode!=='away').length>=4)return
  if(old.length){
    const c=old[0]
    if(old.length!==1||c.mode!=='away'||c.manualMode||key(c.job)!==key(job)||key(c.name)===key(job))return
    return {type,id:c.id,name:c.name,job:c.job,description:c.description}
  }
  return {type,name,job,description}
}
export function proposal(s,role,raw){
  if(guestMode(s)==='off'||s.circle)return
  const actor=s.cast.find(c=>c.id===role&&c.dynamic)
  if(role!=='narrator'&&!actor)return
  const text=prose(raw).replace(/\*/g,'').trim()
  if(!text)return
  if(!actor){
    const group=recentMeeting(s,{role,text:prose(raw)})
    if(group)return group
  }
  const marker=raw.match(/\[\s*(ENTER|EXIT)\s*\|([^\]\n]+)\]\s*$/i)
  if(marker){
    const [name,job,description,...rest]=marker[2].split('|').map(v=>v.trim())
    const type=marker[1].toLowerCase()
    if(type==='exit'||actor){
      if(rest.length||type!=='exit'||job!==undefined||(actor&&!matches(actor,name)))return
      return resolve(s,{type,name,job,description})
    }
    const change=!rest.length&&resolve(s,{type,name,job,description})
    if(change)return change
  }
  // Never reuse fields from a malformed marker. Only independent, explicit
  // evidence in both the player's cue and the visible narration can suffice.
  const invalid=tag.test(raw)
  if(invalid&&(actor||/\[\s*EXIT\b/iu.test(raw)))return
  if(actor?.contact)return
  // Conservative fallback if the model narrates a clear arrival/departure without a tag.
  const cue=s.messages?.findLast(m=>m.text)
  const jobHint=!actor&&cue?.role==='player'&&visitorCue(s,cue.text)&&cue.text.match(occupation)
  const named=jobHint&&cue.text.slice(jobHint.index+jobHint[0].length)
    .match(/^\s+(\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+)?)(?=[\s,.:!*]|$)/u)?.[1]
  for(const sentence of text.split(/(?<=[.!?])\s+|\n+/u)){
    if(/\b(?:nicht|kein\w*|könnte|würde|sollte|vielleicht|wenn|wird|will|möchte)\b|\?/iu.test(sentence))continue
    if(!invalid&&/(?:verlässt (?:das|den|die)|geht (?:hinaus|davon|zurück|fort)|verschwindet (?:im|in|hinter)|tritt hinaus|geht zur tür hinaus|walks (?:out|away)|leaves the)/iu.test(sentence)){
      const leaving=actor?[actor]:s.cast.filter(c=>c.dynamic&&[c.name,c.job].some(n=>n&&key(sentence).includes(first(n))))
      if(leaving.length===1)return resolve(s,{type:'exit',name:leaving[0].name})
    }
    const job=sentence.match(occupation)?.[0]
    // Both turns must identify the visitor. A mere mention is not an entrance.
    if(named&&(!job||key(job)===key(jobHint[0]))){
      const start=key(sentence).indexOf(key(named)+' ')
      const after=start<0||start>0&&/\p{L}/u.test(key(sentence)[start-1])?'':key(sentence).slice(start+key(named).length+1)
      if(/^(?:betritt |erscheint\b|(?:kommt|tritt|geht)\b.{0,110}\b(?:herein|hinein|ein|ins|in den|in die|durch die tür)\b)/iu.test(after))
        return resolve(s,{type:'enter',name:named,job:jobHint[0],description:sentence.slice(0,180)})
    }
    if(!invalid&&!actor&&job&&/(?:steht|wartet|tritt|kommt|betritt|erscheint|klopft|öffnet|klingelt)/iu.test(sentence)){
      return resolve(s,{type:'enter',name:job,job,description:sentence.slice(0,180)})
    }
  }
}
export function applyGuest(s,change,source){
  if(!change||guestMode(s)==='off')return
  if(change.type==='group')return joinGroup(s,change,source)
  const verified=resolve(s,change)
  if(!verified||verified.id!==change.id)return
  let c=s.cast.find(item=>item.id===verified.id)
  const before=c?.mode
  if(c)c.mode=verified.type==='exit'?'away':'active'
  else{
    const {name,job,description}=verified
    c={id:newId(),guest:true,dynamic:true,mode:'active',name,job,description}
    if(name===job&&personal(name))c.contact=true
    s.cast.push(c)
  }
  if(source){
    source.visit={id:c.id,name:c.name,type:verified.type,before,created:!before}
    if(source.seen&&!source.seen.includes(c.id))source.seen.push(c.id)
    if(source.participants&&!source.participants.includes(c.id))source.participants.push(c.id)
    if(!source.manualOnly&&!source.private&&!source.limits&&!source.thought&&!source.ignoreMemory)traits(s,source,[c])
  }
  return c
}
