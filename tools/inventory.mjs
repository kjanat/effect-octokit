import assert from "node:assert/strict"
import { readFile, readdir } from "node:fs/promises"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { Octokit } from "octokit"
import { paginatingEndpoints } from "@octokit/plugin-paginate-rest"
import { emitterEventNames } from "@octokit/webhooks"
import * as cloud from "@octokit/plugin-enterprise-cloud"
import * as server from "@octokit/plugin-enterprise-server"

const base = dirname(fileURLToPath(import.meta.url))
const lock = JSON.parse(await readFile(join(base, "package-lock.json"), "utf8"))
const typePackages = new Set(["@octokit/types", "@octokit/openapi-types", "@octokit/openapi-webhooks-types"])
const directory = name => join(base, "node_modules", name)

async function readExports() {
  const packages = {}
  for (const [location, entry] of Object.entries(lock.packages)) {
    if (!/^node_modules\/(octokit|@octokit\/[^/]+)$/.test(location)) continue
    const name = location.slice("node_modules/".length)
    const manifest = JSON.parse(await readFile(join(base, location, "package.json"), "utf8"))
    assert.equal(manifest.version, entry.version, `Reinstall the locked version of ${name}`)
    const values = typePackages.has(name) ? [] : Object.keys(await import(name)).sort()
    packages[name] = { version: manifest.version, values }
  }
  return packages
}

async function readRoutes(consumer) {
  // Nested copies can expose different Endpoints interfaces in the same install.
  const require = createRequire(join(directory(consumer), "package.json"))
  const manifestFile = require.resolve("@octokit/types/package.json")
  const { version } = JSON.parse(await readFile(manifestFile, "utf8"))
  const file = join(dirname(manifestFile), "dist-types/generated/Endpoints.d.ts")
  const source = await readFile(file, "utf8")
  const body = /export interface Endpoints \{([\s\S]*?)\n\}/.exec(source)
  assert.ok(body, `Cannot locate Endpoints in ${file}`)
  const routes = Array.from(body[1].matchAll(/^\s*"([^"\n]+)":/gm), match => match[1])
  assert.ok(routes.length && routes.every(route => /^[A-Z]+ \S/.test(route)), file)
  assert.equal(new Set(routes).size, routes.length, file)
  return { version, routes }
}

async function table(name, filename) {
  const file = join(directory(name), "dist-src/generated", filename)
  return (await import(pathToFileURL(file).href)).default
}

function verifyMethods(expected, actual) {
  assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort(), "namespace mismatch")
  for (const [namespace, methods] of Object.entries(expected)) {
    assert.deepEqual(Object.keys(actual[namespace]).sort(), Object.keys(methods).sort(), namespace)
  }
}

async function readEnterprise(client) {
  const profiles = {}
  for (const [name, plugin] of Object.entries({ ...cloud, ...server })) {
    const isCloud = name === "enterpriseCloud"
    const match = /^enterpriseServer(\d+)(Admin)?$/.exec(name)
    assert.ok(isCloud || match, `Unclassified enterprise export: ${name}`)
    const key = isCloud ? "cloud" : match[1] + (match[2] ? "-admin" : "")
    const pkg = isCloud ? "@octokit/plugin-enterprise-cloud" : "@octokit/plugin-enterprise-server"
    const filename = isCloud ? "endpoints.js" : `ghe-${key}-endpoints.js`
    const methods = await table(pkg, filename)
    verifyMethods(methods, plugin(client))
    profiles[key] = { pkg, filename, methods }
  }
  return profiles
}

const client = new Octokit({ request: { fetch() { throw Error("Unexpected network request during indexing") } } })
const endpoints = await table("@octokit/plugin-rest-endpoint-methods", "endpoints.js")
verifyMethods(endpoints, client.rest)
const types = {}
for (const name of ["octokit", "@octokit/request", "@octokit/plugin-rest-endpoint-methods", "@octokit/plugin-paginate-rest"]) {
  types[name] = await readRoutes(name)
}
const enterprise = await readEnterprise(client)
const enterpriseTables = await readdir(join(directory("@octokit/plugin-enterprise-server"), "dist-src/generated"))
const exportedTables = new Set(Object.values(enterprise).map(profile => profile.filename))
const enterpriseUnexported = enterpriseTables
  .filter(file => /^ghe-\d+(?:-admin)?-endpoints\.js$/.test(file) && !exportedTables.has(file))
  .sort()
const inventory = {
  packages: await readExports(),
  endpoints,
  types,
  paginatingEndpoints,
  emitterEventNames,
  enterprise,
  enterpriseUnexported,
}
process.stdout.write(JSON.stringify(inventory) + "\n")
