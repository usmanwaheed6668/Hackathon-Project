-- Least-privilege SQL Server principals for ExamShield
-- Supply passwords via sqlcmd variables: :setvar MigratorPassword "..." :setvar AppPassword "..."

CREATE LOGIN examshield_migrator WITH PASSWORD = '$(MigratorPassword)';
CREATE LOGIN examshield_app WITH PASSWORD = '$(AppPassword)';
GO

CREATE USER examshield_migrator FOR LOGIN examshield_migrator;
CREATE USER examshield_app FOR LOGIN examshield_app;
GO

-- Migrator has DDL permissions for applying EF Core migrations
ALTER ROLE db_ddladmin ADD MEMBER examshield_migrator;
ALTER ROLE db_datareader ADD MEMBER examshield_migrator;
ALTER ROLE db_datawriter ADD MEMBER examshield_migrator;
GO

-- Application user has CRUD on data tables only (no DDL)
ALTER ROLE db_datareader ADD MEMBER examshield_app;
ALTER ROLE db_datawriter ADD MEMBER examshield_app;

-- Append-only audit & score history tables: deny UPDATE and DELETE
DENY UPDATE, DELETE ON dbo.ScoreHistory TO examshield_app;
DENY UPDATE, DELETE ON dbo.AdminAuditLogs TO examshield_app;
DENY UPDATE, DELETE ON dbo.ExamAuditLogs TO examshield_app;
GO
