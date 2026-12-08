import options from "../public/data/options.json";

// --== Variables ==--
const POST_LIMIT = 5;
const POST_WINDOW_SECONDS = 3600;

const PLANET_COLUMNS = "id, name, star_system, galaxy, type, biome_type, biome, economy, economy_type, lifeform, resource1, resource2, resource3, sentinel, hazard, facts, image, poster, glyphs, created_at";

const TEXT_FIELDS = {
    name: 60,
    star_system: 60,
    poster: 40,
    facts: 1000
};

const SITE_NAME = "Noteworthy Planets";

const CHOICE_FIELDS = {
    galaxy: options.galaxies,
    type: options.types,
    biome_type: options.biomeTypes,
    biome: options.biomes,
    economy: options.economies,
    economy_type: options.economyTypes,
    lifeform: options.lifeforms,
    resource1: options.primaryResources,
    resource2: options.resources,
    resource3: options.resources,
    sentinel: options.sentinels,
    hazard: options.hazards
};


// --== Helpers ==--
// -= Responses =-
let json = (data, status = 200) => {
    return new Response(JSON.stringify(data), {
        status,
        headers: { "content-type": "application/json", "cache-control": "no-store" }
    });
};

let fail = (message, status = 400) => json({ error: message }, status);

// -= Admin =-
let isAdmin = (request, env) => {
    let key = request.headers.get("x-admin-key");
    return Boolean(env.ADMIN_KEY) && key === env.ADMIN_KEY;
};

// -= Signed In User =-
let getUser = async (request, env) => {
    let header = request.headers.get("authorization") ?? "";
    if (!header.startsWith("Bearer ")) return null;
    let response = await fetch(env.SUPABASE_URL + "/auth/v1/user", {
        headers: { apikey: env.SUPABASE_KEY, authorization: header }
    });
    if (!response.ok) return null;
    let user = await response.json();
    return user?.id ? { id: user.id, email: user.email ?? "" } : null;
};

let getAccount = (env, userId) => {
    return env.DB.prepare("SELECT name FROM accounts WHERE user_id = ?").bind(userId).first();
};

// -= Week =-
let weekStart = (date = new Date()) => {
    let day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
    return day;
};

let weekKey = (day) => day.toISOString().slice(0, 10);

let parseWeek = (value) => {
    if (!value) return weekKey(weekStart());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    let date = new Date(value + "T00:00:00Z");
    return isNaN(date) ? null : weekKey(weekStart(date));
};

let autoPickIndex = (key, count) => {
    let hash = 0;
    for (let c of key) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
    return hash % count;
};

// -= Validate Planet =-
let validatePlanet = (body) => {
    let planet = {};

    for (let [field, max] of Object.entries(TEXT_FIELDS)) {
        let value = String(body[field] ?? "").trim();
        if (field === "star_system" && !value) value = "Unknown";
        if (field !== "facts" && !value) return { error: "Missing " + field.replace("_", " ") };
        if (value.length > max) return { error: field.replace("_", " ") + " is too long" };
        planet[field] = value;
    }

    for (let [field, choices] of Object.entries(CHOICE_FIELDS)) {
        let value = String(body[field] ?? "");
        if (!choices.includes(value)) return { error: "Pick a valid " + field };
        planet[field] = value;
    }

    let glyphs = String(body.glyphs ?? "").toUpperCase();
    if (!/^[0-9A-F]{12}$/.test(glyphs)) return { error: "Glyph address needs all 12 glyphs" };
    planet.glyphs = glyphs;

    let image = String(body.image ?? "").trim();
    try {
        let url = new URL(image);
        if (url.protocol !== "https:" || image.length > 500) throw new Error();
    } catch {
        return { error: "Image must be an https link" };
    }
    planet.image = image;

    return { planet };
};


// --== Routes ==--
// -= List Planets =-
let listPlanets = async (env) => {
    let { results } = await env.DB.prepare(
        `SELECT ${PLANET_COLUMNS} FROM planets WHERE hidden = 0 ORDER BY id`
    ).all();
    return json({ planets: results });
};

// -= Get Planet =-
let getPlanet = async (env, id) => {
    let planet = await env.DB.prepare(
        `SELECT ${PLANET_COLUMNS} FROM planets WHERE id = ? AND hidden = 0`
    ).bind(id).first();
    return planet ? json({ planet }) : fail("Planet not found", 404);
};

// -= List Posters =-
let listPosters = async (env) => {
    let { results } = await env.DB.prepare(
        "SELECT poster AS name, COUNT(*) AS count FROM planets WHERE hidden = 0 GROUP BY poster ORDER BY count DESC, MIN(id)"
    ).all();
    return json({ posters: results });
};

// -= Profile =-
let topValue = (planets, field) => {
    let counts = {};
    planets.forEach(p => {
        if (["Unknown", "None"].includes(p[field])) return;
        counts[p[field]] = (counts[p[field]] ?? 0) + 1;
    });
    let top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    return top ? top[0] : null;
};

let getProfile = async (env, rawName) => {
    let name = rawName.trim();
    if (!name || name.length > 40) return fail("Profile not found", 404);

    let [planetRows, account] = await Promise.all([
        env.DB.prepare(`SELECT ${PLANET_COLUMNS} FROM planets WHERE poster = ? AND hidden = 0 ORDER BY id DESC`).bind(name).all(),
        env.DB.prepare("SELECT name, created_at FROM accounts WHERE name = ?").bind(name).first()
    ]);
    let planets = planetRows.results;
    if (!planets.length && !account) return fail("Profile not found", 404);

    let rank = null;
    if (planets.length) {
        let ahead = await env.DB.prepare(
            "SELECT COUNT(*) AS count FROM (SELECT poster FROM planets WHERE hidden = 0 GROUP BY poster HAVING COUNT(*) > ?)"
        ).bind(planets.length).first();
        rank = ahead.count + 1;
    }

    let dates = planets.map(p => p.created_at).sort();
    let systems = new Set(planets.map(p => p.star_system).filter(s => s !== "Unknown"));

    return json({
        profile: {
            name: account?.name ?? planets[0].poster,
            member: Boolean(account),
            joined: account?.created_at ?? dates[0] ?? null,
            stats: {
                planets: planets.length,
                galaxies: new Set(planets.map(p => p.galaxy)).size,
                systems: systems.size,
                rank,
                first_post: dates[0] ?? null,
                last_post: dates[dates.length - 1] ?? null,
                top_galaxy: topValue(planets, "galaxy"),
                top_biome: topValue(planets, "biome_type"),
                top_race: topValue(planets, "lifeform")
            }
        },
        planets
    });
};

// -= Planet Of The Week =-
let getFeatured = async (env) => {
    let start = weekStart();
    let end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 7);
    let week = weekKey(start);
    let info = { week_start: week, week_end: weekKey(end) };

    let picked = null;
    try {
        picked = await env.DB.prepare(
            `SELECT ${PLANET_COLUMNS} FROM planets WHERE hidden = 0 AND id = (SELECT planet_id FROM featured WHERE week = ?)`
        ).bind(week).first();
    } catch (e) {
        console.error(e);
    }
    if (picked) return json({ planet: picked, source: "admin", ...info });

    let { results } = await env.DB.prepare(
        `SELECT ${PLANET_COLUMNS} FROM planets WHERE hidden = 0 ORDER BY id`
    ).all();
    if (!results.length) return json({ planet: null, source: "none", ...info });
    return json({ planet: results[autoPickIndex(week, results.length)], source: "auto", ...info });
};

let setFeatured = async (request, env) => {
    if (!isAdmin(request, env)) return fail("Not allowed", 403);

    let body;
    try {
        body = await request.json();
    } catch {
        return fail("Invalid request");
    }

    let id = Number(body.planet_id);
    let week = parseWeek(body.week ? String(body.week) : "");
    if (!week) return fail("Week must look like 2026-12-07");

    let planet = await env.DB.prepare("SELECT id FROM planets WHERE id = ? AND hidden = 0").bind(id).first();
    if (!planet) return fail("Planet not found", 404);

    await env.DB.prepare(
        "INSERT INTO featured (week, planet_id) VALUES (?, ?) ON CONFLICT (week) DO UPDATE SET planet_id = excluded.planet_id, created_at = datetime('now')"
    ).bind(week, id).run();
    return json({ ok: true, week, planet_id: id });
};

let clearFeatured = async (request, env) => {
    if (!isAdmin(request, env)) return fail("Not allowed", 403);
    let week = parseWeek(new URL(request.url).searchParams.get("week"));
    if (!week) return fail("Week must look like 2026-12-07");
    await env.DB.prepare("DELETE FROM featured WHERE week = ?").bind(week).run();
    return json({ ok: true, week });
};

// -= Me =-
let getMe = async (request, env) => {
    let user = await getUser(request, env);
    if (!user) return fail("Not signed in", 401);
    let account = await getAccount(env, user.id);
    return json({ name: account?.name ?? null, email: user.email });
};

// -= Create Planet =-
let createPlanet = async (request, env) => {
    let user = await getUser(request, env);
    if (!user) return fail("Sign in to post planets", 401);

    let body;
    try {
        body = await request.json();
    } catch {
        return fail("Invalid request");
    }

    let account = await getAccount(env, user.id);
    if (account) body.poster = account.name;

    let { planet, error } = validatePlanet(body);
    if (error) return fail(error);
    planet.user_id = user.id;

    let ip = request.headers.get("cf-connecting-ip") ?? "unknown";
    let now = Math.floor(Date.now() / 1000);

    if (!isAdmin(request, env)) {
        let recent = await env.DB.prepare(
            "SELECT COUNT(*) AS count FROM post_log WHERE ip = ? AND created_at > ?"
        ).bind(ip, now - POST_WINDOW_SECONDS).first();
        if (recent.count >= POST_LIMIT) return fail("Too many posts, try again in an hour", 429);
    }

    if (!account) {
        let taken = await env.DB.prepare(
            "SELECT 1 FROM accounts WHERE name = ? UNION SELECT 1 FROM planets WHERE poster = ? LIMIT 1"
        ).bind(planet.poster, planet.poster).first();
        if (taken) return fail("That poster name is already used, pick another", 409);
        await env.DB.prepare("INSERT INTO accounts (user_id, name) VALUES (?, ?)").bind(user.id, planet.poster).run();
    }

    let fields = Object.keys(planet);
    let result = await env.DB.prepare(
        `INSERT INTO planets (${fields.join(", ")}) VALUES (${fields.map(() => "?").join(", ")}) RETURNING ${PLANET_COLUMNS}`
    ).bind(...fields.map(f => planet[f])).first();

    await env.DB.batch([
        env.DB.prepare("INSERT INTO post_log (ip, created_at) VALUES (?, ?)").bind(ip, now),
        env.DB.prepare("DELETE FROM post_log WHERE created_at < ?").bind(now - POST_WINDOW_SECONDS)
    ]);

    return json({ planet: result }, 201);
};

// -= Hide Planet =-
let hidePlanet = async (request, env, id) => {
    if (!isAdmin(request, env)) return fail("Not allowed", 403);
    let result = await env.DB.prepare("UPDATE planets SET hidden = 1 WHERE id = ?").bind(id).run();
    return result.meta.changes ? json({ ok: true }) : fail("Planet not found", 404);
};


// --== Share Previews ==--
// -= Planet Summary =-
let planetDescription = (planet) => {
    if (planet.biome === "Of Light") return planet.type + " Of Light";
    let standalone = ["Anomaly", "Globe", "Detected", "Detonation", "Catastrophe", "Dreadworld", "Bead", "Morass"];
    if (standalone.some(word => planet.biome.includes(word))) return planet.biome;
    return planet.biome + " " + planet.type;
};

let shareText = (planet) => {
    let system = planet.star_system === "Unknown" ? "an unknown system" : "the " + planet.star_system + " system";
    let galaxy = planet.galaxy.replace(/^\d+\s+/, "");
    let text = planetDescription(planet) + " in " + system + ", " + galaxy + " galaxy. Posted by " + planet.poster + ".";
    let facts = planet.facts.replace(/\s+/g, " ").trim();
    if (facts) text += " " + (facts.length > 160 ? facts.slice(0, 157).trimEnd() + "..." : facts);
    return text;
};

// -= Planet Page =-
let planetPage = async (request, env, id) => {
    let url = new URL(request.url);
    let page = await env.ASSETS.fetch(new Request(new URL("/", url), { headers: request.headers }));
    let planet = await env.DB.prepare(
        `SELECT ${PLANET_COLUMNS} FROM planets WHERE id = ? AND hidden = 0`
    ).bind(id).first();
    if (!planet || !page.ok) return page;

    let title = planet.name + " | " + SITE_NAME;
    let description = shareText(planet);
    let link = url.origin + "/planet/" + planet.id;
    let tags = {
        "og:title": planet.name,
        "og:description": description,
        "og:url": link,
        "og:image": planet.image,
        "og:image:alt": planet.name + ", " + planetDescription(planet),
        "twitter:title": planet.name,
        "twitter:description": description,
        "twitter:image": planet.image,
        "description": description
    };

    let response = new HTMLRewriter()
        .on("title", { element: (el) => el.setInnerContent(title) })
        .on("meta[property], meta[name]", {
            element: (el) => {
                let key = el.getAttribute("property") ?? el.getAttribute("name");
                if (key in tags) el.setAttribute("content", tags[key]);
            }
        })
        .on("link[rel=canonical]", { element: (el) => el.setAttribute("href", link) })
        .transform(page);

    let headers = new Headers(response.headers);
    headers.set("cache-control", "public, max-age=300");
    headers.delete("etag");
    return new Response(response.body, { status: 200, headers });
};


// --== Router ==--
let handleApi = async (request, env, path) => {
    let method = request.method;
    let planetMatch = path.match(/^\/api\/planets\/(\d+)$/);
    let profileMatch = path.match(/^\/api\/profiles\/([^/]+)$/);

    if (path === "/api/planets" && method === "GET") return listPlanets(env);
    if (path === "/api/planets" && method === "POST") return createPlanet(request, env);
    if (path === "/api/posters" && method === "GET") return listPosters(env);
    if (path === "/api/featured" && method === "GET") return getFeatured(env);
    if (path === "/api/featured" && method === "PUT") return setFeatured(request, env);
    if (path === "/api/featured" && method === "DELETE") return clearFeatured(request, env);
    if (path === "/api/me" && method === "GET") return getMe(request, env);
    if (profileMatch && method === "GET") {
        let name;
        try { name = decodeURIComponent(profileMatch[1]); } catch { return fail("Profile not found", 404); }
        return getProfile(env, name);
    }
    if (planetMatch && method === "GET") return getPlanet(env, Number(planetMatch[1]));
    if (planetMatch && method === "DELETE") return hidePlanet(request, env, Number(planetMatch[1]));

    return fail("Not found", 404);
};

export default {
    async fetch(request, env) {
        let path = new URL(request.url).pathname;
        let shareMatch = path.match(/^\/planet\/(\d+)\/?$/);

        if (shareMatch && (request.method === "GET" || request.method === "HEAD")) {
            try {
                return await planetPage(request, env, Number(shareMatch[1]));
            } catch (e) {
                console.error(e);
                return env.ASSETS.fetch(new Request(new URL("/", request.url)));
            }
        }

        if (path.startsWith("/api/")) {
            try {
                return await handleApi(request, env, path);
            } catch (e) {
                console.error(e);
                return fail("Server error", 500);
            }
        }

        return env.ASSETS.fetch(request);
    }
};
