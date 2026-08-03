import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { performance } from 'node:perf_hooks'

const args = Object.fromEntries(process.argv.slice(2).map((value, index, list) => value.startsWith('--') ? [value.slice(2), list[index + 1]] : []).filter(Boolean))
for (const key of ['label', 'command', 'workspace']) if (!args[key]) throw new Error(`Missing --${key}`)
const runs = Number(args.runs ?? 10)
const idleMs = Number(args['idle-ms'] ?? 8000)
const output = args.output ?? `results/${process.platform}/${slug(args.label)}.json`
const command = resolve(args.command)
const workspace = resolve(args.workspace)
const results = []

for (let run = 1; run <= runs; run++) {
  const profile = await mkdtemp(`${tmpdir()}/editor-benchmark-`)
  const startedAt = performance.now()
  const child = spawn(command, [...extraArgs(args.label, profile), workspace], { detached: true, stdio: 'ignore' })
  const ready = await waitForTree(child.pid, 30000)
  const launchMs = performance.now() - startedAt
  await delay(idleMs)
  const rssBytes = await treeRss(child.pid)
  await terminateTree(child.pid)
  await rm(profile, { recursive: true, force: true })
  results.push({ run, launchMs: Math.round(launchMs), rssBytes, processCount: ready })
}

await mkdir(dirname(resolve(output)), { recursive: true })
await writeFile(output, JSON.stringify({
  schemaVersion: 1,
  capturedAt: new Date().toISOString(),
  platform: process.platform,
  architecture: process.arch,
  editor: args.label,
  command: basename(command),
  workspace: basename(workspace),
  runs,
  idleMs,
  results
}, null, 2))

function slug(value) { return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') }
function delay(ms) { return new Promise(resolve => setTimeout(resolve, ms)) }
function extraArgs(label, profile) {
  return /code/i.test(label) ? ['--disable-extensions', '--disable-telemetry', '--user-data-dir', profile] : []
}
async function waitForTree(pid, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const count = await treePids(pid)
    if (count === 0) throw new Error('Editor process exited before it became ready')
    if (count > 1 || Date.now() + 700 > deadline) return count
    await delay(700)
  }
  throw new Error('Editor process did not remain running')
}
async function treePids(pid) {
  return (await processTree(pid)).length
}
async function treeRss(pid) {
  return (await processTree(pid)).reduce((total, process) => total + process.rssBytes, 0)
}
async function terminateTree(pid) {
  if (process.platform === 'win32') await shell('taskkill', ['/PID', String(pid), '/T', '/F']).catch(() => {})
  else process.kill(-pid, 'SIGTERM')
}
function shell(command, arguments_) {
  return new Promise((resolve, reject) => {
    let stdout = ''
    const child = spawn(command, arguments_, { stdio: ['ignore', 'pipe', 'ignore'] })
    child.stdout.on('data', data => { stdout += data })
    child.on('error', reject)
    child.on('close', code => code === 0 ? resolve(stdout) : reject(new Error(`${command} exited ${code}`)))
  })
}
async function processTree(rootPid) {
  let processes
  if (process.platform === 'win32') {
    const text = await shell('powershell', ['-NoProfile', '-Command', '@(Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,WorkingSetSize) | ConvertTo-Json -Compress'])
    processes = JSON.parse(text).map(p => ({ pid: p.ProcessId, parentPid: p.ParentProcessId, rssBytes: Number(p.WorkingSetSize) || 0 }))
  } else {
    const text = await shell('ps', ['-axo', 'pid=,ppid=,rss='])
    processes = text.trim().split('\n').map(line => {
      const [pid, parentPid, rss] = line.trim().split(/\s+/).map(Number)
      return { pid, parentPid, rssBytes: rss * 1024 }
    })
  }
  const descendants = new Set([rootPid])
  let changed = true
  while (changed) {
    changed = false
    for (const process of processes) if (descendants.has(process.parentPid) && !descendants.has(process.pid)) {
      descendants.add(process.pid)
      changed = true
    }
  }
  return processes.filter(process => descendants.has(process.pid))
}
