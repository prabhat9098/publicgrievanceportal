import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import compression from "compression";
import { rateLimit } from "express-rate-limit";
import multer from "multer";
import bcrypt from "bcryptjs";
import path from "node:path";
import fs from "node:fs";
import { randomInt, randomUUID } from "node:crypto";
import { db, now, uid, ROOT, evaluationMode } from "./db.js";
import {
  authenticate,
  allowed,
  actor,
  audit,
  publicUser,
  startSession,
  endSession,
} from './security.js';
import {
  parse,
  lookupSchema,
  applicationSchema,
  updateApplicationSchema,
  applicantSchema,
  createUserSchema,
  updateUserSchema,
  id,
} from "./validation.js";
import { smsState, sendSms, queueSms, dispatchSms } from "./sms.js";
import { saveFile, readFile, discardFile } from "./storage.js";
import { allocateNumber, indiaYear, indiaDay } from "./guardianDb.js";
import { publicGuardian, protectedGuardian } from "./guardian.js";

import {
  scopeApplications,
  scopeApplicants,
  scoped,
  assertDepartment,
  requireApplication,
  validateDepartment,
  validateAssignee,
} from "./access.js";
import { requestOtp, consumeOtp } from "./otp.js";
export const app = express();
app.disable("x-powered-by");
if (
  process.env.NODE_ENV === 'production' ||
  process.env.RENDER === 'true'
) {
  app.set('trust proxy', 1);
}

if (process.env.NODE_ENV !== 'production') {
  app.use((_req, res, next) => {
    res.set('X-Robots-Tag', 'noindex, nofollow');
    next();
  });
}
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
        imgSrc: ["'self'", "data:"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests:
          process.env.NODE_ENV === "production" ? [] : null,
      },
    },
  }),
);
app.use(compression());
app.use(express.json({ limit: "160kb" }));
app.use(cookieParser());
app.use((req: Request, res: Response, next: NextFunction) => {
  (req as any).requestId = randomUUID();
  res.set("X-Request-Id", (req as any).requestId);
  next();
});
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (["POST", "PATCH", "PUT", "DELETE"].includes(req.method)) {
    // Reject browser cross-site form submissions and unauthenticated cross-origin XHR.
    if (
      req.get("x-grievance-client") !== "web" &&
      req.get("x-eoffice-client") !== "web"
    )
      return res
        .status(403)
        .json({ message: "Request integrity header is missing." });
    const origin = req.get("origin");
    if (origin) {
      let host = "";
      try {
        host = new URL(origin).host;
      } catch {
        return res.status(403).json({ message: "Invalid origin." });
      }
      const own = req.get("host");
      const dev =
        process.env.NODE_ENV !== "production" && process.env.RENDER !== "true" &&
        /^(localhost|127\.0\.0\.1):\d+$/.test(host);
      if (host !== own && !dev)
        return res
          .status(403)
          .json({ message: "Cross-origin requests are not allowed." });
    }
  }
  next();
});
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 12,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many attempts. Try again later." },
});
const accountLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 12,
  keyGenerator: (req) =>
    String(req.body?.email || "")
      .trim()
      .toLowerCase()
      .slice(0, 250) || "missing-email",
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many account login attempts. Try again later." },
});
const otpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many OTP requests. Try again later." },
});
const errors = (code: number, message: string) =>
  Object.assign(new Error(message), { status: code });
const int = (v: unknown, def: number, min: number, max: number) => {
  const n = Number(v);
  return Number.isInteger(n) ? Math.max(min, Math.min(max, n)) : def;
};
const pagination = (req: Request) => ({
  page: int(req.query.page, 1, 1, 9999),
  limit: int(req.query.limit, 12, 1, 100),
});
const paginate = async (query: any, page: number, limit: number) => {
  const total = Number(
    (
      await query
        .clone()
        .clearSelect()
        .clearOrder()
        .count({ count: "*" })
        .first()
    )?.count || 0,
  );
  const data = await query.limit(limit).offset((page - 1) * limit);
  return {
    data,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
};
const publicAudit = (row: any) => ({
  ...row,
  before: row.before_json ? JSON.parse(row.before_json) : null,
  after: row.after_json ? JSON.parse(row.after_json) : null,
  changes: row.changes_json ? JSON.parse(row.changes_json) : [],
  before_json: undefined,
  after_json: undefined,
  changes_json: undefined,
});
const clean = (obj: any) =>
  Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
const appQuery = () =>
  db("applications as a")
    .leftJoin("applicants as p", "p.id", "a.applicant_id")
    .leftJoin("lookups as cat", "cat.id", "a.category_id")
    .leftJoin("lookups as dep", "dep.id", "a.department_id")
    .leftJoin("lookups as typ", "typ.id", "a.type_id")
    .leftJoin("users as au", "au.id", "a.assigned_to")
    .select(
      "a.*",
      "p.name as applicant_name",
      "p.phone as applicant_phone",
      "p.city as applicant_city",
      "cat.name as category_name",
      "dep.name as department_name",
      "typ.name as type_name",
      "au.name as assignee_name",
    );
const readApp = async (appId: string) =>
  await appQuery().where("a.id", appId).first();
const publicSession = (user: any) => ({
  user: publicUser(user),
  officeName: "Public Grievance Portal",
});

app.get("/api/health", async (_req, res) => {
  await db.raw("select 1");
  res.json({ ok: true, service: "grievance-api", timestamp: now() });
});
// Retired public setup endpoint. No browser password challenge.
app.post("/api/auth/setup-admin", (_req,res)=>res.status(404).json({message:"Not found."}));
app.post(
  "/api/auth/login",
  loginLimiter,
  accountLoginLimiter,
  async (req, res) => {
    const email = String(req.body?.email || "")
        .trim()
        .toLowerCase(),
      password = String(req.body?.password || "");
    if (!email || !password || Buffer.byteLength(password, "utf8") > 72)
      return res
        .status(400)
        .json({ message: "Email and password are required." });
    const user = await db("users")
      .whereRaw("lower(email) = ?", [email])
      .first();
    if (
      !user?.is_active ||
      user.role !== "ADMIN" ||
      !user?.password_hash ||
      !(await bcrypt.compare(password, user.password_hash))
    )
      return res.status(401).json({ message: "Incorrect email or password." });
    if (
      process.env.NODE_ENV === "production" ||
      process.env.ADMIN_MFA === "true"
    ) {
      if (!req.body.code) {
        return res.json({
          mfaRequired: true,
          ...(await requestOtp(
            user.phone,
            "admin",
            user.id,
            String(req.body.language || "en"),
          )),
        });
      }
      if (
        !(await db.transaction((tx) =>
          consumeOtp(tx, user.phone, "admin", String(req.body.code), user.id),
        ))
      )
        throw errors(401, "Incorrect or expired verification code.");
    }
    await startSession(res, req, user);
    await db("users").where({ id: user.id }).update({ last_login_at: now() });
    const old = (req as any).actor;
    (req as any).actor = { id: user.id, name: user.name, role: user.role };
    await audit(db, req, "session", user.id, "LOGIN");
    (req as any).actor = old;
    res.json(publicSession(user));
  },
);
app.post("/api/auth/otp/request", otpLimiter, async (req, res) => {
  const phone = String(req.body?.phone || "").trim();
  if (!/^\d{10}$/.test(phone))
    return res
      .status(400)
      .json({ message: "Enter a valid 10-digit mobile number." });
  const user = await db("users")
    .where({ phone, is_active: true })
    .whereNot({ role: "ADMIN" })
    .first();
  res.json(
    await requestOtp(
      phone,
      "staff",
      user?.id || null,
      String(req.body.language || "en"),
    ),
  );
});
app.post("/api/auth/otp/verify", loginLimiter, async (req, res) => {
  const phone = String(req.body?.phone || "").trim(),
    code = String(req.body?.code || "").trim();
  if (!/^\d{10}$/.test(phone) || !/^\d{6}$/.test(code))
    return res
      .status(422)
      .json({ message: "Please enter a valid phone number and 6-digit OTP." });
  const challenge = await db.transaction((tx) =>
    consumeOtp(tx, phone, "staff", code),
  );
  if (!challenge)
    return res
      .status(401)
      .json({ message: "Incorrect or expired verification code." });
  const user = await db("users")
    .where({ id: challenge.user_id, phone, is_active: true })
    .whereNot({ role: "ADMIN" })
    .first();
  if (!user)
    return res
      .status(401)
      .json({ message: "Incorrect or expired verification code." });
  await startSession(res, req, user);
  await db("users").where({ id: user.id }).update({ last_login_at: now() });
  (req as any).actor = { id: user.id, name: user.name, role: user.role };
  await audit(db, req, "session", user.id, "LOGIN_OTP");
  res.json(publicSession(user));
});
app.get("/api/auth/me", authenticate, async (req, res) =>
  res.json({ user: actor(req), officeName: "Public Grievance Portal" }),
);
app.post("/api/auth/logout", authenticate, async (req, res) => {
  await audit(db, req, "session", actor(req).id, "LOGOUT");
  await endSession(res, req);
  res.json({ ok: true });
});

app.use("/api/public", publicGuardian);
app.use("/api", authenticate);
// Minister and legacy Viewer have read-only rights at the API boundary.
app.use("/api", (req, res, next) => {
  if (
    !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
    ["MINISTER", "VIEWER"].includes(actor(req).role)
  )
    return res.status(403).json({ message: "This role has read-only access." });
  next();
});
app.use("/api/applications/:id", async (req, res, next) => {
  await requireApplication(req, parse(id, req.params.id));
  next();
});
app.use("/api", protectedGuardian);
app.get("/api/overview", async (req, res) => {
  const who = actor(req),
    base = () =>
      scopeApplications(db("applications").where({ is_archived: false }), who);
  const recent = scopeApplications(
    appQuery().where("a.is_archived", false),
    who,
    "a.department_id",
  );
  const today = indiaDay(now());
  const [
    counts,
    byStatus,
    byCategory,
    activities,
    latest,
    chartItems,
    applicantCount,
  ] = await Promise.all([
    base()
      .select(
        db.raw("count(*) as total"),
        db.raw(
          "sum(case when status = 'Completed' then 1 else 0 end) as completed",
        ),
        db.raw(
          "sum(case when status not in ('Completed','Rejected') then 1 else 0 end) as pending",
        ),
        db.raw(
          "sum(case when priority = 'Urgent' and status not in ('Completed','Rejected') then 1 else 0 end) as urgent",
        ),
      )
      .first(),
    base().select("status").count({ count: "*" }).groupBy("status"),
    scopeApplications(
      db("applications as a")
        .leftJoin("lookups as l", "a.category_id", "l.id")
        .where("a.is_archived", false),
      who,
      "a.department_id",
    )
      .select("l.name as name")
      .count({ count: "*" })
      .groupBy("l.name")
      .orderBy("count", "desc")
      .limit(5),
    db("audit_logs")
      .where({ entity_type: "application" })
      .whereIn("entity_id", base().select("id"))
      .select(
        "id",
        "actor_name",
        "action",
        "entity_type",
        "entity_id",
        "created_at",
      )
      .orderBy("created_at", "desc")
      .limit(6),
    recent.orderBy("a.created_at", "desc").limit(6),
    base()
      .where(
        "created_at",
        ">=",
        new Date(Date.now() - 14 * 86400000).toISOString(),
      )
      .select("created_at"),
    base().countDistinct({ count: "applicant_id" }).first(),
  ]);
  const days = Array.from({ length: 14 }, (_, i) => {
    const date = indiaDay(
      new Date(Date.now() - (13 - i) * 86400000).toISOString(),
    );
    return {
      date,
      count: chartItems.filter((x: any) => indiaDay(x.created_at) === date)
        .length,
    };
  });
  const overdue = await base()
    .whereNotIn("status", ["Completed", "Rejected"])
    .where("due_date", "<", today)
    .where("due_date", "<>", "")
    .count({ n: "*" })
    .first();
  const assigned = await base()
    .where("assigned_to", who.id)
    .whereNotIn("status", ["Completed", "Rejected"])
    .count({ n: "*" })
    .first();
  res.json({
    stats: {
      total: Number(counts?.total || 0),
      completed: Number(counts?.completed || 0),
      pending: Number(counts?.pending || 0),
      urgent: Number(counts?.urgent || 0),
      applicants: Number(applicantCount?.count || 0),
      overdue: Number(overdue?.n || 0),
      assigned: Number(assigned?.n || 0),
    },
    statuses: byStatus.map((x: any) => ({
      name: x.status,
      value: Number(x.count),
    })),
    categories: byCategory.map((x: any) => ({
      name: x.name || "Other",
      value: Number(x.count),
    })),
    days,
    latest,
    activity: activities,
  });
});

app.get("/api/lookups", async (req, res) => {
  const kind = req.query.kind ? String(req.query.kind) : null;
  let q = db("lookups").orderBy("sort_order", "asc").orderBy("name", "asc");
  if (kind) q = q.where({ kind });
  if (req.query.all !== "true") q = q.where({ is_active: true });
  res.json({ data: await q });
});
app.post("/api/lookups", allowed("ADMIN"), async (req, res) => {
  const data = parse(lookupSchema, req.body);
  const exists = await db("lookups")
    .where({ kind: data.kind, name: data.name })
    .first();
  if (exists) throw errors(409, "This value already exists.");
  const row = {
    id: uid(),
    ...data,
    is_active: true,
    sort_order: 0,
    created_at: now(),
    updated_at: now(),
  };
  await db.transaction(async (tx) => {
    await tx("lookups").insert(row);
    await audit(tx, req, "lookup", row.id, "CREATED", null, row);
  });
  res.status(201).json({ data: row });
});
app.patch("/api/lookups/:id", allowed("ADMIN"), async (req, res) => {
  const idValue = parse(id, req.params.id),
    data = parse(lookupSchema.omit({ kind: true }).partial(), req.body);
  const extra: Record<string, any> = {};
  if (typeof req.body?.is_active === "boolean")
    extra.is_active = req.body.is_active;
  const update = clean({ ...data, ...extra, updated_at: now() });
  if (Object.keys(update).length < 2) throw errors(422, "Nothing to update.");
  const changed = await db.transaction(async (tx) => {
    const old = await tx("lookups").where({ id: idValue }).first();
    if (!old) throw errors(404, "Item not found");
    if (data.name) {
      const match = await tx("lookups")
        .where({ kind: old.kind, name: data.name })
        .whereNot({ id: idValue })
        .first();
      if (match) throw errors(409, "This value already exists.");
    }
    await tx("lookups").where({ id: idValue }).update(update);
    const row = await tx("lookups").where({ id: idValue }).first();
    await audit(tx, req, "lookup", idValue, "UPDATED", old, row);
    return row;
  });
  res.json({ data: changed });
});

app.get("/api/applicants", async (req, res) => {
  const { page, limit } = pagination(req);
  const search = String(req.query.search || "")
    .trim()
    .slice(0, 100);
  const q = scopeApplicants(
    db("applicants as p")
      .select("p.*")
      .select(
        scopeApplications(
          db("applications as a")
            .whereRaw("a.applicant_id = p.id")
            .where("a.is_archived", false),
          actor(req),
          "a.department_id",
        )
          .count("*")
          .as("application_count"),
      )
      .orderBy("p.created_at", "desc"),
    actor(req),
  );
  if (search)
    q.where((b) =>
      b
        .where("p.name", "like", `%${search}%`)
        .orWhere("p.phone", "like", `%${search}%`)
        .orWhere("p.city", "like", `%${search}%`),
    );
  res.json(await paginate(q, page, limit));
});
app.get("/api/applicants/:id", async (req, res) => {
  const record = await scopeApplicants(
    db("applicants").where({ id: parse(id, req.params.id) }),
    actor(req),
    "id",
  ).first();
  if (!record) throw errors(404, "Applicant not found");
  const applications = await scopeApplications(
    appQuery().where("a.applicant_id", record.id).where("a.is_archived", false),
    actor(req),
    "a.department_id",
  ).orderBy("a.created_at", "desc");
  res.json({ data: { ...record, applications } });
});
app.patch(
  "/api/applicants/:id",
  allowed(
    "ADMIN",
    "OFFICER",
    "STAFF",
    "PA",
    "SECTION_OFFICER",
    "DEPARTMENT_OFFICER",
  ),
  async (req, res) => {
    const target = parse(id, req.params.id),
      data = parse(applicantSchema.partial(), req.body);
    if (!Object.keys(data).length) throw errors(422, "Nothing to update.");
    const result = await db.transaction(async (tx) => {
      const before = await tx("applicants").where({ id: target }).first();
      if (scoped(actor(req)))
        throw errors(
          403,
          "Contact central office to update shared applicant information.",
        );
      if (!before) throw errors(404, "Applicant not found.");
      await tx("applicants")
        .where({ id: target })
        .update({ ...data, updated_at: now() });
      const after = await tx("applicants").where({ id: target }).first();
      await audit(tx, req, "applicant", target, "UPDATED", before, after);
      return after;
    });
    res.json({ data: result });
  },
);

app.get("/api/applications", async (req, res) => {
  const { page, limit } = pagination(req);
  const search = String(req.query.search || "")
    .trim()
    .slice(0, 100);
  const { status, direction, department, priority } = req.query;
  const q = scopeApplications(
    appQuery().where("a.is_archived", false).orderBy("a.created_at", "desc"),
    actor(req),
    "a.department_id",
  );
  if (req.query.mine === "true") q.where("a.assigned_to", actor(req).id);
  if (req.query.overdue === "true")
    q.where("a.due_date", "<", indiaDay(now()))
      .where("a.due_date", "<>", "")
      .whereNotIn("a.status", ["Completed", "Rejected"]);
  if (req.query.pending === "true")
    q.whereNotIn("a.status", ["Completed", "Rejected"]);
  if (search)
    q.where((b) =>
      b
        .where("a.reference", "like", `%${search}%`)
        .orWhere("p.name", "like", `%${search}%`)
        .orWhere("p.phone", "like", `%${search}%`)
        .orWhere("a.subject", "like", `%${search}%`),
    );
  if (status && String(status) !== "All") q.where("a.status", String(status));
  if (direction && String(direction) !== "All")
    q.where("a.direction", String(direction));
  if (department) q.where("a.department_id", String(department));
  if (priority) q.where("a.priority", String(priority));
  res.json(await paginate(q, page, limit));
});
app.get("/api/applications/:id", async (req, res) => {
  const key = parse(id, req.params.id);
  const found = await scopeApplications(
    appQuery().where("a.id", key).where("a.is_archived", false),
    actor(req),
    "a.department_id",
  ).first();
  if (!found) throw errors(404, "Application not found.");
  const [applicant, notes, documents, history] = await Promise.all([
    db("applicants").where({ id: found.applicant_id }).first(),
    db("notes as n")
      .leftJoin("users as u", "u.id", "n.author_id")
      .where({ "n.application_id": key, "n.is_deleted": false })
      .select("n.*", "u.name as author_name")
      .orderBy("n.created_at", "desc"),
    db("documents")
      .where({ application_id: key, is_deleted: false })
      .orderBy("created_at", "desc"),
    db("audit_logs")
      .where({ entity_type: "application", entity_id: key })
      .orderBy("created_at", "desc")
      .limit(80),
  ]);
  res.json({
    data: {
      ...found,
      applicant,
      notes,
      documents: documents.map(({ storage_key, ...rest }: any) => rest),
      history: history.map((row: any) => {
        const { before, after, ip, user_agent, request_id, ...safe } =
          publicAudit(row);
        return ["ADMIN", "OFFICER", "PA", "SECTION_OFFICER"].includes(
          actor(req).role,
        )
          ? publicAudit(row)
          : safe;
      }),
    },
  });
});
app.post(
  "/api/applications",
  allowed(
    "ADMIN",
    "OFFICER",
    "STAFF",
    "PA",
    "SECTION_OFFICER",
    "DEPARTMENT_OFFICER",
  ),
  async (req, res) => {
    const input = parse(applicationSchema, req.body);
    assertDepartment(actor(req), input.department_id);
    const row = await db.transaction(async (tx) => {
      for (const [key, kind] of [
        ["category_id", "category"],
        ["department_id", "department"],
        ["type_id", "applicant_type"],
      ] as const) {
        if (
          !(await tx("lookups")
            .where({ id: input[key], kind, is_active: true })
            .first())
        )
          throw errors(422, `Invalid or inactive ${kind}.`);
      }
      await validateAssignee(tx, input.assigned_to, input.department_id);
      const applicantData = input.applicant;
      let person = await tx("applicants")
        .where({ phone: applicantData.phone })
        .first();
      if (
        person &&
        (person.name.trim().toLowerCase() !==
          applicantData.name.trim().toLowerCase() ||
          (scoped(actor(req)) &&
            !(await scopeApplicants(
              tx("applicants").where({ id: person.id }),
              actor(req),
              "id",
            ).first())))
      )
        throw errors(
          409,
          "Applicant details need central office verification before linking this request.",
        );
      if (!person) {
        const personId = uid();
        await tx("applicants").insert({
          id: personId,
          ...clean(applicantData),
          created_at: now(),
          updated_at: now(),
        });
        person = await tx("applicants").where({ id: personId }).first();
        await audit(tx, req, "applicant", personId, "CREATED", null, person);
      }
      const existing = await tx("counters")
        .where({ key: "application" })
        .first();
      if (!existing)
        await tx("counters").insert({ key: "application", value: 0 });
      await tx("counters").where({ key: "application" }).increment("value", 1);
      const count = await tx("counters").where({ key: "application" }).first();
      const registerNo = await allocateNumber(
        tx,
        input.direction === "OUTWARD" ? "outward" : "inward",
      );
      const idValue = uid(),
        stamp = now(),
        reference = `EO-${indiaYear()}-${String(count.value).padStart(4, "0")}`;
      const doc = {
        id: idValue,
        reference,
        ...(input.direction === "OUTWARD"
          ? { outward_no: registerNo }
          : { inward_no: registerNo }),
        applicant_id: person.id,
        created_by: actor(req).id,
        created_at: stamp,
        updated_at: stamp,
        status: "Received",
        version: 1,
        is_archived: false,
        ...clean(
          Object.fromEntries(
            Object.entries(input).filter(([k]) => k !== "applicant"),
          ),
        ),
      };
      await tx("applications").insert(doc);
      await audit(tx, req, "application", idValue, "CREATED", null, doc);
      await queueSms(tx, doc, person.phone, actor(req).id, "submitted");
      return doc;
    });
    res.status(201).json({ data: await readApp(row.id) });
  },
);
app.patch(
  "/api/applications/:id",
  allowed(
    "ADMIN",
    "OFFICER",
    "STAFF",
    "PA",
    "SECTION_OFFICER",
    "DEPARTMENT_OFFICER",
  ),
  async (req, res) => {
    const target = parse(id, req.params.id),
      { version, ...input } = parse(updateApplicationSchema, req.body);
    if (!Object.keys(input).length) throw errors(422, "Nothing to update.");
    const updated = await db.transaction(async (tx) => {
      const before = await requireApplication(req, target, tx, true);
      if (before.version !== version)
        throw errors(
          409,
          "This application was updated by someone else. Refresh before saving.",
        );
      if (
        input.status &&
        input.status !== before.status &&
        !(
          [
            "ADMIN",
            "OFFICER",
            "PA",
            "SECTION_OFFICER",
            "DEPARTMENT_OFFICER",
          ] as string[]
        ).includes(actor(req).role)
      )
        throw errors(
          403,
          "Only an officer or admin can change application status.",
        );
      for (const [key, kind] of [
        ["category_id", "category"],
        ["department_id", "department"],
        ["type_id", "applicant_type"],
      ] as const) {
        if (
          input[key] &&
          !(await tx("lookups")
            .where({ id: input[key], kind, is_active: true })
            .first())
        )
          throw errors(422, `Invalid ${kind}.`);
      }
      assertDepartment(actor(req), input.department_id || before.department_id);
      if (
        actor(req).role === "STAFF" &&
        (["priority", "assigned_to", "department_id"] as const).some(
          (k) => input[k] !== undefined && input[k] !== before[k],
        )
      )
        throw errors(
          403,
          "Only officers may change assignment, department or priority.",
        );
      if (
        (input.assigned_to !== undefined &&
          input.assigned_to !== before.assigned_to) ||
        (input.department_id !== undefined &&
          input.department_id !== before.department_id)
      )
        await validateAssignee(
          tx,
          input.assigned_to === undefined
            ? before.assigned_to
            : input.assigned_to,
          input.department_id || before.department_id,
        );
      const payload = {
        ...input,
        updated_at: now(),
        version: before.version + 1,
        ...(input.status === "Completed"
          ? { completed_at: now() }
          : input.status && before.status === "Completed"
            ? { completed_at: null }
            : {}),
      };
      const modified = await tx("applications")
        .where({ id: target, version })
        .update(payload);
      if (!modified)
        throw errors(409, "Someone else updated this record. Refresh.");
      const after = await tx("applications").where({ id: target }).first();
      await audit(tx, req, "application", target, "UPDATED", before, after);
      if (input.status && input.status !== before.status) {
        const person = await tx("applicants")
          .where({ id: before.applicant_id })
          .first();
        if (person?.phone)
          await queueSms(tx, after, person.phone, actor(req).id, "status");
      }
      return after;
    });
    res.json({ data: await readApp(updated.id) });
  },
);
app.post(
  "/api/applications/:id/archive",
  allowed("ADMIN"),
  async (req, res) => {
    const target = parse(id, req.params.id);
    await db.transaction(async (tx) => {
      const old = await tx("applications")
        .where({ id: target })
        .forUpdate()
        .first();
      if (!old) throw errors(404, "Application not found.");
      if (old.is_archived) throw errors(409, "Already archived.");
      await tx("applications")
        .where({ id: target })
        .update({
          is_archived: true,
          updated_at: now(),
          version: old.version + 1,
        });
      await audit(tx, req, "application", target, "ARCHIVED", old, {
        ...old,
        is_archived: true,
      });
    });
    res.json({ ok: true });
  },
);
app.post(
  "/api/applications/:id/notes",
  allowed(
    "ADMIN",
    "OFFICER",
    "STAFF",
    "PA",
    "SECTION_OFFICER",
    "DEPARTMENT_OFFICER",
  ),
  async (req, res) => {
    const target = parse(id, req.params.id);
    const body = String(req.body?.body || "").trim();
    if (body.length < 2 || body.length > 2000)
      throw errors(422, "Note must contain 2 to 2,000 characters.");
    const record = {
      id: uid(),
      application_id: target,
      author_id: actor(req).id,
      body,
      created_at: now(),
      updated_at: now(),
    };
    await db.transaction(async (tx) => {
      await requireApplication(req, target, tx, true);
      await tx("notes").insert(record);
      await audit(tx, req, "note", record.id, "CREATED", null, record);
      await audit(tx, req, "application", target, "NOTE_ADDED", null, {
        note_id: record.id,
        excerpt: body.slice(0, 140),
      });
    });
    res.status(201).json({ data: { ...record, author_name: actor(req).name } });
  },
);
app.delete(
  "/api/applications/:id/notes/:noteId",
  allowed(
    "ADMIN",
    "OFFICER",
    "STAFF",
    "PA",
    "SECTION_OFFICER",
    "DEPARTMENT_OFFICER",
  ),
  async (req, res) => {
    const target = parse(id, req.params.id),
      noteId = parse(id, req.params.noteId);
    await db.transaction(async (tx) => {
      await requireApplication(req, target, tx, true);
      const old = await tx("notes")
        .where({ id: noteId, application_id: target, is_deleted: false })
        .first();
      if (!old) throw errors(404, "Note not found.");
      if (old.author_id !== actor(req).id && actor(req).role !== "ADMIN")
        throw errors(403, "Only the author or admin can remove this note.");
      await tx("notes")
        .where({ id: noteId })
        .update({ is_deleted: true, updated_at: now() });
      await audit(tx, req, "note", noteId, "REMOVED", old, {
        ...old,
        is_deleted: true,
      });
      await audit(tx, req, "application", target, "NOTE_REMOVED", null, {
        note_id: noteId,
      });
    });
    res.json({ ok: true });
  },
);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
});
app.post(
  "/api/applications/:id/documents",
  allowed(
    "ADMIN",
    "OFFICER",
    "STAFF",
    "PA",
    "SECTION_OFFICER",
    "DEPARTMENT_OFFICER",
  ),
  upload.single("file"),
  async (req, res) => {
    const target = parse(id, req.params.id);
    if (!req.file) throw errors(422, "Choose a file to upload.");
    await requireApplication(req, target);
    const meta = await saveFile(req.file.buffer);
    const record = {
      id: uid(),
      application_id: target,
      uploaded_by: actor(req).id,
      original_name: req.file.originalname
        .replace(/[\\/\x00-\x1f]/g, "_")
        .slice(0, 220),
      mime: meta.mime,
      size: meta.size,
      storage_key: meta.key,
      sha256: meta.sha256,
      is_deleted: false,
      created_at: now(),
    };
    try {
      await db.transaction(async (tx) => {
        await requireApplication(req, target, tx, true);
        const quota = await tx("documents")
          .where({ application_id: target, is_deleted: false })
          .count({ n: "*" })
          .sum({ bytes: "size" })
          .first();
        if (
          Number(quota?.n) >= 30 ||
          Number(quota?.bytes || 0) + record.size > 100 * 1024 * 1024
        )
          throw errors(422, "Application attachment quota reached.");
        await tx("documents").insert(record);
        await audit(tx, req, "document", record.id, "UPLOADED", null, {
          ...record,
          storage_key: "[private]",
        });
        await audit(tx, req, "application", target, "DOCUMENT_UPLOADED", null, {
          document_id: record.id,
          name: record.original_name,
        });
      });
    } catch (e) {
      await discardFile(meta.key);
      throw e;
    }
    const { storage_key, ...safe } = record;
    res.status(201).json({ data: safe });
  },
);
app.get("/api/documents/:id/download", async (req, res) => {
  const record = await db("documents")
    .where({ id: parse(id, req.params.id), is_deleted: false })
    .first();
  if (!record) throw errors(404, "Document not found.");
  await requireApplication(req, record.application_id);
  try {
    const content = await readFile(record.storage_key);
    await audit(db, req, "document", record.id, "DOWNLOADED");
    res.set({
      "Content-Type": record.mime,
      "Content-Length": String(content.length),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(record.original_name)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    });
    res.end(content);
  } catch {
    throw errors(
      404,
      "Stored file unavailable. Configure persistent object storage for production.",
    );
  }
});
app.delete(
  "/api/documents/:id",
  allowed("ADMIN", "OFFICER", "PA", "SECTION_OFFICER"),
  async (req, res) => {
    const target = parse(id, req.params.id);
    await db.transaction(async (tx) => {
      const old = await tx("documents")
        .where({ id: target, is_deleted: false })
        .first();
      if (!old) throw errors(404, "Document not found.");
      await requireApplication(req, old.application_id, tx, true);
      await tx("documents").where({ id: target }).update({ is_deleted: true });
      await audit(
        tx,
        req,
        "document",
        target,
        "REMOVED",
        { ...old, storage_key: "[private]" },
        { ...old, storage_key: "[private]", is_deleted: true },
      );
      await audit(
        tx,
        req,
        "application",
        old.application_id,
        "DOCUMENT_REMOVED",
        null,
        { document_id: target, name: old.original_name },
      );
    });
    res.json({ ok: true });
  },
);

app.get(
  "/api/users",
  allowed(
    "ADMIN",
    "OFFICER",
    "STAFF",
    "PA",
    "SECTION_OFFICER",
    "DEPARTMENT_OFFICER",
  ),
  async (req, res) => {
    const { page, limit } = pagination(req);
    const search = String(req.query.search || "")
      .trim()
      .slice(0, 100);
    const q = db("users as u")
      .leftJoin("lookups as d", "d.id", "u.department_id")
      .select(
        "u.id",
        "u.name",
        "u.role",
        "u.department_id",
        "u.is_active",
        "u.created_at",
        "d.name as department_name",
      )
      .orderBy("u.created_at", "asc");
    if (actor(req).role === "ADMIN") {
      q.select("u.email", "u.phone", "u.last_login_at");
    } else {
      q.where("u.is_active", true).whereNotIn("u.role", ["MINISTER", "VIEWER"]);
      if (scoped(actor(req)))
        q.where("u.department_id", actor(req).department_id || "");
    }
    if (search)
      q.where((qb) => {
        qb.where("u.name", "like", `%${search}%`);
        if (actor(req).role === "ADMIN")
          qb.orWhere("u.phone", "like", `%${search}%`).orWhere(
            "u.email",
            "like",
            `%${search}%`,
          );
      });
    res.json(await paginate(q, page, limit));
  },
);
app.post("/api/users", allowed("ADMIN"), async (req, res) => {
  const input = parse(createUserSchema, req.body);
  await validateDepartment(db, input.role, input.department_id || null);
  if (input.role === "ADMIN" && !input.email)
    throw errors(422, "An administrator must have an email address.");
  if (input.role === "ADMIN" && (!input.password || input.password.length < 14))
    throw errors(
      422,
      "An admin account needs an initial password of at least 14 characters.",
    );
  const doc = {
    id: uid(),
    name: input.name,
    email: input.email?.toLowerCase() || null,
    phone: input.phone,
    role: input.role,
    department_id: input.department_id || null,
    password_hash: input.password
      ? await bcrypt.hash(input.password, 12)
      : null,
    is_active: true,
    created_by: actor(req).id,
    created_at: now(),
    updated_at: now(),
  };
  if (
    await db("users")
      .where({ phone: doc.phone })
      .orWhere({ email: doc.email || "__no_email__" })
      .first()
  )
    throw errors(409, "Email or phone is already registered.");
  await db.transaction(async (tx) => {
    await tx("users").insert(doc);
    await audit(tx, req, "user", doc.id, "CREATED", null, publicUser(doc));
  });
  res.status(201).json({ data: publicUser(doc) });
});
app.patch("/api/users/:id", allowed("ADMIN"), async (req, res) => {
  const target = parse(id, req.params.id),
    input = parse(updateUserSchema, req.body);
  if (!Object.keys(input).length) throw errors(422, "Nothing to update.");
  const data = await db.transaction(async (tx) => {
    const old = await tx("users").where({ id: target }).first();
    if (!old) throw errors(404, "User not found.");
    if(evaluationMode && old.email === "admin") throw errors(422, "The evaluation administrator is fixed until evaluation mode ends.");
    if (
      target === actor(req).id &&
      (input.is_active === false || (input.role && input.role !== "ADMIN"))
    )
      throw errors(422, "You cannot remove your own admin access.");
    if (
      old.role === "ADMIN" &&
      (input.is_active === false || (input.role && input.role !== "ADMIN"))
    ) {
      const admins = await tx("users")
        .where({ role: "ADMIN", is_active: true })
        .count({ count: "*" })
        .first();
      if (Number(admins?.count) < 2)
        throw errors(422, "Cannot disable the last administrator.");
    }
    const role = input.role || old.role,
      dept =
        input.department_id === undefined
          ? old.department_id
          : input.department_id;
    await validateDepartment(tx, role, dept);
    if (
      role === "ADMIN" &&
      (!old.password_hash ||
        !(input.email === undefined ? old.email : input.email))
    )
      throw errors(
        422,
        "Admin accounts need a password and email; create a new admin instead.",
      );
    if (input.email !== undefined)
      input.email = input.email?.toLowerCase() || null;
    await tx("users")
      .where({ id: target })
      .update({ ...input, updated_at: now() });
    if (
      input.phone ||
      input.role ||
      input.department_id !== undefined ||
      input.is_active === false
    ) {
      await tx("otp_challenges")
        .where({ user_id: target })
        .whereNull("consumed_at")
        .update({ consumed_at: now() });
    }
    if (
      input.phone ||
      input.role ||
      input.department_id !== undefined ||
      input.is_active === false
    )
      await tx("sessions")
        .where({ user_id: target })
        .whereNull("revoked_at")
        .update({ revoked_at: now() });
    const fresh = await tx("users").where({ id: target }).first();
    await audit(
      tx,
      req,
      "user",
      target,
      "UPDATED",
      publicUser(old),
      publicUser(fresh),
    );
    return publicUser(fresh);
  });
  res.json({ data });
});
app.get(
  "/api/audit",
  allowed("ADMIN", "OFFICER", "PA", "SECTION_OFFICER"),
  async (req, res) => {
    const { page, limit } = pagination(req);
    const { entity_type, action, actor_id } = req.query;
    const q = db("audit_logs").orderBy("created_at", "desc");
    if (entity_type) q.where({ entity_type: String(entity_type) });
    if (action) q.where({ action: String(action) });
    if (actor_id) q.where({ actor_id: String(actor_id) });
    const result = await paginate(q, page, limit);
    res.json({
      ...result,
      data: result.data.map((row: any) => {
        const x = publicAudit(row);
        if (actor(req).role === "ADMIN") return x;
        const { before, after, ip, user_agent, request_id, ...safe } = x;
        return safe;
      }),
    });
  },
);
app.get(
  "/api/notifications",
  allowed("ADMIN", "OFFICER", "PA", "SECTION_OFFICER"),
  async (req, res) => {
    const { page, limit } = pagination(req);
    const q = db("notification_outbox as n")
      .leftJoin("applications as a", "a.id", "n.application_id")
      .select("n.*", "a.reference")
      .orderBy("n.created_at", "desc");
    if (req.query.status) q.where("n.status", String(req.query.status));
    res.json({ ...(await paginate(q, page, limit)), sms: smsState() });
  },
);
app.post("/api/notifications/:id/send", allowed("ADMIN"), async (req, res) => {
  const target = parse(id, req.params.id);
  const previous = await db("notification_outbox")
    .where({ id: target })
    .first();
  if (!previous) throw errors(404, "Notification not found.");
  if (!["draft", "queued", "failed"].includes(previous.status))
    throw errors(409, "This notification has already been processed.");
  if (smsState().provider === "not-configured")
    throw errors(409, "Configure a real SMS provider before sending.");
  let error: any = null;
  try {
    await dispatchSms(target);
  } catch (e) {
    error = e;
  }
  const current = await db("notification_outbox").where({ id: target }).first();
  await audit(
    db,
    req,
    "notification",
    target,
    error ? "SEND_FAILED" : "SENT",
    previous,
    current,
  );
  if (error) throw error;
  res.json({ data: current });
});
app.get("/api/config", async (req, res) =>
  res.json({
    sms: smsState(),
    fileStorage:
      process.env.STORAGE_DRIVER === "s3"
        ? "persistent-object-storage"
        : "local-development",
    roles: [
      "ADMIN",
      "OFFICER",
      "STAFF",
      "VIEWER",
      "PA",
      "SECTION_OFFICER",
      "DEPARTMENT_OFFICER",
      "MINISTER",
    ],
    statuses: ["Received", "In Progress", "Reviewed", "Completed", "Rejected"],
    officeName: "Public Grievance Portal",
  }),
);

// Vite production bundle is served by the same Node process (one free hosting service).
const assets = path.join(ROOT, "apps/web/dist");
if (fs.existsSync(path.join(assets, "index.html"))) {
  app.use(express.static(assets, { maxAge: "1h", index: false }));
  app.get("/{*splat}", (req, res, next) => {
    if (req.path.startsWith("/api/")) return next();
    res.sendFile(path.join(assets, "index.html"));
  });
}
app.use((req, res) => res.status(404).json({ message: "Route not found." }));
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    res
      .status(err.code === "LIMIT_FILE_SIZE" ? 413 : 422)
      .json({
        message:
          "Attachment limit: up to 5 files, each no larger than 8 MB for public applications.",
      });
    return;
  }
  const status = Number(
    err.status ||
      err.statusCode ||
      (err.code === "SQLITE_CONSTRAINT_UNIQUE" || err.code === "23505"
        ? 409
        : 500),
  );
  const safeStatus = status >= 400 && status < 600 ? status : 500;
  if (safeStatus === 500)
    console.error("[API ERROR]", {
      requestId: (_req as any).requestId,
      code: err.code || "INTERNAL_ERROR",
    });
  res
    .status(safeStatus)
    .json({
      message:
        safeStatus === 500
          ? "Something went wrong. Please try again."
          : err.message || "Request failed.",
      ...(err.details ? { details: err.details } : {}),
    });
});
