# Database schema

The ordered migrations in this directory are the sole source of truth for the
database schema. Apply them with the migration service in the backend Docker
Compose configuration; do not create or update a separate root-level schema
snapshot.
