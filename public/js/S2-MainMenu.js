// --== Glyph Button ==--
let glyphButtonImage = document.getElementById("S2-GlyphButtonImage");

setInterval(() => {
    if (!document.getElementById("S2").classList.contains("active") || !canMove()) return;
    let glyph = Glyphs[Math.floor(Math.random() * Glyphs.length)];
    glyphButtonImage.src = glyph.image;
}, 400);


// --== Planet Fetcher ==--
let menuRefreshStatus = document.getElementById("S2-RefreshStatus");
document.getElementById("S2-RefreshButton").addEventListener("click", () => refreshWithFeedback(menuRefreshStatus, ""));


// --== Planet Of The Week ==--
let featuredButton = document.getElementById("S2-Featured");
let featuredImage = document.getElementById("S2-FeaturedImage");
let featuredId = null;

featuredImage.addEventListener("error", () => featuredImage.src = "assets/Logo.png");

// -= Load Featured =-
let loadFeatured = async () => {
    try {
        let response = await fetch("api/featured");
        if (!response.ok) throw new Error();
        let { planet } = await response.json();
        if (!planet) return featuredButton.hidden = true;

        featuredId = planet.id;
        featuredImage.src = planet.image;
        document.getElementById("S2-FeaturedName").textContent = planet.name;
        document.getElementById("S2-FeaturedInfo").textContent = planetDescription(planet) + " · " + planet.galaxy + " · by " + planet.poster;
        featuredButton.setAttribute("aria-label", "Planet of the Week: " + planet.name);
        featuredButton.hidden = false;
    } catch {
        featuredButton.hidden = true;
    }
};

featuredButton.addEventListener("click", () => {
    if (featuredId !== null) openPlanet(featuredId);
});

onDataChange(loadFeatured);
