// --== Variables ==--
let Data = {
    options: null,
    planets: [],
    posters: [],
    loaded: false
};

let dataListeners = [];


// --== Loading ==--
// -= Options =-
let loadOptions = async () => {
    if (Data.options) return Data.options;
    let response = await fetch("data/options.json");
    Data.options = await response.json();
    return Data.options;
};

// -= Planets & Posters =-
let loadPlanets = async () => {
    let before = Data.planets.length;
    let [planetRes, posterRes] = await Promise.all([fetch("api/planets"), fetch("api/posters")]);
    if (!planetRes.ok || !posterRes.ok) throw new Error("Could not reach the planet database");

    Data.planets = (await planetRes.json()).planets;
    Data.posters = (await posterRes.json()).posters;
    let added = Data.loaded ? Data.planets.length - before : 0;
    Data.loaded = true;

    dataListeners.forEach(fn => fn());
    return { added, total: Data.planets.length };
};

let onDataChange = (fn) => dataListeners.push(fn);

// -= Post =-
let postPlanet = async (planet) => {
    let token = await getAccessToken();
    if (!token) throw new Error("Sign in to post planets");
    let response = await fetch("api/planets", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + token },
        body: JSON.stringify(planet)
    });
    let result = await response.json().catch(() => ({ error: "Server error" }));
    if (!response.ok) throw new Error(result.error ?? "Upload failed");
    return result.planet;
};


// --== Pictures ==--
const IMAGE_MAX_SIDE = 1600;
const IMAGE_MAX_BYTES = 500 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

// -= Shrink =-
// Redraws the picture at up to 1600px and lowers quality until it fits under 500 KB
let loadImageFile = (file) => new Promise((resolve, reject) => {
    let img = new Image();
    let url = URL.createObjectURL(file);
    img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
    };
    img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("That file could not be read as a picture"));
    };
    img.src = url;
});

let canvasBlob = (canvas, type, quality) => new Promise(resolve => canvas.toBlob(resolve, type, quality));

let prepareImage = async (file) => {
    if (!IMAGE_TYPES.includes(file.type)) throw new Error("Pick a JPEG, PNG, WebP or GIF picture");
    if (file.type === "image/gif" && file.size <= IMAGE_MAX_BYTES) return file;

    let img = await loadImageFile(file);
    let scale = Math.min(1, IMAGE_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight, 1));
    let canvas = document.createElement("canvas");
    for (let attempt = 0; attempt < 5; attempt++) {
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        let context = canvas.getContext("2d");
        context.fillStyle = "#000";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(img, 0, 0, canvas.width, canvas.height);
        for (let quality of [0.85, 0.72, 0.6]) {
            let blob = await canvasBlob(canvas, "image/webp", quality);
            if (blob?.type !== "image/webp") blob = await canvasBlob(canvas, "image/jpeg", quality);
            if (blob && blob.size <= IMAGE_MAX_BYTES) return blob;
        }
        scale *= 0.75;
    }
    throw new Error("That picture is too big, try a smaller one");
};

// -= Upload =-
let uploadImage = async (blob) => {
    let token = await getAccessToken();
    if (!token) throw new Error("Sign in to upload pictures");
    let response = await fetch("api/images", {
        method: "POST",
        headers: { "content-type": blob.type || "application/octet-stream", authorization: "Bearer " + token },
        body: blob
    });
    let result = await response.json().catch(() => ({ error: "Server error" }));
    if (!response.ok) throw new Error(result.error ?? "Picture upload failed");
    return result.url;
};

// -= Change Planet Picture =-
let changePlanetImage = async (id, image) => {
    let token = await getAccessToken();
    if (!token) throw new Error("Sign in to change pictures");
    let response = await fetch("api/planets/" + id + "/image", {
        method: "PUT",
        headers: { "content-type": "application/json", authorization: "Bearer " + token },
        body: JSON.stringify({ image })
    });
    let result = await response.json().catch(() => ({ error: "Server error" }));
    if (!response.ok) throw new Error(result.error ?? "Could not change the picture");
    return result.image;
};


// --== Refresh Feedback ==--
// Shows "2 New Planets" then "19 Total Planets" like the old Data Fetcher
let refreshWithFeedback = async (label, resetText) => {
    label.textContent = "Fetching...";
    try {
        let { added, total } = await loadPlanets();
        label.textContent = added + (added === 1 ? " New Planet" : " New Planets");
        setTimeout(() => label.textContent = total + " Total Planets", 1500);
    } catch (e) {
        label.textContent = "Offline";
    }
    setTimeout(() => label.textContent = resetText, 3000);
};


// --== Helpers ==--
let glyphImage = (id) => "assets/PORTALSYMBOL." + id + ".png";

// -= Imgur Thumbnail =-
let thumbImage = (url) => {
    let match = /^(https:\/\/i\.imgur\.com\/[A-Za-z0-9]{5,7})\.(jpe?g|png|webp)$/i.exec(url ?? "");
    return match ? match[1] + "m." + match[2] : url;
};

let formatGlyphs = (glyphs) => glyphs.match(/.{1,4}/g)?.join(":") ?? "";

let planetDescription = (planet) => {
    if (planet.biome === "Of Light") return planet.type + " Of Light";
    let standalone = ["Anomaly", "Globe", "Detected", "Detonation", "Catastrophe", "Dreadworld", "Bead", "Morass"];
    if (standalone.some(word => planet.biome.includes(word))) return planet.biome;
    return planet.biome + " " + planet.type;
};


// --== Init ==--
loadOptions();
Data.ready = loadPlanets().catch(e => console.log(e.message));
