#!/usr/bin/env python3
"""Local relay: Gradle -> 127.0.0.1:18080 (no auth) -> egress proxy (Basic auth added).
Gradle's Apache HttpClient cannot do preemptive proxy auth on CONNECT; curl can.
This relay bridges that gap. Credentials come from env, never printed."""
import base64, os, socket, threading, urllib.parse

u = urllib.parse.urlparse(os.environ.get("https_proxy") or os.environ["HTTPS_PROXY"])
UP_HOST, UP_PORT = u.hostname, u.port or 3128
AUTH = base64.b64encode(f"{urllib.parse.unquote(u.username)}:{urllib.parse.unquote(u.password)}".encode()).decode()

def pipe(a, b):
    try:
        while True:
            data = a.recv(65536)
            if not data:
                break
            b.sendall(data)
    except Exception as e:
        print("ERR", type(e).__name__, e, flush=True)
    finally:
        for s in (a, b):
            try: s.shutdown(socket.SHUT_RDWR)
            except OSError: pass

def handle(client):
    try:
        req = b""
        while b"\r\n\r\n" not in req:
            chunk = client.recv(65536)
            if not chunk:
                return
            req += chunk
        head, _, rest = req.partition(b"\r\n\r\n")
        lines = head.split(b"\r\n")
        method, target = lines[0].split(b" ")[0], lines[0].split(b" ")[1]
        print("REQ", method.decode(), target.decode(), flush=True)
        upstream = socket.create_connection((UP_HOST, UP_PORT), timeout=30)
        if method == b"CONNECT":
            upstream.sendall(b"CONNECT " + target + b" HTTP/1.1\r\nHost: " + target +
                             b"\r\nProxy-Authorization: Basic " + AUTH.encode() +
                             b"\r\nProxy-Connection: Keep-Alive\r\n\r\n")
            resp = b""
            while b"\r\n\r\n" not in resp:
                chunk = upstream.recv(65536)
                if not chunk:
                    return
                resp += chunk
            if b" 200" not in resp.split(b"\r\n")[0]:
                client.sendall(resp)
                return
            client.sendall(b"HTTP/1.1 200 Connection Established\r\n\r\n")
            tail = resp.partition(b"\r\n\r\n")[2]
            if tail:
                client.sendall(tail)
            if rest:
                upstream.sendall(rest)
        else:
            lines.insert(1, b"Proxy-Authorization: Basic " + AUTH.encode())
            upstream.sendall(b"\r\n".join(lines) + b"\r\n\r\n" + rest)
        t = threading.Thread(target=pipe, args=(client, upstream), daemon=True)
        t.start()
        pipe(upstream, client)
    except Exception as e:
        print("ERR", type(e).__name__, e, flush=True)
    finally:
        try: client.close()
        except OSError: pass

srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
srv.bind(("127.0.0.1", 18080))
srv.listen(128)
print("proxy relay on 127.0.0.1:18080", flush=True)
while True:
    c, _ = srv.accept()
    threading.Thread(target=handle, args=(c,), daemon=True).start()
