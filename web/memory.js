import {belief,visibleTo,entitled,enabled,perceived} from './life.js'
import {introductionAt,knownCast,roomNoun} from './guests.js'
import {setting,journey,locations,advance,placeName,absence,samePlace,spatial,openingPlace} from './places.js'
// All derived facts are projections of this story. No global collection, storage or model call.
const tidy=t=>(t||'').trim().replace(/\s+/g,' ')
const lower=t=>tidy(t).toLowerCase()
// Separate dialogue before sentence splitting. Preserve the transcript for memories.
const dialogue=/„[^“”]*(?:[“”]|$)|“[^”]*(?:”|$)|"[^"]*(?:"|$)|»[^«]*(?:«|$)|«[^»]*(?:»|$)|‚[^‘]*(?:‘|$)|‘[^’]*(?:’|$)/gu
// An explicit stage direction makes the unmarked remainder dialogue. Keep
// plain, unstructured posts compatible with earlier narrative input.
export function splitStage(text){
  return text.split(/(\*[^*]+\*)/u)
}
function physical(text,role){
  if(role==='player'&&text.includes('*')){
    const parts=splitStage(text)
    if(parts.length>1)return parts.filter((_,i)=>i%2).map(narrative).join('\n')
  }
  return narrative(text)
}
function narrative(text){
  return text.replace(dialogue,(q,i,body)=>{
    if(/(?:Kennwort|Passwort|Losung|Codewort|Parole)\s+(?:(?:ist|lautet)\s+)?$/iu.test(body.slice(Math.max(0,i-35),i))&&
       /^[\p{L}\d_-]{1,60}$/u.test(q.slice(1,-1)))return q.slice(1,-1)
    return '\n'
  }).replace(/(?:,? und |,\s*)(?:sagt|fragt|ruft|antwortet|flüstert|meint|erwidert)(?:[ \t]+\p{L}+){0,2}[ \t]*:[ \t]*(?=\n|$)/gimu,'.')
    .replace(/(^|[.!?]\s+)[\p{L}’-]+[ \t]+(?:sagt|fragt|ruft|antwortet|flüstert|meint|erwidert|behauptet|erzählt)(?:[ \t]+(?:leise|laut|ruhig))?[ \t]*[:,][^*\n.!?]*/gimu,'$1\n')
}
const words=t=>lower(t).match(/[\p{L}\d]{4,}/gu)||[]
const sentences=t=>t.replace(/\*/g,'\n').split(sentenceBreak)
  .map(part=>tidy(part).replace(/^[„"“«]+|["“”»]+$/gu,'')).filter(Boolean)
const change=/\b(?:wir verlassen|(?:wir|alle|beide|die gruppe) (?:treffen ein|kommen an|sind (?:nun |jetzt )?zurück|wechseln den Ort)|(?:erreicht|betritt) die gruppe|geht es (?:in|zum|zur))\b/iu
const location=/\b(?:wir|ihr|alle|die gruppe|beide|ich)\s+(?:sind|ist|bin|seid|befinden uns|befindet sich|sitzen|stehen|warten|bleiben|treffen uns|wohnen|sind angekommen)\s+(?:(?:jetzt|nun|noch|schon|inzwischen|wieder|gerade|gemeinsam|ab sofort|bereits)\s+)*(?:im|in|am|an|auf|vor|hinter|bei|neben|unter|zu|daheim|draußen|drinnen)\b/iu
const time=/(?:\b(?:Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag)(?:morgen|mittag|abend|nacht|vormittag|nachmittag)?\b|\b(?:früher |später |[Aa]m |gegen |es ist (?:inzwischen |schon |jetzt )?)?(?:Morgen|Vormittag|Mittag|Nachmittag|Abend|Nacht|Mitternacht|Morgengrauen)\b|\b\d{1,2}(?::\d\d)?\s*Uhr\b|\b\d{1,2}\.\d{1,2}\.\d{2,4}\b)/u
const plans=/\b(?:versprech\p{L}*|versprach|versprochen|abgemacht|abgesprochen|vereinbar\p{L}*|verabred\p{L}*|beschl(?:ieß|oss)\p{L}*|entschied\p{L}*|Entscheidung|vorhaben|zugesagt|geplant|Verabredung|Abmachung|Termin|offen|ausstehend|versöhn\p{L}*|verlob\p{L}*|getrennt|verliebt|befreundet|verheiratet|Kennwort|Passwort|Losung|Geheimnis|vertraut|vertraute(?=\s+(?:mir|ih[mr]|dir|uns|euch)\b)|erfuhr|erfahren|enthüllt|gesteht|verrät|erzählt|erklärt|weiß|wissen|erinnere|schenkt|gewonnen|verloren|gefunden|übergeben|erhalten|unterschrieben|kennen gelernt|kennengelernt|eingeladen|versichert|entdeckt|erkennt|gestanden|entscheiden|entschließen|hat beschlossen|verabredet|geeinigt|beschlossen|sagt zu|übernimmt|übernehme|begegnet|getroffen|abgesagt|erledigt|eröffnet|zugestimmt|geküsst|gestorben|verletzt|gewählt|verraten|erfährt|erlaubt|verboten|abgeschlossen|verabreden|treffen uns|werden wir|wir werden|wollen wir|wir wollen|wir müssen|wir planen|promise\p{L}*|agreed|decided)\b/iu
const labels={ort:'place',zeit:'when',datum:'date',tageszeit:'when',kleidung:'outfit',stimmung:'mood',befinden:'condition',gegenstand:'object',gegenstände:'object',tätigkeit:'activity',handlung:'activity',gespräch:'topic',situation:'situation',szene:'situation',place:'place',time:'when'}
const stateLabels=Object.keys(labels).join('|')
const explicit=new RegExp('^('+stateLabels+')\\s*:\\s*(.+)','iu')
const sentenceBreak=new RegExp('(?<=[.!?])(?<!Datum:\\s*\\d{1,2}\\.)\\s+|[\\n;]+|,\\s*(?=(?:'+stateLabels+')\\s*:)','iu')
const instruction=/^(?:Korrektur|Berichtigung|Richtigstellung|Dauerhaft|Correction)\s*[:–-]\s*/iu
const stateInput=text=>text.trim().replace(/^(Ort|Zeit|Place|Time)\s*[-–]\s*/iu,'$1: ')
export function stateDirective(text){
  return instruction.test(text.trim())||explicit.test(stateInput(text))
}
const uncertain=/\b(?:nicht mehr|noch nicht|waren|war einmal|fragte|wäre|könnte|würde|sollte|vielleicht|wenn|damals|gestern|früher|geplant|wollen|morgen früh|demnächst|bald|wird|werden wir|wir werden|bevor)\b/iu

function objectKey(t){
  // Inverted word order after a narrative lead-in, e.g. "Dann legt sie
  // den Brief ...". Do not treat an unexecuted instruction as a move.
  t=directPlacement(t)
  const at=t.match(/(?:^|\s)(?:der|die|das|mein[e]?|unser[e]?|ein[e]?)\s+(?:[\p{L}-]+e[nrs]?\s+)?([\p{L}-]+)\s+(?:liegt|ist(?: jetzt)?|befindet sich|bleibt|steckt|hängt|steht|ruht|lagert|ist nun)\s+(?:(?:nun|jetzt|wieder|ab sofort)\s+)?(?:auf|in|im|am|an|bei|unter|neben|hinter|vor|über|zwischen)\b/iu)
  const move=t.match(/\b(?:lege|legt|legen|stelle|stellt|stellen|verstaue|verstaut|verstauen|stecke|steckt|stecken|bringe|bringt|bringen|packe|packt|packen)\s+(?:den|die|das|mein[e]?|ein(?:en|e)?)\s+(?:[\p{L}-]+e[nrs]?\s+)?([\p{L}-]+)\s+(?:auf|in|ins|an|unter|neben|hinter|vor|zu|zurück)\b/iu)
  // A static prop may specify contents and proximity. Keep its own slot
  // when an unrelated first action retires the general opening prose.
  const prop=t.match(/^(?:Der|Die|Das|Ein|Eine) (?:[\p{Ll}-]+e[nrs]? )?(\p{Lu}[\p{L}-]+) (?:\p{Lu}[\p{L}-]+ )?(?:steht|liegt|hängt) (?:direkt|gleich|unmittelbar) (?:auf|in|am|neben|hinter|vor|über) (?:dem |der )?\p{Lu}[\p{L}-]+[.!]?$/u)
  const noun=(move||at||prop)?.[1]
  return noun&&!roomNoun(noun)&&!/^(?:Gruppe|Team|anderen|alle|beiden|Sonne)$/iu.test(noun)?'object:'+lower(noun):''
}
function directPlacement(text){
  if(uncertain.test(text)||/\b(?:erklärt|sagt|behauptet|erzählt|soll|solle|möchte|nicht|wenn|falls|will)\b/iu.test(text))return text
  // Completed placement with a manner phrase, not a quoted plan or
  // an incidental movement of the eyes or hands.
  const glide=text.match(/^([\p{L}’-]+) (?:lasse|lässt) (den|die|das) (\p{Lu}[\p{L}-]+) (?:mit (?:einem|einer) (?:\p{Ll}+ )?\p{Lu}[\p{L}-]+ )?((?:auf|in|neben|unter|hinter|vor) (?:den|die|das) \p{Lu}[\p{L}-]+) gleiten(?:[.!…]*$| und \p{Ll})/u)
  if(glide&&!/^(?:Blick|Augen|Hand|Hände|Finger|Arm|Kopf|Bein|Fuß|Stimme|Gedanken)$/u.test(glide[3]))
    return glide[1]+' legt '+glide[2]+' '+glide[3]+' '+glide[4]+'.'
  const found=text.match(/(?:^|, | und )(?:dann|danach|schließlich|anschließend|behutsam|vorsichtig) (legt|stellt) (sie|er|[\p{L}’-]+) ((?:den|die|das) [\p{L}-]+ (?:auf|in|neben|unter|hinter|vor) (?:den|die|das) [\p{L}-]+[.!]*)$/iu)
  return found?
    found[2]+' '+lower(found[1])+' '+found[3]:text
}
// A completed move has a destination, not a standing instruction in first person.
function placement(t){
  t=directPlacement(t)
  const found=t.match(/^[\p{L}’-]+ (lege|legt|stelle|stellt) (den|die|das) ([\p{L}-]+) (auf|in|neben|unter|hinter|vor) (den|die|das) ([\p{L}-]+)[.!]*$/iu)
  if(!found)return t
  const [,verb,article,noun,preposition,destination,place]=found
  if(!/^\p{Lu}/u.test(noun)||!/^\p{Lu}/u.test(place))return t
  const subject={den:'Der',die:'Die',das:'Das'}[lower(article)]
  return subject+' '+noun+(/^leg/iu.test(verb)?' liegt':' steht')+' jetzt '+preposition+
    (lower(destination)==='die'?' der ':' dem ')+place+'.'
}
const shortName=c=>lower(c.name).split(' ')[0]
function topicKey(t){
  const match=t.match(/\b(Kennwort|Passwort|Losung|Treffpunkt|Termin|Geheimcode|Codewort|Parole)\b/iu)
  return match?'fact:'+lower(match[1]):''
}
// Resolve the player's explicit replacement, keeping the complete source in the transcript.
function correctionLine(t){
  return t.replace(/\bnicht(?: mehr)?\s+[^,;]+,?\s+sondern\s+/iu,'')
}
// A single actor's location does not move the whole group.
const groupMove=/\b(?:(?:wir|alle|beide|die gruppe|ihr)\s+(?:gehen|geht|betreten|betritt|wechseln|wechselt|laufen|treten|kommen|erreichen|erreicht|fahren|kehren)|(?:gehen|betreten|wechseln|treten|kommen|erreichen|fahren|kehren) wir)\b/iu
const soloMove=/\b(?:ich\s+(?:gehe|wechsle|wechsel|trete|laufe|betrete|komme|fahre|kehre|verlasse)|(?:gehe|trete|wechsle|laufe|komme|kehre) ich)\b/iu
const destination=/\b(?:ins|in (?:die|den|das|einen|eine|ein)|zum|zur|nach|auf (?:den|die|das)|ans|an (?:die|den))\s+[\p{L}-]+/iu
function movement(line,m){
  const player=!m.role||m.role==='player'||m.role==='ooc'
  if(!(groupMove.test(line)||player&&soloMove.test(line)))return false
  if(/\b(?:wollen|möchten|sollen|würden|können|werden|falls|ob|später einmal)\b/iu.test(line))return false
  if(/\b(?:in (?:die Falle|den Sinn|die Irre)|ins (?:Wort|Gespräch|Detail)|zur (?:Sache|Ruhe)|nach (?:wie vor|Plan))\b/iu.test(line))return false
  return destination.test(line)||/\b(?:betreten|betrete|betritt|erreichen|erreicht|verlasse)\s+(?:die|den|das)\b/iu.test(line)
}
const speechOnly=/^(?:(?:und|dann)\s+)?(?:(?:sag|mein|frag|antwort|erwider|ruf|flüster|murmel|erklär|ergänz|bemerk|füg|sprech|sprich)\p{L}*\s+(?:ich|er|sie|[\p{L}-]+)|(?:ich|er|sie|[\p{L}-]+)\s+(?:sag|mein|frag|antwort|erwider|ruf|flüster|murmel|erklär|ergänz|bemerk|sprech|sprich)\p{L}*)(?:\s+(?:leise|laut|ruhig|fragend|lächelnd|dazu|hinzu|dann|noch|nur|so|ihm|ihr|zurück|ich|sie|er))*[.,:!…]*$/iu
export function actionText(text){
  return [...(text||'').matchAll(/\*([^*\n]+)\*/gu)].flatMap(hit=>sentences(hit[1]))
    .map(t=>t.replace(/^(?:sage|meine|frage|antworte|erwidere) ich und /iu,'Ich '))
    .filter(t=>t.length>=8&&t.split(/\s+/).length>=2&&!speechOnly.test(t)&&
      !/\b(?:will|möchte|möchten|plane|plant|werde|hat vor|hatte|war|vorhin|zuvor|morgen|später einmal)\b/iu.test(t)&&
      !/[?:,…-]$|\.{2,}$|^(?:und|aber|weil|während|mit|beim|um zu)\s|\b(?:und|oder|aber|weil|mit|zum|zur|der|die|das|ein|eine|im|am|in|auf|ich)$/iu.test(t)&&!uncertain.test(t))
    .filter(t=>t.length<=220).slice(-2).reduce((a,b)=>a&&a.length+b.length<220?a+' '+b:b,'')
}
// Resolve only unambiguous people. One key per story character, including
// aliases used by earlier versions and first-person actions by a guest.
const garment=/\b[\p{L}-]*(?:hemd|jacke|mantel|hose|kleid|schuhe|stiefel|anzug|bluse|pullover|pulli|schal|hut|mütze|uniform|shirt|rock|jeans|kleidung|schürze|weste|kittel|trikot|overall|kostüm|outfit|sweater|hoodie|blazer|socken|kappe|dress|coat|jacket|trousers|skirt|boots)\b|\btop\b/iu
function person(s,name,m={}){
  const n=lower(name)
  if(['ich','er','sie'].includes(n)){
    if(m.role==='player')return n==='ich'?s.player:null
    return s.cast.find(c=>c.id===m.role)
  }
  const people=[s.player,...s.cast].filter(Boolean)
  const found=people.filter(c=>lower(c.name)===n||shortName(c)===n||c.dynamic&&lower(c.job)===n||m.labels?.[c.id]?.includes(n))
  return found.length===1?found[0]:null
}
const outfitKey=c=>'outfit:'+lower(c.name)
function clothing(t,s,m){
  if(!garment.test(t)||uncertain.test(t)||/[?]|\b(?:kein\p{L}*|nicht|will|möchte|möchten|möchtest|soll|sollen|würden|können|falls|hätte|kann|morgen|später einmal|plant|überlegt|werde|trug|früher|zuvor|damals|gestern|beabsichtigt|ob)\b/iu.test(t))return
  // Inverted German clauses name the requester before the wearer. Only
  // accept bounded factual introductions and resolve the actual subject.
  t=t.replace(/^(?:auf (?:[\p{L}’-]+ ){0,3}(?:Wunsch|Bitte)|wie (?:gewünscht|erbeten)|daraufhin|dann|nun|jetzt|anschließend|inzwischen),? (zieht|ziehe|schlüpft|schlüpfe|wechselt|wechsle|tauscht|tausche|trägt|trage|hat|habe) ([\p{L}’-]+) /iu,
    (_,verb,subject)=>subject+' '+verb+' ')
    .replace(/\b(?:zieht|ziehe) (?:sich|mich) um und (trägt|trage|schlüpft|schlüpfe)\b/iu,'$1')
    .replace(/\b(?:hat|habe) (?:sich|mich) umgezogen und (trägt|trage)\b/iu,'$1')
  const match=t.match(/(?:^|[\s,])([\p{L}’'-]+(?: [\p{L}’'-]+){0,3}?)\s+(?:jetzt |nun |inzwischen )?(trägt|trage|zieht|ziehe|schlüpft|schlüpfe|wechselt|wechsle|tauscht|tausche|hat|habe|ist|bin|legt|lege)\s+(.+)/iu)
  if(!match)return
  const [,subject,verb,rest]=match,parts=subject.split(' ')
  let c
  for(let i=0;i<parts.length&&!c;i++)c=person(s,parts.slice(i).join(' '),m)
  if(!c||!garment.test(rest)||/\b(?:anziehen|anprobieren|ausziehen|tragen|wechseln)\s+(?:will|möchte|kann|soll|würde)\b/iu.test(rest))return
  let value=rest.replace(/^(?:(?:sich|mir|nun|jetzt|inzwischen|heute|wieder|bereits|stattdessen|noch|gerade|schon)\s+)+/iu,'')
  const v=lower(verb)
  if(/^(?:trägt|trage)$/u.test(v))value=value.split(/\s+und\s+(?=stellt|geht|tritt|sagt|nimmt|blickt|lächelt|setzt|öffnet|schließt|betritt)\b/iu)[0]
  if(/^tausch/.test(v)||/\bgegen\b/iu.test(value)){
    if(!/\bgegen\s+/iu.test(value))return
    value=value.split(/\bgegen\s+/iu).at(-1)
  }else if(/^(?:zieht|ziehe|hat|habe|legt|lege)$/.test(v)){
    if(/\b(?:aus dem|aus der|aus einem|aus einer|vom Haken|aus den)\b/iu.test(value))return
    if(/\b(?:aus|ab|ausgezogen|abgelegt)\b[.!]*$/iu.test(value))return [outfitKey(c),c.name+' hat '+value.replace(/\s+(?:aus|ab|ausgezogen|abgelegt)\b[.!]*$/iu,'')+' abgelegt.']
    if(!/\b(?:an|angezogen|über|übergezogen|auf|aufgesetzt|angelegt)\b[.!]*$/iu.test(value))return
    value=value.replace(/^.*\b(?:aus|ab) und (?:zieht |legt |setzt )?(?:sich |mir )?/iu,'')
      .replace(/\s+(?:an|angezogen|über|übergezogen|auf|aufgesetzt|angelegt)\b[.!]*$/iu,'')
  }else if(/^(?:ist|bin|schlüpf)/u.test(v)){
    if(!/^in\s+/iu.test(value))return
    if(/^(?:ist|bin)$/.test(v)&&!/\b(?:gekleidet|geschlüpft)\b/iu.test(value))return
    value=value.replace(/^in\s+/iu,'').replace(/\s+(?:gekleidet|geschlüpft)\b[.!]*$/iu,'')
  }else if(/^wechsel|^wechsle/u.test(v)){
    if(!/\b(?:zu|in)\s+/iu.test(value))return
    value=value.split(/\b(?:zu|in)\s+/iu).at(-1)
  }else if(/\b(?:in der Hand|über dem Arm|zum Schrank|zur Tür|in den Schrank|im Arm|mit sich)\b/iu.test(value))return
  if(!garment.test(value))return
  return [outfitKey(c),c.name+' trägt '+value.replace(/[.!]+$/u,'')+'.']
}
export function outfitDefaults(text){
  if(!garment.test(text||''))return []
  return text.split(/(?<=[.!?])\s+|[,;\n]+|\s+(?:und trägt|trägt|mit|im|in|und|wearing|wears)\s+/iu)
    .map(x=>x.trim()).filter(x=>garment.test(x))
}
export function withoutClothes(text){
  if(!garment.test(text||''))return text||''
  return (text||'').split(/(?<=[.!?])\s+|[,;\n]+|\s+(?:und trägt|trägt|mit|im|in|und|wearing|wears)\s+/iu)
    .map(x=>x.trim()).filter(x=>x&&!garment.test(x)).join(', ')
}
export function visualAction(text){
  return text.split(/(?<=[.!?])\s+|\n+/u).filter(x=>!garment.test(x)).join(' ')
}
export function worn(c,current){
  return current.find(x=>x.key===outfitKey(c)||c.baseName&&x.key==='outfit:'+lower(c.baseName))
}
// Distinguish intention, process and outcome. Keys belong to the tracked
// subject, never to the literal tense or a message index.
const phaseKeys=['plan','active','stopped','result']
function progress(t,m,s){
  if(/\b(?:früher|zuvor|damals|gestern|einst|morgen|künftig|hätte|wollte|hatte|war damals|erinnere|erinnert)\b/iu.test(t)&&!/\b(?:will|möchte|plane|plant|werde)\b/iu.test(t))return
  if(/\b(?:verspreche|verspricht|versprechen|versprochen|vereinbaren|vereinbart|verabreden|verabredet|plane|plant|planen)\b.*\bzu \p{L}+/iu.test(t))return
  if(/[?]|\b(?:nicht|nie|kein\p{L}*|vielleicht|wenn|falls|würde|könnte|sollte|gestern|früher|damals|bevor|erinner\p{L}*|angeblich)\b/iu.test(t))return
  const stop=/\b(?:brich[ts]t?|breche|brechen|brach)\b.+\bab\b|\b(?:abgebrochen|abgesagt|abbrechen|gestoppt)\b/iu.test(t)
  const plan=/\b(?:will|wollen|möchte|möchten|plane|plant|planen|werde|werden wir|wir werden|vorhaben|geplant|beabsichtigt)\b/iu.test(t)
  const active=/\b(?:beginne|beginnt|beginnen|anfangen|gerade dabei|arbeite an|arbeitet an|arbeiten an|im Gange|in Arbeit)\b/iu.test(t)
  const phase=plan?'plan':stop?'stopped':active?'active':'result'
  const noun=t.match(/(?:^|\s)(?:[Dd]er|[Dd]ie|[Dd]em|[Dd]en|[Dd]as|[Mm]ein(?:e|en)?|[Dd]ein(?:e|en)?|[Ss]ein(?:e|en)?|[Ii]hr(?:e|en)?|[Uu]nser(?:e|en)?|[Ee]in(?:e|en)?)\s+(?:[\p{Ll}-]+e[nrs]?\s+)?([\p{L}-]+)(?=\s|[.!…]|$)/u)?.[1]
  const actor=t.match(/^(?:dann |jetzt |anschließend )?([\p{L}’-]+)(?:\s+[\p{L}’-]+)?\s+/iu)?.[1]
  const c=actor&&person(s,actor,m)
  const name=c?.name||(/^(?:wir|alle|beide)\b/iu.test(t)?'Gruppe':'')
  // A fitting can be complete even after the garment is taken off. It is
  // distinct from owning or wearing the garment and from another person's fitting.
  if(c&&noun&&garment.test(noun)&&(c.id===m.role||['player','narrator','ooc'].includes(m.role))&&
      !/\b(?:kann|soll|sollst|mag|möchtest|angeblich|habe gehört)\b/iu.test(t)){
    const key='anprobe '+lower(name+' '+noun)
    if(plan&&/\banprobieren[.!…]*$/iu.test(t))return ['plan:'+key,t]
    if(active&&/\b(?:anzuprobieren|Anprobe)\b/iu.test(t))return ['active:'+key,t]
    if(!plan&&/^[\p{L}’-]+ (?:(?:probiere|probiert) (?:gerade |jetzt |nun )?[^,;.!?]+? an|(?:habe|hat) [^,;.!?]+? anprobiert)(?:[.!…,]| und |$)/iu.test(t))
      return ['result:'+key,name+' hat '+noun+' anprobiert.']
  }
  // Separable verbs and concrete nominal plans. Only a witnessed direct action.
  if(name&&noun&&/^\p{Lu}/u.test(noun)&&(c?.id===m.role||['player','narrator'].includes(m.role))&&
      /^(?:[\p{L}’-]+) (?:sage|sagt|sagen|schließe|schließt|schließen|plane|plant|planen) (?:die|das|den|eine|einen|ein) [\p{L}-]+(?: ab)?[.!…]*$/iu.test(t)){
    if(plan)return ['plan:'+lower(noun),t]
    if(/\bab[.!…]*$/iu.test(t))return [(/\bsag/iu.test(t)?'stopped:':'result:')+lower(noun),t]
  }
  if(plan){
    // A modal verb and an article alone are not a plan. Require an actor,
    // a concrete subject and a matching action rather than a sound or mood.
    if(!name||!noun||!/^\p{Lu}/u.test(noun)||
      !/(?:^|\s)(?:öffnen|schließen|abschließen|reparieren|abgeben|schreiben|lesen|erledigen|bringen|mitbringen|holen|anziehen|ausziehen|vorbereiten|beginnen|beenden|tragen|aufbauen|aufräumen|suchen|prüfen|einkaufen|kochen|essen|trinken|besprechen|bearbeiten|verpacken|erstellen|bauen|streichen|reinigen|besuchen|anrufen|abholen)[.!…]*$/iu.test(t))return
  }
  // An incidental action ("... beginnt, zu bellen") does not make
  // the subject at the beginning of the sentence an unfinished task.
  if(active&&(!noun||!/^\p{Lu}/u.test(noun)||!name&&/\bbeginn\p{L}*, .*\bzu \p{L}+/iu.test(t)))return
  // Present-tense repair is ongoing. A later time/place phrase does not
  // identify its object ("reparieren sie vor der Abfahrt").
  if(phase==='result'&&!/\b(?:ist|sind|hat|habe|haben|wurde|wurden|bereits|fertig)\b/iu.test(t)){
    const repair=t.match(/\breparier(?:e|en|t|st)\s+(?:gerade\s+)?(?:(?:den|die|das|ein(?:e|en)?)\s+(?:[\p{Ll}-]+e[nrs]?\s+)?(\p{Lu}[\p{L}-]*)|(?:sie|ihn|es)\b)/u)
    if(repair)return ['active:'+lower(repair[1]||'Reparatur'),t]
  }
  function item(object,value){
    if(!object)return
    const scoped=c&&garment.test(object)?name+' '+object:object
    return [phase+':'+lower(scoped),phase==='result'?value:t]
  }
  const fixture=t.match(/\b([\p{L}-]*(?:tür|fenster|tor|luke|schrank|kiste|truhe|fach|deckel|klappe))\b/iu)?.[1]
  if(fixture&&(!noun||lower(noun)===lower(fixture))){
    const by=c&&/^[\p{L}’-]+ (?:öffne|öffnet|schließe|schließt) /iu.test(t)?' (durch '+name+')':''
    if(/(?:^|\s)(?:öffne|öffnet|öffnen|geöffnet|offen|aufgemacht|aufgeschlossen|aufgestoßen)\b|\b(?:mach[et]|mache|reiß[et])\b.*\bauf\b/iu.test(t))return item(fixture,fixture+' offen'+by+'.')
    if(/(?:^|\s)(?:schließe|schließt|schließen|geschlossen|verschlossen|abgeschlossen|zugemacht|zugeschlagen)\b|\b(?:mach[et]|mache|zieh[et])\b.*\bzu\b/iu.test(t))return item(fixture,fixture+' geschlossen'+by+'.')
  }
  // "die Enden der Linie" is a noun, "eine Linie endet" is spatial.
  if(phase==='result'&&(/\b(?:endet|enden)\b/iu.test(t)||/\bEnden\b/u.test(t))&&
     !/^(?:(?:der|die|das) )?(?:Gespräch|Aussprache|Sitzung|Besprechung|Diskussion|Versammlung|Feier|Probe|Konzert|Veranstaltung|Aufgabe|Reparatur|Arbeit|Projekt|Bericht|Auftrag|Prüfung)\s+endet(?:\s+(?:jetzt|nun))?[.!…]*$/iu.test(t))return
  if(/\b(?:Gespräch|Aussprache|Sitzung|Besprechung|Diskussion|Versammlung|Feier|Probe|Konzert|Veranstaltung|Aufgabe|Reparatur|Arbeit|Projekt|Bericht|Auftrag|Prüfung)\b/iu.test(t)||noun){
    if(phase!=='result'||/\b(?:erledigt|repariert|fertig|fertiggestellt|abgeschlossen|beendet|vorbei|geschafft|vollendet|versendet|verschickt|erledige|beende|beenden|endet|enden|repariere|reparieren|abgegeben|unterschrieben)\b/iu.test(t)){
      const subject=noun||t.match(/^([\p{L}-]+) (?:ist|endet|abgeschlossen|erledigt)/iu)?.[1]
      if(subject&&(!garment.test(subject)||phase!=='result'))return item(subject,t)
    }
  }
  if(!name)return
  const grip=t.match(/^([\p{L}’-]+) (halte|hält|hebe|hebt|nehme|nimmt|ergreife|ergreift) (?:jetzt |noch |weiterhin |vorsichtig )?(?:(?:den|die|das|ein|eine|einen|mein|meine|meinen) |\p{Lu}[\p{L}’-]*s )(?:\p{Ll}+ )?(\p{Lu}[\p{L}-]*)(?: (?:fest|auf|an mich|an sich|in (?:der|meiner|seiner|ihrer) Hand|(?:vom|von der|aus dem|aus der) [\p{L}-]+))?[.!…]*$/u)
  if(grip&&c&&phase==='result'&&!/^(?:Er|Sie|er|sie)$/u.test(grip[1])&&
     (!/^heb/u.test(grip[2])||/ auf[.!…]*$/u.test(t))&&!/^(?:Platz|Abschied|Wort|Hand|Atem|Abstand|Blick|Kopf|Rücksicht|Haltung|Rede|Versprechen|Schluck)$/u.test(grip[3]))
    return ['result:'+lower(grip[3]),name+' hat '+grip[3]+'.']
  if(!noun)return
  // "das Essen" and "das leere Glas" contain no consumption verb.
  if(/^[\p{L}’-]+ (?:(?:trinke|trinkt|trinken|esse|isst|essen|leert|leere)\s+(?:(?:jetzt|gerade|nun|noch) )?(?:(?:mein|sein|ihr|dein|ein)(?:e|en)?|den|die|das)\s+|(?:hat|habe|haben) [^,;.!?]+ (?:getrunken|gegessen|ausgetrunken|aufgegessen)[.!…]*$)/u.test(t)){
    const done=/\b(?:getrunken|gegessen|ausgetrunken|aufgegessen|leert|leere|leer|vollständig|letzten|letzte)\b|\b(?:aus|auf)[.!…]*$/u.test(t)
    return done?item(name+' '+noun,name+' · '+noun+(/^(?:Glas|Flasche|Tasse|Becher|Teller|Schale|Krug|Karaffe)$/iu.test(noun)?' geleert.':' verzehrt.')):['active:'+lower(name+' '+noun),t]
  }
  // Only a direct, unambiguous subject may acquire an object. The first
  // name in a clause such as "Ada sieht, wie Ben den Schlüssel nimmt" is not it.
  const taking=t.match(/^([\p{L}’-]+)\s+(?:(?:nehme|nimmt|ergreife|ergreift)\s+|(?:hat|habe)\s+(?=.+\s(?:genommen|aufgehoben)[.!…]*$))(?:jetzt |nun )?(?:den|die|das|mein(?:e|en)?|dein(?:e|en)?|sein(?:e|en)?|ihr(?:e|en)?|ein(?:en|e)?)\s+(?:[\p{Ll}-]+e[nrs]?\s+)?([\p{L}-]+)(?=\s|[.!…]|$)/iu)
  if(c&&taking&&!/^(er|sie)$/iu.test(taking[1])&&lower(taking[2])===lower(noun)&&!garment.test(noun)&&
    !/\b(?:Abschied|Platz|Rücksicht|Anlauf|Atemzug|Schluck|Blick|Weg|Haltung|Gelegenheit|Wort|Hand)\b/iu.test(noun))return item(noun,name+' hat '+noun+'.')
}

function classify(t,m,correct,s){
  if(!correct&&!explicit.test(t)&&/\b(?:gestern|damals|früher|einst|zuvor|wollte|hatte|hätte|erinnerte|erinnert sich|erinnere mich)\b/iu.test(t))return []
  // Separate completed verbs with different objects; do not let an opening
  // verb apply to an earlier door, or turn a proposed sequence into fact.
  if(!explicit.test(t)&&!uncertain.test(t)&&!/[?]|\b(?:will|möchte|plane|kann|soll|nicht|werde|beginne|beginnt)\b/iu.test(t)){
    const parts=t.split(/(?: und |, )(?=(?:öffnet|öffne|schließt|schließe|nimmt|nehme|legt|lege|stellt|stelle|trinkt|trinke|isst|esse|zieht|ziehe|betritt|betrete|beendet|beende)\s)/iu)
    if(parts.length>1){
      const actor=parts[0].split(/\s+/)[0]
      const taken=parts[0].match(/^(?:Ich|[\p{L}’-]+) (?:nehme|nimmt) (den|die|das) ([\p{L}-]+)\b/u)
      return parts.flatMap((part,i)=>{
        if(i===1&&taken){
          const pronoun={den:'ihn',die:'sie',das:'es'}[taken[1]]
          part=part.replace(/^(lege|legt|stelle|stellt) (ihn|sie|es) /u,(all,v,p)=>
            p===pronoun?v+' '+taken[1]+' '+taken[2]+' ':all)
        }
        return classify(i?actor+' '+part:part,m,correct,s)
      })
    }
  }
  if(correct)t=correctionLine(t)
  const label=t.match(explicit)
  if(label){
    const type=labels[lower(label[1])]||'object'
    const text=label[2]
    if(type==='object'){
      const match=text.match(/^(?:(?:der|die|das)\s+)?([\p{L}-]+)\s+(?:im|in|am|auf|bei|unter|neben|hinter|vor|über)\s+/iu)
      return [[objectKey(text)||(match?'object:'+lower(match[1]):type),text]]
    }
    if(['outfit','mood','condition'].includes(type)){
      const c=person(s,text.split(/[:,]/)[0],m)||person(s,text.split(/[\s,:]+/)[0],m)
      if(c)return [[type+':'+lower(c.name),text]]
    }
    return [[type,text]]
  }
  if(/\bnicht(?: mehr)?\s+/iu.test(t)){
    if(!correct)return []
    // A negation without a replacement must never become a positive time or place.
    if(/\b(?:sind|seid|befinden|bin|sitze|steht|sitzen|stehen) (?:jetzt )?nicht (?:mehr )?(?:in|im|am|an|auf|bei|vor)\b/iu.test(t))return [['place',t]]
    if(time.test(t))return [['when',t]]
    const key=objectKey(t.replace(/\bnicht(?: mehr)?\s+/iu,''))
    return key?[[key,t]]:[]
  }
  const step=progress(t,m,s)
  if(!correct&&/\b(?:will|wollen|möchte|möchten|plane|plant|planen|werde|werden wir|wir werden|vorhaben|geplant|beabsichtigt)\b/iu.test(t))
    return step?.[0].startsWith('plan:')?[step]:[]
  if(step&&!step[0].startsWith('result:'))return [step]
  if(/[?]\s*$/.test(t)||(!correct&&uncertain.test(t)))return []
  const fields=[]
  const body=t.match(/^([\p{L}’-]+) (?:hat|habe|ist|bin|verletzt sich|verletze mich) (?:nun |jetzt |noch |wieder )?(?:am |an der |eine |einen )?(verletzt|gesund|schmerzfrei|erschöpft|krank|Fieber|Kopfschmerzen|Wunde|Verletzung|Prellung|Schmerzen|Hand|Arm|Fuß|Bein|Knie)(?: [^.!?]+)?[.!]*$/iu)
  const injured=body&&person(s,body[1],m)
  if(injured&&!/\b(?:kann|soll|hätte|war|könnte)\b/iu.test(t)&&
     (!/^(?:Hand|Arm|Fuß|Bein|Knie)$/iu.test(body[2])||/verletzt|schmerzt|geheilt/iu.test(t)))
    fields.push(['condition:'+lower(injured.name),t.replace(/^(?:Ich|Er|Sie)\b/iu,injured.name).replace(/ habe /u,' hat ').replace(/ bin /u,' ist ').replace(/ verletze mich /u,' verletzt sich ')])
  const environment=t.match(/^(?:Das |Die |Der )?(Licht|Lampe|Heizung|Strom|Bühnenlicht|Scheinwerfer) (?:ist|bleibt|geht) (?:nun |jetzt |wieder )?(an|aus|eingeschaltet|ausgeschaltet|defekt|kaputt)[.!]*$/iu)
  if(environment)fields.push(['result:'+lower(environment[1]),t])
  const when=t.match(time)
  const solo=/\bich\s+(?:bin|sitze|stehe|befinde)\b/iu.test(t)
  const moving=movement(t,m)||(!solo||m.role==='player'||m.role==='ooc'||!m.role)&&
    (change.test(t)||location.test(t))||/\b(?:jetzt|nun|inzwischen|mittlerweile|später) (?:sind|sitzen|stehen|befinden|warten) wir\b/iu.test(t)||/^(?:Szenenwechsel|Ortswechsel)\b(?=.*\p{L})/iu.test(t)
  const obj=objectKey(t)
  if(when&&(moving||correct||/^(?:Es ist|Am |Jetzt|Inzwischen|Mittlerweile|Gegen |Um |Heute|Später|Der (?:Morgen|Abend)|Die Nacht)/iu.test(t)||t===when[0]+'.'))
    fields.push([/^\d{1,2}\.\d{1,2}\./.test(when[0])?'date':'when',when[0]])
  if((moving||(/^(?:im|am|in|auf|vor)\s+/iu.test(t)&&correct&&!when))&&!obj){
    const place=spatial(when?t.replace(when[0],'').replace(/^(?:Am|Um|Gegen)\s+/iu,''):t)
      .replace(/^.*?\b(?:vom|von der|aus (?:der|dem))\s+[\p{L}-]+\s+(?=(?:ins|in |zum|zur|nach ))/iu,'')
    if(/\b(?:wir verlassen|ich verlasse)\b/iu.test(t)&&!destination.test(t))fields.push(['place',''])
    else if(tidy(place)&&(!location.test(t)||location.test(place)))fields.push(['place',tidy(place)])
  }
  if(obj)fields.push([obj,placement(t)])
  else if(step&&!moving)fields.push(step)
  if(correct&&!fields.length){
    const fact=t.match(/^(?:der |die |das )?([\p{L}-]+) (?:ist|hat|heißt|bleibt|gehört)\s+/iu)
    if(fact&&!/^(?:es|sie|er|ich|wir|hier|heute)$/iu.test(fact[1]))fields.push(['fact:'+lower(fact[1]),t])
  }
  const clothes=clothing(t.replace(/\s+(aus|ab|an|über|auf)(?:,\s*| und )(?!(?:einen?|eine|das|die|den|meine?|ihre?|seine?)\b).+$/iu,' $1'),s,m)
  if(clothes)fields.push(clothes)
  if(/\b(?:wir (?:beginnen|arbeiten|kochen|spielen|reparieren|bereiten|bauen|verpacken|packen)|sind (?:jetzt )?(?:dabei|fertig)|gerade dabei|beschäftigt mit)\b/iu.test(t))fields.push(['activity',t])
  if(/\b(?:sprechen|reden|diskutieren|unterhalten uns) (?:gerade |jetzt )?(?:über|von)\b/iu.test(t))fields.push(['topic',t])
  return fields
}

// Keep an observation as evidence of what was perceived. Its content
// (including a quotation) is not itself a performed action or verdict.
const observation=/^(?:ich (?:lese|sehe|höre|beobachte|erlebe|erfahre|entdecke|bemerke|erkenne|finde heraus|bekomme mit|stelle fest|werde Zeuge|habe .+ (?:gelesen|gehört|gesehen|erlebt))\b|(?:in |im |auf |aus |darin |darauf |hier |dort ).{0,80}\b(?:steht|lese ich|höre ich|sehe ich|erfahre ich)\b|[\p{L}’-]+ (?:schrieb|schreibt|berichtet|gestand|flüstert mir)\b)/iu
const hypothesis=/[?]|\b(?:ich denke|vermute|glaube|hoffe|plane|möchte|vielleicht|wenn|falls|würde|könnte|womöglich|vermutlich|angeblich|anscheinend|wohl|will ich)\b/iu
const disclosed=/\b(?:laut vor|laut (?:aus|für)|zeige allen .+ (?:Inhalt|Text)|erzähle allen davon|für alle hörbar|wir (?:lesen|sehen|hören))\b/iu
function evidence(text){
  if(!text.includes('*'))return []
  return splitStage(text).filter((_,i)=>i%2).flatMap(p=>p.slice(1,-1).split(/(?<=[.!…])\s+(?=(?:Ich |Im |Auf |In |Darin |Dort |Hier |Darauf ))/u))
    .map(tidy).filter(line=>observation.test(line)&&!hypothesis.test(line)&&line.length>=14)
}
function distribute(s,m){
  delete m.limits
  if(!m.text||m.private||m.role==='image'||!m.participants)return
  const hearing=new Set(s.cast.filter(c=>c.hearing).map(c=>c.id))
  const initial=new Set(m.seen),present=new Set(m.seen)
  const limits=new Map(),parts=splitStage(m.text)
  let offset=0,locations,changed=false
  for(const [i,part] of parts.entries()){
    if(!part)continue
    const start=offset
    offset+=part.length
    if(!part.trim())continue
    const stage=i%2===1,body=stage?part.slice(1,-1).trim():part.trim()
    const moves=stage&&['player','narrator'].includes(m.role)?sentences(narrative(body)).map(l=>journey(l,m,s)).filter(Boolean):[]
    const newly=new Set()
    for(const move of moves){
      if(move.hearing){
        for(const who of move.ids){present.add(who);hearing.add(who);newly.add(who)}
        changed=true
      }else if(!move.detail&&!move.stationary&&!move.ids.includes('player')){
        locations??=journal(s).current
        const scene=locations.find(x=>x.key==='place')?.text
        for(const who of move.ids){
          if(!move.exit&&(move.back&&!move.place||samePlace(scene,move.place))){
            if(!present.has(who))newly.add(who)
            present.add(who);hearing.delete(who)
          }else if(move.exit||move.place)present.delete(who)
        }
        changed=true
      }else if(!move.detail&&!move.stationary&&move.ids.includes('player')&&move.place){
        locations??=journal(s).current
        if(samePlace(locations.find(x=>x.key==='place')?.text,move.place))continue
        for(const c of s.cast){
          const known=locations.find(x=>x.key==='where:'+c.id)
          if(!move.ids.includes(c.id))present.delete(c.id)
          if(known?.away&&!known.last&&!known.reason&&samePlace(known.text,move.place)&&!c.manualMode){
            present.add(c.id);newly.add(c.id)
          }
        }
        changed=true
      }
    }
    const internal=stage&&m.role==='player'&&/(?:^|[.!]\s+)(?:ich (?:denke|vermute|glaube|hoffe|überlege|frage mich)\b)/iu.test(body)
    const limited=stage&&m.role==='player'&&!disclosed.test(body)&&
      body.split(/(?<=[.!…])\s+/u).some(x=>observation.test(x)&&
        /[:,„"»]|\b(?:dass|wie|steht|mit|heimlich|leise|still|erlebe|erfahre)\b/iu.test(x))
    // A named author knows their own words. Ownership or proximity alone
    // is not authorship. Never disclose a neighbouring action with a quote.
    const author=limited&&body.match(/^Ich lese,? was ([\p{L}’-]+) (?:schrieb|geschrieben hat|gesagt hat):\s*[„"»][^"“”«]+[“”"«][.!]?$/iu)
    const known=author&&person(s,author[1],m)
    for(const c of s.cast){
      if(c.id===m.role)continue
      const departing=stage&&initial.has(c.id)&&moves.some(x=>x.ids.includes('player')||x.ids.includes(c.id))&&sentences(body).length===1
      if(internal||limited&&known?.id!==c.id||!present.has(c.id)&&!departing||newly.has(c.id)&&sentences(body).length>1||
         hearing.has(c.id)&&!newly.has(c.id)&&(stage||parts.length===1&&m.role!=='player'&&!/^["„»].+[“"«]$/u.test(body))){
        if(!limits.has(c.id))limits.set(c.id,[])
        limits.get(c.id).push([start,offset])
      }
    }
  }
  if(changed)m.seen=[...new Set([...initial,...present])].filter(id=>!m.audience||m.audience.includes(id))
  if(limits.size){
    const restricted=[...limits].filter(([id])=>m.seen.includes(id)).map(([id,skip])=>({id,skip}))
    if(restricted.length)m.limits=restricted
  }
}
// Preserve who could witness each new contribution. Old stories have no audience log.
// null = ordinary post, [] = unresolved private address, never infer a thought.
export function whisper(s,text){
  if(!text)return null
  const prefix=text.match(/^\s*\*?nur (?:für|an)\s+([^,:;*!?\n.]+)/iu)
  const cues=[...text.matchAll(/\bflüster(?:e|st|t|n|te|ten|test|tet)?\b\s*(?:nur\s+)?(?:zu\s+|an\s+)?@?([\p{L}’'-]+)?/giu)]
  if(!prefix&&!cues.length)return null
  const labels=[...(prefix?[prefix[1]]:[]),...cues.map(m=>m[1]||'')]
  const cast=knownCast(s).filter(c=>c.mode!=='away')
  let id
  for(const name of labels){
    const to=cast.filter(c=>[lower(c.name),shortName(c),lower(c.given)].includes(lower(name))&&name)
    if(to.length!==1||id&&id!==to[0].id)return []
    id=to[0].id
  }
  return [id]
}
export function witness(s,m,publicOnce=false){
  delete m.labels
  for(const c of knownCast(s))if(c.baseName){
    const labels=[c.name,c.given,c.family].filter(n=>n&&lower(m.text).includes(lower(n))).map(lower)
    if(labels.length)(m.labels??={})[c.id]=labels
  }
  // Bind name resolution to the cast at posting time, including absent members.
  if(m.role!=='image')m.participants??=s.cast.map(c=>c.id)
  m.manualOnly??=!enabled(s,'automatic')
  const cast=s.cast.filter(c=>m.audience?m.audience.includes(c.id):c.mode!=='away')
  if(m.role==='ooc'){m.seen=[];return m}
  // Edits can narrow a recorded private audience, never make it public.
  let circle=m.circle??(m.private?m.seen?.filter(x=>x!=='player'):m.audience?null:s.circle)
  if(!circle&&!publicOnce){
    const inferred=whisper(s,m.text)
    if(m.role==='player'&&inferred&&!inferred.length)throw Error('unclearWhisper')
    if(inferred)circle=inferred
  }
  if(circle||m.thought){
    m.private=true
    m.audience=cast.map(c=>c.id)
    m.circle=m.thought?[]:cast.filter(c=>circle?.includes(c.id)||c.id===m.role).map(c=>c.id)
    m.thought=m.role==='player'&&!m.circle.length
    m.seen=[...m.circle]
  }else m.seen=cast.map(c=>c.id)
  distribute(s,m)
  introductionAt(s,m)
  return m
}
export const knows=entitled
// An arriving guest can perceive the physical meeting place. Do not copy
// earlier turns, dialogue, genitive ownership or annotations into their view.
function meetingPlace(s,all,index){
 for(let i=index-1;i>=Math.max(0,index-12);i--){
   const m=all[i]
   if(!['player','narrator'].includes(m.role)||m.private||m.thought||m.limits||m.circle||
      m.ignoreMemory||m.silent||m.declinedContact||m.visit||m.contacts||!m.text)return
   if(/\b(?:verlasse[n]?|verlässt|ortswechsel|stunden später|am nächsten|gehe weiter|verschwinde[n]?)\b/iu.test(m.text))return
   if(m.role!=='player'||m.manualOnly)continue
   const action=m.text.trim().match(/^\*([^*]+)\*/u)?.[1]
   if(!action)continue
   for(const line of sentences(action).reverse()){
     if(hypothesis.test(line)||/\b(?:erinnere|denke|gestern|damals|früher|lese|träume|sage|frage|nicht)\b/iu.test(line))continue
     const stamp=setting(line,m)
     if(stamp?.place&&!/ (?:des|der) \p{Lu}/u.test(stamp.place.slice(5)))return stamp.place
     const move=journey(line,m,s)
     if(move?.ids.includes('player')&&!move.detail&&move.place&&/^(?:\p{Ll}[\p{L}-]+ ){0,2}\p{Lu}[\p{L}-]{1,48}$/u.test(move.place))return move.place
     const place=openingPlace(line)
     if(place&&place.length<=64&&!/ (?:des|der) \p{Lu}/u.test(place.slice(5))&&
        /^ (?:stehe|sitze|warte|gehe|laufe|bin|bleibe) ich\b/iu.test(line.slice(place.length)))return place
   }
 }
}
export function journal(s,id,diaryTrace){
  const removed=new Map()
  const fields=new Map(),latest=new Map(),events=[],overrides=new Map()
  const history=[],all=s.messages||[], archive=[]
  // Evaluate recent public statements against their pre-turn state. Only
  // return categories and public source positions to the player, never secrets.
  const hints=[],inspect=!id&&!diaryTrace&&enabled(s,'plausibility')
  function hint(kind,i,old){
    if(!inspect||i<all.length-8||all[i]?.dismissHints||all[i]?.private||all[i]?.thought||
       all[i]?.ignoreMemory||old?.source===i||all[old?.source]?.private||hints.some(h=>h.i===i&&h.kind===kind))return
    hints.push({kind,i,source:old?.source})
  }
  const clues=new Map()
  function checkClaim(m,i){
    if(!inspect||m.role==='ooc'||m.thought||m.ignoreMemory)return
    for(const match of m.text.matchAll(/\b(?:Codewort|Kennwort|Parole|Losung|Passwort) (?:ist|lautet) [„"»]?([\p{L}\d_-]{4,48})/giu)){
      const term=lower(match[1])
      const prior=clues.get(term)
      if(prior&&s.cast.some(c=>c.id===m.role)&&!prior.has(m.role))hint('hintKnowledge',i)
      const seen=prior||new Set()
      for(const who of [m.role,...(m.seen||[])])if(lower(perceived(m,who).text).includes(term))seen.add(who)
      clues.set(term,seen)
    }
  }
  const places=locations(s,fields,diaryTrace,id)
  const lastText=all.findLastIndex(x=>x.text&&!x.silent)
  let moved=false
  function state(k,text,at,source,forced=false){
    const [type,subject]=k.split(':')
    if(!forced&&['plan','active'].includes(type)){
      const prior=fields.get('result:'+subject)||fields.get('stopped:'+subject)
      if(prior&&/\b(?:anprobiert|erledigt|repariert|fertiggestellt|abgeschlossen|beendet|abgesagt|abgebrochen|beende|erledige)\b| ab[.!…]*$/iu.test(prior.text)&&
        !/\b(?:erneut|neue[snrm]?|wieder|noch einmal)\b/iu.test(text)&&
        Number.isInteger(source)&&(subject?.startsWith('anprobe ')||all[source]?.role===all[prior.source]?.role))return
      if(prior&&subject?.startsWith('anprobe '))fields.delete('result:'+subject)
    }
    if(phaseKeys.includes(type)||type==='object'||type==='outfit'){
      for(const field of [...fields.keys()]){
        const [kind,part]=field.split(':')
        if(!phaseKeys.includes(kind)&&kind!=='object')continue
        if(part!==subject&&!(type==='outfit'&&part&&part.startsWith(subject+' ')&&garment.test(part)&&lower(text).includes(part.slice(subject.length+1))))continue
        if(['plan','active','stopped'].includes(type)&&['result','object'].includes(kind))continue
        fields.delete(field)
        latest.set(field,at)
      }
      if(type==='result'||type==='stopped'){
        for(const slot of ['activity','topic','situation']){
          const old=fields.get(slot)
          if(old&&(lower(old.text).includes(subject)||slot==='topic'&&/gespräch|diskussion|aussprache/u.test(subject)))fields.delete(slot)
        }
      }
    }
    if(k.startsWith('outfit:')){
      const owner=person(s,k.slice(7))
      if(owner)k=outfitKey(owner)
      // Preserve separate negative facts until the same garment is put on.
      if(forced||!text)removed.delete(k)
      const off=removed.get(k)||new Map()
      const items=(text.match(/[\p{L}-]+/gu)||[]).filter(w=>garment.test(w))
      for(const item of items){
        if(text.endsWith(' abgelegt.'))off.set(lower(item),item)
        else off.delete(lower(item))
      }
      removed.set(k,off)
      if(owner&&off.size>1&&text.endsWith(' abgelegt.'))text=owner.name+' hat '+[...off.values()].join(', ')+' abgelegt.'
      else if(off.size&&!text.endsWith(' abgelegt.'))text+=' Abgelegt: '+[...off.values()].join(', ')+'.'
      const action=fields.get('situation')
      if(action&&!action.forced&&garment.test(action.text)&&owner&&words(action.text).includes(lower(owner.name).split(' ')[0]))fields.delete('situation')
    }
    if(k==='activity'&&!fields.get('situation')?.forced)fields.delete('situation')
    if(k==='place'){
      moved=true
      places.shared(source,at,text)
      for(const field of [...fields.keys()])if(field.startsWith('active:'))fields.delete(field)
      for(const field of ['activity','topic','situation'])if(fields.get(field)?.at!==at)fields.delete(field)
    }
    if(k==='outfit'||k==='object'){
      for(const field of fields.keys())if(field.startsWith(k+':'))fields.delete(field)
    }
    if(k.includes(':')){
      const [type,subject]=k.split(':')
      const general=fields.get(type)
      if(general&&lower(general.text).split(/[^\p{L}-]+/u).includes(subject.split(' ')[0]))fields.delete(type)
    }
    latest.set(k,source==='manual'?at+.5:at)
    if(!text){fields.delete(k);return}
    fields.set(k,{key:k,text,at,source,forced})
    if(diaryTrace&&(/^(plan|active|result|stopped):/.test(k)||['place','date','when','activity'].includes(k)))
      diaryTrace.push({key:k,text,at,source})
  }
  for(const [key,value] of Object.entries(s.changes||{})){
    if(value.after>all.length)continue
    if(!overrides.has(value.after))overrides.set(value.after,[])
    overrides.get(value.after).push([key,value])
  }
  function apply(i){for(const [k,v] of overrides.get(i)||[]){
    if(k.startsWith('where:'))places.manual(k,v,i)
    else state(k,v.text,i,'manual',true)
  }}
  const late=id&&all.some(m=>m.contacts?.includes(id)||m.visit?.created&&m.visit.id===id)
  const initial=all.find(m=>m.participants)?.participants||s.cast.map(c=>c.id)
  const openingCast={role:'player',participants:initial,seen:initial}
  let trip
  const openingLines=sentences(narrative(s.scene||''))
  for(const line of openingLines){
    trip=absence(line,openingCast,s,trip)
    if(trip){places.absent(trip,'opening');continue}
    const keys=classify(line,{role:'player'},false,s)
    const stamp=setting(line,openingCast)
    if(stamp?.when&&!keys.some(([k])=>k==='when'))keys.push(['when',stamp.when])
    if(stamp?.place&&!fields.has('place')&&!keys.some(([k])=>k==='place'))keys.push(['place',stamp.place])
    const start=line.match(time)
    if(start&&line.startsWith(start[0])&&!keys.some(([k])=>k==='place')){
      if(!keys.some(([k])=>k==='when'||k==='date'))keys.push(['when',start[0]])
      const rest=tidy(line.slice(start[0].length))
      if(!fields.has('place')&&openingPlace(rest))keys.push(['place',openingPlace(rest)])
    }
    // A prepositional opening is a fallback. A following description of
    // objects on a table must never replace the declared location.
    if(!keys.length&&!fields.has('place')&&openingPlace(line)&&
       !/\b(?:liegt|liegen|steht|stehen|sitzt|sitzen|hängt|hängen|befindet)\b/iu.test(line))keys.push(['place',openingPlace(line)])
    const move=journey(line,openingCast,s)
    if(!fields.has('place')&&move?.stationary&&!move.detail&&move.place&&/^(?:Im|In der|In dem) /iu.test(spatial(line))&&
       !openingLines.some(x=>/^Ich (?:bin|stehe|sitze|warte|befinde|arbeite) (?:im |in |am )/iu.test(x)))
      state('place',move.place,0,'opening')
    if(move&&!move.detail&&move.place&&move.ids.includes('player')){
      places.apply(move,openingCast,'opening')
      state('place',move.place,0,'opening')
    }
    for(const [k,v] of keys)if(k!=='place'||!move)state(k,v,0,'opening')
    if(move&&!move.ids.includes('player')||move?.detail)places.apply(move,openingCast,'opening')
  }
  const startPlace=fields.get('place')?.text
  if(late)for(const k of fields.keys())if(!['place','date','when'].includes(k))fields.delete(k)
  for(const item of fields.values())if(item.key.startsWith('where:')&&item.key!=='where:player'&&
      item.text&&startPlace&&!item.pose&&!item.hearing&&!item.last&&!samePlace(item.text,startPlace))item.away=true
  moved=false
  apply(0)
  for(const [i,post] of all.entries()){
    const m=perceived(post,id)
    if(inspect&&post.text)checkClaim(post,i)
    if(m.silent){apply(i+1);continue}
    if(m.text){
      const visible=diaryTrace?entitled(m,id):visibleTo(s,m,id)
      if(!visible){
        // A return is not permission to read the rest of the missed post.
        // Only an explicit destination in the return clause is observable.
        if(id&&m.participants?.includes(id)&&!m.private&&!m.thought&&!m.ignoreMemory&&/zurück|wieder da|herein/iu.test(m.text)){
          for(const line of sentences(physical(m.text,m.role))){
            const move=journey(line,m,s)
            if(!move?.back||!move.ids.includes(id))continue
            fields.delete('where:'+id)
            state('when',move.when||'',i+1,i)
            state('place',move.place,i+1,i)
          }
        }
        apply(i+1);continue
      }
      const regie=m.role==='ooc'
      const historical=regie&&id&&i!==lastText
      if(!historical)history.push(m)
      const at=history.length, ooc=m.role==='ooc'
      const correct=ooc&&instruction.test(m.text.trim())
      // Free direction is an instruction for the next turn. It must not
      // freeze an unperformed deed in the panel or mask the actual reply.
      if(regie&&!stateDirective(m.text)&&!absence(sentences(m.text)[0]||'',m,s)){
        if(!m.ignoreMemory&&(m.memo||m.star)&&(historical||!id))
          events.push({i,at,name:m.name,text:m.memo||m.text,pin:true})
        apply(i+1);continue
      }
      const entries=[]
      let updated=false
      const body=m.text.trim().replace(instruction,'')
      const actions=ooc?stateInput(body):physical(body,m.role)
      const observed=m.role==='player'&&!m.ignoreMemory&&!m.manualOnly?evidence(body):[]
      if(observed.length&&!m.star&&!m.memo){
        events.push({i,at,name:m.name+' · Wahrnehmung',text:observed.join(' '),observed:true})
      }
      const lines=sentences(actions)
      trip=null
      // Agreements and other memorable utterances remain events with their
      // original audience. They cannot overwrite physical scene fields.
      if(!ooc&&actions!==body){
        const parts=m.role==='player'?splitStage(body):[body]
        const speech=parts.length>1?parts.filter((_,n)=>!(n%2)):[...body.matchAll(dialogue)].map(q=>q[0])
        for(const q of speech){
          let previous
          for(const line of sentences(q)){
            if(plans.test(line)&&!line.includes('?')&&!uncertain.test(line))entries.push(line)
            // Spoken information can explain an existing absence to a witness.
            // It cannot make a present person leave or make anyone return.
            previous=!m.ignoreMemory&&absence(line,m,s,previous)
            if(previous&&previous.ids.every(person=>m.seen&&!m.seen.includes(person)))places.absent(previous,i)
          }
        }
      }
      for(const source of lines){
        const line=ooc?correctionLine(source):source
        if(!ooc&&belief(line))continue
        if(m.role==='player'&&(/^\s*ich (?:vermute|denke|glaube|hoffe|überlege|frage mich)\b/iu.test(line)||
           observation.test(line)&&/[:,]|\b(?:dass|wie|steht)\b/iu.test(line)))continue
        // A request to recall an agreement isn't itself an agreement.
        if(!ooc&&/(?:^|,\s*)(?:bitte\s+)?(?:sag(?:e|t)?|nenn(?:e|t)?|erzähl(?:e|t)?|verrat(?:e|et)?|erkläre?)\s+(?:mir|uns)\b/iu.test(line))continue
        trip=!m.ignoreMemory&&absence(line,m,s,trip)
        if(trip){places.absent(trip,i);updated=true;continue}
        const move=!m.ignoreMemory&&journey(line,m,s)
        const tick=!m.private&&advance(line,fields.get('when')?.text)
        const keys=tick?[['when',tick]]:classify(line,m,correct,s)
        const stamp=!ooc&&!m.ignoreMemory&&setting(line,m)
        if(stamp?.when&&!keys.some(([k])=>k==='when'))keys.push(['when',stamp.when])
        if(stamp?.place&&!move&&!fields.has('place')&&!keys.some(([k])=>k==='place'))keys.push(['place',stamp.place])
        if(!move&&m.participants&&(/^(?:wir beide|wir|beide|alle|ich)\b.*\b(?:zum|zur|ans|an den|am|auf den) (?:[\p{Ll}-]+ )?(?:Tisch|Fenster|Stuhl|Sofa|Tür|Schrank|Regal|Tresen|Bett|Sessel|Wand)\b/iu.test(line)||
            /\b(?:falls|wenn|vielleicht|möchten|wollen|könnten|sollten|würden|bevor|planen|nachher|demnächst)\b/iu.test(line))){
          for(let j=keys.length-1;j>=0;j--)if(keys[j][0]==='place'&&!explicit.test(line))keys.splice(j,1)
        }
        if(move){
          if(move.when){
            state('when',move.when,i+1,i)
            for(let j=keys.length-1;j>=0;j--)if(keys[j][0]==='when')keys.splice(j,1)
          }
          if(inspect&&move.stationary&&!move.detail&&move.place&&!move.back&&m.role!=='player'&&!ooc){
            for(const who of move.ids){
              const prior=fields.get('where:'+who)||fields.get('place')
              if(prior?.text&&!samePlace(prior.text,move.place))hint('hintPlace',i,prior)
            }
          }
          places.apply(move,m,i)
          if(id&&move.back&&move.ids.includes(id)&&move.place)state('place',move.place,i+1,i)
          if(move.pose)moved=true
          updated=true
          if(move.detail||!move.ids.includes('player')){
            for(let j=keys.length-1;j>=0;j--)if(keys[j][0]==='place')keys.splice(j,1)
          }else if(move.place||move.exit){
            const key=keys.find(([k])=>k==='place')
            if(key)key[1]=move.place
            else keys.push(['place',move.place])
          }
        }
        const topic=topicKey(line)
        if(topic&&!line.includes('?')&&!/\bnicht\b/iu.test(line)&&(correct||plans.test(line))&&!/^(?:wo|was|wie|welch|wer|sag |kennst|bitte)/iu.test(line)&&
           /\b(?:ist|lautet|heißt|vereinbar\p{L}*|gilt|bleibt|ändern|ändern wir|ab jetzt)\b|[:„"]/iu.test(line))
          keys.push([topic,line])
        for(const [k,v] of keys){
          if(m.private&&(phaseKeys.includes(k.split(':')[0])||!ooc&&(['place','when','date'].includes(k)||/^(object|outfit|mood|condition)/.test(k))))continue
          if(k==='place'&&(!ooc&&m.role!=='player'&&m.role!=='narrator'||/\b(?:morgen|bald|gleich|später einmal|wollen|werde|vielleicht|falls)\b/u.test(line)))continue
          const old=fields.get(k)||k.startsWith('object:')&&fields.get('result:'+k.slice(7))
          if(inspect&&!ooc&&!/\b(?:erneut|noch einmal|absichtlich|wieder|korrigiere|inzwischen|jetzt|nun|neue[snmr]?)\b/iu.test(line)){
            if(old&&lower(old.text)!==lower(v)){
              if(k.startsWith('object:')&&/\b(liegt|steht|ist|steckt|hängt|bleibt)\b/iu.test(line))hint('hintObject',i,old)
              if(k.startsWith('outfit:')&&!/zieh|wechsel|tausch|schlüpf|leg.+ab/iu.test(line))hint('hintOutfit',i,old)
            }
            const prior=fields.get(k.replace(/^(?:active|plan):/u,'result:'))
            if(prior&&/^(active|plan|result):/u.test(k)&&(/\b(?:fertig|abgeschlossen|beendet|erledigt|repariert|anprobiert)\b/iu.test(prior.text)||
               k.startsWith('result:')&&lower(prior.text)===lower(v)))hint('hintRepeat',i,prior)
          }
          if(old&&!ooc&&m.role!=='player'){
            if(k.startsWith('fact:'))continue
            const changed=k.startsWith('outfit:')&&/\b(?:ziehe|zieht|schlüpft|schlüpfe|wechselt|wechsle|tauscht|tausche|angezogen|ausgezogen|abgelegt|jetzt|nun|inzwischen)\b/iu.test(line)
            if(old.forced&&!changed&&!(m.role==='narrator'&&(move?.ids.includes('player')||change.test(line)||movement(line,m)||/später|nächsten|nun|mittlerweile|inzwischen/iu.test(line))))continue
          }
          if(!ooc&&m.role!=='player'&&old){
            // A bare description must not reverse a witnessed outfit change.
            if(k.startsWith('outfit:')&&
              !/\b(?:ziehe|zieht|angezogen|umgezogen|ausgezogen|abgelegt|schlüpft|schlüpfe|wechselt|wechsle|tauscht|tausche|legt|lege|aufgesetzt|übergezogen)\b/iu.test(line)&&
              (removed.get(k)?.size||!/(?:\b(?:jetzt|nun|inzwischen|stattdessen|mittlerweile)\b|^auf .{0,55}(?:Wunsch|Bitte)\b)/iu.test(line)))continue
            // A passing descriptive restatement cannot undo a confirmed transition.
            if(/^(?:object|result):/.test(k)&&/\b(?:steht|liegt|ist|bleibt|befindet)\b/iu.test(line)&&
              !/\b(?:geöffnet|geschlossen|eingeschaltet|ausgeschaltet|gestellt|gelegt|umgestellt|verschoben|geheilt|repariert|beendet|erledigt)\b/iu.test(line))continue
          }
          state(k,v,i+1,i,ooc);updated=true
        }
        if(keys.some(([k,v])=>k.startsWith('result:')||k.startsWith('outfit:')&&v.endsWith(' abgelegt.'))&&!m.private&&!ooc)entries.push(line)
        if(!move&&!keys.length&&!ooc&&!observed.some(x=>x.startsWith(line))&&!line.includes('?')&&!uncertain.test(line.replace(/wir werden|wollen|geplant/giu,''))){
          if(plans.test(line))entries.push(line)
          else if(id&&visible&&!m.ignoreMemory&&!m.star&&!m.memo&&line.length>=18)archive.push({i,at,name:m.name,text:line})
        }
        if(correct&&!keys.length)entries.push(line)
      }
      if(visible&&!ooc&&!m.private&&!m.visit){
        const action=actionText(garment.test(actions)?actions.replace(/\*([^*\n]+)\*/gu,(_,part)=>'*'+visualAction(part)+'*'):actions)
        if(updated&&!fields.get('situation')?.forced)fields.delete('situation')
        if(action&&!hypothesis.test(action)&&!observed.length&&(!updated||/\b(?:nimmt|nehme)\b/iu.test(action)&&action.includes('. '))&&!fields.get('situation')?.forced&&!action.includes('?'))
          state('situation',m.name+': '+action,i+1,i)
      }
      if(ooc&&correct&&!updated&&!entries.length)entries.push(m.text)
      if(id&&m.contacts?.includes(id)&&(!fields.has('place')||fields.get('place').source==='opening')&&!fields.has('where:'+id)){
        const place=meetingPlace(s,all,i)
        if(place)state('place',place,i+1,i)
        // Share only the clock of the current physical scene, never old prose.
        for(let j=i-1;j>=Math.max(0,i-12);j--){
          const prev=all[j]
          if(prev.private||prev.limits||prev.silent||prev.ignoreMemory||prev.thought||prev.role==='ooc'||/später|am nächsten/iu.test(prev.text||''))break
          const tick=sentences(physical(prev.text||'',prev.role)).reverse().map(line=>setting(line,prev)?.when).find(Boolean)
          if(tick){
            if(!fields.has('when')||fields.get('when').source==='opening')state('when',tick,i+1,i)
            break
          }
        }
      }
      if(!ooc&&m.contacts)for(const id of m.contacts){
        if(s.cast.some(c=>c.id===id))places.visit({visit:{id,type:'enter'}},i)
      }
      if(!ooc&&m.visit){
        places.visit(m,i)
        entries.push(m.visit.name+(m.visit.type==='enter'?' kam hinzu.':' ging fort.'))
      }
      if(inspect&&!ooc&&entries.length&&plans.test(m.text)&&/versprech|vereinbar|verabred/iu.test(m.text)){
        const prior=events.findLast(e=>e.i>=0&&all[e.i]?.role===m.role&&lower(e.text)===lower(entries.join(' ')))
        if(prior)hint('hintPromise',i,{source:prior.i})
      }
      const auto=entries.join(' ')
      if(visible&&!m.ignoreMemory&&(auto||m.star||m.memo)){
        const value=m.memo||(m.star?m.text:auto)
        events.push({i,at,name:m.name,text:value,pin:!!m.star||correct,correction:correct})
      }
    }
    apply(i+1)
  }
  const current=[...fields.values()].sort((a,b)=>Number(b.forced)-Number(a.forced)||b.at-a.at)
  // Hide superseded pins, including imported legacy lines, without destroying the originals.
  function stale(t,pos){
    return sentences(t.replace(/^!?[^:]+:\s+(?!(?:\/\/))/u,p=>p.startsWith('!')&&!explicit.test(t.slice(1))?'':p).replace(/^!/,'')).some(line=>{
      const m=all[pos-1]||openingCast
      const movement=journey(line.replace(/\*/g,'').trim(),m,s)
      if(movement?.ids.some(actor=>fields.get('where:'+actor)?.at>pos))return true
      const keys=classify(line,m,true,s).flatMap(([k])=>/^(?:object|result):/.test(k)?[k,'object:'+k.split(':')[1],'result:'+k.split(':')[1]]:[k]).concat(topicKey(line))
      if(/\b(?:anprobieren|anzuprobieren|Anprobe)\b/iu.test(line)&&
        [...fields.values()].some(e=>e.key.startsWith('result:anprobe ')&&e.at>pos&&
          lower(line).split(/[^\p{L}-]+/u).includes(e.key.split(' ').at(-1))&&
          e.key.startsWith('result:anprobe '+lower(m.name)+' ')))return true
      return keys.some(k=>k&&latest.get(k)>pos)
    })
  }
  const memoryLines=[]
  const memory=(s.memory||'').split('\n').filter((t,i)=>{
    if(stale(t,-1))return false
    memoryLines.push(i+1)
    return true
  }).join('\n')
  const plot=events.filter(e=>e.observed||!stale(e.text,e.i+1))
  const gesture=fields.get('situation')
  if(gesture&&!gesture.forced&&Number.isInteger(gesture.source)&&gesture.at<=history.length-4&&
     !(all[gesture.source].role===id&&history.at(-1)?.role===id)&&
     !all[gesture.source].ignoreMemory&&!events.some(e=>e.i===gesture.source))
    plot.push({i:gesture.source,at:gesture.at,name:'Früher',text:gesture.text})
  // On a specific question also find source passages outside the immediate transcript.
  if(id&&history.length>8){
    const query=new Set(words(history.at(-1).text).filter(w=>!/^(?:haben|sind|warum|wann|dort|hier|welche\p{L}*|noch|bitte|auch|denn|wieder|jetzt|damals|diese\p{L}*|über|dann|sich|mich|dich|kannst|schon|erinnerst|sagen|hatte\p{L}*)$/u.test(w)))
    for(const e of archive){
      if(e.at>history.length-8)continue
      const hits=new Set(words(e.text).filter(w=>query.has(w)))
      if((hits.size>1||[...hits].some(w=>w.length>=7))&&!stale(e.text,e.i+1))e.rank=hits.size
    }
    plot.push(...archive.filter(e=>e.rank).sort((a,b)=>b.rank-a.rank||b.at-a.at).slice(0,3))
  }
  const scene=[...new Set(current.filter(x=>!x.key.startsWith('fact:')&&!x.key.startsWith('where:')).map(x=>x.text))].join('\n')
  // Opening prose is only a starting point. Never reinstate it on window rollover.
  const opening=!late&&!moved&&all.length<=6&&![...latest.keys()].some(k=>!k.startsWith('fact:')&&k!=='situation'&&latest.get(k)>0)?s.scene||'':''
  return {hints,current,events,plot,history,opening,memory,memoryLines,scene:opening||scene}
}

// Presence is a projection, just like current clothing. Preserve direct and
// silent roles, and undo only an inferred change if its source disappears.
export function syncPlaces(s){
  if(!s.cast.length)return
  const {current}=journal(s)
  for(const c of s.cast){
    const item=current.find(x=>x.key==='where:'+c.id)
    if(item?.hearing)c.hearing=true
    else delete c.hearing
    if(!item){
      if(c.travelBase){c.mode=c.travelBase;delete c.travelBase}
      continue
    }
    if(item.source!=='manual'&&s.messages[item.source]?.visit?.id===c.id){
      delete c.travelBase
      continue
    }
    if(c.manualMode&&!item.forced&&c.mode==='away'&&!c.travelBase&&!s.changes?.['where:'+c.id])continue
    if(item.away===(c.mode==='away'))continue
    c.travelBase??=c.mode
    c.mode=item.away?'away':c.travelBase==='away'?'active':c.travelBase
  }
}
export function setPresence(s,c,mode,place='',when){
  const away=mode==='away',was=c.mode==='away'
  if(away&&!was&&!place&&when===undefined){
    const {current}=journal(s)
    place=placeName(current.find(x=>x.key==='where:'+c.id)?.text||current.find(x=>x.key==='place')?.text)
  }
  s.changes??={}
  s.changes['where:'+c.id]={after:s.messages.length,here:!away,text:place,when}
  c.mode=mode
  delete c.travelBase
}
export function forgetSource(s,i){
  // Editing or replacing a source must never bind its replacement to the old ID.
  for(const c of s.cast)if(c.anchor?.at===i)delete c.anchor
  const m=s.messages[i]
  const following=s.messages[i+1]
  if(following?.reveals?.some(x=>x.shortAnswer))following.reveals=following.reveals.filter(x=>!x.shortAnswer)
  const copy='!'+m.name+': '+tidy(m.text)
  s.memory=(s.memory||'').split('\n').filter(t=>tidy(t)!==copy).join('\n')
  delete m.star;delete m.memo;delete m.ignoreMemory;delete m.effects;delete m.dismissed
  delete m.diary
  delete m.reveals;delete m.labels;delete m.dismissHints
  delete m.declinedContact
  if(m.contacts){
    const prev=s.messages[i-1]
    if(m.heardBefore&&prev?.seen)prev.seen=prev.seen.filter(id=>!m.contacts.includes(id))
    delete m.heardBefore
    const ids=m.contacts
    s.cast=s.cast.filter(c=>!ids.includes(c.id)||s.messages.some(x=>x!==m&&(x.role===c.id||x.seen?.includes(c.id))))
    delete m.contacts
  }
  if(s.pendingGuest?.source===i||s.pendingGuest?.recovered&&i<s.pendingGuest.source)delete s.pendingGuest
  const visit=m.visit
  if(!visit)return
  delete m.visit
  const c=s.cast.find(c=>(c.dynamic||visit.selected)&&c.id===visit.id)
  if(!c||c.manualMode&&!visit.selected)return
  const others=s.messages.filter(x=>x.visit?.id===c.id)
  if(visit.created&&!others.some(x=>x.visit.type==='enter')){
    s.cast=s.cast.filter(x=>x!==c)
  }else c.mode=others.at(-1)?.visit.type==='exit'?'away':others.length?'active':visit.before||'away'
}
export function removeMessage(s,i){
  forgetSource(s,i)
  s.messages.splice(i,1)
  for(const c of s.cast)if(c.anchor?.at>i)c.anchor={...c.anchor,at:c.anchor.at-1}
  for(const entry of Object.values(s.changes||{}))if(entry.after>i)entry.after--
  for(const entry of Object.values(s.diary||{}))if(entry.after>i)entry.after--
  if(s.pendingGuest?.source>i)s.pendingGuest.source--
  syncPlaces(s)
}

export function beforeReply(s,i){
  if(i===undefined)return s
  const draft={...s,cast:s.cast.map(c=>({...c})),messages:s.messages.map(m=>({...m}))}
  // Corrections made directly after the answer being retried still apply.
  // Exclude changes from later turns without mutating their recorded positions.
  draft.changes=Object.fromEntries(Object.entries(s.changes||{}).map(([k,v])=>
    [k,v.after===i+1?{...v,after:i}:v]))
  while(draft.messages.length>i){
    forgetSource(draft,draft.messages.length-1)
    draft.messages.pop()
  }
  syncPlaces(draft)
  return draft
}
