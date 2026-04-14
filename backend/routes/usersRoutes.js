const express = require("express");
const authMiddleware = require("../middleware/auth");
const { getUsersWithPublicKeys } = require("../controllers/userController");

const router = express.Router();

router.get("/", authMiddleware, getUsersWithPublicKeys);

module.exports = router;
