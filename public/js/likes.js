// --== Variables ==--
let Likes = {
    ids: new Set()
};

let likeListeners = [];


// --== Loading ==--
let loadLikes = async () => {
    let token = await getAccessToken();
    if (!token) {
        Likes.ids = new Set();
    } else {
        let response = await fetch("api/likes", { headers: { authorization: "Bearer " + token } });
        if (response.ok) Likes.ids = new Set((await response.json()).ids);
    }
    notifyLikes();
};

let onLikesChange = (fn) => likeListeners.push(fn);

let notifyLikes = () => likeListeners.forEach(fn => fn());

let isLiked = (id) => Likes.ids.has(id);


// --== Toggle ==--
let toggleLike = async (planet) => {
    let token = await getAccessToken();
    if (!token) {
        switchScreen("S8");
        let status = document.getElementById("S8-GateStatus");
        if (status) status.textContent = "Sign in to favorite planets.";
        return;
    }

    let liked = !isLiked(planet.id);
    let before = planet.likes ?? 0;
    liked ? Likes.ids.add(planet.id) : Likes.ids.delete(planet.id);
    planet.likes = Math.max(0, before + (liked ? 1 : -1));
    notifyLikes();

    try {
        let response = await fetch("api/planets/" + planet.id + "/like", {
            method: liked ? "PUT" : "DELETE",
            headers: { authorization: "Bearer " + token }
        });
        if (!response.ok) throw new Error();
        planet.likes = (await response.json()).likes;
    } catch {
        liked ? Likes.ids.delete(planet.id) : Likes.ids.add(planet.id);
        planet.likes = before;
    }
    notifyLikes();
};


// --== Buttons ==--
// -= Update =-
let updateLikeButtons = (planet) => {
    document.querySelectorAll(".LikeButton").forEach(button => {
        let liked = Boolean(planet) && isLiked(planet.id);
        button.classList.toggle("LikeOn", liked);
        button.setAttribute("aria-pressed", liked);
        button.setAttribute("aria-label", liked ? "Remove from favorites" : "Add to favorites");
        button.title = liked ? "Remove from favorites" : "Add to favorites";
        button.querySelector(".LikeCount").textContent = planet?.likes ?? 0;
    });
};

// -= Click =-
document.querySelectorAll(".LikeButton").forEach(button => {
    button.addEventListener("click", () => {
        let planet = Data.planets[currentPlanet];
        if (!planet) return;
        toggleLike(planet);
        pop(button);
    });
});


// --== Init ==--
onAuthChange(() => loadLikes().catch(e => console.log(e.message)));
onLikesChange(() => updateLikeButtons(Data.planets[currentPlanet]));
