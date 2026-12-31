import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';

export type Ligne = Record<string, any>;
export interface Requetes { q<T = Ligne>(sql: string, params?: unknown[]): Promise<T[]>; }
export interface Base extends Requetes {
  transaction<T>(action: (tx: Requetes) => Promise<T>): Promise<T>;
  script(sql: string): Promise<void>;
  fermer(): Promise<void>;
}

/** PostgreSQL si une adresse est fournie, sinon base intégrée (même langage SQL). */
export async function ouvrirBase(url?: string, dossier?: string): Promise<Base> {
  const base = url ? postgres(url) : await integree(dossier);
  await base.script(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  return base;
}

function postgres(url: string): Base {
  const pool = new pg.Pool({ connectionString: url });
  return {
    q: async (sql, params) => (await pool.query(sql, params as any[])).rows as any,
    script: async (sql) => { await pool.query(sql); },
    fermer: () => pool.end(),
    async transaction(action) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const resultat = await action({ q: async (sql, params) => (await client.query(sql, params as any[])).rows as any });
        await client.query('COMMIT');
        return resultat;
      } catch (erreur) {
        await client.query('ROLLBACK');
        throw erreur;
      } finally { client.release(); }
    },
  };
}

async function integree(dossier?: string): Promise<Base> {
  if (dossier) mkdirSync(dossier, { recursive: true });
  const db = await PGlite.create(dossier);
  return {
    q: async (sql, params) => (await db.query(sql, params as any[])).rows as any,
    script: async (sql) => { await db.exec(sql); },
    fermer: () => db.close(),
    transaction: (action) => db.transaction((tx) =>
      action({ q: async (sql, params) => (await tx.query(sql, params as any[])).rows as any })) as any,
  };
}

/** La démonstration et la vraie plateforme n'utilisent jamais les mêmes données. */
export const dossierDonnees = (demo: boolean) => fileURLToPath(new URL(demo ? '../donnees-v3' : '../donnees-reelles', import.meta.url));
