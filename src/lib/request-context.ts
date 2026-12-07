// Feature 018: where a request came from and on what device. Pure helpers, no dependencies.
// Location comes from the free headers Vercel adds to every request; there is no outside lookup.

export type Geo = { country: string | null; region: string | null; city: string | null };
export type DeviceInfo = { browser: string; os: string; device: "desktop" | "mobile" | "tablet" | "unknown" };

const clean = (value: string | null | undefined, max: number): string | null => {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, max) : null;
};

const decode = (value: string | null): string | null => {
  if (!value) return null;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

export function getGeo(headers: Pick<Headers, "get">): Geo {
  return {
    country: clean(decode(headers.get("x-vercel-ip-country")), 8),
    region: clean(decode(headers.get("x-vercel-ip-country-region")), 64),
    city: clean(decode(headers.get("x-vercel-ip-city")), 100),
  };
}

export function formatLocation(geo: Geo): string {
  const parts = [geo.city, geo.country].filter(Boolean);
  return parts.length ? parts.join(", ") : "Unknown";
}

export const MAX_USER_AGENT_LENGTH = 200;

export function truncateUserAgent(ua: string | null | undefined): string {
  return (ua ?? "").slice(0, MAX_USER_AGENT_LENGTH);
}

export function parseUserAgent(ua: string | null | undefined): DeviceInfo {
  const text = ua ?? "";
  if (!text) return { browser: "Unknown", os: "Unknown", device: "unknown" };

  let os = "Unknown";
  if (/iPhone|iPad|iPod/.test(text)) os = "iOS";
  else if (/Android/.test(text)) os = "Android";
  else if (/Windows/.test(text)) os = "Windows";
  else if (/Mac OS X|Macintosh/.test(text)) os = "macOS";
  else if (/CrOS/.test(text)) os = "ChromeOS";
  else if (/Linux/.test(text)) os = "Linux";

  // Order matters: Edge and Opera also say Chrome, Chrome on iOS says CriOS, and everything says Safari.
  let browser = "Unknown";
  if (/Edg(e|A|iOS)?\//.test(text)) browser = "Edge";
  else if (/OPR\/|Opera/.test(text)) browser = "Opera";
  else if (/Firefox\/|FxiOS\//.test(text)) browser = "Firefox";
  else if (/Chrome\/|CriOS\//.test(text)) browser = "Chrome";
  else if (/Safari\//.test(text)) browser = "Safari";

  let device: DeviceInfo["device"] = "desktop";
  if (/iPad|Tablet/.test(text) || (/Android/.test(text) && !/Mobile/.test(text))) device = "tablet";
  else if (/iPhone|iPod|Mobile/.test(text)) device = "mobile";
  else if (os === "Unknown" && browser === "Unknown") device = "unknown";

  return { browser, os, device };
}

export type RequestContext = {
  ip: string;
  geo: Geo;
  browser: string;
  os: string;
  device: DeviceInfo["device"];
  userAgent: string;
};

export function buildRequestContext(request: Request, ip: string): RequestContext {
  const userAgent = request.headers.get("user-agent");
  const info = parseUserAgent(userAgent);
  return { ip, geo: getGeo(request.headers), ...info, userAgent: truncateUserAgent(userAgent) };
}
