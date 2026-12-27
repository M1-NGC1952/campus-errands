const $ = (id) => document.getElementById(id);
const icon = (n) => icons[n];
const cats = ["全部", "闲置摊", "互助站", "研习社", "组队局"];
const symbols = ["shopping-bag", "hand-heart", "book-open", "users"];
const shapes = ["flower", "star", "circle", "triangle"];
const pages = ["逛集市", "我的收藏", "我的日程", "私信", "个人中心"];
const api = "/.netlify/functions/market";
const esc = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const dayKey = (d) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
const format = (t) =>
  new Date(t).toLocaleString("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
let me = null,
  posts = [],
  inbox = [],
  filter = 0,
  more = false,
  page = 0,
  d = new Date(),
  thread = null,
  revision = 0,
  timer;
const panel = $("panel");
function flash(s) {
  clearTimeout(timer);
  $("flash").textContent = s;
  timer = setTimeout(() => ($("flash").textContent = ""), 3000);
}
async function request(data, query = "") {
  const res = await fetch(
    api + query,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : { cache: "no-store" },
  );
  if (!res.headers.get("content-type")?.includes("application/json"))
    throw Error("服务暂时无法连接，请刷新重试");
  const result = await res.json();
  if (!res.ok) throw Error(result.error || "服务暂时不可用");
  return result;
}
function report(e) {
  if (panel.open) $("err").textContent = e.message;
  else flash(e.message);
}
async function refresh() {
  const seq = ++revision;
  const data = await request();
  if (seq !== revision) return;
  if (me && data.me?.id !== me.id) {
    panel.close();
    page = 0;
    thread = null;
  }
  ({ me, posts, inbox } = data);
  render();
  calendar();
}
function modal(title, html) {
  thread = null;
  $("subject").textContent = title;
  $("desc").innerHTML = html;
  $("err").textContent = "";
  panel.showModal();
  panel.scrollTop = 0;
}
function form(title, fields, submit, action, extra = "") {
  modal(
    title,
    "<form>" +
      fields +
      '<button type="submit" class="dark">' +
      submit +
      "</button></form>" +
      extra,
  );
  const el = panel.querySelector("form");
  el.onsubmit = async (e) => {
    e.preventDefault();
    const btn = el.querySelector("button.dark");
    btn.disabled = true;
    $("err").textContent = "";
    try {
      await action(Object.fromEntries(new FormData(el)));
    } catch (e) {
      report(e);
    } finally {
      btn.disabled = false;
    }
  };
}
async function update(data, msg) {
  await request(data);
  panel.close();
  thread = null;
  flash(msg);
  await refresh();
}
function auth(reg = false) {
  form(
    reg ? "注册课间集市" : "登录课间集市",
    '<label>用户名<input required name="name" minlength="2" maxlength="18" autocomplete="username" placeholder="2–18 位中文、字母或数字"></label><label>密码<input type="password" name="password" minlength="8" maxlength="128" required autocomplete="' +
      (reg ? "new" : "current") +
      '-password" placeholder="至少 8 位"></label>',
    reg ? "注册并登录" : "登录",
    async (data) => {
      await update(
        { ...data, action: reg ? "register" : "login" },
        reg ? "注册成功" : "登录成功",
      );
    },
    '<button onclick="auth(' +
      !reg +
      ')">' +
      (reg ? "已有账号，去登录" : "新同学？注册账号") +
      "</button>",
  );
}
function publish(choice = filter - 1) {
  if (!me) return auth();
  let pictures;
  form(
    "发布动态",
    `<label>分类<select name="category">${cats
      .slice(1)
      .map(
        (c, i) =>
          `<option value="${i}" ${choice === i ? "selected" : ""}>${c}</option>`,
      )
      .join("")}</select></label>
 <label>标题<input name="title" required maxlength="60" placeholder="想分享什么？"></label>
 <label>详情<textarea name="body" required maxlength="1500" placeholder="物品状况、活动时间、报名要求…"></textarea></label>
 <label>地点<input required name="place" maxlength="42" placeholder="图书馆南门"></label>
 <label>日期<input type="date" name="day" required value="${dayKey(d)}"></label>
 <label>价格、酬谢或招募说明<input name="info" required maxlength="24" placeholder="例如 ¥ 50、免费或招募 3 人"></label>
 <label>配图（选填） <span id="photoCount">0 / 6</span><input id="pictures" type="file" multiple accept="image/jpeg,image/png,image/webp"></label>
 <small>最多 6 张，首图作封面。支持 JPG、PNG、WebP，每张不超过 15 MB，上传前自动压缩。</small>
 <div id="previews"></div><small role="status" id="photoNote"></small>
 <small>内容将公开展示，请勿填写私人联系方式。</small>`,
    "确认发布",
    async (data) => {
      page = filter = 0;
      $("q").value = "";
      await update(
        {
          ...data,
          category: Number(data.category),
          action: "publish",
          images: pictures.map((p) => p.image),
          cover: pictures[0]?.thumb,
        },
        "已发布到集市",
      );
    },
  );
  pictures = photoPicker();
}
function openPost(id) {
  const example = examples.find((p) => p.id === id);
  if (example) {
    const { category, title, name, place, body, info, photo } = example;
    return modal(
      cats[category + 1] + " · 示例",
      `${gallery([photo])}<h2>${esc(title)}</h2><small>示例人物 · ${esc(name)} ｜ ${esc(place)}</small><p>${esc(body)}</p><b>${esc(info)}</b><small>示例动态 · AI 配图，仅供浏览</small><button class="dark" onclick="publish(${category})">发布我的${cats[category + 1]}动态</button>`,
    );
  }
  const p = posts.find((p) => p.id === id);
  if (!p) return flash("动态已下架");
  const mine = p.owner === me?.id;
  modal(
    cats[p.category + 1],
    `${gallery(Array.from({ length: p.image_count }, (_, i) => postPhoto(id, i)))}<h2>${esc(p.title)}</h2><small>${esc(p.name)} · ${format(p.created)} 发布</small>
 <p>${esc(p.body)}</p><b>${esc(p.info)}</b><div>${p.day} · ${esc(p.place)}</div>
 <button onclick="togglePost('save','${id}',${!p.saved})">${p.saved ? "取消收藏" : "收藏"}</button>
 ${
   mine
     ? `<button class="dark" onclick="members('${id}')">查看报名（${p.total}）</button><button class="danger" onclick="removePost('${id}')">下架动态</button>`
     : `<button class="dark" onclick="togglePost('join','${id}',${!p.joined})">${p.joined ? "取消报名" : "报名"} · ${p.total} 人已报名</button><button onclick="chat('${p.owner}','${p.name}')">私信发布者</button>`
 }`,
  );
}
async function togglePost(action, id, enabled) {
  if (!me) return auth();
  await update(
    { action, id, enabled },
    action === "save"
      ? enabled
        ? "已收藏"
        : "已取消收藏"
      : enabled
        ? "报名成功，已加入我的日程"
        : "已取消报名",
  );
}
function removePost(id) {
  if (confirm("下架后将同时删除该动态的报名和收藏，确定继续吗？"))
    return update({ action: "remove", id }, "已下架");
}
async function members(id) {
  const { members } = await request({ action: "members", id });
  modal(
    "报名名单",
    members
      .map(
        (u) =>
          `<button class="item" onclick="chat('${u.id}','${u.name}')">${esc(u.name)}<small>发私信 ↗</small></button>`,
      )
      .join("") || "暂时没有人报名",
  );
}
function chat(id, name) {
  if (!me) return auth();
  form(
    "与 " + name + " 的私信",
    '<div id="history"></div><label>消息<textarea name="body" maxlength="1000" required placeholder="给对方留言"></textarea></label>',
    "发送",
    async (data) => {
      await request({ ...data, action: "send", id });
      if (thread === id) {
        panel.querySelector("form").reset();
        await historyFor(id);
      }
    },
  );
  thread = id;
  historyFor(id).catch(report);
}
async function historyFor(id) {
  const { messages } = await request(null, "?chat=" + id);
  if (id !== thread || !panel.open) return;
  const el = $("history");
  const html =
    messages
      .map(
        (m) =>
          `<p class="${m.sender === me.id ? "mine" : ""}">${esc(m.body)}<small>${format(m.created)}</small></p>`,
      )
      .join("") || "<small>发一条消息，打个招呼吧。</small>";
  if (el.innerHTML !== html) {
    el.innerHTML = html;
    el.scrollTop = el.scrollHeight;
  }
}
function go(i) {
  if (i && !me) return auth();
  if (i === 3) {
    localStorage.setItem("kj-seen-" + me.id, inbox[0]?.created || "");
    render();
    return modal(
      "私信",
      inbox
        .map(
          (u) =>
            `<button class="item" onclick="chat('${u.id}','${u.name}')"><b>${esc(u.name)}<br><small>${esc(u.body.slice(0, 28))}</small></b><em>${format(u.created)}</em></button>`,
        )
        .join("") || "还没有对话。可以从动态详情私信发布者。",
    );
  }
  if (i === 4)
    return modal(
      me.name,
      `<button onclick="go(5)">我的发布（${posts.filter((p) => p.owner === me.id).length}）</button><button onclick="go(6)">我的报名（${posts.filter((p) => p.joined).length}）</button><button onclick="go(1)">我的收藏</button><button class="dark" onclick="logout()">退出登录</button>`,
    );
  panel.close();
  page = i;
  more = false;
  filter = 0;
  $("q").value = "";
  render();
  window.scrollTo(0, 0);
}
async function logout() {
  await request({ action: "logout" });
  me = null;
  posts = [];
  inbox = [];
  thread = null;
  go(0);
  await refresh();
}
function card(p) {
  const n = p.category;
  if (p.photo || p.image_count)
    return `<button class="tile sample c${n}" onclick="openPost('${p.id}')"><img src="${p.photo || postPhoto(p.id, 0, true)}" alt=""><div class="flex between"><span class="flex"><span class="ico">${icon(symbols[n])}</span>${cats[n + 1]}</span>${p.photo ? '<span class="badge">示例</span>' : '<span class="badge">' + p.image_count + " 张图</span>"}</div><h3>${esc(p.title)}</h3><div class="flex between"><b>${esc(p.info)}</b><small>${esc(p.place)}</small></div></button>`;
  return `<button class="tile c${n}" onclick="openPost('${p.id}')">${icon(shapes[n])}<div class="flex between"><div class="flex"><span class="ico">${icon(symbols[n])}</span>${cats[n + 1]}</div>${icon("arrow-right")}</div><h3>${esc(p.title)}</h3><div class="flex between"><b>${esc(p.info)}</b><small>${esc(p.place)}</small></div></button>`;
}
function starter(n) {
  const titles = [
    "让用不上的好物找到新主人",
    "有事需要搭把手？",
    "找一位一起做课题的搭档",
    "约一场球，或发起周末活动",
  ];
  const hints = [
    "二手转让 · 免费赠送",
    "日常求助 · 技能交换",
    "科研招募 · 学习搭档",
    "运动约伴 · 社团招新",
  ];
  return `<button class="tile c${n}" onclick="publish(${n})">${icon(shapes[n])}<div class="flex between"><div class="flex"><span class="ico">${icon(symbols[n])}</span>${cats[n + 1]}</div>${icon("plus")}</div><h3>${titles[n]}</h3><div class="flex"><small>${hints[n]}</small></div></button>`;
}
function render() {
  $("title").textContent = page
    ? [...pages, "我的发布", "我的报名"][page]
    : "逛集市";
  $("rail").innerHTML =
    '<div class="brand">' +
    icon("asterisk") +
    "课间集市</div><small>校园生活</small>" +
    pages
      .map(
        (v, i) =>
          `<button onclick="go(${i})" class="${i === page ? "on" : ""}">${icon(["layout-grid", "heart", "calendar-days", "message-circle", "user-round"][i])}<span>${v}</span></button>`,
      )
      .join("");
  $("filters").innerHTML = cats
    .map(
      (v, i) =>
        `<button class="${filter === i ? "chosen" : ""}" onclick="filter=${i};render()">${v}</button>`,
    )
    .join("");
  const unread =
    !!me &&
    !!inbox.length &&
    localStorage.getItem("kj-seen-" + me.id) !== inbox[0].created;
  $("bell").classList.toggle("unread", unread);
  $("rail").querySelectorAll("button")[3].classList.toggle("unread", unread);
  const face = document.querySelector(".face");
  face.textContent = me ? Array.from(me.name)[0] : "登录";
  face.title = me ? me.name : "注册登录";
  const result = (page ? posts : posts.concat(examples)).filter(
    (p) =>
      (!filter || p.category === filter - 1) &&
      (!page ||
        (page === 1 && p.saved) ||
        (page === 2 && (p.joined || p.owner === me?.id)) ||
        (page === 5 && p.owner === me?.id) ||
        (page === 6 && p.joined)) &&
      [p.title, p.place, p.body, p.name, cats[p.category + 1]]
        .join(" ")
        .toLowerCase()
        .includes($("q").value.trim().toLowerCase()),
  );
  const selected = new Map();
  for (const p of result)
    if (!selected.has(p.category)) selected.set(p.category, p);
  const top = [...selected.values()].sort((a, b) => a.category - b.category);
  for (const p of result) if (top.length < 4 && !top.includes(p)) top.push(p);
  $("cards").innerHTML =
    (!page && !filter && !$("q").value.trim()
      ? [0, 1, 2, 3].map((n) =>
          selected.has(n) ? card(selected.get(n)) : starter(n),
        )
      : top.map(card)
    ).join("") ||
    '<p>这里还没有动态</p><button class="dark" onclick="publish()">发布第一条</button>';
  const rest = result.filter((p) => !top.includes(p));
  $("more").parentElement.querySelector("h2").textContent = rest.some(
    (p) => p.photo,
  )
    ? "更多动态"
    : "最新发布";
  $("more").parentElement.hidden = !rest.length;
  $("more").parentElement.style.display = rest.length ? "flex" : "none";
  $("more").hidden = rest.length <= 4;
  $("more").textContent = more ? "收起" : "查看全部 ↗";
  $("list").innerHTML = rest
    .slice(0, more ? rest.length : 4)
    .map((p) =>
      p.photo
        ? `<button class="item" onclick="openPost('${p.id}')"><img class="thumb" src="${p.photo}" alt=""><b>${esc(p.title)}</b><small>${cats[p.category + 1]}</small><span class="badge c${p.category}">示例</span></button>`
        : `<button class="item" onclick="openPost('${p.id}')">${p.image_count ? `<img loading="lazy" class="thumb" src="${postPhoto(p.id, 0, true)}" alt="">` : `<span class="ico c${p.category}">${icon(symbols[p.category])}</span>`}<b>${esc(p.title)}</b><small>${esc(p.name)}</small><em>${format(p.created)}</em></button>`,
    )
    .join("");
}
function move(n) {
  d.setMonth(d.getMonth() + n, 1);
  calendar();
}
function calendar() {
  const y = d.getFullYear(),
    m = d.getMonth(),
    day = d.getDate();
  $("month").textContent = y + " 年 " + (m + 1) + " 月";
  $("date").textContent = m + 1 + " 月 " + day + " 日";
  const mine = posts.filter((p) => p.joined || p.owner === me?.id);
  const dates = new Set(mine.map((p) => p.day));
  $("dates").innerHTML =
    [..."一二三四五六日"].map((s) => "<small>" + s + "</small>").join("") +
    "<i></i>".repeat((new Date(y, m, 1).getDay() + 6) % 7) +
    Array.from(
      { length: new Date(y, m + 1, 0).getDate() },
      (_, i) =>
        `<button onclick="d.setDate(${i + 1});calendar()" class="${i + 1 === day ? "today" : ""} ${dates.has(dayKey(new Date(y, m, i + 1))) ? "event" : ""}">${i + 1}</button>`,
    ).join("");
  $("agenda").innerHTML =
    mine
      .filter((p) => p.day === dayKey(d))
      .map(
        (p) =>
          `<button class="schedule" onclick="openPost('${p.id}')"><span class="ico c${p.category}">${icon(symbols[p.category])}</span><div><b>${esc(p.title)}</b><small>${p.joined ? "已报名" : "我发布"} · ${esc(p.place)}</small></div></button>`,
      )
      .join("") ||
    "<small>" + (me ? "当天暂无日程" : "登录后查看发布和报名日程") + "</small>";
}
for (const [id, name] of Object.entries({
  glass: "search",
  prev: "arrow-left",
  next: "arrow-right",
  bell: "bell",
  post: "plus",
  add: "plus",
  closeBtn: "x",
}))
  $(id).insertAdjacentHTML("afterbegin", icon(name));
$("q").oninput = render;
panel.onclose = () => {
  if (!panel.open) thread = null;
};
window.addEventListener("unhandledrejection", (e) => report(e.reason));
$("cards").textContent = "正在加载集市…";
refresh().catch((e) => {
  $("cards").innerHTML =
    '<button onclick="location.reload()">加载失败，点击重试</button>';
  report(e);
});
let busy = false;
async function sync() {
  if (document.hidden || busy) return;
  busy = true;
  try {
    if (thread) await historyFor(thread);
    else if (!panel.open || $("subject").textContent === "私信") {
      const last = inbox[0]?.created;
      await refresh();
      if (
        panel.open &&
        $("subject").textContent === "私信" &&
        last !== inbox[0]?.created &&
        me
      )
        go(3);
    }
  } catch (e) {
    report(e);
  } finally {
    busy = false;
  }
}
setInterval(() => {
  if (me || thread) sync();
}, 15000);
window.addEventListener("focus", sync);
