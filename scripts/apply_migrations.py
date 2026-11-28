"""Apply SQL migration files to Supabase, each in its own transaction.

Usage: scripts/.venv/bin/python scripts/apply_migrations.py supabase/migrations/002_seed_reference.sql [...]
"""
import sys

from db import ROOT, connect


def main(paths):
    if not paths:
        raise SystemExit("Give one or more .sql files to apply")
    conn = connect()
    for p in paths:
        sql = (ROOT / p).read_text() if not p.startswith("/") else open(p).read()
        with conn:  # commits on success, rolls back on error
            with conn.cursor() as cur:
                cur.execute(sql)
        print(f"applied {p}")
    conn.close()


if __name__ == "__main__":
    main(sys.argv[1:])
