const fastify = require("fastify")({ logger: true });
const bcrypt = require("bcrypt");
const crypto = require("crypto");
const nodemailer = require("nodemailer");

const MY_EMAIL = "mfbiscuit0@gmail.com"; 
const MY_APP_PASSWORD = "dnlg pkbw mzpn eckq"; 

const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 465,
  secure: true, 
  auth: {
    user: MY_EMAIL,
    pass: MY_APP_PASSWORD,
  },
});

const start = async () => {
  try {
    await fastify.register(require("@fastify/postgres"), {
      connectionString: "postgres://postgres:admin@localhost:5432/task"
    });

    await fastify.register(require("@fastify/swagger"), {
      openapi: {
        info: { title: "User Management API", version: "1.0.0" },
        servers: [{ url: "http://localhost:4000" }],
      },
    });

    await fastify.register(require("@fastify/swagger-ui"), {
      routePrefix: "/documentation",
      staticCSP: true,
      transformStaticCSP: (header) => header,
    });


    // ROUTE 1: REGISTER
fastify.post("/users/register", {
      schema: {
        description: "Register a new user (Database only)",
        tags: ["User"],
        body: {
          type: "object",
          required: ["name", "email", "password"],
          properties: {
            name: { type: "string" },
            email: { type: "string" }, 
            password: { type: "string", minLength: 8 },
            profile_picture_url: { type: "string" },
            phone: { type: "string" },
          },
        },
        response: {
          201: {
            type: "object",
            properties: { 
              message: { type: "string" }, 
              userId: { type: "string" } 
            },
          },
          409: {
            type: "object",
            properties: { error: { type: "string" }, message: { type: "string" } }
          }
        },
      },
    }, async (request, reply) => {
      const { name, email, password, profile_picture_url, phone } = request.body;

      try {
        const checkUser = await fastify.pg.query("SELECT id FROM users WHERE email = $1", [email]);
        if (checkUser.rows.length > 0) {
          return reply.code(409).send({ error: "Conflict", message: "Email already exists" });
        }

        const passwordHash = await bcrypt.hash(password, 10);
        const externalCode = crypto.randomUUID(); 
        
        const preferences = {
          theme: "light",
          notifications: { email: true, push: true },
          language: "en"
        };
        const result = await fastify.pg.query(
          `INSERT INTO users 
          (name, email, password_hash, externalCode, email_verification_token, email_token_expiry, status, profile_picture_url, phone, preferences) 
          VALUES ($1, $2, $3, $4, NULL, NULL, 'inactive', $5, $6, $7) 
          RETURNING id`,
          [
            name, 
            email, 
            passwordHash, 
            externalCode, 
            profile_picture_url || null, 
            phone || null,
            preferences                
          ]
        );

        // 4. Return Success
        return reply.code(201).send({ 
          message: "User registered successfully.", 
          userId: result.rows[0].id 
        });

      } catch (err) {
        request.log.error(err);
        return reply.code(500).send({ error: "Internal Server Error", message: err.message });
      }
    });

    // Route 2: Verify Email
fastify.post("/users/verify-email", {
      schema: {
        description: "Send verification email (Only if not sent yet)",
        tags: ["User"],
        body: {
          type: "object",
          required: ["email"],
          properties: { email: { type: "string", format: "email" } }
        },
        response: {
          200: { type: "object", properties: { message: { type: "string" } } },
          400: { type: "object", properties: { error: { type: "string" }, message: { type: "string" } } }
        }
      }
    }, async (request, reply) => {
      const { email } = request.body;

      try {
        const result = await fastify.pg.query(
          "SELECT id, name, is_email_verified, email_verification_token FROM users WHERE email = $1",
          [email]
        );

        if (result.rows.length === 0) return reply.code(404).send({ error: "Not Found", message: "User not found" });

        const user = result.rows[0];

        if (user.is_email_verified) {
          return reply.code(400).send({ error: "Bad Request", message: "Email is already verified" });
        }

        if (user.email_verification_token) {
           return reply.code(400).send({ error: "Bad Request", message: "Verification token is already sent. Please check your email." });
        }

        const token = crypto.randomBytes(32).toString("hex");
        const tokenExpiry = new Date();
        tokenExpiry.setHours(tokenExpiry.getHours() + 24);

        await fastify.pg.query(
          "UPDATE users SET email_verification_token = $1, email_token_expiry = $2 WHERE id = $3", 
          [token, tokenExpiry, user.id]
        );

        const verificationLink = `http://localhost:4000/users/verify-email?token=${token}`;
        
        await transporter.sendMail({
          from: `"My App Support" <${MY_EMAIL}>`,
          to: email,
          subject: "Verify Your Account",
          html: `
            <h3>Hello ${user.name},</h3>
            <p>Click here to verify:</p>
            <a href="${verificationLink}">Verify Email</a>
          `,
        });

        return reply.code(200).send({ message: "Verification email sent successfully." });

      } catch (err) {
        request.log.error(err);
        return reply.code(500).send({ error: "Error", message: err.message });
      }
    });

    fastify.get("/users/verify-email", {
      schema: {
        description: "Validate the token (Browser Link)",
        tags: ["User"],
        querystring: {
          type: "object",
          required: ["token"],
          properties: { token: { type: "string" } }
        }
      }
    }, async (request, reply) => {
      const { token } = request.query;

      try {
        const result = await fastify.pg.query(
          "SELECT id, email_token_expiry, is_email_verified FROM users WHERE email_verification_token = $1",
          [token]
        );

        if (result.rows.length === 0) {
          return reply.code(400).send({ error: "Invalid", message: "Invalid or used token" });
        }

        const user = result.rows[0];
        if (new Date() > new Date(user.email_token_expiry)) {
          return reply.code(400).send({ error: "Expired", message: "Token has expired" });
        }

        await fastify.pg.query(
          `UPDATE users SET status = 'active', is_email_verified = TRUE, email_verification_token = NULL, email_token_expiry = NULL WHERE id = $1`,
          [user.id]
        );

        reply.type('text/html').send(`
          <script>
            alert("Success! Your email is verified and account is ACTIVE.");
            window.close(); // Optional: Try to close tab
          </script>
          <h1>Verification Complete</h1>
        `);

      } catch (err) {
        request.log.error(err);
        return reply.code(500).send({ error: "Error", message: err.message });
      }
    });

    // Route 3 : Resend Verification
    fastify.post("/users/resend-verification", {
      schema: {
        description: "Send verification email (Allowed for Active users too)",
        tags: ["User"],
        body: {
          type: "object",
          required: ["email"],
          properties: {
            email: { type: "string", format: "email" }
          }
        },
        response: {
          200: {
            type: "object",
            properties: { message: { type: "string" } }
          },
          400: {
            type: "object",
            properties: { error: { type: "string" }, message: { type: "string" } }
          },
          404: {
            type: "object",
            properties: { error: { type: "string" }, message: { type: "string" } }
          }
        }
      }
    }, async (request, reply) => {
      const { email } = request.body;

      try {
        const result = await fastify.pg.query(
          "SELECT id, name, is_email_verified, email_verification_token FROM users WHERE email = $1",
          [email]
        );

        if (result.rows.length === 0) {
          return reply.code(404).send({ error: "Not Found", message: "User not found" });
        }
        const user = result.rows[0];
        if (user.email_verification_token) {
           return reply.code(400).send({ 
             error: "Bad Request", 
             message: "Verification token is already sent. Please check your email." 
           });
        }

        // 3. Generate New Token (Since no token exists)
        const token = crypto.randomBytes(32).toString("hex");
        const tokenExpiry = new Date();
        tokenExpiry.setHours(tokenExpiry.getHours() + 24);

        // 4. Update Database
        await fastify.pg.query(
          "UPDATE users SET email_verification_token = $1, email_token_expiry = $2 WHERE id = $3", 
          [token, tokenExpiry, user.id]
        );

        const verificationLink = `http://localhost:4000/users/verify-email?token=${token}`;        
        await transporter.sendMail({
          from: `"My App Support" <${MY_EMAIL}>`,
          to: email,
          subject: "Verification Link",
          html: `
            <h3>Hello ${user.name},</h3>
            <p>You requested a verification link (Status: ${user.is_email_verified ? 'Active' : 'Inactive'}).</p>
            <p>Please click below:</p>
            <a href="${verificationLink}" style="padding: 10px 20px; background-color: blue; color: white; text-decoration: none;">Verify Email</a>
            <br/><br/>
            <p>Or copy this link: ${verificationLink}</p>
          `,
        });

        request.log.info(`Verification email sent to ${email}`);
        return reply.code(200).send({ message: "Verification email sent successfully." });

      } catch (err) {
        request.log.error(err);
        return reply.code(500).send({ error: "Internal Server Error", message: err.message });
      }
    });

    // Route 4 : Update User Profile (Onboarding) 
    fastify.post("/users/onboarding", {
      schema: {
        description: "Update user profile details (Onboarding)",
        tags: ["User"],
        body: {
          type: "object",
          required: ["userId"], 
          properties: {
            userId: { type: "string", format: "uuid" },
            profilePicture: { type: "string" }, 
            phone: { type: "string" },         
            preferences: { type: "object" }    
          }
        },
        response: {
          200: {
            type: "object",
            properties: { message: { type: "string" } }
          },
          404: {
             type: "object",
             properties: { error: { type: "string" }, message: { type: "string" } }
          }
        }
      }
    }, async (request, reply) => {
      const { userId, profilePicture, phone, preferences } = request.body;

      try {
        const checkUser = await fastify.pg.query("SELECT id FROM users WHERE id = $1", [userId]);
        
        if (checkUser.rows.length === 0) {
          return reply.code(404).send({ error: "Not Found", message: "User not found" });
        }
        await fastify.pg.query(
          `UPDATE users
           SET profile_picture_url = COALESCE($1, profile_picture_url),
               phone = COALESCE($2, phone),
               preferences = COALESCE($3, preferences),
               updated_at = NOW()
           WHERE id = $4`,
          [
            profilePicture || null, 
            phone || null, 
            preferences || null, 
            userId
          ]
        );

        return reply.code(200).send({ message: "Profile updated successfully." });

      } catch (err) {
        request.log.error(err);
        return reply.code(500).send({ error: "Internal Server Error", message: err.message });
      }
    });

    // Route 5 : Check Email Availability
    fastify.get("/users/check-email", {
      schema: {
        description: "Check if an email is available for registration",
        tags: ["User"],
        querystring: {
          type: "object",
          required: ["email"],
          properties: {
            email: { type: "string", format: "email" }
          }
        },
        response: {
          200: {
            type: "object",
            properties: {
              available: { type: "boolean" },
              message: { type: "string" }
            }
          }
        }
      }
    }, async (request, reply) => {
      const { email } = request.query;

      try {
        const result = await fastify.pg.query(
          "SELECT id FROM users WHERE email = $1",
          [email]
        );

        const isAvailable = result.rows.length === 0;

        return reply.code(200).send({
          available: isAvailable,
          message: isAvailable ? "Email is available" : "Email is already taken"
        });

      } catch (err) {
        request.log.error(err);
        return reply.code(500).send({ error: "Internal Server Error", message: err.message });
      }
    });


    fastify.post("/admin/users", {
      schema: {
        description: "Admin: Create user directly (Bypasses verification)",
        tags: ["Admin"],
        body: {
          type: "object",
          required: ["name", "email"],
          properties: {
            name: { type: "string" },
            email: { type: "string", format: "email" },
            password: { type: "string", minLength: 8 },
            role: { type: "string", enum: ["user", "admin", "moderator"] },
            status: { type: "string", enum: ["active", "inactive", "suspended"] }
          }
        },
        response: {
          201: {
            type: "object",
            properties: { 
              message: { type: "string" }, 
              userId: { type: "string" },
              email: { type: "string" }
            }
          },
          409: {
            type: "object",
            properties: { error: { type: "string" }, message: { type: "string" } }
          }
        }
      }
    }, async (request, reply) => {
      const { 
        name, 
        email, 
        password = "TempPass123!", 
        role = "user", 
        status = "active" 
      } = request.body;

      try {
        const checkUser = await fastify.pg.query("SELECT id FROM users WHERE email = $1", [email]);
        if (checkUser.rows.length > 0) {
          return reply.code(409).send({ error: "Conflict", message: "Email already exists" });
        }
        const passwordHash = await bcrypt.hash(password, 10);
        const externalCode = crypto.randomUUID();

        const preferences = {
          role: role,
          createdBy: "admin",
          theme: "light" 
        };

        const result = await fastify.pg.query(
          `INSERT INTO users 
          (name, email, password_hash, externalCode, is_email_verified, status, preferences) 
          VALUES ($1, $2, $3, $4, TRUE, $5, $6) 
          RETURNING id`,
          [name, email, passwordHash, externalCode, status, preferences]
        );

        return reply.code(201).send({ 
          message: "User created successfully by Admin.", 
          userId: result.rows[0].id,
          email: email
        });

      } catch (err) {
        request.log.error(err);
        return reply.code(500).send({ error: "Internal Server Error", message: err.message });
      }
    });

    await fastify.listen({ port: 4000 });
    console.log(`Server running at http://localhost:4000`);
    console.log(`Swagger UI at http://localhost:4000/documentation`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();