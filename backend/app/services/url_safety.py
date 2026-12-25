from __future__ import annotations

import ipaddress
import re
import socket
from typing import Optional, Tuple
from urllib.parse import urlparse

HTTP_SCHEME_RE = re.compile(r"^https?://", re.IGNORECASE)
ALLOWED_PORTS = {None, 80, 443}
BLOCKED_HOSTNAMES = {"localhost", "metadata.google.internal", "metadata.goog", "metadata"}
NON_PUBLIC_NETWORKS = tuple(map(ipaddress.ip_network, (
    "192.88.99.0/24", "2001::/23", "2002::/16", "3fff::/20",
)))


def is_public_ip(ip_str: str) -> bool:
    try:
        ip = ipaddress.ip_address(ip_str.strip().strip("[]"))
    except ValueError:
        return False
    if isinstance(ip, ipaddress.IPv6Address):
        if ip.scope_id:
            return False
        if ip.ipv4_mapped:
            ip = ip.ipv4_mapped
        elif ip not in ipaddress.IPv6Network("2000::/3"):
            return False
    if any(ip in network for network in NON_PUBLIC_NETWORKS):
        return False
    return ip.is_global and not (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    )


def resolve_public_host_sync(hostname: str) -> Optional[str]:
    host = hostname.strip().lower().strip("[]").rstrip(".")
    if (
        not host
        or host in BLOCKED_HOSTNAMES
        or host.endswith(".localhost")
        or host.endswith(".local")
        or host.endswith(".internal")
    ):
        return None
    try:
        ipaddress.ip_address(host)
        return host if is_public_ip(host) else None
    except ValueError:
        pass
    try:
        infos = socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)
    except socket.gaierror:
        return None
    addresses = [info[4][0] for info in infos if info[4]]
    if not addresses or not all(is_public_ip(addr) for addr in addresses):
        return None
    return addresses[0]


def assert_public_host_sync(hostname: str) -> bool:
    return resolve_public_host_sync(hostname) is not None


def is_allowed_reference_url(url: str) -> bool:
    try:
        parsed = urlparse(url)
        hostname = parsed.hostname
        if not hostname or parsed.scheme not in ("http", "https"):
            return False
        if parsed.username is not None or parsed.password is not None:
            return False
        if parsed.port not in ALLOWED_PORTS:
            return False
        return "." in hostname or ":" in hostname
    except ValueError:
        return False


def normalize_url(raw_url: str) -> Tuple[Optional[str], bool]:
    raw = raw_url.replace("\x00", "").strip()[:300]
    if not raw:
        return None, False
    candidate = raw if HTTP_SCHEME_RE.match(raw) else f"https://{raw}"
    return (candidate, False) if is_allowed_reference_url(candidate) else (None, True)
