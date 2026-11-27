(function () {
  var root = document.querySelector("[data-ritual]");
  if (!root) return;

  var steps = Array.prototype.slice.call(root.querySelectorAll("[data-step]"));
  var progress = root.querySelector("[data-progress]");
  var prev = root.querySelector("[data-prev]");
  var next = root.querySelector("[data-next]");
  var fields = root.querySelectorAll("textarea");
  var key = "salvia-encuentro";
  var index = 0;
  var moved = false;

  function read() {
    try {
      return JSON.parse(localStorage.getItem(key) || "{}");
    } catch (error) {
      return {};
    }
  }

  function save() {
    var answers = {};
    Array.prototype.forEach.call(fields, function (field) {
      answers[field.name] = field.value;
    });
    localStorage.setItem(key, JSON.stringify({ step: index, answers: answers }));
  }

  function show() {
    root.classList.add("is-stepped");
    steps.forEach(function (step, i) {
      var on = i === index;
      step.hidden = !on;
    });
    var title = steps[index].querySelector("h1, h2");
    progress.textContent = (index + 1) + " de " + steps.length + (title ? " · " + title.textContent : "");
    prev.hidden = index === 0;
    next.hidden = index === steps.length - 1;
    save();
    if (moved && title) title.focus();
  }

  prev.addEventListener("click", function () {
    if (index === 0) return;
    moved = true;
    index -= 1;
    show();
  });

  next.addEventListener("click", function () {
    if (index >= steps.length - 1) return;
    moved = true;
    index += 1;
    show();
  });

  Array.prototype.forEach.call(fields, function (field) {
    field.addEventListener("input", save);
  });

  var timerBtn = root.querySelector("[data-timer]");
  var timerOut = root.querySelector("[data-time]");
  var left = 300;
  var timerId = 0;

  function clock(seconds) {
    var minutes = Math.floor(seconds / 60);
    var rest = seconds % 60;
    return minutes + ":" + (rest < 10 ? "0" : "") + rest;
  }

  if (timerBtn && timerOut) {
    timerOut.textContent = clock(left);
    timerBtn.addEventListener("click", function () {
      if (timerId) return;
      timerBtn.disabled = true;
      timerId = window.setInterval(function () {
        left -= 1;
        if (left <= 0) {
          window.clearInterval(timerId);
          timerId = 0;
          timerOut.textContent = "Listo.";
          return;
        }
        timerOut.textContent = clock(left);
      }, 1000);
    });
  }

  var copyBtn = root.querySelector("[data-copy]");
  if (copyBtn) {
    copyBtn.addEventListener("click", function () {
      var lines = [];
      steps.forEach(function (step) {
        var heading = step.querySelector("h2");
        var area = step.querySelector("textarea");
        if (!heading || !area || !area.value.trim()) return;
        lines.push(heading.textContent);
        lines.push(area.value.trim());
        lines.push("");
      });
      if (!lines.length || !navigator.clipboard) return;
      navigator.clipboard.writeText(lines.join("\n")).then(function () {
        copyBtn.textContent = "Copiado";
      });
    });
  }

  var clearBtn = root.querySelector("[data-clear]");
  if (clearBtn) {
    clearBtn.addEventListener("click", function () {
      if (!window.confirm("¿Borrar lo que escribiste en este navegador?")) return;
      Array.prototype.forEach.call(fields, function (field) {
        field.value = "";
      });
      index = 0;
      moved = false;
      if (copyBtn) copyBtn.textContent = "Copiar lo escrito";
      show();
    });
  }

  var stored = read();
  if (stored.answers) {
    Array.prototype.forEach.call(fields, function (field) {
      if (typeof stored.answers[field.name] === "string") field.value = stored.answers[field.name];
    });
  }
  if (typeof stored.step === "number" && stored.step >= 0 && stored.step < steps.length) {
    index = stored.step;
  }
  show();
})();
