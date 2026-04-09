-- Second database for Medusa (keep separate from MergeTasks Prisma DB `mergetasks`).
-- Runs only on first Postgres container init (empty volume).
CREATE DATABASE mergetasks_medusa;
