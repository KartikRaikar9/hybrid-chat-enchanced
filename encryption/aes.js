const crypto = require("crypto");

const generateAESKey = () => crypto.randomBytes(32);

const encryptWithAES = (plainText, aesKeyBuffer) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", aesKeyBuffer, iv);

  let encrypted = cipher.update(plainText, "utf8", "base64");
  encrypted += cipher.final("base64");

  const authTag = cipher.getAuthTag().toString("base64");

  return {
    encryptedMessage: encrypted,
    iv: iv.toString("base64"),
    authTag,
  };
};

const decryptWithAES = ({ encryptedMessage, iv, authTag }, aesKeyBuffer) => {
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    aesKeyBuffer,
    Buffer.from(iv, "base64")
  );
  decipher.setAuthTag(Buffer.from(authTag, "base64"));

  let decrypted = decipher.update(encryptedMessage, "base64", "utf8");
  decrypted += decipher.final("utf8");

  return decrypted;
};

module.exports = {
  generateAESKey,
  encryptWithAES,
  decryptWithAES,
};
