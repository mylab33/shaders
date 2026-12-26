"""Authenticated, transient WebSocket events. HTTP owns leases and durable changes."""
import json
import math
import re
import select
import socket
import time

from wsproto import WSConnection, ConnectionType
from wsproto.events import AcceptConnection, CloseConnection, Ping, Pong, Request, TextMessage
from wsproto.utilities import LocalProtocolError, RemoteProtocolError

import projects


def pose(message):
    obj = message['id']
    if not re.fullmatch('[a-z0-9-]{1,80}', obj):
        raise ValueError()
    clean = dict(type='pose', id=obj)
    for name, low, high in [('position', -1000, 1000), ('rotation', -360000, 360000), ('scale', .001, 1000)]:
        vector = message[name]
        if not isinstance(vector, list) or len(vector) != 3 or not all(
                type(n) in (float, int) and math.isfinite(n) and low <= n <= high for n in vector):
            raise ValueError()
        clean[name] = vector
    return clean


class Peer:
    """Bounded mailbox. Only the newest drag sample matters to a slow viewer."""
    def __init__(self):
        self.refresh = True
        self.sample = None
        self.who = None
        self.last = 0
        self.reader, self.writer = socket.socketpair()
        self.writer.setblocking(False)

    def notify(self, sample=None):
        if not (self.refresh or self.sample):
            self.writer.send(b'!')
        if sample is None:
            self.refresh = True
        self.sample = sample


def serve(handler, key, user, origin, root):
    if handler.headers.get('Origin') != origin:
        return handler.send_error(403)
    if handler.headers.get('Upgrade', '').lower() != 'websocket':
        return handler.send_error(426)
    if not (root/'projects'/key/'scene.json').exists():
        return handler.send_error(404)
    name = handler.headers.get('X-Forwarded-Preferred-Username') or user
    with projects.guard:
        session = projects.sessions.setdefault(key, projects.Session())
    sock = handler.connection
    handler.close_connection = True
    ws = WSConnection(ConnectionType.SERVER)
    peer = Peer()

    def send(event):
        sock.sendall(ws.send(event))

    def message(text):
        data = json.loads(text)
        now = time.monotonic()
        with projects.guard:
            if peer.who is None:
                who = (user, data['session'])
                if not re.fullmatch('[a-f0-9-]{36}', who[1]):
                    raise ValueError()
                before = session.presence()
                session.touch(who, name)
                if session.presence() != before:
                    session.notify(who)
                peer.who = who
                peer.refresh = True
                session.peers.add(peer)
            elif data['type'] == 'pose' and session.owner == peer.who and now - peer.last >= .02:
                sample = pose(data)
                peer.last = now
                for other in session.peers:
                    if other.who != peer.who:
                        other.notify(sample)

    try:
        sock.settimeout(4)
        headers = [(k.encode('ascii'), v.encode('latin1')) for k,v in handler.headers.items()
                   if k.lower() in ('connection','upgrade','host','sec-websocket-key','sec-websocket-version')]
        ws.initiate_upgrade_connection(headers, handler.path)
        if not isinstance(next(ws.events()), Request):
            return handler.send_error(400)
        send(AcceptConnection())
        start = time.monotonic()
        next_ping = start+8
        text = ''
        while True:
            now = time.monotonic()
            with projects.guard:
                if peer.who:
                    expired = session.members.get(peer.who, (None, 0))[1] <= now
                else:
                    expired = now-start > 5
                refresh, sample = peer.refresh, peer.sample
                peer.refresh = False
                peer.sample = None
            # Renew the OAuth session through a fresh authenticated upgrade.
            if expired or now-start > 240:
                send(CloseConnection(code=1008, reason='Refresh session'))
                return
            if peer.who:
                if now >= next_ping:
                    send(Ping(payload=b'lease'))
                    next_ping = now + 8
                if refresh:
                    send(TextMessage(data='{"type":"sync"}'))
                if sample:
                    send(TextMessage(data=json.dumps(sample)))
            deadline = next_ping if peer.who else start+5
            ready, _, _ = select.select([sock, peer.reader], [], [], max(0, deadline-time.monotonic()))
            if peer.reader in ready:
                peer.reader.recv(4096)
            if sock not in ready:
                continue
            block = sock.recv(4096)
            if not block:
                return
            ws.receive_data(block)
            for event in ws.events():
                if isinstance(event, Ping):
                    send(event.response())
                elif isinstance(event, Pong):
                    with projects.guard:
                        if peer.who in session.members:
                            before = session.presence()
                            session.touch(peer.who, name)
                            if session.presence() != before:
                                session.notify(None)
                elif isinstance(event, CloseConnection):
                    send(event.response())
                    return
                elif isinstance(event, TextMessage):
                    text += event.data
                    if len(text) > 1024:
                        raise ValueError()
                    if event.message_finished:
                        message(text)
                        text = ''
                else:
                    raise ValueError()
    except (OSError, ValueError, TypeError, KeyError, OverflowError, RemoteProtocolError, LocalProtocolError):
        return
    finally:
        with projects.guard:
            session.peers.discard(peer)
        peer.reader.close()
        peer.writer.close()
