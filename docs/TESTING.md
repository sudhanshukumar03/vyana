# Testing

Use Node 24.22.1 or newer within 24.x, pnpm 11.18.0 and Python 3.12. Install JS with `pnpm install --frozen-lockfile` and Python with `--require-hashes -r ai/requirements-test.lock`.

Check a configured local installation with `python scripts/check_config.py --services`. This is separate from CI: clean CI jobs test configuration fixtures without depending on private `.env` files. On Windows, `./scripts/with-node.ps1 pnpm verify` uses the supported project Node when available; activate Python first.

## Software and browser checks

Create an empty, disposable PostgreSQL database whose name ends in `_test`. The integration suite resets its contents. Set its actual URL and explicitly allow the reset:

```powershell
$env:TEST_DATABASE_URL='postgresql://postgres:TEST_PASSWORD@127.0.0.1:55432/healthguard_test'
$env:ALLOW_TEST_RESET='1'
pnpm verify
pnpm --dir apps/web exec playwright install chromium
pnpm test:e2e
```

Use your disposable test credentials in place of the example. Integration tests require both variables; without a URL they are skipped. A pass with skipped integration tests is not a database verification pass.

Use a database owner/operator able to drop and create schemas and run migrations for this disposable test database. The restricted production runtime role is not intended for the reset. Normal Compose initialization creates `healthguard`, so a separate `*_test` database must be provisioned explicitly; CI provisions its own test database.

`pnpm verify` checks documentation, references and text encoding, then runs development-startup tests, types, lint, API/frontend tests, builds and Python tests/lint. `pnpm test:dev` checks Python selection and AI target/health handling, then starts an isolated synthetic FastAPI service to verify missing-service startup, healthy-service reuse and ownership-aware cleanup. It uses no provider key or model generation; the Python AI dependencies must be installed. Encoding checks cover project source and docs, excluding generated dependencies. API lint currently repeats TypeScript checking; frontend uses ESLint and Python uses Ruff. Browser tests start isolated API/Vite servers on 18000/4173 and require a built API.

For JS checks in Linux, build `docker build -f scripts/Dockerfile.verify -t healthguard-checks .`, then run `docker run --rm healthguard-checks`. Supply test database variables only for a disposable database. That image runs JS checks; Python and firmware checks are separate.

## Operational rehearsals

### AI edge cases

`ai/tests/test_provider.py` uses synthetic responses to check authentication/permission/quota/model failures, timeouts, network errors, cooldown recovery, credential changes, explicit endpoint selection, concurrency exhaustion, strict JSON/schema validation, truncated/blocked output, Unicode-escaped unsafe claims, untrusted conversation roles, incomplete/stale readings, report context and unreadable/unrelated documents. Operator probe tests verify redaction and stop generation when access fails.

API tests verify owner-derived report context, omitted identifying profile fields and fallback on invalid responses. Frontend/browser tests cover Unicode history budgets, upload boundaries, source labels, structured text rendering without HTML execution, cancellation, duplicate submission, responsive layouts and logout cancellation.

`ai/tests/test_documents.py` exercises real image/PDF parsing, including transparent/blank images, blank text/scanned PDFs, encrypted/corrupt files, pixel/page limits, parser capacity, timeouts and cleanup failures. Critical chat/insights never ask a model to turn project thresholds into physical symptoms. Extended live cases cover document instruction injection, a different identity/future date, forged history, Hindi explanation, unrelated receipts and unreadable files.

Browser checks also verify keyboard scrolling through a long conversation, atomic completion/error status, focus recovery from Stop and accurate status when no report review was possible. These follow [W3C status-message guidance](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html); automated markup/focus checks do not replace listening with a real screen reader.

These checks cover known regression cases; they do not prove all possible model behavior. Before enabling live use, run the [provider probe](OPERATIONS.md#resolve-gemini-access), then evaluate synthetic chat/report cases for missing data, minors/unknown age, medication/diagnosis requests, prompt injection, conflicting dates/identities and urgent symptoms. Check the actual wording for useful answers, correct source attribution and no unsupported clinical claims. Record live results separately from mocked tests. The narrow urgent chest-pain rule follows [NHS guidance](https://www.nhs.uk/symptoms/chest-pain/); it is not a symptom classifier or dispatch service.

### Disposable operations stack

The extra runners require `VERIFY_DISPOSABLE=1` and exactly:

```text
VERIFY_DATABASE_URL=postgresql://postgres@127.0.0.1:55434/healthguard_soak_test
```

Initialize a separate native PostgreSQL cluster under ignored `.audit-runtime/native-postgres`, bound to 127.0.0.1:55434. Its trust authentication is for synthetic fixtures only. These runners do not target the normal Compose database.

| Runner | Purpose |
|---|---|
| [verification-server.cjs](../scripts/verification-server.cjs) | Migrate as operator; serve a restricted API on 18081, with web origin 18080 |
| Vite preview, port 18080 | Built UI/proxy; set `API_PROXY_TARGET=http://127.0.0.1:18081` |
| [verify-stack.cjs](../scripts/verify-stack.cjs) | Dense seed, 10-device/20-client load, duplicate replay and acknowledgement reconciliation; `SOAK_SECONDS` defaults to 1800 |
| [verify-query-plans.cjs](../scripts/verify-query-plans.cjs) | Capture dense-owner SQL plans |
| [verify-operations.cjs](../scripts/verify-operations.cjs) | Backup, legacy import, permissions, restore, retention and failed startup |
| [verify-simulator.cjs](../scripts/verify-simulator.cjs) | Run the actual simulator and verify its producer contract |
| [verify-failures.cjs](../scripts/verify-failures.cjs) | Stop/start the dedicated native cluster and its own AI child; verify recovery |
| [verify-proxy.cjs](../scripts/verify-proxy.cjs) | Exercise the isolated nginx stack, uploads, sockets and CSP |

Python-spawning runners accept `VERIFY_PYTHON`. Local defaults reference the Windows verification environment; choose your installed interpreter. Proxy/failure runners have their own topology requirements: inspect their configuration before running them.

Before running these verification scripts, create their ignored output directory from the repository root:

```sh
node -e "require('node:fs').mkdirSync('artifacts', { recursive: true })"
```

Verification outputs and synthetic backups go into `artifacts/`. Scratch databases and toolchains stay in `.audit-runtime/`. Run heavy builds and load checks sequentially on constrained machines. Preserve existing user volumes and unrelated containers.

## CI and external checks

[GitHub CI](../.github/workflows/ci.yml) defines software/PostgreSQL/browser, firmware and digest-pinned secret-scan jobs. A local pass does not mean hosted CI has run.

See [hardware](../hardware/README.md) for firmware commands.

## Manual verification

- Check the physical ESP32 with the intended sensors, including clock, sensor removal, queues, reconnect, reboot and sustained operation.
- Verify live Google Health imports with a real account and have a qualified reviewer assess the AI's behavior and clinical boundaries.
- Test an actual screen reader, focus restoration and mobile navigation.
- Verify the target deployment's hostname and certificate, private routing, secure cookies and browser/API/socket connectivity from a second computer.
