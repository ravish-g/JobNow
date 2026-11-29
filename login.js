const loginTab = document.querySelector("#login-tab");
const signupTab = document.querySelector("#signup-tab");
const form = document.querySelector("#account-form");
const email = document.querySelector("#email");
const password = document.querySelector("#password");
const confirmPassword = document.querySelector("#confirm-password");
const terms = document.querySelector("#terms");
const message = document.querySelector("#message");
let mode = "login";

function chooseMode(nextMode) {
  mode = nextMode;
  const signingUp = mode === "signup";
  loginTab.setAttribute("aria-pressed", !signingUp);
  signupTab.setAttribute("aria-pressed", signingUp);
  document.querySelector("#signup-fields").hidden = !signingUp;
  document.querySelector("#password-hint").hidden = !signingUp;
  document.querySelector("#form-heading").textContent = signingUp
    ? "Create your account."
    : "Welcome back.";
  document.querySelector("#form-intro").textContent = signingUp
    ? "Join JobNow and get started."
    : "Log in to your JobNow account.";
  password.autocomplete = signingUp ? "new-password" : "current-password";
  confirmPassword.required = signingUp;
  terms.required = signingUp;
  message.textContent = "";
  message.classList.remove("success");
}

loginTab.addEventListener("click", () => chooseMode("login"));
signupTab.addEventListener("click", () => chooseMode("signup"));

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  message.classList.remove("success");
  if (mode === "signup" && password.value !== confirmPassword.value) {
    message.textContent = "The passwords do not match.";
    confirmPassword.focus();
    return;
  }

  const submitButton = form.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  message.textContent = "";
  try {
    const response = await fetch("/api/" + mode, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: email.value,
        password: password.value,
        confirmPassword: confirmPassword.value,
        terms: terms.checked,
      }),
    });
    const result = await response.json();
    if (!response.ok) {
      message.textContent = result.message;
      return;
    }
    if (mode === "signup") {
      const registeredEmail = email.value;
      form.reset();
      email.value = registeredEmail;
      chooseMode("login");
      message.classList.add("success");
      message.textContent = "Account created. You can now log in.";
      password.focus();
    } else {
      window.location.href =
        location.hash === "#post" ? "/profile.html#post" : "/profile.html";
    }
  } catch {
    message.textContent =
      "Could not connect. Start the JobNow server and open localhost:3000.";
  } finally {
    submitButton.disabled = false;
  }
});
