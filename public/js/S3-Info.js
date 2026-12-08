// --== Variables ==--
let speedSlider = document.getElementById("S3-SpeedSlider");
let toggleButton = document.getElementById("S3-ToggleButton");

let sentinelLevels = [
    { title: "Low", names: ["Absent", "Few", "Infrequent", "Intermittent", "Irregular Patrols", "Isolated", "Limited", "Low", "Low Security", "Minimal", "Missing", "None", "None Present", "Not Present", "Remote", "Sparse", "Spread Thin"] },
    { title: "High", names: ["Attentive", "Enforcing", "Ever-present", "Frequent", "Observant", "Regular Patrols", "Require Obedience", "Require Orthodoxy", "Unwavering"] },
    { title: "Aggressive", names: ["Aggressive", "Frenzied", "Hateful", "High Security", "Hostile Patrols", "Inescapable", "Malicious", "Threatening", "Zealous"] },
    { title: "Corrupted", names: ["Answer To None", "Corrupted", "De-Harmonised", "Dissonant", "Forsaken", "Rebellious", "Sharded from the Atlas"] }
];



// --== Music Controls ==--
// -= Volume =-
let showVolume = () => {
    document.getElementById("S3-VolumeValue").textContent = Math.round(slider.value * 100) + "%";
};

slider.addEventListener("input", showVolume);
showVolume();

// -= Speed =-
let setSpeed = (value) => {
    audio.playbackRate = value;
    audio.defaultPlaybackRate = value;
    document.getElementById("S3-SpeedValue").textContent = Number(value).toFixed(2) + "x";
};

speedSlider.addEventListener("input", () => setSpeed(speedSlider.value));
audio.addEventListener("loadeddata", () => setSpeed(speedSlider.value));

// -= Prev / Next =-
let playPrevTrack = () => {
    let prevIndex = (currentAudioIndex - 1 + tracks.length) % tracks.length;
    playTrack(prevIndex);
};

document.getElementById("S3-PrevButton").addEventListener("click", playPrevTrack);
document.getElementById("S3-NextButton").addEventListener("click", playNextTrack);

// -= Toggle =-
let showToggleState = () => {
    toggleButton.textContent = audio.paused ? "Music Play" : "Music Pause";
};

toggleButton.addEventListener("click", () => {
    if (!audio.src) return playTrack(currentAudioIndex);
    if (audio.paused) audio.play();
    else audio.pause();
});

audio.addEventListener("play", showToggleState);
audio.addEventListener("pause", showToggleState);


// --== Planet Refresh ==--
let refreshButton = document.getElementById("S3-RefreshButton");
refreshButton.addEventListener("click", () => refreshWithFeedback(refreshButton, "Planet Refresh"));


// --== Popups ==--
// -= Open / Close =-
let popupOpener = null;

let openPopup = (id) => {
    let opener = popupOpener ?? document.activeElement;
    closePopup();
    popupOpener = opener;
    if (id === "P2") renderPosterList();
    let popup = document.getElementById(id);
    popup.classList.remove("P-Closed");
    document.getElementById("PopupBackdrop").classList.remove("P-Closed");
    popup.querySelector(".P-Close").focus();
};

let closePopup = () => {
    let wasOpen = document.querySelector(".P-Popup:not(.P-Closed)");
    document.querySelectorAll(".P-Popup, #PopupBackdrop").forEach(p => p.classList.add("P-Closed"));
    if (wasOpen) popupOpener?.focus({ preventScroll: true });
    popupOpener = null;
};

// -= Keep Focus Inside =-
document.addEventListener("keydown", (e) => {
    let popup = document.querySelector(".P-Popup:not(.P-Closed)");
    if (!popup) return;
    if (e.key === "Escape") return closePopup();
    if (e.key !== "Tab") return;

    let items = [...popup.querySelectorAll("a[href], button, input, select, textarea, [tabindex]:not([tabindex='-1'])")];
    let first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    else if (!popup.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
});

// -= Name List =-
let renderPosterList = () => {
    let list = document.getElementById("P2-NameList");
    list.innerHTML = "";

    if (Data.posters.length === 0) {
        list.innerHTML = "<li class='P-Empty'>No names submitted yet.</li>";
        return;
    }

    Data.posters.forEach(p => {
        let item = document.createElement("li");
        item.innerHTML = "<span></span><span></span>";
        item.children[0].textContent = p.name;
        item.children[1].textContent = p.count;
        list.appendChild(item);
    });
};

// -= Sentinel Chart =-
let renderSentinelChart = () => {
    let chart = document.getElementById("P3-Chart");

    sentinelLevels.forEach(level => {
        let column = document.createElement("div");
        column.className = "P3-Column";

        let title = document.createElement("p");
        title.className = "P-Box P3-ColumnTitle";
        title.textContent = level.title;

        let names = document.createElement("ul");
        names.className = "P-Box P3-Names";
        level.names.forEach(n => {
            let item = document.createElement("li");
            item.textContent = n;
            names.appendChild(item);
        });

        column.append(title, names);
        chart.appendChild(column);
    });
};

renderSentinelChart();
