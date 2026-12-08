"""Upload size enforcement must not depend on the Host header or on Content-Length.

These tests talk to the running backend over raw sockets (REACT_APP_BACKEND_URL must point directly at
the backend, not at a reverse proxy) so that request headers and the amount of body sent are controlled.
"""
import os
import socket
from urllib.parse import urlsplit

import pytest
import requests

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
URL = urlsplit(BASE_URL)
HOST, PORT = URL.hostname, URL.port or 80
PATH = "/api/alignment/parse"
BOUNDARY = "pcbtestboundary"
MIB = 1024 * 1024
LIMIT = int(requests.get(f"{BASE_URL}/api/limits", timeout=30).json()["max_upload_mb"] * MIB)
FASTA = b">seq1\nMKHRDE-CAV\n>seq2\nMKHRDECAV-\n"
BAD_HOSTS = ["example.org/x?", "example.org/x#", "example.org/api/health?", f"{HOST}:{PORT}/other?"]

pytestmark = pytest.mark.skipif(URL.scheme != "http", reason="raw-socket tests need a plain-HTTP backend URL")


def multipart(content, name="a.fasta"):
    head = (f"--{BOUNDARY}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{name}\"\r\n"
            "Content-Type: application/octet-stream\r\n\r\n").encode()
    return head + content + f"\r\n--{BOUNDARY}--\r\n".encode()


def head(host=None, length=None, chunked=False, ctype=f"multipart/form-data; boundary={BOUNDARY}"):
    lines = [f"POST {PATH} HTTP/1.1", f"Host: {host or f'{HOST}:{PORT}'}", f"Content-Type: {ctype}", "Connection: close"]
    if length is not None:
        lines.append(f"Content-Length: {length}")
    if chunked:
        lines.append("Transfer-Encoding: chunked")
    return ("\r\n".join(lines) + "\r\n\r\n").encode()


def read_status(sock, timeout=20):
    sock.settimeout(timeout)
    data = b""
    while b"\r\n\r\n" not in data:
        chunk = sock.recv(65536)
        if not chunk:
            break
        data += chunk
    return int(data.split(b" ", 2)[1]) if data.startswith(b"HTTP/") else None


def healthy():
    return requests.get(f"{BASE_URL}/api/health", timeout=30).json() == {"status": "ok"}


@pytest.mark.parametrize("host", [None] + BAD_HOSTS)
def test_declared_oversize_is_rejected_before_any_body_is_sent(host):
    """Only the request head is sent: a 413 (or 400 for an invalid Host) must arrive without the body."""
    with socket.create_connection((HOST, PORT), timeout=20) as s:
        s.sendall(head(host=host, length=LIMIT + 2 * MIB))
        status = read_status(s)
    assert status == 413 if host is None else status in (400, 413)
    assert healthy()


@pytest.mark.parametrize("host", BAD_HOSTS)
def test_manipulated_host_never_reaches_the_parser_with_an_oversized_body(host):
    """With the complete oversized body on the wire, the answer is still a rejection, never a parse result."""
    body = multipart(b">s\n" + b"A" * (LIMIT + MIB) + b"\n")
    with socket.create_connection((HOST, PORT), timeout=20) as s:
        s.sendall(head(host=host, length=len(body)))
        try:
            s.sendall(body[: 256 * 1024])  # the server may already have closed the connection
        except OSError:
            pass
        status = read_status(s)
    assert status in (400, 413)


def send_chunked(sock, total, piece=MIB):
    """Send up to `total` body bytes as HTTP chunks without the terminating chunk; return the bytes sent."""
    sent = 0
    prefix = multipart(b"")[: -len(f"\r\n--{BOUNDARY}--\r\n")] + b">s\n"
    try:
        sock.sendall(f"{len(prefix):x}\r\n".encode() + prefix + b"\r\n")
        while sent < total:
            sock.sendall(f"{piece:x}\r\n".encode() + b"A" * piece + b"\r\n")
            sent += piece
    except OSError:
        pass  # connection closed by the server after it answered
    return sent


def test_chunked_upload_without_content_length_is_cut_off_at_the_limit():
    """No Content-Length: the body is counted while streaming and rejected before it is complete."""
    with socket.create_connection((HOST, PORT), timeout=30) as s:
        s.sendall(head(chunked=True))
        send_chunked(s, LIMIT + 4 * MIB)  # the terminating chunk is never sent
        status = read_status(s)
    assert status == 413, "the server must answer without waiting for the end of the body"
    assert healthy()


def test_chunked_upload_with_manipulated_host_is_cut_off_too():
    with socket.create_connection((HOST, PORT), timeout=30) as s:
        s.sendall(head(host=BAD_HOSTS[0], chunked=True))
        send_chunked(s, LIMIT + 4 * MIB)
        status = read_status(s)
    assert status in (400, 413)


def test_understated_content_length_only_the_declared_bytes_are_read():
    """Content-Length smaller than the body: the truncated multipart is rejected, nothing beyond it is parsed."""
    body = multipart(b">s\n" + b"A" * (2 * MIB) + b"\n")
    with socket.create_connection((HOST, PORT), timeout=20) as s:
        s.sendall(head(length=1000) + body)
        status = read_status(s)
    assert status in (400, 422)
    assert healthy()


def test_oversized_urlencoded_body_is_rejected():
    with socket.create_connection((HOST, PORT), timeout=20) as s:
        s.sendall(head(length=LIMIT + 2 * MIB, ctype="application/x-www-form-urlencoded"))
        assert read_status(s) == 413


def test_valid_upload_with_content_length():
    body = multipart(FASTA)
    with socket.create_connection((HOST, PORT), timeout=20) as s:
        s.sendall(head(length=len(body)) + body)
        assert read_status(s) == 200
    r = requests.post(f"{BASE_URL}{PATH}", files={"file": ("a.fasta", FASTA)}, timeout=30)
    assert r.status_code == 200 and r.json()["sequences"] == ["MKHRDE-CAV", "MKHRDECAV-"]


def test_valid_chunked_upload_without_content_length():
    def gen():
        body = multipart(FASTA)
        for i in range(0, len(body), 16):
            yield body[i:i + 16]

    r = requests.post(f"{BASE_URL}{PATH}", data=gen(), headers={"Content-Type": f"multipart/form-data; boundary={BOUNDARY}"}, timeout=30)
    assert r.status_code == 200, r.text
    assert r.json()["ids"] == ["seq1", "seq2"]


def test_upload_just_below_the_limit_is_still_parsed():
    seq = b"ACDEFGHIKL" * 5000  # 50,000 positions per sequence
    n = (LIMIT - MIB) // (len(seq) + 8)
    content = b"".join(b">s%05d\n" % i + seq + b"\n" for i in range(n))
    assert LIMIT - 2 * MIB < len(content) <= LIMIT
    r = requests.post(f"{BASE_URL}{PATH}", files={"file": ("big.fasta", content)}, timeout=180)
    assert r.status_code == 200, r.text[:300]
    assert r.json()["num_sequences"] == n


def test_other_routes_and_error_handling_are_unaffected():
    r = requests.post(f"{BASE_URL}/api/alignment/parse-text", json={"text": FASTA.decode(), "filename": "a.fasta"}, timeout=30)
    assert r.status_code == 200
    r = requests.post(f"{BASE_URL}{PATH}", files={"file": ("a.exe", FASTA)}, timeout=30)
    assert r.status_code == 422 and "Unsupported file extension" in r.json()["detail"]["message"]
    r = requests.post(f"{BASE_URL}{PATH}", files={"file": ("a.fasta", b">a\nACGTACGT\n>b\nACGTACGT\n")}, timeout=30)
    assert r.status_code == 422
    r = requests.post(f"{BASE_URL}{PATH}", timeout=30)
    assert r.status_code == 422
