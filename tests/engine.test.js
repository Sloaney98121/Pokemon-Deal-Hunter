const test=require('node:test'),assert=require('node:assert/strict'),E=require('../engine');
const sales=[90,110,95,105,100].map((price,i)=>({price,url:'https://www.ebay.co.uk/itm/'+(123456789000+i)}));
const deal=(asking,postage=0,fees=0,comps=sales,confirmed=true)=>E.evaluate({asking,postage,fees,comps,confirmed});
test('exact 50% threshold; fees included',()=>{assert.equal(deal(42,3,5).tier,'mega');assert.equal(deal(42.01,3,5).tier,'good');assert.equal(deal(42,3,5).market,100)});
test('exact 75% threshold; one penny above is not good',()=>{assert.equal(deal(70,3,2).tier,'good');assert.equal(deal(70.01,3,2).tier,'above')});
test('five distinct sold links required; no fake confidence',()=>{assert.equal(deal(10,0,0,sales.slice(0,4)).tier,'unverified');assert.equal(deal(10,0,0,Array(5).fill(sales[0])).tier,'unverified');assert.equal(deal(10,0,0,sales,false).tier,'unverified');assert.equal(deal(10,0,0,sales.map(s=>({...s,url:'https://example.com/x'}))).tier,'unverified')});
test('missing, negative and invalid costs fail',()=>{assert.ok(deal(10,-1,1).error);assert.ok(deal('',0,0).error);assert.ok(deal(1,'',1).error)});
test('gross margin and offer cap',()=>{const r=deal(40,3,2);assert.equal(r.gross,55);assert.equal(r.maxAsking,70);assert.equal(r.maxMega,50)});
test('scan selects newest five unique exact comps, filters unsold or non-GBP',()=>{
 const base={matchKey:'product|ace|10|en',currency:'GBP',sold:true,exactPrice:true,source:'eBay'};
 const records=[...sales,{price:105,url:'https://www.ebay.co.uk/itm/123456789007'}].map((s,i)=>({...base,...s,soldAt:new Date(Date.now()-(10-i)*86400000).toISOString()}));
 records.push({...records[5],url:records[5].url+'?duplicate=1'},{...records[5],matchKey:'other'},{...records[5],currency:'USD'},{...records[5],exactPrice:false});
 const listing={id:'1',matchKey:base.matchKey,name:'Example',grade:'ACE 10',type:'Slab',source:'Vinted',currency:'GBP',url:'https://www.vinted.co.uk/items/123',active:true,costsKnown:true,asking:20,postage:3,fees:2};
 const [d]=E.scan([listing],records);assert.equal(d.comps.length,5);assert.equal(d.comps[0].price,105);assert.equal(d.result.tier,'mega');assert.equal(d.result.market,103);
 assert.equal(E.scan([{...listing,costsKnown:false}],records).length,0);assert.equal(E.scan([{...listing,matchKey:'missing'}],records)[0].result.tier,'unverified')
});
test('mega takes priority; ACE 10 comes first in each tier',()=>{
 const base={matchKey:'exact',currency:'GBP',sold:true,exactPrice:true,source:'eBay',soldAt:'2020-01-01'};
 const records=sales.map(s=>({...base,...s}));
 const l={matchKey:'exact',type:'Slab',source:'Facebook Marketplace',currency:'GBP',url:'https://www.facebook.com/marketplace/item/123',active:true,costsKnown:true,postage:0,fees:0};
 const r=E.scan([{...l,id:'1',name:'Good',grade:'ACE 10',asking:70},{...l,id:'2',name:'Mega',grade:'PSA 10',asking:40},{...l,id:'3',name:'ACE',grade:'ACE 10',asking:50}],records);
 assert.deepEqual(r.map(d=>d.id),['3','2','1'])
});
