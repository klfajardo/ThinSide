const test=require('node:test'), assert=require('node:assert/strict')
const L=require('./core.js'), A=require('./audit.js'), c=require('./cases.js')
const rows=A.archive(c), lead=rows[0]
function example(baseUSDC=false) {
  const [base,quote]=baseUSDC?[L.USDC,lead.mint]:[lead.mint,L.USDC]
  const token=m=>({data:{id:'solana_'+m}})
  return {data:[{id:'solana_'+lead.pool,attributes:{
    name:baseUSDC?'USDC / TEST':'TEST / USDC',address:lead.pool,reserve_in_usd:'1000',
    base_token_balance:'42',quote_token_balance:'77',base_token_liquidity_usd:'900',quote_token_liquidity_usd:'100'},
    relationships:{base_token:token(base),quote_token:token(quote)}}]}
}
test('eight real observations have unique, valid addresses',()=>{
 assert.equal(new Set(rows.map(r=>L.address(r.pool))).size,8)
 for(const row of rows)assert.ok(L.stats(row).share>=0&&L.stats(row).share<=1)
})
test('one name can refer to two mints',()=>{assert.equal(lead.other,rows[1].other);assert.notEqual(lead.mint,rows[1].mint)})
test('finalized captures and four comparisons',()=>{
 assert.ok(c.first.slot<c.last.slot)
 assert.equal(rows.filter(row=>row.vault).length,4)
 for(const r of rows.filter(row=>row.vault))assert.ok(/^\d+$/.test(r.vault.after)&&/^\d+$/.test(r.vault.before))
})
test('source comparison logic',()=>{
 const stable={before:'660',after:'660'}
 assert.equal(A.status({vault:stable,units:3.698392}).state,'review')
 assert.equal(A.status({vault:stable,units:.00066}).state,'within')
 assert.equal(A.status({vault:{...stable,before:'661'},units:3}).state,'moving')
 assert.equal(A.status({units:1}).state,'none')
 assert.equal(A.status({vault:{before:'0',after:'0'},units:3}).ratio,null)
})
test('both positions of the Circle USDC mint',()=>{
 const x=L.decode(example(),lead.pool),y=L.decode(example(true),lead.pool)
 assert.equal(x.units,77);assert.equal(y.units,42);assert.equal(x.u,100);assert.equal(y.u,900)
 assert.equal(x.other,'TEST');assert.equal(y.other,'TEST')
})
test('different chain, token, pool or duplicate row fails',()=>{
 let x=example();x.data[0].id='eth_'+lead.pool;assert.throws(()=>L.decode(x,lead.pool))
 x=example();x.data[0].relationships.quote_token.data.id='solana_'+lead.mint;assert.throws(()=>L.decode(x,lead.pool))
 assert.throws(()=>L.decode(example(),rows[1].pool))
 x=example();x.data.push(x.data[0]);assert.throws(()=>L.decode(x,lead.pool))
})
test('omissions, NaN, infinity and negatives fail closed',()=>{
 for(const u of [null,undefined,'',true,-1,'-9','0x123','1e999','1e-999',NaN,Infinity])assert.throws(()=>L.stats({...lead,u}))
})
test('zero on one side is defined, zero sum is not',()=>{
 assert.equal(L.stats({...lead,u:0}).ppm,0)
 assert.throws(()=>L.stats({...lead,u:0,o:0}))
})
test('headline is never the share denominator',()=>{
 const s=L.stats({...lead,total:110,u:30,o:70})
 assert.equal(s.share,.3);assert.equal(s.ppm,300000);assert.ok(s.flag)
})
test('unknown URL inputs and invalid byte lengths fail',()=>{
 for(let p of ['1234','/../../','1'.repeat(40),'C'.repeat(34),lead.pool+'?key=1'])assert.throws(()=>L.url(p))
 assert.throws(()=>L.url(lead.pool,'constructor'))
 assert.match(L.url(lead.pool),/include_composition=true/)
})
test('prevents token labels from becoming markup',()=>{
 const x=example();x.data[0].attributes.name='<img> / USDC'
 assert.equal(L.decode(x,lead.pool).other,'TOKEN')
})
test('note preserves identity, source, timestamp and scope',()=>{
 const b=L.brief(lead)+A.notes(lead)
 for(const word of [lead.pool,lead.mint,c.source,lead.read,lead.vault.address,c.last.slot,'CoinGecko','depth'])assert.ok(b.includes(word))
})
if(process.env.EVIDENCE){
 test('raw responses match all published hashes and normalized observations',()=>{
   const fs=require('node:fs'),crypto=require('node:crypto')
   for(const [name,meta] of Object.entries(c.requests)){
     const buf=fs.readFileSync(process.env.EVIDENCE+'/'+name+'.json')
     assert.equal(crypto.createHash('sha256').update(buf).digest('hex'),meta.sha256)
     if(name==='composition') for(const r of rows){
       const decoded=L.decode(JSON.parse(buf),r.pool)
       for(const key of Object.keys(decoded))assert.equal(decoded[key],r[key])
     }
     if(['before','after'].includes(name)){
       const data=JSON.parse(buf).result
       assert.equal(data.context.slot,(name==='before'?c.first:c.last).slot)
       for(const [i,item] of data.value.entries()){
         const a=item.data.parsed.info
         assert.equal(a.mint,L.USDC);assert.equal(a.owner,rows[i].pool)
         assert.equal(a.tokenAmount.amount,rows[i].vault[name])
       }
     }
   }
 })
}
