# User Management API Server

This is a Fastify-based Node.js server for user management, including registration, email verification, profile updates, and admin user creation. It uses PostgreSQL as the database.

## Tech Stack

*   **Runtime:** Node.js
*   **Framework:** Fastify
*   **Database:** PostgreSQL
*   **Libraries:**
    *   `@fastify/postgres`: PostgreSQL connector for Fastify.
    *   `@fastify/swagger` & `@fastify/swagger-ui`: API documentation.
    *   `bcrypt`: Password hashing.
    *   `crypto`: Token and UUID generation.
    *   `nodemailer`: Sending emails.
    *   `dotenv`: Environment variable management.
    *   `nodemon`: Development server.

## API Documentation

The API documentation is available via Swagger UI at `http://localhost:4000/documentation` when the server is running.

### Base URL
`http://localhost:4000`

### Endpoints

#### 1. Register User
**Endpoint:** `POST /users/register`
**Description:** Register a new user.

**Request Body:**
```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "securePassword123",
  "profile_picture_url": "http://example.com/pic.jpg",
  "phone": "1234567890"
}
```

**Response (201 Created):**
```json
{
  "message": "User registered successfully.",
  "userId": "uuid-string"
}
```

**Response (409 Conflict):**
```json
{
  "error": "Conflict",
  "message": "Email already exists"
}
```

---

#### 2. Send Verification Email
**Endpoint:** `POST /users/verify-email`
**Description:** Triggers sending a verification email to the user.

**Request Body:**
```json
{
  "email": "john@example.com"
}
```

**Response (200 OK):**
```json
{
  "message": "Verification email sent successfully."
}
```

**Response (400 Bad Request):**
```json
{
  "error": "Bad Request",
  "message": "Email is already verified" 
}
```

---

#### 3. Verify Email (Link)
**Endpoint:** `GET /users/verify-email`
**Description:** Validates the verification token. This is typically accessed via the link sent in the email.

**Query Parameters:**
*   `token`: The verification token string.

**Response:**
*   **Success:** Returns an HTML page confirming verification.
*   **Error:** Returns JSON error (e.g., Invalid or expired token).

---

#### 4. Resend Verification Email
**Endpoint:** `POST /users/resend-verification`
**Description:** Resends the verification email if the previous one was lost or expired.

**Request Body:**
```json
{
  "email": "john@example.com"
}
```

**Response (200 OK):**
```json
{
  "message": "Verification email sent successfully."
}
```

---

#### 5. Update User Profile (Onboarding)
**Endpoint:** `POST /users/onboarding`
**Description:** Updates user profile details after registration.

**Request Body:**
```json
{
  "userId": "uuid-string",
  "profilePicture": "http://new-image.com/pic.jpg",
  "phone": "0987654321",
  "preferences": {
    "theme": "dark",
    "notifications": { "email": false }
  }
}
```

**Response (200 OK):**
```json
{
  "message": "Profile updated successfully."
}
```

---

#### 6. Check Email Availability
**Endpoint:** `GET /users/check-email`
**Description:** Checks if an email address is available for registration.

**Query Parameters:**
*   `email`: The email address to check.

**Response (200 OK):**
```json
{
  "available": true,
  "message": "Email is available"
}
```
*OR*
```json
{
  "available": false,
  "message": "Email is already taken"
}
```

---

#### 7. Admin Create User
**Endpoint:** `POST /admin/users`
**Description:** Allows an admin to create a user directly, bypassing verification.

**Request Body:**
```json
{
  "name": "Admin User",
  "email": "admin@example.com",
  "password": "adminPassword123",
  "role": "admin",
  "status": "active"
}
```

**Response (201 Created):**
```json
{
  "message": "User created successfully by Admin.",
  "userId": "uuid-string",
  "email": "admin@example.com"
}
```
