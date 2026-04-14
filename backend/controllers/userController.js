const PublicKey = require("../../database/models/PublicKey");

exports.getUsersWithPublicKeys = async (req, res) => {
  try {
    const users = await PublicKey.find({ user: { $ne: req.user.userId } })
      .populate("user", "username")
      .sort({ updatedAt: -1 });

    const data = users
      .filter((entry) => entry.user)
      .map((entry) => ({
        userId: entry.user._id,
        username: entry.user.username,
        publicKey: entry.publicKey,
      }));

    return res.status(200).json(data);
  } catch (error) {
    return res.status(500).json({ message: "Failed to fetch users", error: error.message });
  }
};
