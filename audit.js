const Audit=((Lens)=>{
  const CLMM='CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK'
  const circle='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
  const {fmt,address,usd}=Lens
  const priceURL='https://api.coingecko.com/api/v3/simple/price?ids=usd-coin&vs_currencies=usd&include_last_updated_at=true'
  const rpc='https://api.mainnet-beta.solana.com'
  const api='https://api-v3.raydium.io/pools/'
  const stamp=raw=>new Date(raw).toISOString().slice(0,19).replace('T',' ')+' UTC'
  const archive=doc=>doc.observations.map(obs=>{
    const row={...obs,kind:'archive',read:stamp(doc.requests.composition.received),source:doc.source+' snapshot',
      reference:doc.usdc,first:doc.first,last:doc.last}
    for (const field of ['total','u','o','units']){
      if(typeof row[field]!=='string'||!/^\d+(\.\d+)?$/.test(row[field]))throw Error('Missing amount.')
      row[field]=Number(row[field])
    }
    address(row.pool);address(row.mint)
    if(!/^[a-zA-Z0-9._$-]{1,14}$/.test(row.other)||!/^[a-zA-Z0-9-]{1,26}$/.test(row.dex))throw Error('Bad label.')
    if(row.vault)address(row.vault.address)
    Lens.stats(row)
    return row
  })
  function status(row) {
    if(!row.vault)return {state:'none',message:'Composition only. No independent vault reading in this case.'}
    const v=row.vault
    const before=Number(v.before)/1e6,after=Number(v.after)/1e6
    const stable=v.before===v.after
    const discrepancy=Math.abs(row.units-after)>Math.max(.00000051,after*.01)
    const state=!stable?'moving':discrepancy?'review':'within'
    const ratio=after?row.units/after:null
    const msg={moving:'The vault balance changed between reads. Compare the timestamps.',review:ratio>2?'The API shows '+fmt(ratio,0)+'× the USDC observed at each of two finalized slots.':'The API balance differs from both vault readings by more than 1%.',within:'The API balance agrees with both vault readings within 1%.'}
    return {before,after,state,ratio,message:msg[state]}
  }
  function notes(row) {
    const s=status(row), v=row.vault
    const info=[s.message]
    if(v)info.push('Raydium USDC vault '+v.address,
      'Finalized slot '+row.first.slot+'   /   '+fmt(s.before,6)+' USDC',
      'Finalized slot '+row.last.slot+'   /   '+fmt(s.after,6)+' USDC',
      'Raydium API '+(Number.isFinite(v.dexUnits)?fmt(v.dexUnits,6)+' USDC':'unavailable'),
      'Only endpoint values were checked. Source clocks, definitions and caches can differ.',
      'https://solscan.io/account/'+v.address)
    if(row.reference)info.push('CoinGecko USDC reference '+usd(row.reference.usd)+' at '+stamp(row.reference.last_updated_at*1000)+'. Feed units at this price '+usd(row.units*row.reference.usd)+'.')
    return info.join('\n')
  }
  async function get(url,payload=null) {
    const options={cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(16000)}
    if(payload)Object.assign(options,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
    const response=await fetch(url,options)
    if(!response.ok) throw Error('HTTP '+response.status)
    return response.json()
  }
  async function readVault(vault,pool) {
    const res=await get(rpc,{jsonrpc:'2.0',id:1,method:'getMultipleAccounts',params:[[address(vault)],{commitment:'finalized',encoding:'jsonParsed'}]})
    const item=res.result?.value?.[0],info=item?.data?.parsed?.info
    if(item?.owner!=='TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'||info?.mint!==circle||info?.owner!==pool||info.tokenAmount.decimals!==6||!/^\d+$/.test(info.tokenAmount.amount))
      throw Error('Could not verify Solana token account.')
    return {slot:res.result.context.slot,atoms:info.tokenAmount.amount}
  }
  async function live(pool,progress) {
    address(pool)
    let vault,first,side,key
    progress('Looking for a Raydium USDC vault…')
    try {
      key=(await get(api+'key/ids?ids='+pool)).data.find(k=>k?.id===pool)
      if(key?.programId===CLMM){
        side=['A','B'].find(s=>key['mint'+s]?.address===circle)
        if(side){
          vault=address(key.vault[side])
          first=await readVault(vault,pool)
        }
      }
    }catch{first=null}
    progress('Reading CoinGecko and GeckoTerminal…')
    const ref=get(priceURL).then(o=>o['usd-coin']).catch(()=>null)
    const dex=first?get(api+'info/ids?ids='+pool).then(o=>o.data.find(k=>k?.id===pool)?.['mintAmount'+side]).catch(()=>null):null
    const data=await get(Lens.url(pool,'gt'))
    const row={...Lens.decode(data,pool),kind:'api',source:'GeckoTerminal API',read:stamp(Date.now())}
    if(first&&key['mint'+(side==='A'?'B':'A')]?.address===row.mint){
      progress('Checking a second finalized Solana slot…')
      try{
        let last=await readVault(vault,pool)
        if(last.slot===first.slot){await new Promise(ok=>setTimeout(ok,1300));last=await readVault(vault,pool)}
        if(last.slot>first.slot){
          row.first=first;row.last=last
          row.vault={address:vault,before:first.atoms,after:last.atoms,dexUnits:await dex}
        }
      }catch{/* Keep the composition, never borrow a cached vault reading. */}
    }
    const mark=await ref
    if(mark&&Number.isFinite(mark.usd)&&Number.isFinite(mark.last_updated_at))row.reference=mark
    return row
  }
  return {archive,status,notes,live,stamp,priceURL}
 })(typeof module!=='undefined'?require('./core.js'):Lens)
if(typeof module!=='undefined')module.exports=Audit
