-- ============================================================================
-- Schema inicial - Website Jurídico (MySQL 8+)
-- ============================================================================
-- Uso:
--   mysql -u <usuario> -p <banco> < database/sql/001_initial_schema.sql
-- ============================================================================

SET NAMES utf8mb4;
SET time_zone = "+00:00";

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(160) NOT NULL,
  email VARCHAR(190) NOT NULL,
  password_hash VARCHAR(255) NULL,
  role ENUM("admin", "staff") NOT NULL DEFAULT "staff",
  status ENUM("pending", "approved", "rejected") NOT NULL DEFAULT "pending",
  email_verified_at DATETIME NULL,
  last_login_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY users_email_unique (email),
  KEY users_status_idx (status),
  KEY users_role_idx (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auth_accounts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  provider VARCHAR(50) NOT NULL,
  provider_account_id VARCHAR(191) NOT NULL,
  access_token TEXT NULL,
  refresh_token TEXT NULL,
  expires_at BIGINT NULL,
  token_type VARCHAR(50) NULL,
  scope TEXT NULL,
  id_token TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY auth_accounts_provider_account_unique (provider, provider_account_id),
  KEY auth_accounts_user_id_idx (user_id),
  CONSTRAINT auth_accounts_user_id_fk
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auth_sessions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  session_token VARCHAR(191) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY auth_sessions_session_token_unique (session_token),
  KEY auth_sessions_user_id_idx (user_id),
  CONSTRAINT auth_sessions_user_id_fk
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auth_verification_tokens (
  identifier VARCHAR(190) NOT NULL,
  token VARCHAR(191) NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY auth_verification_tokens_token_unique (token),
  KEY auth_verification_tokens_identifier_idx (identifier)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS approval_audit (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  acted_by_user_id BIGINT UNSIGNED NULL,
  old_status ENUM("pending", "approved", "rejected") NOT NULL,
  new_status ENUM("pending", "approved", "rejected") NOT NULL,
  reason VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY approval_audit_user_id_idx (user_id),
  KEY approval_audit_acted_by_user_id_idx (acted_by_user_id),
  CONSTRAINT approval_audit_user_id_fk
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE,
  CONSTRAINT approval_audit_acted_by_user_id_fk
    FOREIGN KEY (acted_by_user_id) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS blog_posts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug VARCHAR(191) NOT NULL,
  title VARCHAR(255) NOT NULL,
  excerpt TEXT NOT NULL,
  content LONGTEXT NOT NULL,
  category VARCHAR(160) NOT NULL,
  tags JSON NULL,
  image_url VARCHAR(500) NOT NULL,
  read_time VARCHAR(40) NOT NULL DEFAULT "5 min",
  featured TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM("draft", "published") NOT NULL DEFAULT "draft",
  author_user_id BIGINT UNSIGNED NULL,
  published_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY blog_posts_slug_unique (slug),
  KEY blog_posts_status_idx (status),
  KEY blog_posts_category_idx (category),
  KEY blog_posts_featured_idx (featured),
  KEY blog_posts_published_at_idx (published_at),
  CONSTRAINT blog_posts_author_user_id_fk
    FOREIGN KEY (author_user_id) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lead_behavior_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_tracking_code VARCHAR(191) NOT NULL,
  classification ENUM("cold", "warm", "hot") NOT NULL DEFAULT "cold",
  score INT NOT NULL DEFAULT 0,
  probability DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  inferred_legal_type VARCHAR(160) NULL,
  source VARCHAR(100) NOT NULL DEFAULT "website",
  event_payload JSON NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY lead_behavior_events_tracking_code_idx (user_tracking_code),
  KEY lead_behavior_events_classification_idx (classification),
  KEY lead_behavior_events_created_at_idx (created_at),
  KEY lead_behavior_events_source_idx (source)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS website_bookings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_code VARCHAR(191) NOT NULL,
  client_name VARCHAR(160) NOT NULL,
  client_email VARCHAR(190) NOT NULL,
  client_phone VARCHAR(40) NOT NULL,
  document VARCHAR(40) NULL,
  document_type ENUM("cpf", "cnpj") NULL,
  appointment_date DATETIME NOT NULL,
  duration_minutes INT NOT NULL DEFAULT 60,
  appointment_type ENUM("initial_consultation", "follow_up", "case_analysis", "document_review") NOT NULL,
  appointment_location ENUM("office", "online", "client_location") NOT NULL,
  notes TEXT NULL,
  case_type ENUM("trabalhista", "criminal", "civil", "familia", "tributario", "outros") NULL,
  case_description TEXT NULL,
  urgency ENUM("baixa", "media", "alta", "urgente") NULL,
  has_documents TINYINT(1) NOT NULL DEFAULT 0,
  documents_description TEXT NULL,
  crm_status ENUM("novo", "contato_realizado", "agendado", "encerrado") NOT NULL DEFAULT "novo",
  status ENUM("pending", "processed", "failed") NOT NULL DEFAULT "processed",
  source VARCHAR(100) NOT NULL DEFAULT "website",
  ip_address VARCHAR(100) NULL,
  user_agent TEXT NULL,
  referrer VARCHAR(500) NULL,
  calendar_event_id VARCHAR(191) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY website_bookings_booking_code_unique (booking_code),
  KEY website_bookings_appointment_date_idx (appointment_date),
  KEY website_bookings_created_at_idx (created_at),
  KEY website_bookings_status_idx (status),
  KEY website_bookings_crm_status_idx (crm_status),
  KEY website_bookings_client_email_idx (client_email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

