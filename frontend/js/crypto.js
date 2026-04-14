const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const bytesToHex = (buffer) => {
  const bytes = new Uint8Array(buffer);
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
};

const pemToArrayBuffer = (pem) => {
  const base64 = pem
    .replace(/-----BEGIN[^-]+-----/g, "")
    .replace(/-----END[^-]+-----/g, "")
    .replace(/\s+/g, "");

  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes.buffer;
};

const arrayBufferToBase64 = (buffer) => {
  const bytes = new Uint8Array(buffer);
  let binary = "";

  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });

  return btoa(binary);
};

const base64ToArrayBuffer = (base64) => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes.buffer;
};

export const importPublicKey = async (publicKeyPem) => {
  return crypto.subtle.importKey(
    "spki",
    pemToArrayBuffer(publicKeyPem),
    {
      name: "RSA-OAEP",
      hash: "SHA-256",
    },
    false,
    ["encrypt"]
  );
};

export const importPrivateKey = async (privateKeyPem) => {
  return crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(privateKeyPem),
    {
      name: "RSA-OAEP",
      hash: "SHA-256",
    },
    false,
    ["decrypt"]
  );
};

export const fingerprintText = async (text) => {
  const data = textEncoder.encode(text);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return bytesToHex(digest);
};

export const encryptMessageHybrid = async (
  plainText,
  receiverPublicKeyPem,
  { aesMode = 256 } = {}
) => {
  const keyLength = Number(aesMode);
  const aesKey = await crypto.subtle.generateKey(
    {
      name: "AES-GCM",
      length: keyLength,
    },
    true,
    ["encrypt", "decrypt"]
  );

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encryptedBuffer = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      tagLength: 128,
    },
    aesKey,
    textEncoder.encode(plainText)
  );

  const encryptedBytes = new Uint8Array(encryptedBuffer);
  const tagBytes = encryptedBytes.slice(encryptedBytes.length - 16);
  const cipherBytes = encryptedBytes.slice(0, encryptedBytes.length - 16);

  const rawAesKey = await crypto.subtle.exportKey("raw", aesKey);
  const publicKey = await importPublicKey(receiverPublicKeyPem);
  const encryptedAesKey = await crypto.subtle.encrypt(
    {
      name: "RSA-OAEP",
    },
    publicKey,
    rawAesKey
  );

  const sessionKeyFingerprint = await fingerprintText(arrayBufferToBase64(rawAesKey));

  return {
    encryptedMessage: arrayBufferToBase64(cipherBytes.buffer),
    encryptedAesKey: arrayBufferToBase64(encryptedAesKey),
    iv: arrayBufferToBase64(iv.buffer),
    authTag: arrayBufferToBase64(tagBytes.buffer),
    metadata: {
      aesMode: keyLength,
      sessionKey: arrayBufferToBase64(rawAesKey),
      sessionKeyFingerprint,
      receiverKeyFingerprint: await fingerprintText(receiverPublicKeyPem),
      plaintextSize: plainText.length,
      ciphertextSize: cipherBytes.byteLength,
    },
  };
};

export const decryptMessageHybrid = async (payload, privateKeyPem) => {
  const privateKey = await importPrivateKey(privateKeyPem);

  const decryptedAesKeyBuffer = await crypto.subtle.decrypt(
    {
      name: "RSA-OAEP",
    },
    privateKey,
    base64ToArrayBuffer(payload.encryptedAesKey)
  );

  const aesKey = await crypto.subtle.importKey(
    "raw",
    decryptedAesKeyBuffer,
    { name: "AES-GCM" },
    false,
    ["decrypt"]
  );

  const cipherBytes = new Uint8Array(base64ToArrayBuffer(payload.encryptedMessage));
  const tagBytes = new Uint8Array(base64ToArrayBuffer(payload.authTag));

  const merged = new Uint8Array(cipherBytes.length + tagBytes.length);
  merged.set(cipherBytes, 0);
  merged.set(tagBytes, cipherBytes.length);

  const decryptedBuffer = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: new Uint8Array(base64ToArrayBuffer(payload.iv)),
      tagLength: 128,
    },
    aesKey,
    merged.buffer
  );

  return textDecoder.decode(decryptedBuffer);
};
