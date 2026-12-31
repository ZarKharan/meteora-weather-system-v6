import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  getSupabaseServerEnv,
  verifyUserSession,
} from "@/lib/supabase/server-rest";
import {
  isPrimaryAdminAccount,
  resolveUserRole,
  type UserRole,
} from "@/lib/auth/roles";

export const dynamic = "force-dynamic";

interface DirectoryUser {
  id: string;
  name: string;
  username: string;
  email: string;
  role: UserRole;
  isPrimaryAdmin: boolean;
  verified: boolean;
  createdAt: string | null;
  lastSignInAt: string | null;
}

export async function GET(req: NextRequest) {
  const session = await verifyUserSession(req);
  if (!session.ok) {
    return NextResponse.json({ error: session.error }, { status: session.status });
  }

  const { base, serviceKey } = getSupabaseServerEnv();
  if (!base || !serviceKey) {
    return NextResponse.json(
      { error: "Konfigurasi Supabase server belum lengkap." },
      { status: 500 }
    );
  }

  const admin = createClient(base, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const [profilesRes, authListRes] = await Promise.all([
      admin
        .from("meteora_profiles")
        .select("id, username, full_name, email, created_at")
        .order("created_at", { ascending: true }),
      admin.auth.admin.listUsers({ page: 1, perPage: 200 }),
    ]);

    const profileMap = new Map<
      string,
      { username: string; full_name: string; email: string; created_at: string | null }
    >();
    if (profilesRes.data) {
      for (const row of profilesRes.data) {
        profileMap.set(row.id, {
          username: row.username || "",
          full_name: row.full_name || "",
          email: row.email || "",
          created_at: row.created_at || null,
        });
      }
    }

    const users: DirectoryUser[] = [];
    const seen = new Set<string>();
    const authUsers = authListRes.data?.users ?? [];

    const sortedAuth = [...authUsers].sort((a, b) =>
      (a.created_at || "").localeCompare(b.created_at || "")
    );

    sortedAuth.forEach((u) => {
      seen.add(u.id);
      const prof = profileMap.get(u.id);
      const meta = (u.user_metadata || {}) as Record<string, unknown>;
      const email = prof?.email || u.email || "";
      const username =
        prof?.username ||
        (typeof meta.username === "string" ? meta.username : "") ||
        email.split("@")[0] ||
        "";
      const name =
        prof?.full_name ||
        (typeof meta.full_name === "string" ? meta.full_name : "") ||
        username ||
        "Operator";

      const appMeta = (u.app_metadata || {}) as Record<string, unknown>;
      users.push({
        id: u.id,
        name,
        username,
        email,
        role: resolveUserRole({ username, email, appMetadata: appMeta }),
        isPrimaryAdmin: isPrimaryAdminAccount({ username, email }),
        verified: Boolean(u.email_confirmed_at),
        createdAt: u.created_at || prof?.created_at || null,
        lastSignInAt: u.last_sign_in_at || null,
      });
    });

    profileMap.forEach((prof, id) => {
      if (seen.has(id)) return;
      const username = prof.username || prof.email.split("@")[0] || "";
      users.push({
        id,
        name: prof.full_name || username || "Operator",
        username,
        email: prof.email,
        role: resolveUserRole({ username, email: prof.email }),
        isPrimaryAdmin: isPrimaryAdminAccount({ username, email: prof.email }),
        verified: true,
        createdAt: prof.created_at,
        lastSignInAt: null,
      });
    });

    return NextResponse.json({ users });
  } catch {
    return NextResponse.json(
      { error: "Gagal memuat daftar pengguna dari Supabase." },
      { status: 500 }
    );
  }
}
