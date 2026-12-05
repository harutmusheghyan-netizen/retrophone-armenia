-- Draft only. Apply first to disposable PostgreSQL, not production.
BEGIN;
CREATE SCHEMA mcp_audit;
REVOKE ALL ON SCHEMA mcp_audit FROM PUBLIC, anon, authenticated, service_role;
CREATE TABLE mcp_audit.mcp_audit_events (
 event_id text PRIMARY KEY CHECK (length(event_id) BETWEEN 1 AND 128),
 at timestamptz NOT NULL,
 version text NOT NULL CHECK (length(version) BETWEEN 1 AND 32),
 role text CHECK (role IN ('manager','catalog','translation','news','images','quality_security')),
 tool text NOT NULL CHECK (tool ~ '^[a-zA-Z0-9_.-]{1,128}$'),
 ok boolean NOT NULL,
 elapsed_ms double precision NOT NULL CHECK (elapsed_ms >= 0 AND elapsed_ms < 86400000),
 received_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE mcp_audit.mcp_audit_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON mcp_audit.mcp_audit_events FROM PUBLIC, anon, authenticated, service_role;
CREATE INDEX mcp_audit_received_idx ON mcp_audit.mcp_audit_events(received_at,event_id);
-- Dedicated writer and reader grants to be configured after isolated tests.
-- Writer: INSERT only, reader: SELECT only. No agent credentials.
COMMIT;
