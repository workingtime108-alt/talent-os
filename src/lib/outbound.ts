import { lookup as dnsLookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";

const blocked = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4]] as const) blocked.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16]] as const) blocked.addSubnet(net, bits, "ipv6");
const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");

export function isPublicAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) return !blocked.check(ip, "ipv4");
  return v === 6 && globalV6.check(ip, "ipv6") && !blocked.check(ip, "ipv6");
}

export class BlockedHostError extends Error {}

const privateAllowed = () => process.env.ALLOW_PRIVATE_AI_URLS === "true";

export function checkUrl(url: URL) {
  if (privateAllowed()) return;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (url.protocol !== "https:") throw new BlockedHostError("Use an https address");
  if (url.username || url.password) throw new BlockedHostError("Remove the user name from the address");
  if (isIP(host) && !isPublicAddress(host)) throw new BlockedHostError("Private network addresses are not allowed");
}

// The check runs on the address the socket really connects to, so a name that resolves
// differently the second time cannot slip through.
const guardedLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, found) => {
    if (error) return callback(error, "", 0);
    if (!found.length || found.some((a) => !isPublicAddress(a.address))) return callback(new BlockedHostError("Private network addresses are not allowed"), "", 0);
    if (options.all) callback(null, found);
    else callback(null, found[0].address, found[0].family);
  });
};

const MAX_REPLY = 2_000_000;

/** One request with no redirects. `trusted` is for addresses the server's owner set in the environment. */
export function request(target: string, init: { method: "GET" | "POST"; headers: Record<string, string>; body?: string; timeout: number; trusted?: boolean }): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const url = new URL(target);
    const open = init.trusted || privateAllowed();
    if (!open) checkUrl(url);
    const req = (url.protocol === "http:" ? http : https).request(url, {
      method: init.method, signal: AbortSignal.timeout(init.timeout), ...(open ? {} : { lookup: guardedLookup }),
      headers: { ...init.headers, ...(init.body ? { "content-length": String(Buffer.byteLength(init.body)) } : {}) },
    }, (res) => {
      const parts: Buffer[] = [];
      let size = 0;
      res.on("data", (part: Buffer) => { size += part.length; if (size > MAX_REPLY) req.destroy(new Error("The reply is too large")); else parts.push(part); });
      res.on("end", () => resolve({ status: res.statusCode ?? 0, text: Buffer.concat(parts).toString("utf8") }));
      res.on("error", reject);
    });
    req.on("error", reject);
    req.end(init.body);
  });
}
