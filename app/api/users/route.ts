import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  getSupabaseServerEnv,
  verifyUserSession,
} from "@/lib/supabase/server-rest";

export const dynamic = "force-dynamic";

export interface DirectoryUser {
  id: string;
  name: string;
  username: string;
  email: string;
  role: "Admin" | "Staf";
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

    // Sort oldest first so earliest registered account defaults to Admin if no explicit role is set
    const sortedAuth = [...authUsers].sort((a, b) =>
      (a.created_at || "").localeCompare(b.created_at || "")
    );

    sortedAuth.forEach((u, idx) => {
      seen.add(u.id);
      const prof = profileMap.get(u.id);
      const meta = (u.user_metadata || {}) as Record<string, unknown>;
      const metaRole = meta.role === "Admin" || meta.role === "Staf" ? meta.role : null;
      const role: "Admin" | "Staf" = metaRole ?? (idx === 0 ? "Admin" : "Staf");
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

      users.push({
        id: u.id,
        name,
        username,
        email,
        role,
        verified: Boolean(u.email_confirmed_at),
        createdAt: u.created_at || prof?.created_at || null,
        lastSignInAt: u.last_sign_in_at || null,
      });
    });

    // Include any profile rows not returned by auth list (fallback safety)
    for (const [id, prof] of profileMap.entries()) {
      if (seen.has(id)) continue;
      users.push({
        id,
        name: prof.full_name || prof.username || prof.email.split("@")[0] || "Operator",
        username: prof.username || prof.email.split("@")[0] || "",
        email: prof.email,
        role: "Staf",
        verified: true,
        createdAt: prof.created_at,
        lastSignInAt: null,
      });
    }

    return NextResponse.json({ users });
  } catch {
    return NextResponse.json(
      { error: "Gagal memuat daftar pengguna dari Supabase." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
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

  let body: { userId?: string; role?: string };
  try {
    body = (await req.json()) as { userId?: string; role?: string };
  } catch {
    return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 });
  }

  const userId = typeof body.userId === "string" ? body.userId.trim() : "";
  const role = body.role === "Admin" || body.role === "Staf" ? body.role : null;
  if (!userId || !role) {
    return NextResponse.json({ error: "userId atau role tidak valid." }, { status: 400 });
  }

  const admin = createClient(base, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const { data: existing, error: fetchErr } = await admin.auth.admin.getUserById(userId);
    if (fetchErr || !existing?.user) {
      return NextResponse.json({ error: "Pengguna tidak ditemukan." }, { status: 404 });
    }
    const mergedMeta = {
      ...(existing.user.user_metadata || {}),
      role,
    };
    const { error: updateErr } = await admin.auth.admin.updateUserById(userId, {
      user_metadata: mergedMeta,
    });
    if (updateErr) {
      return NextResponse.json({ error: "Gagal memperbarui role pengguna." }, { status: 500 });
    }
    return NextResponse.json({ ok: true, userId, role });
  } catch {
    return NextResponse.json({ error: "Gagal memperbarui role pengguna." }, { status: 500 });
  }
}
