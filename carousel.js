// Keep a single selection state shared by the carousel, equipment and gameplay.
export function initCarousel(guns) {
  const panel = document.querySelector("#armory");
  const select = panel.querySelector("#gun");
  const heading = panel.querySelector(".eyebrow");
  const name = document.createElement("h2");
  name.id = "gunName";
  name.setAttribute("aria-live", "polite");
  select.hidden = true;
  select.before(name);
  const style = document.createElement("style");
  style.textContent = `
    #armory {pointer-events:auto;touch-action:none}
    #armory .gear {align-items:center;gap:14px;margin-top:7px}
    #gunName {font-size:clamp(25px,6vmin,48px)}
    #armory #spec {padding:0;color:#b8cbd2}
    #armory .carouselRail {position:absolute;left:var(--edge);right:var(--edge);top:50%;transform:translateY(-50%);display:flex;justify-content:space-between;pointer-events:none}
    #armory .carouselRail button {width:clamp(44px,10vmin,68px);height:clamp(56px,15vmin,82px);display:grid;place-items:center;pointer-events:auto;color:var(--lime);background:#08131bc9;border:1px solid #70818b85;padding:0;clip-path:polygon(0 0,100% 0,100% 86%,83% 100%,0 100%)}
    #armory .carouselRail button:active {color:var(--ink);background:var(--lime)}
    #armory .carouselRail button:before {content:"";border:solid currentColor;border-width:0 3px 3px 0;width:13px;height:13px;transform:translateX(3px) rotate(135deg)}
    #armory #nextGun:before {transform:translateX(-3px) rotate(-45deg)}
    #armory .gunTicks {display:flex;gap:3px;margin-top:12px}
    #armory .gunTicks i {height:4px;width:clamp(6px,1.45vw,17px);background:#879aa34f;transform:skew(-24deg)}
    #armory .gunTicks i.group {margin-left:5px}
    #armory .gunTicks i.active {background:var(--lime);box-shadow:0 0 9px #d8ff437d}
    @media(max-height:440px){#armory .gunTicks{margin-top:7px}#armory .gunTicks i{height:3px}}
    @media(max-width:560px){#armory .gear{align-items:start;flex-direction:column;gap:8px}#armory .carouselRail{left:3vw;right:3vw}#armory .gunTicks i{width:2.85vw}}
  `;
  document.head.append(style);
  const rail = document.createElement("div");
  rail.className = "carouselRail";
  rail.innerHTML =
    '<button id="prevGun" aria-label="Previous weapon"></button><button id="nextGun" aria-label="Next weapon"></button>';
  panel.append(rail);
  const ticks = document.createElement("div");
  ticks.className = "gunTicks";
  ticks.setAttribute("aria-hidden", "true");
  select.parentNode.after(ticks);
  const marks = guns.map((g, i) => {
    const mark = document.createElement("i");
    if (i && g.category !== guns[i - 1].category) mark.className = "group";
    ticks.append(mark);
    return mark;
  });
  const label = (i) => String(i + 1).padStart(2, "0");
  function update() {
    const index = select.selectedIndex;
    heading.textContent = "Armory  /  " + label(index) + " of " + guns.length;
    name.textContent = guns[index].name;
    marks.forEach((m, i) => m.classList.toggle("active", i === index));
  }
  function change(dir) {
    select.selectedIndex =
      (select.selectedIndex + dir + guns.length) % guns.length;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      name.animate(
        [
          { opacity: 0, transform: "translateX(" + dir * 18 + "px)" },
          { opacity: 1, transform: "none" },
        ],
        180,
      );
  }
  update();
  select.addEventListener("change", update);
  rail.firstChild.onclick = () => change(-1);
  rail.lastChild.onclick = () => change(1);
  document.addEventListener("keydown", (event) => {
    if (!panel.getClientRects().length || event.repeat) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      change(event.key === "ArrowLeft" ? -1 : 1);
    }
  });
  let swipe;
  panel.addEventListener("pointerdown", (e) => {
    if (
      !e.isPrimary ||
      e.button !== 0 ||
      e.target.closest("button,input,label")
    )
      return;
    panel.setPointerCapture(e.pointerId);
    swipe = { x: e.clientX, y: e.clientY, id: e.pointerId };
  });
  panel.addEventListener("pointerup", (e) => {
    if (swipe?.id !== e.pointerId) return;
    const dx = e.clientX - swipe.x,
      dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > 1.3 * Math.abs(dy))
      change(dx < 0 ? 1 : -1);
  });
  panel.addEventListener("lostpointercapture", (e) => {
    if (swipe?.id === e.pointerId) swipe = null;
  });
}
