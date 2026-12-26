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
