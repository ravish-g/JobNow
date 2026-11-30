const profileForm = document.querySelector("#profile-form");
const jobForm = document.querySelector("#job-form");
const editor = document.querySelector("#editor");
const posting = document.querySelector("#posting");
const textFields = ["name", "education", "experience", "skills"];
let profile = {};

async function request(path, data) {
  const options = data
    ? {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }
    : {};
  const response = await fetch("/api/" + path, options);
  if (response.status === 401)
    location.replace(
      "/login.html" + (location.hash === "#post" ? "#post" : ""),
    );
  const result = await response.json();
  if (!response.ok) throw new Error(result.message);
  return result;
}

function showActivity(id, jobs, emptyMessage) {
  const list = document.getElementById(id);
  list.replaceChildren();
  for (const job of jobs) {
    const item = document.createElement("li");
    const title = document.createElement("strong");
    title.textContent = job.title;
    item.append(
      title,
      document.createElement("br"),
      job.company + " · " + job.location,
    );
    const actions = document.createElement("div");
    actions.className = "job-actions";
    if (job.status) {
      const status = document.createElement("span");
      status.className = "tag";
      status.textContent = job.status;
      actions.append(status);
      actions.append(actionButton("Withdraw application", async () => {
        if (!window.confirm("Withdraw your application for " + job.title + " at " + job.company + "?")) return;
        await request("withdraw", { id: job.id });
        await refreshProfile();
        document.querySelector("#notice").textContent = "Application withdrawn for " + job.title + ".";
      }));
    }
    if (job.hidden) actions.append("Listing hidden");
    if (id === "listings") {
      actions.append(
        actionButton("View applicants", () => viewApplicants(job)),
      );
    }
    if (id === "saved") {
      if (!job.hidden) {
        const link = document.createElement("a");
        link.href = "/#job-" + job.id;
        link.textContent = "View opening";
        actions.append(link);
      }
      actions.append(
        actionButton("Remove", async () => {
          await request("save", { id: job.id, saved: false });
          await refreshProfile();
        }),
      );
    }
    item.append(actions);
    list.append(item);
  }
  if (!jobs.length) {
    const item = document.createElement("li");
    item.textContent = emptyMessage;
    list.append(item);
  }
}

function actionButton(label, action) {
  const button = document.createElement("button");
  button.className = "text-link";
  button.textContent = label;
  button.onclick = async () => {
    button.disabled = true;
    try {
      await action();
    } catch (error) {
      const message = document.querySelector("#review").open
        ? "#review-message"
        : "#notice";
      document.querySelector(message).textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };
  return button;
}

async function viewApplicants(job) {
  const applicants = await request("applicants?job=" + job.id);
  const list = document.querySelector("#applicants");
  const message = document.querySelector("#review-message");
  document.querySelector("#review-title").textContent =
    job.title + " applicants";
  list.replaceChildren();
  message.textContent = applicants.length ? "" : "No applications yet.";
  for (const person of applicants) {
    const row = document.createElement("li");
    const name = document.createElement("strong");
    name.textContent = person.name || person.email;
    row.append(name);
    for (const value of [
      person.name && person.email,
      person.education,
      person.skills,
    ]) {
      if (value) row.append(document.createElement("br"), value);
    }
    if (person.resume_id || (person.resume && /^https?:\/\//i.test(person.resume))) {
      const resume = document.createElement("a");
      resume.href = person.resume_id ? "/api/resume?id=" + person.resume_id : person.resume;
      resume.target = "_blank";
      resume.rel = "noopener";
      resume.textContent = "View résumé";
      row.append(document.createElement("br"), resume);
    }
    const select = document.createElement("select");
    select.setAttribute(
      "aria-label",
      "Application status for " + name.textContent,
    );
    for (const status of ["Applied", "Shortlisted", "Rejected"])
      select.add(new Option(status, status));
    select.value = person.status;
    const save = actionButton("Update status", async () => {
      await request("status", {
        id: job.id,
        applicant: person.id,
        status: select.value,
      });
      message.textContent =
        name.textContent + " updated to " + select.value + ".";
    });
    const actions = document.createElement("div");
    actions.className = "job-actions";
    actions.append(select, save);
    row.append(actions);
    list.append(row);
  }
  document.querySelector("#review").showModal();
}

async function refreshProfile() {
  const data = await request("profile");
  profile = data.profile;
  const name = profile.name || data.email.split("@")[0];
  document.querySelector("#display-name").textContent = name;
  document.querySelector("#email").textContent = data.email;
  document.querySelector("#initials").textContent = name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  for (const field of ["education", "experience", "skills"]) {
    document.getElementById(field).textContent =
      profile[field] || "Nothing added yet.";
  }
  const resume = document.querySelector("#resume");
  resume.textContent = "Upload your PDF in Edit profile.";
  if (data.resumeId || profile.resume) {
    const link = document.createElement("a");
    link.href = data.resumeId ? "/api/resume?id=" + data.resumeId : profile.resume;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "View résumé";
    resume.replaceChildren(link);
  }
  for (const field of ["portrait", "cover"]) {
    const image = document.getElementById(field + "-image");
    image.hidden = !profile[field];
    if (profile[field]) image.src = profile[field];
  }
  showActivity("applied", data.applied, "Your applications will appear here.");
  showActivity(
    "saved",
    data.saved,
    "Jobs you save on the board will appear here.",
  );
  document.querySelector("#admin-link").hidden = !data.admin;
  showActivity("listings", data.listings, "You haven’t posted any jobs yet.");
  document.querySelector("#content").hidden = false;
}

document.querySelector("#edit").onclick = () => {
  profileForm.reset();
  for (const key of textFields)
    profileForm.elements[key].value = profile[key] || "";
  profileForm.querySelector("[role=alert]").textContent = "";
  editor.showModal();
};
document.querySelector("#post").onclick = () => posting.showModal();
for (const button of document.querySelectorAll("[data-close]")) {
  button.onclick = () => button.closest("dialog").close();
}

// A data URL lets SQLite keep a small photo together with its profile.
async function readPhoto(file) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 1048576
  ) {
    throw new Error("Choose a JPG, PNG or WebP image under 1 MB.");
  }
  return readFile(file);
}

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read this file."));
    reader.readAsDataURL(file);
  });
}

async function saveForm(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector(".button-primary");
  button.disabled = true;
  const error = form.querySelector("[role=alert]");
  error.textContent = "";
  try {
    const values = Object.fromEntries(new FormData(form));
    if (form === profileForm) {
      const pdf = values.resumeFile;
      if (pdf.size > 2 * 1024 * 1024) throw new Error("Choose a PDF smaller than 2 MB.");
      values.resumeFile = pdf.size ? (await readFile(pdf)).split(",")[1] : "";
      values.resume = profile.resume || "";
      for (const key of ["portrait", "cover"]) {
        values[key] = values[key].size
          ? await readPhoto(values[key])
          : profile[key] || "";
      }
      await request("profile", values);
    } else {
      await request("jobs", values);
      jobForm.reset();
    }
    form.closest("dialog").close();
    await refreshProfile();
  } catch (problem) {
    (form.closest("dialog").open
      ? error
      : document.querySelector("#notice")
    ).textContent = problem.message;
  } finally {
    button.disabled = false;
  }
}

profileForm.onsubmit = saveForm;
jobForm.onsubmit = saveForm;
document.querySelector("#logout").onclick = async () => {
  await request("logout", {});
  location.replace("/");
};
refreshProfile()
  .then(() => {
    if (location.hash === "#post") posting.showModal();
  })
  .catch((error) => {
    document.querySelector("#notice").textContent = error.message;
  });
