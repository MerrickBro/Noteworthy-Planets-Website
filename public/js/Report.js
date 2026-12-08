// --== Variables ==--
const REPORT_REASONS = ["Wrong info", "Broken image", "Inappropriate", "Spam", "Duplicate", "Other"];

let reportForm = document.getElementById("P4");
let reportStatus = document.getElementById("P4-Status");
let reportSend = document.getElementById("P4-Send");
let reportPlanetId = null;


// --== Popup ==--
// -= Open =-
let openReport = () => {
    let planet = Data.planets[currentPlanet];
    if (!planet) return;
    reportPlanetId = planet.id;
    document.getElementById("P4-Planet").textContent = planet.name + " by " + planet.poster;
    reportForm.reset();
    reportStatus.textContent = "";
    reportSend.disabled = false;
    renderReportGate();
    openPopup("P4");
};

let renderReportGate = () => {
    let signedIn = Boolean(Auth.session);
    document.getElementById("P4-SignedOut").hidden = signedIn;
    document.getElementById("P4-Fields").hidden = !signedIn;
};

// -= Send =-
let sendReport = async (e) => {
    e.preventDefault();
    reportSend.disabled = true;
    reportStatus.textContent = "Sending...";
    try {
        let token = await getAccessToken();
        if (!token) throw new Error("Sign in to report planets");
        let response = await fetch("api/planets/" + reportPlanetId + "/report", {
            method: "POST",
            headers: { "content-type": "application/json", authorization: "Bearer " + token },
            body: JSON.stringify({ reason: reportForm.reason.value, details: reportForm.details.value })
        });
        let result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error ?? "Report failed");
        reportStatus.textContent = "Thanks, the report was sent.";
        setTimeout(closePopup, 1500);
    } catch (err) {
        reportStatus.textContent = err.message;
        reportSend.disabled = false;
    }
};


// --== Events ==--
REPORT_REASONS.forEach(reason => reportForm.reason.add(new Option(reason, reason)));
reportForm.addEventListener("submit", sendReport);
document.querySelectorAll(".ReportButton").forEach(b => b.addEventListener("click", openReport));

onAuthChange(() => {
    renderReportGate();
    document.getElementById("S8-AdminLink").hidden = !Auth.admin;
});
