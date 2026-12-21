/* Persistent public research feed: evidence-checked snapshots and provisional estimates. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.ResearchEngine=factory()})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const pennies=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100000000?Math.round(n*100):null;
  const salePence=s=>{if(!s||!Number.isFinite(s.amount)||s.amount<=0)return null;if(s.currency==='GBP')return pennies(s.amount);if(s.currency==='USD'&&Number.isFinite(s.gbpRate)&&s.gbpRate>0)return pennies(s.amount*s.gbpRate);return null};
  const feePence=asking=>Math.round(asking*.05)+70;
  const tier=p=>!Number.isFinite(p)?'unverified':p<=50?'mega':p<=75?'good':p<=85?'near':'above';
  function itemMarket(item){const prices=(Array.isArray(item.sales)?item.sales:[]).map(salePence);if(prices.length===5&&prices.every(x=>x!==null))return {pence:Math.round(prices.reduce((a,b)=>a+b,0)/5),sample:true};return {pence:pennies(item.marketGuide),sample:false}}
  const ebayId=url=>{try{const u=new URL(url);return u.protocol==='https:'&&/(^|\.)ebay\.(co\.uk|com)$/.test(u.hostname)?u.pathname.match(/\/itm\/(?:[^/]+\/)?(\d{9,15})(?:\/|$)/)?.[1]:null}catch{return null}};
  function listingId(url,source){try{const u=new URL(url);if(u.protocol!=='https:')return null;
    if(source==='Vinted'&&/(^|\.)vinted\.co\.uk$/.test(u.hostname))return u.pathname.match(/^\/items\/(\d+)(?:-|\/|$)/)?.[1]||null;
    if(source==='Facebook Marketplace'&&/(^|\.)facebook\.com$/.test(u.hostname))return u.pathname.match(/^\/marketplace\/item\/(\d+)(?:\/|$)/)?.[1]||null;
  }catch{}return null}
  const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(s)&&Number.isFinite(Date.parse(s))&&Date.parse(s)<=Date.now();
  function confirmed(d){
    if(d.status!=='candidate'||d.verification!=='checked'||d.costsKnown!==true||!validDate(d.checkedOn)||pennies(d.postage)===null||pennies(d.fees)===null||(d.bundlePrice!=null&&(d.items.length<2||pennies(d.bundlePrice)===null||d.bundlePrice>d.items.reduce((sum,i)=>sum+i.asking,0)))||d.offer!=null)return false;
    if(d.items.length>1&&(d.type!=='Bundle'||typeof d.seller!=='string'||!d.seller.trim()||d.sameSellerConfirmed!==true))return false;
    const listings=new Set(),sales=new Set();
    return d.items.every(i=>{
      const id=listingId(i.url,d.source);
      if(!id||listings.has(id)||i.active!==true||i.exactMatchConfirmed!==true||typeof i.matchKey!=='string'||!i.matchKey.trim()||!Array.isArray(i.sales)||i.sales.length!==5)return false;
      listings.add(id);
      let prior=Infinity;
      return i.sales.every(s=>{
        if(!s)return false;const sid=ebayId(s.url),date=Date.parse(s.soldAt);
        if(!sid||sales.has(sid)||s.currency!=='GBP'||s.sold!==true||s.exactPrice!==true||s.matchKey!==i.matchKey||salePence(s)===null||!validDate(s.soldAt)||date>prior||date>Date.parse(d.checkedOn.slice(0,10)+'T23:59:59Z'))return false;
        prior=date;sales.add(sid);return true;
      });
    });
  }
  function evaluate(d){
    if(!d||!Array.isArray(d.items)||!d.items.length||d.items.some(i=>!i||typeof i!=='object'))return null;
    const itemPrices=d.items.map(i=>pennies(i.asking)),values=d.items.map(itemMarket);
    if(itemPrices.some(x=>x===null)||values.some(x=>x.pence===null))return null;
    const verified=confirmed(d),asking=itemPrices.reduce((a,b)=>a+b,0),market=verified?d.items.reduce((sum,i)=>sum+i.sales.reduce((a,s)=>a+salePence(s),0)/5,0):values.reduce((a,b)=>a+b.pence,0);
    if(market<=0)return null;
    const offer=pennies(d.offer),publicPrice=verified?pennies(d.bundlePrice):null,target=publicPrice??offer??asking,postage=pennies(d.postage),fee=verified?pennies(d.fees):feePence(target),
      total=target+fee+(postage??0),askTotal=verified?total:asking+feePence(asking)+(postage??0),percentage=total*100/market,askPercentage=askTotal*100/market;
    return {asking:asking/100,market:market/100,offer:offer===null?null:offer/100,postage:postage===null?null:postage/100,fee:fee/100,total:total/100,askTotal:askTotal/100,percentage,askPercentage,
      maxGood:Math.floor(market*.75)/100,maxMega:Math.floor(market*.5)/100,gross:(market-total)/100,tier:tier(percentage),askTier:tier(askPercentage),verified,price:target/100,maxNear:Math.floor(market*.85)/100,allFive:values.every(v=>v.sample)};
  }
  function normalize(doc){if(!doc||doc.schema!==1||!Array.isArray(doc.deals))throw Error('Unsupported research feed');const ids=new Set();return doc.deals.filter(d=>d&&typeof d.id==='string'&&d.id.length>0&&typeof d.name==='string'&&d.name.length>0&&Array.isArray(d.items)&&!ids.has(d.id)&&evaluate(d)&&ids.add(d.id)).map(d=>({...d,id:'research:'+d.id,origin:'research',grade:[...new Set(d.items.map(i=>i.grade).filter(Boolean))].join(' + '),result:evaluate(d)}))}
  function compare(a,b){
    const rank={mega:0,good:1,near:2,above:3,unverified:4},state=d=>d.status==='pass'?3:d.result.verified?0:d.status==='candidate'?1:2;
    return state(a)-state(b)||rank[a.result.tier]-rank[b.result.tier]||Number(/\bACE 10\b/i.test(b.grade))-Number(/\bACE 10\b/i.test(a.grade))||a.result.percentage-b.result.percentage;
  }
  return {evaluate,itemMarket,salePence,tier,normalize,compare};
});
