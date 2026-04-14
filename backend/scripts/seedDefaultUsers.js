require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const connectDB = require("../config/db");
const User = require("../../database/models/User");
const PublicKey = require("../../database/models/PublicKey");
const { generateRSAKeyPair } = require("../../encryption/rsa");

const defaults = [
  { username: "alice", password: "Alice@123" },
  { username: "bob", password: "Bob@123" },
];

const derivePrivateKeyEncryptionKey = (password, salt) => {
  return crypto.pbkdf2Sync(password, salt, 120000, 32, "sha256");
};

const encryptPrivateKey = (privateKeyPem, password) => {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = derivePrivateKeyEncryptionKey(password, salt);

  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  let encrypted = cipher.update(privateKeyPem, "utf8", "base64");
  encrypted += cipher.final("base64");

  return {
    encryptedPrivateKey: encrypted,
    privateKeySalt: salt.toString("base64"),
    privateKeyIv: iv.toString("base64"),
    privateKeyTag: cipher.getAuthTag().toString("base64"),
  };
};

const createUserIfMissing = async ({ username, password }) => {
  const existing = await User.findOne({ username });
  if (existing) {
    console.log(`User ${username} already exists, skipping.`);
    return;
  }

  const { publicKey, privateKey } = generateRSAKeyPair();
  const passwordHash = await bcrypt.hash(password, 12);
  const encryptedPrivateKeyBundle = encryptPrivateKey(privateKey, password);

  const user = await User.create({
    username,
    passwordHash,
    ...encryptedPrivateKeyBundle,
  });

  await PublicKey.create({
    user: user._id,
    publicKey,
  });

  console.log(`Created default user: ${username}`);
};

const run = async () => {
  try {
    await connectDB();

    for (const account of defaults) {
      // Sequential creation keeps output clear and avoids duplicate race conditions.
      await createUserIfMissing(account);
    }

    console.log("Default user seeding complete.");
    process.exit(0);
  } catch (error) {
    console.error("Failed seeding default users:", error.message);
    process.exit(1);
  }
};

run();
