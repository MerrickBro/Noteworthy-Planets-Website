// --== Variables ==--
let reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let screenTimeline = null;

const SCREEN_PARTS = {
    S2: "#S2-Top, #S2-Featured, #S2-Bottom > *",
    S5: "#S5-Header, #S5-Glyphs, #S5-Actions, #S5-Footer",
    S6: "#S6-Header, #S6-ImageFrame, .S6-Row, #S6-Facts, #S6-Main > .PlanetNav",
    S7: "#S7-Main > .ScreenTitle, #S7-Filters, #S7-Active, #S7-Results > li:nth-child(-n+10), #S7-Leaderboard"
};

const PLANET_PARTS = {
    S5: "#S5-Header, #S5-Glyphs, #S5-Footer",
    S6: "#S6-Header, #S6-ImageFrame, #S6-Details, #S6-Facts"
};

let canMove = () => !!window.gsap && !reducedMotion.matches;

if (window.gsap) gsap.defaults({ ease: "power2.out", duration: 0.4 });


// --== Helpers ==--
// -= Visible Parts =-
let screenParts = (screen) => {
    let selector = SCREEN_PARTS[screen.id];
    let parts = selector
        ? screen.querySelectorAll(selector)
        : screen.querySelectorAll(":scope > *:not(.BackButton), :scope > .ScreenPanel > *");
    return [...parts].filter(el => !el.hidden && el.offsetParent !== null);
};

// -= Settle In =-
let settleIn = (targets, stagger = 0.04) => gsap.fromTo(targets,
    { autoAlpha: 0, y: 10 },
    { autoAlpha: 1, y: 0, duration: 0.45, stagger, clearProps: "opacity,visibility,transform" }
);


// --== Screen Transitions ==--
// -= Crossfade =-
let fadeScreens = (current, next) => {
    let tl = gsap.timeline();
    if (current) tl.to(current, { autoAlpha: 0, duration: 0.18, ease: "power1.in" });
    tl.call(() => {
        swapScreen(next.id);
        if (current) gsap.set(current, { clearProps: "opacity,visibility" });
    });
    tl.fromTo(next, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, clearProps: "opacity,visibility" });
    tl.add(() => { if (screenParts(next).length) settleIn(screenParts(next)); }, "<");
    return tl;
};

// -= Planet Entry =-
let enterPlanet = (current, next) => {
    let veil = document.getElementById("Warp");
    let glyph = veil.querySelector("img");
    let image = document.getElementById("S5-Image");
    glyph.src = Glyphs[Math.floor(Math.random() * Glyphs.length)].image;

    let tl = gsap.timeline();
    tl.set(veil, { display: "grid", autoAlpha: 0 });
    tl.to(veil, { autoAlpha: 1, duration: 0.35, ease: "power1.inOut" });
    tl.fromTo(glyph, { autoAlpha: 0, scale: 0.94 }, { autoAlpha: 0.8, scale: 1, duration: 0.4 }, "<0.1");
    tl.call(() => {
        swapScreen(next.id);
        if (current) gsap.set(current, { clearProps: "opacity,visibility" });
    });
    tl.fromTo(image, { scale: 1.04 }, { scale: 1, duration: 1.4, ease: "power1.out", clearProps: "transform" }, "+=0.1");
    tl.to(glyph, { autoAlpha: 0, duration: 0.3, ease: "power1.in" }, "<");
    tl.to(veil, { autoAlpha: 0, duration: 0.5, ease: "power1.inOut", onComplete: () => gsap.set(veil, { clearProps: "all" }) }, "<0.1");
    tl.add(() => settleIn(screenParts(next), 0.06), "<0.15");
    return tl;
};

// -= Run =-
let animateScreen = (id) => {
    let current = document.querySelector(".active");
    let next = document.getElementById(id);

    screenTimeline?.progress(1, false).kill();
    screenTimeline = id === "S5" && current?.id !== "S6"
        ? enterPlanet(current, next)
        : fadeScreens(current, next);
};


// --== Planet Change ==--
let animatePlanetChange = (direction) => {
    if (!canMove()) return;
    let screen = document.querySelector("#S5.active, #S6.active");
    if (!screen) return;

    let parts = screen.querySelectorAll(PLANET_PARTS[screen.id]);
    gsap.killTweensOf(parts);
    gsap.fromTo(parts,
        { autoAlpha: 0, x: 16 * direction },
        { autoAlpha: 1, x: 0, duration: 0.35, stagger: 0.03, clearProps: "opacity,visibility,transform" }
    );

    let backdrop = screen.querySelector(".PlanetBackdrop");
    gsap.fromTo(backdrop, { autoAlpha: 0.5 }, { autoAlpha: 1, duration: 0.6, ease: "power1.out", clearProps: "opacity,visibility" });
};


// --== Small Touches ==--
// -= Pulse =-
let pulse = (target, low = 0.3, duration = 1) => {
    if (!canMove()) return null;
    return gsap.to(target, { opacity: low, duration, ease: "sine.inOut", repeat: -1, yoyo: true });
};

// -= Pop =-
let pop = (target) => {
    if (!canMove()) return;
    gsap.fromTo(target, { scale: 0.92 }, { scale: 1, duration: 0.35, ease: "back.out(2)", clearProps: "transform" });
};

// -= Land =-
let land = (targets) => {
    if (!canMove()) return;
    gsap.fromTo(targets,
        { scale: 0.85, autoAlpha: 0.4 },
        { scale: 1, autoAlpha: 1, duration: 0.4, stagger: 0.03, ease: "back.out(1.6)", clearProps: "opacity,visibility,transform" }
    );
};
