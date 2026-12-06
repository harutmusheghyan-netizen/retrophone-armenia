-- Disposable PostgreSQL test only; apply after audit-schema-draft.sql.
BEGIN;
CREATE ROLE mcp_audit_writer NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE mcp_audit_reader NOLOGIN NOINHERIT NOBYPASSRLS;
GRANT USAGE ON SCHEMA mcp_audit TO mcp_audit_writer, mcp_audit_reader;
GRANT INSERT (event_id, at, version, role, tool, ok, elapsed_ms)
ON mcp_audit.mcp_audit_events TO mcp_audit_writer;
GRANT SELECT ON mcp_audit.mcp_audit_events TO mcp_audit_reader;
CREATE POLICY audit_insert ON mcp_audit.mcp_audit_events
FOR INSERT TO mcp_audit_writer WITH CHECK (true);
CREATE POLICY audit_read ON mcp_audit.mcp_audit_events
FOR SELECT TO mcp_audit_reader USING (true);
-- Use INSERT ... ON CONFLICT DO NOTHING without conflict target or RETURNING.
-- Provision separate login identities only after integration tests.
COMMIT;
