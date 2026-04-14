import { clearAuth, getAuth, request } from "./api.js";
import { decryptMessageHybrid, encryptMessageHybrid, fingerprintText } from "./crypto.js";

const userListElement = document.getElementById("user-list");
const chatWithElement = document.getElementById("chat-with");
const chatStatusLine = document.getElementById("chat-status-line");
const messagesElement = document.getElementById("messages");
const messageForm = document.getElementById("message-form");
const messageInput = document.getElementById("message-input");
const chatStatus = document.getElementById("chat-status");
const logoutButton = document.getElementById("logout");
const encryptionModeSelect = document.getElementById("encryption-mode");
const encryptionStatusBadge = document.getElementById("encryption-status-badge");
const visualPlaintext = document.getElementById("visual-plaintext");
const visualCiphertext = document.getElementById("visual-ciphertext");
const visualEncryptedKey = document.getElementById("visual-encrypted-key");
const cryptoDashboard = document.getElementById("crypto-dashboard");
const securityScoreValue = document.getElementById("security-score-value");
const securityScoreFill = document.getElementById("security-score-fill");
const securityScoreLabel = document.getElementById("security-score-label");

const auth = getAuth();
if (!auth.token || !auth.user || !auth.keys) {
  window.location.href = "./login.html";
}

const socket = io("http://localhost:5000", {
  auth: { token: auth.token },
});

let users = [];
let selectedUser = null;
let dashboardState = {
  status: "Waiting for key exchange.",
  encryptionStatus: "Idle",
  aesMode: 256,
  plaintextSize: 0,
  ciphertextSize: 0,
  encryptionTimeMs: 0,
  decryptionTimeMs: 0,
  sessionKey: "",
  sessionKeyFingerprint: "",
  receiverKeyFingerprint: "",
  currentUserFingerprint: "",
  currentPrivateFingerprint: "",
  selectedUserFingerprint: "",
};

const setStatus = (message, isError = true) => {
  chatStatus.textContent = message;
  chatStatus.style.color = isError ? "#b42318" : "#117a37";
};

const escapeHtml = (text) =>
  String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

const shortHash = (value) => (value ? `${value.slice(0, 12)}…${value.slice(-12)}` : "—");

const shortKey = (value) => {
  if (!value) return "—";
  const flattened = value.replace(/\s+/g, " ").trim();
  return flattened.length > 180 ? `${flattened.slice(0, 180)}…` : flattened;
};

const setVisualization = (trace) => {
  visualPlaintext.textContent = trace.plaintext || "Type a message to see the flow.";
  visualCiphertext.textContent = trace.ciphertext || "No ciphertext yet.";
  visualEncryptedKey.textContent = trace.encryptedAesKey || "No wrapped key yet.";
  encryptionStatusBadge.textContent = trace.encryptionStatus || "Idle";
};

const calculateSecurityScore = () => {
  const modeScore = { 128: 62, 192: 78, 256: 94 }[dashboardState.aesMode] || 0;
  const keyCoverage = selectedUser ? 8 : 0;
  const traceHealth = dashboardState.sessionKey ? 8 : 0;
  const exchangeHealth = dashboardState.receiverKeyFingerprint ? 8 : 0;
  const integrity = dashboardState.encryptionTimeMs >= 0 ? 5 : 0;
  return Math.min(100, modeScore + keyCoverage + traceHealth + exchangeHealth + integrity);
};

const renderSecurityScore = () => {
  const score = calculateSecurityScore();
  securityScoreValue.textContent = score;
  securityScoreFill.style.width = `${score}%`;

  if (score >= 85) {
    securityScoreFill.className = "score-meter__fill score-meter__fill--high";
    securityScoreLabel.textContent = "Strong encryption posture for the current session.";
  } else if (score >= 70) {
    securityScoreFill.className = "score-meter__fill score-meter__fill--medium";
    securityScoreLabel.textContent = "Good posture. AES mode and key exchange are active.";
  } else {
    securityScoreFill.className = "score-meter__fill score-meter__fill--low";
    securityScoreLabel.textContent = "Select a user and complete the key exchange to raise the score.";
  }
};

const renderDashboard = () => {
  const mode = dashboardState.aesMode;
  const dashboardItems = [
    ["Encryption Status", dashboardState.encryptionStatus],
    ["AES Mode", `AES-${mode}`],
    ["Current User Public Key Fingerprint", shortHash(dashboardState.currentUserFingerprint)],
    ["Current User Private Key Fingerprint", shortHash(dashboardState.currentPrivateFingerprint)],
    ["Selected User Public Key Fingerprint", shortHash(dashboardState.selectedUserFingerprint)],
    ["Session AES Key", shortHash(dashboardState.sessionKey)],
    ["Session AES Key Fingerprint", shortHash(dashboardState.sessionKeyFingerprint)],
    ["Wrapped AES Key Fingerprint", shortHash(dashboardState.receiverKeyFingerprint)],
    ["Plaintext Size", `${dashboardState.plaintextSize} bytes`],
    ["Ciphertext Size", `${dashboardState.ciphertextSize} bytes`],
    ["Encryption Time", `${dashboardState.encryptionTimeMs.toFixed(2)} ms`],
    ["Decryption Time", `${dashboardState.decryptionTimeMs.toFixed(2)} ms`],
  ];

  const keyVault = `
    <div class="dashboard-keys">
      <details open class="key-block">
        <summary>Current User Public Key</summary>
        <pre>${escapeHtml(shortKey(auth.keys.publicKey))}</pre>
      </details>
      <details class="key-block">
        <summary>Current User Private Key</summary>
        <pre>${escapeHtml(shortKey(auth.keys.privateKey))}</pre>
      </details>
      <details class="key-block">
        <summary>Selected Peer Public Key</summary>
        <pre>${escapeHtml(shortKey(selectedUser?.publicKey))}</pre>
      </details>
    </div>`;

  cryptoDashboard.innerHTML = `${dashboardItems
    .map(
      ([label, value]) => `
        <div class="dashboard-row">
          <span>${escapeHtml(label)}</span>
          <strong>${escapeHtml(value || "—")}</strong>
        </div>`
    )
    .join("")}${keyVault}`;

  chatStatusLine.textContent = dashboardState.status;
  renderSecurityScore();
};

const setDashboardState = (updates) => {
  dashboardState = {
    ...dashboardState,
    ...updates,
  };
  renderDashboard();
  setVisualization({
    plaintext: dashboardState.plaintextPreview,
    ciphertext: dashboardState.ciphertextPreview,
    encryptedAesKey: dashboardState.encryptedKeyPreview,
    encryptionStatus: dashboardState.encryptionStatus,
  });
};

const renderMessage = (plainText, isSelf, timestamp = null, meta = {}) => {
  const wrapper = document.createElement("article");
  wrapper.className = `message ${isSelf ? "self" : "other"}`;

  const timeText = timestamp ? new Date(timestamp).toLocaleTimeString() : "";
  const metaText = meta.mode ? `AES-${meta.mode} · ${meta.encryptionTimeMs?.toFixed(2) || 0} ms` : "Encrypted";

  wrapper.innerHTML = `
    <div>${escapeHtml(plainText)}</div>
    <small>${escapeHtml(timeText)}${timeText ? " · " : ""}${escapeHtml(metaText)}</small>
  `;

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
    const start = performance.now();
    try {
      const plainText = await decryptMessageHybrid(message, auth.keys.privateKey);
      const decryptDuration = performance.now() - start;
      const isSelf = message.sender === auth.user.id;
      renderMessage(plainText, isSelf, message.createdAt, {
        mode: encryptionModeSelect.value,
        encryptionTimeMs: decryptDuration,
      });

      setDashboardState({
        encryptionStatus: "Conversation decrypted",
        decryptionTimeMs: decryptDuration,
      });
    } catch (error) {
      renderMessage("[Unable to decrypt message]", false, message.createdAt);
      setDashboardState({
        encryptionStatus: "Decryption failed for one message",
      });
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

  const currentPublicFingerprint = await fingerprintText(auth.keys.publicKey);
  const currentPrivateFingerprint = await fingerprintText(auth.keys.privateKey);
  const selectedUserFingerprint = await fingerprintText(selectedUser.publicKey);

  chatWithElement.textContent = `Chat with ${selectedUser.username}`;
  setStatus("", false);

  setDashboardState({
    status: `Key exchange ready with ${selectedUser.username}.`,
    encryptionStatus: "Receiver public key loaded",
    currentUserFingerprint: currentPublicFingerprint,
    currentPrivateFingerprint,
    selectedUserFingerprint,
    receiverKeyFingerprint: selectedUserFingerprint,
    aesMode: Number(encryptionModeSelect.value),
    plaintextPreview: "",
    ciphertextPreview: "",
    encryptedKeyPreview: "",
    sessionKey: "",
    sessionKeyFingerprint: "",
    plaintextSize: 0,
    ciphertextSize: 0,
    encryptionTimeMs: 0,
    decryptionTimeMs: 0,
  });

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
    const aesMode = Number(encryptionModeSelect.value);
    const start = performance.now();
    const encryptedPayload = await encryptMessageHybrid(plainText, selectedUser.publicKey, {
      aesMode,
    });
    const encryptionTimeMs = performance.now() - start;

    socket.emit("secure-message", {
      receiverId: selectedUser.userId,
      ...encryptedPayload,
    });

    setDashboardState({
      status: `Encrypted and sent to ${selectedUser.username}.`,
      encryptionStatus: "Plaintext → AES ciphertext → RSA wrapped key",
      aesMode,
      plaintextPreview: plainText,
      ciphertextPreview: encryptedPayload.encryptedMessage,
      encryptedKeyPreview: encryptedPayload.encryptedAesKey,
      sessionKey: encryptedPayload.metadata.sessionKey,
      sessionKeyFingerprint: encryptedPayload.metadata.sessionKeyFingerprint,
      receiverKeyFingerprint: encryptedPayload.metadata.receiverKeyFingerprint,
      plaintextSize: encryptedPayload.metadata.plaintextSize,
      ciphertextSize: encryptedPayload.metadata.ciphertextSize,
      encryptionTimeMs,
    });

    setVisualization({
      plaintext: plainText,
      ciphertext: encryptedPayload.encryptedMessage,
      encryptedAesKey: encryptedPayload.encryptedAesKey,
      encryptionStatus: `AES-${aesMode} encrypted in ${encryptionTimeMs.toFixed(2)} ms`,
    });

    renderMessage(plainText, true, new Date().toISOString(), {
      mode: aesMode,
      encryptionTimeMs,
    });

    messageInput.value = "";
    setStatus("Encrypted message sent", false);
  } catch (error) {
    setStatus("Encryption failed. Could not send message.");
    setDashboardState({
      encryptionStatus: "Encryption failed",
    });
  }
});

encryptionModeSelect.addEventListener("change", async () => {
  if (!selectedUser) {
    setDashboardState({
      aesMode: Number(encryptionModeSelect.value),
      status: "Select a user to visualize the key exchange.",
    });
    return;
  }

  const currentPublicFingerprint = await fingerprintText(auth.keys.publicKey);
  const currentPrivateFingerprint = await fingerprintText(auth.keys.privateKey);
  const selectedUserFingerprint = await fingerprintText(selectedUser.publicKey);

  setDashboardState({
    aesMode: Number(encryptionModeSelect.value),
    status: `Switched visualization to AES-${encryptionModeSelect.value}.`,
    currentUserFingerprint: currentPublicFingerprint,
    currentPrivateFingerprint,
    selectedUserFingerprint,
    receiverKeyFingerprint: selectedUserFingerprint,
    encryptionStatus: `AES-${encryptionModeSelect.value} mode selected`,
  });
});

socket.on("secure-message", async (payload) => {
  try {
    const start = performance.now();
    const plainText = await decryptMessageHybrid(payload, auth.keys.privateKey);
    const decryptionTimeMs = performance.now() - start;
    const isSelf = payload.sender === auth.user.id;

    if (selectedUser && (payload.sender === selectedUser.userId || payload.receiver === selectedUser.userId)) {
      renderMessage(plainText, isSelf, payload.createdAt, {
        mode: Number(encryptionModeSelect.value),
        encryptionTimeMs: decryptionTimeMs,
      });

      setDashboardState({
        encryptionStatus: "Incoming encrypted payload decrypted",
        decryptionTimeMs,
        plaintextPreview: plainText,
      });
    }
  } catch (error) {
    if (selectedUser && payload.sender === selectedUser.userId) {
      renderMessage("[Unable to decrypt message]", false, payload.createdAt);
      setDashboardState({
        encryptionStatus: "Incoming payload could not be decrypted",
      });
    }
  }
});

socket.on("connect", async () => {
  setStatus("Connected to secure socket", false);
  setDashboardState({
    status: "Socket connected. Waiting for key exchange.",
    encryptionStatus: "Socket connection established",
  });

  const currentPublicFingerprint = await fingerprintText(auth.keys.publicKey);
  const currentPrivateFingerprint = await fingerprintText(auth.keys.privateKey);
  setDashboardState({
    currentUserFingerprint: currentPublicFingerprint,
    currentPrivateFingerprint,
  });
});

socket.on("connect_error", () => {
  setStatus("Socket connection failed");
  setDashboardState({
    status: "Socket connection failed.",
    encryptionStatus: "Socket unavailable",
  });
});

logoutButton.addEventListener("click", () => {
  clearAuth();
  window.location.href = "./login.html";
});

(async () => {
  try {
    setDashboardState({
      aesMode: Number(encryptionModeSelect.value),
      encryptionStatus: "Idle",
      plaintextPreview: "",
      ciphertextPreview: "",
      encryptedKeyPreview: "",
    });
    await fetchUsers();
  } catch (error) {
    setStatus(error.message || "Failed to load users");
    setDashboardState({
      status: error.message || "Failed to load users",
    });
  }
})();
