# Production deployment and data protection

The current production deployment runs on Railway:

- Frontend: `https://frontend-production-d9a02d2c.up.railway.app`
- Backend: `https://backend-production-01a6c2fc.up.railway.app`
- Database: Railway Postgres

`render.yaml` is an alternative deployment blueprint; it is not used by the current production environment.

## Persistent production data

- Expense, contractor, workday, and notification records are stored in the separate Postgres service and its `postgres-volume`.
- Receipt files use local storage on the backend's persistent `backend-volume`, mounted at `/app/uploads`.
- Deploy the frontend and backend services only. Do not remove, recreate, or detach either volume or the Postgres service as part of an application release.
- Local Docker Compose data is separate and uses the named `renovation_pgdata` volume. `docker compose down` preserves it; `docker compose down -v` deletes it.

Persistent volumes protect data from ordinary application-container replacements; they are not backups.

## Railway deployment

From the repository root, deploy each service to the existing production environment:

```bash
railway up ./backend --path-as-root --service backend --environment production
railway up ./frontend --path-as-root --service frontend --environment production
```

The frontend image defaults to the current Railway API URL. The backend reads Railway's `PORT` and uses `UPLOAD_DIR` for receipt storage. Keep Railway credentials and connection variables in Railway's variable store; do not commit them to the repository.

After deployment, verify `https://backend-production-01a6c2fc.up.railway.app/api/health`, load the frontend, and check sign-in, expense access, receipt access, and work-calendar updates.

## Backups and recovery

Railway Postgres point-in-time recovery is currently disabled for this deployment. Railway reports that manual backups and scheduled backup controls require a Pro workspace. Until a backup and restore procedure is configured and tested, the persistent database volume is the only production database copy; it does not protect against accidental deletion, corruption, or provider-level loss.

Before schema or data changes, create a secure Postgres export and separately back up receipt files. Keep backup files outside the repository, restrict access to them, and test restoring them into a separate database before relying on them. Do not enable recovery features or change database services without checking the plan requirements and impact first.

The production backend currently uses the persistent local receipt volume. Switching it to S3 requires configuring and testing the bucket and credentials before changing `RECEIPT_STORAGE`; do not enable `APP_PRODUCTION=true` without also configuring S3.

## Local production-like run

Create a private local environment file from the tracked template, then fill in
unique credentials before starting the services:

```bash
cp .env.example .env
```

`.env` is ignored by Git. Keep real credentials there (or in the hosting
provider's secret store), never in committed files.

For an existing local Postgres volume, `DB_PASSWORD` must match the password
already configured for its database user. Updating `.env` alone does not change
the password stored in that volume; do not delete the volume to resolve a
connection error.

```bash
docker compose up -d --build
docker compose ps
```

Routine application updates should not remove Docker Compose volumes.
