// SPDX-License-Identifier: MIT

package vault

import (
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/cuongtransc/obsidian-vaultsync/server/internal/blob"
	"github.com/cuongtransc/obsidian-vaultsync/server/internal/store"
)

func quiet() *slog.Logger { return slog.New(slog.NewTextHandler(io.Discard, nil)) }

// put writes one revision dated the given number of days ago and ages its content
// past the sweep's grace period, as if the upload had happened long before.
func put(t *testing.T, files *store.Store, blobs *blob.Store, root, path, content string, rev int64, days int) string {
	t.Helper()
	hash, size, err := blobs.Put(strings.NewReader(content), 0)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := files.Put(store.PutArgs{
		Path: path, BaseRev: rev - 1, Hash: hash, Size: size,
		Mtime: time.Now().AddDate(0, 0, -days).UnixMilli(), UpdatedBy: "test",
	}); err != nil {
		t.Fatalf("%s rev %d: %v", path, rev, err)
	}
	old := time.Now().Add(-2 * SweepGrace)
	if err := os.Chtimes(filepath.Join(root, hash[:2], hash), old, old); err != nil {
		t.Fatal(err)
	}
	return hash
}

// A file edited for months must not keep every version for ever: the sweeper
// drops history that is both old and deep, and the content only it pointed at.
func TestSweeperPrunesOldDeepHistory(t *testing.T) {
	data := t.TempDir()
	reg := NewRegistry(data)
	defer reg.Close()
	files, blobs, err := reg.Get("main")
	if err != nil {
		t.Fatal(err)
	}
	root := filepath.Join(data, "vaults", "main", "blobs")

	var hashes []string
	for i := 1; i <= 30; i++ {
		hashes = append(hashes, put(t, files, blobs, root, "note.md", strings.Repeat("x", i), int64(i), 200))
	}
	// Recent work is kept whatever its depth.
	for i := 1; i <= 30; i++ {
		put(t, files, blobs, root, "today.md", strings.Repeat("y", i), int64(i), 0)
	}

	(&Sweeper{Registry: reg, Log: quiet()}).once()

	st, err := files.Stats()
	if err != nil {
		t.Fatal(err)
	}
	// note.md keeps its current revision and the nineteen before it; today.md all thirty.
	if st.Revs != 20+30 {
		t.Fatalf("revisions after the sweep: %d, want 50", st.Revs)
	}
	if blobs.Has(hashes[0]) {
		t.Fatal("content of a dropped revision is still stored")
	}
	if !blobs.Has(hashes[29]) {
		t.Fatal("content of the current revision is gone")
	}
	if !blobs.Has(hashes[10]) {
		t.Fatal("content of a kept revision is gone")
	}
}

// Retention 0 means deletions are kept for good. Pruning history must not
// take them on the way.
func TestSweeperKeepsDeletionsOfAVaultThatKeepsThem(t *testing.T) {
	data := t.TempDir()
	reg := NewRegistry(data)
	defer reg.Close()
	files, blobs, err := reg.Get("main")
	if err != nil {
		t.Fatal(err)
	}
	root := filepath.Join(data, "vaults", "main", "blobs")
	if err := files.PutMeta("retention_days", "0"); err != nil {
		t.Fatal(err)
	}
	hash := put(t, files, blobs, root, "gone.md", "kept", 1, 400)
	if _, err := files.Delete("gone.md", 1, "test"); err != nil {
		t.Fatal(err)
	}

	(&Sweeper{Registry: reg, Log: quiet()}).once()

	st, err := files.Stats()
	if err != nil {
		t.Fatal(err)
	}
	if st.Deleted != 1 {
		t.Fatalf("deleted files after the sweep: %d, want 1", st.Deleted)
	}
	if !blobs.Has(hash) {
		t.Fatal("content of a kept deletion is gone")
	}
}
