# Secure Chat Application using Hybrid Cryptography (RSA + AES)

A complete client-server secure chat application with:
- User registration/login
- RSA key pair generation per user
- Public key exchange
- AES per-message encryption
- RSA encryption of AES keys
- Real-time encrypted chat using Socket.IO
- MongoDB persistence for users, public keys, and encrypted messages

## Project Structure

```text
SecureChatApp
|
|-- frontend
|   |-- index.html
|   |-- login.html
|   |-- register.html
|   |-- chat.html
|   |-- styles.css
|   `-- js
|       |-- api.js
|       |-- auth.js
|       |-- chat.js
|       `-- crypto.js
|
|-- backend
|   |-- server.js
|   |-- .env.example
|   |-- package.json
|   |-- config
|   |   `-- db.js
|   |-- routes
|   |   |-- authRoutes.js
|   |   |-- usersRoutes.js
|   |   `-- messageRoutes.js
|   |-- controllers
|   |   |-- authController.js
|   |   |-- userController.js
|   |   `-- messageController.js
|   |-- middleware
|   |   `-- auth.js
|   `-- socket
|       `-- chatSocket.js
|
|-- encryption
|   |-- rsa.js
|   `-- aes.js
|
`-- database
    `-- models
        |-- User.js
        |-- PublicKey.js
        `-- Message.js
```

## Encryption Flow Implemented

1. On registration, backend generates RSA key pair.
2. Public key is stored in `PublicKeys` collection.
3. Private key is encrypted using password-derived key (PBKDF2 + AES-256-GCM) and stored securely.
4. On login, credentials are verified and decrypted private key is returned to the authenticated client.
5. Sender selects receiver public key.
6. Sender generates new AES-256 session key per message.
7. Message is encrypted with AES-GCM.
8. AES key is encrypted with receiver RSA public key.
9. Encrypted payload is sent over Socket.IO.
10. Receiver decrypts AES key using private RSA key.
11. Receiver decrypts message using decrypted AES key.

## Database Collections

- `Users`: account data and encrypted private key bundle
- `PublicKeys`: user public keys
- `Messages`: encrypted message payloads

## Prerequisites

- Node.js 18+
- MongoDB local instance (or MongoDB Atlas URI)
- Any static file server for frontend (VS Code Live Server extension or similar)

## Backend Setup

1. Open terminal in `SecureChatApp/backend`
2. Install dependencies:

```bash
npm install
```

3. Create `.env` from `.env.example` and set values:

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/secure-chat-db
JWT_SECRET=replace_with_strong_secret
FRONTEND_ORIGIN=http://127.0.0.1:5500
```

4. Run backend:

```bash
npm run dev
```

Backend runs at `http://localhost:5000`.

## Frontend Setup

You can run frontend with VS Code Live Server:

1. Open `SecureChatApp/frontend`
2. Start Live Server (default `http://127.0.0.1:5500`)
3. Open `index.html`

Or run any static server from `frontend` folder.

## How to Test Chat

1. Register two users.
2. Login in two separate browser sessions (normal + incognito).
3. Select user in sidebar and send messages.
4. Messages are transmitted and stored only in encrypted form on server/database.

## API Endpoints

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/users` (auth required)
- `GET /api/messages/:withUserId` (auth required)

## Security Notes

- Passwords are hashed with bcrypt.
- Private RSA keys are encrypted at rest using AES-GCM with PBKDF2 derived key.
- Chat payloads use hybrid encryption with RSA-OAEP + AES-256-GCM.
- Use HTTPS in production and rotate JWT secret.
- Add rate limiting and stronger audit logging for production deployments.
