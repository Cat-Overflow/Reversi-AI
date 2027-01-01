"""Package the game, engine and self-play weights into one portable HTML file."""
import json,base64,sys
from pathlib import Path
def asset(name):return Path('dist',name).read_text(encoding='utf-8')
def pack(name):
    source = Path(sys.argv[2]) if name=='weights.bin' and len(sys.argv)>2 else Path('dist',name)
    data = source.read_bytes()
    if name=='weights.bin' and len(data)!=1455276:
        raise ValueError('Unexpected weights length')
    return base64.b64encode(data).decode('ascii')
worker=asset('core.js')+"""
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const ready=Promise.resolve(initEngine(decode('%s'),decode('%s')))
"""%(pack('reversi.wasm'),pack('weights.bin'))+'\n'.join(asset('worker.js').splitlines()[2:])
app=asset('app.js').replace("function newWorker(){return new Worker('worker.js')}","""let offlineURL
function newWorker(){
 if(!offlineURL)offlineURL=URL.createObjectURL(new Blob([%s],{type:'text/javascript'}))
 return new Worker(offlineURL)
}"""%json.dumps(worker,ensure_ascii=False))
html=asset('index.html').replace('<link rel="stylesheet" href="style.css">','<style>'+asset('style.css')+'</style>').replace('<script src="app.js"></script>','<script>'+app+'</script>')
Path(sys.argv[1]).write_text(html,encoding='utf-8')
