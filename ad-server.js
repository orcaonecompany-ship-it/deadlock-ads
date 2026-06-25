const http = require("http");
const fs   = require("fs");
const os   = require("os");
const path = require("path");

const PORT      = process.env.PORT      || 3002;
const ADMIN_KEY = process.env.ADMIN_KEY || "changeme";
const DATA_FILE = path.join(os.tmpdir(), "deadlock_ads.json");

function loadState() {
  try { return JSON.parse(fs.readFileSync(DATA_FILE, "utf8")); } catch {}
  return {
    currentAd: {
      id: "ad_default",
      sponsor:  "YOUR SPONSOR",
      tagline:  "Add your first sponsor in the admin panel.",
      cta:      "deadlock.dev",
      emoji:    "⚡",
      hexColor: "#f0c040",
      url:      "",
    },
    stats: {},
    log:   [],
  };
}

function saveState(s) {
  try { fs.writeFileSync(DATA_FILE, JSON.stringify(s, null, 2)); } catch {}
}

let STATE = loadState();

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost:" + PORT);
  res.setHeader("Access-Control-Allow-Origin",  "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Content-Type", "application/json");
  if (req.method === "OPTIONS") { res.writeHead(200); res.end(); return; }

  if (req.method === "GET" && url.pathname === "/ad") {
    console.log("AD served to: " + (url.searchParams.get("user") || "unknown"));
    res.end(JSON.stringify(STATE.currentAd));
    return;
  }

  if (req.method === "GET" && url.pathname === "/track") {
    const adId  = url.searchParams.get("adId")  || "unknown";
    const event = url.searchParams.get("event") || "view";
    if (!STATE.stats[adId]) STATE.stats[adId] = { views:0, dismissed:0, complete:0, clicks:0 };
    if (event === "view")      STATE.stats[adId].views++;
    if (event === "dismissed") STATE.stats[adId].dismissed++;
    if (event === "complete")  STATE.stats[adId].complete++;
    if (event === "click")     STATE.stats[adId].clicks++;
    STATE.log.push({ adId, event, time: new Date().toISOString() });
    if (STATE.log.length > 10000) STATE.log = STATE.log.slice(-10000);
    saveState(STATE);
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (req.method === "GET" && url.pathname === "/stats") {
    const s = STATE.stats[STATE.currentAd.id] || { views:0, dismissed:0, complete:0, clicks:0 };
    res.end(JSON.stringify({
      sponsor:      STATE.currentAd.sponsor,
      views:        s.views,
      dismissed:    s.dismissed,
      complete:     s.complete,
      clicks:       s.clicks || 0,
      completeRate: s.views > 0 ? ((s.complete / s.views)*100).toFixed(1)+"%" : "0%",
    }, null, 2));
    return;
  }

  if (req.method === "POST" && url.pathname === "/admin/ad") {
    if (url.searchParams.get("key") !== ADMIN_KEY) {
      res.statusCode = 401;
      res.end(JSON.stringify({ error: "Wrong password" }));
      return;
    }
    let body = "";
    req.on("data", d => body += d);
    req.on("end", () => {
      try {
        const ad = JSON.parse(body);
        if (!ad.sponsor || !ad.tagline || !ad.cta) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: "Need: sponsor, tagline, cta" }));
          return;
        }
        STATE.currentAd = { id: "ad_" + Date.now(), ...ad };
        saveState(STATE);
        console.log("NEW SPONSOR: " + ad.sponsor);
        res.end(JSON.stringify({ ok: true }));
      } catch {
        res.statusCode = 400;
        res.end(JSON.stringify({ error: "Bad data" }));
      }
    });
    return;
  }

  res.statusCode = 404;
  res.end(JSON.stringify({ error: "Not found" }));
});

server.listen(PORT, () => console.log("Ad server running on port " + PORT));