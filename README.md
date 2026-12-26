# Vector Tracer

A pure-frontend bitmap-to-SVG vectorizer for iPhone, iPad, Android phones and tablets, and desktop browsers. Turn logos, line art, and photographed sketches into clean, editable Bézier SVG paths — completely offline and directly in your browser.

Live URL (pending publication): `https://peterkuo.github.io/svg-trace-vector/` · [Public Web App Directory](https://peterkuo.github.io/webApps/)

## Highlights

- **100% local processing**: PNG, JPG, WebP, GIF, BMP, or pasted images (`Ctrl+V` / `⌘V`) never leave your device.
- **No heavy downloads**: Zero AI model downloads, zero WASM/COOP/COEP overhead, safe automatic downscaling (`512` / `800` / `1200` px) for iOS Safari stability.
- **Two tracing modes**:
  - **B&W**: Otsu automatic thresholding, **Photo Sketch** integral-image adaptive lighting cleanup for shadowed paper drawings, Invert toggle, and custom ink fill color.
  - **Color**: Fast Median-cut + k-means palette quantization (2–12 colors) with optional corner-based background removal and gap-free seam strokes.
- **Clean Bézier output**: Exact crack-contour extraction, iterative BFS despeckle filter, corner-preserving Taubin smoothing, iterative RDP simplification, and cubic Bézier curve fitting (`M`/`L`/`C`/`Z`) with `fill-rule="evenodd"` holes.
- **Built-in studio samples**: Leaf Mark, Ink Sketch, Monogram, and Color Sticker ready on first load.
- **Interactive inspection**: Split comparison slider, Vector / Original / Outline views, backdrop swatches (checker / light / dark), zoom up to 400%, optional anchor node overlay, and live path/node/byte/ms stats.
- **18 languages**: Full interface localization including RTL support for Arabic, with Automatic browser primary-language detection.

## Page views

On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/svg-trace-vector/`. The request uses a fixed title and a random cache buster. It excludes URL parameters, fragments, images, and actions. Local previews, offline launches, and downloaded files skip counting.

## Updates and offline use

Browser tabs check for a new release each time you open or reload the page. An installed app keeps a separate copy. Use **? → Check for updates and install** in the installed app to upgrade it.

With the page focused, use `Ctrl+S`, `⌘S`, or **? → Download offline HTML** to save a fixed standalone single-file HTML copy. Open the saved file in a browser with JavaScript enabled. The offline file never updates itself, even online.

For iPhone and iPad, use Safari's Share menu → **Add to Home Screen**. For Android, open Chrome's `⋮` menu → **Install** or **Add to Home screen**.

## Privacy

Everything runs locally inside your browser. Uploaded images are never uploaded or stored in `localStorage`. Only lightweight trace preferences and language choice are saved locally. Share links include only trace parameter recipes (no image data).

## Development

Use Node.js 22.15+ or 24+ and Git. Run from the project root:

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Open [the local preview](http://127.0.0.1:4173/). All 18 localized directory names are defined in `tools/directory-names.json`.

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
