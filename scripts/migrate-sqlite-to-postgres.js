/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Migração de dados SQLite -> PostgreSQL (cutover único de produção).
 *
 * Por que existe: ao trocar o banco de SQLite para PostgreSQL, os dados reais
 * de produção (usuários, posts, agendamentos e leads do CRM) precisam ser
 * transportados para o Postgres novo.
 *
 * Como usar (rode FORA do container, em máquina glibc — Windows/Mac/Linux):
 *   1. Copie o blog.db de produção (do volume karine_blog_data) para perto.
 *   2. Aponte DATABASE_URL para o Postgres de destino (já com schema aplicado):
 *        npx prisma migrate deploy
 *   3. Instale o leitor de SQLite só para esta tarefa:
 *        npm i -D better-sqlite3
 *   4. Rode:
 *        node scripts/migrate-sqlite-to-postgres.js ./blog.db
 *
 * É idempotente: usa upsert por id; pode rodar novamente sem duplicar.
 * (better-sqlite3 não tem binário pré-compilado para Alpine/musl, por isso
 *  NÃO é dependência do projeto nem entra na imagem Docker.)
 */
const path = require("path");
const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");

// Prisma 7: conexão pelo driver adapter do pg (mesma configuração de
// src/lib/prisma-client.ts; este script é CommonJS e não importa o TS).
const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5000,
  }),
});

function openSqlite(file) {
  let Database;
  try {
    Database = require("better-sqlite3");
  } catch {
    console.error(
      "[migrate] better-sqlite3 não instalado. Rode antes: npm i -D better-sqlite3",
    );
    process.exit(1);
  }
  return new Database(file, { readonly: true, fileMustExist: true });
}

const toDate = (v) => (v == null ? null : new Date(v));
const toBool = (v) => v === 1 || v === true || v === "1";

async function migrateUsers(db) {
  const rows = db.prepare("SELECT * FROM User").all();
  for (const u of rows) {
    const data = {
      id: u.id,
      name: u.name,
      email: u.email,
      passwordHash: u.passwordHash,
      role: u.role,
      bio: u.bio,
      avatar: u.avatar,
      active: toBool(u.active),
      bookable: toBool(u.bookable),
      createdAt: toDate(u.createdAt),
      updatedAt: toDate(u.updatedAt),
    };
    await prisma.user.upsert({ where: { id: u.id }, update: {}, create: data });
  }
  console.log(`[migrate] User: ${rows.length}`);
}

async function migratePosts(db) {
  const rows = db.prepare("SELECT * FROM Post").all();
  for (const p of rows) {
    const data = {
      id: p.id,
      slug: p.slug,
      title: p.title,
      excerpt: p.excerpt,
      content: p.content,
      coverImage: p.coverImage,
      category: p.category,
      tags: p.tags,
      status: p.status,
      featured: toBool(p.featured),
      readTime: p.readTime,
      publishedAt: toDate(p.publishedAt),
      createdAt: toDate(p.createdAt),
      updatedAt: toDate(p.updatedAt),
      authorId: p.authorId,
    };
    await prisma.post.upsert({ where: { id: p.id }, update: {}, create: data });
  }
  console.log(`[migrate] Post: ${rows.length}`);
}

async function migrateBookings(db) {
  const rows = db.prepare("SELECT * FROM Booking").all();
  for (const b of rows) {
    const data = {
      id: b.id,
      clientName: b.clientName,
      clientEmail: b.clientEmail,
      clientPhone: b.clientPhone,
      clientCpf: b.clientCpf,
      lawyerId: b.lawyerId,
      lawyerName: b.lawyerName,
      lawyerEmail: b.lawyerEmail,
      area: b.area,
      caseDescription: b.caseDescription,
      notes: b.notes,
      urgency: b.urgency,
      preferredDate: b.preferredDate,
      preferredTime: b.preferredTime,
      consultationType: b.consultationType,
      status: b.status,
      source: b.source,
      lgpdConsent: toBool(b.lgpdConsent),
      createdAt: toDate(b.createdAt),
      updatedAt: toDate(b.updatedAt),
    };
    await prisma.booking.upsert({
      where: { id: b.id },
      update: {},
      create: data,
    });
  }
  console.log(`[migrate] Booking: ${rows.length}`);
}

async function migrateLeads(db) {
  const rows = db.prepare("SELECT * FROM Lead").all();
  for (const l of rows) {
    const data = {
      id: l.id,
      trackingCode: l.trackingCode,
      name: l.name,
      email: l.email,
      phone: l.phone,
      temperature: l.temperature,
      score: l.score,
      probability: l.probability,
      scoreBreakdown: l.scoreBreakdown,
      inferredArea: l.inferredArea,
      declaredArea: l.declaredArea,
      intent: l.intent,
      situation: l.situation,
      context: l.context,
      firstReferrer: l.firstReferrer,
      utm: l.utm,
      landingPage: l.landingPage,
      totalVisits: l.totalVisits,
      totalTimeSec: l.totalTimeSec,
      topPages: l.topPages,
      interactions: l.interactions,
      isBot: toBool(l.isBot),
      botScore: l.botScore,
      consent: toBool(l.consent),
      consentAt: toDate(l.consentAt),
      status: l.status,
      assignedToId: l.assignedToId,
      convertedBookingId: l.convertedBookingId,
      firstSeenAt: toDate(l.firstSeenAt),
      lastSeenAt: toDate(l.lastSeenAt),
      createdAt: toDate(l.createdAt),
      updatedAt: toDate(l.updatedAt),
    };
    await prisma.lead.upsert({ where: { id: l.id }, update: {}, create: data });
  }
  console.log(`[migrate] Lead: ${rows.length}`);
}

async function migrateLeadEvents(db) {
  const rows = db.prepare("SELECT * FROM LeadEvent").all();
  for (const e of rows) {
    const data = {
      id: e.id,
      leadId: e.leadId,
      type: e.type,
      page: e.page,
      payload: e.payload,
      occurredAt: toDate(e.occurredAt),
      createdAt: toDate(e.createdAt),
    };
    await prisma.leadEvent.upsert({
      where: { id: e.id },
      update: {},
      create: data,
    });
  }
  console.log(`[migrate] LeadEvent: ${rows.length}`);
}

async function migrateLeadNotes(db) {
  const rows = db.prepare("SELECT * FROM LeadNote").all();
  for (const n of rows) {
    const data = {
      id: n.id,
      leadId: n.leadId,
      authorId: n.authorId,
      body: n.body,
      createdAt: toDate(n.createdAt),
    };
    await prisma.leadNote.upsert({
      where: { id: n.id },
      update: {},
      create: data,
    });
  }
  console.log(`[migrate] LeadNote: ${rows.length}`);
}

async function resetSequences() {
  const tables = ["User", "Post", "Booking", "Lead", "LeadEvent", "LeadNote"];
  for (const t of tables) {
    await prisma.$executeRawUnsafe(
      `SELECT setval(pg_get_serial_sequence('"${t}"', 'id'), GREATEST((SELECT COALESCE(MAX(id), 1) FROM "${t}"), 1))`,
    );
  }
  console.log("[migrate] Sequências de id reajustadas.");
}

async function main() {
  const sqlitePath = path.resolve(process.argv[2] || "prisma/dev.db");
  console.log(`[migrate] Origem (SQLite): ${sqlitePath}`);
  const db = openSqlite(sqlitePath);

  // Ordem respeita as foreign keys.
  await migrateUsers(db);
  await migratePosts(db);
  await migrateBookings(db);
  await migrateLeads(db);
  await migrateLeadEvents(db);
  await migrateLeadNotes(db);
  await resetSequences();

  db.close();
  console.log("[migrate] ✅ Concluído.");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error("[migrate] ❌ Erro:", e);
    await prisma.$disconnect();
    process.exit(1);
  });
