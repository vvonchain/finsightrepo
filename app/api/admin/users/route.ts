import { NextResponse } from "next/server";
import { Pool } from "pg";
import { requireAdmin } from "@/lib/dal";
import { auth } from "@/lib/better-auth";

export const dynamic = 'force-dynamic';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export async function GET() {
  try {
    // Only admins can view all users
    await requireAdmin();

    const result = await pool.query(
      `SELECT id, name, email, role, "emailVerified", "createdAt"
       FROM "user"
       ORDER BY "createdAt" DESC`
    );

    return NextResponse.json(result.rows);
  } catch (error) {
    console.error("Error fetching users:", error);

    if (error instanceof Error) {
      const status = error.message.includes("Unauthorized")
        ? 401
        : error.message.includes("Forbidden")
          ? 403
          : 500;
      return NextResponse.json({ error: error.message }, { status });
    }

    return NextResponse.json(
      { error: "Failed to fetch users" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    // Only admins can create users
    await requireAdmin();

    const body = (await request.json()) as {
      name: string;
      email: string;
      password: string;
      role: string;
    };
    const { name, email, password, role } = body;

    if (!name || !email || !password) {
      return NextResponse.json(
        { error: "Name, email, and password are required" },
        { status: 400 }
      );
    }

    if (!["admin", "member", "guest"].includes(role)) {
      return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    }

    // Use Better Auth to create the user
    const result = await auth.api.signUpEmail({
      body: {
        name,
        email,
        password,
      },
    });

    if (!result || !result.user) {
      return NextResponse.json(
        { error: "Failed to create user" },
        { status: 500 }
      );
    }

    // Update the user's role if not default
    if (role !== "guest") {
      await pool.query('UPDATE "user" SET role = $1 WHERE id = $2', [
        role,
        result.user.id,
      ]);
    }

    return NextResponse.json({
      id: result.user.id,
      name: result.user.name,
      email: result.user.email,
      role,
    });
  } catch (error) {
    console.error("Error creating user:", error);

    if (error instanceof Error) {
      const status = error.message.includes("Unauthorized")
        ? 401
        : error.message.includes("Forbidden")
          ? 403
          : 500;
      return NextResponse.json({ error: error.message }, { status });
    }

    return NextResponse.json(
      { error: "Failed to create user" },
      { status: 500 }
    );
  }
}
