// Public starting points are separate from remembered events and private motives.
const fold=x=>(x||'').trim().normalize('NFC').toLowerCase()
const escape=x=>x.replace(/[.*+?^$()|[\]\\]/g,'\\$&')
const names=c=>[c.name,(c.name||'').split(' ')[0]].map(fold)
// Capture the person experiencing the feeling and its object, not the
// grammatical subject of a reported remark. Never infer reciprocity.
function feeling(raw){
  const line=fold(raw).replace(/[.!…]+$/u,'')
  if(/\b(?:nicht|nie|kein\p{L}*|vielleicht|wenn|früher|damals|gestern|angeblich|kaum|fast)\b|[?„“"]/iu.test(line))return
  const strong=/\b(?:sehr|tief|zutiefst|völlig|innig|große|großes|unendlich|wirklich|vollkommen|absolut)\b/u.test(line)
  const t=line.replace(/\b(?:jetzt|nun|endlich|wieder|sehr|tief|zutiefst|völlig|innig|unendlich|wirklich|vollkommen|absolut|so|richtig|besonders|echt|einfach|gerade|ziemlich|total) /gu,'')
    .replace(/^ich fühl /u,'ich fühle ').replace(/^ich hab /u,'ich habe ')
    .replace(/, (?:weil|nachdem|seit|dass) .+$/u,'')
  let pair=t.match(/^([\p{L}’-]+) (?:fühle mich|fühlt sich) (?:bei|mit) ([\p{L}’-]+) (?:sicher|geborgen|wohl|verstanden|aufgehoben|beschützt)(?: und (?:sicher|geborgen|wohl))?$/u)
  const inverse=t.match(/^(?:bei|mit) ([\p{L}’-]+) fühl[et] (?:ich mich|([\p{L}’-]+) sich) (?:sicher|geborgen|wohl|verstanden|aufgehoben|beschützt)(?: und (?:sicher|geborgen|wohl))?$/u)
  if(inverse)pair=[t,inverse[2]||'ich',inverse[1]]
  pair??=t.match(/^([\p{L}’-]+) (?:(?:empfinde|empfindet|spüre|spürt|fühle|fühlt) (?:große |tiefe |starke )?zuneigung (?:für|zu)|(?:habe|hat|fasse|fasst) (?:großes |volles |tiefes )?vertrauen (?:in|zu)|liebe|liebt|mag|vertraue|vertraut) ([\p{L}’-]+)(?: gern| lieb| von ganzem herzen| immer mehr)?$/u)
  pair??=t.match(/^([\p{L}’-]+) (?:habe|hab|hat) ([\p{L}’-]+) (?:gern|lieb|ins herz geschlossen)$/u)
  if(pair)return {from:pair[1],to:pair[2],mode:strong?'warmth':'affinity'}
  pair=t.match(/^([\p{L}’-]+) (?:bin|ist|fühle mich|fühlt sich) (?:von ([\p{L}’-]+) (?:enttäuscht|verletzt|abgestoßen)|(?:enttäuscht|verletzt|abgestoßen) von ([\p{L}’-]+)|(?:wütend|sauer) auf ([\p{L}’-]+))$/u)
  if(pair)return {from:pair[1],to:pair[2]||pair[3]||pair[4],mode:strong?'rejection':'hurt'}
  pair=t.match(/^([\p{L}’-]+) (?:(?:empfinde|empfindet) (?:tiefe |starke )?(?:abneigung|ablehnung) (?:gegen|gegenüber)|lehne|lehnt|hasse|hasst|verachte|verachtet) ([\p{L}’-]+)(?: ab)?$/u)
  if(pair)return {from:pair[1],to:pair[2],mode:'rejection'}
}
function resolver(people,labels={}){
  const lookup=new Map()
  for(const c of people)for(const n of new Set([...names(c),...(labels[c.id]||[])]))if(n)lookup.set(n,lookup.has(n)?null:c)
  return name=>lookup.get(fold(name))
}
const grade=t=>{
  if(/\b(?:nicht|kein\p{L}*|früher|einst|ehemalig\p{L}*|beendet|überwunden|vielleicht|wenn|wäre|könnte)\b|\?/iu.test(t))return
  if(/\b(?:Erzfeind\p{L}*|Feind(?:in|e|innen|schaft)?|hasst|verachtet)\b/iu.test(t))return 'veryBad'
  if(/\b(?:Rival\p{L}*|Gegner\p{L}*|misstrau\p{L}*|zerstritten|angespannt\p{L}*|verfeindet)\b/iu.test(t))return 'strained'
  if(/\b(?:beste\p{L}*|engste\p{L}*|enge\p{L}*|innig\p{L}*|langjährig\p{L}*).{0,26}\bFreund\p{L}*|blindes Vertrauen|sehr gute Beziehung\b/iu.test(t))return 'closeBond'
  if(/\b(?:Freund(?:in|e|innen|schaft)?|befreundet|vertraut|mag|liebt|gutes Verhältnis|gute Beziehung)\b/iu.test(t))return 'good'
}
export function beginnings(s,people,owner){
  const a=people.find(c=>c.id===owner),result=new Map()
  if(!a)return result
  const resolve=resolver(people)
  const mentions=(line,c)=>names(c).some(n=>resolve(n)===c&&new RegExp('(?<![\\p{L}-])'+escape(n)+'(?![\\p{L}-])','iu').test(line))
  for(const b of people){
    if(b===a)continue
    const direct=a.forms?.find(x=>x.to===b.id||b.id==='player'&&s.playerCardId&&x.to===s.playerCardId)
    let tone=grade(direct?.link||'')
    for(const source of [s.scene,a.relations,a.background,a.description,a.personality]){
      if(tone||!source)continue
      for(const line of source.split(/[.!;\n]+/)){
        const mood=feeling(line)
        if(mood){
          if((resolve(mood.from)===a||source!==s.scene&&mood.from==='ich')&&resolve(mood.to)===b){
            tone=({warmth:'closeBond',affinity:'good',hurt:'strained',rejection:'veryBad'})[mood.mode]
            break
          }
          continue
        }
        const value=grade(line)
        if(!value||!mentions(line,b)||people.some(c=>c!==a&&c!==b&&mentions(line,c)))continue
        const hasOwner=mentions(line,a)
        if(source===s.scene&&!hasOwner)continue
        const mutual=/\bund\b.+\b(?:sind|waren)\b|\bzwischen\b/iu.test(line)
        if(!mutual&&names(b).some(n=>fold(line).startsWith(n+' '))&&/\b(?:mag|liebt|hasst|vertraut|misstraut|verachtet)\b/iu.test(line))continue
        tone=value;break
      }
    }
    result.set(b.id,{kind:'bonds',owner,to:b.id,i:-1,initial:true,tone:tone||'neutralTone',inferred:!!tone})
  }
  return result
}

// Use the spoken salutation, never a name in a stage direction or a
// sentence-initial filler such as "Ja,". Resolve each new address locally.
function salutation(text,resolve){
  const head=text.match(/^(?:(?:hey|hallo|bitte|ach|danke)[, ]+\s*)?@?([\p{L}’-]+(?: [\p{L}’-]+)?)[,:!]\s*/iu)
  const tail=text.match(/,\s*@?([\p{L}’-]+(?: [\p{L}’-]+)?)[.!?…]*$/u)
  for(const match of [head,tail]){
    const person=match&&resolve(match[1])
    if(person)return {person,line:text.replace(match[0],'').trim()}
  }
  return {line:text}
}
const openingWords=/^(?:(?:hey|ach|also|ehrlich|wirklich|ja|nein|weißt du|ganz ehrlich|na gut|hör mal)[,!:]\s*)+/iu
// Grammar and roles matter. A direct put-down affects the listener,
// a statement of confidence describes the speaker. Never score mere mood.
function spokenCue(line){
  const words=fold(line).replace(/[.!…]+$/u,'').replace(/^das hast du /u,'du hast das ')
  if(/^(?:dein(?:e|en)? [\p{L}-]+ (?:hat mich (?:wirklich |tief |sehr )*(?:getroffen|verletzt|enttäuscht|gekränkt)|(?:verletzt|kränkt|trifft|enttäuscht) mich)|du hast (?:meine (?:grenzen|privatsphäre) (?:missachtet|verletzt|überschritten)|mich (?:bloßgestellt|gedemütigt|zutiefst verletzt))|ich fühle mich (?:von dir |durch dich )(?:hintergangen|verletzt|verraten|bloßgestellt)|ich bin (?:richtig |so |sehr )?(?:wütend|sauer) auf dich)(?:, weil .+)?$/u.test(words))return ['self','hurt','feeling']
  if(/^(?:dein(?:e|en)? [\p{L}-]+ (?:gibt mir (?:halt|sicherheit|mut)|hat mir (?:sehr |wirklich )?(?:geholfen|gutgetan))|bei dir fühle ich mich (?:endlich |wieder )?(?:geborgen|sicher|verstanden))$/u.test(words))return ['self','affinity','feeling']
  if(/^(?:auf dich (?:kann ich mich|ist) (?:wirklich |immer |einfach |doch |wieder )*(?:verlassen|verlass)|ich (?:kann mich|verlasse mich) (?:wirklich |immer |einfach |doch |wieder )*auf dich(?: verlassen)?|(?:ich )?(?:bin|fühl mich) (?:echt |richtig |so )?froh,? dass (?:ich dich habe|du (?:für mich )?da bist)|du (?:gibst mir|bedeutest mir) (?:so |wirklich )?(?:viel|halt|sicherheit))$/u.test(words))return ['self','affinity','feeling']
  if(/^(?:auf dich (?:kann ich mich (?:einfach |wirklich )?nicht (?:mehr )?verlassen|ist (?:einfach |wirklich )?kein verlass)|du hast mich (?:echt |wirklich |schwer |sehr )*(?:enttäuscht|verletzt|im stich gelassen)|ich bin (?:echt |wirklich |so )*enttäuscht von dir)(?:, weil .+)?$/u.test(words))return ['self','hurt','feeling']
  if(/^(?:ich (?:weiß|weiss) (?:wirklich |genau )?zu schätzen, was du für mich getan hast|(?:vielen |tausend )?dank(?:e)?(?: dir)?(?: dafür)?,? dass du .+|du hast mir (?:damit |wirklich |sehr |echt |gerade )*(?:geholfen|den rücken (?:frei ?gehalten|gestärkt)|aus der patsche geholfen))$/u.test(words))return ['self','support','statement']
  if(/^(?:du (?:bist (?:doch |ja |einfach |wirklich |total |so |nur )*(?:ein(?:e)? )?(?:idiot(?:in)?|versager(?:in)?|trottel|lügner(?:in)?|niete|feigling|peinlich|nutzlos|unfähig|lächerlich|zu blöd|zu dumm)|(?:kriegst|bekommst|bringst) (?:ja |doch |wirklich |einfach )*(?:nichts|nix|nicht (?:ein)?mal .+) (?:hin|zustande|auf die reihe))|(?:halt|halte) (?:endlich |doch |einfach )*(?:die klappe|den mund|dein maul)|ich schäme mich für dich)(?:,? (?:hier|heute|immer|vor allen))?$/u.test(words))return ['other','harm','respect']
  if(/\b(?:nicht|nie|kein\p{L}*|kaum|fast|wohl|angeblich)\b/u.test(words))return
  if(/^(?:du hast (?:das|es) (?:wirklich |echt |richtig |verdammt |sehr |so |ganz )*(?:toll|gut|klasse|großartig|prima|super) (?:gemacht|hinbekommen|gelöst|geschafft)|(?:das|die idee|deine \p{L}+) (?:ist|war) (?:wirklich |echt |richtig |sehr )*(?:toll|klasse|stark|großartig|genial) von dir|ich bin (?:wirklich |echt |so |sehr )*stolz auf dich)$/u.test(words))return ['other','kind','praise']
}

// Resolve a directed statement only with an unambiguous addressee. Never
// assume every use of "du" means the player in a group.
export function interaction(s,m,people,canSee,previous){
  const byName=resolver(people,m.labels),speaker=people.find(c=>c.id===m.role)
  const others=people.filter(c=>c!==speaker&&canSee(m,c.id)&&(c.id==='player'||(!m.seen&&!c.dynamic)||m.seen?.includes(c.id)))
  const prior=previous&&previous.text&&speaker&&canSee(previous,speaker.id)&&previous.role!==m.role&&
    !!previous.private===!!m.private&&people.find(c=>c.id===previous.role)
  const reply=prior&&previous.text.replace(/\*[^*]+\*/gu,'\n').split(/[\n„“"]+|(?<=[.!?])\s+/u)
    .some(part=>salutation(part.trim(),byName).person===speaker)
  let target=reply&&others.includes(prior)?prior:others.length===1?others[0]:null
  function lookup(word){
    if(/^(ich|mich|mir|mein)$/iu.test(word))return speaker
    if(/^(dir|du|dich|dein)$/iu.test(word)||word==='Ihnen'||word==='ihnen'&&others.length===1&&/\bIhnen\b/u.test(m.text))return target
    return byName(word)
  }
  const found=[]
  function add(owner,to,text,mode,reason){
    if(!owner||!to||owner===to||!canSee(m,owner.id))return
    if(found.some(x=>x.owner===owner.id&&x.to===to.id&&x.mode===mode))return
    found.push({kind:'bonds',owner:owner.id,to:to.id,text,mode,reason})
  }
  for(const [part,block] of m.text.split(/(\*[^*]+\*)/u).entries()){
   const stage=part%2===1
   for(const raw of (stage?block.slice(1,-1):block).split(/[\n;]+|(?<=[.!?…][“”"»«]?)\s+/u)){
    const text=raw.trim().replace(/^[„"“«»]+|["“”»«]+$/gu,'')
    if(!text)continue
    const address=stage?{line:text}:salutation(text,byName)
    if(address.person)target=others.includes(address.person)?address.person:null
    // A definite refusal of personal contact is distinct from a refused task.
    const direct=address.line.replace(openingWords,'')
    if(!stage&&speaker&&target&&/^Ich (?:will|möchte) (?:mit (?:dir|Ihnen) nichts (?:mehr )?zu tun haben|nichts (?:mehr )?mit (?:dir|Ihnen) zu tun haben|(?:dich|Sie) nie wieder ?sehen)[.!…]*$/u.test(direct)){
      add(speaker,target,text,'rejection','feeling')
      continue
    }
    if(!text||/[?]|\b(?:kein\p{L}*|möchte|will|soll\p{L}*|könnte|würde|vielleicht|wenn|falls|vermutlich|bald|morgen|angeblich|gestern|damals|früher|wollte|hätte|werde|wird|hatte|bevor)\b/iu.test(text))continue
    const line=direct
    if(/\b(?:sagt|sagte|gesagt|behauptet|behauptete|erzählt|erzählte|gehört|berichtet|gedacht|meinte|vermutet)\b.*\b(?:geholfen|gekränkt|beleidigt|verletzt|gedemütigt|bedroht|belogen|betrogen|hintergangen|bestohlen|enttäuscht|verraten)\b/iu.test(line))continue
    if(/\b(?:sagt|sagte|gesagt|behauptet|behauptete|erzählt|erzählte|gehört|berichtet|vorgestellt|gedacht|meinte|vermutet|glaube|vermutlich)\b.*(?:[,„":]|\bdass\b)/iu.test(line))continue
    if(/\b(?:nie|keineswegs|niemals|kaum|fast)\b/iu.test(line))continue
    // An explicit subject, relation and counterpart are all required.
    // Keep fear of an event and withdrawal without a cause out of the graph.
    if(!/\b(?:nicht|keineswegs|ohne|angeblich)\b/iu.test(line)){
      const fear=line.match(/^(?:Vor ([\p{L}’-]+) (?:habe|hab|hat) (ich|[\p{L}’-]+) (?:wirklich |immer noch |solche |so viel |schreckliche |große |panische )*(?:Angst|Furcht)|([\p{L}’-]+) (?:hab|habe|hat) (?:einfach |immer noch |solche |so viel |furchtbare |schreckliche |große |panische |wirklich )*(?:Angst|Furcht) vor ([\p{L}’-]+))(?:, (?:weil|seit) .+)?[.!…]*$/iu)
      const retreat=stage&&line.match(/^([\p{L}’-]+) (?:weicht|schreckt|zuckt) (?:sichtlich |voller |in )?(?:Angst|Panik|ängstlich|erschrocken|verängstigt|entsetzt) vor ([\p{L}’-]+) zurück[.!…]*$/iu)
      const relief=line.match(/^([\p{L}’-]+) (?:fühle mich|fühl mich|fühlt sich) (?:bei|mit) ([\p{L}’-]+) (?:zum ersten Mal |endlich |wieder |richtig |wirklich |so )*(?:sicher|geborgen|gut aufgehoben|beschützt|verstanden)[.!…]*$/iu)
      if(fear||retreat||relief){
        const [subject,other]=fear?[fear[2]||fear[3],fear[1]||fear[4]]:(retreat||relief).slice(1)
        const owner=stage&&speaker&&speaker.id!=='player'&&/^(Er|Sie)$/u.test(subject)?speaker:lookup(subject)
        if(owner===speaker||m.role==='narrator'||m.role==='player'&&stage)
          add(owner,lookup(other),text,relief?'affinity':'hurt','feeling')
        continue
      }
    }
    // Require a grammatical link to the cause, not just another name
    // somewhere in an emotional paragraph.
    if(stage&&!/\b(?:nicht|sagt|glaubt|denkt|behauptet|vermutet)\b|["„»]/iu.test(line)){
      const reaction=line.match(/^([\p{L}’-]+) (?:weicht|schreckt) (?:sichtlich |erschrocken |verletzt |ängstlich |entsetzt )?vor ([\p{L}’-]+) (?:erschrocken |verletzt |ängstlich |entsetzt )?zurück[.!…]*$/iu)
      const cause=line.match(/^([\p{L}’-]+) (?:ist|wirkt|reagiert|fühlt sich) (?:durch|wegen|auf) ([\p{L}’-]+) (?:[\p{L}-]+ ){1,3}(verletzt|enttäuscht|gekränkt|wütend|empört|erleichtert|ermutigt|getröstet)[.!…]*$/iu)
      const pair=cause||reaction
      if(pair&&(!reaction||/erschrocken|verletzt|ängstlich|entsetzt/iu.test(line))){
        const owner=lookup(pair[1]),token=pair[2]
        const other=lookup(token)||cause&&(/^(?:dein|deine|deinen|deiner|deines)$/iu.test(token)?target:byName(token.replace(/s$/iu,'')))
        if(owner===speaker||['player','narrator'].includes(m.role))add(owner,other,text,/erleichtert|ermutigt|getröstet/iu.test(pair[3])?'affinity':'hurt','feeling')
        continue
      }
    }
    // Distress without a named cause belongs to the mood, not a relationship.
    if(!stage&&speaker&&target&&/^(?:Du machst|Sie machen|Du jagst|Sie jagen) mir (?:wirklich |große |solche |schreckliche |so viel )*Angst(?: ein)?[.!…]*$/u.test(line)){
      add(speaker,target,text,'hurt','feeling')
      continue
    }
    const directed=line.match(/^([\p{L}’-]+) (?:habe?|hat|empfinde|empfindet|spüre|spürt) (?:jetzt |noch |wirklich |große |solche |schreckliche |tiefe |panische |so viel )*(Angst vor|Furcht vor|Abneigung gegen|Misstrauen gegenüber|Vertrauen zu|Zuneigung zu) ([\p{L}’-]+)(?:, weil .+)?[.!…]*$/iu)
      ||line.match(/^([\p{L}’-]+) (fürchte mich vor|fürchtet sich vor|fürchte|fürchtet|hasse|hasst|verabscheue|verabscheut|verachte|verachtet|fühle mich sicher bei|fühlt sich sicher bei) ([\p{L}’-]+)(?:, weil .+)?[.!…]*$/iu)
    if(directed){
      const owner=stage&&speaker?.id!=='player'&&/^(Er|Sie)$/u.test(directed[1])?speaker:lookup(directed[1])
      const mode=/zuneigung|vertrauen zu|sicher bei/iu.test(directed[2])?'affinity':
        /hasse|hasst|verabscheu|veracht|abneigung/iu.test(directed[2])?'rejection':'hurt'
      if(owner===speaker||m.role==='narrator'||m.role==='player'&&stage)add(owner,lookup(directed[3]),text,mode,'feeling')
      continue
    }
    const cue=!stage&&speaker&&target&&spokenCue(line)
    if(cue){
      const [side,mode,reason]=cue
      if(side==='self')add(speaker,target,text,mode,reason)
      else add(target,speaker,text,mode,reason)
      continue
    }
    const modal=line.match(/^([\p{L}’-]+) (?:kann|können) ([\p{L}’-]+) (nicht mehr|nicht|wieder|endlich wieder|voll und ganz) vertrauen[.!…]*$/iu)
    const admission=line.match(/^Du hast (?:mich (belogen|betrogen|hintergangen|verraten|beleidigt|gerettet)|mir (geholfen|beigestanden)|mein (Vertrauen missbraucht|Geheimnis verraten))[.!…]*$/iu)
    if(modal||admission){
      if(modal){
        const owner=lookup(modal[1])
        if(owner===speaker||['player','narrator'].includes(m.role))add(owner,lookup(modal[2]),text,/nicht/iu.test(modal[3])?'strained':'good','statement')
      }else if(target){
        const mode=/geholfen|beigestanden|gerettet/iu.test(line)?'support':/beleidigt/iu.test(line)?'harm':'breach'
        add(speaker,target,text,mode,'statement')
      }
      continue
    }
    const trust=line.match(/^([\p{L}’-]+) (?:kann |können )?(vertrau(?:e|t)|misstrau(?:e|t)) (?:jetzt |nun |wieder |endlich )?([\p{L}’-]+)(?: (nicht mehr|nicht|blind|wieder|sehr|voll und ganz|wieder ein wenig))?[.!…]*$/iu)
    if(trust){
      const a=lookup(trust[1]),b=lookup(trust[3])
      if(a===speaker||['player','narrator'].includes(m.role)){
        const neg=/^nicht/iu.test(trust[4]||''),bad=/^miss/iu.test(trust[2])
        if(!bad||!neg)add(a,b,text,bad||neg?'strained':/blind|voll und ganz/iu.test(line)?'closeBond':/wenig/iu.test(line)?'repair':'good','statement')
      }
      continue
    }
    const mood=feeling(line)
    if(mood){
      const owner=lookup(mood.from)
      const to=lookup(mood.to)
      if(owner===speaker||['player','narrator'].includes(m.role))add(owner,to,text,mood.mode,'feeling')
      continue
    }
    if(/\bnicht\b/iu.test(line))continue
    // In a marked contribution the surrounding speech is not proof of
    // physical action. Keep direct admissions, judgments and thanks.
    const spoken=!stage&&(/\*[^*]+\*/u.test(m.text)||/^[„"“«»]/u.test(raw.trim()))
    if(spoken&&!/^(?:ich (?:danke|dank|verzeihe|vergebe)|ich (?:habe|hab) (?:dir|dich) .*(?:belogen|betrogen|hintergangen|verraten))[.!…\s]/iu.test(line+' '))continue
    // A small favour is evidence, not an instant grade. Resolve both roles
    // inside the same witnessed sentence before recording a direction.
    const act=line.match(/^([\p{L}’-]+) (.+)$/u)
    if(act){
      const actor=lookup(act[1])
      const clause=act[2].replace(/^(?:(?:nun|dann|jetzt|heute|schließlich|vorsichtig|behutsam|leise|freundlich|wortlos|ungefragt|absichtlich|spöttisch|grob|genervt|wütend|ruhig|sanft|geduldig|öffentlich|vor allen) )+/iu,'')
      const patterns=[
        ['kind','assist',/^(?:halte|hält) ([\p{L}’-]+) (?:die Tür|den Eingang) (?:auf|offen)(?=[,.!…]| und |$)/iu],
        ['kind','assist',/^(?:öffne|öffnet) ([\p{L}’-]+) (?:die Tür|das Tor)(?=[,.!…]| und |$)/iu],
        ['kind','care',/^(?:reiche|reicht|bringe|bringt|hole|holt) ([\p{L}’-]+) (?:ein(?:e|en)? |die |den |das )?(?:frische[srn]? |warme[srn]? |heiße[srn]? |kalte[srn]? )?(?:Glas Wasser|Wasser|Kaffee|Tee|Decke|Taschentuch|Handtuch)(?=[,.!…]| und |$)/iu],
        ['kind','listen',/^(?:nehme|nimmt) (?:mir|sich) (?:extra |bewusst )?(?:die )?Zeit(?: für|,? um) ([\p{L}’-]+)(?: zuzuhören)?[.!…]*$/iu],
        ['support','stand',/^(?:halte|hält|stärke|stärkt) ([\p{L}’-]+) (?:vor allen |öffentlich )?den Rücken(?: frei)?[.!…]*$/iu],
        ['support','stand',/^(?:stelle|stellt) (?:mich|sich) (?:schützend vor|offen hinter|auf die Seite von) ([\p{L}’-]+)[.!…]*$/iu],
        ['harm','respect',/^(?:falle|fällt) ([\p{L}’-]+) (?:grob |ständig |wieder |mitten im Satz )*ins Wort(?=[,.!…]| und |$)/iu],
        ['harm','respect',/^(?:lache|lacht) ([\p{L}’-]+) (?:vor allen |vor den anderen |laut |spöttisch )*aus[.!…]*$/iu],
        ['harm','respect',/^(?:stelle|stellt) ([\p{L}’-]+) (?:vor allen |vor den anderen |öffentlich )*bloß[.!…]*$/iu],
        ['harm','respect',/^(?:fahre|fährt|brülle|brüllt|schreie|schreit) ([\p{L}’-]+) (?:vor allen |vor den anderen |laut |wütend |grob |schroff )*an[.!…]*$/iu],
        ['harm','respect',/^(?:mache|macht) (?:mich|sich) (?:vor allen )?über ([\p{L}’-]+) lustig[.!…]*$/iu],
        ['repair','repair',/^(?:zahle|zahlt|erstatte|erstattet|ersetze|ersetzt) ([\p{L}’-]+) (?:den |die |das |meine |ihre |seine )?(?:ganzen? |vollen? |entstandenen? )?(?:Schaden|Kosten|Rechnung|Reparaturkosten|Geld)(?: zurück)?[.!…]*$/iu],
        ['kind','carry',/^(?:nehme|nimmt) ([\p{L}’-]+) (?:die|den|ihre|seine|deine|ihren|seinen|deinen) (?:schwere[n]? |volle[n]? )?(?:Tasche|Koffer|Kiste|Rucksack|Last|Einkäufe) ab[.!…]*$/iu],
        ['kind','listen',/^(?:höre|hört) ([\p{L}’-]+) (?:sehr |besonders )?(?:aufmerksam|geduldig|in Ruhe|ruhig|konzentriert) zu[.!…]*$/iu],
        ['kind','promise',/^(?:halte|hält) (?:die |meine |seine |ihre )?(?:getroffene )?(?:Vereinbarung|Absprache|Verabredung) mit ([\p{L}’-]+) (?:wie versprochen )?ein[.!…]*$/iu],
        ['kind','promise',/^(?:habe|hat) (?:mein|ihr|sein|das) Versprechen (?:gegenüber|an) ([\p{L}’-]+) (?:gehalten|eingelöst|erfüllt)[.!…]*$/iu],
        ['breach','promise',/^(?:habe|hat) (?:mein|ihr|sein|das) Versprechen (?:gegenüber|an) ([\p{L}’-]+) gebrochen[.!…]*$/iu],
        ['kind','promise',/^(?:halte|hält) (?:mein|ihr|sein|das) Versprechen (?:gegenüber|an) ([\p{L}’-]+)(?: ein)?[.!…]*$/iu],
        ['breach','promise',/^(?:breche|bricht) (?:mein|ihr|sein|das) Versprechen (?:gegenüber|an) ([\p{L}’-]+)[.!…]*$/iu],
        ['support','stand',/^(?:stehe|steht) ([\p{L}’-]+) (?:in (?:dieser|der|einer) (?:schwierigen |schweren )?(?:Situation|Zeit|Lage|Krise) )?bei[.!…]*$/iu],
        ['harm','unfair',/^(?:behandle|behandelt) ([\p{L}’-]+) (?:bewusst |völlig |sehr )?(?:unfair|ungerecht)[.!…]*$/iu],
        ['breach','honesty',/^(?:missbrauche|missbraucht|breche|bricht) (?:das )?Vertrauen von ([\p{L}’-]+)[.!…]*$/iu],
        ['repair','resolve',/^(?:kläre|klärt|bereinige|bereinigt) (?:den |unseren )?(?:Konflikt|Streit|Vorfall) mit ([\p{L}’-]+)(?: gemeinsam| einvernehmlich| in Ruhe)?[.!…]*$/iu]
      ]
      if(actor&&(actor===speaker||['player','narrator'].includes(m.role))&&canSee(m,actor.id)){
        for(const [mode,reason,pattern] of patterns){
          const hit=clause.match(pattern)
          if(hit)add(lookup(hit[1]),actor,text,mode,reason)
        }
      }
    }
    const perfect=line.match(/^([\p{L}’-]+) (?:hat|habe) (?:erneut |wieder |heimlich |öffentlich )?([\p{L}’'-]+) (.*?)(geholfen|gerettet|unterstützt|getröstet|verteidigt|belogen|betrogen|verraten|hintergangen|bestohlen|beleidigt|gedemütigt|bedroht|enttäuscht|zurückgegeben|entschädigt|ersetzt)[.!]*$/iu)
    const event=perfect?[line,perfect[1],perfect[4],perfect[2],perfect[3]]:line.match(/^([\p{L}’-]+) (?:habe |hat )?(?:(?:jetzt|nun|erneut|wieder|endlich|heimlich|absichtlich|bewusst|öffentlich|mutig|vorsichtig|behutsam|wortlos|sanft|spöttisch|grob|ruhig|geduldig|wütend|vor allen) )*([\p{L}’-]+) (?:(?:die|das|den|der|das Vertrauen von|ein) )?([\p{L}’'-]+)(.*)$/iu)
    if(!event||perfect&&/[,;:]|\b(?:dass|als|wie|ob|weil|oder|aber|und)\b/iu.test(perfect[3]))continue
    let [,subject,verb,object,tail]=event
    const actor=lookup(subject)
    if(!actor||(!['narrator','player'].includes(m.role)&&actor!==speaker))continue
    if(/^(?:verrat|verrät)/iu.test(verb)&&/^(?:ein|eine|etwas|den|die|das|der)$/iu.test(object))continue
    const secret=/\b(?:Geheimnis|Vertrauen)\b/iu.test(tail)
    const possessive=secret&&object.replace(/[’']?s$/iu,'')
    const other=lookup(object)||lookup(possessive)||(/^dein(?:e|en)?$/iu.test(object)?target:null)
    const action=fold(verb+' '+tail)
    if(/^(?:möchte|will|soll|sollte|kann|darf|muss|werde|wollte|würde|könnte|wird|hatte|hätte|müsste|lassen|lasse|sagte|fragt|behauptet|erzählte)$/u.test(fold(verb)))continue
    let mode,reason
    if(/^(?:verrat(?:e|en)?|verrät|betrüg[et]|hintergeh[et]|bestiehl[et]|verraten|betrogen|hintergangen|belogen|bestohlen)\b|^.+\b(?:verraten|betrogen|hintergangen|belogen|bestohlen)\b/u.test(action)){
      if(/^verr/.test(action)&&!secret&&(/\bdir\b|\bmir\b/iu.test(object)||tail.trim().length>2))continue
      mode='breach';reason='honesty'
    }else if(/^(?:lüg[et]|belüg[et]|beleidig[et]|demütig[et]|verspott[et]|bedroh[et]|beschimpf[et]|verletzt|verletze|enttäuscht|enttäusch[et])\b|^.+\b(?:beleidigt|gedemütigt|bedroht|enttäuscht)\b/u.test(action)){
      if(/^lüg/.test(action)&&!/\ban\b/u.test(tail))continue
      mode='harm';reason=/lüg/.test(action)?'honesty':'respect'
    }else if(/^(?:helf[et]|hilft|unterstütz[et]|beschütz[et]|rettet|rette|tröst[et]|ermutig[et]|verteidig[et]|geholfen|gerettet|getröstet|dank[et])\b|^.+\b(?:geholfen|gerettet|unterstützt|getröstet|verteidigt)\b/u.test(action)){
      mode='support';reason=/^dank/u.test(action)?'statement':'support'
    }else if(/^(?:entschädig[et]|ersetz[et]|zurückgegeben)\b|^(?:geb[et]|gibt|zahl[et]|bring[et])\b.*\bzurück\b|^.+\b(?:zurückgegeben|entschädigt|ersetzt)\b/u.test(action)){
      mode='repair';reason='repair'
    }else if(/^(?:verzeih[et]|vergeb[et]|vergibt)\b/u.test(action)){
      add(actor,other,text,'repair','forgiven');continue
    }
    if(mode&&canSee(m,actor.id)){
      if(/^dank/u.test(action))add(actor,other,text,'support',reason)
      else add(other,actor,text,mode,reason)
    }
   }
  }
  return found
}

// Recompute from the last witnessed state. No hidden score or timer.
export function outcome(e,prior,person,agency,remembered){
  const tone=prior?.tone||'neutralTone'
  const strict=agency&&!person.noAgency&&/ehrlich|vertrauen|lüge|treue|aufrichtig|verrat|diskretion/iu.test([person.values,person.boundaries,person.approach].join(' '))
  const cautious=['strained','veryBad'].includes(remembered?.tone)||!person.noAgency&&
    /vorsichtig|misstrau|skeptisch|distanziert/iu.test([person.personality,agency?person.approach:''].join(' '))
  if(prior?.mode===e.mode&&fold(prior.text)===fold(e.text))return tone
  if(e.reason==='feeling'){
    const levels=['veryBad','strained','neutralTone','good','closeBond']
    const before=Math.max(0,levels.indexOf(tone||'neutralTone'))
    const positive=['affinity','warmth'].includes(e.mode)
    const strong=['warmth','rejection'].includes(e.mode)
    // A single reassurance cannot erase a breach or create instant intimacy.
    if(positive&&!strong&&(before<2||cautious)&&prior?.reason!=='feeling')return tone
    const steps=strong&&!positive&&before>=2?2:1
    return levels[Math.max(0,Math.min(positive&&!strong&&before<4?3:4,before+(positive?steps:-steps)))]
  }
  if(e.mode==='kind'){
    if(prior?.mode!=='kind'||prior.reason===e.reason||cautious&&e.reason!=='promise')return tone
    return tone==='neutralTone'?'good':tone==='strained'&&e.reason==='promise'?'neutralTone':tone
  }
  if(e.mode==='breach')return strict||['strained','veryBad'].includes(tone)?'veryBad':'strained'
  if(e.mode==='harm'){
    if(e.reason==='honesty'&&strict)return 'veryBad'
    if(tone==='veryBad'||tone==='strained')return 'veryBad'
    return tone==='closeBond'?'good':tone==='good'?'neutralTone':'strained'
  }
  if(e.mode==='support'){
    if(tone==='veryBad'||tone==='strained')return prior?.mode==='support'?(tone==='veryBad'?'strained':'neutralTone'):tone
    if(tone==='neutralTone')return cautious&&!['support','kind'].includes(prior?.mode)?tone:'good'
    if(tone==='good'&&prior?.mode==='support'&&e.reason==='stand'&&prior.reason!==e.reason&&!cautious)return 'closeBond'
    return tone
  }
  if(e.mode==='repair')return tone==='veryBad'?'strained':tone==='strained'?'neutralTone':tone==='neutralTone'?'good':tone
  return e.mode
}
