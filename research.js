/* Public research feed: estimates, not a live scanner or verified quotes. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.ResearchEngine=factory()})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const pennies=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100000000?Math.round(n*100):null;
  const salePence=s=>{if(!s||!Number.isFinite(s.amount)||s.amount<=0)return null;if(s.currency==='GBP')return pennies(s.amount);if(s.currency==='USD'&&Number.isFinite(s.gbpRate)&&s.gbpRate>0)return pennies(s.amount*s.gbpRate);return null};
  const feePence=asking=>Math.round(asking*.05)+70;
  const tier=p=>!Number.isFinite(p)?'unverified':p<=50?'mega':p<=75?'good':p<=85?'near':'above';
  function itemMarket(item){const prices=(Array.isArray(item.sales)?item.sales:[]).map(salePence);if(prices.length===5&&prices.every(x=>x!==null))return {pence:Math.round(prices.reduce((a,b)=>a+b,0)/5),sample:true};return {pence:pennies(item.marketGuide),sample:false}}
  function evaluate(d){
    if(!d||!Array.isArray(d.items)||!d.items.length)return null;
    const itemPrices=d.items.map(i=>pennies(i.asking)),values=d.items.map(itemMarket);
    if(itemPrices.some(x=>x===null)||values.some(x=>x.pence===null))return null;
    const asking=itemPrices.reduce((a,b)=>a+b,0),market=values.reduce((a,b)=>a+b.pence,0);
    if(market<=0)return null;
    const offer=pennies(d.offer),target=offer??asking,postage=pennies(d.postage),fee=feePence(target),
      total=target+fee+(postage??0),askTotal=asking+feePence(asking)+(postage??0),percentage=total*100/market,askPercentage=askTotal*100/market;
    return {asking:asking/100,market:market/100,offer:offer===null?null:offer/100,postage:postage===null?null:postage/100,fee:fee/100,total:total/100,askTotal:askTotal/100,percentage,askPercentage,
      maxGood:Math.floor(market*.75)/100,maxMega:Math.floor(market*.5)/100,gross:(market-total)/100,tier:tier(percentage),askTier:tier(askPercentage),verified:false,allFive:values.every(v=>v.sample)};
  }
  function normalize(doc){if(!doc||doc.schema!==1||!Array.isArray(doc.deals))throw Error('Unsupported research feed');const ids=new Set();return doc.deals.filter(d=>d&&typeof d.id==='string'&&d.id.length>0&&typeof d.name==='string'&&d.name.length>0&&Array.isArray(d.items)&&!ids.has(d.id)&&evaluate(d)&&ids.add(d.id)).map(d=>({...d,id:'research:'+d.id,origin:'research',grade:[...new Set(d.items.map(i=>i.grade).filter(Boolean))].join(' + '),result:evaluate(d)}))}
  return {evaluate,itemMarket,salePence,tier,normalize};
});
