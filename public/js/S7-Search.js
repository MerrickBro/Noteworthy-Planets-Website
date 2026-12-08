// --== Variables ==--
let searchText = document.getElementById("S7-Text");
let searchSort = document.getElementById("S7-Sort");
let resultList = document.getElementById("S7-Results");
let moreButton = document.getElementById("S7-MoreButton");
let morePanel = document.getElementById("S7-More");
let clearButton = document.getElementById("S7-Clear");
let favButton = document.getElementById("S7-FavButton");
let favoritesOnly = false;

const SEARCH_FILTERS = [
    { id: "S7-Galaxy", fields: ["galaxy"], options: "galaxies", all: "All Galaxies" },
    { id: "S7-Biome", fields: ["biome_type"], options: "biomeTypes", all: "Any Biome" },
    { id: "S7-Resource", fields: ["resource1", "resource2", "resource3"], options: ["primaryResources", "resources"], all: "Any Resource" },
    { id: "S7-Poster", fields: ["poster"], options: null, all: "Any Poster" },
    { id: "S7-Type", fields: ["type"], options: "types", all: "Any Type" },
    { id: "S7-Race", fields: ["lifeform"], options: "lifeforms", all: "Any Race" },
    { id: "S7-Economy", fields: ["economy"], options: "economies", all: "Any Economy" },
    { id: "S7-Trade", fields: ["economy_type"], options: "economyTypes", all: "Any Trade" },
    { id: "S7-Sentinels", fields: ["sentinel"], options: "sentinels", all: "Any Sentinels" },
    { id: "S7-Hazard", fields: ["hazard"], options: "hazards", all: "Any Hazard" }
];

SEARCH_FILTERS.forEach(f => f.select = document.getElementById(f.id));


// --== Matching ==--
// -= Text =-
let matchesText = (planet) => {
    let text = searchText.value.trim().toLowerCase();
    if (!text) return true;

    let haystack = [planet.name, planet.star_system, planet.poster, planet.facts].join(" ").toLowerCase();
    if (haystack.includes(text)) return true;

    let compact = text.replace(/[\s:]/g, "");
    return compact.length >= 4 && /^[0-9a-f]+$/.test(compact) && planet.glyphs.toLowerCase().includes(compact);
};

// -= One Filter =-
let matchesFilter = (planet, filter) => {
    let value = filter.select.value;
    if (!value) return true;
    return filter.fields.some(field => String(planet[field]).toLowerCase() === value.toLowerCase());
};

// -= Everything Except One Filter =-
let matchesSearch = (planet, skip) => {
    if (!matchesText(planet)) return false;
    if (favoritesOnly && !isLiked(planet.id)) return false;
    return SEARCH_FILTERS.every(f => f === skip || matchesFilter(planet, f));
};


// --== Filter Options ==--
// -= Known Order =-
let filterOrder = (filter) => {
    if (!filter.options || !Data.options) return [];
    let keys = [].concat(filter.options);
    return [...new Set(keys.flatMap(key => Data.options[key] ?? []))];
};

// -= Values Used By Planets =-
let usedValues = (filter) => {
    let used = new Map();
    Data.planets.forEach(planet => {
        new Set(filter.fields.map(f => planet[f])).forEach(value => {
            if (value && value !== "Unknown") used.set(value, 0);
        });
    });

    let order = filterOrder(filter);
    let rank = (value) => order.includes(value) ? order.indexOf(value) : order.length;
    return [...used.keys()].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
};

// -= Fill One Dropdown =-
// Counts show how many planets you would get when picking that value
let fillFilter = (filter) => {
    let select = filter.select;
    let current = select.value;
    let pool = Data.planets.filter(p => matchesSearch(p, filter));
    let values = usedValues(filter);

    if (current && !values.some(v => v.toLowerCase() === current.toLowerCase())) values.unshift(current);

    select.innerHTML = "";
    select.add(new Option(filter.all, ""));
    values.forEach(value => {
        let count = pool.filter(p => filter.fields.some(f => String(p[f]).toLowerCase() === value.toLowerCase())).length;
        let option = new Option(value + " (" + count + ")", value);
        option.disabled = count === 0 && value !== current;
        select.add(option);
    });
    select.value = current;
    select.classList.toggle("S7-Set", Boolean(current));
};


// --== Rendering ==--
// -= Active Filter Chips =-
let renderChips = () => {
    let chips = document.getElementById("S7-Chips");
    chips.innerHTML = "";

    let active = SEARCH_FILTERS.filter(f => f.select.value);
    active.forEach(filter => {
        let item = document.createElement("li");
        let button = document.createElement("button");
        button.type = "button";
        button.className = "S7-Chip";
        button.textContent = filter.select.dataset.label + ": " + filter.select.value;
        button.title = "Remove this filter";
        button.addEventListener("click", () => {
            filter.select.value = "";
            renderResults();
        });
        item.appendChild(button);
        chips.appendChild(item);
    });

    clearButton.hidden = active.length === 0 && !searchText.value && !favoritesOnly;
};

// -= Result List =-
let renderResults = () => {
    SEARCH_FILTERS.forEach(fillFilter);

    let results = Data.planets.filter(p => matchesSearch(p));
    if (searchSort.value === "new") results.reverse();
    if (searchSort.value === "name") results.sort((a, b) => a.name.localeCompare(b.name));
    if (searchSort.value === "popular") results.sort((a, b) => (b.likes ?? 0) - (a.likes ?? 0) || b.id - a.id);

    renderChips();
    resultList.innerHTML = "";
    document.getElementById("S7-Count").textContent = !Data.loaded
        ? "Loading planets..."
        : results.length + (results.length === 1 ? " planet" : " planets");

    if (Data.loaded && results.length === 0) {
        let empty = document.createElement("li");
        empty.className = "S7-Empty";
        empty.textContent = favoritesOnly && Likes.ids.size === 0
            ? "No favorites yet. Star a planet in the viewer to save it here."
            : "No planets match. Try removing a filter.";
        resultList.appendChild(empty);
    }

    results.forEach(planet => {
        let item = document.createElement("li");
        let button = document.createElement("button");
        button.className = "S7-Result";
        button.innerHTML = `<img alt="" loading="lazy"><span class="S7-ResultText"><b></b><span></span><span class="PlanetMuted"></span></span><span class="S7-Likes"></span>`;
        let thumb = button.querySelector("img");
        thumb.decoding = "async";
        thumb.onerror = () => {
            if (thumb.dataset.full) return thumb.style.visibility = "hidden";
            thumb.dataset.full = "1";
            thumb.src = planet.image;
        };
        thumb.src = thumbImage(planet.image);
        button.querySelector("b").textContent = planet.name;
        button.querySelector(".S7-ResultText > span").textContent = planet.star_system + " - " + planet.galaxy;
        button.querySelector(".PlanetMuted").textContent = planetDescription(planet) + " - by " + planet.poster;
        let likes = button.querySelector(".S7-Likes");
        likes.textContent = planet.likes ?? 0;
        likes.classList.toggle("LikeOn", isLiked(planet.id));
        likes.title = (planet.likes ?? 0) + ((planet.likes ?? 0) === 1 ? " favorite" : " favorites");
        button.addEventListener("click", () => openPlanet(planet.id));
        item.appendChild(button);
        resultList.appendChild(item);
    });
};

// -= Leaderboard =-
let renderLeaderboard = () => {
    let list = document.getElementById("S7-Posters");
    list.innerHTML = "";
    Data.posters.slice(0, 25).forEach(p => {
        let item = document.createElement("li");
        let button = document.createElement("button");
        button.innerHTML = "<span></span><span></span>";
        button.children[0].textContent = p.name;
        button.children[1].textContent = p.count;
        button.title = "Show planets by " + p.name;
        button.addEventListener("click", () => searchPlanets({ poster: p.name }));
        item.appendChild(button);
        list.appendChild(item);
    });
};


// --== Public ==--
// -= Open Search With Filters =-
// Example: searchPlanets({ poster: "Merrick" }) or searchPlanets({ biome_type: "Lush", galaxy: "1 Euclid" })
let searchPlanets = (filters = {}) => {
    searchText.value = filters.text ?? "";
    SEARCH_FILTERS.forEach(f => f.select.value = "");
    setFavoritesOnly(false);

    Object.entries(filters).forEach(([field, value]) => {
        let filter = SEARCH_FILTERS.find(f => f.fields.includes(field));
        if (!filter) return;
        filter.select.value = value;
        if (!filter.select.value) {
            filter.select.add(new Option(value, value));
            filter.select.value = value;
        }
        if (morePanel.contains(filter.select)) setMoreOpen(true);
    });

    renderResults();
    switchScreen("S7");
};

// -= Favorites Toggle =-
let setFavoritesOnly = (on) => {
    favoritesOnly = on;
    favButton.setAttribute("aria-pressed", on);
    favButton.classList.toggle("S7-Set", on);
};

// -= More Filters Toggle =-
let setMoreOpen = (open) => {
    morePanel.hidden = !open;
    moreButton.setAttribute("aria-expanded", open);
    moreButton.textContent = open ? "Fewer filters" : "More filters";
};


// --== Events ==--
searchText.addEventListener("input", renderResults);
searchSort.addEventListener("input", renderResults);
SEARCH_FILTERS.forEach(f => f.select.addEventListener("input", renderResults));
moreButton.addEventListener("click", () => setMoreOpen(morePanel.hidden));
favButton.addEventListener("click", () => {
    setFavoritesOnly(!favoritesOnly);
    renderResults();
});
clearButton.addEventListener("click", () => {
    searchText.value = "";
    setFavoritesOnly(false);
    SEARCH_FILTERS.forEach(f => f.select.value = "");
    renderResults();
});


// --== Init ==--
loadOptions().then(renderResults);
onLikesChange(renderResults);
onDataChange(() => {
    renderResults();
    renderLeaderboard();
});
renderResults();
