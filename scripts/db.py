"""Shared helpers for the data scripts.

Reads secrets from .env.local, falling back to .env. Never prints them.
"""
from pathlib import Path

import psycopg2
from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parent.parent


def env() -> dict:
    values = {}
    for name in (".env", ".env.local"):  # .env.local wins
        path = ROOT / name
        if path.exists():
            values.update({k: v for k, v in dotenv_values(path).items() if v})
    return values


def connect():
    url = env().get("SUPABASE_DB_URL")
    if not url:
        raise SystemExit("SUPABASE_DB_URL is missing from .env.local or .env")
    return psycopg2.connect(url)
