// --== Variables ==--
let Glyphs = [
    { image: "assets/PORTALSYMBOL.0.png", id: "0" },
    { image: "assets/PORTALSYMBOL.1.png", id: "1" },
    { image: "assets/PORTALSYMBOL.2.png", id: "2" },
    { image: "assets/PORTALSYMBOL.3.png", id: "3" },
    { image: "assets/PORTALSYMBOL.4.png", id: "4" },
    { image: "assets/PORTALSYMBOL.5.png", id: "5" },
    { image: "assets/PORTALSYMBOL.6.png", id: "6" },
    { image: "assets/PORTALSYMBOL.7.png", id: "7" },
    { image: "assets/PORTALSYMBOL.8.png", id: "8" },
    { image: "assets/PORTALSYMBOL.9.png", id: "9" },
    { image: "assets/PORTALSYMBOL.A.png", id: "A" },
    { image: "assets/PORTALSYMBOL.B.png", id: "B" },
    { image: "assets/PORTALSYMBOL.C.png", id: "C" },
    { image: "assets/PORTALSYMBOL.D.png", id: "D" },
    { image: "assets/PORTALSYMBOL.E.png", id: "E" },
    { image: "assets/PORTALSYMBOL.F.png", id: "F" }
];

let SharedPlanetId = Number(location.pathname.match(/^\/planet\/(\d+)/)?.[1]) || null;


// --== Screen Switch ==--
// -= Swap Classes =-
function swapScreen(id) {
    document.querySelectorAll(".screen, .active").forEach(s => {
        s.classList.remove("active");
        s.classList.add("inactive");
    });

    const screen = document.getElementById(id);
    if (!screen) return;

    screen.classList.remove("inactive");
    screen.classList.add("active");
}

// -= Move Focus =-
let focusScreen = (screen) => {
    let target = screen.querySelector("h1, h2, [role=heading]") ?? screen;
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
};

// -= Switch With Transition =-
function switchScreen(id) {
    let current = document.querySelector(".active");
    if (!document.getElementById(id) || current?.id === id) return;
    if (!canMove()) {
        swapScreen(id);
        return focusScreen(document.getElementById(id));
    }
    animateScreen(id);
    screenTimeline?.eventCallback("onComplete", () => focusScreen(document.getElementById(id)));
}

const tracks = [
    { file: "music/Adrift - 65daysofstatic.m4a", title: "Adrift", artist: "65daysofstatic" },
    { file: "music/Airy-O - Paul Weir.m4a", title: "Airy-O", artist: "Paul Weir" },
    { file: "music/Epoch of Reionisation - Paul Weir.m4a", title: "Epoch of Reionisation", artist: "Paul Weir" },
    { file: "music/Expeditions - Paul Weir.m4a", title: "Expeditions", artist: "Paul Weir" },
    { file: "music/Glimmer Nebula - 65daysofstatic.m4a", title: "Glimmer Nebula", artist: "65daysofstatic" },
    { file: "music/Nexus - Paul Weir.m4a", title: "Nexus", artist: "Paul Weir" },
    { file: "music/One Single Star - Paul Weir.m4a", title: "One Single Star", artist: "Paul Weir" },
    { file: "music/Overseer Planet - 65daysofstatic.m4a", title: "Overseer Planet", artist: "65daysofstatic" },
    { file: "music/Protostar - 65daysofstatic.m4a", title: "Protostar", artist: "65daysofstatic" },
    { file: "music/Recursive Simulation - Paul Weir.m4a", title: "Recursive Simulation", artist: "Paul Weir" },
    { file: "music/Self Test - Paul Weir.m4a", title: "Self Test", artist: "Paul Weir" },
    { file: "music/The Appearance of a Star System - Paul Weir.m4a", title: "The Appearance of a Star System", artist: "Paul Weir" },
    { file: "music/The Path Finder - 65daysofstatic.m4a", title: "The Path Finder", artist: "65daysofstatic" },
    { file: "music/Tunguska_Iteration_02 - 65daysofstatic.m4a", title: "Tunguska Iteration 02", artist: "65daysofstatic" },
    { file: "music/Tunguska_Iteration_03 - 65daysofstatic.m4a", title: "Tunguska Iteration 03", artist: "65daysofstatic" },
    { file: "music/Vostok - 65daysofstatic.m4a", title: "Vostok", artist: "65daysofstatic" }
];

let currentAudioIndex = 0;
let audio = new Audio();

let slider = document.getElementById("volumeSlider");

let setVolume = (value) => {
    audio.volume = value / 2;
};

if (slider) {
    slider.value = 0.1;

    slider.addEventListener("input", () => {
        setVolume(slider.value);
    });
}

setVolume(slider?.value ?? 0.1);

let displayCurrentTrackInfo = (index) => {
    let track = tracks[index];
    if (!track) return;

    document.getElementById("currentTitle").textContent = track.title;
    document.getElementById("currentArtist").textContent = track.artist;
};

let playTrack = (index) => {
    let track = tracks[index];
    if (!track) return;

    currentAudioIndex = index;

    audio.pause();
    audio.currentTime = 0;

    audio.src = track.file;

    audio.play().catch(e => console.log("Click page to play"));

    displayCurrentTrackInfo(index);
};

let playNextTrack = () => {
    let nextIndex = (currentAudioIndex + 1) % tracks.length;
    playTrack(nextIndex);
};

audio.addEventListener("ended", playNextTrack);

let startApp = () => {
    window.removeEventListener("click", startApp);
    window.removeEventListener("keydown", startOnKey);
    if (audio.paused) {
        let randomIndex = Math.floor(Math.random() * tracks.length);
        playTrack(randomIndex);
    }
    if (SharedPlanetId) Data.ready.then(() => openPlanet(SharedPlanetId));
    else switchScreen(typeof startScreen === "function" ? startScreen() : "S2");
};

let startOnKey = (e) => {
    if (e.key === "Tab" || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    startApp();
};

window.addEventListener("click", startApp);
window.addEventListener("keydown", startOnKey);

document.getElementById("S1-LoadingText").textContent = "Ready.";