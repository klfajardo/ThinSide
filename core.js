/* Shared by the browser, refresh script and node:test. No third-party code. */
const Lens = (() => {
  'use strict'
  const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
  const roots = {
    public: 'https://api.coingecko.com/api/v3/onchain',
    gt: 'https://api.geckoterminal.com/api/v2',
    pro: 'https://pro-api.coingecko.com/api/v3/onchain'
  }
  function address(s) {
    if(typeof s!=='string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) throw Error('Enter a public Solana pool address.')
    const abc='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
    let n=0n
    for (const c of s) n=n*58n+BigInt(abc.indexOf(c))
    if ((n===0n?0:Math.ceil(n.toString(2).length/8))+s.match(/^1*/)[0].length!==32)
      throw Error('Address does not represent 32 bytes.')
    return s
  }
  function url(pool, which='public') {
    if (!Object.hasOwn(roots,which)) throw Error('Unknown source.')
    return roots[which]+'/networks/solana/pools/multi/'+address(pool)+'?include_composition=true&include=base_token,quote_token,dex'
  }
  function number(v) {
    if (typeof v!=='number' && !(typeof v==='string' && /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v))) throw Error('Incomplete composition. No missing amount is treated as zero.')
    const n=Number(v)
    if (!Number.isFinite(n)||n<0 || (n===0&&/[1-9]/.test(String(v).split(/[eE]/)[0]))) throw Error('Invalid amount.')
    return n
  }
  function stats(r) {
    const u=number(r.u), o=number(r.o), total=number(r.total), sum=u+o
    number(r.units)
    if(!Number.isFinite(sum)||!sum||!total) throw Error('A positive pool value is needed.')
    const share=u/sum, gap=(total-sum)/total
    return {sum,share,gap,ppm:share*1e6,flag:Math.abs(gap)>.01}
  }
  function decode(doc,expected) {
    address(expected)
    const rows=Array.isArray(doc?.data)?doc.data:[doc?.data]
    const found=rows.filter(x=>x?.id==='solana_'+expected && x?.attributes?.address===expected)
    if (found.length!==1) throw Error('Expected exactly one matching Solana pool.')
    const {attributes:a,relationships:r}=found[0]
    function mint(side) {
      const id=r?.[side+'_token']?.data?.id
      if (typeof id!=='string'|| !id.startsWith('solana_')) throw Error('Missing Solana mint.')
      return address(id.slice(7))
    }
    const base=mint('base'), quote=mint('quote')
    if ((base===USDC)===(quote===USDC)) throw Error('Select a pool with exactly one native Circle USDC mint.')
    const usdcBase=base===USDC, side=usdcBase?'base':'quote', other=usdcBase?'quote':'base'
    const raw=(a.pool_name||a.name||'').split('/')[+usdcBase]?.trim().split(' ')[0]||''
    const label=/^[a-zA-Z0-9._$-]{1,14}$/.test(raw)&&raw.toUpperCase()!=='USDC'?raw:'TOKEN'
    const dex=String(r?.dex?.data?.id||'DEX').replace(/[^a-zA-Z0-9 -]/g,'').slice(0,26)
    const row={pool:expected,other:label,dex,usdcBase,mint:usdcBase?quote:base,
      u:number(a[side+'_token_liquidity_usd']),o:number(a[other+'_token_liquidity_usd']),
      units:number(a[side+'_token_balance']),total:number(a.reserve_in_usd)}
    stats(row)
    return row
  }
  function link(r) {return 'https://www.geckoterminal.com/solana/pools/'+address(r.pool)}
  function pair(r) {return r.usdcBase?'USDC / '+r.other:r.other+' / USDC'}
  function fmt(n,d=2,min=0) {
    if (n>0 && n<10**-d) return n.toExponential(2)
    return n.toLocaleString('en-US',{maximumFractionDigits:d,minimumFractionDigits:min})
  }
  function usd(n){return '$'+fmt(n,n>=10?2:6,2)}
  function pct(f){return fmt(f*100,Math.abs(f)<0.0001?10:4)+'%'}
  function brief(r) {
    const s=stats(r)
    return [pair(r)+'   /   '+r.dex+'   /   Solana',r.source+' · '+r.read,
      'Pool '+r.pool, 'Reported liquidity '+usd(r.total)+'. The source listed '+fmt(r.units,10)+' units, valued at '+usd(r.u)+'.',
      'USDC accounted for '+pct(s.share)+' of the two USD marks combined ('+usd(s.sum)+'). Other side '+usd(r.o)+'.',
      'Headline minus side sum, divided by headline: '+(s.gap*100).toFixed(4)+'%.'+(s.flag?' Recheck timing and valuation before citing.':''),
      r.mint?'Other mint '+r.mint:'Other mint was not captured in this archive.',
      'USDC mint matched '+USDC+'. The time refers to retrieval or import.',
      'Composition only. It cannot establish executable depth, fraud or affiliation. Verify the current reserves before publication.',
      link(r),'Powered by CoinGecko API · https://www.coingecko.com/en/api'].join('\n')
  }
  return {address,USDC,url,decode,stats,link,pair,fmt,usd,pct,brief}
})()
if(typeof module!=='undefined') module.exports=Lens
