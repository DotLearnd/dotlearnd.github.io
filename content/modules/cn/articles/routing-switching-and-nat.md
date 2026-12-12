---
title: Switching, routing, ARP and NAT - how a packet actually crosses networks
summary: What switches and routers do differently, MAC tables, ARP, default gateways, routing tables and longest prefix match, static versus dynamic routing (RIP, OSPF, BGP), NAT and port forwarding, and a full walk-through of a packet leaving your laptop.
level: intermediate
minutes: 16
---
You already know the layers and how IP addresses and subnets work. This lesson connects them: what actually happens to a packet between your laptop and a server on the other side of the world. Interviewers love questions like "what is the difference between a switch and a router?", "what does ARP do?" and "how can a whole office share one public IP?", and the answers all come from the same picture. By the end you can trace a packet hop by hop and explain every device it meets.

## Switches: forwarding inside one network (layer 2)

A **switch** connects devices in the same local network (LAN). It forwards **frames** using **MAC addresses**, the hardware addresses burned into network cards (like `3c:22:fb:91:0a:17`).

How a switch learns:

1. A frame arrives on port 3 from MAC A. The switch records "A is on port 3" in its **MAC address table**.
2. If it knows which port the destination MAC is on, it sends the frame only there.
3. If not, it **floods** the frame to all other ports. When the destination replies, the switch learns its port too.

A switch keeps one LAN fast because traffic between two machines does not reach everyone else (unlike an old hub, which repeated everything to every port). **VLANs** let one physical switch act as several separate LANs, for example keeping guest Wi-Fi apart from office machines.

## Routers: forwarding between networks (layer 3)

A **router** connects different networks and forwards **packets** using **IP addresses**. Your home Wi-Fi box is a switch, a router, a NAT device and a Wi-Fi access point in one case.

Each router has a **routing table**: a list of destination networks and where to send packets for them.

| Destination | Next hop | Interface |
|---|---|---|
| 192.168.1.0/24 | directly connected | LAN |
| 10.20.0.0/16 | 192.168.1.254 | LAN |
| 0.0.0.0/0 (default) | ISP gateway | WAN |

**Longest prefix match:** if several entries match an address, the router uses the most specific one (the longest prefix). A packet to 10.20.5.9 matches both 10.20.0.0/16 and 0.0.0.0/0; the /16 wins. The **default route** 0.0.0.0/0 matches everything and is used only when nothing more specific does.

Each router only decides the **next hop**. No single router knows the full path to the destination; the path emerges hop by hop. Each hop also decreases the packet's **TTL** (time to live), and a packet whose TTL reaches zero is dropped, which stops packets looping forever. `traceroute` uses this to list the routers on a path.

## ARP: from IP address to MAC address

Inside a LAN, frames need MAC addresses, but your program only knows IP addresses. **ARP (Address Resolution Protocol)** bridges the gap:

```seq
title: ARP inside a home network
actors: Laptop, All devices, Router
Laptop -> All devices: Who has 192.168.1.1? (ARP request, broadcast)
Router -> Laptop: 192.168.1.1 is at 3c:22:fb:91:0a:17 (ARP reply)
note: The laptop caches this in its ARP table for a few minutes.
```

When the destination is outside your subnet, your laptop does **not** ARP for the far server. It sends the packet to its **default gateway** (the router), so it ARPs for the router's MAC. The IP header keeps the final destination; only the MAC header changes on every hop.

That is a classic interview point: **IP addresses stay the same end to end (except through NAT); MAC addresses change at every hop.**

## Static and dynamic routing

- **Static routing:** an administrator types the routes. Simple and predictable, fine for small networks, but it does not adapt when a link fails.
- **Dynamic routing:** routers exchange information and build their tables automatically.

| Protocol | Type | Where used | Idea |
|---|---|---|---|
| RIP | Distance vector | Old, small networks | Share routes with neighbours; best path = fewest hops (max 15) |
| OSPF | Link state | Inside a company or ISP | Every router learns the whole topology and runs Dijkstra's shortest path |
| BGP | Path vector | Between organisations on the internet | Networks (autonomous systems) announce which IP ranges they can reach, chosen by policy as well as path |

**BGP** is the protocol that holds the internet together: each large network (an ISP, a cloud provider, a big company) is an **autonomous system** with a number, and they tell each other which addresses they can deliver to. Several famous outages happened when a network accidentally announced routes it should not have.

## NAT: many devices, one public address

There are not enough IPv4 addresses for every device, so homes and offices use **private addresses** (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16) inside, and **NAT (network address translation)** on the router to share one public address.

How the common form, **PAT or NAT overload**, works:

1. Your laptop 192.168.1.20 sends a packet from port 51000 to a server's port 443.
2. The router rewrites the source to its public IP (say 49.36.10.5) and a free port (say 62001), and records the mapping `62001 ↔ 192.168.1.20:51000`.
3. The reply comes back to 49.36.10.5:62001; the router looks up the mapping and forwards it to 192.168.1.20:51000.

Consequences worth knowing:

- Devices behind NAT can start connections out, but outsiders cannot start connections in, unless you set up **port forwarding** (for example, public port 8080 to 192.168.1.50:80). This also acts as a basic, accidental firewall.
- Peer-to-peer apps and video calls need tricks (STUN, TURN, hole punching) to connect two devices that are both behind NAT.
- Many mobile networks use **carrier-grade NAT**, where thousands of customers share public addresses.
- **IPv6** has enough addresses that NAT is not needed, though firewalls still are.

## A packet's journey, start to finish

You open a website from your laptop at home:

1. DNS gives the server's IP address.
2. The laptop sees the IP is outside its subnet, so the next hop is the default gateway. It uses ARP to find the router's MAC.
3. The frame goes over Wi-Fi to the home router.
4. The router applies NAT, rewriting the source IP and port, and forwards the packet to the ISP using its default route.
5. ISP routers forward it hop by hop using longest prefix match; BGP has told them which network owns that address.
6. The destination network's routers deliver it to the server's LAN, where a final ARP finds the server's MAC.
7. The reply follows the reverse path, and your router's NAT table maps it back to your laptop.

## Interview questions

**Q:** What is the difference between a switch and a router?

A switch forwards frames within one LAN using MAC addresses (layer 2). A router forwards packets between networks using IP addresses and a routing table (layer 3).

**Q:** What does ARP do?

It finds the MAC address that belongs to an IP address on the local network, by broadcasting a request and caching the reply.

**Q:** Do MAC and IP addresses change as a packet crosses the internet?

The MAC addresses change at every hop, because each link has its own sender and receiver. The IP addresses stay the same end to end, except where NAT rewrites them.

**Q:** What is longest prefix match?

When several routes match a destination, the router chooses the most specific one, the route with the longest prefix length.

**Q:** How does NAT let a whole office share one public IP?

The router rewrites each outgoing packet's private source address and port to its public address and a unique port, keeps a table of these mappings, and uses it to send replies back to the right device.

## Further reading

- [What is routing? (Cloudflare Learning Center)](https://www.cloudflare.com/learning/network-layer/what-is-routing/) routing tables, protocols and BGP explained simply
- [What is a subnet? (Cloudflare Learning Center)](https://www.cloudflare.com/learning/network-layer/what-is-a-subnet/) subnets, gateways and how packets find their network
- [Network address translation (Wikipedia)](https://en.wikipedia.org/wiki/Network_address_translation) types of NAT and their trade-offs
