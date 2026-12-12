import assert from "node:assert/strict";
import test from "node:test";
import { detectTechnologies, formatArchitectureLabel } from "../tech-detector";

test("detectTechnologies identifies WordPress with theme and plugins", () => {
  const res = detectTechnologies({
    url: "https://example-wp.test",
    html: `
      <html>
        <head>
          <meta name="generator" content="WordPress 6.7.1" />
          <link rel="stylesheet" href="https://example-wp.test/wp-content/themes/astra/style.css" />
          <script src="https://example-wp.test/wp-content/plugins/elementor/assets/js/frontend.min.js"></script>
          <script src="https://example-wp.test/wp-content/plugins/woocommerce/assets/js/cart.js"></script>
        </head>
        <body class="wp-block-group"></body>
      </html>
    `,
    headers: {
      server: "LiteSpeed",
      "x-litespeed-cache": "hit",
    },
    scriptUrls: [
      "https://example-wp.test/wp-content/plugins/elementor/assets/js/frontend.min.js",
      "https://example-wp.test/wp-content/plugins/woocommerce/assets/js/cart.js",
    ],
    stylesheetUrls: ["https://example-wp.test/wp-content/themes/astra/style.css"],
    metaTags: [{ name: "generator", property: "", content: "WordPress 6.7.1" }],
    globalHints: {
      hasNextData: false,
      hasNuxt: false,
      hasReactRoot: false,
      hasAngularVersion: false,
      hasVueApp: false,
      hasJquery: false,
      hasWpBlockClass: true,
      hasShopifyObj: false,
      hasWebflowAttr: false,
    },
    wpJsonReachable: true,
  });

  assert.equal(res.wordPress.isWordPress, true);
  assert.equal(res.wordPress.confidence, "high");
  assert.equal(res.wordPress.version, "6.7.1");
  assert.equal(res.wordPress.theme, "astra");
  assert.deepEqual(res.wordPress.plugins, ["elementor", "woocommerce"]);

  const names = res.technologies.map((t) => t.name);
  assert.ok(names.includes("WordPress"));
  assert.ok(names.includes("Elementor"));
  assert.ok(names.includes("WooCommerce"));
  assert.ok(names.includes("LiteSpeed"));
});

test("detectTechnologies identifies Next.js + Tailwind + Vercel and not WordPress", () => {
  const res = detectTechnologies({
    url: "https://nextjs-app.test",
    html: `<html class="flex items-center px-4 bg-slate-900"><body><div id="__next"></div><script src="/_next/static/chunks/main.js"></script></body></html>`,
    headers: {
      "x-vercel-id": "sin1::abc",
      "x-powered-by": "Next.js",
    },
    scriptUrls: ["https://nextjs-app.test/_next/static/chunks/main.js"],
    stylesheetUrls: [],
    metaTags: [],
    globalHints: {
      hasNextData: true,
      hasNuxt: false,
      hasReactRoot: true,
      hasAngularVersion: false,
      hasVueApp: false,
      hasJquery: false,
      hasWpBlockClass: false,
      hasShopifyObj: false,
      hasWebflowAttr: false,
    },
    wpJsonReachable: false,
  });

  assert.equal(res.wordPress.isWordPress, false);
  const names = res.technologies.map((t) => t.name);
  assert.ok(names.includes("Next.js"));
  assert.ok(names.includes("React"));
  assert.ok(names.includes("Tailwind CSS"));
  assert.ok(names.includes("Vercel"));
});

test("detectTechnologies does NOT misclassify pure-coded Vite+React site embedding external wp-content image", () => {
  const res = detectTechnologies({
    url: "https://lazismubanjarnegara.id/",
    html: `
      <html>
        <body>
          <div id="root">
            <img src="https://lazismupeduli.id/wp-content/uploads/2025/03/Infaq-1.webp" />
          </div>
        </body>
      </html>
    `,
    headers: { server: "DomaiNesia" },
    scriptUrls: [
      "https://lazismubanjarnegara.id/assets/index-TgDkkJtr.js",
      "https://lazismubanjarnegara.id/assets/vendor-react-BUACr5NI.js",
      "https://app.midtrans.com/snap/snap.js",
    ],
    stylesheetUrls: ["https://lazismubanjarnegara.id/assets/index-VdcTAMfT.css"],
    metaTags: [],
    globalHints: {
      hasNextData: false,
      hasNuxt: false,
      hasReactRoot: true,
      hasAngularVersion: false,
      hasVueApp: false,
      hasJquery: false,
      hasWpBlockClass: false,
      hasShopifyObj: false,
      hasWebflowAttr: false,
    },
    wpJsonReachable: false,
  });

  assert.equal(res.wordPress.isWordPress, false);
  const names = res.technologies.map((t) => t.name);
  assert.ok(names.includes("React"));
  assert.ok(names.includes("Vite"));
  assert.ok(names.includes("Midtrans Snap"));
  const arch = formatArchitectureLabel(res.wordPress, res.technologies);
  assert.ok(arch.startsWith("Pure Coding ("));
  assert.ok(arch.includes("React"));
  assert.ok(arch.includes("Vite"));
});
