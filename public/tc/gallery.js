const maxPictures = 6;
function jpeg(canvas, maxBytes) {
  for (const quality of [0.88, 0.75, 0.6, 0.44, 0.3]) {
    const data = canvas.toDataURL("image/jpeg", quality).split(",")[1];
    if (data.length <= Math.floor(maxBytes / 3) * 4) return data;
  }
  throw Error("图片细节过多，请换一张尺寸较小的照片");
}
async function preparePicture(file) {
  if (!/^image\/(jpeg|png|webp)$/i.test(file.type))
    throw Error("请选择 JPG、PNG 或 WebP 图片");
  if (file.size > 15 * 1024 * 1024) throw Error("原图不能超过 15 MB");
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try {
    try {
      await img.decode();
    } catch {
      throw Error("图片无法读取，请重新选择");
    }
    const canvas = document.createElement("canvas");
    function resize(limit, maxBytes) {
      const scale = Math.min(
        1,
        limit / Math.max(img.naturalWidth, img.naturalHeight),
      );
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return jpeg(canvas, maxBytes);
    }
    return { image: resize(1600, 420 * 1024), thumb: resize(480, 48 * 1024) };
  } finally {
    URL.revokeObjectURL(img.src);
  }
}

function photoPicker() {
  const picker = $("pictures");
  const submit = picker.form.querySelector("[type=submit],button.dark");
  const previews = $("previews");
  const pictures = [];
  function draw() {
    $("photoCount").textContent = pictures.length + " / " + maxPictures;
    previews.replaceChildren();
    pictures.forEach(({ thumb }, i) => {
      const item = document.createElement("div");
      item.innerHTML = `<button type="button" class="view-thumb" aria-label="查看第${i + 1}张"><img src="data:image/jpeg;base64,${thumb}" alt=""></button>${i === 0 ? "<span>封面</span>" : ""}<button type="button" class="discard" aria-label="移除第${i + 1}张">×</button>`;
      item.querySelector(".view-thumb").onclick = () =>
        showPictures(
          pictures.map((p) => "data:image/jpeg;base64," + p.image),
          i,
        );
      item.querySelector(".discard").onclick = () => {
        pictures.splice(i, 1);
        draw();
      };
      previews.append(item);
    });
    picker.disabled = pictures.length === maxPictures;
  }
  picker.onchange = async () => {
    const files = Array.from(picker.files);
    picker.value = "";
    $("err").textContent = "";
    if (files.length + pictures.length > maxPictures) {
      $("photoNote").textContent =
        "最多 6 张，还可添加 " + (maxPictures - pictures.length) + " 张";
      return;
    }
    picker.disabled = submit.disabled = previews.inert = true;
    const errors = [];
    for (const file of files) {
      try {
        const picture = await preparePicture(file);
        if (!picker.isConnected) return;
        pictures.push(picture);
      } catch (e) {
        errors.push(file.name + "：" + e.message);
      }
    }
    submit.disabled = previews.inert = false;
    draw();
    $("photoNote").textContent = errors.join("；") || "";
  };
  return pictures;
}
function postPhoto(id, i, thumb = false) {
  return api + "?image=" + id + "&i=" + i + (thumb ? "&thumb=1" : "");
}
function gallery(sources) {
  if (!sources.length) return "";
  return `<div class="gallery ${sources.length === 1 ? "single" : ""}">${sources.map((url, i) => `<button type="button" aria-label="放大第${i + 1}张" onclick="showPictures(Array.from(this.parentElement.querySelectorAll('img'),img=>img.src),${i})"><img src="${url}" alt="动态配图 ${i + 1}"></button>`).join("")}</div>`;
}
function showPictures(urls, index) {
  const viewer = $("viewer");
  const img = $("largePhoto");
  function display(step) {
    index = (index + step + urls.length) % urls.length;
    img.src = urls[index];
    img.alt = "第 " + (index + 1) + " 张图片";
    $("counter").textContent = index + 1 + " / " + urls.length;
  }
  for (const step of [-1, 1]) {
    const arrow = viewer.querySelector('[data-step="' + step + '"]');
    arrow.hidden = urls.length < 2;
    arrow.onclick = () => display(step);
  }
  viewer.onkeydown = (e) => {
    if (e.key === "ArrowLeft") display(-1);
    if (e.key === "ArrowRight") display(1);
  };
  let start;
  img.ontouchstart = (e) => {
    start = e.touches.length === 1 ? e.touches[0].clientX : null;
  };
  img.ontouchend = (e) => {
    if (start === null || e.touches.length) return;
    const delta = e.changedTouches[0].clientX - start;
    if (Math.abs(delta) > 52) display(delta < 0 ? 1 : -1);
  };
  viewer.onclick = (e) => {
    if (e.target === viewer) viewer.close();
  };
  viewer.onclose = () => {
    img.removeAttribute("src");
    viewer.onkeydown = null;
    viewer.querySelectorAll("[data-step]").forEach((b) => (b.onclick = null));
  };
  display(0);
  viewer.showModal();
}
