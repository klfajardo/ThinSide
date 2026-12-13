'use strict'
const $=id=>document.getElementById(id)
const {pair,stats,fmt,pct,usd,link}=Lens
const brief=row=>Lens.brief(row)+'\n\n'+Audit.notes(row)
const cases=Audit.archive(capture)
let r=cases[0], mode='cases'
const compact=n=>n>=1e9?'$'+fmt(n/1e9,3)+'B':n>=1e6?'$'+fmt(n/1e6,3)+'M':n>=1e3?'$'+fmt(n/1e3,2)+'K':usd(n)
const short=s=>s.slice(0,5)+'…'+s.slice(-4)
const nice=n=>n<.01?usd(n):n<1?'$'+fmt(n,3):'$'+fmt(n,n<100?2:0)
const txt=(id,x)=>{$(id).textContent=x}
function save(name,string,mime) {
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([string],{type:mime}))
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1500)
}
function ruler(selected,width=650) {
  // One equal horizontal step for each power of ten. Values below $0.001
  // are shown at the left boundary and labelled with their original value.
  const w=width<430?345:650
  const delta=w===345?22:31
  const x=n=>delta+(w-2*delta)*Math.max(0,Math.min(1,(Math.log10(n||.0001)+3)/9))
  const a=stats(selected).ppm, v=x(a)
  const label=nice(a)
  let s='<svg role="img" aria-label="'+label+' in USDC value per million dollars of marked inventory" viewBox="0 0 '+w+' 96" xmlns="http://www.w3.org/2000/svg" font-family="Arial,sans-serif">'
  s+='<path d="M'+delta+' 48H'+(w-delta)+'" stroke="#cddad4" stroke-width="6" stroke-linecap="round"/>'
  s+='<path d="M'+delta+' 48H'+v+'" stroke="#00765c" stroke-width="6" stroke-linecap="round"/>'
  for (let i=-3;i<=6;i++) {
    const p=x(10**i)
    s+='<path d="M'+p+' 54v6" stroke="#93a5a0"/>'
    if(i%3===0)s+='<text x="'+p+'" y="78" text-anchor="middle" font-size="12" fill="#53686b">'+({'-3':'$0.001',0:'$1',3:'$1K',6:'$1M'})[i]+'</text>'
  }
  for(const c of cases) {
    if(c.pool!==selected.pool)s+='<circle cx="'+x(stats(c).ppm)+'" cy="48" r="5.3" fill="#849b9c" stroke="#fff" stroke-width="1.3"><title>'+pair(c)+' · '+nice(stats(c).ppm)+'</title></circle>'
  }
  s+='<circle cx="'+v+'" cy="48" r="8" fill="#005b4c" stroke="#fff" stroke-width="2.2"/><path d="M'+v+' 26v12" stroke="#006b59"/><text x="'+Math.min(w-48,Math.max(48,v))+'" y="21" fill="#006b59" font-weight="700" font-size="16" text-anchor="middle">'+label+'</text></svg>'
  return s
}
function rank() {
  const order=cases.map((row,i)=>({row,i,...stats(row)}))
  if(mode==='total')order.sort((a,b)=>b.row.total-a.row.total)
  if(mode==='ppm')order.sort((a,b)=>b.ppm-a.ppm)
  $('list').replaceChildren()
  for(const {row,i,share} of order) {
    const item=document.createElement('button')
    item.className='item'
    item.dataset.index=i
    item.setAttribute('aria-pressed',String(r===row))
    const metric=mode==='ppm'?pct(share):mode==='total'?compact(row.total):fmt(row.units,6)
    item.innerHTML='<span class="num">0'+(i+1)+'</span><span><b>'+pair(row)+'</b><small>'+row.dex.replace('raydium-clmm','Raydium')+' · '+row.pool.slice(0,4)+'</small></span><span><b>'+metric+'</b><small>'+({cases:'USDC',total:'reported',ppm:'of side sum'})[mode]+'</small></span>'
    item.onclick=()=>{r=row;render();if(innerWidth<=850)$('focus').scrollIntoView({block:'start'})}
    $('list').append(item)
  }
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode))
}
function render() {
  const s=stats(r)
  txt('when',r.source+'  /  '+r.read)
  $('name').innerHTML=pair(r)+' &nbsp;<small>'+short(r.pool)+'</small>'
  txt('headline',compact(r.total))
  txt('units',fmt(r.units,6))
  txt('value',usd(r.u)+' at the reported mark')
  txt('dex',r.dex.replace('raydium-clmm','Raydium CLMM')+'  ·  '+usd(r.total))
  $('chart').innerHTML=ruler(r,$('chart').clientWidth)
  $('explanation').innerHTML='USDC accounts for <b>'+pct(s.share)+'</b> of the two sides valued together. Gray dots represent the other archived examples.'
  const v=Audit.status(r)
  $('check').className=(v.state==='review'||s.flag)?'warn':''
  const compare=r.vault?'<div><b>'+fmt(v.after,6)+' USDC on Solana</b><br>'+v.message+'</div>':'<div><b>Composition only</b><br>'+v.message+'</div>'
  $('check').innerHTML=compare+'<button id="evidence">See evidence ↗︎</button>'
  $('evidence').onclick=showEvidence
  $('market').textContent=r.reference?'At the CoinGecko reference price of '+usd(r.reference.usd)+', the API units are worth '+usd(r.reference.usd*r.units)+'.':'No independent reference price in this reading.'
  if(s.flag)$('market').textContent+=' The combined marks differ from the headline by more than 1%.'
  $('source').href=link(r)
  $('facts').innerHTML='<div><b>Solana pool address</b><code>'+r.pool+'</code></div><div><b>'+r.other+' side · '+usd(r.o)+'</b><code>'+(r.mint||'Other mint not captured in this example')+'</code></div>'
  if (r.mint&&cases.some(k=>k.other===r.other&&k.mint&&k.mint!==r.mint)){
    $('facts').innerHTML+='<p><b>Same label, different mints.</b> Cases 01 and 02 are separate assets. Compare the full token addresses before combining any figures. <a href="https://dexpaprika.com/solana/pool/'+r.pool+'" target="_blank" rel="noopener">Check token IDs ↗</a></p>'
  }
  rank()
}
function popup(title,html) {
  txt('title',title)
  $('content').innerHTML=html
  if(!$('popup').open)$('popup').showModal()
}
$('close').onclick=()=>$('popup').close()
$('brief').onclick=()=>{
  popup('Reporting note','<p>Keep the pool address and collection context with the numbers.</p><textarea id="note" readonly aria-label="Reporting note"></textarea><div class="buttons"><button class="dark" id="save">Save note ↓</button><button class="plain" id="copy">Copy text</button></div><p id="status" role="status"></p>')
  $('note').value=brief(r)
  $('save').onclick=()=>save('ThinSide-'+r.pool.slice(0,7)+'.txt',brief(r),'text/plain')
  $('copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(brief(r));txt('status','Copied.')}
    catch{$('note').select();txt('status','Text selected. Use your system copy shortcut.')}
  }
}
$('card').onclick=()=>{
  const s=stats(r)
  const line=(x,y,size,str,color='#143239',weight=400)=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'" font-weight="'+weight+'">'+str+'</text>'
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="680" viewBox="0 0 1000 680" font-family="Arial,sans-serif"><rect width="1000" height="680" fill="#f4f6f2"/>'+
    '<rect width="1000" height="76" fill="#132e34"/>'+line(45,48,27,'ThinSide   /   Solana','#b7f78a',700)+line(430,46,16,r.source+' · '+r.read,'white')+
    line(45,145,42,pair(r)+'   /   '+r.dex,'#132e34',700)+line(45,198,20,'Reported liquidity')+line(520,198,20,'USDC units in API')+
    line(45,250,36,usd(r.total),'#132e34',700)+line(520,250,36,fmt(r.units,8),'#006b59',700)+
    line(45,310,20,'USDC value per $1M of combined marks    /    Log scale    /    Gray dots are archive cases')+
    '<g transform="translate(42 328) scale(1.4)">'+ruler(r,650).replace('<svg ','<svg width="650" height="96" ')+'</g>'+
    line(45,485,21,'USDC '+usd(r.u)+'   ·   Other side '+usd(r.o)+'   ·   USDC share '+pct(s.share))+
    line(45,525,18,r.vault?'Finalized Solana slot '+r.last.slot+'    /    '+fmt(Audit.status(r).after,6)+' USDC in the vault. Source times can differ.':'Independent vault balance unavailable. Source times can differ.')+
    line(45,565,18,'Composition only. This does not measure executable depth or establish fraud.')+
    line(45,610,16,link(r))+line(45,646,16,'Powered by CoinGecko API   ·   https://www.coingecko.com/en/api   ·   GeckoTerminal')+'</svg>'
  save('ThinSide-'+r.pool.slice(0,7)+'.svg',svg,'image/svg+xml')
}
function showEvidence(){
  const v=Audit.status(r)
  const s=stats(r)
  const ref=r.reference
  const lines=[['Composition API',fmt(r.units,6)+' USDC']]
  if(r.vault)lines.push(['Solana · slot '+r.first.slot,fmt(v.before,6)+' USDC'],['Solana · slot '+r.last.slot,fmt(v.after,6)+' USDC'],['Raydium API',Number.isFinite(r.vault.dexUnits)?fmt(r.vault.dexUnits,6)+' USDC':'Unavailable'])
  if(ref)lines.push(['USDC price · CoinGecko',usd(ref.usd)],['API units at that price',usd(ref.usd*r.units)])
  lines.push(['Total of both side marks',usd(s.sum)],['Headline gap',Math.abs(s.gap)<.000001?'Below 0.0001%':(s.gap*100).toFixed(4)+'%'])
  popup('Source comparison','<p>'+r.source+' · '+r.read+'</p><div id="table">'+lines.map(([name,val])=>'<div><span>'+name+'</span><b>'+val+'</b></div>').join('')+'</div><p><b>'+v.message+'</b> Data definitions, sampling times and caches may differ. Two reads cannot establish what happened between them.</p>'+
   (r.vault?'<a href="https://solscan.io/account/'+r.vault.address+'" target="_blank" rel="noopener">USDC vault ↗︎</a><code>'+r.vault.address+'</code>':'')+
   (ref?'<p>Price timestamp · '+Audit.stamp(ref.last_updated_at*1000)+'</p>':'')+
   (r.kind==='archive'?'<button class="plain" id="receipt">Save case record ↓</button>':''))
  if($('receipt'))$('receipt').onclick=()=>save('ThinSide-check-'+r.pool.slice(0,6)+'.json',JSON.stringify({case:r,attribution:'Powered by CoinGecko API · https://www.coingecko.com/en/api',requests:capture.requests},null,2),'application/json')
}
$('how').onclick=$('more').onclick=()=>popup('Read the measurements',
  '<h3>What does a dollar measure here?</h3><p>Each token balance has a reported dollar value, called its mark. Divide the USDC mark by the sum of both marks. Multiply by one million for the chart. This is a composition ratio. It cannot price a hypothetical trade.</p>'+
  '<p>The ruler uses powers of ten. Values under $0.001, including zero, appear at its left edge. The label gives the measured value. Gray dots are selected comparisons from the archive.</p>'+
  '<h3>Why check the headline?</h3><p>The gap equals (reported liquidity minus combined marks) divided by reported liquidity. An absolute gap above 1% triggers a review. This is an editorial threshold. Prices, update times and rounding can differ. Concentrated liquidity can sit outside the active price range.</p>'+
  '<h3>Source and scope</h3><p>The eight examples come from one onchain API request, with a separate CoinGecko USDC price. The first four compare Raydium CLMM vaults on Solana before and after that request. We check the vault mint and authority. When both balances match we flag differences above 1%, allowing half a micro-USDC for rounding. The examples are handpicked. Each source has its own clock.</p>'+
  '<p>The refresh flow uses the <a href="https://docs.coingecko.com/reference/pools-addresses" target="_blank" rel="noopener">CoinGecko pool composition</a> schema via the public GeckoTerminal endpoint plus a direct CoinGecko reference price. The local capture script can use a CoinGecko key for both. Inspect and import require the <a href="https://developers.circle.com/stablecoins/usdc-contract-addresses" target="_blank" rel="noopener">Circle USDC mint</a> on either side. The time shown is receipt time. A file import is self-supplied, with no independent authentication.</p>')
function inspect(refresh) {
  popup('Inspect a Solana pool',
    '<p>Choose a public pool that includes native USDC. No wallet, account or private key is needed.</p><form id="request"><label for="pool">Solana pool address</label><input id="pool" maxlength="44" autocomplete="off" spellcheck="false"><button id="load" class="dark">Fetch composition</button></form>'+
    '<p id="status" role="status"></p><hr><label for="file">Or import a CoinGecko pool JSON file</label><input id="file" type="file" accept=".json,application/json"><p>Use the matching address above. Imports stay in this tab. Fetch checks public addresses via Raydium, GeckoTerminal and Solana RPC. It also requests the CoinGecko USDC price.</p>')
  $('pool').value=r.pool
  const dialog=$('popup'),form=$('request'),button=$('load'),status=$('status')
  function show(body,expected,source,kind) {
    const row=Lens.decode(body,expected)
    if (form!==$('request')||!dialog.open)return
    r={...row,source,kind,read:new Date().toISOString().slice(0,19).replace('T',' ')+' UTC'}
    dialog.close();render()
    $('focus').scrollIntoView({block:'nearest'})
  }
  $('file').onchange=async e=>{
    const file=e.target.files[0]; if(!file)return
    try{
      if(file.size>2000000) throw Error('Choose a JSON file under 2 MB.')
      show(JSON.parse(await file.text()),$('pool').value.trim(),'File import','import')
    }catch(e){status.textContent=e.message}
  }
  form.onsubmit=async e=>{
    e.preventDefault()
    let expected
    try{expected=Lens.address($('pool').value.trim())}catch(e){status.textContent=e.message;return}
    button.disabled=true;$('file').disabled=true;$('pool').disabled=true
    try {
      const row=await Audit.live(expected,m=>{status.textContent=m})
      if(form!==$('request')||!dialog.open)return
      r=row;dialog.close();render()
      $('focus').scrollIntoView({block:'nearest'})
      return
    }catch(e){status.textContent=e.message+'. Previous view unchanged. You can also import a pool response.'}
    if(form!==$('request')||!dialog.open)return
    button.disabled=false;$('file').disabled=false;$('pool').disabled=false
  }
  if(refresh)form.requestSubmit()
  else $('pool').select()
}
$('inspect').onclick=()=>inspect(false)
$('update').onclick=()=>inspect(true)
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;rank()})
window.onresize=()=>{$('chart').innerHTML=ruler(r,$('chart').clientWidth)}
render()
