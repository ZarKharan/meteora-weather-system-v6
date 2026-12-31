// Role resolution for METEORA Administrators & Staf.
// Primary admins are always protected; promoted admins are stored in Supabase Auth app_metadata.role
// (which can only be modified server-side with the Service Role Key after Admin email OTP verification).

const PRIMARY_ADMIN_USERNAMES = ["nadzarrahman1", "rafieor"];
const PRIMARY_ADMIN_EMAILS = ["nadzarrahman1@gmail.com", "rrafisurya@gmail.com"];

export type UserRole = "Admin" | "Staf";

export interface RoleIdentity {
  username?: string | null;
  email?: string | null;
  appMetadata?: Record<string, unknown> | null;
}

export function isPrimaryAdminAccount(identity: {
  username?: string | null;
  email?: string | null;
}): boolean {
  const uname = (identity.username || "").trim().toLowerCase();
  const mail = (identity.email || "").trim().toLowerCase();
  return (
    (uname.length > 0 && PRIMARY_ADMIN_USERNAMES.indexOf(uname) !== -1) ||
    (mail.length > 0 && PRIMARY_ADMIN_EMAILS.indexOf(mail) !== -1)
  );
}

export function isAdminAccount(identity: RoleIdentity): boolean {
  if (isPrimaryAdminAccount(identity)) return true;
  const metaRole =
    typeof identity.appMetadata?.role === "string"
      ? identity.appMetadata.role.trim().toLowerCase()
      : "";
  return metaRole === "admin";
}

export function resolveUserRole(identity: RoleIdentity): UserRole {
  return isAdminAccount(identity) ? "Admin" : "Staf";
}
