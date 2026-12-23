// Tiny DOM helpers used by every screen.
(function (root) {
  const AT = (root.AT = root.AT || {});

  function fill(e, props, children) {
    for (const k in props || {}) {
      if (k === "onclick") e.addEventListener("click", props[k]);
      else if (k === "class") e.setAttribute("class", props[k]);
      else if (props[k] === true) e.setAttribute(k, "");
      else if (props[k] !== false) e.setAttribute(k, props[k]);
    }
    e.append(...children.filter((c) => c !== null && c !== undefined));
    return e;
  }
  const h = (tag, props, ...children) => fill(document.createElement(tag), props, children);
  const svg = (tag, props, ...children) =>
    fill(document.createElementNS("http://www.w3.org/2000/svg", tag), props, children);
  const fact = (label, value) => h("div", { class: "fact" }, h("span", null, label), h("b", null, value));

  function page(...nodes) {
    document.getElementById("home").hidden = true;
    const host = document.getElementById("result");
    host.replaceChildren(...nodes.filter(Boolean));
    host.hidden = false;
    AT.lobby.setView("menu");
    window.scrollTo(0, 0);
  }

  AT.dom = { h, svg, fact, page };
})(globalThis);
