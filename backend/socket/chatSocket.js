const jwt = require("jsonwebtoken");
const Message = require("../../database/models/Message");

const registerSocketHandlers = (io) => {
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;

    if (!token) {
      return next(new Error("Unauthorized"));
    }

    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      socket.user = payload;
      return next();
    } catch (error) {
      return next(new Error("Invalid token"));
    }
  });

  io.on("connection", (socket) => {
    const userRoom = socket.user.userId;
    socket.join(userRoom);

    socket.on("secure-message", async (payload) => {
      try {
        const {
          receiverId,
          encryptedMessage,
          encryptedAesKey,
          iv,
          authTag,
        } = payload;

        if (!receiverId || !encryptedMessage || !encryptedAesKey || !iv || !authTag) {
          return;
        }

        const saved = await Message.create({
          sender: socket.user.userId,
          receiver: receiverId,
          encryptedMessage,
          encryptedAesKey,
          iv,
          authTag,
        });

        const outbound = {
          _id: saved._id,
          sender: socket.user.userId,
          receiver: receiverId,
          encryptedMessage,
          encryptedAesKey,
          iv,
          authTag,
          createdAt: saved.createdAt,
        };

        io.to(receiverId).emit("secure-message", outbound);
        socket.emit("secure-message-sent", outbound);
      } catch (error) {
        socket.emit("secure-error", { message: "Failed to deliver secure message" });
      }
    });

    socket.on("disconnect", () => {
      // socket disconnected
    });
  });
};

module.exports = registerSocketHandlers;
