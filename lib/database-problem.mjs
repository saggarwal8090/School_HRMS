const messages = {
  HRMS_PRIVATE: "Payroll access is locked. Verify Vercel protection on all domains before setting PRIVATE_DEPLOYMENT_CONFIRMED=true.",
  P1000: "Database credentials rejected. Check the pooler username and encoded password.",
  P1001: "Database unreachable. Check the Supabase pooler host, project status and network access.",
  P1002: "Database connection timed out. Check Supabase status and pooler capacity.",
  P1010: "Database permission denied. Check schema access and the runtime role.",
  P1011: "Database TLS connection failed. Check the connection string and TLS settings.",
  P1012: "Prisma configuration is incomplete. Check DATABASE_URL and DIRECT_URL.",
  P1013: "Malformed PostgreSQL URL. Check the hostname and percent-encoded password.",
  P2021: "A database table is missing. Verify schema=hrms and the applied migrations.",
  P2022: "A database column is missing. Compare the deployed schema with the Prisma migrations.",
  P2024: "Database pool timeout. Check active connections and pooler limits.",
  P2034: "Concurrent update. Refresh and retry.",
  P2002: "This record already exists.",
  P2025: "Record not found.",
  P2003: "A related record is missing or still in use."
}
export function databaseProblem(error) {
  const text = String(error?.message || "")
  let code = error?.errorCode || error?.code
  if (!Object.hasOwn(messages,code)) {
    if (/environment variable not found/i.test(text)) code = "P1012"
    else if (/reach database|ECONNREFUSED|ENOTFOUND|EACCES/i.test(text)) code = "P1001"
    else if (/authentication failed|password authentication|tenant or user not found/i.test(text)) code = "P1000"
    else if (/permission denied|row.level security/i.test(text)) code = "P1010"
    else if (/prepared statement/i.test(text)) return "Check transaction pooler mode and pgbouncer=true."
    else if (/query engine|generated client/i.test(text)) return "Prisma engine unavailable. Rebuild with prisma generate."
    else return "Database request failed. Run npm run db:check and review the deployment configuration."
  }
  return messages[code]+" ("+code+")"
}
