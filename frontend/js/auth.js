import { request, setAuth } from "./api.js";

const registerForm = document.getElementById("register-form");
const loginForm = document.getElementById("login-form");
const status = document.getElementById("status");

const setStatus = (message, isError = true) => {
  if (!status) return;
  status.textContent = message;
  status.style.color = isError ? "#b42318" : "#117a37";
};

if (registerForm) {
  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    setStatus("Registering...", false);

    const username = document.getElementById("username").value.trim();
    const password = document.getElementById("password").value;

    try {
      await request("/auth/register", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });

      setStatus("Registration successful. Redirecting to login...", false);
      setTimeout(() => {
        window.location.href = "./login.html";
      }, 900);
    } catch (error) {
      setStatus(error.message);
    }
  });
}

if (loginForm) {
  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    setStatus("Logging in...", false);

    const username = document.getElementById("username").value.trim();
    const password = document.getElementById("password").value;

    try {
      const data = await request("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });

      setAuth(data);
      setStatus("Login successful. Redirecting...", false);
      setTimeout(() => {
        window.location.href = "./chat.html";
      }, 700);
    } catch (error) {
      setStatus(error.message);
    }
  });
}
