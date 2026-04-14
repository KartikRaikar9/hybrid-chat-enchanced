import { clearAuth, getAuth, request } from "./api.js";
import { decryptMessageHybrid, encryptMessageHybrid } from "./crypto.js";

const userListElement = document.getElementById("user-list");
const chatWithElement = document.getElementById("chat-with");
const messagesElement = document.getElementById("messages");
const messageForm = document.getElementById("message-form");
const messageInput = document.getElementById("message-input");
const chatStatus = document.getElementById("chat-status");
const logoutButton = document.getElementById("logout");

const auth = getAuth();
if (!auth.token || !auth.user || !auth.keys) {
  window.location.href = "./login.html";
}

const socket = io("http://localhost:5000", {
  auth: { token: auth.token },
});

let users = [];
let selectedUser = null;

const setStatus = (message, isError = true) => {
  chatStatus.textContent = message;
  chatStatus.style.color = isError ? "#b42318" : "#117a37";
};

const escapeHtml = (text) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

const renderMessage = (plainText, isSelf, timestamp = null) => {
  const wrapper = document.createElement("article");
  wrapper.className = `message ${isSelf ? "self" : "other"}`;

  const timeText = timestamp ? new Date(timestamp).toLocaleTimeString() : "";
  wrapper.innerHTML = `<div>${escapeHtml(plainText)}</div><small>${timeText}</small>`;

  messagesElement.appendChild(wrapper);
  messagesElement.scrollTop = messagesElement.scrollHeight;
};

const fetchUsers = async () => {
  users = await request("/users");

  userListElement.innerHTML = "";
  users.forEach((u) => {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.textContent = u.username;

    if (selectedUser && selectedUser.userId === u.userId) {
      btn.classList.add("active");
    }

    btn.addEventListener("click", () => selectUser(u.userId));
    li.appendChild(btn);
    userListElement.appendChild(li);
  });
};

const decodeConversation = async (conversation) => {
  messagesElement.innerHTML = "";

  for (const message of conversation) {
    try {
      const plainText = await decryptMessageHybrid(message, auth.keys.privateKey);
      const isSelf = message.sender === auth.user.id;
      renderMessage(plainText, isSelf, message.createdAt);
    } catch (error) {
      renderMessage("[Unable to decrypt message]", false, message.createdAt);
    }
  }
};

const loadConversation = async () => {
  if (!selectedUser) return;

  const conversation = await request(`/messages/${selectedUser.userId}`);
  await decodeConversation(conversation);
};

const selectUser = async (userId) => {
  selectedUser = users.find((u) => u.userId === userId) || null;
  if (!selectedUser) return;

  chatWithElement.textContent = `Chat with ${selectedUser.username}`;
  setStatus("", false);
  await fetchUsers();
  await loadConversation();
};

messageForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!selectedUser) {
    setStatus("Please select a user first.");
    return;
  }

  const plainText = messageInput.value.trim();
  if (!plainText) return;

  try {
    const encryptedPayload = await encryptMessageHybrid(plainText, selectedUser.publicKey);

    socket.emit("secure-message", {
      receiverId: selectedUser.userId,
      ...encryptedPayload,
    });

    renderMessage(plainText, true, new Date().toISOString());

    messageInput.value = "";
    setStatus("Encrypted message sent", false);
  } catch (error) {
    setStatus("Encryption failed. Could not send message.");
  }
});

socket.on("secure-message", async (payload) => {
  try {
    const plainText = await decryptMessageHybrid(payload, auth.keys.privateKey);
    const isSelf = payload.sender === auth.user.id;

    if (selectedUser && (payload.sender === selectedUser.userId || payload.receiver === selectedUser.userId)) {
      renderMessage(plainText, isSelf, payload.createdAt);
    }
  } catch (error) {
    if (selectedUser && payload.sender === selectedUser.userId) {
      renderMessage("[Unable to decrypt message]", false, payload.createdAt);
    }
  }
});

socket.on("secure-message-sent", async (payload) => {
  if (!selectedUser || payload.receiver !== selectedUser.userId) {
    return;
  }
});

socket.on("connect", () => {
  setStatus("Connected to secure socket", false);
});

socket.on("connect_error", () => {
  setStatus("Socket connection failed");
});

logoutButton.addEventListener("click", () => {
  clearAuth();
  window.location.href = "./login.html";
});

(async () => {
  try {
    await fetchUsers();
  } catch (error) {
    setStatus(error.message || "Failed to load users");
  }
})();
