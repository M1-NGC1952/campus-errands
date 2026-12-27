import { getDatabase } from "@netlify/database";
import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);
const digest = (v) => createHash("sha256").update(v).digest("hex");
const token = () => randomBytes(32).toString("hex");
const cookie = "__Host-kj";
class Invalid extends Error {}
function requireValue(ok, msg = "请检查输入内容") {
  if (!ok) throw new Invalid(msg);
}

export async function market(req, db, ip) {
  const reply = (data, status = 200, sid) => {
    const headers = {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    };
    if (sid !== undefined)
      headers["Set-Cookie"] =
        cookie +
        "=" +
        sid +
        "; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=" +
        (sid ? 1209600 : 0);
    return Response.json(data, { headers, status });
  };
  const query = async (text, ...params) => (await db.query(text, params)).rows;
  try {
    const url = new URL(req.url);
    const write = req.method === "POST";
    if (!write && req.method !== "GET") return reply({}, 405);
    if (
      write &&
      (req.headers.get("origin") !== url.origin ||
        req.headers.get("content-type") !== "application/json")
    )
      return reply({ error: "请求来源无效" }, 403);

    if (!write && url.searchParams.has("image")) {
      const post = url.searchParams.get("image");
      const idx = url.searchParams.get("i");
      requireValue(/^[a-f0-9-]{36}$/.test(post) && /^[0-5]$/.test(idx));
      const [row] = await query(
        "select encode(case when $3 then thumbnail else photo end,'base64') as payload from kj_post_images where post=$1 and position=$2",
        post,
        Number(idx),
        url.searchParams.has("thumb"),
      );
      if (!row?.payload) return reply({ error: "图片不存在" }, 404);
      return new Response(Buffer.from(row.payload, "base64"), {
        headers: {
          "Content-Type": "image/jpeg",
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "private, max-age=300",
        },
      });
    }
    const raw = write ? await req.text() : "";
    requireValue(raw.length <= 3550000, "图片太大，请减少图片后重试");
    const body = write ? JSON.parse(raw) : {};
    requireValue(body && typeof body === "object");
    requireValue(raw.length < 12000 || body.action === "publish");
    const field = (k, max, min = 1) => {
      const s = typeof body[k] === "string" ? body[k].trim() : "";
      requireValue(s.length >= min && s.length <= max);
      return s;
    };
    const sid = digest(
      (req.headers.get("cookie") || "").match(
        /(?:^|; *)__Host-kj=([0-9a-f]{64})/,
      )?.[1] || "",
    );
    const [me] = await query(
      "select u.id,u.name from kj_users u join kj_sessions s on u.id=s.uid where s.digest=$1 and s.expires>now()",
      sid,
    );
    const uid = me?.id || null;
    if (!write) {
      if (url.searchParams.has("chat")) {
        if (!me) return reply({ error: "请登录" }, 401);
        const other = url.searchParams.get("chat");
        requireValue(/^[a-f0-9-]{36}$/.test(other));
        const messages = await query(
          "select sender,body,created from kj_messages where (sender=$1 and recipient=$2) or (sender=$2 and recipient=$1) order by id desc limit 100",
          uid,
          other,
        );
        return reply({ messages: messages.reverse() });
      }
      const posts = await query(
        `select p.id,p.category,p.owner,u.name,p.title,p.body,p.place,p.info,p.day::text as day,p.created,
 (select count(*)::int from kj_post_images where post=p.id) as image_count,
 exists(select 1 from kj_members where post=p.id and uid=$1 and kind='join') as joined,
 exists(select 1 from kj_members where post=p.id and uid=$1 and kind='save') as saved,
 (select count(*)::int from kj_members where post=p.id and kind='join') as total
 from kj_posts p join kj_users u on u.id=p.owner
 where p.id in (select id from kj_posts order by created desc limit 300) or p.owner=$1 or exists(select 1 from kj_members where post=p.id and uid=$1)
 order by p.created desc`,
        uid,
      );
      const inbox = me
        ? await query(
            `select distinct on(u.id) u.id,u.name,m.body,m.created
 from kj_messages m join kj_users u on u.id=case when m.sender=$1 then m.recipient else m.sender end
 where m.sender=$1 or m.recipient=$1 order by u.id,m.id desc`,
            uid,
          )
        : [];
      return reply({
        me: me || null,
        posts,
        inbox: inbox.sort((a, b) => new Date(b.created) - new Date(a.created)),
      });
    }
    const { action } = body;
    if (action === "logout") {
      await query("delete from kj_sessions where digest=$1", sid);
      return reply({}, 200, "");
    }
    const auth = ["register", "login"].includes(action);
    if (!auth && !me) return reply({ error: "请先登录" }, 401);
    const [rate] = await query(
      `insert into kj_attempts as a values($1,1,now()+interval '5 minutes')
 on conflict(bucket) do update set hits=case when a.expires<now() then 1 else a.hits+1 end,
 expires=case when a.expires<now() then now()+interval '5 minutes' else a.expires end returning hits`,
      auth ? "auth:" + digest(ip) : uid,
    );
    if (rate.hits > (auth ? 30 : 120))
      return reply({ error: "操作过于频繁，请稍后重试" }, 429);
    if (auth) {
      const name = field("name", 18, 2);
      requireValue(
        /^[\p{L}\p{N}_-]+$/u.test(name),
        "用户名限 2–18 位中英文、数字、下划线或短横线",
      );
      const pass = body.password;
      requireValue(
        typeof pass === "string" && pass.length >= 8 && pass.length <= 128,
        "密码长度为 8–128 位",
      );
      let user;
      if (action === "register") {
        const salt = token();
        const hash = await derive(pass, salt, 64);
        [user] = await query(
          "insert into kj_users(name,password_hash) values($1,$2) on conflict do nothing returning id",
          name,
          salt + ":" + hash.toString("hex"),
        );
        requireValue(user, "用户名已被使用");
      } else {
        [user] = await query(
          "select id,password_hash from kj_users where name=$1",
          name,
        );
        const [salt, hash] = user
          ? user.password_hash.split(":")
          : [token(), ""];
        const actual = await derive(pass, salt, 64);
        requireValue(
          user && timingSafeEqual(actual, Buffer.from(hash, "hex")),
          "用户名或密码错误",
        );
      }
      const fresh = token();
      await query(
        "insert into kj_sessions(digest,uid) values($1,$2)",
        digest(fresh),
        user.id,
      );
      await query(
        "delete from kj_sessions where digest=$1 or expires<now()",
        sid,
      );
      return reply({}, 200, fresh);
    }
    if (action === "publish") {
      requireValue([0, 1, 2, 3].includes(body.category));
      const day = field("day", 10);
      requireValue(
        /^\d{4}-\d\d-\d\d$/.test(day) &&
          Number.isFinite(Date.parse(day)) &&
          new Date(day).toISOString().startsWith(day),
        "日期无效",
      );

      const images = body.images ?? [];
      requireValue(
        Array.isArray(images) && images.length <= 6,
        "最多上传 6 张图片",
      );
      function jpeg(value, max) {
        requireValue(
          typeof value === "string" &&
            value.length <= 4 * Math.ceil(max / 3) &&
            /^[A-Za-z0-9+/]+={0,2}$/.test(value),
          "图片数据无效",
        );
        const bytes = Buffer.from(value, "base64");
        requireValue(
          bytes.length <= max &&
            bytes.length >= 32 &&
            bytes.readUInt16BE(0) === 0xffd8 &&
            bytes.readUInt16BE(bytes.length - 2) === 0xffd9,
          "图片格式或大小不符",
        );
        return value;
      }
      const pictures = images.map((v) => jpeg(v, 430080));
      const cover = pictures.length ? jpeg(body.cover, 49152) : null;
      await query(
        `with published as (
           insert into kj_posts(owner,category,title,body,place,info,day)
           values($1,$2,$3,$4,$5,$6,$7) returning id
         )
         insert into kj_post_images(post,position,photo,thumbnail)
         select published.id, ord-1,decode(value,'base64'),
          case when ord=1 then decode($9::text,'base64') end
         from published cross join jsonb_array_elements_text($8::jsonb) with ordinality as img(value,ord)`,
        uid,
        body.category,
        field("title", 60),
        field("body", 1500),
        field("place", 42),
        field("info", 24),
        day,
        JSON.stringify(pictures),
        cover,
      );
      return reply({});
    }
    const id = field("id", 36, 36);
    requireValue(/^[a-f0-9-]{36}$/.test(id));
    if (action === "send") {
      const rows = await query(
        "insert into kj_messages(sender,recipient,body) select $1,id,$3 from kj_users where id=$2 and id<>$1 returning id",
        uid,
        id,
        field("body", 1000),
      );
      requireValue(rows.length, "收件人无效");
    } else if (action === "members") {
      const members = await query(
        "select u.id,u.name from kj_members m join kj_users u on u.id=m.uid join kj_posts p on p.id=m.post where p.owner=$1 and p.id=$2 and m.kind='join'",
        uid,
        id,
      );
      return reply({ members });
    } else if (action === "remove") {
      const rows = await query(
        "delete from kj_posts where id=$1 and owner=$2 returning id",
        id,
        uid,
      );
      requireValue(rows.length, "动态不存在或无权操作");
    } else {
      requireValue(
        ["save", "join"].includes(action) && typeof body.enabled === "boolean",
      );
      if (body.enabled) {
        const rows = await query(
          `insert into kj_members(uid,post,kind) select $1,id,$3 from kj_posts where id=$2 and (owner<>$1 or $3='save') on conflict do nothing returning post`,
          uid,
          id,
          action,
        );
        if (!rows.length)
          requireValue(
            (
              await query(
                "select 1 from kj_members where uid=$1 and post=$2 and kind=$3",
                uid,
                id,
                action,
              )
            ).length,
            "无法报名自己的动态或动态已下架",
          );
      } else
        await query(
          "delete from kj_members where uid=$1 and post=$2 and kind=$3",
          uid,
          id,
          action,
        );
    }
    return reply({});
  } catch (e) {
    if (e instanceof Invalid || e instanceof SyntaxError)
      return reply({ error: e.message }, 400);
    console.error("market query failure", e.code || e.name);
    return reply({ error: "服务暂时不可用，请稍后再试" }, 500);
  }
}
let pool;
export default async function handler(req, context) {
  pool ??= getDatabase().pool;
  return market(req, pool, context.ip);
}
