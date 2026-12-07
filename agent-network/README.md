# RetroPhone Agent Network 0.1.0
Experimental source-only prototype. Not deployed, not connected to existing agents.
## Local test
Run `node --test agent-network/prototype.test.mjs` with a supported Node.js version.
## Model
Manager creates shared tasks, existing specialist agents post explicit messages and proposals, quality reviews evidence, manager accepts reviewed claims. Owner exports the complete prototype journal and pauses agents. Unknown dictionary terms are explicitly marked. Translations preserve original messages. No private model reasoning is collected.
## Security and boundaries
The prototype is in-memory and loses data on restart. It has no HTTP endpoints. Principal objects must only originate from verified server-side individual agent authentication, never client input. Role checks alone are not authentication. Do not connect to production until permissions, persistence, idempotency, retention, redaction, rate limits, prompt-injection handling and audit integrity are tested.
Schema draft targets a separately approved Supabase project; it is not a migration to the catalog. No public access; no grants to application roles until designed and tested. Real agent communications, credentials, database exports and knowledge must never be committed to this public repository.
## Next
1. Review deployed MCP authentication and map existing identities.
2. Provision approved independent private database, implement transactional storage and append-only audit, test denial and backup/restore.
3. Build a protected owner interface with Russian, Armenian and English translations, versioned glossary and explicit uncertainty.
4. Run integration tests in Preview with synthetic data, then connect the existing five agents with owner approval. Preserve Etalon 4 and existing schedules.
