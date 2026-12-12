import { localizedProjects, localizedJourney } from '../i18n/content.js?v=16';
import { getSiteLocale, siteText as t } from '../i18n/site-locale.js?v=7';
import { projectEvidenceFor } from '../data/project-evidence.js?v=7';
import {
  PROFILE_POSITIONING, PROFILE_POSITIONING_FR,
  PROFILE_PROOF, PROFILE_PROOF_FR,
  ABOUT_ME_INTRO, ABOUT_ME_INTRO_FR, ABOUT_ME_THINK, ABOUT_ME_THINK_FR,
  ABOUT_ME_WORK, ABOUT_ME_WORK_FR, ABOUT_ME_DIRECTION, ABOUT_ME_DIRECTION_FR,
  SELECTED_WORK_TITLE, SELECTED_WORK_TITLE_FR, SELECTED_WORK_DESCRIPTION,
  SELECTED_WORK_DESCRIPTION_FR
} from '../data/profile.js?v=6';
import { parseRoute, normalizePath } from './routes.js?v=11';
import { createStore, initialState } from './store.js';
import { installCommandApi } from './commands.js?v=11';
import { createPresentationController } from './presentation.js?v=47';
import { renderNupaCaseStudy, renderProfessionalQuickView } from './visitor-experience.js?v=10';

const SITE_LOCALE=getSiteLocale();
const PROJECTS=localizedProjects(SITE_LOCALE);
const PROJECT_BY_ID=Object.fromEntries(PROJECTS.map(project=>[project.id,project]));
const JOURNEY=localizedJourney(SITE_LOCALE);
const PROFESSIONAL_TAGLINE=JOURNEY.tagline;
const PROFESSIONAL_NOTE=JOURNEY.note;
const PROFESSIONAL_CHAPTERS=JOURNEY.chapters;
const PROFILE_POSITIONING_COPY=SITE_LOCALE==='fr'?PROFILE_POSITIONING_FR:PROFILE_POSITIONING;
const PROFILE_PROOF_COPY=SITE_LOCALE==='fr'?PROFILE_PROOF_FR:PROFILE_PROOF;
const ABOUT_ME_INTRO_COPY=SITE_LOCALE==='fr'?ABOUT_ME_INTRO_FR:ABOUT_ME_INTRO;
const ABOUT_ME_THINK_COPY=SITE_LOCALE==='fr'?ABOUT_ME_THINK_FR:ABOUT_ME_THINK;
const ABOUT_ME_WORK_COPY=SITE_LOCALE==='fr'?ABOUT_ME_WORK_FR:ABOUT_ME_WORK;
const ABOUT_ME_DIRECTION_COPY=SITE_LOCALE==='fr'?ABOUT_ME_DIRECTION_FR:ABOUT_ME_DIRECTION;
const SELECTED_WORK_TITLE_COPY=SITE_LOCALE==='fr'?SELECTED_WORK_TITLE_FR:SELECTED_WORK_TITLE;
const SELECTED_WORK_DESCRIPTION_COPY=SITE_LOCALE==='fr'?SELECTED_WORK_DESCRIPTION_FR:SELECTED_WORK_DESCRIPTION;
const RESUME_AFTER_LOCALE_CHANGE=(()=>{
  try{
    const resume=sessionStorage.getItem('nour-os-resume-after-locale-change')==='true';
    sessionStorage.removeItem('nour-os-resume-after-locale-change');
    return resume;
  }catch{return false;}
})();

/* Project data now lives in the approved PROJECTS registry in os-app2.js. */


/* Approved project and environment data live in src/data/. */

const MAIN_CARDS=[
  {type:'profile',deck:'main'},
  {type:'projects',deck:'main'}
];
const PROJECT_CARDS=PROJECTS.map(p=>({type:'project',id:p.id,deck:'projects'}));
const ALL_CARDS=[...MAIN_CARDS,...PROJECT_CARDS];
const HOME_MAIN=0;

function usesCompactDeckLayout(){
  return matchMedia('(max-width:760px), (pointer:coarse) and (max-width:1020px) and (max-height:500px)').matches;
}

let deck='main';
let mainIndex=HOME_MAIN;
let projectIndex=0;
let mode='home';
let quickViewOpen=false;
let quickViewKind='professional';
let quickViewReturnFocus=null;
let entered=false;
let introStarted=false;
let suppressClick=false;
let drag=null;
let deckCarouselScrollTimer=0;
let deckCarouselTargetIndex=null;
let deckCarouselStartIndex=null;
let deckCarouselResizeIndex=null;
let currentRoute=null;
let routeNotFound=false;

const appStore=createStore(initialState);
let presentationController=null;

const $=id=>document.getElementById(id);
const pad=n=>String(n).padStart(2,'0');
function announce(text){ const el=$('live'); if(el) el.textContent=text; }

/* Keep a small shared geometry contract for safe-area-aware overlays and
   consumers (including Nupa) that must stay inside the visual viewport. */
function initViewportGeometry(){
  const root=document.documentElement;
  const viewport=window.visualViewport;
  let queued=false;
  const set=(name,value)=>{
    if(root.style.getPropertyValue(name)!==value) root.style.setProperty(name,value);
  };
  const update=()=>{
    queued=false;
    const layoutHeight=window.innerHeight;
    const scale=viewport?.scale||1;
    const visualHeight=viewport&&scale<=1.01?viewport.height:layoutHeight;
    const visualTop=viewport&&scale<=1.01?viewport.offsetTop:0;
    const bottomGap=Math.max(0,layoutHeight-visualTop-visualHeight);
    set('--app-visual-height',`${Math.max(0,visualHeight)}px`);
    set('--app-visual-top',`${Math.max(0,visualTop)}px`);
    set('--app-visual-bottom-gap',`${bottomGap}px`);
    const focusedEditable=document.activeElement?.matches?.('input, textarea, select, [contenteditable="true"]');
    const keyboardVisible=Boolean(focusedEditable&&(bottomGap>120||visualHeight<layoutHeight-120));
    root.dataset.virtualKeyboard=keyboardVisible?'open':'closed';
  };
  const schedule=()=>{
    if(queued) return;
    queued=true;
    requestAnimationFrame(update);
  };
  update();
  window.addEventListener('resize',schedule,{passive:true});
  window.addEventListener('orientationchange',schedule,{passive:true});
  window.visualViewport?.addEventListener('resize',schedule,{passive:true});
  window.visualViewport?.addEventListener('scroll',schedule,{passive:true});
  window.visualViewport?.addEventListener('resize',scheduleFlowContentInset,{passive:true});
  window.visualViewport?.addEventListener('scroll',scheduleFlowContentInset,{passive:true});
  window.addEventListener('ainour:dockgeometry',scheduleFlowContentInset,{passive:true});
  document.addEventListener('focusin',()=>{ schedule(); scheduleFlowContentInset(); },true);
  document.addEventListener('focusout',()=>{ schedule(); scheduleFlowContentInset(); },true);
}

/* ---------- local time ---------- */
function formatClock(date=new Date()){
  return `${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`;
}
function greetingFor(hour, locale='en'){
  if(locale==='fr') return hour<17?'Bonjour,':'Bonsoir,';
  return hour<12?'Good morning,':hour<17?'Good afternoon,':'Good evening,';
}
function renderLocalClock(){
  const now=new Date();
  const time=formatClock(now);
  ['tbTime','nowTime','ccTime'].forEach(id=>{ const el=$(id); if(el) el.textContent=time; });
  const greeting=$('greetingText');
  if(greeting) greeting.textContent=greetingFor(now.getHours(),document.documentElement.dataset.siteLocale||'en');
  const widget=document.querySelector('.now-widget');
  if(widget){
    const scene=$('nowScene')?$('nowScene').textContent:'';
    widget.setAttribute('aria-label',document.documentElement.dataset.siteLocale==='fr'
      ?`Heure locale ${time}, ${scene}`
      :`Local time ${time}, ${scene}`);
  }
}
document.addEventListener('site:locale-change',renderLocalClock);
function initLocalConditions(){
  renderLocalClock();
  setInterval(renderLocalClock,15000);
  document.addEventListener('visibilitychange',()=>{ if(!document.hidden) renderLocalClock(); });
}
const currentCards=()=>deck==='main'?MAIN_CARDS:PROJECT_CARDS;
const activeIndex=()=>deck==='main'?mainIndex:projectIndex;
function setActiveIndex(i){ if(deck==='main') mainIndex=i; else projectIndex=i; }
function activeCard(){ return currentCards()[activeIndex()]; }
function usesMobileDeckCarousel(){
  return mode==='home'&&usesCompactDeckLayout();
}
function deckCarouselIndexAtCenter(){
  const stage=$('cardStage');
  if(!stage||!usesMobileDeckCarousel()) return null;
  const stageCenter=stage.getBoundingClientRect().left+stage.clientWidth/2;
  const cards=[...stage.querySelectorAll(`.os-card[data-deck="${deck}"]`)];
  if(!cards.length) return null;
  let nearest=0;
  let distance=Infinity;
  cards.forEach(card=>{
    const rect=card.getBoundingClientRect();
    const delta=Math.abs(rect.left+rect.width/2-stageCenter);
    if(delta<distance){distance=delta;nearest=Number(card.dataset.deckIndex);}
  });
  return nearest;
}
function syncDeckCarouselIndex(){
  const index=deckCarouselIndexAtCenter();
  if(index===null||index===activeIndex()) return index;
  setActiveIndex(index);
  updateCards();
  setActiveNav(deckNavName());
  return index;
}
function alignDeckCardAtCenter(index){
  const stage=$('cardStage');
  const target=stage?.querySelector(`.os-card[data-deck="${deck}"][data-deck-index="${index}"]`);
  if(!stage||!target) return;
  const targetRect=target.getBoundingClientRect();
  const stageRect=stage.getBoundingClientRect();
  const left=stage.scrollLeft+targetRect.left+targetRect.width/2-
    (stageRect.left+stage.clientWidth/2);
  stage.style.scrollSnapType='none';
  void getComputedStyle(stage).scrollSnapType;
  stage.scrollLeft=left;
  stage.style.removeProperty('scroll-snap-type');
}
function finishDeckCarouselScroll(){
  if(deckCarouselResizeIndex!==null) return;
  if(deckCarouselScrollTimer) clearTimeout(deckCarouselScrollTimer);
  deckCarouselScrollTimer=0;
  const userScrolled=deckCarouselStartIndex!==null;
  const startIndex=deckCarouselStartIndex;
  const programmaticTarget=deckCarouselTargetIndex;
  deckCarouselTargetIndex=null;
  let index=syncDeckCarouselIndex();
  deckCarouselStartIndex=null;
  if(index===null) return;
  if(programmaticTarget!==null){
    setActiveIndex(programmaticTarget);
    updateCards();
    setActiveNav(deckNavName());
    alignDeckCardAtCenter(programmaticTarget);
    index=programmaticTarget;
  }
  if(userScrolled&&index!==startIndex)
    announce(t('deck.cardPosition',SITE_LOCALE,cardLabel(currentCards()[index]),index+1,currentCards().length));
  if(deck==='projects') schedulePrewarm(PROJECT_CARDS[index].id);
  if(userScrolled&&index!==startIndex) publishState();
}
function handleDeckCarouselScroll(){
  if(!usesMobileDeckCarousel()) return;
  if(deckCarouselResizeIndex!==null) return;
  if(deckCarouselTargetIndex===null&&deckCarouselStartIndex===null)
    deckCarouselStartIndex=activeIndex();
  if(deckCarouselTargetIndex===null) syncDeckCarouselIndex();
  if(deckCarouselScrollTimer) clearTimeout(deckCarouselScrollTimer);
  deckCarouselScrollTimer=setTimeout(finishDeckCarouselScroll,140);
}
function scrollDeckCardIntoView(index,behavior='smooth'){
  if(!usesMobileDeckCarousel()) return;
  const stage=$('cardStage');
  const target=stage?.querySelector(`.os-card[data-deck="${deck}"][data-deck-index="${index}"]`);
  if(!stage||!target) return;
  const stageRect=stage.getBoundingClientRect();
  const targetRect=target.getBoundingClientRect();
  const left=stage.scrollLeft+targetRect.left+targetRect.width/2-
    (stageRect.left+stage.clientWidth/2);
  deckCarouselTargetIndex=index;
  deckCarouselStartIndex=null;
  if(deckCarouselScrollTimer) clearTimeout(deckCarouselScrollTimer);
  deckCarouselScrollTimer=behavior==='smooth'
    ?setTimeout(finishDeckCarouselScroll,700)
    :setTimeout(finishDeckCarouselScroll,100);
  stage.scrollTo({left,behavior});
  if(behavior==='instant'){
    const correctedRect=target.getBoundingClientRect();
    const correction=stage.scrollLeft+correctedRect.left+correctedRect.width/2-
      (stageRect.left+stage.clientWidth/2);
    if(Math.abs(correction)>.5)
      stage.scrollTo({left:stage.scrollLeft+correction,behavior:'instant'});
  }
}
function resetDeckCarouselScroll(){
  if(deckCarouselScrollTimer) clearTimeout(deckCarouselScrollTimer);
  deckCarouselScrollTimer=0;
  deckCarouselTargetIndex=null;
  deckCarouselStartIndex=null;
  deckCarouselResizeIndex=null;
  const stage=$('cardStage');
  if(stage&&usesMobileDeckCarousel()){
    stage.style.scrollSnapType='none';
    void getComputedStyle(stage).scrollSnapType;
    stage.scrollTo({left:0,behavior:'instant'});
    stage.style.removeProperty('scroll-snap-type');
  }
}

function cardLabel(item){
  if(item.type==='journey') return t('card.journey',SITE_LOCALE);
  if(item.type==='profile') return 'Nour Chkair';
  if(item.type==='projects') return t('card.projects',SITE_LOCALE);
  return PROJECT_BY_ID[item.id].title;
}
function cardSub(item){
  if(item.type==='journey') return t('card.professional',SITE_LOCALE);
  if(item.type==='profile') return t('nav.about',SITE_LOCALE);
  if(item.type==='projects') return t('card.selectedWork',SITE_LOCALE);
  return PROJECT_BY_ID[item.id].category;
}
/* ---------- Alpine Dawn ---------- */
function buildMotes(){
  $('motes').innerHTML=Array.from({length:16},(_,i)=>{
    const left=(i*47+11)%100;
    const top=16+((i*31)%74);
    const dur=13+(i%6)*2.4;
    const delay=-((i*2.7)%18);
    const size=i%4===0?2.4:1.4;
    return `<i style="left:${left}%;top:${top}%;animation-delay:${delay}s;animation-duration:${dur}s;width:${size}px;height:${size}px"></i>`;
  }).join('');
}

/* ---------- cards ---------- */
function collageHTML(){
  return `<div class="card-art art-collage">
    ${PROJECTS.slice(0,5).map(p=>`<img src="${p.cover}" alt="" decoding="async">`).join('')}
    <div class="art-tint"></div>
  </div>`;
}
function artHTML(item){
  if(item.type==='journey'){
    return `<div class="card-art art-journey art-journey--card">
      <svg class="journey-card-path" viewBox="0 0 400 520" fill="none" aria-hidden="true">
        <path d="M52 434c74 0 74-72 136-112s74-16 118-86 26-76 42-106" stroke="currentColor" stroke-width="1.3" opacity=".8"/>
        <path d="M64 462c68-10 78-70 132-108s72-14 108-72" stroke="currentColor" stroke-width=".8" opacity=".3"/>
        <circle cx="52" cy="434" r="3.2" fill="currentColor"/>
        <circle cx="188" cy="322" r="3.2" fill="currentColor"/>
        <circle cx="306" cy="236" r="3.2" fill="currentColor"/>
        <circle cx="348" cy="130" r="3.2" fill="currentColor"/>
        <path d="m332 122 20-9-4 20" opacity=".8"/>
        <circle cx="200" cy="300" r="88" opacity=".1"/>
        <circle cx="200" cy="300" r="130" opacity=".05"/>
      </svg>
      <span class="journey-card-word" aria-hidden="true">${SITE_LOCALE==='fr'?'PARCOURS':'JOURNEY'}</span>
      <span class="journey-card-meta" aria-hidden="true">${PROFESSIONAL_CHAPTERS.length} ${SITE_LOCALE==='fr'?'étapes':'Chapters'} · 2026</span>
      <div class="art-wash"></div><div class="art-grid"></div><div class="art-tint"></div>
    </div>`;
  }
  if(item.type==='profile'){
    return `<div class="card-art art-profile"><img src="assets/portraits/nour-about-640.webp" srcset="assets/portraits/nour-about-640.webp 640w, assets/portraits/nour-about-1200.webp 1200w" sizes="(max-width: 700px) 100vw, 600px" width="640" height="854" alt="Nour Chkair" decoding="async"><div class="art-wash"></div><div class="art-tint"></div></div>`;
  }
  if(item.type==='projects') return collageHTML();
  const p=PROJECT_BY_ID[item.id];
  const productImageClass=({
    knowledge:'art-project--brain',
    acquisition:'art-project--crm',
    h2ops:'art-project--dispatch',
    communications:'art-project--aicc'
  })[p.id];
  const productImage=productImageClass?` art-project--product-image ${productImageClass}`:'';
  return `<div class="card-art art-project${productImage}"><img src="${p.cover}" alt="${escHTML(p.coverAlt||'')}" decoding="async"><div class="art-wash"></div><div class="art-grid"></div><div class="art-tint"></div></div>`;
}
function bodyHTML(item,{identityOnly=false}={}){
  if(item.type==='journey'){
    return `<div class="card-kicker">${t('card.professional',SITE_LOCALE)} / ${t('card.journey',SITE_LOCALE)}</div>
      <h2>${t('card.journey',SITE_LOCALE)}.</h2>
      <p class="card-desc">${t('card.journeyDesc',SITE_LOCALE)}</p>
      <div class="card-actions"><button class="cta" data-journey>${t('card.exploreJourney',SITE_LOCALE)} <span aria-hidden="true">↗</span></button></div>`;
  }
  if(item.type==='profile'){
    return `<h2 id="greetingText">${greetingFor(new Date().getHours(),SITE_LOCALE)}</h2>
        <p class="card-position">${t('card.profileIntro',SITE_LOCALE)}</p>
        <div class="card-actions profile-actions">
          <button class="cta profile-action" data-open-about>${t('card.exploreAbout',SITE_LOCALE)} <span aria-hidden="true">↗</span></button>
          <button class="cta profile-action" data-open-journey>${t('card.exploreMyJourney',SITE_LOCALE)} <span aria-hidden="true">↗</span></button>
        </div>`;
  }
  if(item.type==='projects'){
    return `<h2>${escHTML(SELECTED_WORK_TITLE_COPY)}</h2>
      <p class="card-desc">${escHTML(SELECTED_WORK_DESCRIPTION_COPY)}</p>
      <div class="card-actions"><button class="cta" data-open-deck>${t('card.openProjectDeck',SITE_LOCALE)} <span aria-hidden="true">→</span></button></div>`;
  }
  const p=PROJECT_BY_ID[item.id];
  if(identityOnly) return '';
  return `<h2>${escHTML(p.title)}</h2>
    ${p.subtitle?`<p class="card-subtitle">${escHTML(p.subtitle)}</p>`:''}
    <p class="card-desc">${escHTML(p.description)}</p>
    <div class="card-bottom-row">
      <div class="card-actions"><button class="cta card-cta" data-open="${p.id}">${t('card.openProject',SITE_LOCALE)} <span aria-hidden="true">↗</span></button></div>
    </div>`;
}
function cardHTML(item,i,deckName,{identityOnly=false}={}){
  const identityClass=identityOnly?' project-identity-card':'';
  const headingRole=identityOnly?' role="heading" aria-level="2"':'';
  return `<div class="os-card${identityClass}" data-type="${item.type}" data-deck="${deckName}" data-deck-index="${i}" data-card="${deckName}-${i}" tabindex="0">
    ${artHTML(item)}
    <div class="card-caption"><b${headingRole}>${cardLabel(item)}</b><span>${cardSub(item)}</span></div>
    <div class="card-body">${bodyHTML(item,{identityOnly})}</div>
  </div>`;
}
let cardEls=[];
let cardTransitionAnimations=[];
let cardTransitionElements=[];
let cardTransitionSequence=0;

function cancelCardTransition(){
  cardTransitionSequence++;
  cardTransitionAnimations.forEach(animation=>animation.cancel());
  cardTransitionAnimations=[];
  cardTransitionElements.forEach(el=>el.classList.remove('card-slide-visible','card-slide-in','card-slide-out'));
  cardTransitionElements=[];
}

function animateCardTransition(fromIndex,toIndex,direction){
  if(!usesCompactDeckLayout()||matchMedia('(prefers-reduced-motion: reduce)').matches||fromIndex===toIndex) return;
  const outgoing=cardEls.find(el=>el.dataset.deck===deck&&+el.dataset.deckIndex===fromIndex);
  const incoming=cardEls.find(el=>el.dataset.deck===deck&&+el.dataset.deckIndex===toIndex);
  if(!outgoing||!incoming||typeof outgoing.animate!=='function') return;

  const sign=direction>0?1:-1;
  const center='translate(-50%, 0) scale(1)';
  const outgoingOffset=`translate(calc(-50% + ${-sign*100}vw), 0) scale(1)`;
  const incomingOffset=`translate(calc(-50% + ${sign*100}vw), 0) scale(1)`;
  const timing={duration:460,easing:'cubic-bezier(.22,.72,.26,1)',fill:'both'};
  const sequence=++cardTransitionSequence;
  cardTransitionElements=[outgoing,incoming];
  outgoing.classList.add('card-slide-visible','card-slide-out');
  incoming.classList.add('card-slide-visible','card-slide-in');
  cardTransitionAnimations=[
    outgoing.animate([{transform:center},{transform:outgoingOffset}],timing),
    incoming.animate([{transform:incomingOffset},{transform:center}],timing)
  ];
  Promise.allSettled(cardTransitionAnimations.map(animation=>animation.finished)).then(()=>{
    if(sequence!==cardTransitionSequence) return;
    cardTransitionAnimations.forEach(animation=>animation.cancel());
    cardTransitionAnimations=[];
    cardTransitionElements.forEach(el=>el.classList.remove('card-slide-visible','card-slide-in','card-slide-out'));
    cardTransitionElements=[];
  });
}

function buildCards(){
  $('cardStage').innerHTML=
    MAIN_CARDS.map((c,i)=>cardHTML(c,i,'main')).join('')+
    PROJECT_CARDS.map((c,i)=>cardHTML(c,i,'projects')).join('');
  cardEls=[...document.querySelectorAll('.os-card')];
  const stage=$('cardStage');
  stage.addEventListener('scroll',handleDeckCarouselScroll,{passive:true});
  stage.addEventListener('scrollend',finishDeckCarouselScroll,{passive:true});
  stage.addEventListener('pointerdown',()=>{
    if(!usesMobileDeckCarousel()||deckCarouselTargetIndex===null) return;
    deckCarouselTargetIndex=null;
    deckCarouselStartIndex=activeIndex();
    if(deckCarouselScrollTimer) clearTimeout(deckCarouselScrollTimer);
    deckCarouselScrollTimer=0;
  },{passive:true});
  cardEls.forEach(el=>{
    const elDeck=el.dataset.deck;
    const idx=+el.dataset.deckIndex;
    const item=(elDeck==='main'?MAIN_CARDS:PROJECT_CARDS)[idx];
    el.addEventListener('click',e=>{
      if(e.target.closest('button,a,details')) return;
      if(elDeck!==deck) return;
      if(idx===activeIndex()){
        if(item.type==='profile'){ openAbout(el); return; }
        if(item.type==='journey'){ goProfessional(); return; }
        if(item.type==='projects'){ openProjectDeck(); return; }
        if(item.type==='project'){ openProject(item.id); return; }
      } else goCard(idx);
    });
    el.addEventListener('keydown',e=>{
      if(e.target!==el||e.target.closest('details')) return;
      if(elDeck!==deck) return;
      if(idx===activeIndex()){
        if((item.type==='profile'||item.type==='journey')&&(e.key==='Enter'||e.key===' ')){
          e.preventDefault();
          if(item.type==='profile') openAbout(el); else goProfessional();
        }
        return;
      }
      if(e.key==='Enter'||e.key===' '){
        e.preventDefault();
        goCard(idx);
      }
    });
  });
  $('cardStage').addEventListener('click',e=>{
    if(suppressClick){ e.preventDefault(); e.stopPropagation(); suppressClick=false; return; }
    if(e.target.closest('[data-open-about]')){ e.stopPropagation(); goMe(); return; }
    if(e.target.closest('[data-open-journey]')){ e.stopPropagation(); goProfessional(); return; }
    const open=e.target.closest('[data-open]');
    if(open){ e.stopPropagation(); openProject(open.dataset.open); return; }
    if(e.target.closest('[data-open-deck]')){ e.stopPropagation(); openProjectDeck(); return; }
    if(e.target.closest('[data-journey]')){ e.stopPropagation(); goProfessional(); return; }
    if(e.target.closest('[data-contact]')){ e.stopPropagation(); setMode('contact'); }
  },true);
}
function offsetFor(i,active,n){
  let d=i-active;
  if(d>n/2) d-=n;
  if(d<-n/2) d+=n;
  return d;
}
function updateCards(){
  const cards=currentCards();
  const ai=activeIndex();
  const compactSingleCard=usesCompactDeckLayout()&&mode==='home'&&!usesMobileDeckCarousel();
  cardEls.forEach(el=>{
    const elDeck=el.dataset.deck;
    if(elDeck!==deck){
      el.classList.remove('pos-0','pos-1','pos--1','pos-2','pos--2','pos-hidden','is-active');
      el.classList.add('pos-hidden');
      el.inert=true;
      el.setAttribute('aria-hidden','true');
      el.tabIndex=-1;
      const b=el.querySelector('.card-body'); if(b) b.inert=true;
      return;
    }
    const idx=+el.dataset.deckIndex;
    const d=offsetFor(idx,ai,cards.length);
    const isActive=d===0;
    const pos=compactSingleCard
      ?(isActive?'pos-0':'pos-hidden')
      :d===0?'pos-0':d===1?'pos-1':d===-1?'pos--1':d===2?'pos-2':d===-2?'pos--2':'pos-hidden';
    el.classList.remove('pos-0','pos-1','pos--1','pos-2','pos--2','pos-hidden');
    el.classList.add(pos);
    const hidden=pos==='pos-hidden';
    el.inert=hidden;
    el.setAttribute('aria-hidden',hidden?'true':'false');
    if(isActive) el.setAttribute('role','article');
    else el.setAttribute('role','button');
    el.removeAttribute('aria-label');
    el.tabIndex=hidden||isActive?-1:0;
    el.classList.toggle('is-active',isActive);
    const body=el.querySelector('.card-body');
    if(body){ body.inert=hidden; if(!hidden) body.scrollTop=0; }
  });
  updateDots();
}
function goCard(i,announceIt=true,direction=0){
  const n=currentCards().length;
  const fromIndex=activeIndex();
  const next=((i%n)+n)%n;
  const swipeDeck=usesMobileDeckCarousel();
  if(fromIndex!==next) cancelCardTransition();
  setActiveIndex(next);
  updateCards();
  if(fromIndex!==next){
    const delta=(next-fromIndex+n)%n;
    if(swipeDeck)
      scrollDeckCardIntoView(next,matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth');
    else animateCardTransition(fromIndex,next,direction||(delta<=n/2?1:-1));
  }
  if(document.body.classList.contains('ready')) setActiveNav(deckNavName());
  if(announceIt&&document.body.classList.contains('ready')){
    announce(t('deck.cardPosition',SITE_LOCALE,cardLabel(activeCard()),activeIndex()+1,n));
  }
  if(deck==='projects') schedulePrewarm(PROJECT_CARDS[activeIndex()].id);
  if(fromIndex!==next) publishState();
}
function navCard(dir){
  if(mode!=='home') setMode('home');
  goCard(activeIndex()+dir,true,dir);
}
function renderDots(){
  const cards=currentCards();
  $('cardDots').innerHTML=cards.map((card,index)=>{
    const label=cardLabel(card);
    return `<button class="card-dot" data-dot-index="${index}" aria-label="${escHTML(label)}" aria-current="${index===activeIndex()}"><span>${escHTML(label)}</span></button>`;
  }).join('');
  $('cardDots').querySelectorAll('[data-dot-index]').forEach(el=>{
    el.addEventListener('click',()=>goCard(+el.dataset.dotIndex));
  });
}
function updateDots(){
  $('cardDots').querySelectorAll('[data-dot-index]').forEach(el=>
    el.setAttribute('aria-current',+el.dataset.dotIndex===activeIndex()?'true':'false')
  );
}
function updateDeckChrome(){
  document.body.dataset.deck=deck;
}
function applyTooltips(root=document){
  if(!root) return;
  const selector=[
    '.card-kicker','.card-body .welcome','.card-body p','.card-tags span','.card-foot',
    '.card-caption b','.card-caption span'
  ].join(',');
  root.querySelectorAll(selector).forEach(el=>{
    const text=(el.innerText||el.textContent||'').replace(/\s+/g,' ').trim();
    if(text) el.title=text;
  });
}
const navButtons=[...document.querySelectorAll('[data-nav]')];
function setActiveNav(name){
  navButtons.forEach(btn=>{
    const active=btn.dataset.nav===name;
    btn.classList.toggle('is-active',active);
    if(active) btn.setAttribute('aria-current','page'); else btn.removeAttribute('aria-current');
  });
}
function deckNavName(){
  return deck==='projects'?'projects':'home';
}
function resetToHomeChrome(){
  if($('aboutView').classList.contains('open')) closeAbout({restoreFocus:false,immediate:true,keepRoute:true});
  if($('project').classList.contains('open')) closeProject({restoreFocus:false,silent:true,immediate:true,keepRoute:true});
  if(quickViewOpen) closeQuickView({restoreFocus:false});
  if(mode!=='home'){ mode='home'; document.body.dataset.mode='home'; }
}
function openQuickView(kind='professional',opts={}){
  const isCaseStudy=kind==='caseStudy';
  const target=isCaseStudy?'/case-study/nour-os-nupa':'/professional-overview';
  const overlay=$('visitorBrief');
  if(!overlay) return;
  resetToHomeChrome();
  openMainDeck();
  quickViewKind=isCaseStudy?'caseStudy':'professional';
  quickViewReturnFocus=opts.restoreFocus===false?null:document.activeElement;
  $('visitorBriefKind').textContent=SITE_LOCALE==='fr'
    ? (isCaseStudy?'Étude de cas':'Aperçu professionnel')
    : (isCaseStudy?'Case study':'Professional Quick View');
  $('visitorBriefContent').innerHTML=isCaseStudy
    ? renderNupaCaseStudy(SITE_LOCALE)
    : renderProfessionalQuickView(SITE_LOCALE);
  quickViewOpen=true;
  overlay.inert=false;
  overlay.setAttribute('aria-hidden','false');
  overlay.classList.add('open');
  document.body.classList.add('visitor-brief-open');
  setActiveNav('quick-view');
  syncA11y();
  if(opts.syncRoute!==false&&hashPath()!==target) syncHash(target);
  requestAnimationFrame(()=>requestAnimationFrame(focusQuickViewHeading));
  setTimeout(focusQuickViewHeading,180);
  setTimeout(focusQuickViewHeading,600);
  publishState();
}
function closeQuickView({restoreFocus=true}={}){
  const overlay=$('visitorBrief');
  if(!quickViewOpen||!overlay) return;
  quickViewOpen=false;
  overlay.inert=true;
  overlay.setAttribute('aria-hidden','true');
  overlay.classList.remove('open');
  document.body.classList.remove('visitor-brief-open');
  syncA11y();
  const target=quickViewReturnFocus;
  quickViewReturnFocus=null;
  if(restoreFocus&&target?.isConnected&&!target.closest('[inert]')){
    setTimeout(()=>target.focus?.({preventScroll:true}),30);
  }
}
function focusQuickViewHeading(){
  const overlay=$('visitorBrief');
  if(!quickViewOpen||!overlay||overlay.inert||overlay.contains(document.activeElement)) return;
  overlay.querySelector('#visitorBriefTitle')?.focus({preventScroll:true});
}
function goQuickView(kind='professional'){
  openQuickView(kind);
}
function goHome(){
  const quickViewReturn=quickViewOpen?quickViewReturnFocus:null;
  resetToHomeChrome();
  openMainDeck();
  setActiveNav('home');
  syncHash('/home');
  const focusTarget=quickViewReturn?.isConnected&&!quickViewReturn.closest('[inert]')
    ?quickViewReturn:$('mainContent');
  setTimeout(()=>focusTarget?.focus?.({preventScroll:true}),30);
}
function goProjects(){
  const retain=currentProjectId;
  resetToHomeChrome();
  openProjectDeck(retain||undefined);
  setActiveNav('projects');
}

/* ---------- about me workspace ---------- */
let mePanelView='intro';

function meParagraphs(paragraphs){
  return paragraphs.map(text=>`<p>${escHTML(text)}</p>`).join('');
}
function meViewBarHTML(count){
  return `<div class="me-view-bar">
    <button class="me-back" type="button" data-me-back aria-label="${t('about.backIntro',SITE_LOCALE)}">
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.5 4.5 7 10l5.5 5.5"/></svg><span>${t('about.me',SITE_LOCALE)}</span>
    </button>
    <span class="me-view-count">${escHTML(count)}</span>
  </div>`;
}
function meIntroHTML(){
  return `<article class="pw-window me-panel me-panel--intro" data-me-view="intro" aria-labelledby="meIntroTitle">
    <figure class="me-intro-portrait">
      <img src="assets/portraits/nour-about-640.webp"
        srcset="assets/portraits/nour-about-640.webp 640w, assets/portraits/nour-about-1200.webp 1200w"
        sizes="(max-width: 700px) 100vw, 600px" width="640" height="854"
        alt="${SITE_LOCALE==='fr'?'Portrait de Nour Chkair':'Portrait of Nour Chkair'}" loading="lazy" decoding="async">
    </figure>
    <header class="me-intro-head">
      <span class="me-eyebrow">${t('about.me',SITE_LOCALE)}</span>
      <h1 id="meIntroTitle" tabindex="-1">${t('about.greeting',SITE_LOCALE)}</h1>
      <p class="me-subtitle">${escHTML(PROFILE_POSITIONING_COPY)}</p>
      <p class="me-proof">${escHTML(PROFILE_PROOF_COPY)}</p>
    </header>
    <div class="me-intro-copy">${meParagraphs(ABOUT_ME_INTRO_COPY)}</div>
    <div class="me-intro-next">
      <button class="me-brain-cta" type="button" data-me-brain aria-controls="aboutMeContent">
        <span>${t('about.brain',SITE_LOCALE)}</span><span class="me-brain-cta-mark" aria-hidden="true">↗</span>
      </button>
    </div>
  </article>`;
}
function meBrainHTML(){
  return `<section class="me-view me-view--brain" data-me-view="brain" aria-label="${t('about.brain',SITE_LOCALE)}">
    ${meViewBarHTML(t('about.brain',SITE_LOCALE))}
    <div class="me-brain">
      <article class="pw-window me-panel me-brain-panel" aria-labelledby="meThinkTitle">
        <span class="me-kicker">${t('about.mindset',SITE_LOCALE)}</span>
        <h2 id="meThinkTitle" tabindex="-1">${t('about.think',SITE_LOCALE)}</h2>
        ${meParagraphs(ABOUT_ME_THINK_COPY)}
      </article>
      <article class="pw-window me-panel me-brain-panel" aria-labelledby="meWorkTitle">
        <span class="me-kicker">${t('about.approach',SITE_LOCALE)}</span>
        <h2 id="meWorkTitle" tabindex="-1">${t('about.work',SITE_LOCALE)}</h2>
        ${meParagraphs(ABOUT_ME_WORK_COPY)}
      </article>
      <article class="pw-window me-panel me-panel--direction" aria-labelledby="meDirectionTitle">
        <div class="me-direction-copy">
          <span class="me-kicker">${t('about.direction',SITE_LOCALE)}</span>
          <h2 id="meDirectionTitle" tabindex="-1">${t('about.drive',SITE_LOCALE)}</h2>
          ${meParagraphs(ABOUT_ME_DIRECTION_COPY)}
        </div>
        <div class="me-direction-art" aria-hidden="true">
          <svg viewBox="0 0 180 200" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round">
            <path d="M22 176c44 0 66-24 92-44s40-16 50-44 3-44 3-44" opacity=".75"/>
            <path d="M30 190c42-8 58-28 84-46s40-14 48-38" opacity=".28"/>
            <circle cx="22" cy="176" r="2.6" fill="currentColor" stroke="none"/>
            <circle cx="114" cy="132" r="2.6" fill="currentColor" stroke="none"/>
            <circle cx="167" cy="44" r="2.6" fill="currentColor" stroke="none"/>
            <path d="m155 39 15-8-2 17" opacity=".8"/>
            <circle cx="112" cy="92" r="34" opacity=".14"/>
            <circle cx="112" cy="92" r="56" opacity=".08"/>
          </svg>
        </div>
      </article>
    </div>
  </section>`;
}
function renderAboutMePanel(view,opts={}){
  const host=$('aboutMeContent');
  if(!host) return;
  const next=view==='brain'?'brain':'intro';
  mePanelView=next;
  host.innerHTML=next==='brain'?meBrainHTML():meIntroHTML();
  host.dataset.view=next;
  host.scrollTop=0;
  const panel=host.closest('.about-me-panel');
  if(panel) panel.dataset.meView=next;
  if(opts.animate!==false&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    const viewEl=host.querySelector('[data-me-view]');
    if(viewEl&&viewEl.animate) viewEl.animate([
      {opacity:0,transform:'translateY(9px)'},
      {opacity:1,transform:'none'}
    ],{duration:300,easing:'cubic-bezier(.2,.8,.2,1)'});
  }
}
function setMeBrainMode(active){
  const ov=$('aboutView');
  if(!ov) return;
  ov.classList.toggle('me-brain-open',!!active);
}
function setAboutMeView(view,opts={}){
  const next=view==='brain'?'brain':'intro';
  if(next==='intro') setMeBrainMode(false);
  renderAboutMePanel(next,{animate:opts.animate!==false});
  if(next==='brain') setMeBrainMode(true);
  const host=$('aboutMeContent');
  if(!host) return;
  if(opts.focus==='view'&&next==='brain'){
    host.querySelector('.me-view h2')?.focus({preventScroll:true});
  }else if(opts.focus==='brainButton'&&next==='intro'){
    host.querySelector('[data-me-brain]')?.focus({preventScroll:true});
  }else if(opts.focus==='intro'&&next==='intro'){
    host.querySelector('#meIntroTitle')?.focus({preventScroll:true});
  }
  publishState();
}
function resetAboutMeWorkspace(){
  setMeBrainMode(false);
  renderAboutMePanel('intro',{animate:false});
  const host=$('aboutMeContent');
  if(host) host.scrollTop=0;
}
function bindAboutMeWorkspace(){
  const host=$('aboutMeContent');
  if(!host) return;
  host.addEventListener('click',e=>{
    const brain=e.target.closest('[data-me-brain]');
    if(brain){ setAboutMeView('brain',{focus:'view'}); syncHash('/me/brain'); return; }
    const back=e.target.closest('[data-me-back]');
    if(back){ setAboutMeView('intro',{focus:'brainButton'}); syncHash('/me'); }
  });
}

let professionalChapterId=null;
function professionalChapterHTML(chapter){
  const total=PROFESSIONAL_CHAPTERS.length;
  const roles=chapter.roles&&chapter.roles.length
    ? `<div class="pro-role-strip" role="group" aria-label="${t('about.rolesDates',SITE_LOCALE)}">
        ${chapter.roles.map(role=>`<div class="pro-role">
          <span class="pro-role-org">${escHTML(role.org)}</span>
          <span class="pro-role-title">${escHTML(role.role)}</span>
          <span class="pro-role-date">${escHTML(role.period)}</span>
        </div>`).join('')}
      </div>`
    : '';
  const milestoneTitle=chapter.milestonesTitle||t('about.milestones',SITE_LOCALE);
  const milestones=chapter.milestones&&chapter.milestones.length
    ? `<div class="pro-milestone-block" role="group" aria-label="${escHTML(milestoneTitle)}">
        <span class="pro-milestone-kicker">${escHTML(milestoneTitle)}</span>
        <div class="pro-milestones">
          ${chapter.milestones.map((item,i)=>{
            const primary=i===0;
            const wide=String(item.value).length>8||!/\d/.test(String(item.value));
            return `<div class="pro-milestone${primary?' is-primary':''}"><b class="${wide?'is-wide':''}">${escHTML(item.value)}</b><span>${escHTML(item.label)}</span></div>`;
          }).join('')}
        </div>
      </div>`
    : '';
  const detailList=chapter.details&&chapter.details.length
    ? `<ul class="pro-aside-list">${chapter.details.map(item=>`<li>${escHTML(item)}</li>`).join('')}</ul>`
    : '';
  const glanceTitle=SITE_LOCALE==='fr'?'En bref':'At a glance';
  const detailSubhead=chapter.detailsTitle&&chapter.detailsTitle!==glanceTitle
    ? `<span class="pro-aside-subhead">${escHTML(chapter.detailsTitle)}</span>`
    : '';
  const focusList=chapter.interests&&chapter.interests.length
    ? `<span class="pro-aside-subhead">${escHTML(chapter.interestsTitle||t('about.focusAreas',SITE_LOCALE))}</span><ul class="pro-aside-list">${chapter.interests.map(item=>`<li>${escHTML(item)}</li>`).join('')}</ul>`
    : '';
  const ambitionList=chapter.ambitions&&chapter.ambitions.length
    ? `<span class="pro-aside-subhead">${escHTML(chapter.ambitionsTitle||t('about.ambitions',SITE_LOCALE))}</span><ul class="pro-aside-list">${chapter.ambitions.map(item=>`<li>${escHTML(item)}</li>`).join('')}</ul>`
    : '';
  const atAGlance=(detailList||focusList||ambitionList)
    ? `<section class="pro-aside-block pro-aside-block--glance">
        <span class="pro-side-label">${t('about.glance',SITE_LOCALE)}</span>
        ${detailSubhead}${detailList}${focusList}${ambitionList}
      </section>`
    : '';
  const caps=chapter.capabilities&&chapter.capabilities.length
    ? `<section class="pro-aside-block">
        <span class="pro-side-label">${escHTML(chapter.capabilitiesLabel||t('about.capabilities',SITE_LOCALE))}</span>
        <div class="pro-chips">${chapter.capabilities.map(item=>`<span>${escHTML(item)}</span>`).join('')}</div>
      </section>`
    : '';
  const direction=chapter.direction
    ? `<div class="pro-direction"><span>${t('about.directionNext',SITE_LOCALE)}</span><p>${escHTML(chapter.direction)}</p></div>`
    : '';
  return `<div class="journey-panel-grid">
    <section class="pw-window journey-panel journey-panel--main" aria-labelledby="proChapterTitle">
      <div class="journey-panel-scroll">
        <div class="pro-chapter-head">
          <span class="pro-chapter-kicker">${chapter.num} / ${String(total).padStart(2,'0')} · ${escHTML(chapter.label)} · ${escHTML(chapter.period)}</span>
          <h2 id="proChapterTitle">${escHTML(chapter.title)}</h2>
        </div>
        ${roles}
        ${milestones}
        <div class="pro-narrative">${chapter.paragraphs.map(p=>`<p>${escHTML(p)}</p>`).join('')}</div>
      </div>
    </section>
    <section class="pw-window journey-panel journey-panel--side" aria-label="${t('about.chapterSummary',SITE_LOCALE)}">
      <div class="journey-panel-scroll">
        ${atAGlance}
        ${caps}
        ${direction}
      </div>
    </section>
  </div>`;
}
function selectProfessionalChapter(id,opts={}){
  const float=$('aboutJourneyFloat'), body=$('aboutDetailBody');
  const timeline=float?.querySelector('.pro-timeline');
  const host=body?.querySelector('#proChapter');
  if(!timeline||!host) return;
  const index=PROFESSIONAL_CHAPTERS.findIndex(chapter=>chapter.id===id);
  if(index<0) return;
  const chapter=PROFESSIONAL_CHAPTERS[index];
  const total=PROFESSIONAL_CHAPTERS.length;
  const prev=PROFESSIONAL_CHAPTERS[index-1], next=PROFESSIONAL_CHAPTERS[index+1];
  professionalChapterId=chapter.id;
  const buttons=[...timeline.querySelectorAll('[data-pro-chapter]')];
  buttons.forEach(btn=>{
    const on=btn.dataset.proChapter===chapter.id;
    btn.classList.toggle('is-active',on);
    btn.setAttribute('aria-selected',String(on));
    btn.tabIndex=on?0:-1;
    if(on&&opts.focus) btn.focus({preventScroll:true});
  });
  timeline.style.setProperty('--pro-progress',`${(index/(PROFESSIONAL_CHAPTERS.length-1))*100}%`);
  host.setAttribute('aria-labelledby',`proTab-${chapter.id}`);
  host.innerHTML=professionalChapterHTML(chapter);
  body.scrollTop=0;
  const prevBtn=$('proTimelinePrev'), nextBtn=$('proTimelineNext'), count=$('proTimelineCount');
  if(prevBtn){
    prevBtn.disabled=!prev;
    prevBtn.dataset.proPrev=prev?prev.id:'';
    prevBtn.setAttribute('aria-label',prev?`${t('about.prev',SITE_LOCALE)} : ${prev.title}`:t('about.prevNoChapter',SITE_LOCALE));
  }
  if(nextBtn){
    nextBtn.disabled=!next;
    nextBtn.dataset.proNext=next?next.id:'';
    nextBtn.setAttribute('aria-label',next?`${t('about.next',SITE_LOCALE)} : ${next.title}`:t('about.nextNoChapter',SITE_LOCALE));
  }
  if(count) count.textContent=`${chapter.num} / ${String(total).padStart(2,'0')}`;
  if(opts.animate!==false&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    host.animate([{opacity:.25,transform:'translateY(7px)'},{opacity:1,transform:'none'}],{duration:260,easing:PROJECT_OPEN_EASE});
  }
  if(opts.syncRoute) syncHash(`/journey/${chapter.id}`);
  publishState();
  if(opts.announce!==false) announce(`${chapter.num} ${chapter.title}`);
  if(opts.focusChapter) setTimeout(()=>{
    if(professionalChapterId!==chapter.id) return;
    host.focus({preventScroll:true});
  },opts.animate===false?0:60);
}
function renderProfessionalView(body){
  const float=$('aboutJourneyFloat');
  if(!float) return;
  const steps=PROFESSIONAL_CHAPTERS.map((chapter,i)=>`<button class="pro-step" type="button" role="tab" id="proTab-${chapter.id}" data-pro-chapter="${chapter.id}" aria-selected="${i===0?'true':'false'}" aria-controls="proChapter" tabindex="${i===0?'0':'-1'}"><span class="pro-step-dot" aria-hidden="true"></span><span class="pro-step-num">${chapter.num}</span><span class="pro-step-label">${escHTML(chapter.label)}</span><span class="pro-step-period">${escHTML(chapter.period)}</span></button>`).join('');
  float.innerHTML=`<header class="pro-float-head" role="group">
      <span class="pro-eyebrow">${t('about.journey',SITE_LOCALE)} / ${t('about.professional',SITE_LOCALE)}</span>
      <h1>${t('about.journey',SITE_LOCALE)}</h1>
      <p class="pro-tagline">${escHTML(PROFESSIONAL_TAGLINE)}</p>
      <p class="pro-note">${escHTML(PROFESSIONAL_NOTE)}</p>
    </header>
    <div class="pro-timeline-panel">
      <div class="pro-timeline-top">
         <span class="pro-timeline-kicker">${t('about.journey',SITE_LOCALE)} / ${t('about.chapters',SITE_LOCALE)}</span>
        <div class="pro-timeline-nav">
           <button class="pro-timeline-btn" type="button" id="proTimelinePrev" disabled><span aria-hidden="true">←</span> ${t('about.prev',SITE_LOCALE)}</button>
          <span class="pro-timeline-count" id="proTimelineCount">01 / 06</span>
           <button class="pro-timeline-btn" type="button" id="proTimelineNext"><span>${t('about.next',SITE_LOCALE)}</span> <span aria-hidden="true">→</span></button>
        </div>
      </div>
       <div class="pro-timeline pro-timeline--float" id="proTimeline" role="tablist" aria-label="${t('about.chapters',SITE_LOCALE)}" style="--pro-progress:0%">
        <div class="pro-timeline-rail" aria-hidden="true"><span class="pro-timeline-track"><span class="pro-timeline-fill"></span></span></div>
        ${steps}
      </div>
    </div>`;
  float.setAttribute('aria-hidden','false');
  body.innerHTML=`<div class="professional-view professional-view--merged pro-journey-body">
    <section class="pro-chapter" id="proChapter" role="tabpanel" tabindex="0"></section>
  </div>`;
  const timeline=float.querySelector('.pro-timeline');
  timeline.addEventListener('click',e=>{
    const btn=e.target.closest('[data-pro-chapter]');
    if(btn) selectProfessionalChapter(btn.dataset.proChapter,{animate:true,syncRoute:true});
  });
  timeline.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key)) return;
    const buttons=[...timeline.querySelectorAll('[data-pro-chapter]')];
    const current=buttons.indexOf(document.activeElement);
    if(current<0) return;
    e.preventDefault();
    let next=current;
    if(e.key==='ArrowLeft'||e.key==='ArrowUp') next=(current-1+buttons.length)%buttons.length;
    if(e.key==='ArrowRight'||e.key==='ArrowDown') next=(current+1)%buttons.length;
    if(e.key==='Home') next=0;
    if(e.key==='End') next=buttons.length-1;
    selectProfessionalChapter(buttons[next].dataset.proChapter,{animate:true,focus:true,syncRoute:true});
  });
  float.querySelector('.pro-timeline-nav')?.addEventListener('click',e=>{
    const btn=e.target.closest('[data-pro-prev],[data-pro-next]');
    if(!btn) return;
    const id=btn.dataset.proPrev||btn.dataset.proNext;
    if(id) selectProfessionalChapter(id,{animate:true,focusChapter:true,syncRoute:true});
  });
  selectProfessionalChapter(PROFESSIONAL_CHAPTERS[0].id,{animate:false,announce:false});
}

/* ---------- about overlay (Me workspace + My Journey) ---------- */
let aboutOpen=false, aboutClosing=false, aboutStackAnim=null;
let aboutRestoreTimer=null, aboutPanelFlight=null, aboutSourceCard=null;
const ABOUT_FLIGHT_MS=460;
const ABOUT_PANEL_OPEN_MS=420;
const ABOUT_PANEL_CLOSE_MS=420;
function escHTML(value){
  return String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
function canAnimateAbout(){
  return window.innerWidth>900&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
}
function aboutLiveProfileCard(){
  return document.querySelector('#cardStage .os-card.pos-0[data-deck="main"][data-type="profile"]');
}
function aboutScrubId(root){
  root.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
}
function aboutMakeCardClone(live){
  const clone=live.cloneNode(true);
  aboutScrubId(clone);
  clone.querySelectorAll('button,a,[tabindex]').forEach(el=>{ el.tabIndex=-1; });
  clone.querySelectorAll('button,a').forEach(el=>{ el.style.pointerEvents='none'; });
  clone.removeAttribute('data-card'); clone.removeAttribute('data-deck-index'); clone.removeAttribute('role');
  clone.classList.remove('pos-1','pos--1','pos-2','pos--2','pos-hidden');
  clone.classList.add('pos-0','is-active');
  clone.setAttribute('tabindex','-1');
  clone.setAttribute('aria-label','Nour Chkair about card');
  clone.querySelectorAll('.card-actions').forEach(el=>el.setAttribute('aria-hidden','true'));
  return clone;
}
function buildAboutCard(sourceEl){
  const live=sourceEl||aboutLiveProfileCard();
  const frame=$('aboutHero');
  if(!live||!frame) return null;
  frame.replaceChildren(aboutMakeCardClone(live));
  return {live,frame};
}
function sizeAboutCard(){
  const frame=$('aboutHero');
  if(!frame) return;
  const card=frame.querySelector('.os-card');
  const slot=$('aboutLeftSlot');
  if(!card||!slot) return;
  const slotW=slot.clientWidth||frame.clientWidth;
  if(!slotW) return;
  const cs=getComputedStyle(card);
  const dw=parseFloat(cs.width)||388.8;
  const dh=parseFloat(cs.height)||540;
  const w=Math.min(slotW,dw);
  const stage=$('aboutStage');
  const stageH=stage?stage.clientHeight:0;
  const heightScale=stageH>24?Math.min(1,(stageH-24)/dh):1;
  const scale=Math.min(w/dw,heightScale);
  frame.style.width=`${w.toFixed(2)}px`;
  frame.style.height=`${(dh*scale).toFixed(2)}px`;
  frame.style.setProperty('--about-card-scale',String(scale));
  card.style.width=`${dw.toFixed(2)}px`;
  card.style.height=`${dh.toFixed(2)}px`;
  card.style.transform=`scale(${scale.toFixed(5)})`;
}
function resetAboutCardStyles(){
  const slot=$('aboutLeftSlot'), inner=$('aboutLeftInner');
  if(slot){ slot.getAnimations().forEach(a=>a.cancel()); slot.style.transform=''; slot.style.transformOrigin=''; }
  if(inner){ inner.getAnimations().forEach(a=>a.cancel()); inner.style.transform=''; }
}
function setAboutReading(active){
  const ov=$('aboutView');
  if(ov) ov.classList.toggle('reading',!!active);
}
function renderAboutDetail(){
  const body=$('aboutDetailBody');
  if(!body) return;
  body.scrollTop=0;
  body.dataset.section='professional';
  renderProfessionalView(body);
}
function clearAboutRestoreTimer(){
  if(aboutRestoreTimer){ clearTimeout(aboutRestoreTimer); aboutRestoreTimer=null; }
}
function cancelAboutPanelFlight(){
  if(aboutPanelFlight){
    try{ aboutPanelFlight.cancel(); }catch(e){}
    aboutPanelFlight=null;
  }
}
function removeAboutLeftGhost(){
  document.querySelectorAll('.about-left-ghost').forEach(el=>el.remove());
}
function placeAboutStack(){ return null; }
function resetAboutPanels(){
  clearAboutRestoreTimer();
  cancelAboutPanelFlight();
  removeAboutLeftGhost();
  resetAboutMeWorkspace();
  $('aboutView')?.classList.remove('actions-hidden','journey-open');
  $('aboutJourneyFloat')?.setAttribute('aria-hidden','true');
  setAboutReading(false);
  const intro=$('aboutIntro'), detail=$('aboutDetail');
  const journeyFloat=$('aboutJourneyFloat');
  if(journeyFloat) journeyFloat.inert=true;
  if(intro){ intro.inert=false; intro.classList.remove('is-hidden','is-content-hidden'); intro.setAttribute('aria-hidden','false'); }
  if(detail){ detail.classList.remove('is-visible','is-content-hidden'); detail.setAttribute('aria-hidden','true'); detail.inert=true; }
  document.querySelectorAll('.about-stack-clone').forEach(el=>el.remove());
  aboutStackAnim=null;
}
function revealAboutIntro(){
  $('aboutView').classList.remove('entering');
}
function animateAboutCardIn(fromRect){
  const slot=$('aboutLeftSlot'), inner=$('aboutLeftInner'), frame=$('aboutHero');
  if(!slot||!inner||!frame||!fromRect){ revealAboutIntro(); return; }
  const innerH=inner.offsetHeight, innerW=inner.offsetWidth;
  if(!innerH||!innerW){ revealAboutIntro(); return; }
  const slotRect=slot.getBoundingClientRect();
  const s=fromRect.height/innerH;
  const dx=fromRect.left-slotRect.left-inner.offsetLeft*s;
  const dy=fromRect.top-slotRect.top-inner.offsetTop*s;
  const start=`translate(${dx}px, ${dy}px) scale(${s})`;
  slot.style.transformOrigin='top left';
  slot.style.transform=start;
  inner.getAnimations().forEach(a=>a.cancel());
  inner.style.transform='translateZ(0) rotateY(0deg)';
  inner.animate([{transform:'translateZ(0) rotateY(0deg)'},{transform:'translateZ(-34px) rotateY(16deg)'}],{duration:ABOUT_FLIGHT_MS,easing:PROJECT_OPEN_EASE});
  requestAnimationFrame(()=>{
    if(aboutClosing) return;
    slot.getAnimations().forEach(a=>a.cancel());
    const anim=slot.animate([
      {transform:start},
      {transform:'translate(0, 0) scale(1, 1)'}
    ],{duration:ABOUT_FLIGHT_MS,easing:PROJECT_OPEN_EASE});
    anim.onfinish=()=>{
      if(aboutClosing) return;
      slot.style.transform=''; slot.style.transformOrigin='';
      inner.style.transform='';
      revealAboutIntro();
    };
  });
}
function openAbout(sourceEl,opts={}){
  if(aboutOpen||aboutClosing) return;
  if($('project').classList.contains('open')) return;
  const live=sourceEl||aboutLiveProfileCard();
  if(!live) return;
  aboutSourceCard=live;
  const fromRect=live.getBoundingClientRect();
  aboutOpen=true;
  aboutClosing=false;
  resetAboutPanels();
  if(opts.journey) $('aboutView')?.classList.add('journey-open');
  resetAboutCardStyles();
  buildAboutCard(live);
  sizeAboutCard();
  const ov=$('aboutView');
  const willAnimate=canAnimateAbout()&&!opts.noFlight;
  ov.classList.toggle('entering',willAnimate);
  ov.classList.add('open');
  ov.classList.remove('closing');
  ov.setAttribute('aria-hidden','false');
  document.body.classList.add('about-open');
  document.body.classList.remove('about-reveal','about-closing');
  setActiveNav('me');
  const barLabel=$('aboutBarLabel');
  if(barLabel) barLabel.textContent=`Nour Chkair / ${pendingAboutSection?t('about.journey',SITE_LOCALE):t('nav.about',SITE_LOCALE)}`;
  syncA11y();
  if(willAnimate) animateAboutCardIn(fromRect);
  else revealAboutIntro();
  setTimeout(()=>{
    if(aboutOpen&&!aboutClosing) ov.classList.add('actions-hidden');
  },520);
  setTimeout(()=>{
    if(aboutOpen&&!aboutClosing) $('aboutBack')?.focus({preventScroll:true});
  },willAnimate?80:30);
  if(!opts.journey&&!opts.noRoute){
    const target=opts.route||'/me';
    if(hashPath()!==target) syncHash(target);
  }
  announce(t('about.opened',SITE_LOCALE));
}
function showAboutDetail(opts={}){
  const intro=$('aboutIntro'), detail=$('aboutDetail');
  pendingAboutSection=null;
  if(!intro||!detail) return;
  if(mePanelView!=='intro') resetAboutMeWorkspace();
  setMeBrainMode(false);
  if(aboutOpen&&detail.classList.contains('is-visible')){
    if(opts.syncRoute!==false) syncHash('/journey');
    setActiveNav('me');
    const barLabel=$('aboutBarLabel');
    if(barLabel) barLabel.textContent=`Nour Chkair / ${t('about.journey',SITE_LOCALE)}`;
    detail.inert=false;
    return;
  }
  clearAboutRestoreTimer();
  cancelAboutPanelFlight();
  removeAboutLeftGhost();
  intro.style.transition='none';
  intro.inert=true;
  intro.classList.add('is-hidden','is-content-hidden');
  intro.setAttribute('aria-hidden','true');
  setAboutReading(false);
  $('aboutView')?.classList.add('journey-open');
  const journeyFloat=$('aboutJourneyFloat');
  if(journeyFloat) journeyFloat.inert=false;
  renderAboutDetail();
  if(opts.syncRoute!==false) syncHash('/journey');
  setActiveNav('me');
  const barLabel=$('aboutBarLabel');
  if(barLabel) barLabel.textContent=`Nour Chkair / ${t('about.journey',SITE_LOCALE)}`;
  detail.style.transition='none';
  detail.inert=false;
  detail.classList.add('is-visible');
  detail.setAttribute('aria-hidden','false');
  detail.classList.remove('is-content-hidden');
  requestAnimationFrame(()=>{ detail.style.transition=''; intro.style.transition=''; });
  setTimeout(()=>{
    if(!aboutOpen||aboutClosing) return;
    if(!detail.classList.contains('is-visible')) return;
    $('aboutDetailBody')?.focus({preventScroll:true});
  },canAnimateAbout()?120:30);
}
function restoreAboutIntro(opts={}){
  const intro=$('aboutIntro'), detail=$('aboutDetail');
  pendingAboutSection=null;
  if(!intro||!detail||!detail.classList.contains('is-visible')) return;
  if(opts.syncRoute!==false) syncHash('/me');
  setActiveNav('me');
  const barLabel=$('aboutBarLabel');
  if(barLabel) barLabel.textContent=`Nour Chkair / ${t('nav.about',SITE_LOCALE)}`;
  clearAboutRestoreTimer();
  cancelAboutPanelFlight();
  removeAboutLeftGhost();
  $('aboutView')?.classList.remove('journey-open');
  const journeyFloat=$('aboutJourneyFloat');
  if(journeyFloat){ journeyFloat.inert=true; journeyFloat.setAttribute('aria-hidden','true'); }
  setAboutReading(false);
  const profile=aboutLiveProfileCard();
  if(profile){
    aboutSourceCard=profile;
    buildAboutCard(profile);
    sizeAboutCard();
  }
  detail.inert=true;
  detail.setAttribute('aria-hidden','true');
  detail.classList.add('is-content-hidden');
  intro.style.transition='none';
  detail.classList.remove('is-visible');
  intro.inert=false;
  intro.classList.remove('is-hidden','is-content-hidden');
  intro.setAttribute('aria-hidden','false');
  resetAboutMeWorkspace();
  requestAnimationFrame(()=>{ detail.style.transition=''; intro.style.transition=''; });
  const heading=intro.querySelector('#meIntroTitle');
  if(heading) setTimeout(()=>{
    if(!aboutOpen||aboutClosing) return;
    if(detail.classList.contains('is-visible')) return;
    heading.focus({preventScroll:true});
  },70);
}
function finishAboutClose(restoreFocus){
  const ov=$('aboutView');
  const live=aboutSourceCard||aboutLiveProfileCard();
  aboutSourceCard=null;
  clearAboutRestoreTimer();
  cancelAboutPanelFlight();
  removeAboutLeftGhost();
  setAboutReading(false);
  const stack=document.querySelector('.about-stack-clone');
  if(stack) stack.remove();
  resetAboutCardStyles();
  ov.classList.remove('open','closing','entering');
  ov.setAttribute('aria-hidden','true');
  document.body.classList.remove('about-open','about-reveal','about-closing');
  aboutOpen=false;
  aboutClosing=false;
  aboutStackAnim=null;
  resetAboutPanels();
  setActiveNav(deckNavName());
  syncA11y();
  if(restoreFocus&&live){
    setTimeout(()=>{ if(!aboutOpen) live.focus({preventScroll:true}); },30);
  }
}
function closeAbout(opts={}){
  const ov=$('aboutView');
  if(!ov.classList.contains('open')||aboutClosing) return;
  const restoreFocus=opts.restoreFocus!==false;
  const brainWasOpen=ov.classList.contains('me-brain-open');
  if(brainWasOpen){ setMeBrainMode(false); resetAboutMeWorkspace(); }
  if(!opts.keepRoute) syncHash(deck==='projects'?'/projects':'/home');
  if(opts.immediate||brainWasOpen||!canAnimateAbout()){ finishAboutClose(restoreFocus); return; }
  const live=aboutSourceCard||aboutLiveProfileCard();
  const slot=$('aboutLeftSlot'), inner=$('aboutLeftInner');
  if(!live||!slot||!inner){ finishAboutClose(restoreFocus); return; }
  const innerH=inner.offsetHeight, innerW=inner.offsetWidth;
  const to=live.getBoundingClientRect();
  if(!innerH||!innerW||!to.width){ finishAboutClose(restoreFocus); return; }
  const slotRect=slot.getBoundingClientRect();
  const s=to.height/innerH;
  const dx=to.left-slotRect.left-inner.offsetLeft*s;
  const dy=to.top-slotRect.top-inner.offsetTop*s;
  slot.style.transformOrigin='top left';
  aboutClosing=true;
  ov.classList.add('closing');
  ov.classList.remove('actions-hidden');
  document.body.classList.add('about-closing','about-reveal');
  const innerCurrent=getComputedStyle(inner).transform;
  inner.getAnimations().forEach(a=>a.cancel());
  inner.style.transform=innerCurrent==='none'?'':innerCurrent;
  inner.animate([
    {transform:innerCurrent==='none'?'translateZ(0) rotateY(0deg)':innerCurrent},
    {transform:'translateZ(0) rotateY(0deg)'}
  ],{duration:ABOUT_FLIGHT_MS,easing:PROJECT_CLOSE_EASE,fill:'forwards'});
  const anim=slot.animate([
    {transform:'translate(0, 0) scale(1, 1)'},
    {transform:`translate(${dx}px, ${dy}px) scale(${s})`}
  ],{duration:ABOUT_FLIGHT_MS,easing:PROJECT_CLOSE_EASE,fill:'forwards'});
  anim.onfinish=()=>finishAboutClose(restoreFocus);
}


let aboutSectionTimer=null, pendingAboutSection=null;
function goMe(opts={}){
  const wantBrain=opts.view==='brain';
  const route=wantBrain?'/me/brain':'/me';
  pendingAboutSection=null;
  clearTimeout(aboutSectionTimer);
  if(aboutOpen){
    if($('aboutDetail').classList.contains('is-visible')) restoreAboutIntro({syncRoute:!wantBrain});
    setAboutMeView(wantBrain?'brain':'intro',{animate:false});
    setActiveNav('me');
    syncHash(route);
    const back=$('aboutBack');
    if(back) back.focus({preventScroll:true});
    return;
  }
  resetToHomeChrome();
  openMainDeck();
  if(mainIndex!==HOME_MAIN) goCard(HOME_MAIN,false);
  setActiveNav('me');
  syncHash(route);
  afterNavigationFrames(()=>{
    const live=aboutLiveProfileCard();
    if(live) openAbout(live,{route,noRoute:true});
    if(wantBrain) setAboutMeView('brain',{animate:false});
    publishState();
  });
}
const goAbout=goMe;
function goAboutSection(chapterId=null){
  clearTimeout(aboutSectionTimer);
  pendingAboutSection='professional';
  const targetChapter=typeof chapterId==='string'?chapterId:null;
  const route=targetChapter?`/journey/${targetChapter}`:'/journey';
  const revealChapter=()=>{
    const chapterId=targetChapter||PROFESSIONAL_CHAPTERS[0]?.id;
    if(chapterId) selectProfessionalChapter(chapterId,{animate:false,announce:false});
  };
  const syncRoute=()=>syncHash(route);
  const profileCard=aboutLiveProfileCard();
  if(aboutOpen){
    $('aboutView')?.classList.add('journey-open');
    if(profileCard){
      aboutSourceCard=profileCard;
      buildAboutCard(profileCard);
      sizeAboutCard();
    }
    showAboutDetail({syncRoute:false});
    revealChapter();
    syncRoute();
    return;
  }
  resetToHomeChrome();
  openMainDeck();
  mainIndex=HOME_MAIN;
  updateCards();
  setActiveNav('me');
  afterNavigationFrames(()=>{
    const live=aboutLiveProfileCard();
    if(!live) return;
    openAbout(live,{journey:true,noRoute:true});
    if(aboutOpen){
      showAboutDetail({syncRoute:false});
      revealChapter();
      syncRoute();
    }
  });
}
function goProfessional(chapterId){ goAboutSection(chapterId); }
function closeContact(){
  setMode('home');
  setActiveNav(deckNavName());
  syncHash(deck==='projects'?'/projects':'/home');
  setTimeout(()=>{
    const active=document.querySelector('#cardStage .os-card.pos-0');
    if(active) active.focus({preventScroll:true});
  },40);
}
function goContact(opts={}){
  if(mode==='contact'&&!opts.force){
    closeContact();
    return;
  }
  resetToHomeChrome();
  setMode('contact');
  setActiveNav('contact');
  syncHash('/contact');
  announce(t('contact.opened',SITE_LOCALE));
  setTimeout(()=>{
    if(mode==='contact') $('contactClose')?.focus({preventScroll:true});
  },620);
}
function openProjectDeck(projectId,opts={}){
  if(mode!=='home'){ mode='home'; document.body.dataset.mode='home'; }
  resetDeckCarouselScroll();
  deck='projects';
  projectIndex=projectId?projectIndexFor(projectId):0;
  updateDeckChrome();
  renderDots();
  updateCards();
  if(usesMobileDeckCarousel()) scrollDeckCardIntoView(projectIndex,'instant');
  syncA11y();
  setActiveNav('projects');
  if(opts.syncRoute!==false) syncHash('/projects');
  schedulePrewarm(PROJECT_CARDS[activeIndex()].id);
  announce(t('deck.opened',SITE_LOCALE,projectId?projectById(projectId).title:projectById(PROJECT_CARDS[projectIndex].id).title));
}
function openMainDeck(){
  if(mode!=='home'){ mode='home'; document.body.dataset.mode='home'; }
  resetDeckCarouselScroll();
  deck='main';
  mainIndex=HOME_MAIN;
  updateDeckChrome();
  renderDots();
  updateCards();
  if(usesMobileDeckCarousel()) scrollDeckCardIntoView(mainIndex,'instant');
  syncA11y();
  setActiveNav('home');
  announce(t('deck.mainPanels',SITE_LOCALE));
}

/* ---------- modes ---------- */
function setMode(next){
  if(next!=='home'&&next!=='contact') next='home';
  mode=next;
  document.body.dataset.mode=next;
  syncA11y();
  setActiveNav(next==='contact'?'contact':deckNavName());
}
function syncA11y(){
  const online=document.body.classList.contains('ready');
  const m=document.body.dataset.mode;
  const projectOpen=$('project').classList.contains('open');
  const aboutOpen=$('aboutView').classList.contains('open');
  const base=online&&!projectOpen&&!aboutOpen&&!quickViewOpen;
  $('project').inert=!projectOpen;
  const aboutView=$('aboutView');
  aboutView.inert=!aboutOpen;
  aboutView.setAttribute('aria-hidden',aboutOpen?'false':'true');
  const visitorBrief=$('visitorBrief');
  visitorBrief.inert=!quickViewOpen;
  visitorBrief.setAttribute('aria-hidden',quickViewOpen?'false':'true');
  $('carouselPanel').inert=!base||m!=='home';
  $('contactPanel').inert=!base||m!=='contact';
  $('toolbar').inert=!base;
  document.querySelector('.mobile-navigation').inert=!base;
  $('deckPrev').inert=!base||m!=='home';
  $('deckNext').inert=!base||m!=='home';
  $('cardDots').querySelectorAll('button').forEach(b=>b.tabIndex=base&&m==='home'?0:-1);
  publishState();
}

/* ---------- project workspace ---------- */
let currentProjectId=null;
const PROJECT_FLIGHT_MS=460;
const PROJECT_OPEN_EASE='cubic-bezier(.32,.72,.25,1)';
const PROJECT_CLOSE_EASE='cubic-bezier(.45,.05,.25,1)';
function projectById(id){ return PROJECT_BY_ID[id]||null; }
function currentProject(){ return projectById(currentProjectId); }
function projectIndexFor(id){ return Math.max(0,PROJECTS.findIndex(p=>p.id===id)); }
function projectDeckCard(id){
  const index=projectIndexFor(id);
  return document.querySelector(`#cardStage .os-card[data-deck="projects"][data-deck-index="${index}"]`);
}
/* ---------- Customer Acquisition overview + process view ---------- */
function projectOverviewBriefHTML(p){
  const o=p.overview;
  const what=Array.isArray(o.whatItIs)?o.whatItIs:[o.whatItIs];
  const [lead,...rest]=what;
  const role=o.contribution?.lead
    ? `<p class="pw-overview-role"><span>${t('project.overview.role',SITE_LOCALE)}</span>${escHTML(o.contribution.lead)}</p>`
    : '';
  return `<div class="pw-overview-cta-slot" data-mobile-flow-slot></div>
  <section class="pw-window pw-overview-window pw-overview-what" aria-labelledby="pwOverviewWhatTitle">
    <div class="pw-overview-body" tabindex="0">
      <h2 id="pwOverviewWhatTitle">${t('project.overview.what',SITE_LOCALE)}</h2>
      ${lead?`<p class="pw-overview-lead">${escHTML(lead)}</p>`:''}
      ${role}
      ${rest.map(t=>`<p class="pw-overview-lead">${escHTML(t)}</p>`).join('')}
      ${o.provenance?`<p class="pw-overview-provenance">${escHTML(o.provenance)}</p>`:''}
    </div>
  </section>
  <section class="pw-window pw-overview-window pw-overview-challenges" aria-labelledby="pwOverviewChallengesTitle">
    <div class="pw-overview-body">
      <h2 id="pwOverviewChallengesTitle">${t('project.overview.challenges',SITE_LOCALE)}</h2>
      <ul class="pw-overview-list">${o.challenges.map(item=>`<li>${escHTML(item)}</li>`).join('')}</ul>
      ${projectContributionHTML(o)}
    </div>
  </section>`;
}
function projectContributionHTML(o){
  const contribution=o.contribution;
  if(!contribution) return '';
  return `<section class="pw-overview-contribution" aria-labelledby="pwContributionTitle">
    <div class="pw-contribution-head">
      <h3 id="pwContributionTitle">${t('project.overview.contribution',SITE_LOCALE)}</h3>
    </div>
    <div class="pw-contribution-blocks">
      ${(contribution.blocks||[]).filter(block=>!/^problem$/i.test(String(block.label||'').trim())).map(block=>`<div class="pw-contribution-block">
        <span>${escHTML(block.label)}</span>
        <p>${escHTML(block.text)}</p>
      </div>`).join('')}
    </div>
  </section>`;
}
function projectOverviewValueHTML(p){
  const o=p.overview;
  const evidence=projectEvidenceFor(p.id,SITE_LOCALE);
  return `<section class="pw-window pw-overview-window pw-overview-value" aria-labelledby="pwOverviewValueTitle">
    <div class="pw-overview-body" tabindex="0">
      <h2 id="pwOverviewValueTitle">${t('project.overview.value',SITE_LOCALE)}</h2>
      <ul class="pw-overview-list pw-overview-list--value">${o.value.map(item=>`<li>${escHTML(item)}</li>`).join('')}</ul>
      ${evidence?`<p class="pw-overview-evidence">${escHTML(evidence.note)}</p>`:''}
    </div>
    <div class="pw-overview-foot" role="group" aria-label="${t('project.overview.actions',SITE_LOCALE)}">
      <button class="pw-overview-cta" type="button" data-project-flow>${escHTML(o.cta)} <span aria-hidden="true">→</span></button>
    </div>
  </section>`;
}
function flowIcon(name){
  const attrs='viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  if(name==='target') return `<svg ${attrs}><circle cx="12" cy="12" r="7.2"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>`;
  if(name==='search') return `<svg ${attrs}><circle cx="10.6" cy="10.6" r="5.5"/><path d="m14.7 14.7 4.3 4.3"/><path d="M8.6 10.6h4M10.6 8.6v4"/></svg>`;
  if(name==='contact') return `<svg ${attrs}><circle cx="10" cy="8" r="3"/><path d="M4.6 18c.6-3.1 2.4-4.7 5.4-4.7 1.5 0 2.7.4 3.6 1.2"/><path d="M16.5 14.5v5M14 17h5"/></svg>`;
  if(name==='filter') return `<svg ${attrs}><path d="M4 5h16l-6.2 7.1v5.6l-3.6 1.6v-7.2Z"/></svg>`;
  if(name==='spark') return `<svg ${attrs}><path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7Z"/><path d="m18.5 15 .7 2.2 2.3.8-2.3.7-.7 2.3-.8-2.3-2.2-.7 2.2-.8Z"/></svg>`;
  if(name==='message') return `<svg ${attrs}><rect x="3.5" y="5" width="17" height="12" rx="3"/><path d="m6 17-2.5 3v-3.8"/><path d="M7.5 9.5h9M7.5 13h6"/></svg>`;
  if(name==='repeat') return `<svg ${attrs}><path d="M5 8.5A4.5 4.5 0 0 1 9.5 4H19l-3-3M19 15.5a4.5 4.5 0 0 1-4.5 4.5H5l3 3"/><path d="M19 4v4h-4M5 20v-4h4"/></svg>`;
  if(name==='calendar') return `<svg ${attrs}><rect x="3.5" y="5.5" width="17" height="15" rx="2.5"/><path d="M7.5 3v5M16.5 3v5M3.5 10h17"/><path d="m8.5 15 2.2 2.2 4.8-4.7"/></svg>`;
  if(name==='clipboard') return `<svg ${attrs}><rect x="5" y="4.5" width="14" height="16.5" rx="2.5"/><path d="M9 4.5V3h6v1.5M8.5 9h7M8.5 13h7M8.5 17h4"/></svg>`;
  if(name==='map') return `<svg ${attrs}><path d="m3.5 6 5-2 7 2 5-2v14l-5 2-7-2-5 2Z"/><path d="M8.5 4v14M15.5 6v14"/></svg>`;
  if(name==='id') return `<svg ${attrs}><rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16.5c.4-1.7 1.5-2.6 3.2-2.6s2.8.9 3.2 2.6M14.5 10h3M14.5 13.5h3"/></svg>`;
  if(name==='check') return `<svg ${attrs}><circle cx="12" cy="12" r="8"/><path d="m8.3 12.2 2.3 2.3 5.1-5"/></svg>`;
  if(name==='link') return `<svg ${attrs}><path d="M9.8 14.2 14.2 9.8"/><path d="M7.4 16.6 5.8 18.2a3.4 3.4 0 0 1-4.8-4.8l3.2-3.2a3.4 3.4 0 0 1 4.8 0"/><path d="m16.6 7.4 1.6-1.6a3.4 3.4 0 0 1 4.8 4.8l-3.2 3.2a3.4 3.4 0 0 1-4.8 0"/></svg>`;
  if(name==='layers') return `<svg ${attrs}><path d="m12 3 8.5 4.5L12 12 3.5 7.5Z"/><path d="m3.5 12 8.5 4.5 8.5-4.5"/><path d="m3.5 16.5 8.5 4.5 8.5-4.5"/></svg>`;
  if(name==='eye') return `<svg ${attrs}><path d="M2.5 12s3.4-5.5 9.5-5.5 9.5 5.5 9.5 5.5-3.4 5.5-9.5 5.5S2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/></svg>`;
  if(name==='phone') return `<svg ${attrs}><path d="M6.5 3.5h2.9l1.4 3.9-2 1.4a14.2 14.2 0 0 0 6.4 6.4l1.4-2 3.9 1.4v2.9a2.5 2.5 0 0 1-2.8 2.5C10.3 20.1 3.9 13.7 4 6.3a2.5 2.5 0 0 1 2.5-2.8Z"/></svg>`;
  if(name==='clock') return `<svg ${attrs}><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/></svg>`;
  if(name==='book') return `<svg ${attrs}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16.5H6.5A2.5 2.5 0 0 0 4 22Z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20"/></svg>`;
  if(name==='mic') return `<svg ${attrs}><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/></svg>`;
  if(name==='alert') return `<svg ${attrs}><path d="M12 3.5 21 20H3Z"/><path d="M12 9v5M12 17.2v.1"/></svg>`;
  return `<svg ${attrs}><path d="M4 19V5M4 19h16"/><path d="M7 16v-4M11 16V8M15 16v-6M19 16V6"/></svg>`;
}
function flowConnectionPath(a,b,kind){
  const acx=a.x+105, acy=a.y+75, bcx=b.x+105, bcy=b.y+75;
  if(kind==='shortcut'){
    return `M${acx} ${a.y} C${acx+60} ${a.y-150}, ${bcx-60} ${b.y-150}, ${bcx} ${b.y}`;
  }
  if(a.y!==b.y){
    return `M${a.x+210} ${acy} C${a.x+255} ${acy}, ${b.x-45} ${bcy}, ${b.x} ${bcy}`;
  }
  return `M${a.x+210} ${acy} H${b.x}`;
}
function flowKindLabel(kind){
  const keys={
    main:'connection',branch:'branch',conditional:'conditional',shortcut:'direct',
    demand:'demand',supply:'supply',exception:'exception',entry:'entry',
    channel:'channel',outcome:'outcome',knowledge:'knowledge',assistance:'assistance',
    conceptual:'conceptual',context:'context',assist:'assist',feedback:'feedback'
  };
  return t(`project.process.${keys[kind]||'connected'}`,SITE_LOCALE);
}
function flowStepRelationHTML(connection,direction,nodes){
  const targetId=direction==='out'?connection.to:connection.from;
  const target=nodes[targetId];
  if(!target) return '';
  const label=connection.label||flowKindLabel(connection.kind);
  return `<button class="pw-flow-step-link" type="button" data-flow-related-node="${escHTML(target.id)}" data-flow-link-from="${escHTML(connection.from)}" data-flow-link-to="${escHTML(connection.to)}">
    <span class="pw-flow-step-link-title">${escHTML(target.title)}</span>
    <span class="pw-flow-step-link-type">${escHTML(flowKindLabel(connection.kind))}${connection.label?` · ${escHTML(connection.label)}`:''}</span>
  </button>`;
}
function projectFlowStepsHTML(p){
  const f=p.flow;
  const nodes=Object.fromEntries(f.nodes.map(node=>[node.id,node]));
  const cards=f.nodes.map((node,index)=>{
    const incoming=f.connections.filter(connection=>connection.to===node.id);
    const outgoing=f.connections.filter(connection=>connection.from===node.id);
    const incomingHTML=incoming.map(connection=>flowStepRelationHTML(connection,'in',nodes)).join('');
    const outgoingHTML=outgoing.map(connection=>flowStepRelationHTML(connection,'out',nodes)).join('');
    const previous=incoming.length===1?flowStepRelationHTML(incoming[0],'in',nodes):'';
    const next=outgoing.length===1?flowStepRelationHTML(outgoing[0],'out',nodes):'';
    const relations=incoming.length||outgoing.length?`
      <div class="pw-flow-step-relations">
        ${incoming.length?`<section class="pw-flow-step-relation-group"><h4>${t('project.process.connectedFrom',SITE_LOCALE)}</h4><div>${incomingHTML}</div></section>`:''}
        ${outgoing.length?`<section class="pw-flow-step-relation-group"><h4>${t('project.process.connectsTo',SITE_LOCALE)}</h4><div>${outgoingHTML}</div></section>`:''}
      </div>`:`<p class="pw-flow-step-no-links">${t('project.process.noLinks',SITE_LOCALE)}</p>`;
    const nav=previous||next?`<div class="pw-flow-step-nav">${previous}${next}</div>`:'';
    const detailsId=`projectFlowStepDetails-${p.id}-${node.id}`;
    return `<div class="pw-flow-step-card" data-step-card="${escHTML(node.id)}"${node.tone?` data-tone="${escHTML(node.tone)}"`:''} role="listitem">
      <button class="pw-flow-step-toggle" type="button" data-flow-node="${escHTML(node.id)}" data-flow-index="${index}" aria-controls="${escHTML(detailsId)}" aria-expanded="false" aria-pressed="false">
        <span class="pw-flow-step-head"><span class="pw-flow-node-num">${escHTML(node.num)}</span><span class="pw-flow-step-label">${t('project.process.node',SITE_LOCALE)}</span></span>
        <span class="pw-flow-step-title">${escHTML(node.title)}</span>
        <span class="pw-flow-step-visible">${escHTML(node.visible)}</span>
        <span class="pw-flow-step-expand">${t('project.process.show',SITE_LOCALE)} <span aria-hidden="true">＋</span></span>
      </button>
      <div class="pw-flow-step-details" id="${escHTML(detailsId)}" role="region" aria-label="${escHTML(`${node.title} — ${t('project.process.explanation',SITE_LOCALE)}`)}" aria-live="polite" hidden>
        <p class="pw-flow-step-explanation">${escHTML(node.explanation)}</p>
        ${nav}${relations}
      </div>
    </div>`;
  }).join('');
  const shared=f.spine?`<aside class="pw-flow-shared-context"><b>${t('project.process.shared',SITE_LOCALE)}</b><span>${escHTML(f.spine.label)}</span></aside>`:'';
  const scope=f.scopeNote?`<p class="pw-flow-step-scope"><b>${t('project.process.scopeLabel',SITE_LOCALE)}</b><span>${escHTML(f.scopeNote)}</span></p>`:'';
  return `<section class="pw-flow-steps-view" data-flow-surface="steps" aria-label="${escHTML(`${f.title} — ${t('project.process.steps',SITE_LOCALE)}`)}" hidden>
    <div class="pw-flow-steps-intro"><p>${escHTML(f.intro)}</p><p>${SITE_LOCALE==='fr'?'Chaque carte représente une étape du processus. Seuls les liens indiqués sur une carte sont définis; la proximité entre deux cartes ne signifie pas qu’elles sont reliées.':'Each card is a workflow node. Only the connections listed on a card are defined as links; neighboring cards are not implied to be connected.'}</p></div>
    ${shared}
    <div class="pw-flow-step-list" role="list" aria-label="${t('project.process.nodes',SITE_LOCALE)}">${cards}</div>
    ${scope}
  </section>`;
}
function projectFlowHTML(p){
  const f=p.flow;
  const map=Object.fromEntries(f.nodes.map(n=>[n.id,n]));
  const paths=f.connections.map(c=>{
    const a=map[c.from], b=map[c.to];
    if(!a||!b) return '';
    const d=c.path||flowConnectionPath(a,b,c.kind);
    return `<path class="pw-flow-link pw-flow-link--${c.kind}" data-from="${c.from}" data-to="${c.to}" d="${d}"/>`;
  }).join('');
  const canvasW=f.canvas?.width||2220, canvasH=f.canvas?.height||640;
  const spineFrom=f.spine?map[f.spine.from]:null, spineTo=f.spine?map[f.spine.to]:null;
  const spine=(spineFrom&&spineTo)?`<path class="pw-flow-spine" d="M${spineFrom.x+105} ${canvasH-65} H${spineTo.x+105}"/><path class="pw-flow-spine-tick" d="M${spineTo.x+105} ${canvasH-65} V${spineTo.y+150}"/>`:'';
  const labels=(f.labels||[]).map((l,index)=>`<span class="pw-flow-label pw-flow-label--${escHTML(l.kind||'note')}" data-flow-label-index="${index}" style="left:${l.x}px;top:${l.y}px">${escHTML(l.text)}</span>`).join('');
  const spineLabelStyle=f.spine&&(f.spine.labelX!=null||f.spine.labelY!=null)
    ?` style="${f.spine.labelX!=null?`left:${f.spine.labelX}px;`:''}${f.spine.labelY!=null?`top:${f.spine.labelY}px;`:''}"`:'';
  const spineLabel=f.spine?`<span class="pw-flow-crm-note"${spineLabelStyle}>${escHTML(f.spine.label)}</span>`:'';
  const nodes=f.nodes.map((n,i)=>`<button class="pw-flow-node" type="button" data-flow-node="${escHTML(n.id)}" data-flow-index="${i}"${n.tone?` data-tone="${escHTML(n.tone)}"`:''} style="left:${n.x}px;top:${n.y}px" aria-pressed="false" aria-describedby="projectFlowTip">
    <span class="pw-flow-node-top"><span class="pw-flow-node-num">${escHTML(n.num)}</span><span class="pw-flow-node-icon">${flowIcon(n.icon)}</span></span>
    <b>${escHTML(n.title)}</b>
    <span class="pw-flow-node-desc">${escHTML(n.visible)}</span>
  </button>`).join('');
  return `<div class="pw-flow-shell">
    <header class="pw-flow-bar">
      <button class="pw-flow-back" id="projectFlowBack" type="button">
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.5 4.5 7 10l5.5 5.5"/></svg><span>${t('project.process.back',SITE_LOCALE)}</span>
      </button>
      <div class="pw-flow-heading">
        <span class="pw-flow-eyebrow">${escHTML(f.eyebrow)}</span>
        <b>${escHTML(f.title)}</b>
        <span class="pw-flow-project-title">${escHTML(p.fullTitle||p.title)}</span>
      </div>
      <span class="pw-flow-hint">${escHTML(f.hint||(SITE_LOCALE==='fr'?'Faites défiler horizontalement · Survolez une étape ou sélectionnez-la au clavier':'Drag or scroll horizontally · Hover or focus a step'))}</span>
      <div class="pw-flow-actions">
        <div class="pw-flow-view-switch" role="group" aria-label="${t('project.process.view',SITE_LOCALE)}">
          <button class="pw-flow-view-button" type="button" data-flow-view-toggle="steps" aria-pressed="false">${t('project.process.steps',SITE_LOCALE)}</button>
          <button class="pw-flow-view-button" type="button" data-flow-view-toggle="map" aria-pressed="true">${t('project.process.map',SITE_LOCALE)}</button>
        </div>
        <div class="pw-flow-map-tools" role="group" aria-label="${t('project.process.zoom',SITE_LOCALE)}">
          <button type="button" data-flow-zoom="out" aria-label="${t('project.process.zoomOut',SITE_LOCALE)}" title="${t('project.process.zoomOut',SITE_LOCALE)}">−</button>
          <button type="button" data-flow-zoom="fit" aria-label="${t('project.process.fit',SITE_LOCALE)}" title="${t('project.process.fit',SITE_LOCALE)}">${t('project.process.fitShort',SITE_LOCALE)}</button>
          <button type="button" data-flow-zoom="in" aria-label="${t('project.process.zoomIn',SITE_LOCALE)}" title="${t('project.process.zoomIn',SITE_LOCALE)}">+</button>
        </div>
      </div>
    </header>
    <div class="pw-flow-stage" id="projectFlowStage">
      <div class="pw-flow-map-view" data-flow-surface="map" aria-label="${t('project.process.mapLabel',SITE_LOCALE)}">
        <div class="pw-flow-viewport" id="projectFlowViewport" tabindex="0" aria-label="${escHTML(f.viewportLabel||f.title)}">
          <div class="pw-flow-map-space" style="width:${canvasW}px;height:${canvasH}px">
            <div class="pw-flow-canvas" data-layout="wide" style="width:${canvasW}px;height:${canvasH}px">
              <span class="pw-flow-canvas-mark" aria-hidden="true">${escHTML(f.eyebrow)}</span>
              <svg class="pw-flow-lines" viewBox="0 0 ${canvasW} ${canvasH}" preserveAspectRatio="none" fill="none" aria-hidden="true">
                ${paths}${spine}
              </svg>
              ${labels}
              ${nodes}
              ${spineLabel}
            </div>
          </div>
        </div>
      </div>
      <div class="pw-flow-tip" id="projectFlowTip" role="status" aria-live="polite" hidden></div>
      ${projectFlowStepsHTML(p)}
    </div>
    ${f.scopeNote?`<footer class="pw-flow-foot">${escHTML(f.scopeNote)}</footer>`:''}
  </div>`;
}
function projectHeroHTML(p,id){
  const idx=projectIndexFor(id);
  let card=cardHTML({type:'project',id},idx,'projects',{identityOnly:true});
  card=card
    .replace('class="os-card project-identity-card"','class="os-card pos-0 is-active project-identity-card"')
    .replace(' data-deck="projects"','')
    .replace(/ data-deck-index="[^"]*"/,'')
    .replace(/ data-card="[^"]*"/,'')
    .replace('tabindex="0"','tabindex="-1"');
  card=card.replace('<button','<span').replace('</button>','</span>');
  return `<div class="pw-project-frame">${card}</div>`;
}
let activeFlowNodeId=null;
let flowDetailsExpanded=false;
let flowView='map';
let flowViewExplicit=false;
let flowMapWasShown=false;
let flowMapScale=1;
let flowHeaderOffset=0;
let projectOverviewScroll=0;
function projectCanvasEl(){ const p=$('project'); return p?p.querySelector('.pw-canvas'):null; }
function prefersFlowSteps(){
  return matchMedia('(pointer:coarse), (max-width:900px), (max-width:1100px) and (max-height:500px)').matches;
}
function flowMapParts(){
  const root=$('projectFlow');
  const viewport=$('projectFlowViewport');
  const space=root?.querySelector('.pw-flow-map-space');
  const canvas=root?.querySelector('.pw-flow-map-view .pw-flow-canvas');
  return {root,viewport,space,canvas};
}
function applyFlowMapLayout(){
  const project=currentProject();
  const flow=project?.flow;
  const {viewport,canvas}=flowMapParts();
  if(!flow||!viewport||!canvas) return false;
  const vertical=false;
  const originalWidth=flow.canvas?.width||2220;
  const originalHeight=flow.canvas?.height||640;
  const nodesById=new Map([...canvas.querySelectorAll('.pw-flow-node')].map(node=>[node.dataset.flowNode,node]));
  const links=[...canvas.querySelectorAll('.pw-flow-link')];
  const labels=[...canvas.querySelectorAll('.pw-flow-label')];
  const svg=canvas.querySelector('.pw-flow-lines');
  const previousLayout=canvas.dataset.layout;
  const previousWidth=parseFloat(canvas.style.width)||0;
  const previousHeight=parseFloat(canvas.style.height)||0;
  if(!vertical){
    canvas.dataset.layout='wide';
    canvas.style.width=`${originalWidth}px`;
    canvas.style.height=`${originalHeight}px`;
    svg?.setAttribute('viewBox',`0 0 ${originalWidth} ${originalHeight}`);
    flow.nodes.forEach(node=>{
      const element=nodesById.get(node.id);
      if(!element) return;
      element.style.left=`${node.x}px`;
      element.style.top=`${node.y}px`;
      element.style.width='';
      element.style.height='';
    });
    flow.connections.forEach((connection,index)=>{
      const source=flow.nodes.find(node=>node.id===connection.from);
      const target=flow.nodes.find(node=>node.id===connection.to);
      if(source&&target) links[index]?.setAttribute('d',connection.path||flowConnectionPath(source,target,connection.kind));
    });
    labels.forEach((element,index)=>{
      const label=flow.labels?.[index];
      element.hidden=false;
      element.style.left=`${label?.x||0}px`;
      element.style.top=`${label?.y||0}px`;
      element.style.transform='';
    });
    return previousLayout!=='wide'||previousWidth!==originalWidth||previousHeight!==originalHeight;
  }

  const style=getComputedStyle(viewport);
  const availableWidth=Math.max(260,viewport.clientWidth-(parseFloat(style.paddingLeft)||0)-(parseFloat(style.paddingRight)||0));
  const canvasWidth=Math.max(280,Math.min(360,availableWidth));
  const nodeWidth=Math.max(210,Math.min(250,canvasWidth-44));
  const nodeHeight=146;
  const rowGap=74;
  const rowStep=nodeHeight+rowGap;
  const top=36;
  const left=(canvasWidth-nodeWidth)/2;
  const canvasHeight=top+(Math.max(0,flow.nodes.length-1)*rowStep)+nodeHeight+34;
  const positions=new Map();
  canvas.dataset.layout='vertical';
  canvas.style.width=`${canvasWidth}px`;
  canvas.style.height=`${canvasHeight}px`;
  svg?.setAttribute('viewBox',`0 0 ${canvasWidth} ${canvasHeight}`);
  flow.nodes.forEach((node,index)=>{
    const element=nodesById.get(node.id);
    const position={x:left,y:top+index*rowStep};
    positions.set(node.id,position);
    if(!element) return;
    element.style.left=`${position.x}px`;
    element.style.top=`${position.y}px`;
    element.style.width=`${nodeWidth}px`;
    element.style.height=`${nodeHeight}px`;
  });
  flow.connections.forEach((connection,index)=>{
    const sourceIndex=flow.nodes.findIndex(node=>node.id===connection.from);
    const targetIndex=flow.nodes.findIndex(node=>node.id===connection.to);
    const source=positions.get(connection.from);
    const target=positions.get(connection.to);
    if(!source||!target||sourceIndex<0||targetIndex<0) return;
    const center=left+nodeWidth/2;
    const sourceCenter=source.y+nodeHeight/2;
    const targetCenter=target.y+nodeHeight/2;
    let path;
    if(targetIndex===sourceIndex+1){
      path=`M${center} ${source.y+nodeHeight} C${center} ${source.y+nodeHeight+24}, ${center} ${target.y-24}, ${center} ${target.y}`;
    }else{
      const forward=targetIndex>sourceIndex;
      const edgeX=forward?left+nodeWidth:left;
      const railX=forward?canvasWidth-5:5;
      path=`M${edgeX} ${sourceCenter} C${railX} ${sourceCenter}, ${railX} ${targetCenter}, ${edgeX} ${targetCenter}`;
    }
    links[index]?.setAttribute('d',path);
  });
  labels.forEach((element,index)=>{
    const label=flow.labels?.[index];
    const connection=label&&flow.connections.find(edge=>edge.label===label.text);
    const sourceIndex=connection?flow.nodes.findIndex(node=>node.id===connection.from):-1;
    const source=connection?positions.get(connection.from):null;
    if(!label||!connection||sourceIndex<0||!source){
      element.hidden=true;
      return;
    }
    const labelCount=flow.labels.slice(0,index).filter(previous=>
      flow.connections.some(edge=>edge.from===connection.from&&edge.label===previous.text)
    ).length;
    element.hidden=false;
    element.style.left=`${canvasWidth/2}px`;
    element.style.top=`${source.y+nodeHeight+24+labelCount*22}px`;
    element.style.transform='translate(-50%,-50%)';
  });
  return previousLayout!=='vertical'||previousWidth!==canvasWidth||previousHeight!==canvasHeight;
}
function activeFlowNodes(){
  return [...($('projectFlow')?.querySelector('[data-flow-surface]:not([hidden])')?.querySelectorAll('[data-flow-node]')||[])];
}
function updateFlowContentInset(){
  const flow=$('projectFlow');
  const stage=$('projectFlowStage');
  const header=flow?.querySelector('.pw-flow-bar');
  if(!flow||!stage||!header) return;
  const headerTop=header.getBoundingClientRect().top;
  const projectBarBottom=$('project')?.querySelector('.pw-bar')?.getBoundingClientRect().bottom;
  const baseHeaderTop=headerTop-flowHeaderOffset;
  const neededHeaderOffset=Number.isFinite(projectBarBottom)?Math.max(0,projectBarBottom+8-baseHeaderTop):0;
  if(Math.abs(neededHeaderOffset-flowHeaderOffset)>1){
    flowHeaderOffset=neededHeaderOffset;
    flow.style.setProperty('--flow-bar-offset',`${Math.ceil(flowHeaderOffset)}px`);
  }
  const actualHeaderBottom=header.getBoundingClientRect().bottom;
  const stageTop=stage.getBoundingClientRect().top;
  const offset=Math.max(0,actualHeaderBottom-stageTop+10);
  flow.style.setProperty('--flow-steps-top',`${Math.ceil(offset)}px`);
  flow.style.setProperty('--flow-map-top',`${Math.ceil(Math.max(0,actualHeaderBottom-stageTop+14))}px`);
  const dock=document.getElementById('ainourPill');
  const dockRect=dock?.getBoundingClientRect();
  const flowRect=flow.getBoundingClientRect();
  const safeBottom=dockRect?.height>0&&dockRect.top<innerHeight
    ?Math.max(0,flowRect.bottom-dockRect.top+14):0;
  flow.style.setProperty('--flow-steps-bottom',`${Math.ceil(safeBottom)}px`);
  flow.style.setProperty('--flow-safe-bottom',`${Math.ceil(safeBottom)}px`);
}
let flowInsetFrame=0;
function scheduleFlowContentInset(){
  if(flowInsetFrame) return;
  flowInsetFrame=requestAnimationFrame(()=>{
    flowInsetFrame=0;
    if($('project')?.classList.contains('project-flow-mode')) updateFlowContentInset();
  });
}
function scrollFlowStepIntoView(node,behavior='auto'){
  const surface=node?.closest('.pw-flow-steps-view');
  if(!surface) return false;
  const surfaceRect=surface.getBoundingClientRect();
  const header=$('projectFlow')?.querySelector('.pw-flow-bar');
  const dock=document.querySelector('#ainourPill');
  const headerBottom=header?.getBoundingClientRect().bottom;
  const dockTop=dock?.getBoundingClientRect().top;
  const topLimit=Math.max(surfaceRect.top+8,Number.isFinite(headerBottom)?headerBottom+10:surfaceRect.top+8);
  const bottomLimit=Math.min(surfaceRect.bottom-8,Number.isFinite(dockTop)&&dockTop>0?dockTop-10:surfaceRect.bottom-8);
  const rect=node.getBoundingClientRect();
  let delta=0;
  if(rect.top<topLimit) delta=rect.top-topLimit;
  else if(rect.top>bottomLimit-32) delta=rect.top-(bottomLimit-32);
  if(Math.abs(delta)<1) return true;
  const max=Math.max(0,surface.scrollHeight-surface.clientHeight);
  const top=Math.max(0,Math.min(max,surface.scrollTop+delta));
  surface.scrollTo({top,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':behavior});
  return true;
}
function updateFlowMapExtent(scale=flowMapScale){
  const {space,canvas}=flowMapParts();
  if(!space||!canvas) return;
  const width=canvas.offsetWidth||parseFloat(canvas.style.width)||0;
  const height=canvas.offsetHeight||parseFloat(canvas.style.height)||0;
  space.style.width=`${width*scale}px`;
  space.style.height=`${height*scale}px`;
  canvas.style.transformOrigin='0 0';
  canvas.style.transform=scale===1?'':`scale(${scale})`;
}
function setFlowMapZoom(scale,anchor=null,focal=null){
  const {viewport,space,canvas}=flowMapParts();
  if(!viewport||!space||!canvas) return false;
  const next=Math.max(.12,Math.min(2.5,Number(scale)||1));
  const old=flowMapScale||1;
  const rect=viewport.getBoundingClientRect();
  const style=getComputedStyle(viewport);
  const padLeft=parseFloat(style.paddingLeft)||0;
  const padRight=parseFloat(style.paddingRight)||0;
  const padTop=parseFloat(style.paddingTop)||0;
  const padBottom=parseFloat(style.paddingBottom)||0;
  const x=anchor?.x!=null?anchor.x-rect.left:viewport.clientWidth/2;
  const y=anchor?.y!=null?anchor.y-rect.top:viewport.clientHeight/2;
  const oldSpaceRect=space.getBoundingClientRect();
  const mapX=focal?.x??((anchor?.x??rect.left+x)-oldSpaceRect.left)/old;
  const mapY=focal?.y??((anchor?.y??rect.top+y)-oldSpaceRect.top)/old;
  const width=canvas.offsetWidth||parseFloat(canvas.style.width)||0;
  const height=canvas.offsetHeight||parseFloat(canvas.style.height)||0;
  flowMapScale=next;
  updateFlowMapExtent(next);
  const marginX=Math.max(0,(viewport.clientWidth-padLeft-padRight-width*next)/2);
  const marginY=Math.max(0,(viewport.clientHeight-padTop-padBottom-height*next)/2);
  viewport.scrollLeft=Math.max(0,mapX*next+marginX+padLeft-x);
  viewport.scrollTop=Math.max(0,mapY*next+marginY+padTop-y);
  return true;
}
function fitFlowMap({whole=false}={}){
  const {viewport,canvas}=flowMapParts();
  if(!viewport||!canvas) return false;
  const style=getComputedStyle(viewport);
  const padX=(parseFloat(style.paddingLeft)||0)+(parseFloat(style.paddingRight)||0);
  const padY=(parseFloat(style.paddingTop)||0)+(parseFloat(style.paddingBottom)||0);
  const width=canvas.offsetWidth||parseFloat(canvas.style.width)||1;
  const height=canvas.offsetHeight||parseFloat(canvas.style.height)||1;
  const scale=Math.max(whole ? .04 : .12,Math.min(1,(viewport.clientWidth-padX)/width,
    canvas.dataset.layout==='vertical'&&!whole?1:(viewport.clientHeight-padY)/height));
  flowMapScale=scale;
  updateFlowMapExtent(scale);
  viewport.scrollLeft=0;
  viewport.scrollTop=0;
  if(activeFlowNodeId) requestAnimationFrame(()=>positionFlowTip(activeFlowNodeId));
  return true;
}
function resetFlowMapZoom(){
  flowMapScale=1;
  updateFlowMapExtent(1);
  const {viewport,canvas}=flowMapParts();
  if(canvas){ canvas.style.transform=''; canvas.style.transformOrigin=''; canvas.classList.remove('ai-zoomed'); }
  if(viewport){ viewport.scrollLeft=0; viewport.scrollTop=0; }
  return true;
}
function zoomProjectFlow(scale,targetId){
  const {canvas}=flowMapParts();
  if(!canvas) return false;
  let element=null;
  if(targetId?.startsWith('flow-node:')){
    const nodeId=targetId.split(':').slice(2).join(':');
    element=document.querySelector(`#projectFlow .pw-flow-map-view [data-flow-node="${nodeId}"]`);
  }else if(targetId?.startsWith('flow-link:')){
    const edge=targetId.split(':').slice(2).join(':').split('->');
    if(edge.length===2) element=document.querySelector(`#projectFlow .pw-flow-map-view .pw-flow-link[data-from="${edge[0]}"][data-to="${edge[1]}"]`);
  }
  const rect=element?.getBoundingClientRect();
  const anchor=rect&&rect.width&&rect.height?{x:rect.left+rect.width/2,y:rect.top+rect.height/2}:null;
  canvas.classList.add('ai-zoomed');
  return setFlowMapZoom(scale,anchor);
}
function setProjectFlowView(view,opts={}){
  if(view!=='map'&&view!=='steps') return false;
  const flow=$('projectFlow');
  if(!flow) return false;
  flowView=view;
  if(opts.explicit!==false) flowViewExplicit=true;
  flow.dataset.view=view;
  flow.classList.toggle('pw-flow--steps',view==='steps');
  flow.classList.toggle('pw-flow--map',view==='map');
  flow.querySelectorAll('[data-flow-surface]').forEach(surface=>{
    surface.hidden=surface.dataset.flowSurface!==view;
  });
  flow.querySelectorAll('[data-flow-view-toggle]').forEach(button=>{
    button.setAttribute('aria-pressed',String(button.dataset.flowViewToggle===view));
  });
  requestAnimationFrame(updateFlowContentInset);
  if(view==='map'){
    const firstMapView=!flowMapWasShown;
    flowMapWasShown=true;
    if(firstMapView&&opts.fit!==false&&prefersFlowSteps()){
      requestAnimationFrame(()=>{
        const {viewport,canvas}=flowMapParts();
        if(canvas?.dataset.layout==='wide'&&viewport){
          flowMapScale=matchMedia('(orientation:landscape)').matches ? 0.58 : 0.72;
          updateFlowMapExtent(flowMapScale);
          viewport.scrollLeft=0;
          viewport.scrollTop=0;
        }else fitFlowMap();
      });
    }else if(opts.fit===true){
      requestAnimationFrame(()=>fitFlowMap());
    }
    if(activeFlowNodeId){
      if(firstMapView&&opts.fit!==false&&prefersFlowSteps()){
        requestAnimationFrame(()=>showFlowTip(activeFlowNodeId,{expanded:flowDetailsExpanded}));
      }else showFlowTip(activeFlowNodeId,{expanded:flowDetailsExpanded});
    }else hideFlowTip();
  }else{
    hideFlowTip();
    if(activeFlowNodeId) showFlowTip(activeFlowNodeId,{expanded:flowDetailsExpanded});
  }
  publishState();
  return true;
}
function resetProjectFlow(){
  const project=$('project');
  if(project) project.classList.remove('project-flow-mode');
  const flow=$('projectFlow');
  if(flow){ flow.inert=true; flow.setAttribute('aria-hidden','true'); }
  const stage=$('projectStage');
  if(stage) stage.inert=false;
  clearFlowActiveNode();
}
function openProjectFlow(opts={}){
  const p=currentProject();
  const project=$('project');
  if(!p||!p.flow||!project||!project.classList.contains('open')||project.classList.contains('project-flow-mode')) return;
  const canvas=projectCanvasEl();
  projectOverviewScroll=canvas?canvas.scrollTop:0;
  if(canvas) canvas.scrollTop=0;
  clearFlowActiveNode();
  project.classList.add('project-flow-mode');
  const flow=$('projectFlow');
  if(flow){ flow.inert=false; flow.setAttribute('aria-hidden','false'); }
  applyFlowMapLayout();
  if(flow) bindFlowMapTouchGestures(flow);
  const stage=$('projectStage');
  if(stage) stage.inert=true;
  flowViewExplicit=false;
  flowMapWasShown=false;
  flowHeaderOffset=0;
  flow.style.removeProperty('--flow-bar-offset');
  resetFlowMapZoom();
  setProjectFlowView(prefersFlowSteps()?'steps':'map',{explicit:false,fit:false});
  requestAnimationFrame(updateFlowContentInset);
  const alignFlowStart=()=>{
    const viewport=$('projectFlowViewport');
    if(!viewport) return;
    const first=p.flow.nodes.find(n=>n.id===p.flow.start)||p.flow.nodes[0];
    const center=first?first.y+75:viewport.scrollHeight/2;
    const max=Math.max(0,viewport.scrollHeight-viewport.clientHeight);
    viewport.scrollLeft=0;
    viewport.scrollTop=Math.max(0,Math.min(max,center-viewport.clientHeight*.60));
  };
  alignFlowStart();
  requestAnimationFrame(alignFlowStart);
  if(opts.syncRoute!==false) syncHash(`/projects/${p.id}/flow`);
  publishState();
  announce(t('project.process.announce',SITE_LOCALE,p.title));
  if(opts.focus!==false) setTimeout(()=>$('projectFlowBack')?.focus({preventScroll:true}),60);
}
function closeProjectFlow(opts={}){
  const project=$('project');
  if(!project||!project.classList.contains('project-flow-mode')) return;
  project.classList.remove('project-flow-mode');
  const flow=$('projectFlow');
  if(flow){ flow.inert=true; flow.setAttribute('aria-hidden','true'); }
  clearFlowActiveNode();
  const stage=$('projectStage');
  if(stage) stage.inert=false;
  const canvas=projectCanvasEl();
  if(canvas) canvas.scrollTop=projectOverviewScroll;
  if(opts.syncRoute!==false){
    const p=currentProject();
    if(p) syncHash(`/projects/${p.id}`);
  }
  publishState();
  if(opts.focus!==false) setTimeout(()=>$('projectStage')?.querySelector('[data-project-flow]')?.focus({preventScroll:true}),60);
}
function hideFlowTip(){
  const tip=$('projectFlowTip');
  if(tip){ tip.hidden=true; tip.innerHTML=''; }
}
function clearFlowActiveNode(){
  activeFlowNodeId=null;
  flowDetailsExpanded=false;
  hideFlowTip();
  document.querySelectorAll('#projectFlow [data-flow-node].is-active,#projectFlow [data-flow-node].is-related').forEach(el=>{
    el.classList.remove('is-active','is-related');
    el.setAttribute('aria-pressed','false');
  });
  document.querySelectorAll('#projectFlow .pw-flow-link.is-active,#projectFlow .pw-flow-spine.is-active').forEach(el=>el.classList.remove('is-active'));
  document.querySelectorAll('#projectFlow .pw-flow-step-toggle').forEach(button=>{
    button.setAttribute('aria-expanded','false');
    const details=$(button.getAttribute('aria-controls'));
    if(details) details.hidden=true;
  });
}
function positionFlowTip(nodeId){
  const tip=$('projectFlowTip'), stage=$('projectFlowStage'), node=document.querySelector(`#projectFlow .pw-flow-map-view [data-flow-node="${nodeId}"]`);
  if(!tip||!stage||!node||tip.hidden) return;
  const sr=stage.getBoundingClientRect(), nr=node.getBoundingClientRect();
  if(nr.width===0||nr.height===0) return;
  if(nr.bottom<sr.top||nr.top>sr.bottom||nr.right<sr.left||nr.left>sr.right){ tip.hidden=true; return; }
  const width=Math.min(340,sr.width-24);
  tip.style.width=`${width}px`;
  tip.style.left='0px'; tip.style.top='0px';
  const tr=tip.getBoundingClientRect();
  const nodeCenter=nr.left-sr.left+nr.width/2;
  const left=Math.max(12+tr.width/2,Math.min(sr.width-12-tr.width/2,nodeCenter));
  let top=nr.top-sr.top-tr.height-14;
  const header=$('projectFlow')?.querySelector('.pw-flow-bar');
  const dock=document.querySelector('#ainourPill');
  const headerBottom=header?.getBoundingClientRect().bottom-sr.top;
  const safeTop=prefersFlowSteps()&&Number.isFinite(headerBottom)?Math.max(8,headerBottom+10):8;
  if(top<safeTop) top=nr.bottom-sr.top+14;
  const dockTop=dock?.getBoundingClientRect().top-sr.top;
  const safeBottom=Number.isFinite(dockTop)&&dockTop>0?Math.min(sr.height-8,dockTop-10):sr.height-8;
  top=Math.max(safeTop,Math.min(safeBottom-tr.height,top));
  tip.style.left=`${left}px`;
  tip.style.top=`${top}px`;
  tip.style.transform='translateX(-50%)';
}
function showFlowTip(nodeId,opts={}){
  const p=currentProject();
  if(!p||!p.flow) return;
  const node=p.flow.nodes.find(n=>n.id===nodeId);
  if(!node) return;
  activeFlowNodeId=nodeId;
  flowDetailsExpanded=opts.expanded!==false;
  const neighbors=new Set();
  p.flow.connections.forEach(c=>{
    if(c.from===nodeId) neighbors.add(c.to);
    if(c.to===nodeId) neighbors.add(c.from);
  });
  document.querySelectorAll('#projectFlow .pw-flow-node,#projectFlow .pw-flow-step-toggle').forEach(el=>{
    const id=el.dataset.flowNode;
    el.classList.toggle('is-active',id===nodeId);
    el.classList.toggle('is-related',neighbors.has(id));
    el.setAttribute('aria-pressed',String(id===nodeId));
  });
  document.querySelectorAll('#projectFlow .pw-flow-link').forEach(path=>{
    const on=path.dataset.from===nodeId||path.dataset.to===nodeId;
    path.classList.toggle('is-active',on);
  });
  const spine=document.querySelector('#projectFlow .pw-flow-spine');
  if(spine) spine.classList.toggle('is-active',!!p.flow.spine&&nodeId===p.flow.spine.to);
  document.querySelectorAll('#projectFlow .pw-flow-step-toggle').forEach(button=>{
    const expanded=button.dataset.flowNode===nodeId&&flowDetailsExpanded;
    button.setAttribute('aria-expanded',String(expanded));
    const expandLabel=button.querySelector('.pw-flow-step-expand');
    if(expandLabel) expandLabel.innerHTML=`${t(expanded?'project.process.hide':'project.process.show',SITE_LOCALE)} <span aria-hidden="true">${expanded?'−':'＋'}</span>`;
    const details=$(button.getAttribute('aria-controls'));
    if(details) details.hidden=!expanded;
  });
  const tip=$('projectFlowTip');
  if(!tip) return;
  if(flowView==='map'){
    tip.innerHTML=`<span class="pw-flow-tip-kicker">${t('project.process.step',SITE_LOCALE)} ${escHTML(node.num)} / ${String(p.flow.nodes.length).padStart(2,'0')}</span><b>${escHTML(node.title)}</b><p>${escHTML(node.explanation)}</p>`;
    tip.hidden=false;
    requestAnimationFrame(()=>positionFlowTip(nodeId));
  }else{
    hideFlowTip();
    const stepNode=document.querySelector(`#projectFlow .pw-flow-steps-view [data-flow-node="${nodeId}"]`);
    if(stepNode) requestAnimationFrame(()=>scrollFlowStepIntoView(stepNode,'auto'));
  }
  if(opts.syncRoute) syncHash(`/projects/${p.id}/flow/${nodeId}`,{replace:!!opts.replaceRoute});
  publishState();
}
let suppressFlowClick=false;
function bindFlowMapTouchGestures(flow){
  const viewport=flow.querySelector('#projectFlowViewport');
  if(!viewport||viewport.dataset.touchGesturesBound==='true') return;
  viewport.dataset.touchGesturesBound='true';
  const pointers=new Map();
  let pan=null;
  let pinch=null;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const midpoint=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
  const focalAt=(point,scale)=>{
    const space=flow.querySelector('.pw-flow-map-space');
    const spaceRect=space.getBoundingClientRect();
    return {
      x:(point.x-spaceRect.left)/scale,
      y:(point.y-spaceRect.top)/scale
    };
  };
  viewport.addEventListener('pointerdown',event=>{
    if(event.pointerType!=='touch'||flowView!=='map') return;
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY});
    if(pointers.size===1){
      pan={id:event.pointerId,startX:event.clientX,startY:event.clientY,startLeft:viewport.scrollLeft,startTop:viewport.scrollTop,moved:false};
      pinch=null;
    }else if(pointers.size===2){
      const [a,b]=[...pointers.values()];
      const center=midpoint(a,b);
      pinch={distance:Math.max(1,distance(a,b)),scale:flowMapScale,focal:focalAt(center,flowMapScale)};
      pan=null;
      for(const id of pointers.keys()){
        try{ viewport.setPointerCapture(id); }catch{}
      }
    }
  },{passive:true});
  viewport.addEventListener('pointermove',event=>{
    const point=pointers.get(event.pointerId);
    if(!point) return;
    point.x=event.clientX;
    point.y=event.clientY;
    if(pointers.size>=2&&pinch){
      event.preventDefault();
      const [a,b]=[...pointers.values()];
      const currentDistance=Math.max(1,distance(a,b));
      const center=midpoint(a,b);
      setFlowMapZoom(pinch.scale*currentDistance/pinch.distance,center,pinch.focal);
      suppressFlowClick=true;
      return;
    }
    if(pan&&pan.id===event.pointerId){
      const dx=event.clientX-pan.startX;
      const dy=event.clientY-pan.startY;
      if(!pan.moved&&Math.hypot(dx,dy)>5){
        pan.moved=true;
        try{ viewport.setPointerCapture(event.pointerId); }catch{}
      }
      if(pan.moved){
        event.preventDefault();
        viewport.scrollLeft=pan.startLeft-dx;
        viewport.scrollTop=pan.startTop-dy;
        suppressFlowClick=true;
      }
    }
  },{passive:false});
  const finish=event=>{
    if(!pointers.has(event.pointerId)) return;
    const wasPinching=Boolean(pinch);
    const endedPan=pan?.id===event.pointerId&&pan.moved;
    pointers.delete(event.pointerId);
    if(wasPinching){
      pinch=null;
      suppressFlowClick=true;
      const remaining=[...pointers.entries()][0];
      if(remaining){
        const [id,point]=remaining;
        pan={id,startX:point.x,startY:point.y,startLeft:viewport.scrollLeft,startTop:viewport.scrollTop,moved:false};
      }else pan=null;
    }else if(endedPan) pan=null;
    if(!pointers.size) pan=null;
    if(wasPinching||endedPan) setTimeout(()=>{ suppressFlowClick=false; },0);
  };
  viewport.addEventListener('pointerup',finish,{passive:true});
  viewport.addEventListener('pointercancel',finish,{passive:true});
}
function effectiveOverviewCarousel(){
  return matchMedia('(max-width:760px), (pointer:coarse) and (max-width:1020px) and (max-height:540px)').matches;
}
function updateProjectOverviewPagination(){
  const stage=$('projectStage');
  const nav=$('projectOverviewPagination');
  if(!stage||!nav||!effectiveOverviewCarousel()) return;
  const panels=[...stage.querySelectorAll('.pw-overview-what,.pw-overview-challenges,.pw-overview-value')];
  const center=stage.getBoundingClientRect().left+stage.clientWidth/2;
  let active=0;
  let distance=Infinity;
  panels.forEach((panel,index)=>{
    const rect=panel.getBoundingClientRect();
    const next=Math.abs(rect.left+rect.width/2-center);
    if(next<distance){distance=next;active=index;}
  });
  nav.querySelectorAll('[data-overview-panel]').forEach((button,index)=>
    button.setAttribute('aria-pressed',String(index===active)));
}
function bindProjectFlowControls(){
  const root=$('project');
  if(!root||root.dataset.flowControlsBound==='true') return;
  root.dataset.flowControlsBound='true';
  root.addEventListener('click',e=>{
    const overviewButton=e.target.closest('[data-overview-panel]');
    if(overviewButton){
      e.preventDefault();
      const stage=$('projectStage');
      const selector={
        what:'.pw-overview-what',
        challenges:'.pw-overview-challenges',
        value:'.pw-overview-value'
      }[overviewButton.dataset.overviewPanel];
      const target=selector&&stage?.querySelector(selector);
      if(stage&&target){
        const stageRect=stage.getBoundingClientRect();
        const targetRect=target.getBoundingClientRect();
        stage.scrollTo({
          left:stage.scrollLeft+targetRect.left+targetRect.width/2-(stageRect.left+stage.clientWidth/2),
          behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'
        });
      }
      return;
    }
    if(suppressFlowClick&&e.target.closest('#projectFlowViewport')){
      suppressFlowClick=false;
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if(e.target.closest('[data-project-flow]')){ e.preventDefault(); openProjectFlow(); return; }
    if(e.target.closest('#projectFlowBack')){ e.preventDefault(); closeProjectFlow(); return; }
    const viewButton=e.target.closest('[data-flow-view-toggle]');
    if(viewButton){
      e.preventDefault();
      setProjectFlowView(viewButton.dataset.flowViewToggle);
      announce(t('project.process.viewAnnounce',SITE_LOCALE,viewButton.textContent.trim()));
      return;
    }
    const zoomButton=e.target.closest('[data-flow-zoom]');
    if(zoomButton){
      e.preventDefault();
      const mode=zoomButton.dataset.flowZoom;
      if(mode==='fit') fitFlowMap();
      else{
        const canvas=flowMapParts().canvas;
        canvas?.classList.add('ai-zoomed');
        setFlowMapZoom(flowMapScale*(mode==='in'?1.2:1/1.2));
      }
      return;
    }
    const related=e.target.closest('[data-flow-related-node]');
    if(related){
      e.preventDefault();
      const id=related.dataset.flowRelatedNode;
      showFlowTip(id,{syncRoute:true});
      const relatedNode=flow.querySelector(`[data-flow-surface="steps"] [data-flow-node="${id}"]`);
      if(relatedNode) scrollFlowStepIntoView(relatedNode,'smooth');
      return;
    }
    const node=e.target.closest('.pw-flow-map-view [data-flow-node],.pw-flow-steps-view [data-flow-node]');
    if(node){
      const id=node.dataset.flowNode;
      const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
      const isDisclosure=node.classList.contains('pw-flow-step-toggle');
      const wasExpanded=isDisclosure&&node.getAttribute('aria-expanded')==='true';
      if(flowView==='steps') scrollFlowStepIntoView(node,'smooth');
      else node.scrollIntoView({behavior:reduced?'auto':'smooth',block:'nearest',inline:'center'});
      const p=currentProject();
      const nodeRoute=p?apiNodeRoute(p.id,id):'';
      showFlowTip(id,{
        expanded:isDisclosure?!wasExpanded:true,
        syncRoute:Boolean(nodeRoute&&(currentRoute?.canonical||hashPath())!==nodeRoute)
      });
      return;
    }
    if(e.target.closest('#projectFlow')){
      clearFlowActiveNode();
      const p=currentProject();
      if(p) syncHash(`/projects/${p.id}/flow`,{replace:true});
      publishState();
    }
  });
  root.addEventListener('scroll',event=>{
    if(root.classList.contains('project-flow-mode')) updateFlowContentInset();
    if(event.target===$('projectStage')) updateProjectOverviewPagination();
  },{capture:true,passive:true});
  const flow=$('projectFlow');
  if(!flow) return;
  bindFlowMapTouchGestures(flow);
  flow.addEventListener('pointerover',e=>{
    if(e.pointerType==='touch'||prefersFlowSteps()) return;
    const node=e.target.closest('.pw-flow-map-view [data-flow-node],.pw-flow-steps-view [data-flow-node]');
    if(node) showFlowTip(node.dataset.flowNode,{
      expanded:node.classList.contains('pw-flow-step-toggle')
        ?node.getAttribute('aria-expanded')==='true'
        :true
    });
  });
  flow.addEventListener('pointerout',e=>{
    if(e.pointerType==='touch'||prefersFlowSteps()) return;
    const node=e.target.closest('.pw-flow-map-view [data-flow-node],.pw-flow-steps-view [data-flow-node]');
    if(!node) return;
    if(node.contains(e.relatedTarget)) return;
    if(document.activeElement===node) return;
    clearFlowActiveNode();
  });
  flow.addEventListener('focusin',e=>{
    const node=e.target.closest('.pw-flow-map-view [data-flow-node],.pw-flow-steps-view [data-flow-node]');
    if(node) showFlowTip(node.dataset.flowNode,{
      expanded:node.classList.contains('pw-flow-step-toggle')
        ?node.getAttribute('aria-expanded')==='true'
        :true
    });
  });
  flow.addEventListener('focusout',e=>{
    setTimeout(()=>{
      if(flow.contains(document.activeElement)&&document.activeElement.closest?.('.pw-flow-map-view [data-flow-node],.pw-flow-steps-view [data-flow-node]')) return;
      hideFlowTip();
    },0);
  });
  flow.addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      e.preventDefault();
      e.stopPropagation();
      closeProjectFlow();
      return;
    }
    if(flowView==='map'&&e.target.closest('#projectFlowViewport')&&['+','=','-','0'].includes(e.key)){
      e.preventDefault();
      if(e.key==='0') fitFlowMap();
      else{
        const canvas=flowMapParts().canvas;
        canvas?.classList.add('ai-zoomed');
        setFlowMapZoom(flowMapScale*(e.key==='-'?1/1.2:1.2));
      }
      return;
    }
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) return;
    const nodes=activeFlowNodes();
    if(!nodes.length) return;
    let index=nodes.indexOf(document.activeElement);
    e.preventDefault();
    e.stopPropagation();
    if(index<0) index=e.key==='ArrowLeft'||e.key==='ArrowUp'?0:-1;
    const next=e.key==='ArrowLeft'||e.key==='ArrowUp'?(index-1+nodes.length)%nodes.length:(index+1)%nodes.length;
    nodes[next].focus({preventScroll:false});
  });
  flow.addEventListener('scroll',()=>{
    if(flowView==='map'&&activeFlowNodeId) positionFlowTip(activeFlowNodeId);
  },true);
}
function updateProjectNav(){
  const n=PROJECTS.length;
  const idx=projectIndexFor(currentProjectId);
  const prev=PROJECTS[(idx-1+n)%n];
  const next=PROJECTS[(idx+1)%n];
  const count=$('projectCount');
  const prevBtn=$('projectPrev');
  const nextBtn=$('projectNext');
  if(count) count.textContent=`${pad(idx+1)} / ${pad(n)}`;
  if(prevBtn){
    prevBtn.setAttribute('aria-label',t('project.previousNamed',SITE_LOCALE,prev.title));
    prevBtn.title=`${t('project.previousNamed',SITE_LOCALE,prev.title)} (←)`;
  }
  if(nextBtn){
    nextBtn.setAttribute('aria-label',t('project.nextNamed',SITE_LOCALE,next.title));
    nextBtn.title=`${t('project.nextNamed',SITE_LOCALE,next.title)} (→)`;
  }
}
function navigateProject(dir){
  const n=PROJECTS.length;
  const idx=projectIndexFor(currentProjectId);
  const next=(idx+dir+n)%n;
  projectIndex=next;
  openProject(PROJECTS[next].id,{focusBack:false});
  announce(t('project.navigationAnnounce',SITE_LOCALE,PROJECTS[next].title,next+1,n));
}
let projectClosing=false;
let projectStageScale=1;
function canAnimateProject(){
  return window.innerWidth>1020&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
}
function resetProjectStageScale(){
  const stage=$('projectStage');
  projectStageScale=1;
  if(stage){ stage.style.transform=''; stage.style.transformOrigin=''; }
}
function sizeProjectHero(){
  const hero=$('projectHero');
  if(!hero) return;
  const frame=hero.querySelector('.pw-project-frame');
  if(!frame) return;
  const card=frame.querySelector('.os-card');
  const slot=$('projectHeroSlot');
  if(!card||!slot) return;
  const slotW=slot.clientWidth||frame.clientWidth||hero.clientWidth;
  if(!slotW) return;
  if($('project').classList.contains('project-has-overview')) card.style.removeProperty('height');
  const cs=getComputedStyle(card);
  const dw=parseFloat(cs.width)||388.8;
  const dh=parseFloat(cs.height)||540;
  const w=Math.min(slotW,dw);
  const scale=w/dw;
  frame.style.width=`${w.toFixed(2)}px`;
  frame.style.height=`${(dh*scale).toFixed(2)}px`;
  frame.style.setProperty('--pw-card-scale',String(scale));
  card.style.width=`${dw.toFixed(2)}px`;
  card.style.height=`${dh.toFixed(2)}px`;
  card.style.transform=`scale(${scale.toFixed(5)})`;
}
function fitProjectStage(){
  const stage=$('projectStage');
  if(!stage) return;
  sizeProjectHero();
  const active=currentProject();
  const prevTransition=stage.style.transition;
  stage.style.transition='none';
  resetProjectStageScale();
  void stage.offsetWidth;
  if(active&&active.overview&&window.innerWidth<=1020){
    stage.style.transition=prevTransition;
    return;
  }
  const cols=[document.getElementById('projectHeroSlot'),document.querySelector('.pw-middle'),document.querySelector('.pw-right')]
    .filter(c=>c&&c.getClientRects().length>0);
  if(!cols.length){
    stage.style.transition=prevTransition;
    return;
  }
  const stageTop=stage.getBoundingClientRect().top;
  const maxBottom=Math.max(...cols.map(c=>c.getBoundingClientRect().bottom));
  const targetBottom=window.innerHeight-(window.innerWidth<=1020?72:16);
  if(maxBottom>targetBottom&&targetBottom-stageTop>=260){
    const scale=Math.max(.55,Math.min(1,(targetBottom-stageTop)/(maxBottom-stageTop)));
    if(scale<.998){
      projectStageScale=scale;
      stage.style.transformOrigin='top center';
      stage.style.transform=`scale(${scale})`;
    }
  }
  void stage.offsetWidth;
  stage.style.transition=prevTransition;
}
const PROJECT_TEMPLATES={};
function primeProjectTemplates(){
  PROJECTS.forEach(p=>{
    const hero=document.createElement('template');
    hero.innerHTML=projectHeroHTML(p,p.id);
    applyTooltips(hero.content);
    const brief=document.createElement('template');
    brief.innerHTML=projectOverviewBriefHTML(p);
    applyTooltips(brief.content);
    const gallery=document.createElement('template');
    gallery.innerHTML=projectOverviewValueHTML(p);
    applyTooltips(gallery.content);
    const flow=document.createElement('template');
    flow.innerHTML=p.flow?projectFlowHTML(p):'';
    PROJECT_TEMPLATES[p.id]={hero,brief,gallery,flow};
  });
}
function mountProject(id,hideCta=false){
  const t=PROJECT_TEMPLATES[id];
  const p=projectById(id);
  const overviewTitle=$('projectOverviewTitle');
  const overviewTitleText=overviewTitle?.querySelector('h1');
  if(overviewTitle){
    overviewTitle.hidden=!p?.overview;
    if(overviewTitleText) overviewTitleText.textContent=p?.fullTitle||p?.title||'';
  }
  const overviewPagination=$('projectOverviewPagination');
  if(overviewPagination) overviewPagination.hidden=!p?.overview;
  $('projectMobileFlowSlot')?.replaceChildren();
  if(t){
    const heroFrag=t.hero.content.cloneNode(true);
    if(hideCta){
      const f=heroFrag.querySelector('.pw-project-frame');
      if(f) f.classList.add('cta-hidden');
    }
    $('projectHero').replaceChildren(heroFrag);
    $('projectBrief').replaceChildren(t.brief.content.cloneNode(true));
    $('projectGallery').replaceChildren(t.gallery.content.cloneNode(true));
    if(t.flow) $('projectFlow').replaceChildren(t.flow.content.cloneNode(true));
    else $('projectFlow').replaceChildren();
    return;
  }
  $('projectHero').innerHTML=projectHeroHTML(p,id);
  if(hideCta){
    const f=$('projectHero').querySelector('.pw-project-frame');
    if(f) f.classList.add('cta-hidden');
  }
  $('projectBrief').innerHTML=projectOverviewBriefHTML(p);
  $('projectGallery').innerHTML=projectOverviewValueHTML(p);
  if(p.flow) $('projectFlow').innerHTML=projectFlowHTML(p); else $('projectFlow').replaceChildren();
  applyTooltips($('projectHero'));
  applyTooltips($('projectBrief'));
  applyTooltips($('projectGallery'));
}
function positionProjectFlowCta(){
  const project=$('project');
  const footer=project?.querySelector('.pw-overview-foot');
  if(!footer) return;
  const slot=$('projectBrief')?.querySelector('[data-mobile-flow-slot]');
  const landscapeSlot=$('projectMobileFlowSlot');
  const value=$('projectGallery')?.querySelector('.pw-overview-value');
  const compactLandscape=matchMedia('(orientation:landscape) and (min-width:560px) and (max-width:1020px) and (max-height:540px)').matches;
  const touchTabletLandscape=matchMedia('(orientation:landscape) and (pointer:coarse) and (min-width:1021px) and (max-width:1280px) and (max-height:900px)').matches;
  const compactPhone=matchMedia('(max-width:760px)').matches;
  const target=(compactLandscape||touchTabletLandscape||compactPhone)&&landscapeSlot
    ?landscapeSlot
    :window.innerWidth<=1020&&slot?slot:value;
  if(target&&footer.parentElement!==target) target.append(footer);
}
function resetProjectWorkspace(p){
  document.querySelectorAll('.pw-overview-body').forEach(el=>{ el.scrollTop=0; });
  const canvas=projectCanvasEl();
  if(canvas) canvas.scrollTop=0;
  const stage=$('projectStage');
  if(stage) stage.scrollLeft=0;
  updateProjectOverviewPagination();
}
let prewarmedId=null;
let prewarmKey='';
let prewarmTimer=null;
function prewarmProject(id){
  if(!id||$('project').classList.contains('open')||projectClosing) return;
  const key=`${window.innerWidth}x${window.innerHeight}`;
  if(prewarmedId===id&&prewarmKey===key&&$('projectHero').childElementCount) return;
  mountProject(id);
  fitProjectStage();
  prewarmedId=id;
  prewarmKey=`${window.innerWidth}x${window.innerHeight}`;
}
function schedulePrewarm(id){
  if(prewarmTimer) clearTimeout(prewarmTimer);
  const target=()=>id||(deck==='projects'?PROJECT_CARDS[activeIndex()].id:null);
  prewarmTimer=setTimeout(()=>{
    const next=target();
    if(next) prewarmProject(next);
  },320);
}
function animateProjectCardIn(fromRect){
  const slot=$('projectHeroSlot');
  if(!slot||!fromRect){ $('project').classList.remove('entering'); return; }
  slot.getAnimations().forEach(a=>a.cancel());
  const to=slot.getBoundingClientRect();
  if(!to.width||!to.height){ $('project').classList.remove('entering'); return; }
  const dx=fromRect.left-to.left;
  const dy=fromRect.top-to.top;
  const sx=fromRect.width/to.width;
  const sy=fromRect.height/to.height;
  const s=projectStageScale||1;
  const start=`translate(${dx/s}px, ${dy/s}px) scale(${sx/s}, ${sy/s})`;
  slot.style.opacity='';
  slot.style.transformOrigin='top left';
  slot.style.transform=start;
  const left=document.querySelector('.pw-left');
  const card=document.querySelector('.pw-project-card');
  if(left){
    left.getAnimations().forEach(a=>a.cancel());
    left.style.transform='translateZ(0) rotateY(0deg)';
    left.animate([
      {transform:'translateZ(0) rotateY(0deg)'},
      {transform:'translateZ(-34px) rotateY(16deg)'}
    ],{duration:PROJECT_FLIGHT_MS,easing:PROJECT_OPEN_EASE});
  }
  if(card){
    card.getAnimations().forEach(a=>a.cancel());
    card.style.borderRadius='30px';
    card.animate([{borderRadius:'30px'},{borderRadius:'38px'}],{duration:PROJECT_FLIGHT_MS,easing:PROJECT_OPEN_EASE});
  }
  requestAnimationFrame(()=>{
    slot.getAnimations().forEach(a=>a.cancel());
    const anim=slot.animate([
      {transform:start,opacity:1},
      {transform:'translate(0, 0) scale(1, 1)',opacity:1}
    ],{duration:PROJECT_FLIGHT_MS,easing:PROJECT_OPEN_EASE});
    anim.onfinish=()=>{
      slot.style.transform='';
      slot.style.transformOrigin='';
      if(left) left.style.transform='';
      if(card) card.style.borderRadius='';
      $('project').classList.remove('entering');
    };
  });
}
function openProject(id,opts={}){
  const focusBack=opts.focusBack!==false;
  const p=projectById(id);
  if(!p) return;
  const wasOpen=$('project').classList.contains('open');
  const activeEl=projectDeckCard(id)||document.querySelector('.os-card.pos-0[data-deck="projects"]');
  const fromRect=!wasOpen&&activeEl?activeEl.getBoundingClientRect():null;
  const willAnimate=!opts.noFlight&&!wasOpen&&canAnimateProject()&&!!activeEl;
  currentProjectId=id;
  projectIndex=projectIndexFor(id);
  const prewarmHit=!wasOpen&&prewarmedId===id&&prewarmKey===`${window.innerWidth}x${window.innerHeight}`;
  if(!prewarmHit) mountProject(id, wasOpen);
  resetProjectFlow();
  resetProjectWorkspace(p);
  $('project').classList.toggle('project-has-overview',!!p.overview);
  $('project').dataset.project=p.id;
  updateProjectOverviewPagination();
  positionProjectFlowCta();
  $('project').classList.toggle('entering',willAnimate);
  $('project').classList.add('open');
  $('project').setAttribute('aria-hidden','false');
  document.body.classList.add('project-open');
  $('project').scrollTop=0;
  fitProjectStage();
  const frame=$('projectHero').querySelector('.pw-project-frame');
  if(frame){
    if(wasOpen){
      frame.classList.add('cta-hidden');
    } else {
      frame.classList.remove('cta-hidden');
      requestAnimationFrame(()=>frame.classList.add('cta-hidden'));
    }
  }
  updateProjectNav();
  setActiveNav('projects');
  if(opts.syncRoute!==false) syncHash(`/projects/${id}`);
  syncA11y();
  if(willAnimate){
    animateProjectCardIn(fromRect);
    requestAnimationFrame(()=>updateCards());
  } else {
    $('project').classList.remove('entering');
    updateCards();
  }
  if(focusBack) setTimeout(()=>$('projectBack').focus({preventScroll:true}),40);
}
function closeProject(opts={}){
  const overlay=$('project');
  if(!overlay.classList.contains('open')||projectClosing) return;
  const restoreFocus=opts.restoreFocus!==false;
  const flowWasOpen=overlay.classList.contains('project-flow-mode');
  if(flowWasOpen) closeProjectFlow({focus:false,syncRoute:false});
  if(!opts.keepRoute) syncHash('/projects');
  const finish=()=>{
    const slot=$('projectHeroSlot');
    if(slot){
      slot.getAnimations().forEach(a=>a.cancel());
      slot.style.transform='';
      slot.style.transformOrigin='';
      slot.style.opacity='';
    }
    const left=document.querySelector('.pw-left');
    const card=document.querySelector('.pw-project-card');
    if(left){ left.getAnimations().forEach(a=>a.cancel()); left.style.transform=''; }
    if(card){ card.getAnimations().forEach(a=>a.cancel()); card.style.borderRadius=''; }
    overlay.classList.remove('open','closing','entering','project-flow-mode','project-has-overview');
    delete overlay.dataset.project;
    overlay.setAttribute('aria-hidden','true');
    document.body.classList.remove('project-open','project-reveal','project-closing');
    resetProjectStageScale();
    resetProjectFlow();
    prewarmedId=null;
    prewarmKey='';
    projectClosing=false;
    syncA11y();
    publishState();
    schedulePrewarm(deck==='projects'?PROJECT_CARDS[activeIndex()].id:null);
    setActiveNav(deckNavName());
    if(restoreFocus) setTimeout(()=>{
      const activeEl=projectDeckCard(currentProjectId)||document.querySelector('.os-card.pos-0[data-deck="projects"]');
      if(activeEl) activeEl.focus({preventScroll:true});
    },30);
  };
  if(!opts.silent) announce(t('project.backDeckAnnounce',SITE_LOCALE));
  if(opts.immediate||flowWasOpen||!canAnimateProject()){ finish(); return; }
  const slot=$('projectHeroSlot');
  const target=projectDeckCard(currentProjectId)||document.querySelector('.os-card.pos-0[data-deck="projects"]');
  if(!slot||!target){ finish(); return; }
  const current=getComputedStyle(slot).transform;
  slot.getAnimations().forEach(a=>a.cancel());
  slot.style.transform=current==='none'?'':current;
  slot.style.opacity='';
  const left=document.querySelector('.pw-left');
  const card=document.querySelector('.pw-project-card');
  let leftStart='translateZ(-34px) rotateY(16deg)';
  if(left){
    const cur=getComputedStyle(left).transform;
    left.getAnimations().forEach(a=>a.cancel());
    if(cur!=='none') left.style.transform=cur;
    leftStart=cur==='none'?'translateZ(0) rotateY(0deg)':cur;
  }
  let radiusStart='38px';
  if(card){
    const cur=getComputedStyle(card).borderRadius;
    card.getAnimations().forEach(a=>a.cancel());
    card.style.borderRadius=cur;
    radiusStart=cur||'38px';
  }
  const from=slot.getBoundingClientRect();
  const to=target.getBoundingClientRect();
  if(!from.width||!to.width){ finish(); return; }
  projectClosing=true;
  overlay.classList.remove('entering');
  overlay.classList.add('closing');
  document.body.classList.add('project-closing','project-reveal');
  const dx=to.left-from.left;
  const dy=to.top-from.top;
  const sx=to.width/from.width;
  const sy=to.height/from.height;
  const s=projectStageScale||1;
  slot.style.transformOrigin='top left';
  const startTransform=current==='none'?'translate(0, 0) scale(1, 1)':current;
  const endTransform=`translate(${dx/s}px, ${dy/s}px) scale(${sx/s}, ${sy/s})`;
  if(left){
    left.animate([
      {transform:leftStart},
      {transform:'translateZ(0) rotateY(0deg)'}
    ],{duration:PROJECT_FLIGHT_MS,easing:PROJECT_CLOSE_EASE,fill:'forwards'});
  }
  if(card){
    card.animate([
      {borderRadius:radiusStart},
      {borderRadius:'30px'}
    ],{duration:PROJECT_FLIGHT_MS,easing:PROJECT_CLOSE_EASE,fill:'forwards'});
  }
  const anim=slot.animate([
    {transform:startTransform},
    {transform:endTransform}
  ],{duration:PROJECT_FLIGHT_MS,easing:PROJECT_CLOSE_EASE,fill:'forwards'});
  anim.onfinish=finish;
}


/* ---------- toast ---------- */
let toastTimer;
function showToast(message){
  const toast=$('toast');
  toast.textContent=message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>toast.classList.remove('show'),3200);
}

/* ---------- routes ---------- */
let routeApplying=false, pendingRoute=null, appliedPath=null;

function rawHashPath(){
  const h=location.hash||'';
  if(!h||!h.startsWith('#/')) return null;
  return h.slice(1);
}
function hashPath(){
  const raw=rawHashPath();
  return raw?normalizePath(raw):null;
}
function syncHash(path,{replace=false}={}){
  if(routeApplying||!path) return;
  const parsed=parseRoute(path);
  const target=parsed?parsed.canonical:normalizePath(path);
  if(hashPath()===target){
    appliedPath=target;
    if(parsed) currentRoute=parsed;
    publishState();
    return;
  }
  try{
    history[replace?'replaceState':'pushState'](null,'','#'+target);
  }catch(e){
    location.hash=target;
    return;
  }
  appliedPath=target;
  currentRoute=parsed||null;
  routeNotFound=!parsed;
  publishState();
}
function openProjectRoute(route){
  const id=route.projectId;
  const overlay=$('project');
  const isOpen=overlay.classList.contains('open');
  if(isOpen&&currentProjectId===id){
    if(route.name==='flow'){
      if(!overlay.classList.contains('project-flow-mode')) openProjectFlow({syncRoute:false,focus:false});
      if(route.nodeId) showFlowTip(route.nodeId,{replaceRoute:true});
      else clearFlowActiveNode();
    }else if(overlay.classList.contains('project-flow-mode')){
      closeProjectFlow({focus:false,syncRoute:false});
    }
    return;
  }
  resetToHomeChrome();
  openProjectDeck(id,{syncRoute:false});
  openProject(id,{noFlight:true,syncRoute:false,focusBack:false});
  if(route.name==='flow') openProjectFlow({syncRoute:false,focus:false});
  if(route.nodeId) showFlowTip(route.nodeId,{replaceRoute:true});
}
function applyRoute(input){
  const parsed=parseRoute(input);
  const requested=(input.startsWith('#')?input.slice(1):input).replace(/\/+$/,'')||'/home';
  if(!parsed){
    routeNotFound=true;
    try{ history.replaceState(null,'','#/home'); }catch(e){}
    if(!entered){
      pendingRoute='/home';
      appliedPath='/home';
      currentRoute=parseRoute('/home');
      publishState();
      return;
    }
    goHome();
    appliedPath='/home';
    currentRoute=parseRoute('/home');
    showToast('That link is not available. Showing Home.');
    publishState();
    return;
  }
  routeNotFound=false;
  if(parsed.canonical!==requested){
    try{ history.replaceState(null,'','#'+parsed.canonical); }catch(e){}
  }
  if(!entered){
    pendingRoute=parsed.canonical;
    currentRoute=parsed;
    publishState();
    return;
  }
  routeApplying=true;
  try{
    if(parsed.name==='home') goHome();
    else if(parsed.name==='me') goMe({view:'intro'});
    else if(parsed.name==='brain') goMe({view:'brain'});
    else if(parsed.name==='journey') goAboutSection(parsed.chapterId||null);
    else if(parsed.name==='quickView') openQuickView('professional',{syncRoute:false,restoreFocus:false});
    else if(parsed.name==='caseStudy') openQuickView('caseStudy',{syncRoute:false,restoreFocus:false});
    else if(parsed.name==='projects') goProjects();
    else if(parsed.name==='project'||parsed.name==='flow') openProjectRoute(parsed);
    else if(parsed.name==='contact') goContact({force:true});
  }finally{
    routeApplying=false;
  }
  appliedPath=parsed.canonical;
  currentRoute=parsed;
  publishState();
}
function applyCurrentPath(){
  const raw=rawHashPath()||'/home';
  if(raw===appliedPath&&currentRoute) return;
  applyRoute(raw);
}
let routeTimer=null;
function scheduleRouteApply(){
  if(routeApplying) return;
  clearTimeout(routeTimer);
  routeTimer=setTimeout(applyCurrentPath,30);
}
window.addEventListener('popstate',scheduleRouteApply);
window.addEventListener('hashchange',scheduleRouteApply);

let programmaticNavigation = false;
let navigationIntent = 0;
function afterNavigationFrames(operation){
  const intent = ++navigationIntent;
  const hash = location.hash;
  const assistant = programmaticNavigation;
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(intent!==navigationIntent||location.hash!==hash) return;
    if(assistant) withAssistantNavigation(operation);
    else operation();
  }));
}

document.addEventListener('pointerdown', event=>{
  if(!event.target.closest?.('#ainourPill, #ainourPanel')) navigationIntent++;
}, true);

function withAssistantNavigation(operation){
  const previous = programmaticNavigation;
  programmaticNavigation = true;
  try { return operation(); }
  finally { programmaticNavigation = previous; }
}

function buildAppState(){
  const route=currentRoute||parseRoute(appliedPath||hashPath()||'/home')||parseRoute('/home');
  const projectEl=$('project');
  const aboutEl=$('aboutView');
  const projectOpen=!!projectEl&&projectEl.classList.contains('open');
  const flowOpen=projectOpen&&projectEl.classList.contains('project-flow-mode');
  const aboutIsOpen=!!aboutEl&&aboutEl.classList.contains('open');
  const journeyIsOpen=aboutIsOpen&&$('aboutDetail')?.classList.contains('is-visible');
  const transitionActive=aboutClosing||projectClosing||document.body.classList.contains('about-closing')||document.body.classList.contains('project-closing');
  let transitionType=null;
  if(aboutClosing) transitionType='about-close';
  else if(projectClosing) transitionType='project-close';
  else if(document.body.classList.contains('about-reveal')) transitionType='about-open';
  else if(document.body.classList.contains('project-reveal')) transitionType='project-open';
  return {
    ...initialState,
    apiVersion:'1.0.0',
    ready:document.body.classList.contains('ready'),
    route:{path:route.canonical,name:route.name,section:route.section},
    section:route.section,
    home:{deck,activeCard:activeCard()?.type||null,activeCardId:activeCard()?.id||null,index:activeIndex()},
    about:{open:aboutIsOpen,view:journeyIsOpen?'professional':aboutIsOpen?mePanelView:'intro',chapterId:journeyIsOpen?professionalChapterId:null,closing:aboutClosing},
    quickView:{open:quickViewOpen,kind:quickViewKind},
    project:{open:projectOpen,id:projectOpen?currentProjectId:null,view:flowOpen?'flow':'overview',nodeId:projectOpen?activeFlowNodeId:null,flowView:flowOpen?flowView:null,closing:projectClosing},
    contact:{open:mode==='contact'},
    environment:{index:0,name:'Alpine Dawn'},
    motion:{reduced:matchMedia('(prefers-reduced-motion: reduce)').matches},
    transition:{active:transitionActive,type:transitionType},
    navigationSource:programmaticNavigation?'assistant':'visitor',
    notFound:routeNotFound
  };
}
function publishState(){
  try{
    appStore.replace(buildAppState());
    presentationController?.sync();
  }catch(error){
    console.error('NourOS could not publish state',error);
  }
}

/* ---------- entry ---------- */
const WELCOME_DELAY_MS=300;
function showIntroGreeting(){
  if(entered||introStarted) return;
  introStarted=true;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const show=()=>{
    if(entered) return;
    document.body.classList.add('intro-greeting');
    announce(t('intro.announce',SITE_LOCALE));
  };
  if(reduced) show();
  else setTimeout(show,WELCOME_DELAY_MS);
}
function finishIntro(){
  if(entered) return;
  entered=true;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const screen=$('enterScreen');
  document.body.classList.remove('intro-frozen');
  if(screen){
    screen.classList.add('done');
    screen.inert=true;
    screen.setAttribute('aria-hidden','true');
  }
  document.body.classList.add('intro-reveal','ready');
  syncA11y();
  announce(t('app.ready',SITE_LOCALE));
  const main=$('mainContent');
  if(main) setTimeout(()=>main.focus({preventScroll:true}),reduced?0:120);
  if(pendingRoute){
    const path=pendingRoute;
    pendingRoute=null;
    setTimeout(()=>{
      if(hashPath()===path) applyCurrentPath();
    },reduced?0:420);
  }
  setTimeout(()=>document.body.classList.remove('intro-reveal','intro-greeting'),reduced?0:1500);
}

/* ---------- boot ---------- */
document.body.classList.add('intro-frozen');
initViewportGeometry();
if($('introPositioning')) $('introPositioning').textContent=PROFILE_POSITIONING_COPY;
if($('introProof')) $('introProof').textContent=PROFILE_PROOF_COPY;
buildMotes();
buildCards();
renderDots();
updateDeckChrome();
initLocalConditions();
updateCards();
updateProjectNav();
setActiveNav('home');
applyTooltips(document);
renderAboutMePanel('intro',{animate:false});
bindAboutMeWorkspace();
const rawInitial=rawHashPath();
const initialPath=rawInitial?normalizePath(rawInitial):'/home';
const initialRoute=parseRoute(initialPath);
if(!initialRoute){
  try{ history.replaceState(null,'','#/home'); }catch(e){}
  appliedPath='/home';
  currentRoute=parseRoute('/home');
  routeNotFound=true;
  pendingRoute=null;
  setTimeout(()=>showToast('That link is not available. Showing Home.'),1200);
}else{
  if(initialRoute.canonical!==rawInitial||!rawInitial){
    try{ history.replaceState(null,'','#'+initialRoute.canonical); }catch(e){}
  }
  currentRoute=initialRoute;
  if(initialRoute.canonical==='/home'){
    appliedPath='/home';
    pendingRoute=null;
  }else{
    appliedPath=null;
    pendingRoute=initialRoute.canonical;
  }
}
announce(t('app.loading',SITE_LOCALE));
document.addEventListener('click', event => {
  const button = event.target.closest?.('#introChoices [data-explore]');
  if (!button || entered) return;
  event.preventDefault();
  event.stopPropagation();
  if (button.dataset.explore === 'ai') {
    window.dispatchEvent(new CustomEvent('ainour:explore'));
  } else if (button.dataset.explore === 'quick-view') {
    pendingRoute='/professional-overview';
    try{ history.pushState(null,'','#/professional-overview'); }
    catch{ location.hash='/professional-overview'; }
  } else {
    window.dispatchEvent(new CustomEvent('ainour:independent'));
  }
  finishIntro();
}, true);
if(RESUME_AFTER_LOCALE_CHANGE) finishIntro();
else showIntroGreeting();
function warmProjectArt(){
  const urls=[...new Set(PROJECTS.map(p=>p.cover))];
  urls.forEach(src=>{
    const img=new Image();
    img.decoding='async';
    img.onload=()=>{ if(img.decode) img.decode().catch(()=>{}); };
    img.src=src;
  });
}
primeProjectTemplates();
bindProjectFlowControls();
warmProjectArt();
schedulePrewarm(PROJECT_CARDS[0].id);

$('NavMe').addEventListener('click',()=>goHome());
$('NavQuickView').addEventListener('click',()=>goQuickView());
$('NavProjects').addEventListener('click',goProjects);
$('NavContact').addEventListener('click',goContact);
$('projectNavMe').addEventListener('click',()=>goHome());
$('projectNavProjects').addEventListener('click',goProjects);
$('projectNavContact').addEventListener('click',goContact);
$('aboutBack').addEventListener('click',()=>closeAbout());
$('aboutNavMe').addEventListener('click',()=>goHome());
$('aboutNavProjects').addEventListener('click',goProjects);
$('aboutNavContact').addEventListener('click',goContact);
$('deckPrev').addEventListener('click',()=>navCard(-1));
$('deckNext').addEventListener('click',()=>navCard(1));
$('contactClose').addEventListener('click',closeContact);
$('visitorBriefClose').addEventListener('click',()=>goHome());
$('projectBack').addEventListener('click',closeProject);
$('projectPrev').addEventListener('click',()=>navigateProject(-1));
$('projectNext').addEventListener('click',()=>navigateProject(1));


// swipe / drag on the deck
$('carousel').addEventListener('pointerdown',e=>{
  if(mode!=='home'||!document.body.classList.contains('ready')) return;
  if(usesMobileDeckCarousel()) return;
  if(e.target.closest('.card-body')||e.target.closest('button,a')) return;
  drag={x:e.clientX,y:e.clientY,moved:false};
});
window.addEventListener('pointermove',e=>{
  if(!drag) return;
  if(Math.abs(e.clientX-drag.x)>8||Math.abs(e.clientY-drag.y)>8) drag.moved=true;
},{passive:true});
window.addEventListener('pointerup',e=>{
  if(!drag) return;
  const dx=e.clientX-drag.x;
  const moved=drag.moved;
  drag=null;
  if(moved&&Math.abs(dx)>55){
    navCard(dx<0?1:-1);
    suppressClick=true;
    setTimeout(()=>suppressClick=false,80);
  }
});
window.addEventListener('pointercancel',()=>{ drag=null; });

// keyboard
document.addEventListener('keydown',e=>{
  const target=e.target;
  const typing=target instanceof Element&&target.closest('input,textarea,select,[contenteditable="true"]');
  if(!typing&&entered&&e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){
    const navMap={Digit1:goHome,Digit2:goProjects,Digit3:goContact};
    if(navMap[e.code]){ e.preventDefault(); navMap[e.code](); return; }
  }
  if(typing) return;
  if(quickViewOpen){
    if(e.key==='Escape'){ e.preventDefault(); goHome(); return; }
    if(e.key==='Tab'){
      const overlay=$('visitorBrief');
      const focusable=[...overlay.querySelectorAll('a[href],button:not([disabled]),[tabindex]:not([tabindex="-1"])')]
        .filter(element=>element.getClientRects().length&&!element.closest('[inert]'));
      const first=focusable[0],last=focusable.at(-1);
      if(!focusable.includes(document.activeElement)){
        e.preventDefault();
        (e.shiftKey?last:first)?.focus();
      }else if(e.shiftKey&&document.activeElement===first){ e.preventDefault(); last?.focus(); }
      else if(!e.shiftKey&&document.activeElement===last){ e.preventDefault(); first?.focus(); }
    }
    return;
  }
  if(aboutOpen){
    if(e.key==='Escape'){
      e.preventDefault();
      if($('aboutDetail').classList.contains('is-visible')) closeAbout();
      else if(mePanelView!=='intro'){
        resetAboutMeWorkspace();
        $('aboutMeContent')?.querySelector('[data-me-brain]')?.focus({preventScroll:true});
      }
      else closeAbout();
    }
    return;
  }
  if(document.body.classList.contains('project-closing')) return;
  if($('project').classList.contains('open')){
    if($('project').classList.contains('project-flow-mode')){
      if(e.key==='Escape'){ e.preventDefault(); closeProjectFlow(); return; }
      if(e.key==='ArrowLeft'||e.key==='ArrowRight') return;
    }
    if(e.key==='Escape'){ e.preventDefault(); closeProject(); return; }
    if(e.key==='ArrowLeft'){ e.preventDefault(); navigateProject(-1); return; }
    if(e.key==='ArrowRight'){ e.preventDefault(); navigateProject(1); return; }
    return;
  }
  if(e.key==='Escape'){
    if(document.body.dataset.mode==='contact') closeContact();
    return;
  }
  if(document.body.dataset.mode==='home'&&document.body.classList.contains('ready')){
    if(e.key==='ArrowLeft'){ e.preventDefault(); navCard(-1); }
    if(e.key==='ArrowRight'){ e.preventDefault(); navCard(1); }
  }
});

// pointer parallax on the environment
document.addEventListener('pointermove',e=>{
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.documentElement.style.setProperty('--px',(e.clientX/innerWidth-.5).toFixed(3));
  document.documentElement.style.setProperty('--py',(e.clientY/innerHeight-.5).toFixed(3));
},{passive:true});

let projectFitTimer=null;
let lastCompactDeckLayout=usesCompactDeckLayout();
window.addEventListener('resize',()=>{
  if(usesMobileDeckCarousel()){
    deckCarouselResizeIndex=deckCarouselResizeIndex??activeIndex();
    deckCarouselTargetIndex=deckCarouselResizeIndex;
    deckCarouselStartIndex=null;
    if(deckCarouselScrollTimer) clearTimeout(deckCarouselScrollTimer);
    deckCarouselScrollTimer=0;
  }
  if(projectFitTimer) clearTimeout(projectFitTimer);
  projectFitTimer=setTimeout(()=>{
    const compactDeckLayout=usesCompactDeckLayout();
    if(compactDeckLayout!==lastCompactDeckLayout){
      lastCompactDeckLayout=compactDeckLayout;
      renderDots();
      updateCards();
      syncA11y();
    }
    if(usesMobileDeckCarousel()){
      const index=deckCarouselResizeIndex??activeIndex();
      deckCarouselResizeIndex=null;
      requestAnimationFrame(()=>scrollDeckCardIntoView(index,'instant'));
    }else deckCarouselResizeIndex=null;
    if($('project').classList.contains('open')) positionProjectFlowCta();
    if($('project').classList.contains('open')&&!document.body.classList.contains('project-closing')) fitProjectStage();
    if($('project').classList.contains('project-flow-mode')&&!flowViewExplicit){
      const preferred=prefersFlowSteps()?'steps':'map';
      if(preferred!==flowView) setProjectFlowView(preferred,{explicit:false,fit:preferred==='map'});
    }
    if($('project').classList.contains('project-flow-mode')){
      if(applyFlowMapLayout()){
        resetFlowMapZoom();
        if(flowView==='map') requestAnimationFrame(()=>fitFlowMap());
      }
      updateFlowContentInset();
    }
    if(aboutOpen&&!aboutClosing){
      sizeAboutCard();
      placeAboutStack();
    }
  },140);
});

syncA11y();

/* ---------- NourOS command API ---------- */
function apiBusy(){
  return aboutClosing||projectClosing||
    document.body.classList.contains('about-closing')||
    document.body.classList.contains('project-closing');
}
function apiOpenProject(id,{syncRoute=true,noFlight=false}={}){
  resetToHomeChrome();
  openProjectDeck(id,{syncRoute:false});
  openProject(id,{syncRoute,noFlight,focusBack:false});
}
function apiNodeRoute(id,nodeId){
  return `/projects/${id}/flow${nodeId?`/${nodeId}`:''}`;
}
function apiNavigateTo(section){
  if(section==='home') goHome();
  else if(section==='me') goMe({view:'intro'});
  else if(section==='brain') goMe({view:'brain'});
  else if(section==='journey') goProfessional();
  else if(section==='projects') goProjects();
  else if(section==='contact') goContact({force:true});
  else return false;
  return true;
}
function apiShowProjectCard(projectId){
  resetToHomeChrome();
  openProjectDeck(projectId,{syncRoute:false});
  syncHash('/projects');
  publishState();
  return true;
}
function apiOpenProjectFlow(projectId,nodeId){
  const overlay=$('project');
  if(!overlay.classList.contains('open')||currentProjectId!==projectId) apiOpenProject(projectId,{syncRoute:false,noFlight:true});
  if(!overlay.classList.contains('project-flow-mode')) openProjectFlow({syncRoute:false,focus:false});
  if(nodeId) {
    showFlowTip(nodeId,{syncRoute:false});
    revealMapNode(projectId,nodeId);
  } else {
    clearFlowActiveNode();
  }
  syncHash(apiNodeRoute(projectId,nodeId));
  publishState();
  return true;
}
function apiShowFlowNode(projectId,nodeId){
  const overlay=$('project');
  const sameProject=overlay.classList.contains('open')&&currentProjectId===projectId;
  if(!sameProject) apiOpenProject(projectId,{syncRoute:false,noFlight:true});
  if(!overlay.classList.contains('project-flow-mode')) openProjectFlow({syncRoute:false,focus:false});
  showFlowTip(nodeId,{syncRoute:false});
  revealMapNode(projectId,nodeId);
  syncHash(apiNodeRoute(projectId,nodeId),{replace:true});
  publishState();
  return true;
}

function revealMapNode(projectId,nodeId){
  const intent=navigationIntent;
  requestAnimationFrame(()=>{
    if(intent!==navigationIntent||currentProjectId!==projectId||activeFlowNodeId!==nodeId||flowView!=='map') return;
    const {viewport}=flowMapParts();
    const node=viewport?.querySelector(`.pw-flow-node[data-flow-node="${nodeId}"]`);
    if(!node) return;
    const rect=node.getBoundingClientRect();
    const frame=viewport.getBoundingClientRect();
    if(rect.left>=frame.left&&rect.right<=frame.right&&rect.top>=frame.top&&rect.bottom<=frame.bottom) return;
    viewport.scrollLeft+=(rect.left+rect.right-frame.left-frame.right)/2;
    viewport.scrollTop+=(rect.top+rect.bottom-frame.top-frame.bottom)/2;
    if(activeFlowNodeId===nodeId) showFlowTip(nodeId,{syncRoute:false});
  });
}

presentationController=createPresentationController({
  navigateTo:section=>withAssistantNavigation(()=>apiNavigateTo(section)),
  showProjectCard:id=>withAssistantNavigation(()=>apiShowProjectCard(id)),
  openProject(projectId){ withAssistantNavigation(()=>apiOpenProject(projectId,{syncRoute:true,noFlight:true})); return true; },
  openProjectFlow:(id,node)=>withAssistantNavigation(()=>apiOpenProjectFlow(id,node)),
  closeProjectFlow(){ withAssistantNavigation(()=>closeProjectFlow({syncRoute:true,focus:false})); return true; },
  showFlowNode:(id,node)=>withAssistantNavigation(()=>apiShowFlowNode(id,node)),
  setFlowView(view){ return withAssistantNavigation(()=>setProjectFlowView(view,{fit:view==='map'})); },
  showFlowOverview(){
    return withAssistantNavigation(()=>{
      if($('projectFlow').dataset.view!=='map') setProjectFlowView('map',{fit:false});
      return fitFlowMap({whole:true});
    });
  },
  setFlowZoom(scale,targetId){ return zoomProjectFlow(scale,targetId); },
  getFlowScale(){ return flowMapScale; },
  resetFlowZoom(){ return resetFlowMapZoom(); },
  scrollFlowStep(nodeId){
    const node=document.querySelector(`#projectFlow .pw-flow-steps-view [data-flow-node="${nodeId}"]`);
    return node?scrollFlowStepIntoView(node):false;
  },
  clearFlowNode(){ return withAssistantNavigation(()=>{ clearFlowActiveNode(); publishState(); return true; }); },
  openJourneyChapter(chapterId){ withAssistantNavigation(()=>goProfessional(chapterId)); return true; },
  openContact(){ withAssistantNavigation(()=>goContact({force:true})); return true; },
  getState:buildAppState,
  isReducedMotion:()=>matchMedia('(prefers-reduced-motion: reduce)').matches
});

const commandApi=installCommandApi({
  isBusy:apiBusy,
  navigateTo:section=>withAssistantNavigation(()=>apiNavigateTo(section)),
  showProjectCard:id=>withAssistantNavigation(()=>apiShowProjectCard(id)),
  openProject(projectId){
    withAssistantNavigation(()=>apiOpenProject(projectId));
    return true;
  },
  openProjectFlow:(id,node)=>withAssistantNavigation(()=>apiOpenProjectFlow(id,node)),
  highlightFlowNode:(id,node)=>withAssistantNavigation(()=>apiShowFlowNode(id,node)),
  openJourneyChapter(chapterId){
    withAssistantNavigation(()=>goProfessional(chapterId));
    return true;
  },
  openContact(){
    withAssistantNavigation(()=>goContact({force:true}));
    return true;
  },
  goBack(){
    if(history.length>1) history.back();
    else goHome();
    return true;
  },
  getPresentationTargets(options){ return presentationController?.getTargets(options)||{targets:[]}; },
  getPresentationTarget(targetId){ return presentationController?.getTarget(targetId)||null; },
  getTargetForElement(element){ return presentationController?.getTargetForElement(element)||null; },
  applyPresentationAction(action){ return presentationController?.applyAction(action)||{ok:false,error:'PRESENTATION_UNAVAILABLE'}; },
  cancelPresentationActions(){ presentationController?.cancelPending(); },
  waitForPresentationTarget(targetId){ return presentationController?.waitForTarget(targetId)||Promise.resolve(false); },
  getPresentationState(){ return presentationController?.getState()||null; }
},appStore);
