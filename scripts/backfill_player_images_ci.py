import os, time, requests
base=os.environ['SUPABASE_URL']; key=os.environ['SUPABASE_ANON_KEY']
headers={'apikey':key,'Authorization':f'Bearer {key}'}
targets=[]; offset=0
while True:
    r=requests.get(f'{base}/rest/v1/player_image_backfill_targets',params={'select':'id,sofascore_player_id','limit':1000,'offset':offset},headers=headers,timeout=30)
    r.raise_for_status(); batch=r.json(); targets+=batch
    if len(batch)<1000: break
    offset+=1000
print('Targets:',len(targets))
ok=0; failed=[]
for i,p in enumerate(targets,1):
    pid=str(p['id']); sid=p['sofascore_player_id']
    try:
        ir=requests.get(f'https://img.sofascore.com/api/v1/player/{sid}/image',headers={'User-Agent':'Mozilla/5.0','Accept':'image/*,*/*;q=0.8','Referer':'https://www.sofascore.com/'},timeout=20)
        if ir.status_code!=200 or not ir.content:
            failed.append((pid,sid,f'fetch {ir.status_code}')); continue
        ctype=ir.headers.get('content-type','image/png').split(';')[0]
        ext='webp' if 'webp' in ctype else ('jpg' if 'jpeg' in ctype or 'jpg' in ctype else 'png')
        ur=requests.post(f'{base}/storage/v1/object/football-player-images/{pid}.{ext}',headers={**headers,'Content-Type':ctype,'x-upsert':'true'},data=ir.content,timeout=30)
        if ur.status_code not in (200,201):
            failed.append((pid,sid,f'upload {ur.status_code}: {ur.text[:100]}')); continue
        ok+=1
    except Exception as e:
        failed.append((pid,sid,str(e)))
    if i%100==0: print(f'{i}/{len(targets)} uploaded={ok} failed={len(failed)}')
    time.sleep(0.02)
print(f'FINAL uploaded={ok} failed={len(failed)} total={len(targets)}')
if failed: print('First failures:',failed[:20])
if ok==0: raise SystemExit('No images uploaded')
