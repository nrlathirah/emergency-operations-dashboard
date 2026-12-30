import { isIP } from "node:net";

// The super-admin login is public, so anything the API returns to an admin is
// effectively public too. These helpers reduce visitor details to something
// still useful but not identifying, before the data leaves the server.

// Express reports IPv4 clients on a dual-stack socket as "::ffff:1.2.3.4" —
// strip that so the same visitor always compares as one address.
export const normalizeIp = (ip) => (ip ? ip.replace(/^::ffff:/i, "") : null);

// Keeps only the first two parts: 203.0.113.45 -> 203.0.x.x and
// 2001:db8:12:34::1 -> 2001:db8:x:x. Anything that isn't a valid IP becomes
// null rather than being passed through unmasked.
export const maskIp = (rawIp) => {
  const ip = normalizeIp(rawIp);
  const version = isIP(ip || "");
  if (version === 4) return `${ip.split(".").slice(0, 2).join(".")}.x.x`;
  if (version === 6) {
    // "::" stands for one or more zero groups, so a group missing before it is 0.
    const [first = "0", second = "0"] = ip.split("::")[0].split(":").filter(Boolean);
    return `${first}:${second}:x:x`;
  }
  return null;
};

// "Chrome on Windows" instead of the full user-agent string. Order matters:
// Edge/Opera UAs also contain "Chrome", and every Chromium/iOS UA also
// contains "Safari".
export const summarizeUserAgent = (ua) => {
  if (!ua) return "Unknown browser";
  const browser =
    /Edg\//.test(ua) ? "Edge" :
    /OPR\//.test(ua) ? "Opera" :
    /Firefox\//.test(ua) ? "Firefox" :
    /Chrome\//.test(ua) ? "Chrome" :
    /Safari\//.test(ua) ? "Safari" :
    /PostmanRuntime|curl|axios|node/i.test(ua) ? "API client" : "Other";
  const os =
    /Android/.test(ua) ? "Android" :
    /iPhone|iPad/.test(ua) ? "iOS" :
    /Windows/.test(ua) ? "Windows" :
    /Mac OS X/.test(ua) ? "macOS" :
    /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} on ${os}` : browser;
};
