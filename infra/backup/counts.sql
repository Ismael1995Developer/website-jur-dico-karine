-- Contagens de conferência origem x restauração (somente SELECT).
-- Saída: "tabela|linhas", uma por linha, ordem fixa. Use psql -At.
SELECT 'Client|' || count(*) FROM "Client"
UNION ALL SELECT 'Process|' || count(*) FROM "Process"
UNION ALL SELECT 'Deadline|' || count(*) FROM "Deadline"
UNION ALL SELECT 'Hearing|' || count(*) FROM "Hearing"
UNION ALL SELECT 'FinancialEntry|' || count(*) FROM "FinancialEntry"
UNION ALL SELECT 'Agreement|' || count(*) FROM "Agreement"
UNION ALL SELECT 'User|' || count(*) FROM "User"
UNION ALL SELECT 'TenantMembership|' || count(*) FROM "TenantMembership"
UNION ALL SELECT 'migrations|' || count(*) FROM _prisma_migrations;
