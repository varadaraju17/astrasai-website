from __future__ import annotations

import ipaddress
import re
import socket
from typing import Optional, Tuple
from urllib.parse import urlparse

HTTP_SCHEME_RE = re.compile(r"^https?://", re.IGNORECASE)
ALLOWED_PORTS = {None, 80, 443}
BLOCKED_HOSTNAMES = {"localhost", "metadata.google.internal", "metadata.goog", "metadata"}


def is_public_ip(ip_str: str) -> bool:
    try:
        ip = ipaddress.ip_address(ip_str.strip().strip("[]"))
    except ValueError:
        return False
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped:
        ip = ip.ipv4_mapped
    return ip.is_global and not (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    )


def assert_public_host_sync(hostname: str) -> bool:
    host = hostname.strip().lower().strip("[]")
    if (
        not host
        or host in BLOCKED_HOSTNAMES
        or host.endswith(".localhost")
        or host.endswith(".local")
        or host.endswith(".internal")
    ):
        return False
    try:
        ipaddress.ip_address(host)
        return is_public_ip(host)
    except ValueError:
        pass
    try:
        infos = socket.getaddrinfo(host, None)
    except socket.gaierror:
        return False
    if not infos:
        return False
    addresses = {info[4][0] for info in infos if info[4]}
    return bool(addresses) and all(is_public_ip(addr) for addr in addresses)


def normalize_url(raw_url: str) -> Tuple[Optional[str], bool]:
    raw = raw_url.replace("\x00", "").strip()[:300]
    if not raw:
        return None, False
    candidate = raw if HTTP_SCHEME_RE.match(raw) else f"https://{raw}"
    parsed = urlparse(candidate)
    if parsed.scheme not in ("http", "https"):
        return None, True
    if parsed.username or parsed.password:
        return None, True
    try:
        port = parsed.port
    except ValueError:
        return None, True
    if port not in ALLOWED_PORTS:
        return None, True
    if not parsed.hostname or "." not in parsed.hostname:
        return None, True
    return candidate, False
