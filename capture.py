"""Rebuild the eight case files from public, read-only data. Python 3.10+.
No secrets required. The optional CoinGecko key is used only on its official host.
Pass --evidence to retain local private response copies, never commit them.
"""
import argparse, datetime as dt, json, hashlib, os, pathlib, re, urllib.request, concurrent.futures
HERE=pathlib.Path(__file__).resolve().parent
USDC='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
TOKEN='TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
CLMM='CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK'
RPC='https://api.mainnet-beta.solana.com'
RAY='https://api-v3.raydium.io/pools/'
PRO=os.getenv('COINGECKO_PLAN','demo').lower()=='pro'
KEY=os.getenv('COINGECKO_API_KEY','').strip()
CG='https://'+('pro-' if PRO and KEY else '')+'api.coingecko.com/api/v3/'
GT='https://api.geckoterminal.com/api/v2/'
def now():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None
def need(condition,text):
    if not condition: raise ValueError(text)
def fetch(label,url,body=None):
    headers={'Accept':'application/json','User-Agent':'ThinSide-Research/1.0'}
    if KEY and url.startswith(CG):
        headers['x-cg-'+('pro' if PRO else 'demo')+'-api-key']=KEY
    if body: headers['Content-Type']='application/json'
    req=urllib.request.Request(url,headers=headers,data=json.dumps(body).encode() if body else None)
    start=now()
    with urllib.request.build_opener(NoRedirect).open(req,timeout=40) as f:
        raw=f.read(2_000_001)
        need(len(raw)<=2_000_000,'Oversized input')
        info={'url':url,'start':start,'received':now(),'date':f.headers.get('Date'),'sha256':hashlib.sha256(raw).hexdigest()}
    if args.evidence:
        args.evidence.mkdir(parents=True,exist_ok=True)
        (args.evidence/(label+'.json')).write_bytes(raw)
    record[label]=info
    print(label,info['received'],info['sha256'][:12],flush=True)
    return json.loads(raw)
def rpc(label,method,params):
    out=fetch(label,RPC,{'jsonrpc':'2.0','id':1,'method':method,'params':params})
    need('result' in out, str(out.get('error','Invalid RPC response')))
    return out['result']
def block_time(slot):
    result=rpc('time-'+str(slot),'getBlockTime',[slot])
    return dt.datetime.fromtimestamp(result,dt.timezone.utc).isoformat() if result else None
def measure(label,vaults,owners):
    out=rpc(label,'getMultipleAccounts',[vaults,{'commitment':'finalized','encoding':'jsonParsed'}])
    amounts=[]
    for a,owner in zip(out['value'],owners,strict=True):
        need(a and a['owner']==TOKEN and not a['executable'],'Unexpected token program')
        info=a['data']['parsed']['info']
        need(info['mint']==USDC and info['owner']==owner,'Wrong USDC mint or pool authority')
        amount=info['tokenAmount']
        need(amount['decimals']==6 and amount['amount'].isdigit(),'Unexpected USDC units')
        amounts.append(amount['amount'])
    return {'slot':out['context']['slot'],'atoms':amounts}
def capture():
    pools=json.loads((HERE/'pools.json').read_text())
    need(len(set(pools))==len(pools)==8 and all(re.fullmatch('[1-9A-HJ-NP-Za-km-z]{32,44}',p) for p in pools),'Eight pool IDs required')
    selected=pools[:4]
    keys={p['id']:p for p in fetch('keys',RAY+'key/ids?ids='+','.join(selected))['data'] if p}
    vaults=[]
    for pid in selected:
        p=keys[pid]
        need(p['programId']==CLMM,'Unexpected Raydium program')
        sides=[s for s in 'AB' if p['mint'+s]['address']==USDC]
        need(len(sides)==1,'Expected USDC')
        vaults.append(p['vault'][sides[0]])
    need(len(set(vaults))==4,'Unexpected repeated vault')
    first=measure('before',vaults,selected)
    path='networks/solana/pools/multi/'+','.join(pools)+'?include_composition=true&include=base_token,quote_token,dex'
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as t:
        feed=t.submit(fetch,'composition',(CG+'onchain/' if KEY else GT)+path)
        ref=t.submit(fetch,'reference',CG+'simple/price?ids=usd-coin&vs_currencies=usd&include_last_updated_at=true')
        dex=t.submit(fetch,'raydium',RAY+'info/ids?ids='+','.join(selected))
        doc=feed.result()
        last=measure('after',vaults,selected)
        mark=ref.result()['usd-coin']
        dexrows={v['id']:v for v in dex.result()['data'] if v}
    need(last['slot']>first['slot'],'Finalized slots did not advance. Repeat later.')
    for s in [first,last]:
        try:s['blockTime']=block_time(s['slot'])
        except Exception as e:s['blockTime']=None;print('Block time unavailable',e)
    rows={row['attributes']['address']:row for row in doc['data']}
    need(set(rows)==set(pools),'Incomplete pool response')
    observations=[]
    for i,pid in enumerate(pools):
        row=rows[pid]
        attr=row['attributes']
        rel=row['relationships']
        def tok(s):return rel[s+'_token']['data']['id'].removeprefix('solana_')
        need(row['id']=='solana_'+pid and (tok('base')==USDC)!=(tok('quote')==USDC),'Inconsistent relationship')
        base=tok('base')==USDC
        us,other=('base','quote') if base else ('quote','base')
        item=dict(pool=pid,other=(attr['name'].split('/')[int(base)]).strip().split(' ')[0],
            dex=rel['dex']['data']['id'],mint=tok(other),usdcBase=base,
            units=attr[us+'_token_balance'],u=attr[us+'_token_liquidity_usd'],o=attr[other+'_token_liquidity_usd'],total=attr['reserve_in_usd'])
        need(re.fullmatch(r'[a-zA-Z0-9._$-]{1,14}',item['other']) and re.fullmatch(r'[a-zA-Z0-9-]{1,26}',item['dex']),'Unexpected display label')
        if i<4:
            p=dexrows[pid]
            side='A' if p['mintA']['address']==USDC else 'B'
            need(p['mint'+side]['address']==USDC and p['programId']==CLMM,'Bad DEX identity')
            need(p['mint'+('A' if side=='B' else 'B')]['address']==item['mint'],'Other mint mismatch')
            item['vault']={'address':vaults[i],'before':first['atoms'][i],'after':last['atoms'][i],'dexUnits':p['mintAmount'+side]}
        observations.append(item)
    for reading in (first,last):reading.pop('atoms')
    result=dict(source='CoinGecko API' if KEY else 'GeckoTerminal API',usdc=mark,first=first,last=last,
        observations=observations,requests=record)
    # The only file placed in the app is a small attributed extract.
    text=json.dumps(result,indent=2,ensure_ascii=True,sort_keys=True).replace('<',r'\u003c')
    temp=HERE/'cases.js.tmp'
    temp.write_text('const capture = '+text+'\nif (typeof module!=="undefined") module.exports=capture\n')
    temp.replace(HERE/'cases.js')
if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('--evidence',type=pathlib.Path)
    args=cli.parse_args()
    record={}
    capture()
