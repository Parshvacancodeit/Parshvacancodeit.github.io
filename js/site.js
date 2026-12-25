const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- drag to compare ---------- */
for (const cmp of $$(".cmp")) {
  const input = $("input", cmp);
  const set = (v) => {
    cmp.style.setProperty("--p", v);
    input.setAttribute("aria-valuetext", `${Math.round(100 - v)}% of the frame denoised`);
  };
  input.addEventListener("input", () => set(input.value));
  set(input.value);

  // One opening sweep on the home page: the frame resolves out of the noise.
  if (cmp.hasAttribute("data-sweep") && !still) {
    const end = +input.value, start = 97, ms = 1700;
    let raf, t0;
    const stop = () => cancelAnimationFrame(raf);
    const step = (t) => {
      t0 ??= t;
      const k = Math.min(1, (t - t0) / ms), e = 1 - (1 - k) ** 4;
      input.value = start + (end - start) * e;
      set(input.value);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    const imgs = $$("img", cmp).map((i) => i.decode().catch(() => {}));
    ["pointerdown", "keydown"].forEach((ev) => input.addEventListener(ev, () => { stopped = true; stop(); }, { once: true }));
    let stopped = false;
    Promise.all(imgs).then(() => { if (!stopped) raf = requestAnimationFrame(step); });
  }
}

/* ---------- shared: single-choice button group ---------- */
function choices(group, onPick) {
  group.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    $$("button", group).forEach((x) => x.setAttribute("aria-pressed", x === b));
    onPick(b.dataset.k);
  });
  onPick($('[aria-pressed="true"]', group).dataset.k);
}

/* ---------- invoice demo ---------- */
const inv = $("#invoice");
if (inv) {
  const lines = [
    ["", "{"],
    ["po", '  "po_number": "PO-58213",'],
    ["", '  "invoice_number": "INV-20447",'],
    ["", '  "line_items": ['],
    ["", "    {"],
    ["sku", '      "sku": "GLV-100-M",'],
    ["sku", '      "upc": "860004417725",'],
    ["sku", '      "description": "Nitrile gloves, M, 100 ct",'],
    ["", '      "qty": 12, "unit_price": 8.40, "amount": 100.80'],
    ["", "    },"],
    ["", "    {"],
    ["", '      "sku": "SYR-3ML-50",'],
    ["", '      "upc": "860004417831",'],
    ["", '      "description": "Syringe, 3 mL, 50 ct",'],
    ["", '      "qty": 6, "unit_price": 11.25, "amount": 67.50'],
    ["", "    }"],
    ["", "  ],"],
    ["freight", '  "freight": 14.00,'],
    ["total", '  "total": 182.30'],
    ["", "}"],
  ];
  const errs = {
    po: { bad: ['  "po_number": "INV-20447",'], why: "Two similar IDs sit side by side, and the invoice number lands in the PO field. The purchase order then matches nothing in the customer's system." },
    sku: { bad: ['      "description": "GLV-100-M 860004417725 Nitrile gl…",'], why: "Narrow columns make OCR return SKU, UPC and description as one string. An explicit column mapping for that supplier splits them again." },
    freight: { bad: ['      { "description": "Freight", "qty": 1, "amount": 14.00 }'], why: "Freight is printed inside the table, so it looks like a product row. It has to be moved to its own field or item counts are wrong." },
    total: { bad: ['  "total": null'], why: "The total sits outside the table grid, so a table-first parser never reads it." },
  };
  choices($(".pick", inv), (k) => {
    $$("[data-f]", inv).forEach((el) => el.classList.toggle("on", el.dataset.f === k));
    const out = $(".json", inv);
    out.replaceChildren();
    let placed = false;
    const add = (txt, cls, mark) => {
      const d = document.createElement("div");
      d.textContent = mark + txt;
      if (cls) d.className = cls;
      out.append(d);
    };
    for (const [f, txt] of lines) {
      if (f === k && !placed) { errs[k].bad.forEach((b) => add(b, "bad", "- ")); placed = true; }
      add(txt, f === k ? "good" : "", f === k ? "+ " : "  ");
    }
    $(".why", inv).textContent = errs[k].why;
  });
}

/* ---------- DRIFT demo: accuracy (%) on 360 items, main zero-shot prompt ---------- */
const drift = $("#drift");
if (drift) {
  const sizes = ["0.5B", "1.5B", "3B", "7B", "14B", "32B", "72B"];
  const base = [73.9, 86.4, 63.9, 88.9, 91.9, 95.0, 93.6];
  const L = {
    depunct: { a: "i love getting sand between my toes", right: 7, acc: [70.0, 86.7, 63.1, 89.7, 92.5, 94.7, 93.9] },
    frag: { a: "Love sand between toes.", right: 7, acc: [70.0, 84.7, 57.8, 81.4, 88.1, 94.4, 89.2] },
    reframe: { a: "The feeling of sand in between my toes -- relaxing.", right: 6, acc: [67.2, 80.4, 61.1, 82.6, 89.1, 92.4, 88.0] },
    slang: { a: "I love getting sand between my toes fr.", right: 7, acc: [61.4, 75.3, 56.9, 81.1, 88.6, 90.8, 86.7] },
    l2: { a: "bro i play mermaids and make sand castles how much more whimiscial can i get", right: 5, acc: [64.4, 74.7, 56.7, 77.8, 84.2, 91.4, 85.6] },
    l3: { a: "i wish i could take the sand with me", right: 2, acc: [63.6, 71.7, 55.8, 71.7, 75.6, 82.5, 79.7] },
  };
  const x = (v) => ((v - 50) / 50) * 100;
  const rows = $(".rows", drift);
  sizes.forEach((s, i) => {
    const r = document.createElement("div");
    r.className = "row";
    r.innerHTML = `<span>${s}</span><span class="track"><i class="gap"></i><i class="from" style="left:${x(base[i])}%"></i><i class="to"></i></span><span class="n"></span>`;
    rows.append(r);
  });
  choices($(".pick", drift), (k) => {
    const d = L[k];
    $(".a", drift).textContent = d.a;
    $(".score", drift).innerHTML = `<strong>${d.right} of 7</strong> model sizes read this as yes.`;
    $$(".row", rows).forEach((r, i) => {
      const lo = Math.min(base[i], d.acc[i]), hi = Math.max(base[i], d.acc[i]);
      $(".to", r).style.left = x(d.acc[i]) + "%";
      $(".gap", r).style.left = x(lo) + "%";
      $(".gap", r).style.right = 100 - x(hi) + "%";
      $(".n", r).textContent = `${base[i].toFixed(1)} → ${d.acc[i].toFixed(1)}`;
    });
  });
}

/* ---------- Ripple routing: port of lib/routing.ts, first matching rule wins ---------- */
const route = $("#route");
if (route) {
  const [cat, kind, side] = $$("select", route);
  const go = () => {
    const c = cat.value, k = kind.value, out = side.value === "out" || k === "outdoor";
    side.disabled = k === "outdoor";
    if (k === "outdoor") side.value = "out";
    const [office, why] =
      c === "tech" ? (k === "library" ? ["USC Libraries, Building Services", "Tech issue inside a library"] : ["ITS Service Desk", "Printers, Wi-Fi, screens and charging go to ITS"])
      : c === "elevator_access" ? ["FPM Elevators & Accessibility", "Elevators, ramps and accessible doors always go to the accessibility team"]
      : k === "residence" && !out ? ["USC Housing Maintenance", "Anything inside a residence hall goes to Housing"]
      : k === "dining" && !out ? ["USC Hospitality, Dining Facilities", "Inside a dining location goes to Hospitality"]
      : c === "cleanliness" ? (out ? ["FPM Waste & Recycling", "Outdoor trash, dumpsters and litter go to Waste & Recycling"] : ["FPM Custodial Services", "Indoor spills, restrooms and trash go to Custodial"])
      : k === "parking" ? ["Transportation, Parking Operations", "Parking structures are run by Transportation"]
      : k === "athletic" ? ["Athletics Facilities", "Fields, gyms and stadium areas go to Athletics"]
      : c === "grounds" || out ? ["FPM Grounds & Landscape", "Outdoor paths, bike racks, benches and landscaping go to Grounds"]
      : k === "library" ? ["USC Libraries, Building Services", "Inside a library goes to Library building services"]
      : ["FPM Building Maintenance", "Broken fixtures, leaks and hazards go to Building Maintenance"];
    $("output", route).innerHTML = `<strong>${office}</strong>${why}.`;
  };
  route.addEventListener("change", go);
  go();
}
