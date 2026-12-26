import live
import projects
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from datetime import datetime,timezone
import hashlib,json,os,re,shutil,threading,uuid,zipfile,zlib

data=Path(os.getenv('DATA','/data'))
site=Path(os.getenv('SITE','/www'))
origin=os.environ['STUDIO_ORIGIN']
lock=threading.Lock()
MB=1024**2

PUBLIC = {'/manifest.webmanifest','/icons/icon-192.png','/icons/icon-512.png',
          '/icons/maskable-512.png','/icons/apple-touch-icon.png','/icons/icon.svg'}


class Studio(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      '.webmanifest':'application/manifest+json'}
    def __init__(self,*args,**kw):
        super().__init__(*args,directory=str(site),**kw)

    def end_headers(self):
        self.send_header('Cache-Control','private, no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Referrer-Policy','same-origin')
        super().end_headers()

    def reply(self,status,obj):
        body=json.dumps(obj).encode()
        self.send_response(status)
        self.send_header('Content-Type','application/json')
        self.send_header('Content-Length',str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def list_directory(self,path):
        self.send_error(404)

    def do_HEAD(self):
        if urlsplit(self.path).path not in PUBLIC and not self.headers.get('X-Forwarded-User'): return self.send_error(401)
        super().do_HEAD()

    def do_GET(self):
        user=self.headers.get('X-Forwarded-User')
        path=urlsplit(self.path).path
        if path in PUBLIC: return super().do_GET()
        if not user: return self.send_error(401)
        stream=re.fullmatch('/api/projects/([a-f0-9]{32})/live',path)
        if stream: return live.serve(self,stream[1],user,origin,data)
        if path.startswith('/api/projects'): return projects.get(self,data,path)
        if path=='/api/scenes':
            rows=[json.loads(p.read_bytes()) for p in data.glob('*.json')]
            return self.reply(200,sorted(rows,key=lambda x:x['date'],reverse=True))
        if re.fullmatch('/api/scenes/[a-f0-9]{32}',path):
            p=data/(path.split('/')[-1]+'.zip')
            if not p.exists(): return self.send_error(404)
            self.send_response(200)
            self.send_header('Content-Type','application/zip')
            self.send_header('Content-Disposition','attachment; filename="shared.scene.zip"')
            self.send_header('Content-Length',str(p.stat().st_size))
            self.end_headers()
            with p.open('rb') as f: shutil.copyfileobj(f,self.wfile)
            return
        if path in ('/','/index.html'):
            page=(site/'index.html').read_bytes().replace(b'data-account=""', b'data-account="'+hashlib.sha256(user.encode()).hexdigest().encode()+b'"', 1)
            self.send_response(200)
            self.send_header('Content-Type','text/html; charset=utf-8')
            self.send_header('Content-Length',str(len(page)))
            self.end_headers()
            return self.wfile.write(page)
        super().do_GET()

    def do_POST(self):
        user=self.headers.get('X-Forwarded-User')
        if not user or self.headers.get('Origin')!=origin: return self.send_error(403)
        if self.path.startswith('/api/projects'): return projects.post(self,data,lock,user)
        if self.path!='/api/scenes': return self.send_error(404)
        if self.headers.get('Content-Type')!='application/zip': return self.send_error(415)
        length=self.headers.get('Content-Length','')
        if not re.fullmatch('[0-9]{1,9}',length) or not 0<int(length)<=193*MB: return self.send_error(413)
        if not lock.acquire(False): return self.send_error(409)
        key=uuid.uuid4().hex
        tmp=data/(key+'.part')
        try:
            if projects.used_bytes(data)+int(length)>4800*MB or shutil.disk_usage(data).free<512*MB:
                return self.send_error(507)
            self.connection.settimeout(60)
            with tmp.open('wb') as f:
                remaining=int(length)
                while remaining:
                    buf=self.rfile.read(min(remaining,MB))
                    if not buf: return self.send_error(400)
                    f.write(buf)
                    remaining-=len(buf)
            with zipfile.ZipFile(tmp) as z:
                if sum(i.file_size for i in z.infolist())>193*MB or z.getinfo('manifest.json').file_size>MB:
                    raise ValueError()
                m=json.loads(z.read('manifest.json'))
                if not isinstance(m,dict) or m.get('format')!='shaderlab-scene' or m.get('version')!=2 or not isinstance(m.get('objects'),list) or not isinstance(m.get('title'),str) or z.testzip():
                    raise ValueError()
            row=dict(id=key,date=datetime.now(timezone.utc).isoformat(),title=m['title'][:100],author=self.headers.get('X-Forwarded-Preferred-Username') or user,size=int(length))
            tmp.rename(data/(key+'.zip'))
            tmp.write_text(json.dumps(row))
            tmp.rename(data/(key+'.json'))
            self.reply(201,row)
        except (ValueError,RuntimeError,KeyError,zipfile.BadZipFile,zlib.error):
            self.send_error(400)
        finally:
            tmp.unlink(missing_ok=True)
            lock.release()

if __name__=='__main__':
    ThreadingHTTPServer(('127.0.0.1',8080),Studio).serve_forever()
