/** Emails allowed into /admin, from ADMIN_EMAILS (comma separated). */
export function isAdmin(email?: string | null) {
  const list = (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return !!email && list.includes(email.toLowerCase());
}
