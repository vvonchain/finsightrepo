import { NextResponse } from "next/server";
import { Pool } from "pg";
import { requireAdmin } from "@/lib/dal";

export const dynamic = 'force-dynamic';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Only admins can update user roles
    await requireAdmin();

    const body = (await request.json()) as { role: string };
    const { role } = body;

    if (!role || !["admin", "member", "guest"].includes(role)) {
      return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    }

    await pool.query('UPDATE "user" SET role = $1 WHERE id = $2', [role, id]);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error updating user:", error);

    if (error instanceof Error) {
      const status = error.message.includes("Unauthorized")
        ? 401
        : error.message.includes("Forbidden")
          ? 403
          : 500;
      return NextResponse.json({ error: error.message }, { status });
    }

    return NextResponse.json(
      { error: "Failed to update user" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Only admins can delete users
    await requireAdmin();

    // Delete the user (cascades will handle related records)
    await pool.query('DELETE FROM "user" WHERE id = $1', [id]);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting user:", error);

    if (error instanceof Error) {
      const status = error.message.includes("Unauthorized")
        ? 401
        : error.message.includes("Forbidden")
          ? 403
          : 500;
      return NextResponse.json({ error: error.message }, { status });
    }

    return NextResponse.json(
      { error: "Failed to delete user" },
      { status: 500 }
    );
  }
}
