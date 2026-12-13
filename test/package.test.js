import test from 'node:test'
import assert from 'node:assert/strict'
import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import { posix, win32 } from 'node:path'
import { runInNewContext } from 'node:vm'

const root = new URL('../', import.meta.url)
const text = path => readFileSync(new URL(path, root), 'utf8')
const pkg = JSON.parse(text('package.json'))
const files = ['package.json', ...pkg.files.flatMap(name => name === 'locale/*.json'
  ? ['locale/en.json', 'locale/zh.json'] : [name])]

test('installation uses portable filenames with exact casing, no links or platform filters', () => {
  for (const key of ['os', 'cpu', 'libc']) assert.equal(pkg[key], undefined)
  assert.equal(new Set(files.map(name => name.toLowerCase())).size, files.length)
  for (const name of files) {
    let parent = root
    const parts = name.split('/')
    for (const part of parts) {
      assert.match(part, /^[a-z0-9][a-z0-9._-]*$/i)
      assert.ok(readdirSync(parent).includes(part), `Check exact casing of ${name}`)
      const path = new URL(part, parent)
      assert.ok(!lstatSync(path).isSymbolicLink())
      parent = new URL(part + '/', parent)
    }
    assert.ok(lstatSync(new URL(name, root)).isFile())
    for (const style of [win32, posix]) {
      const base = style.join(style.sep, 'DSH 插件', 'Step Compact')
      assert.equal(style.relative(base, style.resolve(base, name)), parts.join(style.sep))
    }
  }
})

test('install and startup need no project dependencies, build or install hooks', () => {
  assert.equal(pkg.type, 'module')
  for (const key of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
    assert.deepEqual(Object.keys(pkg[key] ?? {}), [])
  }
  assert.deepEqual(Object.keys(pkg.scripts ?? {}).sort(), ['test', 'test:native'])
  for (const name of files.filter(path => path.endsWith('.js'))) {
    const source = text(name)
    for (const [, specifier] of source.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)) {
      if (specifier !== 'node:crypto') assert.ok(files.includes(specifier.replace(/^\.\//, '')), specifier)
    }
    assert.doesNotMatch(source, /\bprocess\.(?:env|platform|arch)\b/)
  }
})

test('host, patch and DSH web module agree on the same package', async () => {
  const patch = pkg.dsh.bundle.patch.replace(/^\.\//, '')
  assert.ok(files.includes(patch))
  const host = await import(pkg.name)
  assert.equal(typeof host.apply, 'function')
  assert.ok(text(patch).includes(`name: '${pkg.name}'`))
  assert.ok(text(patch).includes(`id: ${host.name}`))
  assert.equal(pkg.dsh.client.platform, 'web')
  let registration
  const window = { __ModuleLoader__: { load(value) { registration = value } } }
  runInNewContext(text(pkg.exports['./client']), { window })
  assert.equal(registration.id, pkg.name)
  const ui = registration.factory(name => {
    assert.ok(['react', 'react-dom'].includes(name))
    return {}
  })
  assert.equal(typeof ui.apply, 'function')
  assert.ok(ui.inject.includes('slots'))
})

test('package exports resolve to bundled files and include both locale descriptions', () => {
  for (const [key, target] of Object.entries(pkg.exports)) {
    for (const lang of key.includes('*') ? ['zh', 'en'] : ['']) {
      const name = target.replace('*', lang).replace(/^\.\//, '')
      assert.ok(files.includes(name), `Missing export ${name}`)
      assert.equal(import.meta.resolve(pkg.name + key.slice(1).replace('*', lang)), new URL(name, root).href)
      if (lang) {
        const { meta } = JSON.parse(text(name))
        assert.ok(meta.title.trim() && meta.description.trim())
      }
    }
  }
})
