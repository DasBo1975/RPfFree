"""Bounded memory and local inference adapters for RPfFree."""
import json
import hashlib
import base64
import re
import time
import urllib.request
import targets
from urllib.parse import urlsplit
from collections import Counter

DEFAULT = dict(text='', image='', vision='', model='', visionModel='', adapter='kobold',
               imageAdapter='sd', steps=4, cfg=1, lang='de', budget=4096, length=160, narratorLength=160,
               temperature=.75, top_p=.92, limit=2)
RANGES = dict(steps=(1,80), cfg=(0,30), budget=(768,65536), length=(16,2048),
              narratorLength=(16,2048), temperature=(0,2), top_p=(.01,1), limit=(1,5))

INITIATIVE = {
    'reactive':'React to the immediate situation without opening another thread.',
    'natural':'Notice practical needs. Act on a fitting opportunity without waiting for a request.',
    'lively':'Act on an opportunity and involve a present peer when fitting.',
    'dynamic':'Choose ONE step toward your goal within your own control. Carry the step through now, in speech or action. Leave others free to respond.'}
DIRECTION = {
    'calm':'Observe the moment. Keep the existing pace.',
    'natural':'Let current events unfold at their natural pace.',
    'lively':'Move an existing thread forward with a visible change.',
    'adventurous':'Bring a pending development to a turning point. Show the consequence and leave choices open.'}
DETAIL = {
    'minimal':'Bare essentials. At most ONE short action clause in the entire reply. No descriptive paragraphs.',
    'brief':'Sketch the key action in a few words.',
    'balanced':'',
    'detailed':'Trace specific movements and their effects.',
    'atmospheric':'Convey mood through selective sensory impressions and visible reactions.',
    'rich':'Show precise movement, body language and sensory detail in this moment.'}
VOICE = {
    'voiceAuto':'', 'voiceNeutral':'Use plain neutral diction.', 'voiceFormal':'Use refined, measured phrasing.',
    'voiceCasual':'Use colloquial, spoken idiom.', 'voiceRough':'Speak in clipped, gritty, coarse everyday idiom. Drop polite phrasing.',
    'voiceHistoric':'Use period vocabulary and cadence.', 'voiceTechnical':'Use precise occupational vocabulary.',
    'voiceEmotional':'Let emotion shape rhythm and word choice.',
    'voiceSensual':'Convey closeness through direct sensory language.'}
STRENGTH = {'subtle':'Keep the register understated.', 'natural':'', 'pronounced':'Make the register unmistakable through diction and rhythm.'}
TALK = {'reservedTalk':'Speak sparingly; give just the essential reply.',
        'natural':'Let the situation and personality set how much to say. Give a conversational answer room to develop.',
        'expansiveTalk':'Let direct speech carry the conversation. When willing, speak in connected sentences: give your view, then voice the reason or an example in character. Fear or reserve may shorten speech.'}
EXPRESSION = {'containedEmotion':'Show feelings through restrained, subtle cues.', 'natural':'',
              'openEmotion':'Express the actual feelings distinctly in voice or movement, without inventing emotion.'}
STYLES = dict(initiative=INITIATIVE, actorTalk=TALK, actorEmotion=EXPRESSION, directionLevel=DIRECTION, actorDetail=DETAIL, narratorDetail=DETAIL,
              actorVoice=VOICE, narratorVoice=VOICE, actorStrength=STRENGTH, narratorStrength=STRENGTH)
REPLY_SIZE={'asUsual':'One compact beat.', 'shortReply':'One brief beat, one to three sentences.',
            'mediumReply':'One beat in one or two short paragraphs.',
            'longReply':'Develop one beat in two or three paragraphs without advancing the player.'}
DEFAULT.update(features='bonds knowledge motives growth meaning chart autonomy liveBonds alertPlayer',initiative='natural',actorTalk='natural',actorEmotion='natural',replySize='asUsual',
               directionLevel='natural',actorDetail='balanced',narratorDetail='balanced',
               actorVoice='voiceAuto',narratorVoice='voiceAuto',actorStrength='natural',narratorStrength='natural')
for key,values in dict(guestTalk=TALK,guestEmotion=EXPRESSION,guestInitiative=INITIATIVE,guestDetail=DETAIL,guestVoice=VOICE,guestStrength=STRENGTH).items():
    DEFAULT[key]=''
    STYLES[key]={'':'',**values}

def style_hint(story,narrator):
    # The client resolves guest and individual overrides from this story's snapshot.
    style=story.get('style') or {}
    names=('directionLevel','narratorDetail','narratorVoice','narratorStrength') if narrator else (
           'initiative','actorDetail','actorVoice','actorStrength','actorTalk','actorEmotion')
    hints=[STYLES[k].get(style.get(k),STYLES[k][DEFAULT[k]]) for k in names]
    length=REPLY_SIZE.get(style.get('replySize'),REPLY_SIZE['asUsual'])
    if not narrator and style.get('actorTalk')=='expansiveTalk' and style.get('replySize','asUsual')=='asUsual':
        length='Stay in this moment.'
    if 'minimal'==style.get(names[1]) and style.get('replySize')=='longReply':
        length='Develop one beat with dialogue, keeping actions minimal.'
    return length+' '+' '.join(filter(None,[*hints[1:],hints[0]]))

def genre_hint(terms):
    selected={word.casefold() for words in terms.values() for word in words}
    accents=[cue for keys,cue in [
        (('western',),'spare cadence, terrain and distance'),
        (('krimi','crime'),'precise clues and subtext'),
        (('horror',),'uneasy sensory gaps and timing'),
        (('romantik','romance','erotik zwischen erwachsenen','eroticism between adults','liebe','romantisch','sinnlich'),
         'mutual attention, natural words for feelings, touch and body parts in this voice, no ornate euphemisms')
    ] if selected.intersection(keys)]
    return (' Blend as relevant: '+' / '.join(accents)+'.') if accents else ''


def settings(raw):
    if raw.get('replySize','asUsual') not in REPLY_SIZE:
        raise ValueError('replySize')
    cfg = {k:raw.get(k,d) for k,d in DEFAULT.items()}
    if 'narratorLength' not in raw:
        cfg['narratorLength']=cfg['length']
    for k,v in cfg.items():
        if k in RANGES:
            a,b = RANGES[k]
            if not isinstance(v,(float,int)) or not a<=v<=b:
                raise ValueError('budgetSettings' if k=='budget' else k)
            if k not in ('temperature','top_p','cfg'):
                cfg[k]=int(v)
        elif not isinstance(v,str) or len(v)>512 or (k in STYLES and v not in STYLES[k]):
            raise ValueError(k)
    for k in ('text','vision','image'):
        targets.validate(cfg[k])
        url=urlsplit(cfg[k])
        if cfg[k] and (url.scheme not in ('https','http') or not url.hostname or url.username
                       or url.query or url.fragment):
            raise ValueError(k)
    if not re.fullmatch('[a-z]{2}(-[A-Z]{2})?',cfg['lang']):
        raise ValueError('lang')
    if max(cfg['length'],cfg['narratorLength'])+512>cfg['budget']:
        raise ValueError('budgetSettings')
    return cfg

def words(s):
    return set(re.findall(r'\w{4,}',s.casefold()))

def recall(story, query, size):
    # Merge only these two story-wide sources, after the client's stale filter.
    # Private projections, corrected events and pins in the transcript stay separate.
    groups={}
    fixed=story.get('constantLore')
    permanent=[]
    numbers=story.get('memoryLines') or []
    for kind in ('lore','memory') if fixed else ('memory','lore'):
        for i,line in enumerate(story.get(kind,'').split('\n')):
            value=line.strip()
            key=value.removeprefix('!').strip()
            if not key:
                if fixed and kind=='lore':
                    permanent.append(line)
                continue
            number=numbers[i] if kind=='memory' and i<len(numbers) else i+1
            if type(number) is not int or number<1:
                number=i+1
            if key not in groups:
                groups[key]=dict(text=value,refs=[],fixed=bool(fixed and kind=='lore'))
                if fixed and kind=='lore':
                    permanent.append(line)
            row=groups[key]
            row['refs'].append((kind,number))
            if value.startswith('!') and not row['fixed']:
                row['text']=value
    pool=[row for row in groups.values() if not row['fixed']]
    entries=[row['text'] for row in pool]
    keys=words(query)
    freq=Counter(w for e in entries for w in words(e))
    def score(i):
        s=entries[i]
        return (100 if s.startswith('!') else 0)+sum(1/freq[w] for w in keys & words(s))
    chosen=[]
    for i in sorted(range(len(entries)),key=lambda i:(score(i),i),reverse=True):
        if score(i) and len(entries[i])+1<=size:
            chosen.append(i)
            size-=len(entries[i])+1
    selected=[pool[i] for i in sorted(chosen)]
    included=[r for r in groups.values() if r['fixed']]+selected
    merged=[row['refs'] for row in included if len(row['refs'])>1]
    return '\n'.join(permanent),'\n'.join(r['text'] for r in selected),len(chosen),len(entries),merged

def profile(c, size, player=''):
    fields='age personality speech relations appearance description rules strengths weaknesses interests likes dislikes background notes examples'.split()
    # Only a whole, identical statement is redundant. Equal values in distinct
    # typed fields (e.g. likes and dislikes) must retain their meaning.
    c=dict(c)
    description=c.get('description') or ''
    typed={str(c[k]).strip() for k in ('personality','speech','relations','background') if c.get(k)}
    if description:
        c['description']='\n'.join(line for line in description.splitlines() if line.strip() not in typed)
    visual=c.get('appearance') or ''
    if visual:
        described=set(re.split(r'(?<=[.!?])\s+|\n+', (c.get('description') or '').strip()))
        c['appearance']='\n'.join(dict.fromkeys(line for line in visual.splitlines()
                                                if line.strip() not in described))
    parts=[k+'='+str(c[k]) for k in fields if c.get(k)]
    data=re.sub(r'\{\{\s*(user|char)\s*\}\}',lambda m: player if m[1].lower()=='user' else c['name'],' | '.join(parts),flags=re.I)
    return c['name']+' | '+data[:size]

def continuity_text(data, query, size, count, sources=None, opening=''):
    """Select short source excerpts. Keep changes after the reusable transcript."""
    current=data.get('current',[])
    events=data.get('events',[])
    labels={'place':'Ort','when':'Zeit','date':'Datum','activity':'Tätigkeit',
            'result':'Erledigt','plan':'Geplant','active':'Begonnen','stopped':'Abgebrochen',
            'topic':'Gespräch','situation':'Situation','object':'Gegenstand','pose':'Position',
            'outfit':'Kleidung','mood':'Stimmung','condition':'Befinden','fact':'Festlegung'}
    state=[]
    seen=set()
    # Keep opening prose verbatim. Omit only a fully visible restatement from
    # that very source. A later correction with identical words still wins.
    visible={s.strip() for s in re.split(r'(?<=[.!?])\s+|[;\n]+',opening)}
    covered=0
    keys=words(query)
    def priority(item):
        key=item['key'].split(':')[0]
        return (bool(item.get('forced')),key in ('place','when','date'),key in ('pose','outfit','condition'),
                len(keys & words(item['text'])),key in ('result','object','fact'))
    room=size*2//3 if events else size
    for item in sorted(current,key=priority,reverse=True):
        text=item['text'].strip()
        key=item['key'].split(':')[0]
        who=item['key'].partition(':')[2] if key in ('outfit','mood','condition') else ''
        line=labels.get(key,key)+(' ('+who+')' if who else '')+': '+text
        if (item.get('source')=='opening' and not item.get('forced') and text and
                (line in visible or (text in visible and key in ('place','when','date','activity','topic')))):
            covered+=1
            seen.add(text)
            if sources is not None:
                sources.append(dict(field=item['key'],source='opening'))
            continue
        if not text or text in seen or room<24:
            continue
        if len(line)>room and state:
            continue
        line=line[:min(320,room)]
        state.append(line)
        if sources is not None:
            sources.append(dict(field=item['key'],source=item.get('source')))
        seen.add(text)
        room-=len(line)+1
    room=size-sum(len(s)+1 for s in state)
    def rank(event):
        overlap=keys & words(event['text'])
        return (bool(event.get('correction')),bool(event.get('pin')),
                len(overlap),bool(event.get('observed') and overlap),event['at'])
    selected=[]
    for e in sorted(events,key=rank,reverse=True):
        if e['at']>count-4 and not (e.get('pin') or e.get('correction')):
            continue
        text=e['text'].strip()
        if not text or text in seen:
            continue
        label='Correction' if e.get('correction') else e.get('name') or 'Story'
        line=label+': '+text
        if len(line)+1>room and not e.get('pin'):
            continue
        if room<32 or len(selected)>=6:
            break
        line=line[:min(room-1,360)]
        selected.append((e['at'],line))
        if sources is not None:
            sources.append(dict(source=e.get('i')))
        seen.add(text)
        room-=len(line)+1
    block=''
    if selected:
        block+='\nEarlier events (do not replay):\n'+'\n'.join(line for _,line in sorted(selected))
    if state:
        results=any(line.startswith(('Erledigt:', 'Abgebrochen:')) or line.endswith(' abgelegt.') for line in state)
        heading=('Current state overrides earlier details. Do not repeat completed actions.' if results else
                 'Current state overrides earlier conflicting details. Continue here:')
        block+='\n'+heading+'\n'+'\n'.join(state)
    return block,len(state)+covered,len(selected)

def direction_terms(raw):
    """Public optional terms only. Keep the same bounds for saved and temporary choices."""
    terms={}
    seen=set()
    size=0
    for axis in ('era','genre','themes','mood'):
        values=raw.get(axis) if isinstance(raw,dict) else None
        if not isinstance(values,list):
            continue
        for value in values:
            word=' '.join(value.split()) if isinstance(value,str) else ''
            if not word or word.lower() in seen:
                continue
            seen.add(word.lower())
            size+=len(word)
            if len(word)>48 or len(seen)>64 or size>480:
                raise ValueError('dirLimit')
            terms.setdefault(axis,[]).append(word)
    return terms

def world_context(story,speaker,room,existing,excluded):
    """Whole eligible entries, in priority order, outside the shared prefix."""
    header='\nRelevant world facts for this role:'
    seen={' '.join(line.lstrip('!').split()) for line in existing.splitlines()}
    block=''
    refs=[]
    omitted=0
    for row in story.get('worldFacts') or []:
        if not isinstance(row,dict) or row.get('forRole') not in ('*',speaker):
            continue
        ref=row.get('ref')
        text=row.get('text')
        if not isinstance(ref,str) or not re.fullmatch('[a-zA-Z0-9-]{1,60}',ref) or not isinstance(text,str):
            continue
        key=' '.join(text.split())
        if not key or key in seen:
            excluded.setdefault('duplicate',[]).append(ref)
            continue
        seen.add(key)
        line=('\n- '+text.strip())
        if len(block or header)+len(line)>room:
            omitted+=1
            excluded.setdefault('space',[]).append(ref)
            continue
        block=(block or header)+line
        refs.append(ref)
    return block,refs,omitted

def transcript_line(m):
    text=m['text']
    if m.get('role')=='player' and '*' in text:
        # Stage directions are observations, never lines the character heard.
        parts=re.split(r'(\*[^*]+\*)',text)
        if len(parts)>1:
            parts=[('['+part[1:-1].strip()+']' if i%2 else part.strip())
                   for i,part in enumerate(parts) if part.strip()]
            text=' '.join(parts)
    return m['name']+': '+text

def compile_prompt(story, speaker, cfg, *, skip=0, measured=False, world_limit=None):
    cast=[c for c in story['cast'] if c['mode']!='away']
    regular=[c for c in cast if not c.get('dynamic') and not c.get('returning')]
    returning=[c for c in cast if not c.get('dynamic') and c.get('returning')]
    visitors=[c for c in cast if c.get('dynamic')]
    actor=next((c for c in cast if c['id']==speaker and c['mode']!='silent'),None)
    narrator=speaker=='narrator' and story['narrator']!='off'
    if not actor and not narrator:
        raise ValueError('speaker')
    name='Narrator' if narrator else actor['name']
    player=story['player']
    # Reserve output and chat template. Exact count is checked separately for Kobold.
    fixed=bool(story.get('constantLore'))
    # Use a common reserve so switching speakers cannot resize the stable prefix.
    reserve=max(cfg['length'],cfg['narratorLength']) if story.get('narrator') in ('auto','manual') else cfg['length']
    cap=(cfg['budget']-reserve-100)*(3 if fixed and cfg['adapter']=='kobold' else 2)
    head=('Local collaborative fiction. Respond in '+('German' if cfg['lang']=='de' else 'English')+
          '. Write only the requested role. [Player actions] and *actions* are unspoken. Write actions in *asterisks*. '
          'Never write the player’s words, thoughts, decisions or actions. '
          'Respect OOC direction silently. No speaker label.\nPlayer: '+
          profile(dict(player,rules='') if story.get('playerCardId') else player,
                  cap if fixed else cap//10,player['name'])+'\nWorld: '+story.get('world','')[:cap if fixed else cap//10])
    terms=direction_terms(story.get('directions'))
    cues=' | '.join(k+'='+', '.join(v) for k,v in terms.items())
    if cues:
        head+='\nOptional cues for tone, rhythm, sensory focus and action. Preserve established facts, characters and free choices. '+cues+genre_hint(terms)
    if cfg.get('instructions'):
        head+='\n'+cfg['instructions']
    if speaker=='narrator' and cfg.get('narratorInstructions'):
        head+='\n'+cfg['narratorInstructions']
    if story.get('id'):
        # A fresh story cannot reuse another story's KV prefix beyond this point.
        head='Session '+hashlib.sha256(story['id'].encode()).hexdigest()[:16]+'\n'+head
    history=[transcript_line(m) for m in story['messages'] if m.get('text')]
    scene=story.get('scene','')
    data=story.get('continuity') or {}
    query=scene+' '+name+' '+' '.join(history[-3:])
    lore,notes,used,total,merged=recall(story,query,cap//9)
    if fixed:
        head+='\n'+lore
    head+='\nCast:\n'
    if regular:
        # Role-specific instructions belong to this speaker's turn, not every cast profile.
        head+='\n'.join(profile(dict(c,rules=''),
            cap if fixed else min(1800,cap//4//len(regular)),player['name']) for c in regular)
    goal=('Narrator only. Describe external surroundings, time and observable changes. No dialogue, thoughts or decisions for the cast.'
          if narrator else 'Act as '+name+' only. Separate quoted speech from action. Respond to visible cues with meaningful speech or a concrete deed in character. '
          'You can offer help or act on objects. Leave others’ reactions to them.')
    if narrator and any(m.get('role')=='narrator' for m in story['messages'][-6:]):
        goal+=' Keep established facts. Show what changes after the last event without retelling it, unless a recap or recurrence is requested.'
    elif story['messages'] and story['messages'][-1].get('role')==speaker:
        goal+=' Continue beyond your last turn with a new consequence. Do not replay actions or repeat dialogue.'
    elif actor and any(m.get('role')==speaker for m in story['messages'][-6:]):
        goal+=' Respond to the latest change. Build on your last turn without replaying it.'
    opening=scene[:cap//12]
    tail='\nScene: '+opening+'\nRecall: '+notes
    if story.get('unintroduced'):
        tail+='\nPlayer label only. You do not know their name.'
    if actor and actor.get('behavior'):
        # A description of this role, never a system prompt or a shared trait.
        tail+='\nCharacter behaviour (fictional trait): '+json.dumps(actor['behavior'][:min(500,cap//16)],ensure_ascii=False)
    for c in returning:
        tail+='\nPresent cast: '+profile(dict(c,rules=''),
            cap if fixed else min(1800,cap//4//(len(regular)+len(returning))),player['name'])
    # Changes in the guest roster must not invalidate the cast or transcript prefix.
    for c in visitors:
        tail+='\nPresent guest ('+c.get('job','')+'): '+profile(dict(c,rules=''),400,player['name'])
        if c.get('contact') and (narrator or c.get('id')==speaker) and isinstance(c.get('encounter'),str):
            tail+=' [Same person as at first contact: '+json.dumps(c['encounter'][:88],ensure_ascii=False)+']'
    away=story.get('absences',{})
    absent={}
    for c in story['cast']:
        if (data or c.get('dynamic')) and c['mode']=='away':
            absent.setdefault(away.get(c.get('id'),''),[]).append(c['name'])
    if absent:
        # A current constraint, independent of optional recall and history trimming.
        tail+='\nDeparted, not in this scene: '+'; '.join(
            ', '.join(names)+(' ('+reason+')' if reason else '') for reason,names in absent.items())
        tail+='. Until an explicit return, do not assume arrival or expect them soon.'
    direction=bool(story['messages'] and story['messages'][-1].get('role')=='ooc')
    correction=direction and (story.get('stateDirective') if 'stateDirective' in story else
        re.match(r'\s*(?:(?:Korrektur|Berichtigung|Richtigstellung|Dauerhaft|Correction|Ort|Zeit|Place|Time)\s*[:–-]|'
                 r'(?:Ort|Zeit|Datum|Tageszeit|Kleidung|Stimmung|Befinden|Gegenstände?|Gegenstand|'
                 r'Tätigkeit|Handlung|Gespräch|Situation|Szene|Place|Time)\s*:)',story['messages'][-1]['text'],re.I))
    directed=bool(direction and not correction)
    turn='Role: '+name if directed else goal+' '+style_hint(story,narrator)
    perspective=story.get('perspective','')
    if perspective and not narrator:
        # Only the selected role's pre-filtered projection. No cache-prefix churn.
        remaining=max(0,cap-len(head+tail)-len(turn)-1-max(400,len(history[-1])+250 if history else 0))
        if remaining>=120:
            tail+='\n'+perspective[:min(660,remaining,cap//7)]
    if not direction:
        tail+='\nKeep the individual voice, occupation and era. Avoid stock gestures, forced conflict or filler.'
        if story.get('agency') and not narrator:
            tail+=' Weigh experience, motives, safety and likely consequences. Pressure alone never overrides a boundary.'
        if any(c.get('age') for c in ([*cast,player] if narrator else [actor])):
            tail+=' Match known age, personality and experience in speech, interests, independence, risk awareness and feelings. No stereotypes.'
    tail+=' Never invent ages. Keep minors age-appropriate and nonsexual. Intimacy only between consenting adults.'
    quiet=', '.join(c['name'] for c in cast if c['mode']=='silent')
    if quiet:
        tail+='\nSilent observers, no dialogue: '+quiet
    rules=story.get('narratorRules','') if narrator else actor.get('rules','')
    if rules:
        tail+='\n'+rules.replace('{{char}}',name).replace('{{user}}',player['name'])
    if story.get('playerCardId') or story.get('roleOverride'):
        tail+='\nCurrent role assignment overrides earlier role labels. Only '+player['name']+' is player-controlled. Write only as '+name+'.'
    if story.get('guests') in ('confirm','auto') and not direction:
        if narrator:
            tail+=('\nLet contact arise naturally when appropriate. Bystanders may remain unnamed. '
                   'Only for a single new visitor actually introduced by name in the prose, '
                   'then append one final line [ENTER|Name|Occupation|brief visible description and purpose]. '
                   'Fill in all fields in the story language. Never introduce existing participants again. '
                   'If a present guest leaves instead, append [EXIT|Name]. Otherwise no tag.')
        elif actor.get('contact'):
            if actor.get('unnamed'):
                tail+='\nYour role label is not a personal name. Decide whether to share your name or decline. Never speak for the other visitors.'
        elif actor.get('dynamic') and not actor.get('manualMode'):
            tail+=('\nYou are a temporary visitor. When your task is finished, say goodbye, leave '
                   'and append a final line [EXIT|'+name+']. Otherwise no tag.')
    tail+='\n'+turn
    if correction:
        tail+='\nApply OOC silently. Current state includes subsequent edits and takes precedence over the transcript. Continue in character.'
    elif direction:
        tail+='\nDIRECTOR: Follow the requested topic and format in character. Show actual deeds in *asterisks* unless directed otherwise. No commentary. Keep player agency.\n'+story['messages'][-1]['text']
    # A direct instruction already ends the prompt. Count it once, as the
    # last history item, but don't duplicate it in the transcript or reserve.
    dialogue=history[:-1] if directed else history
    # A character estimate cannot reject a prompt that the exact tokenizer can count.
    overhead=max(0,len(cfg.get('template',''))-len('{system}{user}'))
    cap-=overhead
    history_cap=(cfg['budget']-reserve-100)*5-overhead if measured else cap
    available=history_cap-len(head+tail)-max(200,len(history[-1])+24 if history and not directed else 0)
    budget=max(0,min(1100,cap//7,available-150))
    # Keep references only. No duplicate transcript in diagnostics.
    sources=[]
    if speaker=='narrator' and story.get('stageNotes') and budget>200:
        # Spend part of the existing recall allowance, never the player turn.
        matches=words(query)
        cues=sorted(story['stageNotes'],key=lambda x:(len(words(x['text']) & matches),x['i']),reverse=True)
        hint='\nPrivate direction, never character knowledge or past events. Apply relevant cues in your own words. Never quote instructions:\n'
        extra=hint+'\n'.join(x['text'] for x in cues[:3])[:min(440,budget//3)]
        tail+=extra+'\n'
        budget-=len(extra)+1
    block,states,remembered=continuity_text(data,query,budget,len(history),sources,opening)
    world,refs_world,world_omitted='',[],0
    excluded={}
    if story.get('worldFacts'):
        # Reserve the current state, existing rules and latest turn first.
        space=max(0,min(cap//8,available-len(block)-100))
        if world_limit is not None:
            space=min(space,world_limit)
        existing='\n'.join((story.get('world','')[:cap if fixed else cap//10],lore,notes,opening,block))
        world,refs_world,world_omitted=world_context(story,speaker,space,existing,excluded)
        tail=world+tail
    tail=block+tail
    if not measured and cap-len(head+tail)<180:
        raise ValueError('contextEstimate')
    # Keep profile lengths stable. With exact tokenization, allow more German
    # dialogue to fit instead of evicting whole turns on a character estimate.
    marker='\nOOC: [director instruction below]' if directed else ''
    room=history_cap-len(head+tail)-len(marker)-16
    recent=[]
    for line in reversed(dialogue[skip:]):
        if len(line)+1>room:
            if not recent and not directed:
                if not measured:
                    raise ValueError('contextEstimate')
                recent.append(line)
            break
        recent.insert(0,line)
        room-=len(line)+1
    # Keep beginning stable across speakers. Drop old history in blocks on overflow.
    if not skip and len(recent)<len(dialogue) and len(recent)+int(directed)>8:
        recent=recent[(-(len(dialogue)-len(recent)))%4:]
    included=len(recent)+int(directed)
    # Once the actual transcript is known, omit redundant automatic excerpts.
    # Retain pins, corrections and direct matches. A later window recomputes
    # from the complete eligible event list, including any evicted sources.
    if remembered and recent:
        def duplicate(e):
            pos=e['at']-1
            if e.get('pin') or e.get('correction') or not len(dialogue)-len(recent)<=pos<len(dialogue):
                return False
            # Compare the source after the same action formatting as the transcript.
            raw=e['text'].strip()
            return bool(raw) and (raw in dialogue[pos] or
                transcript_line(dict(story['messages'][pos],name='',text=raw))[2:] in dialogue[pos])
        keep=[e for e in data['events'] if not duplicate(e)]
        if len(keep)<len(data['events']):
            refs=[]
            reduced,nstate,nrecall=continuity_text(dict(data,events=keep),query,budget,len(history),refs,opening)
            if len(reduced)<len(block) and nstate>=states:
                tail=reduced+tail[len(block):]
                block,states,remembered,sources=reduced,nstate,nrecall,refs
    if correction and recent:
        # Keep free prose and over-budget fields. Hide a complete labelled
        # correction only when all of it survived in the actual state block.
        raw=re.sub(r'^\s*(Korrektur|Berichtigung|Richtigstellung|Dauerhaft|Correction)\s*[:–-]\s*',
                   '',story['messages'][-1]['text'],flags=re.I)
        lines=[s.strip() for s in re.split(r'[;\n]',raw) if s.strip()]
        state_lines=block.rsplit('\nCurrent state ',1)[-1].splitlines()[1:] if '\nCurrent state ' in block else []
        if lines and all(line in state_lines for line in lines):
            recent[-1]='OOC: [current state below]'
    transcript='Transcript:\n'+'\n'.join(recent)
    transcript+=marker
    body=transcript+tail
    scene_size=len(scene[:cap//12])
    parts=dict(base=len(head),dialogue=len(transcript),scene=scene_size,
               recalled=len(block)+len(notes)+len(world),instructions=len(tail)-len(block)-len(notes)-len(world)-scene_size)
    return [dict(role='system',content=head),dict(role='user',content=body)],dict(
        scene_trimmed=len(scene)>cap//12,world_trimmed=not fixed and len(story.get('world',''))>cap//10,
        merged=merged,worldRefs=refs_world,worldOmitted=world_omitted,
        directionCues=cues,worldExcluded=excluded,
        history=included, omitted=len(history)-included, recall=used+remembered,
        absence_details=sum(len(names) for reason,names in absent.items() if reason),
        notes=total+len(data.get('events',[])), state=states, plot=remembered,
        filtered=bool(data.get('filtered')),parts=parts,sources=sources,budget=cfg['budget'],
        estimate=(len(head+body)+overhead+2)//3, speaker=name)

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args):
        return None

client=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect)

def request(base,path,data=None,timeout=300):
    if not base:
        raise ValueError('backend')
    req=urllib.request.Request(base.rstrip('/')+path,
            None if data is None else json.dumps(data).encode(),{'Content-Type':'application/json',**targets.headers(base)})
    return client.open(req,timeout=timeout)

def fetch(*args):
    with request(*args) as r:
        return json.load(r)

def model_input(cfg,messages):
    template=cfg.get('template')
    if template:
        # Literal substitution only. Never interpret templates or their inserted content as code.
        parts={m['role']:m['content'] for m in messages}
        prompt=re.sub(r'\{(system|user)\}',lambda m:parts[m[1]],template)
        return {'prompt':prompt}
    data=dict(messages=messages)
    if cfg.get('thinking','auto')!='auto':
        data['chat_template_kwargs']=dict(enable_thinking=cfg['thinking']=='on')
    return data

def generation(cfg,payload):
    payload.update(model_input(cfg,payload.pop('messages')))
    for k in ('top_k','min_p','repeat_penalty'):
        if cfg.get(k) is not None:
            payload[k]=cfg[k]
    return '/v1/completions' if cfg.get('template') else '/v1/chat/completions'

def stream(story,speaker,cfg,job):
    start=time.monotonic()
    base=cfg['text']
    kobold=cfg['adapter']=='kobold'
    # The last reply supplies only an offset, never a server-side transcript.
    # Do not oscillate between windows when the next speaker has shorter rules.
    window=story.get('window') or {}
    skip=window.get('omitted',0) if kobold and window.get('budget')==cfg['budget'] else 0
    size=sum(1 for m in story['messages'] if m.get('text'))
    if type(skip) is not int or not 0<=skip<size or size<window.get('size',0):
        skip=0
    initial_offset=skip
    messages,info=compile_prompt(story,speaker,cfg,skip=skip,measured=kobold)
    limit=cfg['narratorLength'] if speaker=='narrator' else cfg['length']
    if kobold:
        # A character estimate alone is unreliable for long multilingual sessions.
        # Keep the newest message and the complete fixed profile when the window rolls.
        reserve=max(cfg['length'],cfg['narratorLength']) if story.get('narrator') in ('auto','manual') else limit
        while True:
            if job.is_set():
                return
            try:
                count=fetch(base,'/api/extra/tokencount',model_input(cfg,messages),8)['value']
                if type(count) is not int or count<1:
                    raise ValueError('tokenCountFailed')
            except (OSError,KeyError):
                if info.get('exact_retry'):
                    raise ValueError('tokenCountFailed')
                try:
                    messages,info=compile_prompt(story,speaker,cfg)
                except ValueError as exc:
                    raise ValueError('tokenCountFailed') from exc
                break
            info['tokens']=count
            if count+reserve+64<=cfg['budget'] or (info['history']<=1 and count+limit+64<=cfg['budget']):
                # Only on a mandatory rollover: keep room for the next turn.
                # A nearly full fresh window can otherwise evict another block
                # immediately, forcing a second full prefill. Never move a warm
                # boundary just to make space. Keep the known-good fit on failure.
                room=cfg['budget']-reserve-64-count
                # Dense turns can fill the window with just ten messages.
                # Keep at least eight; never advance a window that still fits.
                if (info['omitted']>initial_offset and (info['history']>=24 or
                        (initial_offset>0 and info['history']>=10)) and
                        0<=room<min(300,cfg['budget']//14)):
                    step=4 if info['history']>=24 else 2
                    candidate,stats=compile_prompt(story,speaker,cfg,skip=info['omitted']+step,measured=True)
                    try:
                        smaller=fetch(base,'/api/extra/tokencount',model_input(cfg,candidate),8)['value']
                    except (OSError,ValueError,KeyError,TypeError):
                        smaller=None
                    if type(smaller) is int and 0<smaller<count and (step==4 or
                            (count-smaller>=120 and count-smaller<=cfg['budget']//4)):
                        stats.update(tokens=smaller,exact_retry=True,rollover_saved=count-smaller)
                        messages,info=candidate,stats
                break
            if info['history']<=1:
                if info.get('worldRefs'):
                    # Preserve the last turn even with an unusually dense tokenizer.
                    messages,info=compile_prompt(story,speaker,cfg,skip=info['omitted'],measured=True,world_limit=0)
                    info['exact_retry']=True
                    continue
                raise ValueError('openingTooLarge' if not size else 'promptTooLarge')
            skip=info['omitted']+max(1,info['history']//8)
            skip=min((skip+3)//4*4,info['omitted']+info['history']-1)
            messages,info=compile_prompt(story,speaker,cfg,skip=skip,measured=True)
            info['exact_retry']=True
        info['budget']=cfg['budget']
        info['window_shift']=info['omitted']-initial_offset
    info['max_tokens']=limit
    names=[story['player']['name'],'User','Player', 'Spieler']+[c['name'] for c in story['cast'] if c['id']!=speaker]
    payload=dict(model=cfg['model'],messages=messages,stream=True,max_tokens=limit,
                 temperature=cfg['temperature'],top_p=cfg['top_p'],stop=['\n'+n+':' for n in names][:4])
    if kobold:
        payload['genkey']=job.key
        payload['stream_options']={'include_usage':True}
    if job.is_set() or (hasattr(job,'begin_request') and not job.begin_request()):
        return
    first=None
    done=False
    finish=None
    prompt_start=time.monotonic()
    endpoint=generation(cfg,payload)
    with request(base,endpoint,payload,1200) as response:
        for line in response:
            if job.is_set():
                return
            if not line.startswith(b'data:'):
                continue
            data=line[5:].strip()
            if data==b'[DONE]':
                done=True
                break
            if not data:
                continue
            packet=json.loads(data)
            model=packet.get('model')
            if isinstance(model,str) and model.isprintable() and 0<len(model)<=200 and model!='koboldcpp/protected-model':
                info['reportedModel']=model
            if packet.get('error'):
                raise ValueError('streamFailed')
            if packet.get('usage'):
                info['usage']={k:v for k,v in packet['usage'].items()
                               if k in ('prompt_tokens','completion_tokens','total_tokens') and type(v) is int}
            if not packet.get('choices'):
                continue
            choice=packet['choices'][0]
            finish=choice.get('finish_reason') or finish
            chunk=choice.get('text') if cfg.get('template') else (choice.get('delta') or {}).get('content')
            if chunk:
                first=first or time.monotonic()
                yield {'delta':chunk}
    if job.is_set():
        return
    if (not done and not finish) or finish in ('error','content_filter','tool_calls'):
        raise ValueError('streamFailed')
    if not first:
        raise ValueError('empty')
    info.update(first=round(first-start,2),seconds=round(time.monotonic()-start,2),
                preparation=round(prompt_start-start,3),wait_first=round(first-prompt_start,3))
    if kobold:
        try:
            perf=fetch(base,'/api/extra/perf',None,4)
            for k in ('last_process','last_eval','last_token_count','last_input_count','last_eval_time','last_eval_speed','stop_reason'):
                if k in perf:
                    info[k]=perf[k]
            # KoboldCpp 1.126.1 reports the full prompt count, even on a cache hit.
            # Infer work from elapsed time and ms/token, never store token IDs or text.
            usage=info.get('usage',{})
            ms=perf.get('last_process')
            elapsed=perf.get('last_eval_time')
            if (isinstance(ms,(float,int)) and ms>0 and isinstance(elapsed,(float,int)) and
                    usage.get('prompt_tokens',0)>0 and usage['prompt_tokens']==perf.get('last_input_count') and
                    usage.get('completion_tokens',-1)==perf.get('last_token_count') and
                    0<=elapsed<=info['seconds']+1):
                prep=max(0,min(info['wait_first'],info['seconds']-info['preparation']-elapsed))
                info['processing_estimate']=round(prep,2)
                info['processed_estimate']=min(usage['prompt_tokens'],round(1000*prep/ms))
        except (OSError,ValueError):
            pass
    # Prefer per-request evidence. The perf endpoint describes the whole shared backend.
    count=info.get('usage',{}).get('completion_tokens')
    info['finish_reason']=finish or 'unknown'
    info['limited']=finish=='length' or (not finish and count is not None and count>=limit)
    yield {'stats':info}

DRAFT_FIELDS={
    'world':'world title | premise and rules',
    'place':'location name | public detail',
    'lore':'short title | distinct public fact at this location',
    'player':'player first name | age | appearance | personality',
    'actor':'first name | age | appearance | personality',
    'link':'public relationship of owner to target (e.g. vertraute Freundin), no names',
    'wish':'private motive | personal goal | visible behaviour without revealing why',
    'secret':'new specific fact only this person knows, never repeat in public',
    'scene':'one opening sentence at first location, all characters present, no player action',
    'hook':'one possible next step, optional, leave the decision open'
}

def parse_draft(text,keys):
    rows={}
    for line in text.splitlines():
        line=re.sub(r'^\s*(?:[-*#>]+\s*|\d+[.)]\s*)?', '',line).replace('**','').strip(' |')
        match=re.fullmatch(r'([a-zA-Z]+\d*)\s*[:|]\s*(.+)',line)
        if not match:
            continue
        key=match[1].lower()
        if key not in keys or key in rows:
            continue
        length=DRAFT_FIELDS[key.rstrip('0123456789')].count('|')+1
        values=[v.strip() for v in match[2].split('|',length-1)]
        if len(values)==length and all(values):
            rows[key]=values
    return rows

def story_draft(data,cfg,job):
    """A bounded design request, never part of chat history or the story store."""
    keys=data['keys']
    if not isinstance(keys,list) or not 1<=len(keys)<=32 or not all(
            re.fullmatch(r'world|player|scene|hook|(?:place|lore)[12]|(?:actor|link|wish|secret)[1-5]',k) for k in keys):
        raise ValueError('draftFormat')
    lang='German' if cfg['lang']=='de' else 'English'
    system=('Design one coherent playable fictional world in '+lang+'. Use distinct short names and consistent ages, '
            'places and relationships. Respect established facts. No hidden information in public text. '
            'No prescribed outcome. Write exactly the requested lines in order. Keep the keys unchanged. '
            'Replace field descriptions with concrete values. Separate columns with |. No markdown or commentary. '
            'Use compact phrases, at most 12 words per field. Example format: actor1 | Ada | 34 | short hair | curious')
    terms=direction_terms(data.get('directions'))
    parts=[k+': '+', '.join(v) for k,v in terms.items()]
    parts.extend(k+': '+v.strip() for k,v in data.get('brief',{}).items() if
                 k in ('world','opening','player','requests','random','established','assignments') and isinstance(v,str) and v.strip())
    lines=[k+' | '+DRAFT_FIELDS[k.rstrip('0123456789')] for k in keys]
    user='\n'.join(parts+['Required lines:']+lines)
    room=cfg['budget']-100-(len(system+user)+1)//2
    if room<max(100,len(keys)*21):
        raise ValueError('draftBudget')
    payload=dict(model=cfg['model'],max_tokens=min(room,144+len(keys)*62,2048),
                 temperature=cfg['temperature'],top_p=cfg['top_p'],
                 messages=[dict(role='system',content=system),dict(role='user',content=user)])
    if cfg['adapter']=='kobold':
        payload['genkey']=job.key
    if not job.begin_request():
        raise ValueError('cancelled')
    endpoint=generation(cfg,payload)
    choice=fetch(cfg['text'],endpoint,payload,300)['choices'][0]
    if job.is_set():
        raise ValueError('cancelled')
    text=choice['text'] if cfg.get('template') else choice['message']['content']
    rows=parse_draft(text.split('</think>')[-1],keys)
    if not rows:
        raise ValueError('draftFormat')
    return dict(rows=rows,model=cfg['model'])

def character_draft(fields,cfg,job):
    keys=('name','age','appearance','personality','speech','relations','description')
    seed='\n'.join(k+': '+str(fields[k]).strip()[:180] for k in keys if fields.get(k))
    if not seed:
        raise ValueError('name')
    language='German' if cfg['lang']=='de' else 'English'
    payload=dict(model=cfg['model'],max_tokens=min(180,cfg['budget']//4),temperature=cfg['temperature'],
                 messages=[dict(role='system',content='Write one short fictional character profile in '+language+
                                '. Expand these notes into three specific sentences. Preserve all facts. No dialogue, labels or commentary.'),
                           dict(role='user',content=seed[:min(950,cfg['budget']//2)])])
    if cfg['adapter']=='kobold':
        payload['genkey']=job.key
    if hasattr(job,'begin_request') and not job.begin_request():
        raise ValueError('cancelled')
    endpoint=generation(cfg,payload)
    result=fetch(cfg['text'],endpoint,payload,300)
    choice=result['choices'][0]
    value=(choice['text'] if cfg.get('template') else choice['message']['content']).strip()
    if not value:
        raise ValueError('emptyReply')
    return value

def picture(prompt,cfg,size='512x512'):
    if size not in ('512x512','640x384','384x640') or (size!='512x512' and cfg['imageAdapter']!='sd'):
        raise ValueError('sizeInvalid')
    if cfg['imageAdapter']=='png':
        if not prompt.strip() or len(prompt)>1500:
            raise ValueError('checkPrompt')
        with request(cfg['image'],'/st23/render',dict(prompt=prompt)) as r:
            data=r.read()
            if not data.startswith(b'\x89PNG'):
                raise ValueError('image')
            return base64.b64encode(data).decode()
    if cfg['imageAdapter']=='sd':
        width,height=map(int,size.split('x'))
        data=fetch(cfg['image'],'/sdapi/v1/txt2img',dict(prompt=prompt,width=width,height=height,
              steps=cfg['steps'],cfg_scale=cfg['cfg'],save_images=False,send_images=True,batch_size=1))
        return data['images'][0]
    return fetch(cfg['image'],'/v1/images/generations',dict(prompt=prompt,n=1,
                 size='512x512',response_format='b64_json'))['data'][0]['b64_json']

def describe(pic,cfg):
    text='Describe visible features, clothing, hair and colors only. No personality, history, ethnicity or identity. Language: '+cfg['lang']
    data=fetch(cfg['vision'],'/v1/chat/completions',dict(model=cfg['visionModel'],max_tokens=260,
        messages=[dict(role='user',content=[dict(type='text',text=text),dict(type='image_url',image_url=dict(url=pic))])]))
    return data['choices'][0]['message']['content']
