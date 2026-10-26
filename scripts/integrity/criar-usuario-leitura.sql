-- DATA-02 — usuário PostgreSQL SOMENTE LEITURA para o auditor de datas.
--
-- Executado pelo proprietário, como superusuário, no banco ALVO (nunca num
-- banco de outro ambiente). A senha entra por variável do psql, nunca no
-- arquivo nem no Git:
--
--   psql -U <admin> -d <banco> -v senha="$(openssl rand -base64 24)" \
--        -f scripts/integrity/criar-usuario-leitura.sql
--
-- Guarde a senha só no cofre. Para remover depois:
--   REASSIGN OWNED BY karine_audit_ro TO <admin>; DROP OWNED BY karine_audit_ro;
--   DROP ROLE karine_audit_ro;
--
-- O papel só enxerga as 3 tabelas que o auditor lê, só com SELECT, e toda
-- sessão dele já abre em modo somente leitura (cinto e suspensório com o
-- SET TRANSACTION READ ONLY do script).

CREATE ROLE karine_audit_ro LOGIN PASSWORD :'senha'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT CONNECTION LIMIT 2;

ALTER ROLE karine_audit_ro SET default_transaction_read_only = on;
ALTER ROLE karine_audit_ro SET statement_timeout = '120s';

REVOKE ALL ON SCHEMA public FROM karine_audit_ro;
GRANT USAGE ON SCHEMA public TO karine_audit_ro;
GRANT SELECT ON TABLE "Hearing", "Deadline", "Process" TO karine_audit_ro;

DO $$
BEGIN
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO karine_audit_ro', current_database());
END
$$;
