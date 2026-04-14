const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const User = require("../../database/models/User");
const PublicKey = require("../../database/models/PublicKey");
const { generateRSAKeyPair } = require("../../encryption/rsa");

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

const decryptPrivateKey = ({ encryptedPrivateKey, privateKeySalt, privateKeyIv, privateKeyTag }, password) => {
  const key = derivePrivateKeyEncryptionKey(password, Buffer.from(privateKeySalt, "base64"));
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(privateKeyIv, "base64"));
  decipher.setAuthTag(Buffer.from(privateKeyTag, "base64"));

  let decrypted = decipher.update(encryptedPrivateKey, "base64", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
};

const createToken = (user) => {
  return jwt.sign(
    {
      userId: user._id,
      username: user.username,
    },
    process.env.JWT_SECRET,
    { expiresIn: "12h" }
  );
};

exports.register = async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ message: "Username and password are required" });
    }

    const existing = await User.findOne({ username });
    if (existing) {
      return res.status(409).json({ message: "Username already exists" });
    }

    const { publicKey, privateKey } = generateRSAKeyPair();
    const encryptedPrivateKeyBundle = encryptPrivateKey(privateKey, password);
    const passwordHash = await bcrypt.hash(password, 12);

    const user = await User.create({
      username,
      passwordHash,
      ...encryptedPrivateKeyBundle,
    });

    await PublicKey.create({
      user: user._id,
      publicKey,
    });

    return res.status(201).json({
      message: "Registration successful",
    });
  } catch (error) {
    return res.status(500).json({ message: "Registration failed", error: error.message });
  }
};

exports.login = async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ message: "Username and password are required" });
    }

    const user = await User.findOne({ username });
    if (!user) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const publicKeyDoc = await PublicKey.findOne({ user: user._id });
    const token = createToken(user);

    // The private key remains encrypted at rest and is only decrypted after password verification.
    const privateKey = decryptPrivateKey(
      {
        encryptedPrivateKey: user.encryptedPrivateKey,
        privateKeySalt: user.privateKeySalt,
        privateKeyIv: user.privateKeyIv,
        privateKeyTag: user.privateKeyTag,
      },
      password
    );

    return res.status(200).json({
      token,
      user: {
        id: user._id,
        username: user.username,
      },
      keys: {
        publicKey: publicKeyDoc.publicKey,
        privateKey,
      },
    });
  } catch (error) {
    return res.status(500).json({ message: "Login failed", error: error.message });
  }
};
