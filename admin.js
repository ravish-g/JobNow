const list = document.querySelector("#moderation-list");
const notice = document.querySelector("#notice");

async function moderationRequest(change) {
  const options = change
    ? {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(change),
      }
    : {};
  const response = await fetch("/api/moderation", options);
  const data = await response.json();
  if (response.status === 401) location.replace("/login.html");
  if (!response.ok) throw new Error(data.message);
  return data;
}

async function loadListings() {
  const jobs = await moderationRequest();
  notice.textContent = jobs.length ? "" : "No listings to review.";
  for (const job of jobs) {
    const row = document.createElement("li");
    const title = document.createElement("strong");
    title.textContent = job.title;
    row.append(
      title,
      document.createElement("br"),
      job.company + " · " + job.location,
    );
    const controls = document.createElement("div");
    controls.className = "job-actions";
    const status = document.createElement("span");
    status.className = "tag";
    const button = document.createElement("button");
    button.className = "button button-outline";
    function displayVisibility() {
      status.textContent = job.hidden ? "Hidden" : "Published";
      button.textContent = job.hidden ? "Restore listing" : "Hide listing";
    }
    displayVisibility();
    button.onclick = async () => {
      button.disabled = true;
      try {
        const result = await moderationRequest({
          id: job.id,
          hidden: !job.hidden,
        });
        job.hidden = !job.hidden;
        displayVisibility();
        notice.textContent = job.title + " — " + result.message;
      } catch (error) {
        notice.textContent = error.message;
      } finally {
        button.disabled = false;
      }
    };
    controls.append(status, button);
    row.append(controls);
    list.append(row);
  }
}

loadListings().catch((error) => {
  notice.textContent = error.message;
});
