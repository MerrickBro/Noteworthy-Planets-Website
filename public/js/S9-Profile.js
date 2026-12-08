// --== Variables ==--
let profileReturn = "S2";
let profileName = null;
let profileRequest = 0;

const PROFILE_HASH = "#profile/";

const PROFILE_STATS = [
    ["planets", "Planets Posted"],
    ["rank", "Poster Rank"],
    ["likes", "Likes Received"],
    ["comments", "Comments Received"],
    ["galaxies", "Galaxies"],
    ["systems", "Star Systems"],
    ["top_galaxy", "Favorite Galaxy"],
    ["top_biome", "Favorite Biome"],
    ["top_race", "Most Met Race"],
    ["last_post", "Latest Post"]
];


// --== Helpers ==--
let formatDate = (value) => {
    if (!value) return "";
    let date = new Date(value.replace(" ", "T") + "Z");
    return isNaN(date) ? "" : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
};

let statValue = (key, stats) => {
    let value = stats[key];
    if (value === null || value === undefined || value === "") return null;
    if (key === "rank") return "#" + value;
    if (key === "last_post") return formatDate(value);
    return String(value);
};

let profileFromHash = () => {
    if (!location.hash.startsWith(PROFILE_HASH)) return null;
    try {
        return decodeURIComponent(location.hash.slice(PROFILE_HASH.length)) || null;
    } catch {
        return null;
    }
};

let setProfileHash = (name) => {
    let url = location.pathname + location.search + (name ? PROFILE_HASH + encodeURIComponent(name) : "");
    history.replaceState(null, "", url);
};


// --== Render ==--
// -= Stats =-
let renderProfileStats = (stats) => {
    let list = document.getElementById("S9-Stats");
    list.innerHTML = "";
    PROFILE_STATS.forEach(([key, label]) => {
        let value = statValue(key, stats);
        if (value === null) return;
        let tile = document.createElement("div");
        tile.className = "S9-Stat";
        tile.innerHTML = "<dt></dt><dd></dd>";
        tile.querySelector("dt").textContent = label;
        tile.querySelector("dd").textContent = value;
        list.appendChild(tile);
    });
};

// -= Planets =-
let renderProfilePlanets = (planets) => {
    let list = document.getElementById("S9-Planets");
    list.innerHTML = "";
    planets.forEach(planet => {
        let item = document.createElement("li");
        let button = document.createElement("button");
        button.className = "S9-Planet";
        button.innerHTML = `<img alt="" loading="lazy"><span class="S9-PlanetText"><b></b><span></span><span class="PlanetMuted"></span></span>`;
        let thumb = button.querySelector("img");
        thumb.onerror = () => thumb.style.visibility = "hidden";
        thumb.src = planet.image;
        button.querySelector("b").textContent = planet.name;
        button.querySelector(".S9-PlanetText > span").textContent = planetDescription(planet);
        button.querySelector(".PlanetMuted").textContent = planet.galaxy + " - " + formatDate(planet.created_at);
        button.addEventListener("click", () => {
            setProfileHash(null);
            openPlanet(planet.id);
        });
        item.appendChild(button);
        list.appendChild(item);
    });
};

// -= Profile =-
let renderProfile = ({ profile, planets }) => {
    profileName = profile.name;
    document.getElementById("S9-Name").textContent = profile.name;
    let joined = formatDate(profile.joined);
    document.getElementById("S9-Joined").textContent = profile.member
        ? "Member since " + joined
        : "Posting since " + joined;
    document.getElementById("S9-Status").textContent = planets.length ? "" : "No planets posted yet.";
    renderProfileStats(profile.stats);
    renderProfilePlanets(planets);
};

let clearProfile = (name, message) => {
    document.getElementById("S9-Name").textContent = name;
    document.getElementById("S9-Joined").textContent = "";
    document.getElementById("S9-Status").textContent = message;
    document.getElementById("S9-Stats").innerHTML = "";
    document.getElementById("S9-Planets").innerHTML = "";
};


// --== Loading ==--
let loadProfile = async (name) => {
    let request = ++profileRequest;
    clearProfile(name, "Loading profile...");
    try {
        let response = await fetch("api/profiles/" + encodeURIComponent(name));
        if (request !== profileRequest) return;
        if (response.status === 404) return clearProfile(name, "No explorer goes by that name.");
        if (!response.ok) throw new Error();
        renderProfile(await response.json());
    } catch {
        if (request === profileRequest) clearProfile(name, "Could not load this profile.");
    }
};

// -= Open =-
let openProfile = (name) => {
    if (!name) return;
    let current = document.querySelector(".active")?.id;
    if (current && current !== "S9") profileReturn = current;
    profileName = name;
    setProfileHash(name);
    loadProfile(name);
    switchScreen("S9");
};

function startScreen() {
    let name = profileFromHash();
    if (!name) return "S2";
    profileName = name;
    loadProfile(name);
    return "S9";
}


// --== Events ==--
document.getElementById("S9-Back").addEventListener("click", () => {
    setProfileHash(null);
    switchScreen(profileReturn);
});

document.getElementById("S9-Share").addEventListener("click", async (e) => {
    let button = e.currentTarget;
    try {
        await navigator.clipboard.writeText(location.origin + "/" + PROFILE_HASH + encodeURIComponent(profileName ?? ""));
        button.textContent = "Copied";
    } catch {
        button.textContent = "Failed";
    }
    pop(button);
    setTimeout(() => button.textContent = "Copy Link", 1500);
});

["S5-Poster", "S6-Poster"].forEach(id => {
    let link = document.getElementById(id);
    link.addEventListener("click", () => openProfile(link.textContent));
});

document.getElementById("S8-Profile").addEventListener("click", () => openProfile(Auth.name));

let updateProfileButton = () => {
    document.getElementById("S8-Profile").hidden = !(Auth.session && Auth.name);
};


// --== Init ==--
onAuthChange(updateProfileButton);
updateProfileButton();
