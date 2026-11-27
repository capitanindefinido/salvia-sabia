(function () {
  var root = document.querySelector("[data-notes]");
  if (!root) return;

  var intro = root.querySelector("[data-intro]");
  var listEl = root.querySelector("[data-list]");
  var posts = [];
  var months = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function formatDate(iso) {
    var parts = String(iso || "").split("-");
    if (parts.length !== 3) return "";
    var month = months[Number(parts[1]) - 1] || "";
    return Number(parts[2]) + " " + month + " " + parts[0];
  }

  function find(slug) {
    for (var i = 0; i < posts.length; i += 1) {
      if (posts[i].slug === slug) return posts[i];
    }
    return null;
  }

  function safeImage(src) {
    if (typeof src !== "string") return "";
    if (src.indexOf("..") !== -1) return "";
    if (/^(assets|posts)\/[A-Za-z0-9._/-]+$/.test(src)) return src;
    return "";
  }

  function renderList() {
    intro.hidden = false;
    clear(listEl);
    if (!posts.length) {
      var empty = document.createElement("p");
      empty.className = "aside";
      empty.textContent = "Todavía no hay notas.";
      listEl.appendChild(empty);
      return;
    }
    var ul = document.createElement("ul");
    ul.className = "note-list";
    posts.forEach(function (post) {
      var li = document.createElement("li");
      var link = document.createElement("a");
      link.href = "#" + encodeURIComponent(post.slug);
      var time = document.createElement("time");
      time.dateTime = post.date || "";
      time.textContent = formatDate(post.date);
      var title = document.createElement("h2");
      title.textContent = post.title || "Nota";
      var excerpt = document.createElement("p");
      excerpt.textContent = (post.paragraphs && post.paragraphs[0]) || "";
      link.appendChild(time);
      link.appendChild(title);
      if (excerpt.textContent) link.appendChild(excerpt);
      li.appendChild(link);
      ul.appendChild(li);
    });
    listEl.appendChild(ul);
  }

  function renderPost(post) {
    intro.hidden = true;
    clear(listEl);
    var article = document.createElement("article");
    article.className = "note";
    var back = document.createElement("a");
    back.className = "text-link back";
    back.href = "notas.html";
    back.textContent = "Todas las notas";
    var time = document.createElement("time");
    time.dateTime = post.date || "";
    time.textContent = formatDate(post.date);
    var title = document.createElement("h1");
    title.textContent = post.title || "Nota";
    article.appendChild(back);
    article.appendChild(time);
    article.appendChild(title);
    var image = safeImage(post.image);
    if (image) {
      var figure = document.createElement("figure");
      var img = document.createElement("img");
      img.src = image;
      img.alt = typeof post.imageAlt === "string" ? post.imageAlt : "";
      figure.appendChild(img);
      article.appendChild(figure);
    }
    (post.paragraphs || []).forEach(function (text) {
      if (typeof text !== "string" || !text.trim()) return;
      var p = document.createElement("p");
      p.textContent = text;
      article.appendChild(p);
    });
    listEl.appendChild(article);
    document.title = (post.title || "Nota") + " · Salvia Sabia";
  }

  function show() {
    var slug = decodeURIComponent(location.hash.replace(/^#/, ""));
    document.title = "Notas · Salvia Sabia";
    if (!slug) {
      renderList();
      return;
    }
    var post = find(slug);
    if (!post) {
      location.hash = "";
      return;
    }
    renderPost(post);
  }

  fetch("posts/index.json")
    .then(function (response) {
      if (!response.ok) throw new Error("notas");
      return response.json();
    })
    .then(function (data) {
      posts = Array.isArray(data) ? data.slice() : [];
      posts.sort(function (a, b) {
        return String(b.date || "").localeCompare(String(a.date || ""));
      });
      show();
    })
    .catch(function () {
      intro.hidden = false;
      clear(listEl);
      var error = document.createElement("p");
      error.className = "aside";
      error.textContent = "No pude abrir las notas.";
      listEl.appendChild(error);
    });

  window.addEventListener("hashchange", show);
})();
