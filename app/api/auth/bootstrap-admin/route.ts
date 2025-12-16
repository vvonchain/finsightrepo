import { NextResponse } from "next/server";
import { Pool } from "pg";
import { auth } from "@/lib/better-auth";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export async function POST(request: Request) {
  try {
    // Check if any users exist
    const existingUsers = await pool.query('SELECT COUNT(*) FROM "user"');
    const userCount = parseInt(existingUsers.rows[0].count);

    if (userCount > 0) {
      return NextResponse.json(
        { error: "Admin user already exists. Use the admin panel to create more users." },
        { status: 400 }
      );
    }

    const body = (await request.json()) as {
      name: string;
      email: string;
      password: string;
    };

    const { name, email, password } = body;

    if (!name || !email || !password) {
      return NextResponse.json(
        { error: "Name, email, and password are required" },
        { status: 400 }
      );
    }

    // Create the first admin user using Better Auth
    const result = await auth.api.signUpEmail({
      body: {
        name,
        email,
        password,
      },
    });

    if (!result || !result.user) {
      return NextResponse.json(
        { error: "Failed to create admin user" },
        { status: 500 }
      );
    }

    // Update the user's role to admin
    await pool.query('UPDATE "user" SET role = $1 WHERE id = $2', [
      "admin",
      result.user.id,
    ]);

    return NextResponse.json({
      success: true,
      message: "Admin user created successfully. You can now sign in.",
      user: {
        id: result.user.id,
        name: result.user.name,
        email: result.user.email,
        role: "admin",
      },
    });
  } catch (error) {
    console.error("Error creating admin user:", error);
    return NextResponse.json(
      { error: "Failed to create admin user" },
      { status: 500 }
    );
  }
}
