"""Fetch the tagged CN calculator and the data served by the calculator, as one unit."""
import json, sys, urllib.request, pathlib, io, zipfile, re, tempfile, subprocess, time, hashlib
ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "site" / "lib"
REPO = 'Evenstar-tools/roco-calculator'
API = 'https://api.github.com/repos/' + REPO
RAW = 'https://raw.githubusercontent.com/' + REPO + '/'
def get(url):
    for attempt in range(3):
        try:
            req=urllib.request.Request(url, headers={'User-Agent':'roco-battle-sync', 'Cache-Control':'no-cache'})
            with urllib.request.urlopen(req,timeout=95) as res: return res.read()
        except OSError:
            if attempt==2: raise
            time.sleep(2+attempt)
def load(url): return json.loads(get(url))
def verify(condition, reason):
    if not condition: raise ValueError(reason)
def sync():
    tag = load(API+'/releases/latest')['tag_name']
    verify(re.fullmatch(r'v\d+\.\d+\.\d+',tag),'Unexpected release tag')
    config = load(RAW+tag+'/config/preview-release.json')
    rev=config['sourceRevision']
    verify(re.fullmatch('[0-9a-f]{40}',rev) and config['schemaVersion']==1,'Unexpected CN pin')
    data=get('https://rococalc.top/data/runtime.json')
    db=json.loads(data)
    meta=db['meta']
    verify(meta['seasonId']==config['seasonId'] and meta['balancePatch']['seasonId']==config['seasonId'],'Season mismatch')
    verify(len(db['spirits'])>=700 and len(db['skills'])>=600 and len(db['typeChart']['types'])>=18,'Incomplete data')
    info=dict(tag=tag,season=config['seasonId'],revision=rev,patch=meta['balancePatch']['id'],data=hashlib.sha256(data).hexdigest())
    print(info,flush=True)
    folder=OUT/'version.json'
    old=json.loads(folder.read_text('utf8')) if folder.exists() else {}
    if old==info and '--force' not in sys.argv and (OUT/'evenstar.js').exists() and (OUT/'runtime.json').read_bytes()==data:
        print('Already up to date');return
    with tempfile.TemporaryDirectory() as td:
        root=pathlib.Path(td)
        if '--zip' in sys.argv:
            z=pathlib.Path(sys.argv[sys.argv.index('--zip')+1]).read_bytes()
        else:z=get('https://codeload.github.com/'+REPO+'/zip/'+rev)
        with zipfile.ZipFile(io.BytesIO(z)) as archive:
            for member in archive.namelist():
                rel=member.removeprefix('roco-calculator-'+rev+'/')
                if rel in ['LICENSE','docs/legal/THIRD_PARTY_NOTICES.md'] or (rel.startswith('src/') and rel.endswith(('.js','.mjs','.json','.ts'))):
                    path=(root/rel).resolve()
                    verify(path.is_relative_to(root.resolve()),'Unsafe path')
                    path.parent.mkdir(parents=True,exist_ok=True)
                    path.write_bytes(archive.read(member))
        entry=root/'entry.js'
        entry.write_text("""export {calculateMatchup} from './src/domain/calculate.js';
export {calculatePanelStat,calculateAllPanelStats} from './src/domain/stat.js';
export {calculateDamage} from './src/domain/damage.js';
export {getTypeMultiplier} from './src/domain/type-chart.js';
export {NATURES,getNatureMultipliers} from './src/domain/natures.js';
export {abilityAdjustedStat,defenseStatForDamage} from './src/domain/skill-result/numeric.js';
""",encoding='utf8')
        # esbuild uses its JS API on Windows and Linux. No upstream install/build scripts are run.
        subprocess.run(['node','--input-type=module','-e',"""import {build} from 'esbuild';
await build({entryPoints:[process.argv[1]],bundle:true,format:'esm',outfile:process.argv[2],
banner:{js:'/*! Evenstar-tools/roco-calculator · MIT · see LICENSE.txt */'},minify:true,target:'es2022'});""",str(entry),str(root/'evenstar.js')],cwd=ROOT,check=True)
        OUT.mkdir(exist_ok=True)
        for f,target in [('LICENSE','LICENSE.txt'),('docs/legal/THIRD_PARTY_NOTICES.md','NOTICES.md'),('evenstar.js','evenstar.js')]:
            (OUT/target).write_bytes((root/f).read_bytes())
        (OUT/'runtime.json').write_bytes(data)
        folder.write_text(json.dumps(info,ensure_ascii=False,indent=2)+'\n','utf8')
if __name__=='__main__':sync()
