import contextlib
import http.client
import io
import json
import os
import pathlib
import tempfile
import threading
import unittest
import zipfile

os.environ['STUDIO_ORIGIN'] = 'https://studio.example.org'
import server


class LibraryTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        server.data = pathlib.Path(tmp.name)
        server.site = pathlib.Path(__file__).resolve().parents[1]
        httpd = server.ThreadingHTTPServer(('127.0.0.1', 0), server.Studio)
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        self.addCleanup(httpd.server_close)
        self.addCleanup(httpd.shutdown)
        self.addr = httpd.server_address

    def request(self, method='GET', path='/api/scenes', user='alice', body=None, origin=server.origin):
        headers = {'Origin': origin, 'Content-Type': 'application/zip'}
        if user:
            headers['X-Forwarded-User'] = user
        with contextlib.closing(http.client.HTTPConnection(*self.addr, timeout=5)) as conn:
            conn.request(method, path, body=body, headers=headers)
            response = conn.getresponse()
            return response.status, response.read()

    def test_auth_and_origin(self):
        self.assertEqual(self.request(user=None)[0], 401)
        self.assertEqual(self.request('POST', origin='https://other.example.org')[0], 403)
        self.assertEqual(self.request('POST', body=b'not a zip')[0], 400)
        self.assertNotEqual(self.request(path='/')[1], self.request(path='/', user='bob')[1])

    def test_snapshots(self):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, 'w') as archive:
            archive.writestr('manifest.json', json.dumps(dict(
                format='shaderlab-scene', version=2, title='Demo', objects=[])))
        for _ in range(2):
            self.assertEqual(self.request('POST', body=buf.getvalue())[0], 201)
        first, second = json.loads(self.request(user='bob')[1])
        self.assertNotEqual(first['id'], second['id'])
        self.assertEqual(self.request(path='/api/scenes/'+first['id'], user='bob'),
                         (200, buf.getvalue()))


class ProjectsTest(unittest.TestCase):
    setUp = LibraryTest.setUp

    def send(self, action, user='alice', revision=0, target=None, token=None):
        data = dict(action=action, target=target)
        headers = {'Origin':server.origin, 'X-Forwarded-User':user,
                   'X-Studio-Session':token or ('a' if user == 'alice' else 'b')*36,
                   'X-Studio-Revision':str(revision)}
        if action in ('create', 'save'):
            buf = io.BytesIO()
            with zipfile.ZipFile(buf, 'w') as archive:
                archive.writestr('manifest.json', json.dumps(dict(
                    format='shaderlab-scene', version=2, title=user, objects=[],
                    assets=[dict(id='track', type='audio', name='track.wav')])))
                if action == 'create':
                    archive.writestr('assets/track', b'recording')
            body = buf.getvalue()
            headers['Content-Type'] = 'application/zip'
            path = '' if action == 'create' else '/'+self.key+'/save'
        else:
            body = json.dumps(data).encode()
            headers['Content-Type'] = 'application/json'
            path = '/'+self.key+'/control'
        with contextlib.closing(http.client.HTTPConnection(*self.addr,timeout=5)) as conn:
            conn.request('POST','/api/projects'+path,body=body,headers=headers)
            response = conn.getresponse()
            doc = json.loads(response.read())
            if action == 'create':
                self.key = doc['id']
            return response.status, doc

    def test_control_handoff_and_revisions(self):
        _, project = self.send('create')
        self.assertTrue(project['editing'])
        self.assertEqual(self.send('take','bob')[0],409)
        self.assertEqual(self.send('save','bob',1)[0],403)
        self.assertEqual(self.send('save','alice',1,token='b'*36)[0],403)
        self.assertTrue(self.send('request','bob')[1]['requested'])
        state = self.send('sync',revision=1)[1]
        self.assertNotIn('scene', state)
        self.assertEqual(state['viewers'],1)
        self.assertEqual(self.send('grant', target='wrong')[0],409)
        self.assertFalse(self.send('grant',target=state['ticket'])[1]['editing'])
        self.assertEqual(self.send('save','alice',1)[0],403)
        self.assertEqual(self.send('save','bob',1)[1]['revision'],2)
        self.assertEqual(self.send('save','bob',1)[0],409)
        latest = self.send('sync')[1]
        self.assertEqual(latest['scene']['title'],'bob')
        self.assertEqual(latest['files'], project['files'])
        path = '/api/projects/'+self.key+'/files/'+latest['files']['track']
        self.assertEqual(LibraryTest.request(self,path=path),(200,b'recording'))
        self.assertEqual(LibraryTest.request(self,path=path,user=None)[0],401)

    def test_expiry_restart_and_release(self):
        from unittest.mock import patch
        self.send('create')
        with patch('projects.time.monotonic',return_value=server.projects.time.monotonic()+31):
            self.assertTrue(self.send('take','bob')[1]['editing'])
            self.assertEqual(self.send('save',revision=1)[0],403)
            self.send('release','bob')
            self.assertTrue(self.send('take')[1]['editing'])
        server.projects.sessions.clear()
        state = self.send('sync','bob')[1]
        self.assertIsNone(state['editor'])
        self.assertEqual(state['scene']['title'],'alice')
        self.assertEqual(self.send('save',revision=1)[0],403)
        self.send('take','bob')
        self.send('leave','bob')
        self.assertTrue(self.send('take')[1]['editing'])

    def test_request_can_be_declined_or_cancelled(self):
        self.send('create')
        self.send('request','bob')
        self.send('cancel','bob')
        self.assertIsNone(self.send('sync')[1]['requester'])
        self.send('request','bob')
        state = self.send('sync')[1]
        self.send('decline',target=state['ticket'])
        self.assertIsNone(self.send('sync')[1]['requester'])
        self.assertEqual(self.send('release','bob')[0],403)

    def test_mobile_assets_and_protected_websocket(self):
        manifest = json.loads(LibraryTest.request(self,path='/manifest.webmanifest',user=None)[1])
        self.assertEqual(manifest['display'], 'standalone')
        for icon in manifest['icons']:
            status, data = LibraryTest.request(self,path=icon['src'][1:],user=None)
            self.assertEqual(status,200)
            self.assertTrue(data.startswith(b'\x89PNG'))
        self.send('create')
        path = '/api/projects/'+self.key+'/live'
        self.assertEqual(LibraryTest.request(self,path=path,user=None)[0],401)
        self.assertEqual(LibraryTest.request(self,path=path,origin='https://other.example.org')[0],403)
        self.assertEqual(LibraryTest.request(self,path=path)[0],426)

    def test_live_transform_and_handoff(self):
        import socket
        from wsproto import WSConnection, ConnectionType
        from wsproto.events import Request, TextMessage, AcceptConnection

        def connect(name):
            sock = socket.create_connection(self.addr,timeout=3)
            self.addCleanup(sock.close)
            ws = WSConnection(ConnectionType.CLIENT)
            def send(payload):
                sock.sendall(ws.send(TextMessage(data=json.dumps(payload))))

            def receive():
                while True:
                    data = sock.recv(4096)
                    self.assertTrue(data)
                    ws.receive_data(data)
                    for event in ws.events():
                        yield event

            events = receive()
            sock.sendall(ws.send(Request(host='localhost', target='/api/projects/'+self.key+'/live',
                extra_headers=[(b'origin', server.origin.encode()), (b'x-forwarded-user', name.encode())])))
            self.assertIsInstance(next(events),AcceptConnection)
            send({'session':name[0]*36})
            self.assertEqual(json.loads(next(events).data)['type'],'sync')
            return send,lambda:json.loads(next(events).data)

        self.send('create')
        self.send('sync','bob')
        alice, read_alice = connect('alice')
        bob, read_bob = connect('bob')
        sample = dict(type='pose',id='cube',position=[1,2,3],rotation=[0,0,0],scale=[1,1,1])
        alice(sample)
        self.assertEqual(read_bob(),sample)
        self.send('request','bob')
        self.assertEqual(read_alice()['type'],'sync')
        state = self.send('sync')[1]
        self.assertEqual(set(state['participants']),{'alice','bob'})
        self.send('grant',target=state['ticket'])
        self.assertEqual(read_bob()['type'],'sync')
        bob(sample)
        self.assertEqual(read_alice(),sample)
