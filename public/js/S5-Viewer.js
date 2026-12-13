// --== Variables ==--
let currentPlanet = 0;
let touchStartX = null;

const HAZARD_IMAGES = {
    Cold: "assets/Protection.Cold.png",
    Heat: "assets/Protection.Heat.png",
    Radiation: "assets/Protection.Radiation.png",
    Toxic: "assets/Protection.Toxic.png"
};

const NO_ICON = ["Unknown", "None", "Uncharted", "Abandoned", "Sentinels Unknown"];


// --== Helpers ==--
let setText = (id, text) => document.getElementById(id).textContent = text;

let fillGlyphs = (holder, glyphs) => {
    holder.innerHTML = "";
    [...glyphs].forEach(id => {
        let img = document.createElement("img");
        img.src = glyphImage(id);
        img.alt = id;
        holder.appendChild(img);
    });
};

// -= Wiki Icons =-
let iconPath = (folder, value) => "assets/" + folder + "/" + value.replace(/[^A-Za-z]/g, "") + ".webp";

let fillIcons = (id, folder, values) => {
    let holder = document.getElementById(id);
    holder.innerHTML = "";
    values.forEach(value => {
        let item = document.createElement("span");
        item.className = "S6-Item";
        if (!NO_ICON.includes(value)) {
            let img = document.createElement("img");
            img.className = "S6-Icon S6-Icon-" + folder;
            img.src = iconPath(folder, value);
            img.alt = "";
            img.addEventListener("error", () => img.remove());
            item.appendChild(img);
        }
        item.append(value);
        holder.appendChild(item);
    });
};

let isScreen = (id) => document.getElementById(id).classList.contains("active");


// --== Render ==--
let showPlanet = (index, direction = 0) => {
    let total = Data.planets.length;
    let empty = total === 0;

    document.getElementById("S5-Empty").hidden = !empty;
    ["S5-Header", "S5-Glyphs", "S5-Actions", "S5-Footer"].forEach(id => {
        document.getElementById(id).style.visibility = empty ? "hidden" : "";
    });
    if (empty) return;

    currentPlanet = (index + total) % total;
    let planet = Data.planets[currentPlanet];
    let description = planetDescription(planet);
    let counter = (currentPlanet + 1) + "/" + total;

    // -= Viewer =-
    document.getElementById("S5-Image").src = planet.image;
    setText("S5-Name", planet.name);
    setText("S5-System", planet.star_system === "Unknown" ? "Unknown System" : planet.star_system);
    setText("S5-Galaxy", planet.galaxy);
    setText("S5-Description", description);
    setText("S5-Poster", planet.poster);
    fillGlyphs(document.getElementById("S5-Glyphs"), planet.glyphs);

    // -= Info =-
    document.getElementById("S6-Backdrop").src = planet.image;
    document.getElementById("S6-Image").src = planet.image;
    document.getElementById("S6-Image").alt = "Screenshot of " + planet.name;
    let hazard = document.getElementById("S6-Hazard");
    hazard.hidden = !HAZARD_IMAGES[planet.hazard];
    hazard.src = HAZARD_IMAGES[planet.hazard] ?? "";
    hazard.alt = planet.hazard;
    setText("S6-Name", planet.name);
    setText("S6-System", planet.star_system === "Unknown" ? "Unknown System" : planet.star_system);
    setText("S6-Galaxy", planet.galaxy);
    fillIcons("S6-Sentinel", "sentinel", [planet.sentinel === "Unknown" ? "Sentinels Unknown" : planet.sentinel]);
    setText("S6-Description", description);
    fillIcons("S6-Resources", "resource", [planet.resource1, planet.resource2, planet.resource3].filter(Boolean));
    fillIcons("S6-BiomeType", "biome", [planet.biome_type]);
    setText("S6-Economy", [planet.economy_type, planet.economy].filter(v => v !== "Unknown" && v !== "None").join(", ") || planet.economy);
    fillIcons("S6-Race", "race", [planet.lifeform]);
    setText("S6-HazardName", planet.hazard);
    setText("S6-Poster", planet.poster);
    setText("S6-Code", formatGlyphs(planet.glyphs));
    setText("S6-Facts", planet.facts);
    document.getElementById("S6-Facts").hidden = !planet.facts;
    fillGlyphs(document.getElementById("S6-Glyphs"), planet.glyphs);

    document.querySelectorAll(".PlanetCounter").forEach(c => c.textContent = counter);
    updateLikeButtons(planet);
    updateImageButton(planet);
    if (isScreen("S6") && typeof loadComments === "function") loadComments(planet.id);
    preloadNeighbours();
    if (direction && total > 1) animatePlanetChange(direction);
};

// -= Preload Next / Prev =-
let preloadNeighbours = () => {
    let total = Data.planets.length;
    if (total < 2) return;
    [1, -1].forEach(step => {
        let img = new Image();
        img.decoding = "async";
        img.src = Data.planets[(currentPlanet + step + total) % total].image;
    });
};

// -= Open By Id =-
let openPlanet = (id) => {
    let index = Data.planets.findIndex(p => p.id === id);
    showPlanet(index === -1 ? 0 : index);
    switchScreen("S5");
};


// --== Events ==--
document.querySelectorAll(".PlanetPrev").forEach(b => b.addEventListener("click", () => showPlanet(currentPlanet - 1, -1)));
document.querySelectorAll(".PlanetNext").forEach(b => b.addEventListener("click", () => showPlanet(currentPlanet + 1, 1)));

document.addEventListener("keydown", (e) => {
    if (!isScreen("S5") && !isScreen("S6")) return;
    if (e.target.matches("input, textarea, select")) return;
    if (e.key === "ArrowLeft") showPlanet(currentPlanet - 1, -1);
    if (e.key === "ArrowRight") showPlanet(currentPlanet + 1, 1);
    if (e.key === "Home") switchScreen("S2");
});

["S5", "S6"].forEach(id => {
    let screen = document.getElementById(id);
    screen.addEventListener("touchstart", (e) => touchStartX = e.touches[0].clientX, { passive: true });
    screen.addEventListener("touchend", (e) => {
        if (touchStartX === null) return;
        let distance = e.changedTouches[0].clientX - touchStartX;
        touchStartX = null;
        if (Math.abs(distance) < 60) return;
        showPlanet(currentPlanet + (distance < 0 ? 1 : -1), distance < 0 ? 1 : -1);
    });
});

document.getElementById("S6-Copy").addEventListener("click", async (e) => {
    let button = e.currentTarget;
    try {
        await navigator.clipboard.writeText(document.getElementById("S6-Code").textContent);
        button.textContent = "Copied";
    } catch {
        button.textContent = "Failed";
    }
    pop(button);
    setTimeout(() => button.textContent = "Copy", 1500);
});

// -= Share Link =-
document.getElementById("S5-Share").addEventListener("click", async (e) => {
    let button = e.currentTarget;
    let planet = Data.planets[currentPlanet];
    if (!planet) return;
    let url = location.origin + "/planet/" + planet.id;

    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
        navigator.share({ title: planet.name, url }).catch(() => {});
        return;
    }

    try {
        await navigator.clipboard.writeText(url);
        button.dataset.note = "Link copied";
    } catch {
        button.dataset.note = "Copy failed";
    }
    pop(button);
    setTimeout(() => delete button.dataset.note, 1500);
});


// -= Change Picture =-
// Shown to the poster; the Worker checks the account owns the planet
let imageButton = document.getElementById("S6-ChangeImage");
let planetImageFile = document.getElementById("S6-ImageFile");

let updateImageButton = (planet) => {
    let name = Auth.name?.toLowerCase();
    imageButton.hidden = !planet || !name || planet.poster.toLowerCase() !== name;
};

imageButton.addEventListener("click", () => planetImageFile.click());

planetImageFile.addEventListener("change", async () => {
    let file = planetImageFile.files[0];
    let planet = Data.planets[currentPlanet];
    planetImageFile.value = "";
    if (!file || !planet) return;

    imageButton.disabled = true;
    imageButton.textContent = "Uploading picture...";
    try {
        let url = await uploadImage(await prepareImage(file));
        planet.image = await changePlanetImage(planet.id, url);
        if (Data.planets[currentPlanet] === planet) showPlanet(currentPlanet);
        imageButton.textContent = "Picture changed";
    } catch (err) {
        imageButton.textContent = err.message;
    }
    setTimeout(() => {
        imageButton.disabled = false;
        imageButton.textContent = "Change picture";
    }, 2500);
});

onAuthChange(() => updateImageButton(Data.planets[currentPlanet]));

// -= Broken Images =-
["S5-Image", "S6-Image", "S6-Backdrop"].forEach(id => {
    let img = document.getElementById(id);
    img.addEventListener("error", () => {
        if (!img.src.endsWith("assets/Background.jpg")) img.src = "assets/Background.jpg";
    });
});


// --== Init ==--
onDataChange(() => showPlanet(currentPlanet));
showPlanet(0);
