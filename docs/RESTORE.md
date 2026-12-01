# Restoring a backup

Backups are made weekly by `.github/workflows/backup.yml`: a dump of the production database,
encrypted with [age](https://github.com/FiloSottile/age) and stored in the private backup repository
(the newest 12 are kept). Only the holder of the age private key can decrypt them, so keep that key
offline and in two places (e.g. a password manager and a printed copy).

## Steps

1. Download the backup file you want, e.g. `takastudio-2026-12-06.tar.gz.age`, from the backup repository.
2. Decrypt and unpack it:

   ```sh
   age -d -i path/to/backup-key.txt takastudio-2026-12-06.tar.gz.age | tar -xz
   ```

   This gives `dump/roles.sql`, `dump/schema.sql` and `dump/data.sql`.

3. Restore into a throwaway database first, never straight over production. The local stack works:
   run `npx supabase db reset`, then use the `DB_URL` from `npx supabase status -o env` as the target:

   ```sh
   psql --single-transaction -v ON_ERROR_STOP=1 \
     -f dump/roles.sql -f dump/schema.sql \
     -c 'SET session_replication_role = replica' -f dump/data.sql \
     --dbname "$TARGET_DB_URL"
   ```

4. Point a local build at it (`VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local`) and
   check `/health` and the main pages.
5. If it is correct, switch the Cloudflare Worker build variables to the restored project and
   redeploy, or restore the same dump into production during a quiet hour.
6. Record the restore (date, backup used, result) in the spec's change log.

## Restore test

Do a full restore into the local stack every 3 months to prove the backups work (spec 2.7).
