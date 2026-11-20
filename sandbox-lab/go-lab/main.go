// Experimental slice, not KGX production API implementation.
package main

import (
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/csv"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	_ "modernc.org/sqlite"
	"net"
	"net/http"
	"os"
	"regexp"
	"runtime"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

var db *sql.DB
var cache sync.Map
var architecture string

func uid() string {
	b := make([]byte, 16)
	if _, e := rand.Read(b); e != nil {
		panic(e)
	}
	b[6] = (b[6] & 15) | 64
	b[8] = (b[8] & 63) | 128
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[:4], b[4:6], b[6:8], b[8:10], b[10:])
}
func query(q string, args ...any) ([]map[string]any, error) {
	var rows *sql.Rows
	var err error
	if architecture == "R1" {
		v, ok := cache.Load(q)
		if !ok {
			s, e := db.Prepare(q)
			if e != nil {
				return nil, e
			}
			v, _ = cache.LoadOrStore(q, s)
			if v != s {
				s.Close()
			}
		}
		rows, err = v.(*sql.Stmt).Query(args...)
	} else {
		rows, err = db.Query(q, args...)
	}
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	cols, _ := rows.Columns()
	out := []map[string]any{}
	for rows.Next() {
		values := make([]any, len(cols))
		p := make([]any, len(cols))
		for i := range values {
			p[i] = &values[i]
		}
		if e := rows.Scan(p...); e != nil {
			return nil, e
		}
		m := map[string]any{}
		for i, k := range cols {
			if b, ok := values[i].([]byte); ok {
				m[k] = string(b)
			} else {
				m[k] = values[i]
			}
		}
		out = append(out, m)
	}
	return out, rows.Err()
}
func one(q string, args ...any) map[string]any {
	r, e := query(q, args...)
	if e != nil {
		panic(e)
	}
	if len(r) == 0 {
		return nil
	}
	return r[0]
}
func send(w http.ResponseWriter, s int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(s)
	json.NewEncoder(w).Encode(v)
}
func fail(w http.ResponseWriter, s int, c string) {
	send(w, s, map[string]any{"error": map[string]string{"code": c}})
}

var phone = regexp.MustCompile(`^0[35789][0-9]{8}$`)
var idemPattern = regexp.MustCompile(`(?i)^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)

func lead(w http.ResponseWriter, r *http.Request, inject bool) {
	data, e := io.ReadAll(io.LimitReader(r.Body, 8194))
	if e != nil || len(data) > 8192 {
		fail(w, 413, "PAYLOAD_TOO_LARGE")
		return
	}
	if !utf8.Valid(data) || !json.Valid(data) {
		fail(w, 400, "MALFORMED_JSON")
		return
	}
	var in map[string]json.RawMessage
	if json.Unmarshal(data, &in) != nil {
		fail(w, 422, "VALIDATION_FAILED")
		return
	}
	var name, p string
	json.Unmarshal(in["name"], &name)
	json.Unmarshal(in["phone"], &p)
	if strings.TrimSpace(name) == "" || len([]rune(name)) > 120 || !phone.MatchString(p) || len(in) != 2 {
		fail(w, 422, "VALIDATION_FAILED")
		return
	}
	key := r.Header.Get("Idempotency-Key")
	if !idemPattern.MatchString(key) {
		fail(w, 422, "VALIDATION_FAILED")
		return
	}
	// Match TS JSON insertion order for this intentionally narrow two-field fixture.
	canonical := fmt.Sprintf(`{"name":%s,"phone":%s}`, jsonString(strings.TrimSpace(name)), jsonString(p))
	h := sha256.Sum256([]byte(canonical))
	fp := hex.EncodeToString(h[:])
	prior := one("SELECT public_receipt_code,request_fingerprint FROM leads WHERE idempotency_key=?", key)
	if prior != nil {
		if prior["request_fingerprint"] == fp {
			send(w, 201, map[string]any{"receiptCode": prior["public_receipt_code"]})
		} else {
			fail(w, 409, "IDEMPOTENCY_PAYLOAD_CONFLICT")
		}
		return
	}
	id := uid()
	now := time.Now().UnixMilli()
	tx, e := db.Begin()
	if e != nil {
		fail(w, 503, "DATABASE_WRITE_FAILED")
		return
	}
	defer tx.Rollback()
	_, e = tx.Exec("INSERT INTO leads (id,public_receipt_code,idempotency_key,request_fingerprint,name,phone_normalized,status,revision,created_at) VALUES (?,?,?,?,?,?,'NEW',0,?)", id, id, key, fp, strings.TrimSpace(name), "+84"+p[1:], now)
	if e == nil {
		_, e = tx.Exec("INSERT INTO background_jobs (id,job_type,aggregate_id,dedupe_key,payload_document,state,attempts,next_attempt_at,created_at) VALUES (?,'CONTACT_EMAIL',?,?,'{}','PENDING',0,?,?)", uid(), id, "contact-email:"+id, now, now)
	}
	if e == nil && inject {
		_, e = tx.Exec("INSERT INTO transaction_assertions VALUES (?,?,0)", uid(), "failure-injection")
	}
	if e == nil {
		e = tx.Commit()
	}
	if e != nil {
		tx.Rollback()
		prior = one("SELECT public_receipt_code,request_fingerprint FROM leads WHERE idempotency_key=?", key)
		if prior != nil {
			if prior["request_fingerprint"] == fp {
				send(w, 201, map[string]any{"receiptCode": prior["public_receipt_code"]})
			} else {
				fail(w, 409, "IDEMPOTENCY_PAYLOAD_CONFLICT")
			}
			return
		}
		fail(w, 503, "DATABASE_WRITE_FAILED")
		return
	}
	send(w, 201, map[string]string{"receiptCode": id})
}

// Canonical JSON string encoding for the slice's two string fields; no HTML or U+2028 escaping.
func jsonString(s string) string {
	var b strings.Builder
	b.WriteByte('"')
	for _, r := range s {
		switch r {
		case '"':
			b.WriteString(`\"`)
		case '\\':
			b.WriteString(`\\`)
		case '\b':
			b.WriteString(`\b`)
		case '\f':
			b.WriteString(`\f`)
		case '\n':
			b.WriteString(`\n`)
		case '\r':
			b.WriteString(`\r`)
		case '\t':
			b.WriteString(`\t`)
		default:
			if r < 0x20 {
				fmt.Fprintf(&b, `\u%04x`, r)
			} else {
				b.WriteRune(r)
			}
		}
	}
	b.WriteByte('"')
	return b.String()
}
func handler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
	defer func() {
		if recover() != nil {
			fail(w, 500, "INTERNAL_ERROR")
		}
	}()
	path := r.URL.Path
	if strings.HasPrefix(path, "/lab/") {
		if r.Header.Get("X-Lab-Key") != os.Getenv("KGX_LAB_KEY") {
			fail(w, 401, "AUTH_REQUIRED")
			return
		}
		if (path == "/lab/jobs/claim" || path == "/lab/jobs/complete" || path == "/lab/import" || path == "/lab/image" || path == "/lab/fail-lead") && r.Method != "POST" {
			w.Header().Set("Allow", "POST")
			fail(w, 405, "METHOD_NOT_ALLOWED")
			return
		}
		if r.Method != "GET" && r.Header.Get("Origin") != "http://"+r.Host {
			fail(w, 403, "ORIGIN_FORBIDDEN")
			return
		}
	}
	switch {
	case path == "/health":
		send(w, 200, map[string]string{"status": "ok", "architecture": architecture, "scope": "experimental-slice"})
	case path == "/api/v1/public/projects" && r.Method == "GET":
		q := "SELECT id,slug,title FROM projects WHERE status='PUBLISHED' ORDER BY published_at DESC,id DESC LIMIT 20"
		var args []any
		if c := r.URL.Query().Get("category"); c != "" {
			q = "SELECT id,slug,title FROM projects WHERE status='PUBLISHED' AND category_id=? ORDER BY published_at DESC,id DESC LIMIT 20"
			args = []any{c}
		}
		rows, e := query(q, args...)
		if e != nil {
			panic(e)
		}
		send(w, 200, map[string]any{"items": rows})
	case strings.HasPrefix(path, "/api/v1/public/projects/") && r.Method == "GET":
		row := one("SELECT id,slug,title,body_document FROM projects WHERE slug=? AND status='PUBLISHED'", strings.TrimPrefix(path, "/api/v1/public/projects/"))
		if row == nil {
			fail(w, 404, "NOT_FOUND")
		} else {
			send(w, 200, row)
		}
	case path == "/api/v1/public/leads" && r.Method == "POST":
		lead(w, r, false)
	case path == "/lab/fail-lead" && r.Method == "POST":
		lead(w, r, true)
	case path == "/lab/counts":
		send(w, 200, map[string]any{"leads": one("SELECT count(*) n FROM leads")["n"], "jobs": one("SELECT count(*) n FROM background_jobs WHERE job_type='CONTACT_EMAIL'")["n"], "imports": one("SELECT count(*) n FROM projects WHERE project_code LIKE 'IMPORT-%'")["n"]})
	case path == "/lab/version":
		send(w, 200, one("SELECT sqlite_version() AS sqliteVersion"))
	case path == "/lab/image":
		fail(w, 501, "IMAGE_ADAPTER_NOT_AVAILABLE")
	case path == "/lab/jobs/claim":
		now := time.Now().UnixMilli()
		_, err := db.Exec("UPDATE background_jobs SET state='FAILED',completed_at=?,lease_token=NULL,lease_until=NULL WHERE attempts>=5 AND ((state IN ('PENDING','RETRY_WAIT') AND next_attempt_at<=?) OR (state='RUNNING' AND lease_until<=?))", now, now, now)
		if err != nil {
			panic(err)
		}
		due := "attempts<5 AND ((state IN ('PENDING','RETRY_WAIT') AND next_attempt_at<=?) OR (state='RUNNING' AND lease_until<=?))"
		row := one("UPDATE background_jobs SET state='RUNNING',lease_token=?,lease_until=?,attempts=attempts+1 WHERE id=(SELECT id FROM background_jobs WHERE "+due+" ORDER BY created_at,id LIMIT 1) AND "+due+" RETURNING id,lease_token", uid(), now+60000, now, now, now, now)
		if row == nil {
			row = map[string]any{}
		}
		send(w, 200, row)
	case path == "/lab/jobs/complete":
		var in struct {
			ID    string `json:"id"`
			Token string `json:"lease_token"`
		}
		if json.NewDecoder(r.Body).Decode(&in) != nil {
			fail(w, 400, "MALFORMED_JSON")
			return
		}
		now := time.Now().UnixMilli()
		row := one("UPDATE background_jobs SET state='SUCCEEDED',completed_at=? WHERE id=? AND state='RUNNING' AND lease_token=? AND lease_until>? RETURNING id", now, in.ID, in.Token, now)
		if row == nil {
			fail(w, 409, "LEASE_LOST")
		} else {
			send(w, 200, row)
		}
	case path == "/lab/import" && r.Method == "POST":
		importRows(w, r)
	default:
		fail(w, 404, "NOT_FOUND")
	}
}
func importRows(w http.ResponseWriter, r *http.Request) {
	data, _ := io.ReadAll(io.LimitReader(r.Body, 5*1024*1024+1))
	if len(data) > 5*1024*1024 {
		fail(w, 413, "PAYLOAD_TOO_LARGE")
		return
	}
	if !utf8.Valid(data) {
		fail(w, 400, "MALFORMED_JSON")
		return
	}
	reader := csv.NewReader(strings.NewReader(strings.TrimPrefix(string(data), "\uFEFF")))
	reader.FieldsPerRecord = 3
	reader.ReuseRecord = false
	records, parseErr := reader.ReadAll()
	if parseErr != nil || len(records) < 2 || strings.Join(records[0], ",") != "project_code,slug,title" {
		fail(w, 422, "CSV_SCHEMA_INVALID")
		return
	}
	rows := records[1:]
	if len(rows) > 500 {
		fail(w, 413, "CSV_ROW_LIMIT")
		return
	}
	codes := map[string]bool{}
	slugs := map[string]bool{}
	codeRx := regexp.MustCompile(`^IMPORT-[a-z0-9-]+$`)
	slugRx := regexp.MustCompile(`^[a-z0-9-]+$`)
	for _, v := range rows {
		if len(v) != 3 || !codeRx.MatchString(v[0]) || !slugRx.MatchString(v[1]) || v[2] == "" || len([]rune(v[2])) > 250 || codes[v[0]] || slugs[v[1]] {
			fail(w, 422, "CSV_SCHEMA_INVALID")
			return
		}
		codes[v[0]] = true
		slugs[v[1]] = true
	}
	for _, v := range rows {
		if one("SELECT id FROM projects WHERE project_code=? OR slug=?", v[0], v[1]) != nil {
			fail(w, 409, "IMPORT_ROW_CONFLICT")
			return
		}
	}
	for _, v := range rows {
		tx, e := db.Begin()
		if e != nil {
			panic(e)
		}
		now := time.Now().UnixMilli()
		_, e = tx.Exec(`INSERT INTO projects (id,project_code,slug,title,summary,body_document,status,revision,created_at,updated_at) VALUES (?,?,?,?,'','{"schemaVersion":1,"blocks":[]}','DRAFT',0,?,?)`, uid(), v[0], v[1], v[2], now, now)
		if e != nil {
			tx.Rollback()
			if one("SELECT id FROM projects WHERE project_code=? OR slug=?", v[0], v[1]) != nil {
				fail(w, 409, "IMPORT_ROW_CONFLICT")
			} else {
				fail(w, 503, "DATABASE_WRITE_FAILED")
			}
			return
		}
		if tx.Commit() != nil {
			fail(w, 503, "DATABASE_WRITE_FAILED")
			return
		}
	}
	send(w, 201, map[string]int{"created": len(rows)})
}
func main() {
	architecture = os.Getenv("KGX_LAB_ARCH")
	if os.Getenv("KGX_LAB_KEY") == "" {
		panic("Launch only via run.mjs")
	}
	var e error
	db, e = sql.Open("sqlite", os.Getenv("KGX_LAB_DB"))
	if e != nil {
		panic(e)
	}
	db.SetMaxOpenConns(1)
	for _, q := range []string{"PRAGMA foreign_keys=ON", "PRAGMA journal_mode=WAL", "PRAGMA synchronous=FULL", "PRAGMA busy_timeout=5000"} {
		if _, e = db.Exec(q); e != nil {
			panic(e)
		}
	}
	listener, e := net.Listen("tcp", "127.0.0.1:0")
	if e != nil {
		panic(e)
	}
	fmt.Printf("{\"ready\":true,\"url\":\"http://%s\",\"runtime\":\"%s\"}\n", listener.Addr().String(), runtime.Version())
	http.Serve(listener, http.HandlerFunc(handler))
}
