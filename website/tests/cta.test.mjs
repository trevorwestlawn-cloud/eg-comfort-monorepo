// Calls to action (Dec 2026 CTA plan): text links (both lines take texts),
// the sticky bar Call | Text | Get your price, inline one-line CTAs, FAQ
// answer CTAs, calculator links that keep the market, and click analytics.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PHONE_TEL, PHONE_NV_TEL, PHONE_SMS, PHONE_NV_SMS, smsHref } from "../src/lib/business.js";
import { MARKETS, FAQ_CTA, visitorMarket, calcPriceHref } from "../src/lib/market.js";
import { FAQS_NV } from "../src/lib/faqNv.js";
import { applyPhone, formats, currentDigits, siteFiles, nvFiles } from "../scripts/set-phone.mjs";
import { TX_PAGES, NV_PAGES, generate, mbar, callText, defaults } from "../scripts/static-pages.mjs";
import { PAGES } from "../src/lib/pages.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = f => readFileSync(root + f, "utf8");
const digits = tel => tel.replace(/^\+1/, "");
// The footer's Locations column lists both markets with their phones.
const noLocs = html => html.replace(/<nav class="fcol fcol-locs"[\s\S]*?<\/nav>/, "");

test("text links: the sms: number is the tel number, for both markets", () => {
  assert.equal(PHONE_SMS, `sms:${PHONE_TEL}`);
  assert.equal(PHONE_NV_SMS, `sms:${PHONE_NV_TEL}`);
  assert.equal(smsHref("+12145550123"), "sms:+12145550123");
  assert.equal(MARKETS.TX.phoneSms, PHONE_SMS);
  assert.equal(MARKETS.NV.phoneSms, PHONE_NV_SMS);
});

test("static pages: every sms: link is the page's market number (Texas 469, Nevada 702)", () => {
  const out = generate();
  for (const f of Object.keys(TX_PAGES)) {
    const sms = [...out[f].matchAll(/href="sms:([^"]+)"/g)].map(m => m[1]);
    assert.ok(sms.length >= 1, `${f}: has a text link`);
    for (const n of sms) assert.equal(n, PHONE_TEL, f);
    for (const m of noLocs(out[f]).matchAll(/href="tel:([^"]+)"/g)) if (f !== "public/404.html") assert.equal(m[1], PHONE_TEL, f);
  }
  for (const f of Object.keys(NV_PAGES)) {
    const html = noLocs(out[f]);
    const sms = [...html.matchAll(/href="sms:([^"]+)"/g)].map(m => m[1]);
    assert.ok(sms.length >= 2, `${f}: text links`);
    for (const n of sms) assert.equal(n, PHONE_NV_TEL, f);
    for (const m of html.matchAll(/href="tel:([^"]+)"/g)) assert.equal(m[1], PHONE_NV_TEL, f);
    assert.ok(!html.includes(digits(PHONE_TEL)), `${f}: no Texas number outside the footer locations`);
  }
});

test("static sticky bar: Call | Text | Get your price (partners keep their own button)", () => {
  const out = generate();
  for (const [f, mk] of [...Object.keys(TX_PAGES).map(f => [f, "TX"]), ...Object.keys(NV_PAGES).map(f => [f, "NV"])]) {
    const bar = out[f].match(/<nav class="mbar"[^>]*>[\s\S]*?<\/nav>/)[0];
    const links = [...bar.matchAll(/<a class="btn (btn-[gp])" href="([^"]+)">([^<]+)<\/a>/g)].map(m => [m[1], m[2], m[3]]);
    const tel = mk === "NV" ? PHONE_NV_TEL : PHONE_TEL;
    assert.deepEqual(links.slice(0, 2), [["btn-g", `tel:${tel}`, "Call"], ["btn-g", `sms:${tel}`, "Text"]], f);
    if (f === "public/hvac-partners.html") assert.deepEqual(links[2], ["btn-p", "#apply", "Partner With Us"]);
    else assert.deepEqual(links[2], ["btn-p", MARKETS[mk].priceHref, "Get your price"], f);
    assert.match(bar, /data-track-loc="mobile_bar"/);
  }
  assert.match(read("public/page.css"), /\.mbar\{display:grid;grid-template-columns:1fr 1fr 2fr;/);
  assert.equal(mbar("TX", defaults()), mbar("TX", defaults()), "idempotent");
});

test("call or text lines: tel, sms and the number agree; generated from business.js", () => {
  const out = generate();
  assert.equal(callText({ tel: "+17025550123", display: "(702) 555-0123" }),
    '<span class="calltext"><a href="tel:+17025550123">Call</a> or <a href="sms:+17025550123">text</a> <a href="tel:+17025550123">(702) 555-0123</a></span>');
  for (const [f, html] of Object.entries(out)) {
    for (const m of html.matchAll(/<span class="calltext">([\s\S]*?)<\/span>/g)) {
      const nums = [...m[1].matchAll(/href="(?:tel|sms):([^"]+)"/g)].map(x => x[1]);
      assert.equal(nums.length, 3, f);
      assert.equal(new Set(nums).size, 1, `${f}: one number`);
      assert.equal(nums[0], f in NV_PAGES ? PHONE_NV_TEL : PHONE_TEL, f);
    }
  }
  // The partner form has its "Prefer to talk?" line under the submit button.
  assert.match(out["public/hvac-partners.html"], /id="status"[^>]*><\/div>\n\s*<p class="cta-talk" data-track-loc="form">Prefer to talk\? <span class="calltext"><a href="tel:\+1\d{10}">Call<\/a>/);
});

test("set-phone changes sms: links with tel: links, and keeps the markets apart", () => {
  const txCur = formats(currentDigits("TX")), txNew = formats("2145550123");
  const nvCur = formats(currentDigits("NV")), nvNew = formats("7025550123");
  for (const file of siteFiles()) {
    const text = readFileSync(file, "utf8");
    if (!text.includes("sms:")) continue;
    const after = applyPhone(text, file, "TX", txCur, txNew);
    assert.ok(!after.includes(`sms:${txCur.tel}`), `${file}: old Texas sms link left`);
    assert.equal((after.match(/sms:\+12145550123/g) || []).length, (text.match(new RegExp(`sms:\\${txCur.tel}`, "g")) || []).length, file);
  }
  for (const file of nvFiles()) {
    const text = readFileSync(file, "utf8");
    assert.ok(text.includes(`sms:${nvCur.tel}`), file);
    const after = applyPhone(text, file, "NV", nvCur, nvNew);
    assert.ok(after.includes("sms:+17025550123") && !after.includes(`sms:${nvCur.tel}`), file);
    assert.equal(applyPhone(text, file, "TX", txCur, txNew), text, `${file}: Texas run leaves Nevada pages alone`);
  }
  const biz = read("src/lib/business.js");
  assert.match(biz, /export const PHONE_SMS = smsHref\(PHONE_TEL\);/, "sms derived from the tel constant");
});

test("inline one-line CTAs close the long gaps (text links, the one primary label)", () => {
  const out = generate();
  const want = {
    "public/results.html": ["inline_measured", "inline_observed"],
    "public/aeroseal-duct-sealing-dallas.html": ["inline_watch", "inline_how", "inline_results", "inline_photos"],
    "public/duct-leakage-testing-dallas.html": ["inline_measure", "inline_real_number", "inline_numbers"],
    "public/pricing.html": ["inline_pricing_steps", "inline_compare"],
    "public/faq.html": ["inline_faq_list"],
    "public/las-vegas/pricing.html": ["inline_pricing_steps"],
    "public/las-vegas/faq.html": ["inline_faq_list"],
  };
  for (const [f, locs] of Object.entries(want)) {
    const rows = [...out[f].matchAll(/<p class="cta-inline"[^>]*data-track-loc="([^"]+)"[^>]*>([\s\S]*?)<\/p>/g)];
    assert.deepEqual(rows.map(r => r[1]), locs, f);
    for (const r of rows) {
      assert.match(r[2], new RegExp(`<a href="${f in NV_PAGES ? "/las-vegas" : "/"}#price">Get your price</a> or <span class="calltext">`), f);
      assert.ok(!r[2].includes("btn"), `${f}: inline CTAs are text links`);
    }
  }
});

test("FAQ answers: price, process and fit answers end with a CTA line (both markets)", () => {
  const out = generate();
  const tx = out["public/faq.html"];
  for (const [id, kind] of [["first-step", "start"], ["how", "start"], ["cost", "price"], ["hot-room", "fit"], ["new-unit", "fit"], ["who-for", "fit"]]) {
    const d = tx.match(new RegExp(`<details id="${id}">[\\s\\S]*?</details>`))[0];
    assert.ok(d.includes(`<p class="faq-cta" data-track-loc="faq_answer">${FAQ_CTA[kind]} <a href="/#price">Get your price</a> or <span class="calltext">`), id);
  }
  const nv = out["public/las-vegas/faq.html"];
  const withCta = FAQS_NV.filter(f => f.cta).map(f => f.id);
  assert.deepEqual(withCta, ["first-step", "cost", "hot-room", "how", "new-unit"]);
  for (const id of withCta) assert.match(nv.match(new RegExp(`<details id="${id}">[\\s\\S]*?</details>`))[0], /<p class="faq-cta"[^>]*>[^<]*<a href="\/las-vegas#price">Get your price<\/a>/, id);
  // The answer text itself (and the FAQPage schema) stays unchanged.
  assert.ok(!JSON.stringify(FAQS_NV.map(f => f.a)).includes("Get your price</a>"));
});

test("calculators: market from ?market, a /las-vegas referrer or the saved location; systems carried", () => {
  assert.equal(visitorMarket(), "TX");
  assert.equal(visitorMarket({ search: "?market=nv" }), "NV");
  assert.equal(visitorMarket({ search: "?market=TX", stored: "NV" }), "TX");
  assert.equal(visitorMarket({ referrer: "https://egcomfort.com/las-vegas/pricing", origin: "https://egcomfort.com" }), "NV");
  assert.equal(visitorMarket({ referrer: "https://egcomfort.com/las-vegas", origin: "https://egcomfort.com" }), "NV");
  assert.equal(visitorMarket({ referrer: "https://egcomfort.com/las-vegasx", origin: "https://egcomfort.com" }), "TX");
  assert.equal(visitorMarket({ referrer: "https://other.example/las-vegas", origin: "https://egcomfort.com" }), "TX", "other sites don't count");
  assert.equal(visitorMarket({ referrer: "https://egcomfort.com/pricing", origin: "https://egcomfort.com", stored: "NV" }), "NV");
  assert.equal(visitorMarket({ referrer: "not a url", stored: "TX" }), "TX");
  assert.equal(calcPriceHref("TX", ""), "/#price");
  assert.equal(calcPriceHref("TX", "2"), "/?systems=2#price");
  assert.equal(calcPriceHref("NV", "3"), "/las-vegas?systems=3#price");
  assert.equal(calcPriceHref("NV", "5+"), "/las-vegas?systems=5#price");
  const est = read("src/SavingsEstimator.jsx");
  assert.ok(est.includes("useState(browserMarket)"), "Savings Estimate reads the market");
  assert.match(est, /<p className="est-skip"[^>]*>Skip ahead: <a href=\{calcPriceHref\(market, home\.systems\)\}>Get your price<\/a><\/p>/);
  assert.ok(!/href=\{?["`]\/(\?|#price)/.test(est), "no hard-coded Texas price link");
  const src = read("src/EGComfortWebsite.jsx");
  assert.ok(src.includes("ctaProps(!page, market)"), "quiz result uses the market");
  assert.ok(src.includes("href={MARKETS[market].priceHref}"), "score page uses the market");
});

// site.js's click analytics against a minimal DOM.
function runSiteJs({ path = "/pricing", shared = false, saved = null } = {}) {
  const events = [];
  const listeners = [];
  const document = {
    getElementById: () => null,
    querySelector: q => (q === "header[data-shared]" && shared ? { getAttribute: () => null } : null),
    querySelectorAll: () => [],
    addEventListener: (t, fn) => { if (t === "click") listeners.push(fn); },
    documentElement: { style: {} },
    body: { style: {} },
  };
  const win = { va: (_, e) => events.push(e), addEventListener() {} };
  vm.runInNewContext(read("public/site.js"), { document, window: win, location: { pathname: path, hash: "" }, localStorage: { getItem: () => saved, setItem() {} }, IntersectionObserver: undefined, Map });
  const click = ({ href, text = "", loc = null, inHeader = false, section = null }) => {
    const a = {
      textContent: text,
      getAttribute: n => (n === "href" ? href : null),
      closest: sel => {
        if (sel === "a" || sel === 'a[data-loc]') return sel === "a" ? a : null;
        if (sel === "[data-track-loc]") return loc ? { getAttribute: () => loc } : null;
        if (sel === "header") return inHeader ? {} : null;
        if (sel === "section[id]") return section ? { id: section } : null;
        return null;
      },
    };
    listeners.forEach(fn => fn({ target: a }));
  };
  return { events: () => JSON.parse(JSON.stringify(events)), click };
}

test("site.js: cta_click, call_click and text_click with page, market and location", () => {
  const { events, click } = runSiteJs({ path: "/pricing" });
  click({ href: "/#price", text: "Get your price", loc: "inline_pricing_steps" });
  click({ href: `sms:${PHONE_TEL}`, text: "Text", loc: "mobile_bar" });
  click({ href: `tel:${PHONE_TEL}`, text: "Call", inHeader: true });
  click({ href: "/?systems=2#price", text: "Start →", section: "price" });
  assert.deepEqual(events(), [
    { name: "cta_click", data: { page: "/pricing", market: "TX", location: "inline_pricing_steps" } },
    { name: "text_click", data: { page: "/pricing", market: "TX", location: "mobile_bar" } },
    { name: "call_click", data: { page: "/pricing", market: "TX", location: "header" } },
  ]);
  const nv = runSiteJs({ path: "/las-vegas/faq" });
  nv.click({ href: "/las-vegas#price", text: " Get your price ", loc: "faq_answer" });
  assert.deepEqual(nv.events(), [{ name: "cta_click", data: { page: "/las-vegas/faq", market: "NV", location: "faq_answer" } }]);
  const shared = runSiteJs({ path: "/results", shared: true, saved: "NV" });
  shared.click({ href: `sms:${PHONE_NV_TEL}`, text: "text", section: "measured" });
  assert.deepEqual(shared.events(), [{ name: "text_click", data: { page: "/results", market: "NV", location: "measured" } }]);
});

test("React pages: text_click analytics and sms: links in the sticky bar, hero, form and FAQ", () => {
  const src = read("src/EGComfortWebsite.jsx");
  assert.ok(src.includes(`if (el.matches('a[href^="sms:"]')) { track("text_click"`));
  assert.match(src, /<a href=\{M\.phoneSms\}[^>]*>Text<\/a>/, "sticky bar Text");
  assert.ok(src.includes("grid-template-columns: 1fr 1fr 2fr"), "sticky bar 1fr 1fr 2fr");
  assert.ok(src.includes('<p className="eg-hero-call"><CallText market={M.key} /></p>'), "hero call or text");
  assert.ok(src.includes('<p className="eg-form-talk" data-track-loc="form">Prefer to talk? <CallText market={M.key} /></p>'), "form line");
  assert.match(src, /Can't get an attic photo\? Send what you can, or <a href=\{`tel:\$\{M\.phoneTel\}`\}>call<\/a> or <a href=\{M\.phoneSms\}>text<\/a> us\./);
  assert.ok(!/\.eg-form-talk\{[^}]*display:none/.test(src), "visible at every width");
});

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const built = existsSync(`${dist}${PAGES.home.file}`) && existsSync(`${dist}${PAGES.lv.file}`);
test("prerendered / and /las-vegas: market text links, Call | Text | Get your price, form line, inline CTA", { skip: built ? false : "run npm run build first" }, () => {
  for (const [key, tel, price] of [["home", PHONE_TEL, "/#price"], ["lv", PHONE_NV_TEL, "/las-vegas#price"]]) {
    const html = readFileSync(`${dist}${PAGES[key].file}`, "utf8");
    const body = noLocs(html.slice(html.indexOf("<body"))).replace(/<!-- -->/g, "");
    const sms = [...body.matchAll(/href="sms:([^"]+)"/g)].map(m => m[1]);
    assert.ok(sms.length >= 4, `${key}: text links`);
    for (const n of sms) assert.equal(n, tel, key);
    const bar = body.match(/<nav class="eg-mbar[^"]*"[\s\S]*?<\/nav>/)[0];
    assert.deepEqual([...bar.matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map(m => [m[1], m[2]]), [[`tel:${tel}`, "Call"], [`sms:${tel}`, "Text"], [price, "Get your price"]], key);
    const hero = body.match(/<section id="hero"[\s\S]*?<\/section>/)[0];
    assert.match(hero, new RegExp(`<p class="eg-hero-call"><span class="eg-calltext"><a href="tel:\\${tel}">Call</a> or <a href="sms:\\${tel}">text</a>`), key);
    assert.match(body, /<p class="eg-form-talk" data-track-loc="form">Prefer to talk\? <span class="eg-calltext">/, key);
    const results = body.match(/<section id="results"[\s\S]*?<\/section>/)[0];
    assert.match(results, new RegExp(`<p class="eg-inline-cta" data-track-loc="inline_results">[^<]*<a href="${price}">Get your price</a>`), key);
    const trust = body.match(/<section id="trust"[\s\S]*?<\/section>/)[0];
    assert.match(trust, new RegExp(`<p class="eg-inline-cta" data-track-loc="inline_trust">[^<]*<a href="${price}">Get your price</a>`), key);
    // One primary label everywhere.
    assert.ok(!/See your price/.test(body));
  }
  const home = readFileSync(`${dist}${PAGES.home.file}`, "utf8");
  const faq = home.replace(/<!-- -->/g, "").match(/<section id="faq"[\s\S]*?<\/section>/)[0];
  assert.equal((faq.match(/class="eg-faq-cta"/g) || []).length, 2, "first step and hot room answers on the homepage FAQ");
});
