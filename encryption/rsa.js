const crypto = require("crypto");

const generateRSAKeyPair = () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: {
      type: "spki",
      format: "pem",
    },
    privateKeyEncoding: {
      type: "pkcs8",
      format: "pem",
    },
  });

  return { publicKey, privateKey };
};

const encryptAESKeyWithPublicKey = (aesKeyBuffer, publicKeyPem) => {
  return crypto.publicEncrypt(
    {
      key: publicKeyPem,
      oaepHash: "sha256",
      padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
    },
    aesKeyBuffer
  );
};

const decryptAESKeyWithPrivateKey = (encryptedAesKeyBuffer, privateKeyPem) => {
  return crypto.privateDecrypt(
    {
      key: privateKeyPem,
      oaepHash: "sha256",
      padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
    },
    encryptedAesKeyBuffer
  );
};

module.exports = {
  generateRSAKeyPair,
  encryptAESKeyWithPublicKey,
  decryptAESKeyWithPrivateKey,
};
