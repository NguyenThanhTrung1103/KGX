# OWASP guardrails ? ak-test retest

Ng?y b?o c?o: 2026-11-15 (Asia/Bangkok). Run ID UTC: 2026-11-14T17-16-13-836Z.

K?t lu?n: c?c ki?m tra trong slice lab ??t; **security gate ??y ?? CH?A ??T / INCOMPLETE**, kh?ng ch?ng nh?n ASVS Level 2. Kh?ng s?a production ho?c thay ??i c? ch? nghi?p v?.

L?nh: `node --check run.mjs` v? `node --no-warnings run.mjs --adversarial --seconds=3` t?i `sandbox-lab/`. Exit code 0. Windows local; Workers ch?y Miniflare/D1 local, kh?ng ph?i deployed Cloudflare.

| Stack | Slice | Security checks | Negative m?i |
|---|---|---|---|
| A-node | MEASURED_SLICE_PASS | 12/12 | 2/2 |
| B-workers-local | MEASURED_SLICE_PASS | 12/12 | 2/2 |
| C-bun | MEASURED_SLICE_PASS | 12/12 | 2/2 |
| D-go | MEASURED_SLICE_PASS | 12/12 | 2/2 |

T?ng security checks: 48 PASS, 0 FAIL. Adversarial 192 cells: `{"PASS":112,"NOT_IMPLEMENTED":58,"NOT_TESTED":21,"ENVIRONMENT_BLOCKED":1}`. NOT_IMPLEMENTED/NOT_TESTED kh?ng ???c t?nh PASS.

Hai negative tests b? sung trong `sandbox-lab/run.mjs`: capability gi? tr? 401; payload c? `totalAmount` t? khai tr? 422 v? s? lead/email job kh?ng ??i. ??y l? t? ch?i tr??ng ch?a h? tr? trong lab, kh?ng ch?ng minh EstimateProof ?? tri?n khai. Kh?ng s?a application code ?? l?m xanh test.

| Checklist | B?ng ch?ng hi?n c? | Gap b?t bu?c |
|---|---|---|
| 1 Injection | SQL injection filter b? v? hi?u h?a | HTML rendering/structured-block pipeline ??y ?? ch?a ki?m ch?ng |
| 2 Access control | DRAFT public 404, guest/forged lab token 401 | Session production, unpublished Media/objects ch?a tri?n khai |
| 3 Authentication/CSRF | Cross-origin lab write b? ch?n | Password/session cookie/hash-token/X-CSRF production ch?a tri?n khai; hashing deployed ch?a ki?m ch?ng |
| 4 Upload/SSRF | Local image slice ch? h? tr? m?t ph?n | Magic bytes/metadata/SSRF/DNS-rebinding end-to-end ch?a ??; Workers/Go resize ch?a tri?n khai |
| 5 Validation/integrity | JSON invalid, extra amount b? t? ch?i v? kh?ng ghi d? li?u | Full contracts v? HMAC/expiry EstimateProof ch?a tri?n khai |
| 6 Anti-abuse | CSV 501 d?ng b? ch?n | Rate limiter production ch?a tri?n khai; full CSV template c?n thi?u |
| 7 Secrets/privacy | Safe errors v? m?t s? synthetic log canaries | Worker log capture ch?a c?; full secret/client-bundle/privacy audit ch?a th?c hi?n |

?? r? ?? 7 nh?m; kh?ng nh?m n?o ???c tuy?n b? ho?n ch?nh ch? t? slice. Ma tr?n to?n b? ASVS 5.0.0 L1/L2 ch?a ???c x?y d?ng/ki?m ch?ng. Audit dependency trong raw report l? receipt c? s?n, kh?ng ph?i scan m?i h?m nay.

Ngu?n test v? application ???c fingerprint tr??c ch?y trong manifest; ??i chi?u SHA-256 sau ch?y: t?t c? tr?ng kh?p. Kh?ng ?o statement/branch coverage, kh?ng tuy?n b? coverage ASVS. Runner stop c?c child/Miniflare n? t?o; d? li?u fixture v? receipts ???c gi? ?? t?i ki?m tra.

Raw evidence: [REPORT.md](../../sandbox-lab/results/2026-11-14T17-16-13-836Z/REPORT.md), [results.json](../../sandbox-lab/results/2026-11-14T17-16-13-836Z/results.json), [manifest.json](../../sandbox-lab/results/2026-11-14T17-16-13-836Z/manifest.json).

Baseline: [TDD v1.1](../TDD.md). Report c? ???c gi? nguy?n; k?t qu? n?y kh?ng t? ch?n production stack.
