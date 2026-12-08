// --== Variables ==--
let signInForm = document.getElementById("A-SignIn");
let claimForm = document.getElementById("A-Claim");
let panel = document.getElementById("A-Panel");
let list = document.getElementById("A-List");
let panelStatus = document.getElementById("A-PanelStatus");
let searchBox = document.getElementById("A-Search");
let showClosed = document.getElementById("A-ShowClosed");

let currentTab = "reports";
let rows = [];
let featuredId = null;


// --== Helpers ==--
// -= Element Builder =-
let el = (tag, props = {}, ...children) => {
    let node = document.createElement(tag);
    Object.entries(props).forEach(([key, value]) => {
        if (key === "class") node.className = value;
        else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
        else node[key] = value;
    });
    node.append(...children.filter(c => c !== null && c !== undefined && c !== false));
    return node;
};

// -= API Call =-
let adminCall = async (path, body, method) => {
    let token = await getAccessToken();
    if (!token) throw new Error("Signed out");
    let response = await fetch(path.startsWith("/") ? "api" + path : "api/admin/" + path, {
        method: method ?? (body ? "POST" : "GET"),
        headers: { "content-type": "application/json", authorization: "Bearer " + token },
        body: body ? JSON.stringify(body) : undefined
    });
    let result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error ?? "Request failed");
    return result;
};

let formatDate = (text) => text ? new Date(text.replace(" ", "T") + "Z").toLocaleString() : "";

let setStatus = (form, text) => form.querySelector(".A-Status").textContent = text;


// --== Views ==--
// -= Which Card =-
let render = () => {
    let signedIn = Boolean(Auth.session);
    if (signedIn && !Auth.loaded) return;
    signInForm.hidden = signedIn;
    claimForm.hidden = !signedIn || Auth.admin;
    panel.hidden = !signedIn || !Auth.admin;
    document.getElementById("A-Account").textContent = signedIn ? (Auth.name ?? Auth.email) : "";
    if (signedIn && Auth.admin) loadTab(currentTab);
};

// -= Load Tab =-
let loadTab = async (tab) => {
    currentTab = tab;
    document.querySelectorAll(".A-Tab[data-tab]").forEach(t => t.setAttribute("aria-selected", t.dataset.tab === tab));
    document.getElementById("A-ReportFilter").hidden = tab !== "reports";
    panelStatus.textContent = "Loading...";
    list.innerHTML = "";
    try {
        if (tab === "reports") rows = (await adminCall("reports?status=" + (showClosed.checked ? "closed" : "open"))).reports;
        if (tab === "planets") {
            let [list, featured] = await Promise.all([adminCall("planets"), adminCall("/featured")]);
            rows = list.planets;
            featuredId = featured.planet?.id ?? null;
        }
        if (tab === "comments") rows = (await adminCall("comments")).comments;
        panelStatus.textContent = "";
        drawList();
    } catch (e) {
        panelStatus.textContent = e.message;
    }
    if (tab !== "reports") refreshReportCount();
};

// -= Draw Rows =-
let drawList = () => {
    list.innerHTML = "";
    if (rows === null) {
        panelStatus.textContent = "Comments aren't set up on the site yet.";
        return;
    }
    if (currentTab === "reports" && !showClosed.checked) document.getElementById("A-ReportCount").textContent = rows.length || "";

    let filter = searchBox.value.trim().toLowerCase();
    let shown = rows.filter(row => !filter || JSON.stringify(row).toLowerCase().includes(filter));
    if (!shown.length) panelStatus.textContent = rows.length ? "Nothing matches the filter." : "Nothing here.";

    let draw = { reports: reportRow, planets: planetRow, comments: commentRow }[currentTab];
    shown.forEach(row => list.appendChild(draw(row)));
};

let refreshReportCount = async () => {
    try {
        let { reports } = await adminCall("reports?status=open");
        document.getElementById("A-ReportCount").textContent = reports.length || "";
    } catch {}
};


// --== Rows ==--
// -= Action Button =-
let actionButton = (label, path, body, confirmText, danger = false, method) => el("button", {
    class: "PlanetButton" + (danger ? " A-Danger" : ""),
    textContent: label,
    onclick: async (e) => {
        if (confirmText && !confirm(confirmText)) return;
        e.currentTarget.disabled = true;
        try {
            await adminCall(path, body, method);
            loadTab(currentTab);
        } catch (err) {
            panelStatus.textContent = err.message;
            e.currentTarget.disabled = false;
        }
    }
});

let thumb = (src) => el("a", { href: src || "#", target: "_blank", rel: "noopener noreferrer", class: "A-ThumbLink" },
    el("img", { class: "A-Thumb", src: src || "assets/Background.jpg", alt: "Planet image", loading: "lazy", onerror: (e) => e.target.src = "assets/Background.jpg" })
);

let planetLink = (id, name) => el("b", { textContent: name ?? "Planet #" + id });

// -= Report =-
let reportRow = (r) => el("li", { class: "A-Item" },
    thumb(r.planet_image),
    el("div", { class: "A-Info" },
        el("p", { class: "A-Title" }, planetLink(r.planet_id, r.planet_name), " by " + (r.planet_poster ?? "Unknown"), r.planet_hidden ? el("span", { class: "A-Tag", textContent: "Hidden" }) : null),
        el("p", {}, el("b", { textContent: r.reason }), " reported by " + r.reporter + ", " + formatDate(r.created_at)),
        r.details ? el("p", { class: "A-Quote", textContent: r.details }) : null,
        r.status !== "open" ? el("p", { class: "A-Muted", textContent: "Closed as " + r.status + ", " + formatDate(r.closed_at) }) : null
    ),
    el("div", { class: "A-Actions" },
        r.status === "open" ? actionButton("Dismiss", "reports/" + r.id, { action: "dismiss" }) : actionButton("Reopen", "reports/" + r.id, { action: "reopen" }),
        r.status === "open" && !r.planet_hidden ? actionButton("Delete Planet", "planets/" + r.planet_id, { action: "hide" }, "Delete \"" + r.planet_name + "\"? It will be hidden from the site.", true) : null
    )
);

// -= Planet =-
let planetRow = (p) => el("li", { class: "A-Item" + (p.hidden ? " A-Hidden" : "") },
    thumb(p.image),
    el("div", { class: "A-Info" },
        el("p", { class: "A-Title" }, planetLink(p.id, p.name), " by " + p.poster,
            p.hidden ? el("span", { class: "A-Tag", textContent: "Deleted" }) : null,
            p.id === featuredId ? el("span", { class: "A-Tag A-TagGood", textContent: "Planet of the week" }) : null),
        el("p", { class: "A-Muted", textContent: "#" + p.id + ", " + p.galaxy + ", " + formatDate(p.created_at) + (p.open_reports ? ", " + p.open_reports + " open report" + (p.open_reports > 1 ? "s" : "") : "") })
    ),
    el("div", { class: "A-Actions" },
        !p.hidden && p.id !== featuredId ? actionButton("Feature", "/featured", { planet_id: p.id }, "Make \"" + p.name + "\" the planet of the week?", false, "PUT") : null,
        p.hidden
            ? actionButton("Restore", "planets/" + p.id, { action: "restore" })
            : actionButton("Delete", "planets/" + p.id, { action: "hide" }, "Delete \"" + p.name + "\"? It will be hidden from the site.", true)
    )
);

// -= Comment =-
let commentRow = (c) => el("li", { class: "A-Item" + (c.hidden ? " A-Hidden" : "") },
    el("div", { class: "A-Info" },
        el("p", { class: "A-Title" }, c.name + " on ", planetLink(c.planet_id, c.planet_name), c.hidden ? el("span", { class: "A-Tag", textContent: "Deleted" }) : null),
        el("p", { class: "A-Quote", textContent: c.body }),
        el("p", { class: "A-Muted", textContent: formatDate(c.created_at) })
    ),
    el("div", { class: "A-Actions" },
        c.hidden
            ? actionButton("Restore", "comments/" + c.id, { action: "restore" })
            : actionButton("Delete", "comments/" + c.id, { action: "hide" }, "Delete this comment?", true)
    )
);


// --== Events ==--
signInForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    setStatus(signInForm, "Signing in...");
    try {
        await signIn(signInForm.email.value.trim(), signInForm.password.value);
        setStatus(signInForm, "");
    } catch (err) {
        setStatus(signInForm, err.message);
    }
});

claimForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    setStatus(claimForm, "Checking...");
    try {
        await adminCall("claim", { key: claimForm.key.value });
        claimForm.reset();
        setStatus(claimForm, "");
        await loadAccount();
    } catch (err) {
        setStatus(claimForm, err.message);
    }
});

document.querySelectorAll(".A-SignOut").forEach(b => b.addEventListener("click", signOut));
document.querySelectorAll(".A-Tab[data-tab]").forEach(t => t.addEventListener("click", () => loadTab(t.dataset.tab)));
showClosed.addEventListener("change", () => loadTab("reports"));
searchBox.addEventListener("input", drawList);


// --== Init ==--
onAuthChange(render);
render();
