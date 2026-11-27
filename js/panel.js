(function () {
  var root = document.querySelector("[data-panel]");
  if (!root) return;

  var lockForm = root.querySelector("[data-lock]");
  var editor = root.querySelector("[data-editor]");
  var lockStatus = root.querySelector("[data-lock-status]");
  var status = root.querySelector("[data-status]");
  var published = root.querySelector("[data-published]");
  var key = "salvia-panel";
  var password = "";

  function pad(value) {
    return value < 10 ? "0" + value : String(value);
  }

  function today() {
    var now = new Date();
    return now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
  }

  function say(node, text) {
    node.textContent = text || "";
  }

  function openEditor() {
    lockForm.hidden = true;
    editor.hidden = false;
    if (!editor.date.value) editor.date.value = today();
  }

  function closeEditor() {
    password = "";
    sessionStorage.removeItem(key);
    editor.hidden = true;
    lockForm.hidden = false;
    lockForm.password.value = "";
    say(status, "");
  }

  function readFile(file) {
    return new Promise(function (resolve, reject) {
      if (!file) {
        resolve(null);
        return;
      }
      if (file.size > 1500000) {
        reject(new Error("La foto pesa más de 1,5 MB."));
        return;
      }
      var reader = new FileReader();
      reader.onload = function () {
        var value = String(reader.result || "");
        resolve({
          type: file.type,
          data: value.split(",")[1] || "",
          alt: editor.alt.value.trim(),
        });
      };
      reader.onerror = function () {
        reject(new Error("La foto no se pudo leer."));
      };
      reader.readAsDataURL(file);
    });
  }

  function explain(response, data) {
    if (data && data.error) return data.error;
    if (response.status === 404 || response.status === 501) return "En esta vista local todavía no publica.";
    return "No se pudo publicar.";
  }

  function post(body) {
    return fetch("/api/publicar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        return { response: response, data: data };
      });
    });
  }

  function loadPublished() {
    fetch("posts/index.json", { cache: "no-store" })
      .then(function (response) { return response.json(); })
      .then(function (posts) {
        published.replaceChildren();
        if (!Array.isArray(posts) || !posts.length) {
          var empty = document.createElement("li");
          empty.textContent = "Todavía no hay notas.";
          published.appendChild(empty);
          return;
        }
        posts.forEach(function (item) {
          var li = document.createElement("li");
          var link = document.createElement("a");
          link.href = "notas.html#" + encodeURIComponent(item.slug || "");
          link.textContent = item.title || "Nota";
          li.appendChild(link);
          published.appendChild(li);
        });
      })
      .catch(function () {
        published.replaceChildren();
      });
  }

  lockForm.addEventListener("submit", function (event) {
    event.preventDefault();
    password = lockForm.password.value;
    say(lockStatus, "Comprobando…");
    post({ password: password, ping: true })
      .then(function (result) {
        if (result.response.ok) {
          sessionStorage.setItem(key, password);
          say(lockStatus, "");
          openEditor();
          return;
        }
        if (result.response.status === 404 || result.response.status === 501 || result.response.status === 503) {
          sessionStorage.setItem(key, password);
          openEditor();
          say(status, explain(result.response, result.data));
          return;
        }
        password = "";
        say(lockStatus, explain(result.response, result.data));
      })
      .catch(function () {
        say(lockStatus, "No pude comprobar la clave.");
      });
  });

  editor.addEventListener("submit", function (event) {
    event.preventDefault();
    var button = editor.querySelector("[type=submit]");
    button.disabled = true;
    say(status, "Publicando…");
    readFile(editor.photo.files[0])
      .then(function (image) {
        return post({
          password: password,
          title: editor.title.value,
          date: editor.date.value,
          text: editor.text.value,
          image: image,
        });
      })
      .then(function (result) {
        button.disabled = false;
        if (!result.response.ok) {
          say(status, explain(result.response, result.data));
          return;
        }
        editor.text.value = "";
        editor.title.value = "";
        editor.photo.value = "";
        editor.alt.value = "";
        say(status, "Listo. En un minuto aparece en Notas.");
        var link = document.createElement("a");
        link.href = "notas.html#" + encodeURIComponent(result.data.slug);
        link.textContent = " Ver la nota.";
        status.appendChild(link);
      })
      .catch(function (error) {
        button.disabled = false;
        say(status, error.message || "No se pudo publicar.");
      });
  });

  root.querySelector("[data-out]").addEventListener("click", closeEditor);

  var stored = sessionStorage.getItem(key);
  if (stored) {
    password = stored;
    openEditor();
  }
  editor.date.value = today();
  loadPublished();
})();
