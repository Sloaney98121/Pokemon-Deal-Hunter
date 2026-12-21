'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),E=require('../engine.js');
const ROOT=path.resolve(__dirname,'..'),PORT=Number(process.env.PORT||8787),TOKEN=process.env.HUNTER_TOKEN;
const LISTINGS=process.env.LISTING_FEED_URL,SOLD=process.env.SOLD_FEED_URL,INTERVAL=Math.max(60000,Number(process.env.SCAN_INTERVAL_MS)||300000);
const DATA=process.env.DATA_FILE||path.join(__dirname,'hunter-state.json'), ALLOW=process.env.ALLOWED_ORIGIN||'';
if(!TOKEN||TOKEN.length<24)throw Error('Set HUNTER_TOKEN to a random secret at least 24 characters long.');
const PUBLIC=process.env.VAPID_PUBLIC_KEY||'', PRIVATE=process.env.VAPID_PRIVATE_KEY||'';
let push=null;if(PUBLIC&&PRIVATE){push=require('web-push');push.setVapidDetails(process.env.VAPID_SUBJECT||'mailto:owner@example.com',PUBLIC,PRIVATE)}
function load(){try{return JSON.parse(fs.readFileSync(DATA,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e;return {deals:[],subscriptions:{},sent:{},lastScan:null,lastError:null}}}
let state=load(),busy=false;
function save(){fs.mkdirSync(path.dirname(DATA),{recursive:true});const tmp=DATA+'.tmp';fs.writeFileSync(tmp,JSON.stringify(state),{mode:0o600});fs.renameSync(tmp,DATA)}
const fmt=n=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(n);
function key(l){return l.source+':'+l.id}
const tierLevel={good:1,mega:2};
function alert(d){const r=d.result;return {title:(r.tier==='mega'?'⚡ MEGA DEAL':'✓ GOOD DEAL')+' — '+d.name,body:d.source+' · '+fmt(r.total)+' all-in · eBay '+fmt(r.market)+' · '+r.percentage.toFixed(1)+'% of market value',url:d.url,tier:r.tier,tag:'pdh:'+key(d)}}
function acceptedEndpoint(s){try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&['fcm.googleapis.com','updates.push.services.mozilla.com'].includes(u.hostname)||u.protocol==='https:'&&!u.username&&!u.password&&/(^|\.)push\.apple\.com$/.test(u.hostname)}catch{return false}}
async function send(endpoint,payload){if(!push)throw new Error('Push not configured');const sub=state.subscriptions[endpoint];if(!sub)throw new Error('Subscription not found');return push.sendNotification(sub,JSON.stringify(payload),{TTL:1200,urgency:payload.tier==='mega'?'high':'normal'})}
async function deliver(d){if(!push||!tierLevel[d.result.tier])return;const level=tierLevel[d.result.tier],id=key(d);for(const endpoint of Object.keys(state.subscriptions)){state.sent[endpoint]??={};if((state.sent[endpoint][id]||0)>=level)continue;try{await send(endpoint,alert(d));state.sent[endpoint][id]=level;save()}catch(e){if([404,410].includes(e.statusCode)){delete state.subscriptions[endpoint];delete state.sent[endpoint];save()}else console.error('Push delivery failed:',e.statusCode||e.message)}}}
async function feed(url,name,auth){const u=new URL(url);if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)))throw Error(name+' feed must use HTTPS');const res=await fetch(u,{headers:auth?{Authorization:'Bearer '+auth}:{},signal:AbortSignal.timeout(25000),redirect:'error'});if(!res.ok)throw Error(name+' feed HTTP '+res.status);const data=await res.json();if(!Array.isArray(data))throw Error(name+' feed must return a JSON array');return data}
async function runScan(){if(busy||!LISTINGS||!SOLD)return;busy=true;try{const [listings,sales]=await Promise.all([feed(LISTINGS,'Listing',process.env.LISTING_FEED_TOKEN),feed(SOLD,'Sold',process.env.SOLD_FEED_TOKEN)]);const selected=new Map();for(const d of E.scan(listings,sales)){if(d.result.tier==='above')continue;selected.set(key(d),d)}state.deals=[...selected.values()];state.lastScan=new Date().toISOString();state.lastError=null;save();for(const d of state.deals)await deliver(d)}catch(e){state.lastError=e.message;save();console.error('Scan failed:',e.message)}finally{busy=false}}
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png'};
const assets=new Set(['index.html','styles.css','engine.js','app.js','sw.js','manifest.webmanifest','icon-192.png','icon-512.png']);
function equal(a,b){const x=Buffer.from(a||''),y=Buffer.from(b||'');return x.length===y.length&&crypto.timingSafeEqual(x,y)}
async function body(req){let s='';for await(const chunk of req){s+=chunk;if(s.length>24000)throw Error('Request too large')}return JSON.parse(s||'{}')}
const server=http.createServer(async(req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname;const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
  if(pathname.startsWith('/api/')){
    const origin=req.headers.origin;if(ALLOW&&origin===ALLOW){res.setHeader('Access-Control-Allow-Origin',ALLOW);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Headers','Authorization,Content-Type');res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS')}
    if(req.method==='OPTIONS'){res.writeHead(204);return res.end()}
    if(!equal(req.headers.authorization,'Bearer '+TOKEN))return json(401,{error:'Invalid scanner token.'});
    try{
      if(pathname==='/api/status'&&req.method==='GET')return json(200,{feedsConfigured:!!(LISTINGS&&SOLD),pushConfigured:!!push,lastScan:state.lastScan,lastError:state.lastError});
      if(pathname==='/api/deals'&&req.method==='GET')return json(200,{deals:state.deals,lastScan:state.lastScan});
      if(pathname==='/api/push-config'&&req.method==='GET')return json(200,{publicKey:push?PUBLIC:null});
      if(pathname==='/api/subscribe'&&req.method==='POST'){const {subscription:s}=await body(req);if(!push)return json(503,{error:'Server push keys are not configured.'});if(!s||!acceptedEndpoint(s.endpoint)||!s.keys?.p256dh||!s.keys?.auth)return json(400,{error:'Invalid supported push subscription.'});state.subscriptions[s.endpoint]=s;state.sent[s.endpoint]??={};save();return json(200,{ok:true})}
      if(pathname==='/api/unsubscribe'&&req.method==='POST'){const{endpoint}=await body(req);delete state.subscriptions[endpoint];delete state.sent[endpoint];save();return json(200,{ok:true})}
      if(pathname==='/api/test-push'&&req.method==='POST'){const{endpoint}=await body(req);await send(endpoint,{title:'⚡ Poké Hunter — test alert',body:'Your test notification. No purchase needed.',tier:'mega',tag:'pdh-test',url:'./'});return json(200,{ok:true})}
      return json(404,{error:'Route not found'});
    }catch(e){console.error('API request failed:',e.message);return json(400,{error:e.statusCode?'Push service rejected the request.':e.message})}
  }
  const name=pathname==='/'?'index.html':pathname.slice(1);if(!assets.has(name)||req.method!=='GET'){res.writeHead(404);return res.end('Not found')}
  res.writeHead(200,{'Content-Type':types[path.extname(name)],'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});fs.createReadStream(path.join(ROOT,name)).pipe(res);
});
server.listen(PORT,()=>{console.log('Poké Hunter server listening on '+PORT);runScan();setInterval(runScan,INTERVAL)});
