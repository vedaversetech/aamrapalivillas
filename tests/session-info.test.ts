import { describe, expect, it } from "vitest";
import { agentLabel, parseUserAgent, placeLabel } from "@/lib/session-info";
import { futureTime } from "@/lib/format";

const UA = {
  iphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
  ipad:
    "Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
  androidPhone:
    "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  androidTablet:
    "Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  windowsEdge:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  macChrome:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  macFirefox: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14.6; rv:132.0) Gecko/20100101 Firefox/132.0",
  samsung: "Mozilla/5.0 (Linux; Android 14; S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0 Mobile Safari/537.36",
  facebook: "Mozilla/5.0 (compatible; facebookexternalhit/1.1; +http://www.facebook.com/externalhit_uatext.php)",
};

describe("parseUserAgent", () => {
  it("detects phones, tablets and desktops", () => {
    expect(parseUserAgent(UA.iphone).device).toBe("Mobile");
    expect(parseUserAgent(UA.ipad).device).toBe("Tablet");
    expect(parseUserAgent(UA.androidPhone).device).toBe("Mobile");
    expect(parseUserAgent(UA.androidTablet).device).toBe("Tablet");
    expect(parseUserAgent(UA.macChrome).device).toBe("Desktop");
    expect(parseUserAgent(UA.facebook).device).toBe("Bot");
  });

  it("names the browser the way the owner would recognise it", () => {
    expect(parseUserAgent(UA.iphone).browser).toBe("Safari");
    expect(parseUserAgent(UA.androidPhone).browser).toBe("Chrome");
    expect(parseUserAgent(UA.windowsEdge).browser).toBe("Edge");
    expect(parseUserAgent(UA.macFirefox).browser).toBe("Firefox");
    expect(parseUserAgent(UA.samsung).browser).toBe("Samsung Internet");
  });

  it("names the operating system", () => {
    expect(parseUserAgent(UA.iphone).os).toBe("iOS");
    expect(parseUserAgent(UA.androidPhone).os).toBe("Android");
    expect(parseUserAgent(UA.windowsEdge).os).toBe("Windows");
    expect(parseUserAgent(UA.macChrome).os).toBe("macOS");
  });

  it("never throws on junk or missing agents", () => {
    expect(parseUserAgent("")).toEqual({ device: "Unknown", browser: "Unknown", os: "Unknown" });
    expect(parseUserAgent(null).device).toBe("Unknown");
    expect(agentLabel(parseUserAgent("nonsense"))).toBe("Unknown device");
  });
});

describe("agentLabel and placeLabel", () => {
  it("joins browser and OS into one readable line", () => {
    expect(agentLabel(parseUserAgent(UA.androidPhone))).toBe("Chrome · Android");
  });

  it("degrades to a clear sentence when geolocation is unavailable", () => {
    expect(placeLabel({ city: "", country: "" })).toBe("Location not recorded");
    expect(placeLabel({ city: "Rajkot", region: "Gujarat", country: "India" })).toBe("Rajkot, Gujarat, India");
    expect(placeLabel({ city: "Rajkot", region: "Rajkot", country: "India" })).toBe("Rajkot, India");
  });
});

describe("futureTime", () => {
  it("reads a session expiry as time left", () => {
    expect(futureTime(new Date(Date.now() + 7 * 86400000).toISOString())).toBe("in 7d");
    expect(futureTime(new Date(Date.now() + 3 * 3600000).toISOString())).toBe("in 3h");
    expect(futureTime(new Date(Date.now() - 1000).toISOString())).toBe("expired");
  });
});
