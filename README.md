# Editor startup benchmark

A reproducible GitHub Actions benchmark for **VS Code** and **LVCE Editor** on macOS, Windows, and Linux.

It measures:

- launch-to-process-ready time (a consistent automation-friendly proxy for visible readiness)
- total resident memory after the editor opens the same fixture workspace and idles
- cold and warm launch distributions, reported as median and p95

## What the results mean

CI is best for detecting regressions within an operating system. Do not compare absolute timings across operating systems or treat hosted runners as a substitute for a fixed reference machine: GitHub can change runner hardware and background load.

Memory is the sum of the editor's process tree—main, renderer, GPU, utility, and helper processes—rather than only the launcher process.

## Run in GitHub Actions

1. Fork this repository.
2. Run **Editor benchmark** manually, or push a tag to retain a release comparison.

The workflow downloads the latest stable VS Code build and the matching latest LVCE Editor release asset for each operating system. It should record the resolved release versions alongside each result before results are treated as a baseline.

## Local run

Install Node 20 or newer, then provide application commands rather than letting the scripts download applications:

```sh
node scripts/benchmark.mjs \
  --label "VS Code" \
  --command "/Applications/Visual Studio Code.app/Contents/MacOS/Electron" \
  --workspace fixtures/workspace \
  --runs 10
```

The command must start the packaged editor and accept a workspace path as its final argument. On Linux CI, run it under a display server such as Xvfb.

## Fair-test rules

- Pin both application versions and record their download URLs.
- Disable extensions and telemetry where each product supports it.
- Use fresh per-run user-data directories and the same fixture workspace.
- Record cold and warm runs separately; a cold run requires a clean machine image or cache policy.
- Sample memory only after a fixed post-launch idle period.

## Result format

Each editor produces `results/<platform>/<editor>.json`. The workflow uploads these files and a Markdown summary as artifacts.
