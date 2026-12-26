#!/usr/bin/env python3
"""Resolve a game server IP address or URL host for packet capture."""

import ipaddress
import socket
import sys
from urllib.parse import urlsplit


DEFAULT_SERVER = "uswest.playgruntz.net"


def server_hostname(value):
    value = (value or DEFAULT_SERVER).strip()
    if not value:
        value = DEFAULT_SERVER
    try:
        return str(ipaddress.ip_address(value))
    except ValueError:
        pass
    parsed = urlsplit(value if "://" in value else f"//{value}")
    hostname = parsed.hostname
    if not hostname:
        raise ValueError("Enter a valid server IP address or URL.")
    return hostname


def resolve_server(value):
    hostname = server_hostname(value)
    try:
        return str(ipaddress.ip_address(hostname))
    except ValueError:
        pass

    try:
        results = socket.getaddrinfo(hostname, None, type=socket.SOCK_DGRAM)
    except socket.gaierror as error:
        raise ValueError(f"Could not resolve {hostname}: {error}") from error
    addresses = []
    for family, _socktype, _protocol, _canonical_name, sockaddr in results:
        address = str(ipaddress.ip_address(sockaddr[0]))
        if address not in addresses:
            addresses.append(address)
    if not addresses:
        raise ValueError(f"DNS returned no usable IP address for {hostname}.")
    # Prefer IPv4 because it is the most common route for the game server.
    return next((address for address in addresses if ":" not in address), addresses[0])


if __name__ == "__main__":
    try:
        print(resolve_server(sys.argv[1] if len(sys.argv) > 1 else DEFAULT_SERVER))
    except ValueError as error:
        print(error, file=sys.stderr)
        raise SystemExit(2)
