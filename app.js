'use strict';
const $=id=>document.getElementById(id),E=window.DealEngine,fmt=n=>Number.isFinite(n)?new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(n):'—', pct=n=>Number.isFinite(n)?n.toFixed(1)+'%':'—';
const tiers={mega:'⚡ MEGA DEAL',good:'✓ GOOD DEAL',near:'NEAR MISS',unverified:'UNVERIFIED',above:'ABOVE TARGET'}, rank={mega:0,good:1,near:2,unverified:3,above:4};
const read=(key,def)=>{try{return JSON.parse(localStorage.getItem(key))??def}catch{return def}};
let saved=read('pdh-v2-saved',null),feed=[],filter='All',decisionFilter='all',current=null,demo=false,connected=false,server=localStorage.getItem('pdh-v2-server')||'',token=sessionStorage.getItem('pdh-v2-token')||'';
if(!Array.isArray(saved)){saved=read('pdh-saved',[]).map((d,i)=>({id:'legacy-'+i,name:d.name||'Previous listing',source:'Vinted',type:d.type?.includes('slab')?'Slab':d.type?.includes('Sealed')?'Sealed':d.type?.includes('Bundle')?'Collection':'Single',grade:d.type,asking:d.asking,postage:d.postage,fees:d.fees,url:d.url,notes:d.notes,comps:[],origin:'legacy',decision:'watch',result:{total:d.total,tier:'unverified',reason:'Imported from 1.0; the five sold listings need checking.'}}));persist()}
function persist(){localStorage.setItem('pdh-v2-saved',JSON.stringify(saved))}
function el(tag,cls,str){const x=document.createElement(tag);if(cls)x.className=cls;if(str!==undefined)x.textContent=str;return x}
function btn(label,fn,cls='small-btn'){const x=el('button',cls,label);x.type='button';x.onclick=fn;return x}
function link(label,url,cls=''){const u=E.https(url);if(!u)return null;const a=el('a',cls,label);a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';return a}
function tab(id){document.querySelectorAll('.page').forEach(e=>e.classList.toggle('hidden',e.id!==id));document.querySelectorAll('.bottom button').forEach(b=>b.classList.toggle('active',b.dataset.tab===id));window.scrollTo({top:0,behavior:'instant'})}
document.querySelectorAll('.bottom button').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
$('settings-shortcut').onclick=$('connect-shortcut').onclick=()=>tab('settings');
function sorted(ds){return ds.slice().sort((a,b)=>(rank[a.result.tier]-rank[b.result.tier])||Number(b.grade==='ACE 10')-Number(a.grade==='ACE 10')||(a.result.percentage??Infinity)-(b.result.percentage??Infinity))}
function storeDeal(d,decision='watch'){if(d.origin==='demo')return;const i=saved.findIndex(s=>s.id===d.id);const previous=i>=0?saved[i]:{};const tracking={...previous.tracking};if(decision==='offered'||decision==='bought'){const key=decision==='offered'?'offer':'paid';const raw=prompt(decision==='offered'?'Your item or bundle offer (£, excluding delivery and fees)':'Actual total paid (£, including delivery and fees)',tracking[key]??'');if(raw===null)return;const value=Number(raw.trim());if(!raw.trim()||!Number.isFinite(value)||value<=0||Math.abs(value*100-Math.round(value*100))>0.000001){alert('Enter a valid positive amount in pounds, with up to two decimal places.');return}tracking[key]=Math.round(value*100)/100;tracking[key+'Date']=new Date().toISOString()}const copy={...d,decision,tracking};if(i>=0)saved[i]=copy;else saved.unshift(copy);persist();renderSaved();renderFeed()}
function showTracking(c,d){const t=(saved.find(x=>x.id===d.id)||d).tracking;if(!t)return;for(const [key,label] of [['offer','Your offer (items only)'],['paid','Actual paid (all-in)']])if(Number.isFinite(t[key]))c.append(el('p','',label+': '+fmt(t[key])+(t[key+'Date']?' · '+new Date(t[key+'Date']).toLocaleDateString('en-GB'):'')));}
function stat(label,value){const node=el('div','stat');node.append(el('small','',label),el('b','',value));return node}
function card(d,where){
  if(d.origin==='research')return researchCard(d,where);
  const r=d.result,c=el('article','deal-card'),head=el('div','deal-top'),text=el('div');
  text.append(el('h3','',d.name||'Untitled Pokémon listing'),el('p','',[d.source,d.type,d.grade].filter(Boolean).join(' · ')));
  const tag=el('span','tag '+r.tier,d.origin==='demo'?'EXAMPLE · '+tiers[r.tier]:tiers[r.tier]||'UNVERIFIED');head.append(text,tag);c.append(head);
  const stats=el('div','stats');stats.append(stat('All-in cost',fmt(r.total)),stat('5-sale average',fmt(r.market)),stat('Cost / market',pct(r.percentage)),stat('Gross margin*',fmt(r.gross)));c.append(stats);
  if(Number.isFinite(r.percentage)){const meter=el('div','meter'),bar=el('i');bar.style.width=Math.min(100,Math.max(0,r.percentage))+'%';bar.style.background=r.tier==='mega'?'#ffad5d':r.tier==='good'?'#72e2bc':'#9fb2c6';meter.setAttribute('aria-label','All-in cost is '+pct(r.percentage)+' of market value');meter.append(bar);c.append(meter)}
  if(r.reason)c.append(el('p','',r.reason));
  if(Number.isFinite(r.maxGood))c.append(el('p','',`Good deal max total ${fmt(r.maxGood)} · Mega max total ${fmt(r.maxMega)} · Max item offer ${fmt(r.maxAsking)} (after fees)`));
  if(d.comps?.length){const details=el('details'),sum=el('summary','','Compare eBay sold listings ('+d.comps.length+')'),ol=el('ol');d.comps.forEach(s=>{const li=el('li','',fmt(Number(s.price))+(s.soldAt?' · '+new Date(s.soldAt).toLocaleDateString('en-GB'):'')+' ');if(d.origin!=='demo'){const a=link('Sold listing ↗',s.url);if(a)li.append(a)}ol.append(li)});details.append(sum,ol);c.append(details)}
  if(d.notes)c.append(el('p','',d.notes));if(d.origin==='legacy')c.append(el('p','','Legacy saved deal · needs revaluation'));
  if(d.origin==='demo'){c.append(el('p','','Example only. Not a live listing.'));return c}
  const a=el('div','actions'),listing=link('Open listing ↗',d.url,'small-btn');if(listing)a.append(listing);
  showTracking(c,d);
  if(where==='saved'){
    c.append(el('p','','Decision: '+({watch:'Watching',offered:'Offered',bought:'Bought',buy:'Planning to buy',pass:'Passed'}[d.decision]||'Watching')));
    a.append(btn('Offered',()=>storeDeal(d,'offered')),btn('Bought',()=>storeDeal(d,'bought')),btn('Pass',()=>storeDeal(d,'pass')),btn('Watch',()=>storeDeal(d,'watch')),btn('Remove',()=>{saved=saved.filter(s=>s.id!==d.id);persist();renderSaved();renderFeed()}));
  }else{const isSaved=saved.some(s=>s.id===d.id);a.append(btn(isSaved?'Saved ✓':'Save deal',()=>{if(!isSaved)storeDeal(d)},isSaved?'small-btn':'primary'));a.append(btn('Offered',()=>storeDeal(d,'offered')),btn('Bought',()=>storeDeal(d,'bought')),btn('Pass',()=>storeDeal(d,'pass')))}
  if(a.childElementCount)c.append(a);if(Number.isFinite(r.gross))c.append(el('p','','*Before selling fees, tax and resale costs.'));return c;
}
function empty(title,description,action){const div=el('div','empty');div.append(el('strong','',title),el('p','',description));if(action)div.append(btn('Check a listing',()=>tab('check'),'primary'));return div}
function renderFeed(){const root=$('feed');root.replaceChildren();const rows=sorted(feed.filter(d=>filter==='All'||d.type===filter));if(!rows.length){root.append(empty(connected?'No matching deals yet':'No live deals yet',connected?'New verified alerts will appear here after the next scan.':'Connect the scanner or use the manual checker to compare a listing.',true));return}rows.forEach(d=>root.append(card(d,'feed')))}
function renderSaved(){const root=$('saved-list');root.replaceChildren();$('saved-count').textContent=saved.length;const rows=sorted(saved.filter(d=>decisionFilter==='all'||d.decision===decisionFilter));if(!rows.length)root.append(empty('No saved deals here','Save listings to keep your shortlist and record your decisions.',true));rows.forEach(d=>root.append(card(d,'saved')))}
for(const [id,key,set,render] of [['filters','filter',v=>filter=v,renderFeed],['saved-filters','decision',v=>decisionFilter=v,renderSaved]])$(id).querySelectorAll('button').forEach(b=>b.onclick=()=>{$(id).querySelectorAll('button').forEach(x=>x.classList.toggle('active',x===b));set(b.dataset[key]);render()});
function refreshLinks(){const q=encodeURIComponent($('search').value.trim()||'Pokémon');$('vinted-search').href='https://www.vinted.co.uk/catalog?search_text='+q;$('facebook-search').href='https://www.facebook.com/marketplace/search/?query='+q;$('ebay-search').href='https://www.ebay.co.uk/sch/i.html?_nkw='+q+'&LH_Sold=1&LH_Complete=1&_sop=13';$('comp-search').href='https://www.ebay.co.uk/sch/i.html?_nkw='+encodeURIComponent(($('name').value+' '+$('grade').value).trim()||'Pokémon')+'&LH_Sold=1&LH_Complete=1&_sop=13'}
['search','name','grade'].forEach(i=>$(i).addEventListener('input',refreshLinks));$('open-check').onclick=()=>{$('name').value=$('search').value;refreshLinks();tab('check')};
for(let i=1;i<=5;i++){const row=el('div','comp-row');const l=el('label','','Sale '+i+' (£)'),input=el('input');input.id='price-'+i;input.type='number';input.step='0.01';input.min='0.01';input.placeholder='0.00';input.inputMode='decimal';l.append(input);const u=el('label','','eBay sold item link'),url=el('input');url.id='sale-'+i;url.type='url';url.placeholder='https://www.ebay.co.uk/itm/…';u.append(url);row.append(l,u);$('comp-inputs').append(row)}
function clearDemo(){demo=false;$('demo-banner').classList.add('hidden');$('deal-form').reset();$('result').classList.add('hidden');current=null;refreshLinks()}
$('demo').onclick=()=>{if(demo){clearDemo();$('demo').textContent='Try example';return}demo=true;$('demo').textContent='Clear example';$('demo-banner').classList.remove('hidden');$('name').value='Example ACE 10 slab';$('grade').value='ACE 10';$('type').value='Slab';$('asking').value='42';$('postage').value='3';$('fees').value='5';$('url').value='';[90,110,95,105,100].forEach((p,i)=>{$('price-'+(i+1)).value=p;$('sale-'+(i+1)).value='https://www.ebay.co.uk/itm/'+(111111111111+i)});$('confirmed').checked=true;refreshLinks();$('deal-form').requestSubmit()};
$('deal-form').addEventListener('submit',e=>{
  e.preventDefault();const d={id:'manual:'+($('url').value.trim()||crypto.randomUUID?.()||Date.now()),name:$('name').value.trim(),type:$('type').value,source:$('source').value,grade:$('grade').value.trim(),url:$('url').value.trim(),asking:$('asking').value,postage:$('postage').value,fees:$('fees').value,comps:Array.from({length:5},(_,i)=>({price:$('price-'+(i+1)).value,url:$('sale-'+(i+1)).value.trim()})),confirmed:$('confirmed').checked,notes:$('notes').value.trim(),origin:demo?'demo':'manual'};d.result=E.evaluate(d);current=d;const root=$('result');root.classList.remove('hidden');root.replaceChildren(d.result.error?empty('Check your entry',d.result.error):card(d,'manual'));root.scrollIntoView({behavior:'smooth',block:'nearest'});
});
function safeServer(s){try{const u=new URL(s);if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)))throw Error('Use an HTTPS scanner server.');if(u.username||u.password||u.search||u.hash)throw Error('Enter the scanner base URL only.');return u.href.replace(/\/$/,'')}catch(e){throw Error(e.message==='Invalid URL'?'Enter a valid HTTPS scanner URL.':e.message)}}
async function api(path,method='GET',body){if(!server||!token)throw Error('Connect your scanner first.');const res=await fetch(server+'/api/'+path,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store'});let data;try{data=await res.json()}catch{throw Error('Scanner returned an invalid response.')}if(!res.ok)throw Error(data.error||'Scanner request failed.');return data}
function updateConnection(status){connected=!!status?.feedsConfigured;$('connection-dot').classList.toggle('online',connected);$('connection-label').textContent=connected?'Scanner connected':status?'Server connected · feeds missing':'Manual mode';$('connection-detail').textContent=connected?(status.lastScan?'Last scan: '+new Date(status.lastScan).toLocaleString('en-GB'): 'Waiting for first scan'):status?'Authorised listing and sold-price feeds still needed':'Live data feed not connected';$('settings-status').textContent=status?(status.lastError?'Last scan error: '+status.lastError:connected?'Connected successfully.':'Server connected, but data feed is not configured.'):'Not connected.'}
async function refresh(){if(!server||!token){$('connection-detail').textContent='Connect a scanner in Settings to refresh live deals.';return}try{const status=await api('status');updateConnection(status);const data=await api('deals');feed=Array.isArray(data.deals)?data.deals.filter(d=>d.result&&d.result.tier in tiers):[];renderFeed()}catch(e){updateConnection(null);feed=[];renderFeed();$('connection-detail').textContent='Connection failed: '+e.message;$('settings-status').textContent=e.message}}
$('server').value=server;$('token').value=token;$('connect').onclick=async()=>{try{server=safeServer($('server').value.trim());token=$('token').value.trim();if(!token)throw Error('Enter your scanner access token.');const status=await api('status');localStorage.setItem('pdh-v2-server',server);sessionStorage.setItem('pdh-v2-token',token);updateConnection(status);await refresh()}catch(e){updateConnection(null);$('settings-status').textContent=e.message}};
$('disconnect').onclick=()=>{server=token='';localStorage.removeItem('pdh-v2-server');sessionStorage.removeItem('pdh-v2-token');$('server').value=$('token').value='';feed=[];updateConnection(null);renderFeed();$('push-status').textContent='Use Disable push alerts before disconnecting to remove an active subscription.'};
$('refresh').onclick=refresh;
const pushMsg=s=>$('push-status').textContent=s;
function decodeKey(s){const b=atob((s+'='.repeat((4-s.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(b,c=>c.charCodeAt(0))}
async function worker(){if(!('serviceWorker'in navigator))throw Error('Service workers unavailable. Open the installed HTTPS app.');return navigator.serviceWorker.ready}
$('enable-push').onclick=async()=>{try{if(!('Notification'in window)||!('PushManager'in window))throw Error('Push unavailable. On iPhone, add this app to your Home Screen and open it there.');if(!server||!token)throw Error('Connect your scanner first.');const permission=await Notification.requestPermission();if(permission!=='granted')throw Error('Notification permission not granted.');const config=await api('push-config');if(!config.publicKey)throw Error('Server push keys are not configured.');const reg=await worker();let sub=await reg.pushManager.getSubscription();if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decodeKey(config.publicKey)});await api('subscribe','POST',{subscription:sub.toJSON()});pushMsg('Push alerts enabled. Send a test to check delivery.')}catch(e){pushMsg(e.message)}};
$('test-alert').onclick=async()=>{try{if(!server||!token)throw Error('Connect and enable push alerts first.');const reg=await worker(),sub=await reg.pushManager.getSubscription();if(!sub)throw Error('Enable push alerts first.');await api('test-push','POST',{endpoint:sub.endpoint});pushMsg('Server accepted test push. Check your notification centre.')}catch(e){pushMsg(e.message)}};
$('disable-push').onclick=async()=>{try{const reg=await worker(),sub=await reg.pushManager.getSubscription();if(sub){if(server&&token)await api('unsubscribe','POST',{endpoint:sub.endpoint});await sub.unsubscribe()}pushMsg('Push alerts disabled.')}catch(e){pushMsg(e.message)}};
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(e=>pushMsg('Offline app unavailable: '+e.message));

/* Chat research is independent of the authorised live scanner. */
const RE=window.ResearchEngine;
let researchRows=[],researchDoc=null,researchKind='All',researchExpanded=false;
const researchStatus=$('research-status');
function researchCard(d,where){
  const r=RE.evaluate(d)||d.result,c=el('article','deal-card research-card');
  const top=el('div','deal-top'),title=el('div'),label=el('span','tag '+r.tier);
  title.append(el('h3','',d.name),el('p','',[d.source,d.type,d.seller,d.grade].filter(Boolean).join(' · ')));
  const tierText={mega:'MEGA',good:'GOOD',near:'NEAR MISS',above:'ABOVE TARGET',unverified:'UNVERIFIED'};
  label.textContent=d.status==='pass'?'PASS':r.verified?tierText[r.tier]+' · CHECKED':r.offer!==null?'OFFER · '+tierText[r.tier]:tierText[r.tier]+' · EST.';
  top.append(title,label);c.append(top);
  c.append(el('p','research-notice',r.verified?'Evidence checked on '+d.checkedOn+' · verify availability before buying.':d.status==='pass'?'Not recommended at asking price.':d.status==='recheck'?'Earlier research — recheck before offering.':'Negotiation opportunity — offer not accepted.'));
  const stats=el('div','stats'),plus=r.postage===null?' + del.':'';
  stats.append(stat('Original asking',fmt(r.asking)),stat(r.verified?'5-sale market value':r.allFive?'Est. 5-sale value':'Provisional value',fmt(r.market)),
    stat(r.verified?'All-in cost':r.offer===null?'Est. cost incl. fees':'Suggested item offer',r.offer===null?fmt(r.total)+plus:fmt(r.offer)),
    stat('Max all-in (75%)',fmt(r.maxGood)));
  c.append(stats);
  const summary=el('p','research-cost', (r.verified?'Checked checkout':r.offer===null?'Estimated cost':'Estimated at offer')+': '+fmt(r.total)+plus+' · '+(r.postage===null?'≥':'')+pct(r.percentage)+' of market');
  c.append(summary);
  if(r.verified)c.append(el('p','',`Price ${fmt(r.price)} + delivery ${fmt(r.postage)} + fees ${fmt(r.fee)}. Max mega ${fmt(r.maxMega)} · Max near miss ${fmt(r.maxNear)}.`));
  if(r.verified&&r.tier==='near')c.append(el('p','',`Negotiate at least ${fmt(r.total-r.maxGood)} off the all-in cost. Recheck fees after any offer.`));
  if(r.offer!==null)c.append(el('p','', 'At original asking: '+fmt(r.askTotal)+plus+' · '+(r.postage===null?'≥':'')+pct(r.askPercentage)+' of market.'));
  if(Number.isFinite(r.gross))c.append(el('p','', 'Potential gross margin '+(r.postage===null?'up to ':'')+fmt(r.gross)+' before resale costs.'));
  const meter=el('div','meter'),bar=el('i');bar.style.width=Math.min(100,Math.max(0,r.percentage))+'%';bar.style.background=r.tier==='mega'?'#ffad5d':r.tier==='good'?'#72e2bc':r.tier==='near'?'#f6ce65':'#9fb2c6';meter.setAttribute('aria-label','Estimated cost is '+pct(r.percentage)+' of market');meter.append(bar);c.append(meter);
  if(d.notes)c.append(el('p','',d.notes));
  const items=el('div','research-items');
  d.items.forEach(item=>{
    const row=el('div','research-item'),name=el('strong','',item.name+' · '+(item.grade||'Grade unverified')),m=RE.itemMarket(item);
    row.append(name,el('p','',fmt(item.asking)+' asking · '+fmt(m.pence/100)+(r.verified?' five-sale value':' estimated value')+(item.language?' · '+item.language:'')));
    const actions=el('div','actions'),open=link('Open listing ↗',item.url,'small-btn');
    if(open)actions.append(open);else if(item.search)actions.append(link('Search Vinted ↗','https://www.vinted.co.uk/catalog?search_text='+encodeURIComponent(item.search),'small-btn'));
    const sold=link('eBay sold search ↗','https://www.ebay.co.uk/sch/i.html?_nkw='+encodeURIComponent(item.name+' '+(item.grade||''))+'&LH_Sold=1&LH_Complete=1&_sop=13','small-btn');
    if(sold)actions.append(sold);row.append(actions);
    const evidence=el('details'),sum=el('summary','',Array.isArray(item.sales)&&item.sales.length?'Sold-price evidence ('+item.sales.length+')':'Evidence needs checking');evidence.append(sum);
    if(Array.isArray(item.sales)&&item.sales.length){const ol=el('ol');item.sales.forEach(s=>{
      const gbp=RE.salePence(s),li=el('li','',(s.currency==='USD'?'~':'')+fmt(gbp===null?NaN:gbp/100)+(s.currency==='USD'?' (US$'+s.amount.toFixed(2)+')':'')+(s.soldAt?' · '+new Date(s.soldAt.length===10?s.soldAt+'T12:00:00Z':s.soldAt).toLocaleDateString('en-GB'):'')+' ');
      const a=link('eBay item ↗',s.url);if(a)li.append(a);ol.append(li);
    });evidence.append(ol)}
    if(item.evidence)evidence.append(el('p','',item.evidence));
    const source=link('Research source ↗',item.sourceUrl);if(source)evidence.append(source);
    row.append(evidence);items.append(row);
  });
  c.append(items);
  c.append(el('p','research-foot',r.verified?'Checked snapshot, not a live price. Public listing and sold evidence were attested by the researcher; recheck actual checkout and authenticity.':'Research checked '+(d.checkedOn||'unknown date')+'. Buyer fee estimated at 5% + £0.70; delivery and sale prices may vary. Verify actual checkout, card and sold evidence; not a live alert.'));
  const actions=el('div','actions'),sellerLink=link('Seller wardrobe ↗',d.sellerUrl,'small-btn');if(sellerLink)actions.append(sellerLink);
  showTracking(c,d);
  if(where==='saved'){
    c.append(el('p','','Decision: '+({watch:'Watching',offered:'Offered',bought:'Bought',buy:'Planning to buy',pass:'Passed'}[d.decision]||'Watching')));
    actions.append(btn('Offered',()=>{storeDeal(d,'offered');renderResearch()}),btn('Bought',()=>{storeDeal(d,'bought');renderResearch()}),btn('Pass',()=>{storeDeal(d,'pass');renderResearch()}),btn('Watch',()=>{storeDeal(d,'watch');renderResearch()}),btn('Remove',()=>{saved=saved.filter(s=>s.id!==d.id);persist();renderSaved();renderResearch()}));
  }else{
    const isSaved=saved.some(s=>s.id===d.id);
    actions.append(btn(isSaved?'Saved ✓':'Save deal',()=>{if(!isSaved)storeDeal(d);renderResearch()},isSaved?'small-btn':'primary'),btn('Offered',()=>{storeDeal(d,'offered');renderResearch()}),btn('Bought',()=>{storeDeal(d,'bought');renderResearch()}));
  }
  c.append(actions);return c;
}
function renderResearch(){
  const root=$('research-list');if(!root)return;root.replaceChildren();
  const rows=researchRows.filter(d=>researchKind==='All'||researchKind==='Bundles'&&d.type==='Bundle'||researchKind==='Slabs'&&d.type==='Slab'||researchKind==='Near misses'&&(d.result.askTier==='near'||d.result.tier==='near')||researchKind==='Verified'&&d.result.verified||researchKind==='Recheck'&&!d.result.verified).sort(RE.compare);
  if(!rows.length){root.append(empty('No matching research deals','Refresh to load the latest public research.'));return}
  const visible=researchExpanded?rows:rows.slice(0,5);visible.forEach(d=>root.append(researchCard(d,'research')));
  if(rows.length>5)root.append(btn(researchExpanded?'Show fewer':'Show all '+rows.length+' research entries',()=>{researchExpanded=!researchExpanded;renderResearch()},'secondary'));
}
function acceptResearch(doc){researchRows=RE.normalize(doc);researchDoc=doc;let changed=false;saved=saved.map(s=>{const next=researchRows.find(d=>d.id===s.id);if(!next)return s;const updated={...next,decision:s.decision,tracking:s.tracking};if(JSON.stringify(updated)!==JSON.stringify(s))changed=true;return updated});if(changed){persist();renderSaved()}researchStatus.textContent=researchRows.filter(d=>d.result.verified).length+' checked · '+researchRows.length+' total · updated '+(doc.updatedOn||'unknown date')+' · independent of live scanner';renderResearch()}
async function refreshResearch(){
  $('research-refresh').disabled=true;
  try{const response=await fetch('./research-feed.json',{cache:'no-store'});if(!response.ok)throw Error('Feed unavailable');const doc=await response.json();acceptResearch(doc);try{localStorage.setItem('pdh-research-v1',JSON.stringify(doc))}catch{}}
  catch{if(researchDoc)researchStatus.textContent='Offline or update unavailable · showing cached research dated '+(researchDoc.updatedOn||'unknown');else researchStatus.textContent='Research feed unavailable · try Refresh.'}
  finally{$('research-refresh').disabled=false}
}
$('research-filters').querySelectorAll('button').forEach(b=>b.onclick=()=>{$('research-filters').querySelectorAll('button').forEach(x=>x.classList.toggle('active',x===b));researchKind=b.dataset.kind;researchExpanded=false;renderResearch()});
$('research-refresh').onclick=refreshResearch;
const cached=read('pdh-research-v1',null);if(cached){try{acceptResearch(cached)}catch{}}else renderResearch();
refreshResearch();document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshResearch()});
setInterval(()=>{if(!document.hidden)refreshResearch()},60000);

refreshLinks();renderFeed();renderSaved();if(server&&token)refresh();setInterval(()=>{if(!document.hidden&&server&&token)refresh()},60000);
