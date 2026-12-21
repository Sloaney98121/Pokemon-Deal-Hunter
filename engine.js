/* Shared browser and Node valuation logic. All calculations use integer pennies. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.DealEngine=factory()})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const pence=n=>{if(n===null||n===undefined||String(n).trim()==='')return null;const v=Number(n);return Number.isFinite(v)&&v>=0&&v<=100000000?Math.round(v*100):null};
  const https=value=>{try{const u=new URL(value);return u.protocol==='https:'?u:null}catch{return null}};
  const ebayId=value=>{const u=https(value);if(!u||!/(^|\.)ebay\.co\.uk$|(^|\.)ebay\.com$/.test(u.hostname))return null;return u.pathname.match(/\/itm\/(?:[^/]+\/)?(\d{9,15})(?:\/|$)/)?.[1]||null};
  function evaluate(input){
    const a=pence(input.asking),p=pence(input.postage),f=pence(input.fees);
    if([a,p,f].some(v=>v===null))return {error:'Enter all three valid costs, including zero if free.'};
    const vals=(input.comps||[]).map(c=>pence(c.price));
    const valid=vals.length===5&&vals.every(v=>v!==null&&v>0);
    const total=a+p+f;
    if(!valid)return {total:total/100,tier:'unverified',reason:'Five valid comparable sold prices are required.'};
    const sum=vals.reduce((x,y)=>x+y,0);
    const ids=input.comps.map(c=>ebayId(c.url));
    const verified=input.confirmed===true&&ids.every(Boolean)&&new Set(ids).size===5;
    const percentage=total*500/sum;
    const target75=Math.floor(sum*75/500),target50=Math.floor(sum*50/500);
    const tier=!verified?'unverified':total*500<=sum*50?'mega':total*500<=sum*75?'good':'above';
    return {total:total/100,market:sum/500,percentage,discount:100-percentage,
      maxGood:target75/100,maxMega:target50/100,maxAsking:Math.max(0,target75-p-f)/100,
      gross:(sum/5-total)/100,tier,verified,reason:verified?'':'Confirm five latest exact matches with five distinct eBay item links.'};
  }
  function latestComps(listing,sales){
    if(!listing.matchKey||typeof listing.matchKey!=='string'||!listing.matchKey.trim())return [];
    const eligible=sales.filter(s=>s.matchKey===listing.matchKey&&s.currency==='GBP'&&s.sold===true&&s.exactPrice===true&&s.source==='eBay'&&ebayId(s.url)&&pence(s.price)>0&&Number.isFinite(Date.parse(s.soldAt))&&Date.parse(s.soldAt)<=Date.now());
    const ordered=eligible.sort((a,b)=>Date.parse(b.soldAt)-Date.parse(a.soldAt));
    const seen=new Set();return ordered.filter(s=>{const id=ebayId(s.url);if(seen.has(id))return false;seen.add(id);return true}).slice(0,5);
  }
  function safeListing(l){
    const u=https(l.url);
    return u&&((l.source==='Vinted'&&/(^|\.)vinted\.co\.uk$|(^|\.)vinted\.com$/.test(u.hostname))||(l.source==='Facebook Marketplace'&&/(^|\.)facebook\.com$/.test(u.hostname)&&u.pathname.startsWith('/marketplace/')))&&l.currency==='GBP'&&l.active===true&&typeof l.id==='string'&&l.id.length>0&&typeof l.name==='string'&&l.name.length>0&&l.costsKnown===true;
  }
  function scan(listings,sales){
    return listings.filter(safeListing).map(l=>{
      const comps=latestComps(l,sales);
      const d={...l,comps,confirmed:comps.length===5,origin:'feed'};
      return {...d,result:evaluate(d)};
    }).filter(d=>!d.result.error).sort((a,b)=>{
      const rank={mega:0,good:1,unverified:2,above:3};const rankDiff=rank[a.result.tier]-rank[b.result.tier];return rankDiff||Number(b.grade==='ACE 10')-Number(a.grade==='ACE 10')||(a.result.percentage??Infinity)-(b.result.percentage??Infinity);
    });
  }
  return {evaluate,latestComps,scan,ebayId,https};
});
