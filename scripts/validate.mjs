import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROJECTS, PROJECT_BY_ID } from '../src/data/projects.js';
import { PROFESSIONAL_CHAPTERS } from '../src/data/journey.js';
import { SCENES } from '../src/data/environments.js';
import { parseRoute, normalizePath, routeForSection } from '../src/app/routes.js';
import { localizedProjects, localizedJourney } from '../src/i18n/content.js';
import { renderNupaCaseStudy, renderProfessionalQuickView } from '../src/app/visitor-experience.js';
import { PROJECT_EVIDENCE } from '../src/data/project-evidence.js';
import { NUPA_CASE_STUDY } from '../src/data/case-study.js';
import { CAREER_FACTS, PROFILE_PROOF, PROFILE_PROOF_FR } from '../src/data/professional-facts.js';
import { presentationSummary } from '../src/ai-nour/presentation-copy.js';
import { createStore, initialState } from '../src/app/store.js';
import { createCommandApi, API_VERSION } from '../src/app/commands.js';
import { loadConfig } from '../ai-nour/src/config.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const failures=[];
const passes=[];
let checked=0;

function check(name,condition,details=''){
  checked++;
  if(condition) passes.push(name);
  else failures.push(details?`${name}: ${details}`:name);
}
function read(file){ return fs.readFileSync(path.join(root,file),'utf8'); }
function exists(file){ return fs.existsSync(path.join(root,file)); }
const productionWrangler = read('ai-nour/wrangler.production.toml');
const wranglerStringVar = (name) => productionWrangler.match(new RegExp(`^${name}\\s*=\\s*"([^"]*)"$`, 'm'))?.[1];
const productionRuntime = loadConfig({
  APP_ENV: 'production',
  BETA_ACCESS_REQUIRED: 'true',
  ADMIN_ENABLED: 'false',
  TEXT_PROVIDER: 'mock',
  LIVE_PROVIDER: 'mock',
  ...(wranglerStringVar('LIVE_VOICE') && { LIVE_VOICE: wranglerStringVar('LIVE_VOICE') }),
  ...(wranglerStringVar('LIVE_SESSION_SECONDS') && { LIVE_SESSION_SECONDS: wranglerStringVar('LIVE_SESSION_SECONDS') }),
  ...(wranglerStringVar('MAX_LIVE_SESSION_SECONDS') && { MAX_LIVE_SESSION_SECONDS: wranglerStringVar('MAX_LIVE_SESSION_SECONDS') })
});

/* ---------- data contracts ---------- */
const retiredIds=['waterair','afuntime','academia','chefskiss','trackit'];
const legacyProjectKeys=['brief','system','demonstrations','visual','technology','impact'];
check('exactly five projects',PROJECTS.length===5,`found ${PROJECTS.length}`);
check('project ids are unique',new Set(PROJECTS.map(p=>p.id)).size===PROJECTS.length);
check('project numbers are 01–05',PROJECTS.map(p=>p.num).join(',')==='01,02,03,04,05');
check('retired projects are not public',PROJECTS.every(p=>!retiredIds.includes(p.id)));
const brainProject=PROJECT_BY_ID.knowledge;
check('B.R.A.I.N. uses the supplied connection image as the card cover',brainProject?.cover==='assets/cards/connection.png'&&exists(brainProject.cover)&&/knowledge graph/i.test(brainProject.coverAlt));
const providedProjectCovers={acquisition:'assets/cards/crm2.webp',h2ops:'assets/cards/dispatch.jpeg',communications:'assets/cards/call.webp'};
check('customer acquisition, dispatch and communications use their supplied images',Object.entries(providedProjectCovers).every(([id,cover])=>PROJECT_BY_ID[id]?.cover===cover&&exists(cover)));
for(const project of PROJECTS){
  for(const key of ['id','num','title','project','category','description','cover','coverAlt']){
    check(`${project.id} has ${key}`,typeof project[key]==='string'&&project[key].length>0);
  }
  check(`${project.id} has no legacy fields`,legacyProjectKeys.every(key=>!(key in project)),JSON.stringify(Object.keys(project)));
  check(`${project.id} has capabilities`,Array.isArray(project.capabilities)&&project.capabilities.length>0);
  check(`${project.id} has overview`,!!project.overview);
  check(`${project.id} has flow`,!!project.flow);
  if(project.overview){
    for(const key of ['whatItIs','challenges','value','cta']){
      check(`${project.id} overview has ${key}`,project.overview[key]!=null);
    }
    check(`${project.id} contribution`,!!project.overview.contribution);
  }
  if(project.flow){
    const ids=new Set(project.flow.nodes.map(n=>n.id));
    check(`${project.id} flow ids unique`,ids.size===project.flow.nodes.length);
    check(`${project.id} flow start exists`,!project.flow.start||ids.has(project.flow.start));
    check(`${project.id} flow connections valid`,project.flow.connections.every(c=>ids.has(c.from)&&ids.has(c.to)));
    check(`${project.id} flow has labels`,Array.isArray(project.flow.labels));
  }
  check(`${project.id} cover exists`,exists(project.cover.split('?')[0]),project.cover);
}

/* ---------- professional evidence and claim boundaries ---------- */
for(const project of PROJECTS){
  const evidence=PROJECT_EVIDENCE[project.id];
  check(`${project.id} has an evidence record`,!!evidence,project.id);
  if(!evidence) continue;
  check(`${project.id} evidence status is source-described`,evidence.status==='source-described',evidence.status);
  check(`${project.id} does not claim measured outcomes`,evidence.outcomesMeasured===false);
  check(`${project.id} has no unauthorized artifact`,Array.isArray(evidence.artifacts)&&evidence.artifacts.length===0);
  check(`${project.id} evidence note is bilingual and distinct`,
    typeof evidence.note.en==='string'&&evidence.note.en.length>80&&
    typeof evidence.note.fr==='string'&&evidence.note.fr.length>80&&
    evidence.note.en!==evidence.note.fr);
  check(`${project.id} evidence sources exist`,evidence.sourceRefs.length>0&&evidence.sourceRefs.every(exists));
  check(`${project.id} value list contains no measured metric`,
    project.overview.value.every(item=>!/\$\s?\d|\d+(?:\.\d+)?\s?%/.test(item)));
}
check('the evidence catalog covers exactly the five public projects',
  Object.keys(PROJECT_EVIDENCE).length===5&&PROJECTS.every(project=>PROJECT_EVIDENCE[project.id]));
check('project evidence is rendered in the overview value panel',
  /projectEvidenceFor/.test(read('src/app/immersive.js'))&&
  /pw-overview-evidence/.test(read('src/app/immersive.js'))&&
  /pw-overview-evidence/.test(read('src/styles/app.css')));
check('the project value heading frames impact and keeps the evidence boundary explicit',
  read('src/i18n/site-locale.js').includes("'project.overview.value': 'Why it matters'")&&
  read('src/i18n/site-locale.js').includes("'project.overview.value': 'Pourquoi c’est important'")&&
  read('src/i18n/site-locale.js').includes("'project.overview.role': 'My role'"));

check('public career facts are centralized for the résumé and site surfaces',
  PROFILE_PROOF.includes(CAREER_FACTS.individualSales.value)&&
  PROFILE_PROOF.includes(CAREER_FACTS.associatesCoached.value)&&
  PROFILE_PROOF_FR.includes(CAREER_FACTS.individualSales.frValue)&&
  PROFESSIONAL_CHAPTERS.flatMap(chapter=>chapter.milestones||[]).some(({value})=>value===CAREER_FACTS.teamSalesGrowth.value)&&
  PROFESSIONAL_CHAPTERS.flatMap(chapter=>chapter.milestones||[]).some(({value})=>value===CAREER_FACTS.qualifiedLeads.value));
check('presentation summaries preserve the approved release boundary',
  /release preparation/.test(presentationSummary('communications','en'))&&
  !/testing and release\./.test(presentationSummary('communications','en'))&&
  /préparation du lancement/.test(presentationSummary('communications','fr')));
check('résumé remains available and is a non-empty PDF',
  exists('assets/Nour_Chkair-Resume.pdf')&&
  fs.readFileSync(path.join(root,'assets/Nour_Chkair-Resume.pdf')).subarray(0,5).toString()==='%PDF-'&&
  fs.statSync(path.join(root,'assets/Nour_Chkair-Resume.pdf')).size>10_000);

check('Nupa case study stays a separate section rather than a sixth project',
  NUPA_CASE_STUDY.decision==='separate-section'&&PROJECTS.length===5&&
  NUPA_CASE_STUDY.route==='/case-study/nour-os-nupa');
check('Nupa case study has the required public-safe sections in both languages',
  NUPA_CASE_STUDY.en.sections.length>=6&&NUPA_CASE_STUDY.en.sections.length===NUPA_CASE_STUDY.fr.sections.length&&
  NUPA_CASE_STUDY.en.sections.every(([heading,body])=>heading.length>10&&body.length>80)&&
  NUPA_CASE_STUDY.fr.sections.every(([heading,body])=>heading.length>10&&body.length>80));
const caseStudyText=[...NUPA_CASE_STUDY.en.sections,...NUPA_CASE_STUDY.fr.sections]
  .map(([heading,body])=>`${heading} ${body}`).join(' ');
check('Nupa case study covers architecture, presentation, contact, spending and evidence limits',
  /architecture/i.test(caseStudyText)&&/navigation|presentation/i.test(caseStudyText)&&
  /contact/i.test(caseStudyText)&&/spending|budget|dépenses/i.test(caseStudyText)&&
  /evidence|preuves/i.test(caseStudyText)&&/limits|limites/i.test(caseStudyText));
check('Nupa case study records owner-confirmed deployment and avoids measured or current-live claims',
  NUPA_CASE_STUDY.ownerApproved===true&&
  /developed and deployed/i.test(caseStudyText)&&/développé et déployé/i.test(caseStudyText)&&
  /current availability|disponibilité actuelle/i.test(caseStudyText)&&
  /No measured visitor outcome|Aucun résultat de visite mesuré/i.test(`${NUPA_CASE_STUDY.en.sourceNote} ${NUPA_CASE_STUDY.fr.sourceNote}`)&&
  !/\$\s?\d|\d+(?:\.\d+)?\s?%/.test(caseStudyText));
check('Nupa case study source references exist',NUPA_CASE_STUDY.sourceRefs.length>=6&&NUPA_CASE_STUDY.sourceRefs.every(exists));

const corpus=JSON.parse(read('ai-nour/src/knowledge/corpus.json'));
const corpusIds=new Set(corpus.chunks.map(({id})=>id));
check('knowledge corpus includes evidence chunks for all five projects',
  PROJECTS.every(project=>corpusIds.has(`${project.id}:evidence`)));
check('knowledge corpus includes the Nupa architecture and boundary sections',
  NUPA_CASE_STUDY.en.sections.every((_,index)=>corpusIds.has(`case-study:nupa:${index}`)));
check('knowledge corpus and entities share a content hash',
  corpus.contentHash===JSON.parse(read('ai-nour/src/knowledge/entities.json')).contentHash);

check('six journey chapters',PROFESSIONAL_CHAPTERS.length===6,`found ${PROFESSIONAL_CHAPTERS.length}`);
check('journey ids unique',new Set(PROFESSIONAL_CHAPTERS.map(c=>c.id)).size===PROFESSIONAL_CHAPTERS.length);
for(const chapter of PROFESSIONAL_CHAPTERS){
  for(const key of ['id','num','label','title','period']){
    check(`chapter ${chapter.id} has ${key}`,typeof chapter[key]==='string'&&chapter[key].length>0);
  }
  check(`chapter ${chapter.id} has paragraphs`,Array.isArray(chapter.paragraphs)&&chapter.paragraphs.length>0);
  check(`chapter ${chapter.id} has no visual field`,!('visual' in chapter));
}
const frenchProjects=localizedProjects('fr');
const frenchJourney=localizedJourney('fr');
check('French project set preserves all five projects',frenchProjects.length===5&&frenchProjects.every((project,index)=>project.id===PROJECTS[index].id));
check('French journey preserves all six chapters',frenchJourney.chapters.length===6&&frenchJourney.chapters.every((chapter,index)=>chapter.id===PROFESSIONAL_CHAPTERS[index].id));
check('French project workflows localize their labels',frenchProjects.every((project,index)=>project.flow.labels.every((label,labelIndex)=>typeof label.text==='string'&&label.text!==PROJECTS[index].flow.labels[labelIndex]?.text)));
check('French journey chapters have localized labels',frenchJourney.chapters.every(chapter=>chapter.label!=='Entering'&&chapter.label!=='Sales & Leadership'&&chapter.label!=='Commercial'&&chapter.label!=='Perspective'&&chapter.label!=='Business & Tech'&&chapter.label!=='Direction'));

check('four environments',SCENES.length===4,`found ${SCENES.length}`);
for(const scene of SCENES) check(`scene asset exists: ${scene.img}`,exists(scene.img),scene.img);
for(const portrait of ['assets/portraits/nour-about.jpg','assets/portraits/nour-contact.jpg']){
  check(`portrait exists: ${portrait}`,exists(portrait));
}

/* ---------- routes ---------- */
const routes=[
  ['/home','home','home','/home'],
  ['/me','me','me','/me'],
  ['/me/brain','brain','me','/me/brain'],
  ['/journey','journey','journey','/journey'],
  [`/journey/${PROFESSIONAL_CHAPTERS[0].id}`,'journey','journey',`/journey/${PROFESSIONAL_CHAPTERS[0].id}`],
  ['/projects','projects','projects','/projects'],
  [`/projects/${PROJECTS[0].id}`,'project','projects',`/projects/${PROJECTS[0].id}`],
  [`/projects/${PROJECTS[0].id}/flow`,'flow','projects',`/projects/${PROJECTS[0].id}/flow`],
  [`/projects/${PROJECTS[0].id}/flow/${PROJECTS[0].flow.nodes[0].id}`,'flow','projects',`/projects/${PROJECTS[0].id}/flow/${PROJECTS[0].flow.nodes[0].id}`],
  ['/contact','contact','contact','/contact'],
  ['/professional-overview','quickView','quickView','/professional-overview'],
  ['/case-study/nour-os-nupa','caseStudy','caseStudy','/case-study/nour-os-nupa']
];
for(const [input,name,section,canonical] of routes){
  const parsed=parseRoute(input);
  check(`route ${input}`,!!parsed&&parsed.name===name&&parsed.section===section&&parsed.canonical===canonical,JSON.stringify(parsed));
}
check('legacy /about alias',normalizePath('/about')==='/me');
check('legacy /professional alias',normalizePath('/professional')==='/journey');
check('overview and Nupa case-study aliases resolve to the new canonical routes',
  normalizePath('/overview')==='/professional-overview'&&
  parseRoute('/case-study/nupa')?.canonical==='/case-study/nour-os-nupa');
check('retired Read routes rejected',parseRoute('/read')===null&&parseRoute('/read/experience')===null&&parseRoute('/simple')===null&&parseRoute('/simple/experience')===null&&normalizePath('/simple')==='/simple');
check('invalid project route rejected',parseRoute('/projects/not-a-project')===null);
check('invalid flow node rejected',parseRoute(`/projects/${PROJECTS[0].id}/flow/not-a-node`)===null);
check('invalid chapter route rejected',parseRoute('/journey/not-a-chapter')===null);
check('section route helper',routeForSection('home')==='/home'&&routeForSection('journey',{chapterId:'entry'})==='/journey/entry');
check('Quick View routes do not replace the existing professional Journey alias',
  parseRoute('/professional')?.canonical==='/journey'&&parseRoute('/professional-overview')?.name==='quickView');

/* ---------- visitor experience ---------- */
for(const locale of ['en','fr']){
  const quickView=renderProfessionalQuickView(locale);
  const caseStudy=renderNupaCaseStudy(locale);
  const routeLinks=[...quickView.matchAll(/href="#(\/[^"]+)"/g)].map(([,route])=>route);
  const caseLinks=[...caseStudy.matchAll(/href="#(\/[^"]+)"/g)].map(([,route])=>route);
  check(`${locale} Quick View renders positioning, milestones and résumé access`,
    quickView.includes(locale==='fr'?'Aperçu professionnel':'Professional Quick View')&&
    quickView.includes(locale==='fr'?'Nour Chkair':'Nour Chkair')&&
    quickView.includes('Nour_Chkair-Resume.pdf')&&
    quickView.includes('visitorBriefAchievements')&&quickView.includes('visitorBriefProjects'));
  check(`${locale} Quick View routes resolve through the canonical route table`,
    routeLinks.length>=10&&routeLinks.every(route=>parseRoute(route)));
  check(`${locale} Nupa case study links to first-party journeys and accurately states boundaries`,
    caseStudy.includes('visitorBriefCase0')&&caseStudy.includes('visitorBriefCase5')&&
    /No measured visitor outcome|Aucun résultat de visite mesuré/.test(caseStudy)&&
    caseLinks.length===4&&caseLinks.every(route=>parseRoute(route)));
}
check('visitor entry offers independent browsing and Explore with Nupa before optional Nupa',
  /data-explore="independent"/.test(read('index.html'))&&
  !/data-explore="quick-view"/.test(read('index.html'))&&
  /data-explore="ai"/.test(read('index.html')));
check('first-visit choices are exposed to assistive technology until entry completes',
  /class="enter-screen" id="enterScreen">/.test(read('index.html'))&&
  /screen\.inert=true;\s*screen\.setAttribute\('aria-hidden','true'\)/.test(read('src/app/immersive.js')));
check('Quick View is a modal dialog with hidden/inert initial state and a focus trap',
  /id="visitorBrief"[^>]*role="dialog"[^>]*aria-modal="true"[^>]*inert/.test(read('index.html'))&&
  /if\(quickViewOpen\)[\s\S]*?e\.key==='Tab'/.test(read('src/app/immersive.js'))&&
  /visitor-brief-overlay\.open/.test(read('src/styles/visitor-experience.css')));
check('Quick View reliably focuses its heading when opened without stealing focus inside the dialog',
  /function focusQuickViewHeading\(\)\{[\s\S]*?overlay\.contains\(document\.activeElement\)[\s\S]*?visitorBriefTitle[\s\S]*?\}/.test(read('src/app/immersive.js'))&&
  /requestAnimationFrame\(\(\)=>requestAnimationFrame\(focusQuickViewHeading\)\);[\s\S]*?setTimeout\(focusQuickViewHeading,180\);[\s\S]*?setTimeout\(focusQuickViewHeading,600\)/.test(read('src/app/immersive.js')));
check('closing Quick View restores focus to a visible trigger or the main content',
  /function goHome\(\)\{[\s\S]*?quickViewReturn=quickViewOpen\?quickViewReturnFocus:null;[\s\S]*?\$\(\'mainContent\'\);[\s\S]*?focusTarget\?\.focus/.test(read('src/app/immersive.js')));

/* ---------- build artefacts ---------- */
const buildFiles=['_headers','index.html','spatial2.html','404.html','favicon.svg','robots.txt','sitemap.xml'];
for(const file of buildFiles) check(`build file exists: ${file}`,exists(file));
const indexHTML=read('index.html');
const redirectHTML=read('spatial2.html');
const pagesHeaders=read('_headers');
check('index uses module entry',/<script type="module" src="src\/main\.js(?:\?[^"]*)?"><\/script>/.test(indexHTML));
check('index has no inline simple view',!indexHTML.includes('simpleView')&&!indexHTML.includes('simple-view'));
check('index has no legacy project system',!indexHTML.includes('projectSystem')&&!indexHTML.includes('data-project-stage'));
check('named scroll regions expose supported accessibility roles',
  /id="aboutDetailBody" role="group"[^>]*aria-label="My Journey details"/.test(indexHTML)&&
  /id="ainourThread" role="log"[^>]*aria-label="Conversation messages"/.test(read('src/ai-nour/companion.js')));
check('index has favicon',indexHTML.includes('rel="icon"')&&indexHTML.includes('favicon.svg'));
check('index has canonical URL and absolute Open Graph and Twitter previews',
  /<link rel="canonical" href="https:\/\/nourchkair\.com\/">/.test(indexHTML)&&
  /property="og:url" content="https:\/\/nourchkair\.com\/"/.test(indexHTML)&&
  /property="og:image" content="https:\/\/nourchkair\.com\/assets\/portraits\/nour-about\.jpg"/.test(indexHTML)&&
  /name="twitter:image" content="https:\/\/nourchkair\.com\/assets\/portraits\/nour-about\.jpg"/.test(indexHTML));
check('index structured data identifies only the public person and website',
  (() => {
    const block=indexHTML.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
    try {
      const graph=JSON.parse(block)?.['@graph']||[];
      const person=graph.find(item=>item['@type']==='Person');
      const website=graph.find(item=>item['@type']==='WebSite');
      return person?.name==='Nour Chkair'&&person?.url==='https://nourchkair.com/'&&
        person?.sameAs?.includes('https://ca.linkedin.com/in/nour-chkair')&&
        person?.sameAs?.includes('https://github.com/Nourchkair')&&
        website?.url==='https://nourchkair.com/'&&website?.inLanguage?.includes('en')&&website?.inLanguage?.includes('fr');
    } catch { return false; }
  })());
check('legal pages provide canonical, social, and bilingual description metadata',
  ['privacy','terms'].every(page=>{
    const html=read(`${page}/index.html`);
    return html.includes(`https://nourchkair.com/${page}/`)&&
      html.includes('property="og:title"')&&html.includes('property="og:description"')&&
      html.includes('name="twitter:description"')&&
      html.includes('data-site-description-copy="legal.')&&
      read('src/i18n/site-locale.js').includes(`'legal.${page==='privacy'?'privacy':'terms'}Description'`);
  }));
check('generated sitemap follows canonical slash URLs and avoids hash-router paths',
  /<loc>https:\/\/nourchkair\.com\/<\/loc>/.test(read('sitemap.xml'))&&
  /<loc>https:\/\/nourchkair\.com\/privacy\/<\/loc>/.test(read('sitemap.xml'))&&
  /<loc>https:\/\/nourchkair\.com\/terms\/<\/loc>/.test(read('sitemap.xml'))&&
  !read('sitemap.xml').includes('#/'));
check('Cloudflare Pages headers protect scripts, framing, transport, referrers and microphone scope',
  /Content-Security-Policy:/.test(pagesHeaders)&&
  /script-src 'self'/.test(pagesHeaders)&&
  !/script-src[^;\n]*(?:'unsafe-inline'|'unsafe-eval'|\*)/.test(pagesHeaders)&&
  /connect-src[^;\n]*https:\/\/api\.nourchkair\.com[^;\n]*wss:\/\/api\.nourchkair\.com[^;\n]*https:\/\/generativelanguage\.googleapis\.com[^;\n]*wss:\/\/generativelanguage\.googleapis\.com/.test(pagesHeaders)&&
  /media-src 'self' blob:/.test(pagesHeaders)&&/worker-src 'self' blob:/.test(pagesHeaders)&&
  /Strict-Transport-Security: max-age=31536000/.test(pagesHeaders)&&
  /X-Content-Type-Options: nosniff/.test(pagesHeaders)&&/X-Frame-Options: DENY/.test(pagesHeaders)&&
  /Referrer-Policy: no-referrer/.test(pagesHeaders)&&
  /Permissions-Policy: camera=\(\), microphone=\(self\), geolocation=\(\)/.test(pagesHeaders));
check('index has skip link',indexHTML.includes('class="skip-link"'));
check('index has no archive scripts',!/archive\/|three\.module|os-app2\.js/.test(indexHTML));
check('intro language pill removed',!indexHTML.includes('intro-language-toggle'));
check('Read navigation removed',!indexHTML.includes('readViewBtn')&&!indexHTML.includes('data-nav="reading"')&&!indexHTML.includes('#/read'));
check('language controls remain outside intro',indexHTML.includes('id="desktopLanguageToggle"')&&indexHTML.includes('mobile-navigation-language'));
const siteLocaleSource=read('src/i18n/site-locale.js');
const localeResolver=siteLocaleSource.match(/export function getSiteLocale\(\) \{([\s\S]*?)\n\}/)?.[1]||'';
check('English is default unless this session explicitly selects a language',/sessionStorage\.getItem\(SESSION_LOCALE_KEY\)/.test(localeResolver)&&/return 'en';/.test(localeResolver)&&!/localStorage/.test(localeResolver)&&/sessionStorage\.setItem\(SESSION_LOCALE_KEY, selected\)/.test(siteLocaleSource));
const immersiveSource=read('src/app/immersive.js');
const layoutStyles=read('src/styles/base.css')+read('src/styles/app.css')+read('src/styles/mobile-foundation.css');
check('card dots remain without the drag hint',indexHTML.includes('id="cardDots"')&&!indexHTML.includes('swipe-hint')&&!siteLocaleSource.includes("'nav.dragHint'"));
check('hide-deck control and minimal mode are removed',!indexHTML.includes('quickMinimalToggle')&&!indexHTML.includes('utility-dock')&&!/quickMinimalToggle|utilityDock|enterMinimal|exitMinimal|updateMinimalToggle|minimal/.test(immersiveSource)&&!/body\.minimal|utility-dock|utility-quick/.test(layoutStyles));
check('open Nupa panel and draft restore after a locale switch',siteLocaleSource.includes('ainour-resume-panel-after-locale-change')&&siteLocaleSource.includes('ainour-draft-after-locale-change')&&/if \(resumePanelAfterLocaleChange\) \{[\s\S]*?els\.input\.value = draftAfterLocaleChange;[\s\S]*?void openPanel\(\{ focus: false \}\);/.test(read('src/ai-nour/companion.js')));
check('Read page source and output removed',!exists('read.html')&&!exists('src/reading/render.js')&&!exists('src/styles/reading.css')&&!exists('src/i18n/reading-boot.js'));
check('spatial2 redirects with hash',redirectHTML.includes('location.hash')&&redirectHTML.includes('location.replace'));
check('404 returns visitors to the portfolio',read('404.html').includes('href="index.html#/home"')&&!read('404.html').includes('read.html'));
check('immersive Me and Selected Work expose French equivalents',read('src/app/immersive.js').includes('ABOUT_ME_INTRO_FR')&&read('src/app/immersive.js').includes('SELECTED_WORK_DESCRIPTION_FR'));
check('voice capture requires enabled metadata after anonymous session initialization',/await init\(\{ silent: true, consentIntent: tour \? 'explore' : 'voice' \}\)[\s\S]+flags\?\.live_enabled !== true[\s\S]+getUserMedia\(micConstraints\(\)\)/.test(read('src/ai-nour/companion.js')));
check('Nupa client is public on deployed origins while local development keeps the beta gate',/const PUBLIC_ACCESS = !LOCAL;/.test(read('src/ai-nour/companion.js')));
check('Contact centers the first-party form with meeting and message switches',/data-contact-switch="booking"/.test(indexHTML)&&/data-contact-switch="inquiry"/.test(indexHTML)&&/contact\.book/.test(indexHTML)&&/contact\.message/.test(indexHTML)&&/contact-workflow-switch/.test(indexHTML)&&/contact-form-column/.test(indexHTML)&&/contact-utility-links/.test(indexHTML)&&!/contact-portrait/.test(indexHTML)&&indexHTML.includes('https://github.com/Nourchkair'));
check('Contact résumé is a quiet bilingual direct download',indexHTML.includes('href="assets/Nour_Chkair-Resume.pdf"')&&indexHTML.includes('download="Nour_Chkair-Resume.pdf"')&&siteLocaleSource.includes("'contact.resume': 'Download résumé'")&&siteLocaleSource.includes("'contact.resume': 'Télécharger mon CV'")&&exists('assets/Nour_Chkair-Resume.pdf')&&exists('dist/assets/Nour_Chkair-Resume.pdf'));
check('Contact mounts a standalone receptionist controller without depending on Nupa',/contact-receptionist\.js/.test(read('src/main.js'))&&/createReceptionistController/.test(read('src/ai-nour/contact-receptionist.js'))&&/\/api\/contact\/session/.test(read('src/ai-nour/contact-receptionist.js')));
check('standalone Contact routes are separately gated and delegate to shared CRM actions',/publicContactEnabled/.test(read('ai-nour/src/config.js'))&&/crm\.prepare/.test(read('ai-nour/src/routes/contact.js'))&&/crm\.execute/.test(read('ai-nour/src/routes/contact.js'))&&/PUBLIC_CONTACT_ENABLED = "true"/.test(read('ai-nour/wrangler.production.toml')));
check('Contact has a concise, submission-level privacy notice without a pre-consent screen',!/contactConsent|Before you continue/.test(indexHTML)&&/addContactProcessingNotice/.test(read('src/ai-nour/receptionist-ui.js'))&&/submissionAccepted/.test(read('src/ai-nour/contact-receptionist.js'))&&/normalizeContactConsent/.test(read('ai-nour/src/routes/contact.js'))&&!siteLocaleSource.includes('contact.consentDisclosure'));
check('dock uses one contextual send/stop action and hides controls with the hidden attribute',read('src/ai-nour/companion.js').includes('els.send.hidden = !typing && !stoppable;')&&read('src/ai-nour/companion.js').includes("els.send.type = stoppable ? 'button' : 'submit';")&&read('src/ai-nour/companion.css').includes('.ainour-compose-btn[hidden],\n.ainour-pill-action[hidden] { display: none; }'));

/* ---------- CSS cleanup ---------- */
const appCSS=read('src/styles/app.css');
const baseCSS=read('src/styles/base.css');
const deadSelectors=['pw-brief','pw-system','pw-stage-btn','pw-evidence','pw-component','pw-tech','pw-fold','ja-','journey-art'];
for(const token of deadSelectors){
  check(`dead CSS removed: ${token}`,!appCSS.includes(token)&&!baseCSS.includes(token));
}
check('CSS below former size',appCSS.length<130000&&baseCSS.length<60000,`${appCSS.length}/${baseCSS.length} bytes`);
check('opened project hero shows title and category without a description',/identityOnly:true/.test(immersiveSource)&&/role="heading" aria-level="2"/.test(immersiveSource)&&appCSS.includes('#project .pw-project-frame .project-identity-card .card-body{display:none!important}')&&appCSS.includes('#project .pw-project-frame .project-identity-card .card-caption{display:flex!important}'));

/* ---------- archive separation ---------- */
check('archive exists',exists('archive'));
check('retired project data archived',exists('archive/data/retired-projects.json'));
check('legacy experiments archived',exists('archive/experiments'));
check('legacy assets archived',exists('archive/assets'));
const activeAssets=[];
(function walk(dir){
  for(const entry of fs.readdirSync(path.join(root,dir),{withFileTypes:true})){
    const rel=path.join(dir,entry.name).replaceAll(path.sep,'/');
    if(entry.isDirectory()) walk(rel); else activeAssets.push(rel);
  }
})('assets');
check('active asset set stays bounded with the résumé and responsive image variants',activeAssets.length<=29,`${activeAssets.length} files`);
check('retired covers not active',activeAssets.every(file=>!/(waterair|afuntime|academia|chefskiss|trackit)\./.test(file)));

/* ---------- dist allowlist ---------- */
if(exists('dist')){
  for(const file of buildFiles) check(`dist has ${file}`,exists(`dist/${file}`));
  for(const forbidden of ['archive','tests','docs','scripts','node_modules','results','artifacts','tools','ai-nour','.github']){
    check(`dist excludes ${forbidden}`,!exists(`dist/${forbidden}`));
  }
  check('dist excludes removed Read page',!exists('dist/read.html'));
  check('dist excludes removed Read source',!exists('dist/src/reading')&&!exists('dist/src/styles/reading.css')&&!exists('dist/src/i18n/reading-boot.js'));
  check('dist includes runtime app',exists('dist/src/app/immersive.js'));
  check('dist includes assets',exists('dist/assets'));
  check('dist has nojekyll',exists('dist/.nojekyll'));
}

/* ---------- command API contract ---------- */
const state=createStore({...initialState,ready:true,route:{path:'/home',name:'home',section:'home'}});
const calls=[];
const adapter={
  isBusy:()=>false,
  navigateTo:section=>{calls.push(['navigateTo',section]);return true;},
  openProject:id=>{calls.push(['openProject',id]);return true;},
  openProjectFlow:(id,node)=>{calls.push(['openProjectFlow',id,node]);return true;},
  highlightFlowNode:(id,node)=>{calls.push(['highlightFlowNode',id,node]);return true;},
  openJourneyChapter:id=>{calls.push(['openJourneyChapter',id]);return true;},
  openContact:()=>{calls.push(['openContact']);return true;},
  goBack:()=>{calls.push(['goBack']);return true;}
};
const api=createCommandApi(adapter,state);
check('API version',api.apiVersion===API_VERSION&&API_VERSION==='1.0.0');
for(const action of ['navigateTo','openProject','openProjectFlow','highlightFlowNode','openJourneyChapter','openContact','goBack','getCurrentState','getStatus','subscribe']){
  check(`API exposes ${action}`,typeof api[action]==='function');
}
const status=api.getStatus();
check('API status has context',!!status.context&&!!status.context.route&&!!status.context.project);
check('API status lists actions',Array.isArray(status.actions)&&status.actions.includes('navigateTo'));
check('API status ready',status.ready===true&&status.apiVersion===API_VERSION);

const invalidSection=await api.navigateTo('not-a-section');
check('API rejects unknown section',invalidSection.ok===false&&invalidSection.error.code==='UNKNOWN_SECTION');
const retiredSection=await api.navigateTo('reading');
check('API rejects retired Read section',retiredSection.ok===false&&retiredSection.error.code==='UNKNOWN_SECTION');
const invalidProject=await api.openProject('not-a-project');
check('API rejects unknown project',invalidProject.ok===false&&invalidProject.error.code==='UNKNOWN_PROJECT');
const invalidNode=await api.openProjectFlow(PROJECTS[0].id,'not-a-node');
check('API rejects unknown node',invalidNode.ok===false&&invalidNode.error.code==='UNKNOWN_NODE');
const invalidChapter=await api.openJourneyChapter('not-a-chapter');
check('API rejects unknown chapter',invalidChapter.ok===false&&invalidChapter.error.code==='UNKNOWN_CHAPTER');
check('API rejects without adapter calls',calls.length===0,JSON.stringify(calls));

const validNav=await api.navigateTo('home');
check('API accepts known section',validNav.ok===true);
const validProject=await api.openProject(PROJECTS[0].id);
check('API accepts known project',validProject.ok===true);
const validFlow=await api.openProjectFlow(PROJECTS[0].id,PROJECTS[0].flow.nodes[0].id);
check('API accepts known flow node',validFlow.ok===true);
const busyAdapter=createCommandApi({...adapter,isBusy:()=>true},state);
const busyResult=await busyAdapter.openProject(PROJECTS[0].id);
check('API reports BUSY during transitions',busyResult.ok===false&&busyResult.error.code==='BUSY');

/* ---------- voice pipeline contracts ---------- */
const companionSource=read('src/ai-nour/companion.js');
const micClickFlow=companionSource.match(/els\.pillVoice\.addEventListener\('click',[\s\S]*?\n  \}\);/)?.[0]||'';
const livePromptSource=read('ai-nour/src/sessions/manager.js');
check('voice worklet exists',exists('src/ai-nour/audio-worklet.js'));
check('voice pipeline uses AudioWorklet',/audioWorklet\.addModule/.test(companionSource)&&/nupa-mic-resampler/.test(companionSource));
check('voice fallback has anti-alias filters',/createBiquadFilter/.test(companionSource)&&/resampleTo16k/.test(companionSource));
check('voice playback respects provider mime rate',/parseAudioFormat/.test(companionSource)&&/part\.inlineData\.mimeType/.test(companionSource));
check('voice interruptions use gain ramps',/linearRampToValueAtTime/.test(companionSource)&&/stopPlayback\(20(?:,\s*[^)]*)?\)/.test(companionSource));
check('voice recovers audio contexts on visibility/device changes',/visibilitychange/.test(companionSource)&&/devicechange/.test(companionSource));
check('configured live voice is Sadachbia',productionRuntime.liveVoice==='Sadachbia');
check('live prompt is structured',['CORE IDENTITY AND POLICIES','CONVERSATIONAL PERSONALITY','VOICE DELIVERY','PORTFOLIO KNOWLEDGE','PRESENTATION AND TOOL USE'].every((section)=>livePromptSource.includes(section)));
check('live introduction is natural and short',/Start like a person, not a presenter/.test(companionSource)&&/ask one genuine question/.test(companionSource));
check('live duration defaults to ten minutes',productionRuntime.limits.liveSessionSeconds===600&&productionRuntime.limits.maxLiveSessionSeconds===600);
check('live reservation is conservative for ten minutes',productionRuntime.limits.liveTokenReservationPerMinuteUsdMicros===30000&&productionRuntime.limits.liveTokenHoldMs===900000);
check('bottom presentation bar is removed',!/ai-pres-bar/.test(companionSource)&&!/ai-pres-bar/.test(read('src/app/presentation.js'))&&!/ai-pres-bar/.test(read('src/ai-nour/companion.css')));
check('unified Nupa pill exposes voice and presentation controls',/presentation-pause/.test(companionSource)&&/presentation-resume/.test(companionSource)&&/end-live/.test(companionSource)&&/toggleMicMute/.test(companionSource));
check('presentation supports phrase highlighting',/getTargetForElement/.test(read('src/app/presentation.js'))&&/findTextRange/.test(read('src/app/presentation.js'))&&/quote/.test(read('ai-nour/src/tools/registry.js')));
check('interface awareness captures selection and interaction context',/selectionchange/.test(companionSource)&&/pointerover/.test(companionSource)&&/currentContextDescriptor/.test(companionSource));
check('Live context updates are compact silent deltas',/buildContextDelta/.test(companionSource)&&/\[Context — silent/.test(read('src/ai-nour/context-delta.js'))&&!/sendContextUpdate/.test(companionSource));
check('Live context-window compression is configured',/contextWindowCompression/.test(read('ai-nour/src/services/conversation.js'))&&/triggerTokens/.test(read('ai-nour/src/services/conversation.js'))&&/targetTokens/.test(read('ai-nour/src/services/conversation.js')));
check('Live input TPM uses a rolling monitor',/rollingInputTokens/.test(companionSource)&&/classifyTokenPressure/.test(companionSource));
check('Live TPM budget is shared across concurrent leases',/concurrentTokenBudget/.test(read('ai-nour/src/services/conversation.js'))&&/activeSessions/.test(read('ai-nour/src/live/token-budget.js')));
check('explicit voice end retains the lease until token expiry',/Keep the active lease until the provider token expires/.test(read('ai-nour/src/routes/session.js')));
check('context priority prefers latest selection and route',/Context priority is: explicit visitor instruction, then the latest text selection/.test(read('ai-nour/src/knowledge/context.js'))&&/do not continue the previous project/.test(read('ai-nour/src/knowledge/context.js')));
check('manual browsing cancels old visuals without pausing a guided tour',
  /anchorVisitorView/.test(companionSource) && /cancelPresentationActions/.test(companionSource) &&
  /browsing alone does not pause/.test(read('ai-nour/src/sessions/manager.js')));
check('managed presentation uses workflow cues without repositioning panels',
  /preparePortfolioSegment/.test(companionSource) && /narrationSegment\(project, step/.test(companionSource) &&
  /traceConnection/.test(read('src/ai-nour/narration-segments.js')) &&
  /zoomToElement/.test(read('src/app/presentation.js')) &&
  !/ai-focus-panel/.test(read('src/ai-nour/companion.css')) && !/applyFocusPanel/.test(read('src/app/presentation.js')));
check('presentation emphasis avoids rectangular outlines',!/outline:\s*1\.5px solid rgba\(255, 210, 161/.test(read('src/ai-nour/companion.css'))&&/\.ai-text-highlight/.test(read('src/ai-nour/companion.css')));
check('dock exposes voice status and keeps the microphone disclosure screen-reader accessible',!/class="ainour-dock-identity"/.test(companionSource)&&/id="ainourPillLabel" class="ainour-dock-status" role="status"/.test(companionSource)&&/class="ainour-mic-disclosure sr-only" id="ainourMicCopy"/.test(companionSource)&&/aria-describedby="ainourMicCopy"/.test(companionSource));
check('one voice activation still reaches browser permission',/if \(!state\.consent\) showConsent\('voice'\);\s*else void startVoice\(\{ openPanel: false \}\)/.test(micClickFlow)&&/navigator\.mediaDevices\.getUserMedia\(micConstraints\(\)\)/.test(companionSource)&&!/ainourMicStart|ainourMicCancel|ainourMicPrompt/.test(companionSource));
check('prepayment depletion is treated as non-retryable quota',/isQuotaCloseReason/.test(companionSource)&&/prepayment/.test(read('src/ai-nour/live-errors.js'))&&/prepayment credits are depleted/.test(companionSource));
check('text provider failures use specific messages',/GEMINI_TEXT_HTTP_ERROR/.test(companionSource)&&/prepayment credits are depleted/.test(companionSource));
check('API destination overrides are allowlisted',/resolveApiBase/.test(companionSource)&&/TRUSTED_API_ORIGINS/.test(read('src/ai-nour/api-destination.js'))&&/api\.nourchkair\.com/.test(read('src/ai-nour/api-destination.js')));
check('production Live concurrency is TPM-bounded',/MAX_CONCURRENT_LIVE_SESSIONS = "2"/.test(read('ai-nour/wrangler.production.toml'))&&/MAX_LIVE_SESSIONS_PER_OWNER = "1"/.test(read('ai-nour/wrangler.production.toml')));
check('production Live rate limits are bounded',/LIVE_RATE_LIMIT = "8"/.test(read('ai-nour/wrangler.production.toml'))&&/GLOBAL_LIVE_RATE_LIMIT = "16"/.test(read('ai-nour/wrangler.production.toml')));
check('Live TPM ceiling is fixed for all concurrent sessions',/maxConcurrent/.test(read('ai-nour/src/live/token-budget.js'))&&/hardCeiling/.test(read('ai-nour/src/live/token-budget.js')));
check('owner lease and retained usable-token capacity are enforced',/owner_hash=\?2 AND session_id<>\?1 AND expires_at>\?4\) < \?7/.test(read('ai-nour/src/db/index.js'))&&/MAX_LIVE_SESSIONS_PER_OWNER = "1"/.test(read('ai-nour/wrangler.production.toml'))&&/status IN \('held','reconciled'\)/.test(read('ai-nour/src/db/index.js')));
check('production daily Live-token cap supports reconnects',/MAX_LIVE_TOKENS_PER_DAY = "20"/.test(read('ai-nour/wrangler.production.toml')));
check('presentation supports text-range quotes with retained spotlight',/keepSpotlight/.test(read('src/app/presentation.js'))&&/quote/.test(read('src/app/presentation.js')));



/* ---------- output ---------- */
const summary={
  passed:passes.length,
  failed:failures.length,
  checked,
  projects:PROJECTS.length,
  chapters:PROFESSIONAL_CHAPTERS.length,
  apiVersion:API_VERSION,
  activeAssets:activeAssets.length
};
if(failures.length){
  console.error(`Validation failed: ${failures.length} of ${checked} checks`);
  for(const failure of failures) console.error(`  ✗ ${failure}`);
  process.exitCode=1;
}else{
  console.log(`Validation passed: ${checksLabel(checked)}`);
  console.log(JSON.stringify(summary,null,2));
}
function checksLabel(count){ return `${count} checks`; }
