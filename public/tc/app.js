const $ = (id) => document.getElementById(id);
const categories = ["全部", "闲置流转", "校园互助", "学习科研", "活动组队"];
const icons = [
  "layout-grid",
  "shopping-bag",
  "hand-heart",
  "book-open",
  "users",
];
const samples = [
  [
    1,
    "复古 CCD 数码相机，九成新",
    380,
    "东区宿舍",
    "小满",
    "含两块电池、充电器和读卡器。可以带自己的存储卡来试拍。",
  ],
  [
    4,
    "今晚篮球局，还差两位队友",
    0,
    "南区篮球场",
    "阿泽",
    "晚上七点集合，打半场，欢迎新手一起玩。",
  ],
  [
    3,
    "考研高数笔记分享与答疑",
    0,
    "图书馆二楼",
    "木木",
    "整理了极限与积分的常用方法，周三下午可以一起交流错题。",
  ],
  [
    1,
    "头戴式降噪耳机，带收纳盒",
    168,
    "北门",
    "小禾",
    "用了一个学期，耳罩干净，支持现场试听。",
  ],
  [
    2,
    "求帮忙归还两本馆藏书",
    5,
    "中心图书馆",
    "林一",
    "从东区食堂带到图书馆自助还书机，今晚闭馆前即可。",
  ],
  [
    4,
    "周末羽毛球双打招募",
    0,
    "体育馆",
    "柚子",
    "周六下午两点到四点，已有场地，请自带球拍。",
  ],
  [
    1,
    "毕业出清｜通勤自行车",
    120,
    "西区车棚",
    "大川",
    "车锁和车篮一起送，适合日常往返教学楼。",
  ],
  [
    3,
    "智能小车创新项目招募队友",
    0,
    "工程训练中心",
    "阿远",
    "已有硬件原型，想找一位熟悉 Python 的同学一起做视觉识别。",
  ],
  [
    2,
    "假期求帮忙照顾多肉",
    20,
    "南苑",
    "青青",
    "放假两周，找一位留校同学帮忙照看一盆多肉。",
  ],
].map(([cat, title, price, place, name, body], id) => ({
  cat,
  title,
  price,
  place,
  name,
  body,
  id,
  image: id + ".jpg",
}));
let state = JSON.parse(
  localStorage.getItem("tc-v1") ||
    '{"posts":[],"stars":[],"joined":[],"name":"同学"}',
);
let page = 0,
  category = 0,
  timer;
const pages = ["校园广场", "我的收藏", "我的发布", "我的参与"];
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const icon = (name) => "<i>" + ICONS[name] + "</i>";
const items = () => [...state.posts, ...samples];
const has = (key, id) => state[key].includes(id);
function toast(msg) {
  clearTimeout(timer);
  $("notice").textContent = msg;
  timer = setTimeout(() => ($("notice").textContent = ""), 2200);
}
function save(next) {
  try {
    localStorage.setItem("tc-v1", JSON.stringify(next));
  } catch {
    alert("浏览器存储空间不足，请减少图片或检查存储权限。");
    return false;
  }
  state = next;
  render();
  return true;
}
function change(n) {
  page = n;
  category = 0;
  $("query").value = "";
  $("sort").selectedIndex = 0;
  $("panel").close();
  render();
  window.scrollTo(0, 0);
}
function home() {
  change(0);
}
function price(p) {
  if (p.price) return (p.cat === 2 ? "酬谢 " : "") + "¥" + p.price;
  return ["", "免费送", "无偿互助", "免费交流", "免费参与"][p.cat];
}
function time(p) {
  if (!p.created) return "示例";
  let m = Math.floor((Date.now() - p.created) / 60000);
  return m < 1
    ? "刚刚"
    : m < 60
      ? m + "分钟前"
      : m < 1440
        ? Math.floor(m / 60) + "小时前"
        : Math.floor(m / 1440) + "天前";
}
function card(p) {
  return `<article>
 <button class="card" onclick="detail('${p.id}')">
 <div class="photo"><img src="${p.image}" alt=""><b class="tag t${p.cat}">${p.closed ? "已结束" : categories[p.cat]}</b></div>
 <div class="info"><strong>${esc(p.title)}</strong><div class="meta">${icon("map-pin")}${esc(p.place)}</div>
 <div class="row"><span class="price">${price(p)}</span><small>${time(p)}</small></div></div></button>
 <button aria-label="收藏" aria-pressed="${has("stars", p.id)}" class="heart" onclick="toggleList('stars','${p.id}')">${icon("heart")}</button></article>`;
}
function render() {
  $("tabs").innerHTML = pages
    .map(
      (v, i) =>
        `<button class="${page === i ? "active" : ""}" onclick="change(${i})">${v}</button>`,
    )
    .join("");
  $("heading").textContent = page ? pages[page] : "校园动态";
  $("filters").innerHTML = categories
    .map(
      (v, i) =>
        `<button class="${category === i ? "selected" : ""}" onclick="category=${i};render()">${icon(icons[i])}${v}</button>`,
    )
    .join("");
  const q = $("query").value.trim().toLowerCase();
  let list = items().filter(
    (p) =>
      (!category || p.cat === category) &&
      [true, has("stars", p.id), !!p.created, has("joined", p.id)][page] &&
      [p.title, p.place, p.body, p.name, categories[p.cat]]
        .join(" ")
        .toLowerCase()
        .includes(q),
  );
  if ($("sort").selectedIndex === 1)
    list.sort((a, b) => (b.created || 0) - (a.created || 0) || b.id - a.id);
  if ($("sort").selectedIndex === 2) list.sort((a, b) => a.price - b.price);
  $("feed").innerHTML =
    list.map(card).join("") ||
    `<center>这里还没有内容<br><button onclick="home()">返回校园广场</button></center>`;
}
function searchNow() {
  render();
  $("heading").scrollIntoView({ block: "center" });
}
function toggleList(key, id) {
  const p = items().find((x) => x.id == id);
  const old = has(key, p.id);
  if (
    save({
      ...state,
      [key]: old ? state[key].filter((x) => x !== p.id) : [p.id, ...state[key]],
    })
  ) {
    $("panel").close();
    toast(
      key === "stars"
        ? old
          ? "已取消收藏"
          : "已加入收藏"
        : old
          ? "已退出参与"
          : "已记录到我的参与",
    );
  }
}
function modal(title, html) {
  $("panel").innerHTML =
    `<div class="row"><h2>${title}</h2><button aria-label="关闭" onclick="$('panel').close()">${icon("x")}</button></div>` +
    html;
  $("panel").showModal();
  $("panel").scrollTop = 0;
}
function detail(id) {
  const p = items().find((x) => x.id == id);
  modal(
    categories[p.cat],
    `<img class="big" src="${p.image}" alt="">
 <h2>${esc(p.title)}</h2><div class="price">${price(p)}</div>
 <p>${esc(p.name)} · ${esc(p.place)} · ${time(p)}</p>
 <p>${esc(p.body)}</p>
 ${
   p.created
     ? `<button class="primary" onclick="closePost('${id}')">${p.closed ? "重新开放" : "标记已结束"}</button>`
     : `<p>示例信息，仅在本机记录意向。</p><button class="primary" onclick="toggleList('joined','${id}')">${has("joined", p.id) ? "取消参与" : ["", "我想要", "我来帮忙", "加入交流", "我要报名"][p.cat]}</button>`
 }
 <button onclick="toggleList('stars','${id}')">${has("stars", p.id) ? "取消收藏" : "收藏"}</button>`,
  );
}
function closePost(id) {
  if (
    save({
      ...state,
      posts: state.posts.map((p) =>
        p.id === id ? { ...p, closed: !p.closed } : p,
      ),
    })
  )
    $("panel").close();
}
function profile() {
  modal(
    "个人中心",
    `<form><label>本机昵称<input required maxlength="12" name="nick" value="${esc(state.name)}"></label><button class="primary">保存昵称</button></form><p>本机演示 · 发布与参与记录仅此浏览器可见</p><a href="/my-tasks">查看旧版跑腿任务</a>${pages
      .slice(1)
      .map(
        (v, i) =>
          `<button onclick="change(${i + 1})">${v} · ${[state.stars, state.posts, state.joined][i].length}</button>`,
      )
      .join("")}`,
  );
  $("panel").querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    const name = e.target.nick.value.trim();
    if (name && save({ ...state, name })) $("panel").close();
  };
}
async function photo(file) {
  if (!file.size) return "campus.jpg";
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 960 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width * scale;
  canvas.height = bitmap.height * scale;
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.8);
}
function publish() {
  modal(
    "发布校园动态",
    `<form>
 <label>分类<select name="cat">${categories
   .slice(1)
   .map(
     (v, i) =>
       `<option value="${i + 1}" ${category === i + 1 ? "selected" : ""}>${v}</option>`,
   )
   .join("")}</select></label>
 <label>标题<input name="subject" required maxlength="45" placeholder="你想分享什么？"></label>
 <label>详情<textarea name="body" required maxlength="600" placeholder="描述物品成色、时间或组队要求"></textarea></label>
 <label>地点<input name="place" required maxlength="30" placeholder="例如图书馆南门"></label>
 <label>价格或酬谢（元，免费填 0）<input name="price" type="number" min="0" max="99999" step=".01" required value="0"></label>
 <label>配图（选填）<input type="file" name="pic" accept="image/*"></label>
 <small>演示版 · 仅当前浏览器可见</small><button class="primary">发布到本机</button></form>`,
  );
  const form = $("panel").querySelector("form");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const get = (k) => data.get(k).trim();
    if (!get("subject") || !get("body") || !get("place"))
      return alert("请填写完整内容");
    form.querySelector("button").disabled = true;
    try {
      const post = {
        id: crypto.randomUUID(),
        created: Date.now(),
        cat: +get("cat"),
        title: get("subject"),
        body: get("body"),
        place: get("place"),
        price: +get("price"),
        name: state.name,
        image: await photo(data.get("pic")),
      };
      if (
        form.isConnected &&
        $("panel").open &&
        save({ ...state, posts: [post, ...state.posts] })
      ) {
        home();
        toast("已发布到本机");
      }
    } catch {
      alert("无法读取图片，请更换图片重试");
    } finally {
      form.querySelector("button").disabled = false;
    }
  };
}
document
  .querySelectorAll("[data-i]")
  .forEach((el) => (el.innerHTML = ICONS[el.dataset.i]));
$("query").oninput = render;
$("query").onkeydown = (e) => {
  if (e.key === "Enter") searchNow();
};
$("sort").onchange = render;
render();
