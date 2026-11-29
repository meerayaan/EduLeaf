# EduLeaf database migration procedure

Existing migrations through 006 are historical. Do not replay them on production or assume every environment has the same schema.

For each new migration:
1. Use a new numbered SQL file and review its SHA-256 digest. Never edit an applied migration.
2. Inspect both database schemas and verify prerequisites.
3. Apply to the isolated test database and verify the intended schema and application behavior.
4. Record the migration filename, digest, target database, commit and test outcome.
5. Run the encrypted production backup and verify recovery prerequisites.
6. Review the exact production SQL and obtain approval through the protected production environment.
7. Apply only the reviewed migration, recording its digest and outcome in a migration ledger. Use an atomic transaction or D1 batch where supported; stop on failure.
8. Verify schema and application behavior after deployment.

Recovery: stop further writes when appropriate, preserve current data, identify the failed change, and prefer a reviewed forward fix. Test restoration from the encrypted backup in an isolated database before considering production recovery. Do not automatically overwrite production with an older backup, as this may lose subsequent submissions.

The migration-readiness workflow checks backup success and database connectivity only. It does not execute migrations, maintain a database ledger, or prove restoration. The D1 write credential is account-wide; environment approval is not a database-level restriction. Keep it out of ordinary repository secrets.

Backup retention must be designed separately; deleting files from the current Git tree does not remove historical Git objects.
