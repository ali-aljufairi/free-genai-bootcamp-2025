import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import postcss from "postcss"
import tailwind from "@tailwindcss/postcss"

function dependencyOf(owner, dependency) {
  const require = createRequire(import.meta.url)
  const fromOwner = createRequire(require.resolve(owner))
  return createRequire(fromOwner.resolve(dependency))
}
const webpack = dependencyOf("@sentry/nextjs", "@sentry/webpack-plugin")("webpack")
export const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js")
const here = fileURLToPath(new URL(".", import.meta.url))
const root = resolve(here, "../..")
const read = (file) => readFile(file, "utf8")

async function bundle(output) {
  const shell = join(here, "shell.jsx")
  const api = join(here, "api.mjs")
  const alias = {
    "@clerk/nextjs$": shell,
    "@clerk/nextjs/experimental$": shell,
    "next/navigation$": shell,
    "@sentry/nextjs$": shell,
    "next/headers$": shell,
    "@/components/providers/posthog-user-identity$": shell,
    "@/hooks/useApiClient$": api,
    "@/lib/api-client$": api,
    "@": root,
  }
  for (const name of ["dynamic", "Image", "Link"]) {
    const target = join(output, name + ".js")
    await writeFile(target, `export { ${name} as default } from ${JSON.stringify(shell)}`)
    alias["next/" + name.toLowerCase() + "$"] = target
  }

  await new Promise((done, reject) => {
    webpack(
      {
        context: root,
        mode: "production",
        devtool: false,
        entry: join(here, "fixture.jsx"),
        resolve: { extensions: [".tsx", ".ts", ".jsx", ".js", ".mjs"], alias },
        experiments: { css: true },
        module: {
          rules: [
            { test: /\.[jt]sx?$/, exclude: /node_modules/, loader: join(here, "transpile.cjs") },
            {
              test: /\.module\.css$/,
              type: "css/module",
              parser: { namedExports: false, dashedIdents: false, url: false },
            },
          ],
        },
        plugins: [
          new webpack.optimize.LimitChunkCountPlugin({ maxChunks: 1 }),
          new webpack.DefinePlugin({
            "process.env.NEXT_PUBLIC_APP_URL": JSON.stringify("https://sorami.invalid"),
            "process.env.NEXT_PUBLIC_VAPI_PUBLIC_KEY": JSON.stringify(""),
          }),
        ],
        optimization: { minimize: false },
        output: { path: output, filename: "app.js", cssFilename: "app.css", publicPath: "/" },
        performance: { hints: false },
        ignoreWarnings: [
          /CSS module export .*grid identifier/,
          // The AI SDK's optional Node transport dynamically imports a built-in module.
          {
            module: /@ai-sdk[\\/]provider-utils[\\/]dist[\\/]index\.mjs$/,
            message: /Critical dependency: the request of a dependency is an expression/,
          },
        ],
      },
      (error, stats) => {
        if (error) return reject(error)
        if (stats.hasErrors() || stats.hasWarnings()) {
          return reject(Error(stats.toString({ all: false, errors: true, warnings: true })))
        }
        done()
      },
    )
  })
}

export async function buildAssets() {
  const tmp = await mkdtemp(join(tmpdir(), "sorami-signed-in-"))
  try {
    const css = join(root, "styles/globals.css")
    const [styles] = await Promise.all([
      read(css).then((source) => postcss([tailwind({ base: root })]).process(source, { from: css })),
      bundle(tmp),
    ])
    const font =
      "@font-face{font-family:Outfit;src:url(/outfit.woff2);font-weight:100 900}:root{--font-outfit:Outfit}"
    return {
      "/app.js": await read(join(tmp, "app.js")),
      "/app.css": [font, styles.css, await read(join(tmp, "app.css"))].join("\n"),
      "/outfit.woff2": await readFile(join(root, "app/fonts/outfit.woff2")),
    }
  } finally {
    await rm(tmp, { recursive: true, force: true })
  }
}

export async function intercept(page, assets, scenario, problems) {
  await page.route("**/*", async (route) => {
    const req = route.request()
    const { origin, pathname } = new URL(req.url())
    if (origin === "https://sorami.invalid" && req.method() === "GET") {
      if (req.resourceType() === "document") {
        return route.fulfill({
          contentType: "text/html",
          body: `<!doctype html>
          <html lang="en"><head><meta charset="utf-8"><title>Sorami fixture</title>
          <meta name="viewport" content="width=device-width,initial-scale=1">
          <link rel="stylesheet" href="/app.css"></head><body><div id="root"></div>
          <script>window.scenario=${JSON.stringify(scenario)}</script><script src="/app.js"></script></body></html>`,
        })
      }
      if (Object.hasOwn(assets, pathname)) {
        const types = { "/app.js": "text/javascript", "/app.css": "text/css", "/outfit.woff2": "font/woff2" }
        return route.fulfill({ body: assets[pathname], contentType: types[pathname] })
      }
      if (/^\/(logo|mochi\/[\w-]+)\.svg$/.test(pathname)) {
        return route.fulfill({ path: join(root, "public", pathname), contentType: "image/svg+xml" })
      }
      if (/^\/lessons\/[\w-]+\.mp3$/.test(pathname)) {
        return route.fulfill({ path: join(root, "public", pathname), contentType: "audio/mpeg" })
      }
    }
    problems.push("Blocked unexpected request to " + pathname)
    await route.abort()
  })
}
