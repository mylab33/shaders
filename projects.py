"""Single-process collaborative sessions. Only scene data survives a restart."""
from datetime import datetime, timezone
import hashlib
import json
import re
import shutil
import threading
import time
import uuid
import zipfile
import zlib

MB = 1024**2
LEASE = 30
MAX_BYTES = 4800 * MB
guard = threading.Lock()
sessions = {}


class Problem(Exception):
    def __init__(self, status, message):
        self.status = status
        super().__init__(message)


def used_bytes(root):
    return sum(f.stat().st_size for f in root.rglob('*') if f.is_file())


def read(path):
    if not path.exists():
        raise Problem(404, 'Project not found.')
    return json.loads(path.read_bytes())


def summary(doc):
    return {k: doc[k] for k in ('id', 'revision', 'title', 'author', 'date')}


class Session:
    def __init__(self):
        self.owner = self.request = None
        self.members = {}
        self.peers = set()

    def presence(self):
        return self.owner, self.request, set(self.members)

    def notify(self, sender):
        for peer in self.peers:
            if peer.who != sender:
                peer.notify()

    def touch(self, who, name):
        now = time.monotonic()
        self.expire(now)
        self.members[who] = (name, now + LEASE)

    def expire(self, now):
        self.members = {k:v for k,v in self.members.items() if v[1] > now}
        if self.owner not in self.members:
            self.owner = None
        if self.request not in self.members or not self.owner:
            self.request = None

    def control(self, who, action, target):
        if action == 'leave':
            self.members.pop(who, None)
            self.expire(time.monotonic())
        elif action == 'take':
            if self.owner and self.owner != who:
                raise Problem(409, 'Someone else took control.')
            self.owner = who
        elif action == 'request':
            if not self.owner or self.owner == who or self.request not in (None, who):
                raise Problem(409, 'Control changed. Try again.')
            self.request = who
        elif action == 'cancel':
            if who == self.request:
                self.request = None
        elif action in ('grant', 'release', 'decline'):
            if self.owner != who:
                raise Problem(403, 'Only the editor can do that.')
            if action != 'release' and (not self.request or target != ticket(self.request)):
                raise Problem(409, 'The request has changed.')
            if action == 'grant':
                self.owner = self.request
            if action == 'release':
                self.owner = None
            self.request = None
        elif action != 'sync':
            raise Problem(400, 'Unknown action.')

    def state(self, who, doc, revision):
        name = lambda key: self.members[key][0] if key else None
        result = dict(summary(doc), editor=name(self.owner), editing=self.owner == who,
                      participants=[name(k) for k in self.members],
                      viewers=len(self.members) - int(bool(self.owner)),
                      requester=name(self.request), requested=self.request == who,
                      ticket=ticket(self.request) if self.request and self.owner == who else None)
        if revision != doc['revision']:
            result.update(scene=doc['scene'], files=doc['files'])
        return result


def ticket(who):
    return hashlib.sha256(repr(who).encode()).hexdigest()


def get(handler, root, path):
    if path == '/api/projects':
        items = [summary(read(p)) for p in (root/'projects').glob('*/scene.json')]
        return handler.reply(200, sorted(items, key=lambda x:x['date'], reverse=True))
    match = re.fullmatch(r'/api/projects/([a-f0-9]{32})/files/([a-f0-9]{64})', path)
    if not match:
        return handler.send_error(404)
    file = root/'projects'/match[1]/match[2]
    try:
        stream = file.open('rb')
    except FileNotFoundError:
        return handler.send_error(404)
    with stream:
        handler.send_response(200)
        handler.send_header('Content-Type', 'application/octet-stream')
        handler.send_header('Content-Disposition', 'attachment')
        handler.send_header('Content-Length', str(stream.seek(0, 2)))
        stream.seek(0)
        handler.end_headers()
        shutil.copyfileobj(stream, handler.wfile)


def write_scene(folder, archive, old, name):
    """Reuse unchanged asset ids. Only send new blobs with the manifest."""
    with zipfile.ZipFile(archive) as z:
        if len(z.infolist()) > 82 or z.getinfo('manifest.json').file_size > MB:
            raise ValueError()
        scene = json.loads(z.read('manifest.json'))
        if (not isinstance(scene, dict) or scene.get('format') != 'shaderlab-scene'
                or scene.get('version') != 2 or not isinstance(scene.get('title'), str)
                or not scene['title'].strip() or len(scene['title']) > 100
                or not isinstance(scene.get('objects'), list) or len(scene['objects']) > 200
                or not isinstance(scene.get('assets'), list) or len(scene['assets']) > 80):
            raise ValueError()
        files, total = {}, 0
        for asset in scene['assets']:
            key = asset['id']
            if not re.fullmatch('[a-z0-9-]{1,80}', key) or key in files:
                raise ValueError()
            if key in old.get('files', {}):
                digest = old['files'][key]
            else:
                info = z.getinfo('assets/'+key)
                if not 0 < info.file_size <= 64*MB or info.compress_type != zipfile.ZIP_STORED:
                    raise ValueError()
                blob = z.read(info)
                digest = hashlib.sha256(blob).hexdigest()
                if not (folder/digest).exists():
                    (folder/'pending').write_bytes(blob)
                    (folder/'pending').replace(folder/digest)
                del blob
            total += (folder/digest).stat().st_size
            if total > 192*MB:
                raise ValueError()
            files[key] = digest
    doc = dict(id=folder.name, revision=old.get('revision', 0)+1, title=scene['title'],
               author=name, date=datetime.now(timezone.utc).isoformat(), scene=scene, files=files)
    (folder/'pending').write_text(json.dumps(doc, allow_nan=False))
    (folder/'pending').replace(folder/'scene.json')
    return doc


def save(handler, root, folder, session, who, name, revision, size, creating):
    if handler.headers.get('Content-Type') != 'application/zip' or not 0 < size <= 193*MB:
        raise Problem(413, 'Invalid archive size or type.')
    if used_bytes(root)+size > MAX_BYTES or shutil.disk_usage(root).free < size*2+128*MB:
        raise Problem(507, 'Studio storage full.')
    folder.mkdir(parents=True, exist_ok=True)
    upload = folder/'upload'
    try:
        with upload.open('wb') as stream:
            remaining = size
            while remaining:
                chunk = handler.rfile.read(min(MB, remaining))
                if not chunk:
                    raise ValueError()
                stream.write(chunk)
                remaining -= len(chunk)
        with guard:
            session.expire(time.monotonic())
            old = {} if creating else read(folder/'scene.json')
            if not creating and session.owner != who:
                raise Problem(403, 'You no longer have control.')
            if revision != old.get('revision', 0):
                raise Problem(409, 'A newer revision exists.')
            doc = write_scene(folder, upload, old, name)
            session.touch(who, name)
            sessions[folder.name] = session
            session.owner = who
            session.notify(who)
            return session.state(who, doc, doc['revision']) | {'files': doc['files']}
    finally:
        upload.unlink(missing_ok=True)
        (folder/'pending').unlink(missing_ok=True)
        current = folder/'scene.json'
        keep = set(read(current)['files'].values()) if current.exists() else set()
        for f in folder.iterdir():
            if re.fullmatch('[a-f0-9]{64}', f.name) and f.name not in keep:
                f.unlink()
        if not current.exists():
            folder.rmdir()


def post(handler, root, writer, user):
    try:
        path = handler.path
        creating = path == '/api/projects'
        match = re.fullmatch('/api/projects/([a-f0-9]{32})/(save|control)', path)
        token = handler.headers.get('X-Studio-Session', '')
        if not re.fullmatch('[a-f0-9-]{36}', token) or not (creating or match):
            raise ValueError()
        key = uuid.uuid4().hex if creating else match[1]
        folder = root/'projects'/key
        who = (user, token)
        name = handler.headers.get('X-Forwarded-Preferred-Username') or user
        revision = int(handler.headers.get('X-Studio-Revision', '0'))
        size = int(handler.headers.get('Content-Length', '0'))
        handler.connection.settimeout(45)
        if not creating and match[2] == 'control':
            if not 0 < size < 1024 or handler.headers.get('Content-Type') != 'application/json':
                raise ValueError()
            payload = json.loads(handler.rfile.read(size))
            with guard:
                doc = read(folder/'scene.json')
                session = sessions.setdefault(key, Session())
                before = session.presence()
                session.touch(who, name)
                session.control(who, payload['action'], payload.get('target'))
                if before != session.presence():
                    session.notify(who)
                result = session.state(who, doc, revision)
        else:
            with guard:
                if not creating and not (folder/'scene.json').exists():
                    raise Problem(404, 'Project not found.')
                session = Session() if creating else sessions.setdefault(key, Session())
                session.expire(time.monotonic())
                if not creating and session.owner != who:
                    raise Problem(403, 'Read-only session.')
            if not writer.acquire(False):
                raise Problem(423, 'Another upload in progress.')
            try:
                result = save(handler, root, folder, session, who, name, revision, size, creating)
            finally:
                writer.release()
        handler.reply(200, result)
    except Problem as error:
        handler.reply(error.status, {'error':str(error)})
    except (ValueError, KeyError, TypeError, RuntimeError, zipfile.BadZipFile, zlib.error):
        handler.reply(400, {'error':'Invalid project data.'})
