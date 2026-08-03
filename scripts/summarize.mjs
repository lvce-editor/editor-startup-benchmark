import { glob } from 'node:fs/promises'
import { readFile, writeFile } from 'node:fs/promises'

const files = []
for await (const file of glob('results/**/*.json')) files.push(file)
const rows = []
for (const file of files) {
  const data = JSON.parse(await readFile(file, 'utf8'))
  const launches = data.results.map(run => run.launchMs).sort((a, b) => a - b)
  const memory = data.results.map(run => run.rssBytes).sort((a, b) => a - b)
  rows.push(`| ${data.platform} | ${data.editor} | ${percentile(launches, .5)} ms | ${percentile(launches, .95)} ms | ${formatBytes(percentile(memory, .5))} |`)
}
const markdown = ['# Editor benchmark results', '', '| Platform | Editor | Median launch | P95 launch | Median total RSS |', '| --- | --- | ---: | ---: | ---: |', ...rows].join('\n') + '\n'
await writeFile('results/summary.md', markdown)
process.stdout.write(markdown)
function percentile(values, p) { return values[Math.min(values.length - 1, Math.ceil(values.length * p) - 1)] ?? 0 }
function formatBytes(value) { return `${(value / 1024 / 1024).toFixed(1)} MiB` }
