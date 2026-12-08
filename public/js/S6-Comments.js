// --== Variables ==--
const COMMENT_MAX = 500;

let commentPlanetId = null;
let commentRequest = 0;
let commentList = document.getElementById("S6-CommentList");
let commentForm = document.getElementById("S6-CommentForm");
let commentStatus = document.getElementById("S6-CommentStatus");


// --== Helpers ==--
let commentDate = (stamp) => {
    let date = new Date(stamp.replace(" ", "T") + "Z");
    return isNaN(date) ? "" : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
};

let showCommentStatus = (message, isError) => {
    commentStatus.textContent = message;
    commentStatus.classList.toggle("S6-CommentError", Boolean(isError));
};

let commentCall = async (url, method, body) => {
    let token = await getAccessToken();
    if (!token) throw new Error("Sign in to comment");
    let response = await fetch(url, {
        method,
        headers: { "content-type": "application/json", authorization: "Bearer " + token },
        body: body ? JSON.stringify(body) : undefined
    });
    let result = await response.json().catch(() => ({ error: "Server error" }));
    if (!response.ok) throw new Error(result.error ?? "Something went wrong");
    return result;
};


// --== Render ==--
// -= One Comment =-
let buildComment = (comment) => {
    let item = document.createElement("li");
    item.className = "S6-Comment";
    item.dataset.id = comment.id;

    let head = document.createElement("div");
    head.className = "S6-CommentHead";
    let name = document.createElement("b");
    name.textContent = comment.name;
    let date = document.createElement("span");
    date.className = "PlanetMuted";
    date.textContent = commentDate(comment.created_at);
    head.append(name, date);

    if (Auth.name && Auth.name.toLowerCase() === comment.name.toLowerCase()) {
        let remove = document.createElement("button");
        remove.type = "button";
        remove.className = "S6-CommentDelete";
        remove.textContent = "Delete";
        remove.setAttribute("aria-label", "Delete your comment");
        remove.addEventListener("click", () => deleteComment(comment.id, remove));
        head.appendChild(remove);
    }

    let body = document.createElement("p");
    body.textContent = comment.body;
    item.append(head, body);
    return item;
};

// -= List =-
let renderComments = (comments) => {
    commentList.innerHTML = "";
    comments.forEach(c => commentList.appendChild(buildComment(c)));
    updateCommentCount();
};

let updateCommentCount = () => {
    let count = commentList.children.length;
    document.getElementById("S6-CommentCount").textContent = count ? "(" + count + ")" : "";
    document.getElementById("S6-CommentEmpty").hidden = count > 0;
};

// -= Form Or Sign In =-
let updateCommentForm = () => {
    let signedIn = Boolean(Auth.session);
    document.getElementById("S6-CommentSignIn").hidden = signedIn;
    commentForm.hidden = !signedIn;
    commentForm.name.hidden = !signedIn || Boolean(Auth.name);
};


// --== Requests ==--
// -= Load =-
let loadComments = async (planetId, force) => {
    if (!planetId || (planetId === commentPlanetId && !force)) return;
    if (planetId !== commentPlanetId) {
        commentList.innerHTML = "";
        showCommentStatus("");
    }
    commentPlanetId = planetId;
    let request = ++commentRequest;
    document.getElementById("S6-CommentEmpty").textContent = "Loading comments...";
    document.getElementById("S6-CommentEmpty").hidden = false;
    try {
        let response = await fetch("api/planets/" + planetId + "/comments");
        if (!response.ok) throw new Error();
        let { comments } = await response.json();
        if (request !== commentRequest) return;
        document.getElementById("S6-CommentEmpty").textContent = "No comments yet.";
        renderComments(comments);
    } catch {
        if (request !== commentRequest) return;
        document.getElementById("S6-CommentEmpty").textContent = "Could not load comments.";
    }
};

// -= Post =-
commentForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    let text = commentForm.body.value.trim();
    let name = commentForm.name.value.trim();
    if (!text) return showCommentStatus("Write a comment first", true);
    if (text.length > COMMENT_MAX) return showCommentStatus("Comments can be up to " + COMMENT_MAX + " characters", true);
    if (!Auth.name && !name) return showCommentStatus("Pick a poster name first", true);

    let button = commentForm.querySelector("button[type=submit]");
    let planetId = commentPlanetId;
    button.disabled = true;
    showCommentStatus("Posting...");
    try {
        let { comment } = await commentCall("api/planets/" + planetId + "/comments", "POST", { body: text, name });
        commentForm.body.value = "";
        showCommentStatus("");
        if (!Auth.name) {
            Auth.name = comment.name;
            notifyAuth();
        }
        if (planetId === commentPlanetId) {
            commentList.appendChild(buildComment(comment));
            updateCommentCount();
        }
    } catch (err) {
        showCommentStatus(err.message, true);
    }
    button.disabled = false;
});

// -= Delete =-
let deleteComment = async (id, button) => {
    button.disabled = true;
    try {
        await commentCall("api/comments/" + id, "DELETE");
        commentList.querySelector('[data-id="' + id + '"]')?.remove();
        updateCommentCount();
    } catch (err) {
        button.disabled = false;
        showCommentStatus(err.message, true);
    }
};


// --== Events ==--
document.getElementById("S6-CommentSignIn").addEventListener("click", () => switchScreen("S8"));

commentForm.body.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) commentForm.requestSubmit();
});

new MutationObserver(() => {
    if (!isScreen("S6")) return;
    loadComments(Data.planets[currentPlanet]?.id);
}).observe(document.getElementById("S6"), { attributes: true, attributeFilter: ["class"] });

onAuthChange(() => {
    updateCommentForm();
    if (commentPlanetId) loadComments(commentPlanetId, true);
});


// --== Init ==--
updateCommentForm();
