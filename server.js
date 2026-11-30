// Run with Node.js 24: node server.js
// Hosting services supply the listening address. Local demos use the defaults.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { promisify } = require("node:util");
const { DatabaseSync } = require("node:sqlite");

const scrypt = promisify(crypto.scrypt);
const port = Number(process.env.PORT || 3000);
const host = process.env.IP || (process.env.PORT ? "0.0.0.0" : "127.0.0.1");
const dataFolder = process.env.RAILWAY_VOLUME_MOUNT_PATH || __dirname;
const database = new DatabaseSync(path.join(dataFolder, "jobnow.db"));
const allowedOrigins = new Set([
  `http://localhost:${port}`,
  `http://127.0.0.1:${port}`,
]);
if (process.env.RAILWAY_PUBLIC_DOMAIN) {
  allowedOrigins.add(`https://${process.env.RAILWAY_PUBLIC_DOMAIN}`);
}
if (process.env.JOBNOW_PUBLIC_URL) {
  allowedOrigins.add(new URL(process.env.JOBNOW_PUBLIC_URL).origin);
}

// Each user gets a unique ID, an email, a random salt and a password hash.
database.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL UNIQUE,
        salt TEXT NOT NULL,
        password_hash TEXT NOT NULL
    )
`);

// Existing accounts receive an empty profile until their first save.
database.exec(`
  CREATE TABLE IF NOT EXISTS profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id),
    name TEXT, education TEXT, experience TEXT, skills TEXT, resume TEXT, portrait TEXT, cover TEXT
  );
  CREATE TABLE IF NOT EXISTS jobs (
    id INTEGER PRIMARY KEY, owner INTEGER REFERENCES users(id),
    title TEXT, company TEXT, location TEXT, category TEXT, type TEXT
  );
  CREATE TABLE IF NOT EXISTS applications (
    user_id INTEGER REFERENCES users(id), job_id INTEGER REFERENCES jobs(id),
    PRIMARY KEY (user_id, job_id)
  );
`);
// Keep uploaded versions so replacing a résumé doesn't alter past applications.
database.exec("CREATE TABLE IF NOT EXISTS resumes (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), pdf BLOB NOT NULL)");
if (!database.prepare("PRAGMA table_info(applications)").all().some(column => column.name === "resume_id")) {
  database.exec("ALTER TABLE applications ADD COLUMN resume_id INTEGER REFERENCES resumes(id)");
}
const latestResume = database.prepare("SELECT id FROM resumes WHERE user_id = ? ORDER BY id DESC LIMIT 1");
const sampleJobs = [
  [
    1,
    "Frontend Developer Intern",
    "Northstar Studio",
    "Remote",
    "Engineering",
    "Internship",
  ],
  [2, "Sales Associate", "Fieldline Co.", "Ludhiana", "Sales", "Full-time"],
  [
    3,
    "Digital Marketing Intern",
    "Paper Kite Media",
    "Chandigarh",
    "Marketing",
    "Internship",
  ],
  [4, "UI Design Intern", "Gridleaf Design", "Remote", "Design", "Internship"],
  [
    5,
    "Junior Accounts Assistant",
    "Blue Ledger",
    "Jalandhar",
    "Finance",
    "Full-time",
  ],
  [
    6,
    "Recruitment Intern",
    "Bridgeway People",
    "Phagwara",
    "Human Resources",
    "Internship",
  ],
];
// Add columns to older classroom databases without resetting existing records.
if (
  !database
    .prepare("PRAGMA table_info(applications)")
    .all()
    .some((column) => column.name === "status")
) {
  database.exec(
    "ALTER TABLE applications ADD COLUMN status TEXT NOT NULL DEFAULT 'Applied'",
  );
}
if (
  !database
    .prepare("PRAGMA table_info(jobs)")
    .all()
    .some((column) => column.name === "hidden")
) {
  database.exec(
    "ALTER TABLE jobs ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0",
  );
}
database.exec(`
  CREATE TABLE IF NOT EXISTS saved_jobs (
    user_id INTEGER REFERENCES users(id), job_id INTEGER REFERENCES jobs(id),
    PRIMARY KEY (user_id, job_id)
  );
  CREATE TABLE IF NOT EXISTS admin_account (
    slot INTEGER PRIMARY KEY CHECK(slot = 1), user_id INTEGER REFERENCES users(id)
  );
`);
// Only someone with access to this laptop can designate the admin account.
if (process.argv[2] === "--admin") {
  const email = (process.argv[3] || "").trim().toLowerCase();
  const user = database
    .prepare("SELECT id FROM users WHERE email = ?")
    .get(email);
  if (!user) {
    console.error("Sign up first, then run: node server.js --admin your-email");
    process.exit(1);
  }
  database
    .prepare("INSERT OR REPLACE INTO admin_account VALUES (1, ?)")
    .run(user.id);
  console.log("Admin access assigned to", email);
  process.exit(0);
}
function isAdmin(userId) {
  return Boolean(
    database
      .prepare("SELECT 1 FROM admin_account WHERE user_id = ?")
      .get(userId),
  );
}
const seedJob = database.prepare(
  "INSERT OR IGNORE INTO jobs (id,title,company,location,category,type) VALUES (?,?,?,?,?,?)",
);
for (const job of sampleJobs) seedJob.run(...job);

// Sessions stay in memory for the local demo and end when the server stops.
const sessions = new Map();
const sessionDuration = 8 * 60 * 60 * 1000;
const pages = {
  "/admin.html": ["admin.html", "text/html; charset=utf-8"],
  "/admin.js": ["admin.js", "text/javascript"],
  "/profile.html": ["profile.html", "text/html; charset=utf-8"],
  "/profile.css": ["profile.css", "text/css"],
  "/profile.js": ["profile.js", "text/javascript"],
  "/logo.png": ["logo.png", "image/png"],
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/style.css": ["style.css", "text/css; charset=utf-8"],
  "/java.js": ["java.js", "text/javascript; charset=utf-8"],
  "/login.html": ["login.html", "text/html; charset=utf-8"],
  "/login.css": ["login.css", "text/css; charset=utf-8"],
  "/login.js": ["login.js", "text/javascript; charset=utf-8"],
};

function sendJson(response, status, data, headers = {}) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers,
  });
  response.end(JSON.stringify(data));
}

function getSession(request) {
  const cookie = (request.headers.cookie || "")
    .split("; ")
    .find((item) => item.startsWith("jobnow_session="));
  const token = cookie && cookie.slice("jobnow_session=".length);
  const session = sessions.get(token);
  if (session && session.expires > Date.now()) return session;
  if (token) sessions.delete(token);
  return null;
}

async function readBody(request, limit = 8192) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    chunks.push(chunk);
    bytes += chunk.length;
    if (bytes > limit) throw new Error("Request is too large.");
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

async function handleRequest(request, response) {
  const url = new URL(request.url, "http://localhost:" + port);
  if (request.method === "GET" && url.pathname === "/api/resume") {
    const session = getSession(request);
    if (!session) return sendJson(response, 401, {message: "Please log in."});
    const file = database.prepare(`
      SELECT pdf FROM resumes WHERE id = ? AND (user_id = ? OR EXISTS (
        SELECT 1 FROM applications JOIN jobs ON jobs.id = applications.job_id
        WHERE applications.resume_id = resumes.id AND jobs.owner = ?
      ))
    `).get(Number(url.searchParams.get("id")), session.userId, session.userId);
    if (!file) return sendJson(response, 404, {message: "Résumé unavailable."});
    response.writeHead(200, {"Content-Type": "application/pdf", "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff", "Content-Disposition": 'inline; filename="resume.pdf"'});
    return response.end(file.pdf);
  }
  if (
    request.method === "GET" &&
    Object.hasOwn(pages, url.pathname) &&
    fs.existsSync(path.join(__dirname, pages[url.pathname][0]))
  ) {
    const [file, type] = pages[url.pathname];
    response.writeHead(200, {
      "Content-Type": type,
      "X-Content-Type-Options": "nosniff",
    });
    response.end(fs.readFileSync(path.join(__dirname, file)));
    return;
  }
  if (request.method === "GET" && url.pathname === "/api/jobs") {
    const session = getSession(request);
    const jobs = database
      .prepare(
        `
      SELECT jobs.*, EXISTS(SELECT 1 FROM applications WHERE job_id = jobs.id AND user_id = ?) AS applied,
        EXISTS(SELECT 1 FROM saved_jobs WHERE job_id = jobs.id AND user_id = ?) AS saved
      FROM jobs WHERE hidden = 0 ORDER BY id
    `,
      )
      .all(session?.userId || 0, session?.userId || 0);
    sendJson(
      response,
      200,
      jobs.map((job) => ({ ...job, mine: job.owner === session?.userId })),
    );
    return;
  }
  if (request.method === "GET" && url.pathname === "/api/profile") {
    const session = getSession(request);
    if (!session) return sendJson(response, 401, { message: "Please log in." });
    const id = session.userId;
    sendJson(response, 200, {
      email: session.email,
      profile:
        database.prepare("SELECT * FROM profiles WHERE user_id = ?").get(id) ||
        {},
      resumeId: latestResume.get(id)?.id,
      admin: isAdmin(id),
      saved: database
        .prepare(
          "SELECT jobs.* FROM jobs JOIN saved_jobs ON jobs.id = job_id WHERE user_id = ? ORDER BY saved_jobs.rowid DESC",
        )
        .all(id),
      applied: database
        .prepare(
          "SELECT jobs.*, status FROM jobs JOIN applications ON jobs.id = job_id WHERE user_id = ? ORDER BY applications.rowid DESC",
        )
        .all(id),
      listings: database
        .prepare("SELECT * FROM jobs WHERE owner = ? ORDER BY id DESC")
        .all(id),
    });
    return;
  }
  if (request.method === "GET" && url.pathname === "/api/session") {
    const session = getSession(request);
    if (!session) return sendJson(response, 200, { email: null });
    const profile = database
      .prepare("SELECT name, portrait FROM profiles WHERE user_id = ?")
      .get(session.userId);
    sendJson(response, 200, {
      email: session.email,
      name: profile?.name,
      portrait: profile?.portrait,
    });
    return;
  }
  if (
    request.method === "GET" &&
    ["/api/applicants", "/api/moderation"].includes(url.pathname)
  ) {
    const session = getSession(request);
    if (!session) return sendJson(response, 401, { message: "Please log in." });
    if (url.pathname === "/api/moderation") {
      if (!isAdmin(session.userId))
        return sendJson(response, 403, { message: "Admin access required." });
      return sendJson(
        response,
        200,
        database.prepare("SELECT * FROM jobs ORDER BY id DESC").all(),
      );
    }
    const id = Number(url.searchParams.get("job"));
    if (
      !database
        .prepare("SELECT 1 FROM jobs WHERE id = ? AND owner = ?")
        .get(id, session.userId)
    ) {
      return sendJson(response, 403, {
        message: "Only the job poster can review applicants.",
      });
    }
    return sendJson(
      response,
      200,
      database
        .prepare(
          `
      SELECT users.id, users.email, profiles.name, profiles.education, profiles.skills, profiles.resume, applications.resume_id, applications.status
      FROM applications JOIN users ON users.id = applications.user_id
      LEFT JOIN profiles ON profiles.user_id = users.id WHERE job_id = ? ORDER BY applications.rowid DESC
    `,
        )
        .all(id),
    );
  }
  if (request.method === "POST" && url.pathname.startsWith("/api/")) {
    // Browsers send Origin for these requests; reject cross-site form submissions.
    const origin = request.headers.origin;
    if (origin && !allowedOrigins.has(origin)) {
      sendJson(response, 403, { message: "Request origin is not allowed." });
      return;
    }
    if (url.pathname === "/api/logout") {
      const cookie = (request.headers.cookie || "")
        .split("; ")
        .find((item) => item.startsWith("jobnow_session="));
      if (cookie) sessions.delete(cookie.slice("jobnow_session=".length));
      sendJson(
        response,
        200,
        { message: "Logged out." },
        {
          "Set-Cookie":
            "jobnow_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
        },
      );
      return;
    }
    const accountRoutes = [
      "/api/profile",
      "/api/jobs",
      "/api/apply",
      "/api/withdraw",
      "/api/save",
      "/api/status",
      "/api/moderation",
    ];
    if (
      !["/api/signup", "/api/login", ...accountRoutes].includes(url.pathname)
    ) {
      sendJson(response, 404, { message: "Page not found." });
      return;
    }
    if (!request.headers["content-type"]?.startsWith("application/json")) {
      sendJson(response, 400, { message: "Please submit the form again." });
      return;
    }
    let details;
    try {
      details = await readBody(
        request,
        url.pathname === "/api/profile" ? 5800000 : 8192,
      );
      if (!details || typeof details !== "object" || Array.isArray(details))
        throw new Error("Invalid form");
    } catch {
      sendJson(response, 400, { message: "Please submit a valid form." });
      return;
    }
    if (accountRoutes.includes(url.pathname)) {
      const session = getSession(request);
      if (!session)
        return sendJson(response, 401, { message: "Please log in." });
      return saveAccountActivity(
        url.pathname,
        details,
        session.userId,
        response,
      );
    }
    const email =
      typeof details.email === "string"
        ? details.email.trim().toLowerCase()
        : "";
    const password =
      typeof details.password === "string" ? details.password : "";
    if (
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      password.length < 8 ||
      password.length > 128
    ) {
      sendJson(response, 400, {
        message: "Enter a valid email and a password of 8 to 128 characters.",
      });
      return;
    }
    if (url.pathname === "/api/signup") {
      if (details.terms !== true || password !== details.confirmPassword) {
        sendJson(response, 400, {
          message: "Confirm your password and agree to the terms.",
        });
        return;
      }
      const salt = crypto.randomBytes(16).toString("hex");
      const hash = (await scrypt(password, salt, 64)).toString("hex");
      try {
        database
          .prepare(
            "INSERT INTO users (email, salt, password_hash) VALUES (?, ?, ?)",
          )
          .run(email, salt, hash);
      } catch (error) {
        if (
          error.code === "ERR_SQLITE_ERROR" &&
          error.message.includes("UNIQUE constraint failed")
        ) {
          sendJson(response, 409, {
            message:
              "An account with this email already exists. Please log in.",
          });
          return;
        }
        throw error;
      }
      sendJson(response, 201, { message: "Account created." });
      return;
    }
    const user = database
      .prepare(
        "SELECT id, email, salt, password_hash FROM users WHERE email = ?",
      )
      .get(email);
    // Perform the same password calculation even when an account does not exist.
    const hash = await scrypt(
      password,
      user ? user.salt : "00000000000000000000000000000000",
      64,
    );
    if (
      !user ||
      !crypto.timingSafeEqual(hash, Buffer.from(user.password_hash, "hex"))
    ) {
      sendJson(response, 401, { message: "Incorrect email or password." });
      return;
    }
    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, {
      userId: user.id,
      email: user.email,
      expires: Date.now() + sessionDuration,
    });
    sendJson(
      response,
      200,
      { message: "Logged in." },
      {
        "Set-Cookie":
          "jobnow_session=" +
          token +
          "; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800",
      },
    );
    return;
  }
  sendJson(response, 404, { message: "Page not found." });
}

http
  .createServer((request, response) => {
    handleRequest(request, response).catch((error) => {
      console.error("Request failed:", error.message);
      if (!response.headersSent)
        sendJson(response, 500, {
          message: "Something went wrong. Please try again.",
        });
      else response.end();
    });
  })
  .listen(port, host, () => {
    console.log(`JobNow is listening on ${host}:${port}`);
  });
// Account actions always use the signed-in user ID from the server session.
function saveAccountActivity(route, data, userId, response) {
  if (route === "/api/withdraw") {
    if (!Number.isSafeInteger(data.id) || data.id < 1) {
      return sendJson(response, 400, { message: "Choose a valid application." });
    }
    database.prepare("DELETE FROM applications WHERE user_id = ? AND job_id = ?")
      .run(userId, data.id);
    return sendJson(response, 200, { message: "Application withdrawn." });
  }
  if (route === "/api/moderation") {
    if (!isAdmin(userId))
      return sendJson(response, 403, { message: "Admin access required." });
    if (!Number.isSafeInteger(data.id) || typeof data.hidden !== "boolean") {
      return sendJson(response, 400, {
        message: "Choose a listing and visibility.",
      });
    }
    const result = database
      .prepare("UPDATE jobs SET hidden = ? WHERE id = ?")
      .run(Number(data.hidden), data.id);
    if (!result.changes)
      return sendJson(response, 404, { message: "Job not found." });
    return sendJson(response, 200, {
      message: data.hidden ? "Listing hidden." : "Listing restored.",
    });
  }
  if (route === "/api/status") {
    if (
      !Number.isSafeInteger(data.id) ||
      !Number.isSafeInteger(data.applicant) ||
      !["Applied", "Shortlisted", "Rejected"].includes(data.status)
    ) {
      return sendJson(response, 400, {
        message: "Choose a valid applicant and status.",
      });
    }
    const result = database
      .prepare(
        `
      UPDATE applications SET status = ? WHERE user_id = ? AND job_id = ?
      AND job_id IN (SELECT id FROM jobs WHERE owner = ?)
    `,
      )
      .run(data.status, data.applicant, data.id, userId);
    if (!result.changes)
      return sendJson(response, 403, {
        message: "You can only review applicants for your own listings.",
      });
    return sendJson(response, 200, { message: "Status updated." });
  }
  if (route === "/api/save") {
    if (!Number.isSafeInteger(data.id) || typeof data.saved !== "boolean") {
      return sendJson(response, 400, { message: "Choose a valid job." });
    }
    if (data.saved) {
      if (
        !database
          .prepare("SELECT 1 FROM jobs WHERE id = ? AND hidden = 0")
          .get(data.id)
      ) {
        return sendJson(response, 404, {
          message: "This opening is unavailable.",
        });
      }
      database
        .prepare("INSERT OR IGNORE INTO saved_jobs VALUES (?, ?)")
        .run(userId, data.id);
    } else {
      database
        .prepare("DELETE FROM saved_jobs WHERE user_id = ? AND job_id = ?")
        .run(userId, data.id);
    }
    return sendJson(response, 200, { saved: data.saved });
  }
  if (route === "/api/apply") {
    const job =
      Number.isSafeInteger(data.id) &&
      database
        .prepare("SELECT owner FROM jobs WHERE id = ? AND hidden = 0")
        .get(data.id);
    if (!job || job.owner === userId) {
      return sendJson(response, 400, {
        message: "Choose an opening posted by another person.",
      });
    }
    database
      .prepare(
        "INSERT OR IGNORE INTO applications (user_id, job_id, resume_id) VALUES (?, ?, ?)",
      )
      .run(userId, data.id, latestResume.get(userId)?.id ?? null);
    return sendJson(response, 200, { message: "Applied" });
  }

  if (route === "/api/jobs") {
    const fields = ["title", "company", "location", "category", "type"];
    if (
      fields.some(
        (key) =>
          typeof data[key] !== "string" ||
          !data[key].trim() ||
          data[key].length > 100,
      )
    ) {
      return sendJson(response, 400, {
        message: "Complete all job fields (up to 100 characters each).",
      });
    }
    const categories = sampleJobs.map((job) => job[4]);
    if (
      !categories.includes(data.category) ||
      !["Internship", "Full-time"].includes(data.type)
    ) {
      return sendJson(response, 400, {
        message: "Select a category and job type from the list.",
      });
    }
    database
      .prepare(
        "INSERT INTO jobs (owner,title,company,location,category,type) VALUES (?,?,?,?,?,?)",
      )
      .run(userId, ...fields.map((key) => data[key].trim()));
    return sendJson(response, 201, { message: "Job posted" });
  }

  const limits = {
    name: 80,
    education: 1600,
    experience: 1600,
    skills: 300,
    resume: 1000,
  };
  for (const [key, limit] of Object.entries(limits)) {
    if (typeof data[key] !== "string" || data[key].length > limit) {
      return sendJson(response, 400, {
        message: "Check the " + key + " field.",
      });
    }
    data[key] = data[key].trim();
  }
  if (
    !data.name ||
    (data.resume &&
      (!URL.canParse(data.resume) ||
        !["http:", "https:"].includes(new URL(data.resume).protocol)))
  ) {
    return sendJson(response, 400, {
      message: "Enter your name and use http or https for the résumé link.",
    });
  }
  for (const image of [data.cover, data.portrait]) {
    if (
      typeof image !== "string" ||
      image.length > 1398200 ||
      (image &&
        !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(image))
    ) {
      return sendJson(response, 400, {
        message: "Choose a supported image under 1 MB.",
      });
    }
  }
  const pdf = typeof data.resumeFile === "string" && data.resumeFile ? Buffer.from(data.resumeFile, "base64") : null;
  if (pdf && (pdf.length > 2 * 1024 * 1024 || pdf.subarray(0, 5).toString() !== "%PDF-" || !pdf.subarray(-1024).includes("%%EOF"))) {
    return sendJson(response, 400, {message: "Choose a valid PDF up to 2 MB."});
  }
  database.exec("BEGIN");
  try {
    if (pdf) database.prepare("INSERT INTO resumes (user_id, pdf) VALUES (?, ?)").run(userId, pdf);
    database.prepare(`
    INSERT OR REPLACE INTO profiles (user_id,name,education,experience,skills,resume,portrait,cover)
    VALUES (?,?,?,?,?,?,?,?)
  `,
    )
    .run(
      userId,
      data.name,
      data.education,
      data.experience,
      data.skills,
      data.resume,
      data.portrait,
      data.cover,
    );
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  sendJson(response, 200, { message: "Profile saved" });
}
