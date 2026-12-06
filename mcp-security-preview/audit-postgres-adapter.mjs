// Inject a PostgreSQL client or pool configured with the dedicated writer role.
export function createPostgresAuditInsert(client) {
  if (!client || typeof client.query !== "function") throw new TypeError("PostgreSQL client required");
  return async function insert(row) {
    await client.query(
      "INSERT INTO mcp_audit.mcp_audit_events (event_id, at, version, role, tool, ok, elapsed_ms) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING",
      [row.event_id,row.at,row.version,row.role,row.tool,row.ok,row.elapsed_ms]
    );
  };
}
