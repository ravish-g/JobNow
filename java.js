// Homepage search. The sample listings live in index.html.
const searchForm = document.querySelector("#job-search");
const keywordInput = document.querySelector("#keyword");
const locationInput = document.querySelector("#location");
const categoryButtons = document.querySelectorAll("[data-filter]");
let jobCards = document.querySelectorAll(".job");
const resultsHeading = document.querySelector("#openings-heading");
const resultsSummary = document.querySelector("#results-summary");
const clearButton = document.querySelector("#clear-filters");

let selectedCategory = "";
let selectedType = "";

function updateResults() {
  const keyword = keywordInput.value.trim().toLowerCase();
  const location = locationInput.value.trim().toLowerCase();
  const words = keyword.split(/\s+/);
  let visibleCount = 0;

  for (const card of jobCards) {
    const searchableText = (
      card.textContent +
      " " +
      card.dataset.category
    ).toLowerCase();
    const matchesKeyword = words.every((word) => searchableText.includes(word));
    const matchesLocation = card.dataset.location
      .toLowerCase()
      .includes(location);
    const matchesCategory =
      !selectedCategory || card.dataset.category === selectedCategory;
    const matchesType = !selectedType || card.dataset.type === selectedType;
    card.hidden = !(
      matchesKeyword &&
      matchesLocation &&
      matchesCategory &&
      matchesType
    );

    if (!card.hidden) {
      visibleCount++;
    }
  }

  for (const button of categoryButtons) {
    button.setAttribute(
      "aria-pressed",
      button.dataset.filter === selectedCategory,
    );
  }

  const filters = [keyword, location, selectedCategory, selectedType].filter(
    Boolean,
  );
  const filterLabel = filters.length ? " · " + filters.join(" / ") : "";
  const countLabel =
    visibleCount === 1 ? "1 opening" : visibleCount + " openings";
  resultsSummary.textContent = visibleCount
    ? countLabel + filterLabel
    : "No openings match" +
      filterLabel +
      ". Try a different search or clear the filters.";
  clearButton.hidden = filters.length === 0;
}

function showResults() {
  updateResults();
  resultsHeading.focus({ preventScroll: true });
  document.querySelector("#openings").scrollIntoView();
}

function resetFilters() {
  searchForm.reset();
  selectedCategory = "";
  selectedType = "";
}

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  selectedCategory = "";
  selectedType = "";
  showResults();
});

for (const button of categoryButtons) {
  button.addEventListener("click", () => {
    resetFilters();
    selectedCategory = button.dataset.filter;
    showResults();
  });
}

document.querySelector("#jobs-link").addEventListener("click", () => {
  resetFilters();
  updateResults();
});

document.querySelector("#internships-link").addEventListener("click", () => {
  resetFilters();
  selectedType = "Internship";
  showResults();
});

document.querySelector("#featured-link").addEventListener("click", () => {
  resetFilters();
  keywordInput.value = "Frontend Developer Intern";
  showResults();
});

clearButton.addEventListener("click", () => {
  resetFilters();
  showResults();
});

// Show the signed-in account when the local server is running.
const accountLink = document.querySelector("#account-link");
const logoutButton = document.querySelector("#logout-button");

async function showAccount() {
  try {
    const response = await fetch("/api/session");
    const data = await response.json();
    if (data.email) {
      const name = data.name || data.email.split("@")[0];
      const initials = name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word.charAt(0))
        .join("")
        .toUpperCase();
      accountLink.className = "account-avatar";
      accountLink.setAttribute("aria-label", "My profile");
      accountLink.title = "My profile";
      accountLink.textContent = initials;
      if (data.portrait) {
        const photo = document.createElement("img");
        photo.alt = "";
        photo.onerror = () => {
          accountLink.textContent = initials;
        };
        photo.src = data.portrait;
        accountLink.replaceChildren(photo);
      }
      accountLink.href = "/profile.html";
      logoutButton.hidden = false;
    }
  } catch {
    // The homepage can still be opened directly as a file.
  }
}

logoutButton.addEventListener("click", async () => {
  await fetch("/api/logout", { method: "POST" });
  window.location.reload();
});

showAccount();
// Keep the six sample cards available offline. Add published jobs when connected.
async function loadJobBoard() {
  const list = document.querySelector(".job-list");
  const featured = document.querySelector(".notice-board");
  if (location.protocol === "file:") {
    list.hidden = false;
    featured.hidden = false;
    updateResults();
    return;
  }
  let jobs;
  try {
    const response = await fetch("/api/jobs");
    if (!response.ok) throw new Error();
    jobs = await response.json();
  } catch {
    resultsSummary.textContent =
      "Could not load openings. Refresh the page to try again.";
    return;
  }
  const visibleIds = new Set(jobs.map((job) => job.id));
  for (const sample of jobCards) {
    if (!visibleIds.has(Number(sample.dataset.id))) sample.remove();
  }
  featured.hidden = !visibleIds.has(1);
  for (const job of jobs) {
    let card = document.querySelector('.job[data-id="' + job.id + '"]');
    if (!card) {
      card = document.createElement("article");
      card.className = "job";
      Object.assign(card.dataset, {
        id: job.id,
        category: job.category,
        location: job.location,
        type: job.type,
      });
      const tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent = job.type;
      const title = document.createElement("h3");
      title.textContent = job.title;
      const subtitle = document.createElement("p");
      subtitle.textContent = job.company + " · " + job.location;
      card.append(tag, title, subtitle);
      document.querySelector(".job-list").append(card);
    }
    const apply = document.createElement("button");
    apply.className = "text-link";
    apply.disabled = Boolean(job.applied || job.mine);
    apply.textContent = job.mine
      ? "Your listing"
      : job.applied
        ? "Applied"
        : "Apply";
    apply.onclick = async () => {
      apply.disabled = true;
      try {
        const response = await fetch("/api/apply", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: job.id }),
        });
        if (response.status === 401) {
          location.href = "/login.html";
          return;
        }
        if (!response.ok) throw new Error("Application could not be saved.");
        apply.textContent = "Applied";
      } catch {
        apply.disabled = false;
        apply.textContent = "Try applying again";
      }
    };
    const save = document.createElement("button");
    save.className = "text-link";
    function showSaved(saved) {
      save.setAttribute("aria-pressed", String(saved));
      save.textContent = saved ? "Saved" : "Save";
    }
    showSaved(Boolean(job.saved));
    save.onclick = async () => {
      save.disabled = true;
      try {
        const response = await fetch("/api/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: job.id,
            saved: save.getAttribute("aria-pressed") !== "true",
          }),
        });
        if (response.status === 401) {
          location.href = "/login.html";
          return;
        }
        const result = await response.json();
        if (!response.ok) throw new Error(result.message);
        showSaved(result.saved);
      } catch (error) {
        resultsSummary.textContent = error.message;
      } finally {
        save.disabled = false;
      }
    };
    const actions = document.createElement("div");
    actions.className = "job-actions";
    actions.append(apply, save);
    card.id = "job-" + job.id;
    card.append(actions);
  }
  jobCards = document.querySelectorAll(".job");
  list.hidden = false;
  updateResults();
  if (/^#job-\d+$/.test(location.hash)) {
    const target = document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView();
    else
      resultsSummary.textContent =
        "That opening is unavailable. Browse the current openings below.";
  }
}
loadJobBoard();
