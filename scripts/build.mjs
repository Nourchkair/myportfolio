import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROJECTS } from '../src/data/projects.js';
import { PROFESSIONAL_CHAPTERS } from '../src/data/journey.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const siteUrl=(process.env.SITE_URL||'https://nourchkair.com').replace(/\/$/,'');

const redirect=`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Nour Chkair — Redirecting</title>
<meta name="robots" content="noindex">
<script>
(function(){
  var hash=location.hash||'#/home';
  var query=location.search||'';
  location.replace('index.html'+query+hash);
})();
</script>
</head>
<body>
<p>Redirecting to <a href="index.html">Nour OS</a>…</p>
</body>
</html>
`;

const notFound=`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Page not found — Nour Chkair</title>
<meta name="robots" content="noindex">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<style>
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;padding:10vh 20px;display:grid;place-items:center;background:radial-gradient(ellipse at 50% 20%,#17252d,#070b0e 70%);color:#f4f8f9;font:16px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
  main{width:min(680px,100%);padding:clamp(28px,6vw,58px);border:1px solid rgba(255,255,255,.16);border-radius:24px;background:rgba(12,18,23,.72);box-shadow:0 28px 80px rgba(0,0,0,.4)}
  .kicker{font:600 10px ui-monospace,monospace;letter-spacing:.14em;text-transform:uppercase;color:#ffd2a1}
  h1{margin:14px 0;font-size:clamp(42px,7vw,76px);line-height:.95;letter-spacing:-.06em}
  p{color:rgba(244,248,249,.74)}
  a{display:inline-flex;align-items:center;min-height:42px;margin:8px 10px 0 0;padding:0 15px;border:1px solid rgba(255,210,161,.5);border-radius:999px;color:#fff5e8;text-decoration:none}
  a:hover,a:focus-visible{background:rgba(255,210,161,.16)}
</style>
</head>
<body>
<main>
<span class="kicker">Nour OS / 404</span>
<h1>This page is off the map.</h1>
<p>The link may be outdated, or the page may have moved.</p>
<a href="index.html#/home">Back to Nour OS</a>
</main>
</body>
</html>
`;

const favicon=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#0a1014"/>
  <rect x="1" y="1" width="62" height="62" rx="13" fill="none" stroke="#ffd2a1" stroke-opacity=".65"/>
  <path d="M18 46V18h5.8L45 39.4V18h5v28h-5.4L23 24.2V46Z" fill="#ffd2a1"/>
</svg>
`;

const robots=`User-agent: *
Allow: /
Disallow: /archive/
${siteUrl?`Sitemap: ${siteUrl}/sitemap.xml\n`:''}`;

function write(file,body){fs.writeFileSync(path.join(root,file),body);}
write('spatial2.html',redirect);
write('favicon.svg',favicon);
write('robots.txt',robots);
write('404.html',notFound);
if(siteUrl){
  write('sitemap.xml',`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${siteUrl}/</loc></url>
  <url><loc>${siteUrl}/privacy/</loc></url>
  <url><loc>${siteUrl}/terms/</loc></url>
</urlset>
`);
}
// Static deployment allowlist. Archive, docs and tests never enter dist.
const dist=path.join(root,'dist');
fs.rmSync(dist,{recursive:true,force:true});
fs.mkdirSync(dist,{recursive:true});
const files=['_headers','index.html','spatial2.html','404.html','favicon.svg','robots.txt'];
if(fs.existsSync(path.join(root,'sitemap.xml'))) files.push('sitemap.xml');
for(const file of files) fs.copyFileSync(path.join(root,file),path.join(dist,file));
for(const dir of ['assets','src','privacy','terms']){
  fs.cpSync(path.join(root,dir),path.join(dist,dir),{recursive:true,filter:src=>{
    const rel=path.relative(root,src).replaceAll(path.sep,'/');
    return !rel.startsWith('archive/')&&!rel.includes('/tests/');
  }});
}
for(const buildOnly of ['src/data/site.js','src/utils/html.js']) fs.rmSync(path.join(dist,buildOnly),{force:true});
fs.rmSync(path.join(dist,'src/utils'),{recursive:true,force:true});
fs.writeFileSync(path.join(dist,'.nojekyll'),'');
fs.writeFileSync(path.join(dist,'_redirects'),'/privacy /privacy/index.html 200\n/privacy/ /privacy/index.html 200\n/terms /terms/index.html 200\n/terms/ /terms/index.html 200\n');
console.log(JSON.stringify({built:true,projects:PROJECTS.length,chapters:PROFESSIONAL_CHAPTERS.length,dist:true},null,2));
