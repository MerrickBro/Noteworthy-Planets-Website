import { json, fail, getUser } from "./worker.js";

// --== Variables ==--
export const REPORT_REASONS = ["Wrong info", "Broken image", "Inappropriate", "Spam", "Duplicate", "Other"];

const DETAILS_MAX = 500;
const LIST_LIMIT = 200;


// --== Helpers ==--
// -= Admin Check =-
export let isAdminUser = async (env, userId) => {
    try {
        return Boolean(await env.DB.prepare("SELECT 1 FROM admins WHERE user_id = ?").bind(userId).first());
    } catch {
        return false;
    }
};

export let getAdmin = async (request, env) => {
    let user = await getUser(request, env);
    return user && (await isAdminUser(env, user.id)) ? user : null;
};

export let isAdmin = async (request, env) => Boolean(await getAdmin(request, env));

let readBody = async (request) => {
    try {
        return await request.json();
    } catch {
        return {};
    }
};

let hasTable = async (env, name) => {
    let row = await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").bind(name).first();
    return Boolean(row);
};


// --== Reports ==--
// -= Create Report =-
let createReport = async (request, env, planetId) => {
    let user = await getUser(request, env);
    if (!user) return fail("Sign in to report planets", 401);

    let body = await readBody(request);
    let reason = String(body.reason ?? "");
    let details = String(body.details ?? "").trim();
    if (!REPORT_REASONS.includes(reason)) return fail("Pick a reason");
    if (details.length > DETAILS_MAX) return fail("Details are too long");

    let planet = await env.DB.prepare("SELECT 1 FROM planets WHERE id = ? AND hidden = 0").bind(planetId).first();
    if (!planet) return fail("Planet not found", 404);

    await env.DB.prepare(
        `INSERT INTO reports (planet_id, user_id, reason, details) VALUES (?, ?, ?, ?)
         ON CONFLICT (planet_id, user_id) DO UPDATE SET reason = excluded.reason, details = excluded.details,
         status = 'open', created_at = datetime('now'), closed_at = NULL`
    ).bind(planetId, user.id, reason, details).run();

    return json({ ok: true }, 201);
};

// -= List Reports =-
let listReports = async (env, status) => {
    let { results } = await env.DB.prepare(
        `SELECT r.id, r.planet_id, r.reason, r.details, r.status, r.created_at, r.closed_at,
                p.name AS planet_name, p.image AS planet_image, p.poster AS planet_poster, p.hidden AS planet_hidden,
                COALESCE(a.name, 'Unknown') AS reporter
         FROM reports r
         LEFT JOIN planets p ON p.id = r.planet_id
         LEFT JOIN accounts a ON a.user_id = r.user_id
         WHERE r.status ${status === "open" ? "= 'open'" : "!= 'open'"}
         ORDER BY r.created_at DESC LIMIT ?`
    ).bind(LIST_LIMIT).all();
    return json({ reports: results });
};

// -= Close Report =-
let closeReport = async (request, env, id) => {
    let body = await readBody(request);
    let status = body.action === "reopen" ? "open" : "dismissed";
    let result = await env.DB.prepare(
        "UPDATE reports SET status = ?, closed_at = CASE WHEN ? = 'open' THEN NULL ELSE datetime('now') END WHERE id = ?"
    ).bind(status, status, id).run();
    return result.meta.changes ? json({ ok: true }) : fail("Report not found", 404);
};


// --== Planets ==--
// -= List All Planets =-
let listAllPlanets = async (env) => {
    let { results } = await env.DB.prepare(
        `SELECT p.id, p.name, p.poster, p.image, p.galaxy, p.created_at, p.hidden,
                (SELECT COUNT(*) FROM reports r WHERE r.planet_id = p.id AND r.status = 'open') AS open_reports
         FROM planets p ORDER BY p.id DESC`
    ).all();
    return json({ planets: results });
};

// -= Hide Or Restore Planet =-
let setPlanetHidden = async (request, env, id) => {
    let body = await readBody(request);
    let hide = body.action !== "restore";
    let result = await env.DB.prepare("UPDATE planets SET hidden = ? WHERE id = ?").bind(hide ? 1 : 0, id).run();
    if (!result.meta.changes) return fail("Planet not found", 404);
    if (hide) {
        await env.DB.prepare(
            "UPDATE reports SET status = 'removed', closed_at = datetime('now') WHERE planet_id = ? AND status = 'open'"
        ).bind(id).run();
    }
    return json({ ok: true });
};


// --== Comments ==--
// -= List Comments =-
let listComments = async (env) => {
    if (!(await hasTable(env, "comments"))) return json({ comments: null });
    let { results } = await env.DB.prepare(
        `SELECT c.id, c.planet_id, c.name, c.body, c.hidden, c.created_at, p.name AS planet_name
         FROM comments c LEFT JOIN planets p ON p.id = c.planet_id
         ORDER BY c.id DESC LIMIT ?`
    ).bind(LIST_LIMIT).all();
    return json({ comments: results });
};

// -= Hide Or Restore Comment =-
let setCommentHidden = async (request, env, id) => {
    if (!(await hasTable(env, "comments"))) return fail("Comments are not set up yet", 404);
    let body = await readBody(request);
    let hide = body.action !== "restore";
    let result = await env.DB.prepare("UPDATE comments SET hidden = ? WHERE id = ?").bind(hide ? 1 : 0, id).run();
    return result.meta.changes ? json({ ok: true }) : fail("Comment not found", 404);
};


// --== Claim ==--
// Links the signed-in account as admin when the ADMIN_KEY secret matches
let claimAdmin = async (request, env) => {
    let user = await getUser(request, env);
    if (!user) return fail("Sign in first", 401);
    let body = await readBody(request);
    if (!env.ADMIN_KEY || String(body.key ?? "") !== env.ADMIN_KEY) return fail("Wrong admin key", 403);
    await env.DB.prepare("INSERT OR IGNORE INTO admins (user_id) VALUES (?)").bind(user.id).run();
    return json({ ok: true });
};


// --== Router ==--
export let handleAdminApi = async (request, env, path) => {
    let method = request.method;

    let reportMatch = path.match(/^\/api\/planets\/(\d+)\/report$/);
    if (reportMatch && method === "POST") return createReport(request, env, Number(reportMatch[1]));
    if (path === "/api/admin/claim" && method === "POST") return claimAdmin(request, env);

    if (!path.startsWith("/api/admin/")) return null;
    if (!(await isAdmin(request, env))) return fail("Not allowed", 403);

    let id = Number(path.match(/\/(\d+)$/)?.[1]);

    if (path === "/api/admin/reports" && method === "GET") return listReports(env, new URL(request.url).searchParams.get("status") ?? "open");
    if (path === "/api/admin/planets" && method === "GET") return listAllPlanets(env);
    if (path === "/api/admin/comments" && method === "GET") return listComments(env);
    if (/^\/api\/admin\/reports\/\d+$/.test(path) && method === "POST") return closeReport(request, env, id);
    if (/^\/api\/admin\/planets\/\d+$/.test(path) && method === "POST") return setPlanetHidden(request, env, id);
    if (/^\/api\/admin\/comments\/\d+$/.test(path) && method === "POST") return setCommentHidden(request, env, id);

    return fail("Not found", 404);
};
