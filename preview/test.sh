#!/usr/bin/env bash
# Runs examples/conflicted.ipynb in JupyterLab with Playwright, on the
# xeus-r kernel (ui-tests/preview). With no arguments, all but the
# screenshots: those are `pixi run media`.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../ui-tests"
jlpm install
# PLAYWRIGHT_WITH_DEPS=1 also installs the browser's system libraries, as CI
# needs on Linux.
if [[ -n "${PLAYWRIGHT_WITH_DEPS:-}" ]]; then
    jlpm playwright install chromium --only-shell --with-deps
else
    jlpm playwright install chromium --only-shell
fi
if [[ $# -eq 0 ]]; then
    set -- --grep-invert @media
fi
jlpm playwright test --config playwright.preview.config.js "$@"
