/* Sweeps every form on the admin pages and checks that posting them never
   creates a Dexter mission by accident. */
import { SignJWT } from "jose";
import { MongoClient } from "mongodb";

const BASE = process.env.BASE_URL || "http://localhost:3000";
/*
 * No fallback secret here, on purpose. A real AUTH_SECRET used to be committed
 * as the default, which meant anyone with the repository could mint a control-room
 * cookie. That secret (and the Atlas password that sat beside it) must be
 * ROTATED — it is in the repository history and cannot be unsnashed by deleting
 * the line. Run this script with AUTH_SECRET from your .env:
 *
 *   AUTH_SECRET=… BASE_URL=http://localhost:3000 node form-sweep.mjs
 */
const SECRET = new TextEncoder().encode(process.env.AUTH_SECRET ?? "");
if (SECRET.byteLength < 32) {
  console.error("AUTH_SECRET is missing or shorter than 32 characters. Refusing to mint tokens.");
  process.exit(1);
}

async function token(role, sub, name) {
  return new SignJWT({ role, name })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(SECRET);
}

function parseForms(html) {
  const forms = [];
  const re = /<form\b([^>]*)>([\s\S]*?)<\/form>/g;
  let match;
  while ((match = re.exec(html)) !== null) {
    const inner = match[2];
    const fields = {};
    const fieldRe = /<input\b([^>]*)\/?>/g;
    let field;
    while ((field = fieldRe.exec(inner)) !== null) {
      const attrs = field[1];
      if ((attrs.match(/type="([^"]*)"/) || [, ""])[1] !== "hidden") continue;
      const name = (attrs.match(/name="([^"]*)"/) || [, ""])[1];
      const value = (attrs.match(/value="([^"]*)"/) || [, ""])[1];
      if (!name) continue;
      fields[name] = value
        .replace(/&quot;/g, '"')
        .replace(/&#x27;/g, "'")
        .replace(/&amp;/g, "&");
    }
    const button = (inner.match(/<button[^>]*>([\s\S]*?)<\/button>/) || [, ""])[1]
      .replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&")
      .trim();
    forms.push({ fields, button });
  }
  return forms;
}

function multipart(fields) {
  const boundary = "----sweep" + Math.random().toString(36).slice(2);
  const parts = Object.entries(fields).map(
    ([name, value]) =>
      `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`,
  );
  parts.push(`--${boundary}--\r\n`);
  return { body: parts.join(""), boundary };
}

async function main() {
  const cookie = `tlh_session=${await token("admin", "admin", "Event Control")}`;
  const client = new MongoClient(
    process.env.DATABASE,
  );
  await client.connect();
  const db = client.db(process.env.DATABASE_NAME || "last-heist");
  const missions = db.collection("dexterMissions");
  const before = await missions.countDocuments({});

  const pages = [
    "/admin",
    "/admin/teams",
    "/admin/tasks",
    "/admin/dexter",
    "/admin/rounds",
    "/admin/settings",
  ];

  for (const page of pages) {
    const res = await fetch(BASE + page, { headers: { cookie } });
    const html = (await res.text()).replace(/<!-- -->/g, "");
    const forms = parseForms(html);
    console.log(`\n${page}: ${forms.length} form(s)`);
    for (const form of forms) {
      const { body, boundary } = multipart(form.fields);
      const post = await fetch(BASE + page, {
        method: "POST",
        headers: {
          "content-type": `multipart/form-data; boundary=${boundary}`,
          origin: BASE,
          cookie,
        },
        body,
        redirect: "manual",
      });
      console.log(`   post "${form.button}" -> ${post.status}`);
    }
  }

  const after = await missions.countDocuments({});
  console.log(`\nmissions before ${before}, after ${after}`);
  if (after !== before) {
    const extra = await missions
      .find({ _id: { $nin: [] } })
      .sort({ createdAt: -1 })
      .limit(after - before)
      .toArray();
    for (const m of extra) {
      console.log(`  NEW MISSION: "${m.title}" scope=${m.scope} created=${m.createdAt}`);
      await missions.deleteOne({ _id: m._id });
    }
  }
  await client.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});