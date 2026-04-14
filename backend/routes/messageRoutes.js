const express = require("express");
const authMiddleware = require("../middleware/auth");
const { getConversation } = require("../controllers/messageController");

const router = express.Router();

router.get("/:withUserId", authMiddleware, getConversation);

module.exports = router;
