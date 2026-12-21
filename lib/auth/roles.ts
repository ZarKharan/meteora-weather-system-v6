// Single source of truth for METEORA Administrators.
// Managed exclusively in code (no web UI self-promotion).

const ADMIN_USERNAMES = ["nadzarrahman1", "rafieor"];
const ADMIN_EMAILS = ["nadzarrahman1@gmail.com", "rrafisurya@gmail.com"];

export type UserRole = "Admin" | "Staf";

export function isAdminAccount(identity: {
  username?: string | null;
  email?: string | null;
}): boolean {
  const uname = (identity.username || "").trim().toLowerCase();
  const mail = (identity.email || "").trim().toLowerCase();
  return (
    (uname.length > 0 && ADMIN_USERNAMES.indexOf(uname) !== -1) ||
    (mail.length > 0 && ADMIN_EMAILS.indexOf(mail) !== -1)
  );
}

export function resolveUserRole(identity: {
  username?: string | null;
  email?: string | null;
}): UserRole {
  return isAdminAccount(identity) ? "Admin" : "Staf";
}
