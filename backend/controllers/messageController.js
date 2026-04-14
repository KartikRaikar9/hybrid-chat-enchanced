const Message = require("../../database/models/Message");

exports.getConversation = async (req, res) => {
  try {
    const { withUserId } = req.params;

    if (!withUserId) {
      return res.status(400).json({ message: "withUserId is required" });
    }

    const messages = await Message.find({
      $or: [
        { sender: req.user.userId, receiver: withUserId },
        { sender: withUserId, receiver: req.user.userId },
      ],
    }).sort({ createdAt: 1 });

    return res.status(200).json(messages);
  } catch (error) {
    return res.status(500).json({ message: "Failed to load messages", error: error.message });
  }
};
