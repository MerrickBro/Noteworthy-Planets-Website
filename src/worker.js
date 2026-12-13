import options from "../public/data/options.json";
import { handleAdminApi, isAdmin, isAdminUser } from "./admin.js";

// --== Variables ==--
const POST_LIMIT = 5;
const POST_WINDOW_SECONDS = 3600;
const COMMENT_MAX = 500;
const COMMENT_LIMIT = 10;
const COMMENT_WINDOW_MINUTES = 10;
const IMAGE_MAX_BYTES = 500 * 1024;
const IMAGE_LIMIT = 20;
const IMAGE_WINDOW_MINUTES = 60;
const PENDING_IMAGE_HOURS = 24;

const PLANET_COLUMNS = "id, name, star_system, galaxy, type, biome_type, biome, economy, economy_type, lifeform, resource1, resource2, resource3, sentinel, hazard, facts, image, poster, glyphs, created_at";

const LIKES_COLUMN = "(SELECT COUNT(*) FROM likes WHERE likes.planet_id = planets.id) AS likes";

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
export let json = (data, status = 200) => {
    return new Response(JSON.stringify(data), {
        status,
        headers: { "content-type": "application/json", "cache-control": "no-store" }
    });
};

export let fail = (message, status = 400) => json({ error: message }, status);

// -= Signed In User =-
export let getUser = async (request, env) => {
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

// -= Claim Poster Name =-
let claimName = async (env, userId, name) => {
    let taken = await env.DB.prepare(
        "SELECT 1 FROM accounts WHERE name = ? UNION SELECT 1 FROM planets WHERE poster = ? LIMIT 1"
    ).bind(name, name).first();
    if (taken) return false;
    await env.DB.prepare("INSERT INTO accounts (user_id, name) VALUES (?, ?)").bind(userId, name).run();
    return true;
};

let readBody = async (request) => {
    try {
        return await request.json();
    } catch {
        return null;
    }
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

    let { image, error } = readImage(body.image);
    if (error) return { error };
    planet.image = image;

    return { planet };
};

// -= Validate Image =-
let storedImageId = (image) => Number(/^\/images\/(\d+)$/.exec(image ?? "")?.[1]) || null;

let readImage = (value) => {
    let image = String(value ?? "").trim();
    if (storedImageId(image)) return { image };
    try {
        let url = new URL(image);
        if (url.protocol !== "https:" || image.length > 500) throw new Error();
    } catch {
        return { error: "Upload a picture or use an https image link" };
    }
    return { image };
};

let sniffImage = (bytes) => {
    let starts = (sig, at = 0) => sig.every((b, i) => bytes[at + i] === b);
    let ascii = (text) => [...text].map(c => c.charCodeAt(0));
    if (starts([0xFF, 0xD8, 0xFF])) return "image/jpeg";
    if (starts([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])) return "image/png";
    if (starts(ascii("GIF87a")) || starts(ascii("GIF89a"))) return "image/gif";
    if (starts(ascii("RIFF")) && starts(ascii("WEBP"), 8)) return "image/webp";
    return null;
};

let ownsPendingImage = async (env, userId, imageId) => {
    let row = await env.DB.prepare(
        "SELECT 1 FROM planet_images WHERE id = ? AND user_id = ? AND planet_id IS NULL"
    ).bind(imageId, userId).first();
    return Boolean(row);
};


// --== Routes ==--
// -= List Planets =-
let listPlanets = async (env) => {
    let { results } = await env.DB.prepare(
        `SELECT ${PLANET_COLUMNS}, ${LIKES_COLUMN} FROM planets WHERE hidden = 0 ORDER BY id`
    ).all();
    return json({ planets: results });
};

// -= Get Planet =-
let getPlanet = async (env, id) => {
    let planet = await env.DB.prepare(
        `SELECT ${PLANET_COLUMNS}, ${LIKES_COLUMN} FROM planets WHERE id = ? AND hidden = 0`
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
        env.DB.prepare(`SELECT ${PLANET_COLUMNS}, ${LIKES_COLUMN} FROM planets WHERE poster = ? AND hidden = 0 ORDER BY id DESC`).bind(name).all(),
        env.DB.prepare("SELECT name, created_at FROM accounts WHERE name = ?").bind(name).first()
    ]);
    let planets = planetRows.results;
    if (!planets.length && !account) return fail("Profile not found", 404);

    let rank = null;
    let comments = 0;
    if (planets.length) {
        let counted = await env.DB.prepare(
            "SELECT COUNT(*) AS count FROM comments WHERE hidden = 0 AND planet_id IN (SELECT id FROM planets WHERE poster = ? AND hidden = 0)"
        ).bind(name).first();
        comments = counted.count;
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
                likes: planets.reduce((sum, p) => sum + p.likes, 0),
                comments,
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
    if (!(await isAdmin(request, env))) return fail("Not allowed", 403);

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
    if (!(await isAdmin(request, env))) return fail("Not allowed", 403);
    let week = parseWeek(new URL(request.url).searchParams.get("week"));
    if (!week) return fail("Week must look like 2026-12-07");
    await env.DB.prepare("DELETE FROM featured WHERE week = ?").bind(week).run();
    return json({ ok: true, week });
};

// -= Me =-
let getMe = async (request, env) => {
    let user = await getUser(request, env);
    if (!user) return fail("Not signed in", 401);
    let [account, admin] = await Promise.all([
        getAccount(env, user.id),
        isAdminUser(env, user.id)
    ]);
    return json({ name: account?.name ?? null, email: user.email, admin });
};

// -= Create Planet =-
let createPlanet = async (request, env) => {
    let user = await getUser(request, env);
    if (!user) return fail("Sign in to post planets", 401);

    let body = await readBody(request);
    if (!body) return fail("Invalid request");

    let account = await getAccount(env, user.id);
    if (account) body.poster = account.name;

    let { planet, error } = validatePlanet(body);
    if (error) return fail(error);
    planet.user_id = user.id;

    let imageId = storedImageId(planet.image);
    if (imageId && !(await ownsPendingImage(env, user.id, imageId))) return fail("Upload the picture again");

    let ip = request.headers.get("cf-connecting-ip") ?? "unknown";
    let now = Math.floor(Date.now() / 1000);

    if (!(await isAdminUser(env, user.id))) {
        let recent = await env.DB.prepare(
            "SELECT COUNT(*) AS count FROM post_log WHERE ip = ? AND created_at > ?"
        ).bind(ip, now - POST_WINDOW_SECONDS).first();
        if (recent.count >= POST_LIMIT) return fail("Too many posts, try again in an hour", 429);
    }

    if (!account && !(await claimName(env, user.id, planet.poster))) {
        return fail("That poster name is already used, pick another", 409);
    }

    let fields = Object.keys(planet);
    let result = await env.DB.prepare(
        `INSERT INTO planets (${fields.join(", ")}) VALUES (${fields.map(() => "?").join(", ")}) RETURNING ${PLANET_COLUMNS}`
    ).bind(...fields.map(f => planet[f])).first();

    let writes = [
        env.DB.prepare("INSERT INTO post_log (ip, created_at) VALUES (?, ?)").bind(ip, now),
        env.DB.prepare("DELETE FROM post_log WHERE created_at < ?").bind(now - POST_WINDOW_SECONDS)
    ];
    if (imageId) {
        writes.push(env.DB.prepare(
            "UPDATE planet_images SET planet_id = ? WHERE id = ? AND planet_id IS NULL"
        ).bind(result.id, imageId));
    }
    await env.DB.batch(writes);

    return json({ planet: result }, 201);
};

// -= My Likes =-
let listLikes = async (request, env) => {
    let user = await getUser(request, env);
    if (!user) return fail("Not signed in", 401);
    let { results } = await env.DB.prepare(
        "SELECT planet_id FROM likes WHERE user_id = ? ORDER BY created_at DESC"
    ).bind(user.id).all();
    return json({ ids: results.map(r => r.planet_id) });
};

// -= Like / Unlike =-
let setLike = async (request, env, id, liked) => {
    let user = await getUser(request, env);
    if (!user) return fail("Sign in to like planets", 401);

    let planet = await env.DB.prepare("SELECT id FROM planets WHERE id = ? AND hidden = 0").bind(id).first();
    if (!planet) return fail("Planet not found", 404);

    let change = liked
        ? env.DB.prepare("INSERT OR IGNORE INTO likes (user_id, planet_id) VALUES (?, ?)").bind(user.id, id)
        : env.DB.prepare("DELETE FROM likes WHERE user_id = ? AND planet_id = ?").bind(user.id, id);
    let [, count] = await env.DB.batch([
        change,
        env.DB.prepare("SELECT COUNT(*) AS likes FROM likes WHERE planet_id = ?").bind(id)
    ]);
    return json({ liked, likes: count.results[0].likes });
};


// --== Comments ==--
// -= List Comments =-
let listComments = async (env, planetId) => {
    let { results } = await env.DB.prepare(
        "SELECT id, name, body, created_at FROM comments WHERE planet_id = ? AND hidden = 0 ORDER BY id"
    ).bind(planetId).all();
    return json({ comments: results });
};

// -= Create Comment =-
let createComment = async (request, env, planetId) => {
    let user = await getUser(request, env);
    if (!user) return fail("Sign in to comment", 401);

    let body = await readBody(request);
    if (!body) return fail("Invalid request");

    let text = String(body.body ?? "").trim();
    if (!text) return fail("Write a comment first");
    if (text.length > COMMENT_MAX) return fail("Comments can be up to " + COMMENT_MAX + " characters");

    let planet = await env.DB.prepare("SELECT 1 FROM planets WHERE id = ? AND hidden = 0").bind(planetId).first();
    if (!planet) return fail("Planet not found", 404);

    if (!(await isAdminUser(env, user.id))) {
        let recent = await env.DB.prepare(
            "SELECT COUNT(*) AS count FROM comments WHERE user_id = ? AND created_at > datetime('now', ?)"
        ).bind(user.id, "-" + COMMENT_WINDOW_MINUTES + " minutes").first();
        if (recent.count >= COMMENT_LIMIT) return fail("Too many comments, try again in a few minutes", 429);
    }

    let account = await getAccount(env, user.id);
    let name = account?.name;
    if (!name) {
        name = String(body.name ?? "").trim();
        if (!name) return fail("Pick a poster name first");
        if (name.length > TEXT_FIELDS.poster) return fail("Poster name is too long");
        if (!(await claimName(env, user.id, name))) return fail("That poster name is already used, pick another", 409);
    }

    let comment = await env.DB.prepare(
        "INSERT INTO comments (planet_id, user_id, name, body) VALUES (?, ?, ?, ?) RETURNING id, name, body, created_at"
    ).bind(planetId, user.id, name, text).first();
    return json({ comment }, 201);
};

// -= Delete Comment =-
let deleteComment = async (request, env, id) => {
    let admin = await isAdmin(request, env);
    let user = admin ? null : await getUser(request, env);
    if (!admin && !user) return fail("Sign in to delete comments", 401);

    let comment = await env.DB.prepare("SELECT user_id FROM comments WHERE id = ? AND hidden = 0").bind(id).first();
    if (!comment) return fail("Comment not found", 404);
    if (!admin && comment.user_id !== user.id) return fail("Not allowed", 403);

    await env.DB.prepare("UPDATE comments SET hidden = 1 WHERE id = ?").bind(id).run();
    return json({ ok: true });
};


// --== Pictures ==--
// -= Upload Picture =-
// Stored unattached until a planet post or picture change claims it
let uploadImage = async (request, env) => {
    let user = await getUser(request, env);
    if (!user) return fail("Sign in to upload pictures", 401);

    let tooBig = () => fail("Pictures can be up to " + Math.round(IMAGE_MAX_BYTES / 1024) + " KB", 413);
    if (Number(request.headers.get("content-length") ?? 0) > IMAGE_MAX_BYTES) return tooBig();
    let bytes = await request.arrayBuffer();
    if (!bytes.byteLength) return fail("No picture was sent");
    if (bytes.byteLength > IMAGE_MAX_BYTES) return tooBig();

    let mime = sniffImage(new Uint8Array(bytes, 0, Math.min(16, bytes.byteLength)));
    if (!mime) return fail("Pictures must be JPEG, PNG, WebP or GIF", 415);

    if (!(await isAdminUser(env, user.id))) {
        let recent = await env.DB.prepare(
            "SELECT COUNT(*) AS count FROM planet_images WHERE user_id = ? AND created_at > datetime('now', ?)"
        ).bind(user.id, "-" + IMAGE_WINDOW_MINUTES + " minutes").first();
        if (recent.count >= IMAGE_LIMIT) return fail("Too many pictures, try again in an hour", 429);
    }

    let [, inserted] = await env.DB.batch([
        env.DB.prepare(
            "DELETE FROM planet_images WHERE planet_id IS NULL AND created_at < datetime('now', ?)"
        ).bind("-" + PENDING_IMAGE_HOURS + " hours"),
        env.DB.prepare(
            "INSERT INTO planet_images (user_id, mime, size, bytes) VALUES (?, ?, ?, ?) RETURNING id"
        ).bind(user.id, mime, bytes.byteLength, bytes)
    ]);
    let id = inserted.results[0].id;
    return json({ id, url: "/images/" + id }, 201);
};

// -= Change Planet Picture =-
let setPlanetImage = async (request, env, planetId) => {
    let user = await getUser(request, env);
    if (!user) return fail("Sign in to change pictures", 401);

    let body = await readBody(request);
    if (!body) return fail("Invalid request");
    let { image, error } = readImage(body.image);
    if (error) return fail(error);

    let planet = await env.DB.prepare("SELECT user_id FROM planets WHERE id = ? AND hidden = 0").bind(planetId).first();
    if (!planet) return fail("Planet not found", 404);
    if (!planet.user_id || planet.user_id !== user.id) return fail("Only the planet's poster can change its picture", 403);

    let imageId = storedImageId(image);
    if (imageId && !(await ownsPendingImage(env, user.id, imageId))) return fail("Upload the picture again");

    let writes = [env.DB.prepare("UPDATE planets SET image = ? WHERE id = ?").bind(image, planetId)];
    if (imageId) {
        writes.push(env.DB.prepare(
            "UPDATE planet_images SET planet_id = ? WHERE id = ? AND planet_id IS NULL"
        ).bind(planetId, imageId));
    }
    writes.push(env.DB.prepare("DELETE FROM planet_images WHERE planet_id = ? AND id != ?").bind(planetId, imageId ?? 0));
    await env.DB.batch(writes);

    return json({ image });
};

// -= Serve Picture =-
let serveImage = async (request, env, ctx, id) => {
    let cache = caches.default;
    if (request.method === "GET") {
        let cached = await cache.match(request);
        if (cached) return cached;
    }

    let row = await env.DB.prepare(
        "SELECT mime, bytes FROM planet_images WHERE id = ? AND planet_id IS NOT NULL"
    ).bind(id).first();
    if (!row) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });

    let response = new Response(new Uint8Array(row.bytes), {
        headers: {
            "content-type": row.mime,
            "cache-control": "public, max-age=31536000, immutable",
            "x-content-type-options": "nosniff"
        }
    });
    if (request.method === "GET") ctx.waitUntil(cache.put(request, response.clone()));
    return response;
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
        "og:image": new URL(planet.image, url.origin).href,
        "og:image:alt": planet.name + ", " + planetDescription(planet),
        "twitter:title": planet.name,
        "twitter:description": description,
        "twitter:image": new URL(planet.image, url.origin).href,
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
    let likeMatch = path.match(/^\/api\/planets\/(\d+)\/like$/);
    let commentsMatch = path.match(/^\/api\/planets\/(\d+)\/comments$/);
    let commentMatch = path.match(/^\/api\/comments\/(\d+)$/);
    let imageMatch = path.match(/^\/api\/planets\/(\d+)\/image$/);

    let adminResponse = await handleAdminApi(request, env, path);
    if (adminResponse) return adminResponse;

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
    if (path === "/api/likes" && method === "GET") return listLikes(request, env);
    if (likeMatch && method === "PUT") return setLike(request, env, Number(likeMatch[1]), true);
    if (likeMatch && method === "DELETE") return setLike(request, env, Number(likeMatch[1]), false);
    if (planetMatch && method === "GET") return getPlanet(env, Number(planetMatch[1]));
    if (commentsMatch && method === "GET") return listComments(env, Number(commentsMatch[1]));
    if (commentsMatch && method === "POST") return createComment(request, env, Number(commentsMatch[1]));
    if (commentMatch && method === "DELETE") return deleteComment(request, env, Number(commentMatch[1]));
    if (path === "/api/images" && method === "POST") return uploadImage(request, env);
    if (imageMatch && method === "PUT") return setPlanetImage(request, env, Number(imageMatch[1]));

    return fail("Not found", 404);
};

export default {
    async fetch(request, env, ctx) {
        let path = new URL(request.url).pathname;
        let shareMatch = path.match(/^\/planet\/(\d+)\/?$/);
        let imageMatch = path.match(/^\/images\/(\d+)$/);

        if (imageMatch && (request.method === "GET" || request.method === "HEAD")) {
            try {
                return await serveImage(request, env, ctx, Number(imageMatch[1]));
            } catch (e) {
                console.error(e);
                return new Response("Server error", { status: 500 });
            }
        }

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
