const NOW_PLAYING_KEY = "DEEZER_NOW_PLAYING";

function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

function isSafeHttpsUrl(value) {
  if (typeof value !== "string" || !value.startsWith("https://")) return false;
  if (/\/(?:undefined|null)(?:[/?#]|$)/i.test(value)) return false;
  return true;
}

function extractAuthToken(request) {
  const auth = (request.headers.get("Authorization") || "").trim();
  const match = auth.match(/^(?:bearer|token)\s+(.+)$/i);
  return match ? match[1].trim() : "";
}

function normalizeSearchText(str) {
  return String(str || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function stripTitleNoise(title) {
  return String(title || "")
    .replace(/\s*[\(\[].*?[\)\]]\s*/g, " ")
    .replace(/\s+-\s+(remaster|single|radio edit|version).*$/i, "")
    .trim();
}

async function searchDeezerApi(query, artist, title) {
  const res = await fetch(
    `https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=5`,
    { headers: { Accept: "application/json" } },
  );
  if (!res.ok) return null;
  const json = await res.json();
  const items = Array.isArray(json.data) ? json.data : [];
  if (!items.length) return null;

  const normArtist = normalizeSearchText(artist);
  const normTitle = normalizeSearchText(stripTitleNoise(title));

  // Prefer exact/close artist + title match over unrelated hits
  const exact = items.find((it) => {
    const ia = normalizeSearchText(it.artist && it.artist.name);
    const itTitle = normalizeSearchText(stripTitleNoise(it.title));
    return (
      ia &&
      normArtist &&
      (ia.includes(normArtist) || normArtist.includes(ia)) &&
      itTitle &&
      normTitle &&
      (itTitle.includes(normTitle) || normTitle.includes(itTitle))
    );
  });
  if (exact) return exact;

  // Require at least artist match so podcasts do not match unrelated songs
  const artistMatch = items.find((it) => {
    const ia = normalizeSearchText(it.artist && it.artist.name);
    return (
      ia && normArtist && (ia.includes(normArtist) || normArtist.includes(ia))
    );
  });
  return artistMatch || null;
}

async function lookupPodcastMeta(showName) {
  const cleanShow = String(showName || "").trim();
  if (!cleanShow) return null;

  const normShow = normalizeSearchText(cleanShow);
  const deezerSearchUrl = (name) =>
    `https://www.deezer.com/search/${encodeURIComponent(name || cleanShow)}/podcast`;

  const isNameMatch = (candidate) => {
    const name = normalizeSearchText(candidate);
    return (
      !!name &&
      !!normShow &&
      (name === normShow ||
        name.includes(normShow) ||
        normShow.includes(name))
    );
  };

  // 1) fyyd open podcast directory API (works reliably from Cloudflare Workers)
  try {
    const res = await fetch(
      `https://api.fyyd.de/0.2/search/podcast?title=${encodeURIComponent(cleanShow)}&count=5`,
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "piotrunius-deezer-worker/1.0",
        },
      },
    );
    if (res.ok) {
      const json = await res.json();
      const results = Array.isArray(json.data) ? json.data : [];
      const match = results.find((r) => isNameMatch(r.title)) || null;
      if (match) {
        const art = match.imgURL || match.thumbImageURL || "";
        return {
          albumArt: isSafeHttpsUrl(art) ? art : "",
          url: deezerSearchUrl(match.title || cleanShow),
          durationMs: 0,
          album: "",
        };
      }
    }
  } catch (e) {
    console.warn("fyyd podcast lookup failed:", e);
  }

  // 2) Fallback: Spreaker public API (covers Polish/EU shows hosted on Spreaker, e.g. Kryminatorium)
  try {
    const res = await fetch(
      `https://api.spreaker.com/v2/search?type=shows&q=${encodeURIComponent(cleanShow)}&limit=5`,
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "piotrunius-deezer-worker/1.0",
        },
      },
    );
    if (res.ok) {
      const json = await res.json();
      const items =
        (json.response && Array.isArray(json.response.items)
          ? json.response.items
          : []) || [];
      const match = items.find((r) => isNameMatch(r.title)) || null;
      if (match) {
        const art = match.image_original_url || match.image_url || "";
        return {
          albumArt: isSafeHttpsUrl(art) ? art : "",
          url: deezerSearchUrl(match.title || cleanShow),
          durationMs: 0,
          album: "",
        };
      }
    }
  } catch (e) {
    console.warn("Spreaker podcast lookup failed:", e);
  }

  return null;
}

async function lookupDeezerMeta(artist, title, env, preferPodcast = false) {
  const normKey = `DEEZER_META_V3_${preferPodcast ? "pod_" : ""}${artist}_${title}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .slice(0, 120);

  if (env.STATE) {
    try {
      const cached = await env.STATE.get(normKey, { type: "json" });
      if (cached && (cached.albumArt || cached.url)) return cached;
    } catch (_) {
      // ignore cache read errors
    }
  }

  let meta = { albumArt: "", url: "", durationMs: 0, album: "" };
  try {
    if (preferPodcast) {
      const pod = await lookupPodcastMeta(artist);
      if (pod) meta = pod;
    } else {
      const cleanTitle = stripTitleNoise(title);
      const queries = [
        `artist:"${artist}" track:"${title}"`,
        `${artist} ${title}`,
      ];
      if (cleanTitle && cleanTitle !== title) {
        queries.push(`${artist} ${cleanTitle}`);
      }

      let match = null;
      for (const q of queries) {
        match = await searchDeezerApi(q, artist, title);
        if (match) break;
      }

      if (match) {
        meta = {
          albumArt:
            (match.album &&
              (match.album.cover_xl ||
                match.album.cover_big ||
                match.album.cover_medium)) ||
            "",
          url: match.link || "",
          durationMs: match.duration ? Number(match.duration) * 1000 : 0,
          album: (match.album && match.album.title) || "",
        };
      } else {
        // Fallback to podcast lookup when no Deezer music track matches
        const pod = await lookupPodcastMeta(artist);
        if (pod) meta = pod;
      }
    }
  } catch (e) {
    console.warn("Deezer metadata lookup failed:", e);
  }

  if (env.STATE && (meta.albumArt || meta.url)) {
    try {
      await env.STATE.put(normKey, JSON.stringify(meta), {
        expirationTtl: 86_400,
      });
    } catch (_) {
      // ignore cache write errors
    }
  }

  return meta;
}

async function storeNowPlaying(env, incoming) {
  const source = String(incoming.source || "unknown").slice(0, 32);

  if (!incoming.isPlaying) {
    // Only clear if the stop event came from the same device currently playing
    const existing = await env.STATE.get(NOW_PLAYING_KEY, { type: "json" });
    if (!existing || !existing.source || existing.source === source) {
      await env.STATE.delete(NOW_PLAYING_KEY);
    }
    return { ok: true, isPlaying: false };
  }

  const title = String(incoming.title || "").slice(0, 200);
  const artist = String(incoming.artist || "").slice(0, 200);
  let album = String(incoming.album || "").slice(0, 200);
  let albumArt = isSafeHttpsUrl(incoming.albumArt)
    ? incoming.albumArt.slice(0, 500)
    : "";
  let url = isSafeHttpsUrl(incoming.url) ? incoming.url.slice(0, 500) : "";
  const progressMs = Math.max(0, Number(incoming.progressMs) || 0);
  let durationMs = Math.max(0, Number(incoming.durationMs) || 0);

  // Enrich missing HD art / Deezer URL / duration (Android / TV scrobblers & PC podcasts)
  const lookupArtist = artist || album;
  const isPcPodcast =
    albumArt.includes("/images/talk/") || (!artist && !!album);
  if ((!albumArt || !url || !durationMs) && lookupArtist && title) {
    const enriched = await lookupDeezerMeta(
      lookupArtist,
      title,
      env,
      isPcPodcast,
    );
    if (!albumArt && isSafeHttpsUrl(enriched.albumArt)) {
      albumArt = enriched.albumArt;
    }
    if (!url && isSafeHttpsUrl(enriched.url)) {
      url = enriched.url;
    }
    if (!durationMs && enriched.durationMs > 0) {
      durationMs = enriched.durationMs;
    }
    if (!album && enriched.album) {
      album = enriched.album;
    }
  }

  const stateObj = {
    isPlaying: true,
    source,
    title,
    artist,
    album,
    albumArt,
    url,
    progressMs,
    durationMs,
    hasLiveProgress: !!incoming.hasLiveProgress && durationMs > 0,
    updatedAt: Date.now(),
  };

  const remainingSec =
    durationMs > progressMs
      ? Math.ceil((durationMs - progressMs) / 1000)
      : 210;
  const ttl = Math.min(Math.max(remainingSec + 45, 60), 7200);

  await env.STATE.put(NOW_PLAYING_KEY, JSON.stringify(stateObj), {
    expirationTtl: ttl,
  });

  return { ok: true, ttl, source };
}

export default {
  async fetch(request, env) {
    const ALLOWED_ORIGIN = "https://piotrunius.dev";
    const corsHeaders = {
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Permissions-Policy": "geolocation=(), camera=(), microphone=()",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    const reqUrl = new URL(request.url);
    const pathname =
      reqUrl.pathname
        .replace(/^\/api\/deezer(?=\/|$)/, "")
        .replace(/\/+/g, "/")
        .replace(/\/+$/, "") || "/";

    // ListenBrainz-compatible token validation (used by Pano Scrobbler on Android & Android TV)
    if (request.method === "GET" && pathname === "/1/validate-token") {
      const expectedSecret = env.DEEZER_SYNC_SECRET;
      const token = (
        extractAuthToken(request) ||
        reqUrl.searchParams.get("token") ||
        ""
      ).trim();
      const valid = !!(
        expectedSecret &&
        token &&
        timingSafeEqual(token, expectedSecret)
      );
      return new Response(
        JSON.stringify(
          valid
            ? { code: 200, message: "Token valid.", valid: true, user_name: "Piotrunius" }
            : { code: 401, message: "Invalid token.", valid: false },
        ),
        {
          status: valid ? 200 : 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    // Authenticated POST endpoints:
    // - POST /                  -> native Linux MPRIS daemon
    // - POST /1/submit-listens  -> ListenBrainz-compatible (Pano Scrobbler on Android & Android TV)
    if (request.method === "POST") {
      try {
        const expectedSecret = env.DEEZER_SYNC_SECRET;
        if (!expectedSecret) {
          return new Response(
            JSON.stringify({ error: "DEEZER_SYNC_SECRET not configured" }),
            {
              status: 500,
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            },
          );
        }

        const token = extractAuthToken(request);
        if (!token || !timingSafeEqual(token, expectedSecret)) {
          return new Response(JSON.stringify({ error: "Unauthorized" }), {
            status: 401,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        const body = await request.json();

        // ListenBrainz-compatible payload from Pano Scrobbler (Android / Android TV)
        if (pathname === "/1/submit-listens") {
          const listenType = body.listen_type;
          if (listenType === "playing_now") {
            const first = Array.isArray(body.payload) ? body.payload[0] : null;
            const meta = (first && first.track_metadata) || {};
            const extra = meta.additional_info || {};
            const durationMs = extra.duration_ms
              ? Number(extra.duration_ms)
              : extra.duration
                ? Number(extra.duration) * 1000
                : 0;
            const res = await storeNowPlaying(env, {
              isPlaying: !!(meta.track_name && meta.artist_name),
              source: "mobile",
              title: meta.track_name || "",
              artist: meta.artist_name || "",
              album: meta.release_name || "",
              durationMs,
              progressMs: 0,
              hasLiveProgress: durationMs > 0,
            });
            return new Response(JSON.stringify({ status: "ok", ...res }), {
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
          // For "single" / "import" scrobbles (track finished), acknowledge cleanly
          return new Response(JSON.stringify({ status: "ok" }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        // Native POST / payload (Linux MPRIS daemon)
        const res = await storeNowPlaying(env, {
          isPlaying: !!body.isPlaying,
          source: body.source || "pc",
          title: body.title,
          artist: body.artist,
          album: body.album,
          albumArt: body.albumArt,
          url: body.url,
          progressMs: body.progressMs,
          durationMs: body.durationMs,
          hasLiveProgress: true,
        });
        return new Response(JSON.stringify(res), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      } catch (err) {
        console.error("Deezer worker POST error:", err);
        return new Response(JSON.stringify({ error: "Invalid payload" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Public GET / endpoint consumed by piotrunius.dev
    try {
      // Rate limiting: max 30 requests / 60 seconds / IP
      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      const rlKey = `RL_deezer_${ip}`;
      const rlNow = Date.now();
      let rl = null;
      try {
        rl = await env.STATE.get(rlKey, { type: "json" });
      } catch (_) {}
      if (rl && rlNow - rl.w < 60_000) {
        if (rl.c >= 30) {
          return new Response(JSON.stringify({ error: "Too Many Requests" }), {
            status: 429,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        await env.STATE.put(rlKey, JSON.stringify({ c: rl.c + 1, w: rl.w }), {
          expirationTtl: 120,
        });
      } else {
        await env.STATE.put(rlKey, JSON.stringify({ c: 1, w: rlNow }), {
          expirationTtl: 120,
        });
      }

      // 1) Privacy mode check
      const privacyStatus = await env.STATE.get("PRIVACY_MODE");
      if (privacyStatus === "true") {
        return new Response(
          JSON.stringify({
            privacyMode: true,
            message: "Privacy Mode Active",
          }),
          {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          },
        );
      }

      // 2) Read current playback state from KV
      const state = await env.STATE.get(NOW_PLAYING_KEY, { type: "json" });
      if (!state || !state.isPlaying || !state.title) {
        return new Response(
          JSON.stringify({ isPlaying: false, privacyMode: false }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const elapsedSinceUpdate = Math.max(
        0,
        Date.now() - (state.updatedAt || 0),
      );
      const liveProgressMs = (state.progressMs || 0) + elapsedSinceUpdate;

      if (state.durationMs > 0 && liveProgressMs > state.durationMs + 15_000) {
        return new Response(
          JSON.stringify({ isPlaying: false, privacyMode: false }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const clampedProgressMs =
        state.durationMs > 0
          ? Math.min(liveProgressMs, state.durationMs)
          : 0;

      const responsePayload = {
        privacyMode: false,
        isPlaying: true,
        title: state.title,
        artist: state.artist || "",
        album: state.album || "",
        albumArt: state.albumArt || "",
        url: state.url || "",
        songUrl: state.url || "",
        progressMs: state.hasLiveProgress ? clampedProgressMs : 0,
        durationMs: state.hasLiveProgress ? state.durationMs || 0 : 0,
        source: state.source || "deezer",
      };

      return new Response(JSON.stringify(responsePayload), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } catch (err) {
      console.error("Deezer worker GET error:", err);
      return new Response(JSON.stringify({ error: "Internal server error" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  },
};
