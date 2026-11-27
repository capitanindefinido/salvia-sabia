const crypto = require("crypto");

const REPO = process.env.GITHUB_REPO || "capitanindefinido/salvia-sabia";
const MAX_IMAGE = 1500000;

function sameSecret(input, secret) {
  if (!secret) return false;
  const left = crypto.createHash("sha256").update(String(input || "")).digest();
  const right = crypto.createHash("sha256").update(String(secret)).digest();
  return crypto.timingSafeEqual(left, right);
}

function slugify(title) {
  const base = String(title || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return base || "nota";
}

function uniqueSlug(base, posts) {
  const taken = {};
  posts.forEach(function (post) {
    taken[post.slug] = true;
  });
  if (!taken[base]) return base;
  let n = 2;
  while (taken[base + "-" + n]) n += 1;
  return base + "-" + n;
}

function paragraphsOf(text) {
  return String(text || "")
    .split(/\n\s*\n/)
    .map(function (part) { return part.trim(); })
    .filter(Boolean)
    .slice(0, 40);
}

function prepare(body, posts) {
  const title = String((body && body.title) || "").trim().slice(0, 120);
  const paragraphs = paragraphsOf(body && body.text);
  const date = String((body && body.date) || "");
  if (!title) return { error: "Falta el título." };
  if (!paragraphs.length) return { error: "Falta el texto." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "La fecha no sirve." };

  const slug = uniqueSlug(slugify(title), posts);
  const post = { slug: slug, title: title, date: date, paragraphs: paragraphs };
  let image = null;
  const incoming = body && body.image;

  if (incoming && incoming.data) {
    const ext = incoming.type === "image/jpeg" ? "jpg"
      : incoming.type === "image/png" ? "png"
      : incoming.type === "image/webp" ? "webp"
      : "";
    if (!ext) return { error: "La foto tiene que ser jpg, png o webp." };
    const data = String(incoming.data).replace(/^data:[^,]*,/, "").replace(/\s/g, "");
    if (data.length > Math.ceil(MAX_IMAGE * 4 / 3) + 100) return { error: "La foto pesa más de 1,5 MB." };
    if (!/^[A-Za-z0-9+/=]+$/.test(data)) return { error: "La foto no se pudo leer." };
    post.image = "posts/fotos/" + slug + "." + ext;
    const alt = String(incoming.alt || "").trim().slice(0, 180);
    if (alt) post.imageAlt = alt;
    image = { path: post.image, data: data };
  }

  return { post: post, posts: [post].concat(posts), image: image };
}

function send(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

async function github(path, options) {
  const response = await fetch("https://api.github.com" + path, {
    method: options && options.method ? options.method : "GET",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: "Bearer " + process.env.GITHUB_TOKEN,
      "User-Agent": "salvia-panel",
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: options && options.body ? JSON.stringify(options.body) : undefined,
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : {};
  if (!response.ok) {
    const error = new Error("github");
    error.status = response.status;
    throw error;
  }
  return data;
}

async function readPosts() {
  const file = await github("/repos/" + REPO + "/contents/posts/index.json?ref=main");
  const json = Buffer.from(String(file.content || "").replace(/\s/g, ""), "base64").toString("utf8");
  const posts = JSON.parse(json);
  return Array.isArray(posts) ? posts : [];
}

async function publish(prepared) {
  const ref = await github("/repos/" + REPO + "/git/ref/heads/main");
  const parent = ref.object.sha;
  const commit = await github("/repos/" + REPO + "/git/commits/" + parent);
  const tree = [{
    path: "posts/index.json",
    mode: "100644",
    type: "blob",
    sha: (await github("/repos/" + REPO + "/git/blobs", {
      method: "POST",
      body: { content: JSON.stringify(prepared.posts, null, 2) + "\n", encoding: "utf-8" },
    })).sha,
  }];

  if (prepared.image) {
    tree.push({
      path: prepared.image.path,
      mode: "100644",
      type: "blob",
      sha: (await github("/repos/" + REPO + "/git/blobs", {
        method: "POST",
        body: { content: prepared.image.data, encoding: "base64" },
      })).sha,
    });
  }

  const nextTree = await github("/repos/" + REPO + "/git/trees", {
    method: "POST",
    body: { base_tree: commit.tree.sha, tree: tree },
  });
  const next = await github("/repos/" + REPO + "/git/commits", {
    method: "POST",
    body: { message: "Publica una nota.", tree: nextTree.sha, parents: [parent] },
  });
  await github("/repos/" + REPO + "/git/refs/heads/main", {
    method: "PATCH",
    body: { sha: next.sha },
  });
}

async function handler(req, res) {
  if (req.method !== "POST") {
    send(res, 405, { error: "No se puede publicar así." });
    return;
  }
  if (!process.env.PANEL_PASSWORD || !process.env.GITHUB_TOKEN) {
    send(res, 503, { error: "El panel todavía no está activado." });
    return;
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch (error) {
      body = {};
    }
  }
  if (!body || typeof body !== "object") body = {};
  if (!sameSecret(body.password, process.env.PANEL_PASSWORD)) {
    send(res, 401, { error: "Clave incorrecta." });
    return;
  }
  if (body.ping) {
    send(res, 200, { ok: true });
    return;
  }

  let posts = [];
  try {
    posts = await readPosts();
  } catch (error) {
    send(res, 502, { error: "No pude leer las notas." });
    return;
  }

  const prepared = prepare(body, posts);
  if (prepared.error) {
    send(res, 400, { error: prepared.error });
    return;
  }

  try {
    await publish(prepared);
  } catch (error) {
    send(res, 502, {
      error: error.status === 422
        ? "Alguien publicó al mismo tiempo. Intenta otra vez."
        : "No se pudo publicar.",
    });
    return;
  }

  send(res, 200, { ok: true, slug: prepared.post.slug });
}

module.exports = handler;
module.exports.prepare = prepare;
module.exports.sameSecret = sameSecret;
