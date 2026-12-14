// Optional integration test for DSH Desktop. No settings or profile files are required.
import { spawnSync } from 'node:child_process'
import { dirname, isAbsolute, join, parse, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const bin = process.env.DSH_NODE_EXECUTABLE
const cli = process.env.DSH_INSTALL_DIR
if (!bin || !cli || !isAbsolute(bin) || !isAbsolute(cli)) {
  throw Error('Run inside DSH Desktop with DSH_NODE_EXECUTABLE and DSH_INSTALL_DIR available.')
}
let archive = resolve(cli)
while (parse(archive).base !== 'app.asar' && dirname(archive) !== archive) archive = dirname(archive)
if (parse(archive).base !== 'app.asar') throw Error('This optional integration test needs a DSH Desktop app.asar build.')
const root = fileURLToPath(new URL('../', import.meta.url))
const entry = join(root, 'test', 'native.cjs')
const permitted = [archive, join(archive, '*'), entry, ...['package.json', 'index.js', 'panel.js', 'routes.js', 'steps.js', 'client.js'].map(name => join(root, name))]
const args = ['--permission', ...permitted.map(path => `--allow-fs-read=${path}`), entry]
if (process.argv.includes('--services-only')) args.push('--services-only')
const env = { ELECTRON_RUN_AS_NODE: '1', DSH_INSTALL_DIR: cli }
if (process.platform === 'win32' && process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot
const result = spawnSync(bin, args, { stdio: 'inherit', shell: false, windowsHide: true, timeout: 30000, env, cwd: root })
if (result.error) throw result.error
process.exitCode = result.status ?? 1
