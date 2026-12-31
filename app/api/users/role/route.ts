import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseServerEnv } from "@/lib/supabase/server-rest";
import {
  isAdminAccount,
  isPrimaryAdminAccount,
  type UserRole,
} from "@/lib/auth/roles";

export const dynamic = "force-dynamic";

type ActionBody =
  | { action: "request_otp" }
  | {
      action: "confirm_role";
      targetUserId: string;
      newRole: UserRole;
      otpCode: string;
    };

async function authenticateAdmin(req: NextRequest) {
  const { base, anonKey, serviceKey } = getSupabaseServerEnv();
  const accessToken = req.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "")
    .trim();

  if (!accessToken || !base || !anonKey || !serviceKey) {
    return { ok: false as const, status: 401, error: "Sesi login tidak valid." };
  }

  const adminClient = createClient(base, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await adminClient.auth.getUser(accessToken);
  if (error || !data.user || !data.user.email) {
    return {
      ok: false as const,
      status: 401,
      error: "Sesi login telah berakhir. Silakan login ulang.",
    };
  }

  const caller = data.user;
  const callerEmail = caller.email;
  if (!callerEmail) {
    return {
      ok: false as const,
      status: 400,
      error: "Akun Admin tidak memiliki alamat email terverifikasi.",
    };
  }
  const callerUsername =
    typeof caller.user_metadata?.username === "string"
      ? caller.user_metadata.username
      : "";
  const callerAppMeta = (caller.app_metadata || {}) as Record<string, unknown>;

  if (
    !isAdminAccount({
      username: callerUsername,
      email: callerEmail,
      appMetadata: callerAppMeta,
    })
  ) {
    return {
      ok: false as const,
      status: 403,
      error: "Akses ditolak. Hanya Administrator yang dapat mengubah role akun.",
    };
  }

  return {
    ok: true as const,
    base,
    anonKey,
    adminClient,
    callerId: caller.id,
    callerEmail,
  };
}

export async function POST(req: NextRequest) {
  const auth = await authenticateAdmin(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: ActionBody;
  try {
    body = (await req.json()) as ActionBody;
  } catch {
    return NextResponse.json({ error: "Format permintaan tidak valid." }, { status: 400 });
  }

  const otpClient = createClient(auth.base, auth.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (body.action === "request_otp") {
    const { error } = await otpClient.auth.signInWithOtp({
      email: auth.callerEmail,
      options: { shouldCreateUser: false },
    });

    if (error) {
      return NextResponse.json(
        {
          error:
            error.message ||
            "Gagal mengirim kode verifikasi ke email Admin. Tunggu 60 detik lalu coba lagi.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      email: auth.callerEmail,
      message: `Kode verifikasi 6 digit telah dikirim ke ${auth.callerEmail}.`,
    });
  }

  if (body.action === "confirm_role") {
    const targetUserId = (body.targetUserId || "").trim();
    const newRole: UserRole | null =
      body.newRole === "Admin" || body.newRole === "Staf" ? body.newRole : null;
    const otpCode = (body.otpCode || "").replace(/\s+/g, "").trim();

    if (!targetUserId || !newRole) {
      return NextResponse.json(
        { error: "Parameter akun target atau role baru tidak valid." },
        { status: 400 }
      );
    }
    if (!/^\d{6,8}$/.test(otpCode)) {
      return NextResponse.json(
        { error: "Masukkan kode verifikasi email (6 digit angka)." },
        { status: 400 }
      );
    }
    if (targetUserId === auth.callerId && newRole !== "Admin") {
      return NextResponse.json(
        { error: "Anda tidak dapat menurunkan role akun Anda sendiri." },
        { status: 400 }
      );
    }

    // Fetch target user to ensure primary admins cannot be demoted
    const { data: targetRes, error: targetErr } =
      await auth.adminClient.auth.admin.getUserById(targetUserId);
    if (targetErr || !targetRes.user) {
      return NextResponse.json(
        { error: "Akun target tidak ditemukan di Supabase." },
        { status: 404 }
      );
    }

    const targetUser = targetRes.user;
    const targetUsername =
      typeof targetUser.user_metadata?.username === "string"
        ? targetUser.user_metadata.username
        : "";
    if (
      newRole !== "Admin" &&
      isPrimaryAdminAccount({ username: targetUsername, email: targetUser.email })
    ) {
      return NextResponse.json(
        { error: "Admin Utama terlindungi dan tidak dapat diturunkan menjadi Staf." },
        { status: 403 }
      );
    }

    // Verify the Admin's email OTP with Supabase Auth
    const { error: otpErr } = await otpClient.auth.verifyOtp({
      email: auth.callerEmail,
      token: otpCode,
      type: "email",
    });

    if (otpErr) {
      return NextResponse.json(
        {
          error:
            "Kode verifikasi email salah atau sudah kedaluwarsa. Silakan kirim ulang kode.",
        },
        { status: 400 }
      );
    }

    // Persist new role inside server-protected app_metadata
    const existingAppMeta = (targetUser.app_metadata || {}) as Record<string, unknown>;
    const { error: updateErr } = await auth.adminClient.auth.admin.updateUserById(
      targetUserId,
      {
        app_metadata: {
          ...existingAppMeta,
          role: newRole,
        },
      }
    );

    if (updateErr) {
      return NextResponse.json(
        { error: updateErr.message || "Gagal memperbarui role pengguna." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      userId: targetUserId,
      role: newRole,
      message: `Role ${targetUser.email || "akun"} berhasil diubah menjadi ${newRole}.`,
    });
  }

  return NextResponse.json({ error: "Aksi tidak dikenali." }, { status: 400 });
}
