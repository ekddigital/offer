import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";

const STAFF_ROLES = ["SUPER_ADMIN", "ADMIN", "STAFF"];

export function isStaffRole(role: string | undefined): boolean {
  return !!role && STAFF_ROLES.includes(role);
}

/** True when the request carries a signed-in staff session. */
export async function isStaff(): Promise<boolean> {
  const session = await auth();
  return isStaffRole(session?.user?.role);
}

/**
 * Guard for staff-only API handlers. Returns the refusal response,
 * or null when the caller may continue.
 */
export async function requireStaff(): Promise<NextResponse | null> {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isStaffRole(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return null;
}
