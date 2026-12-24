// SPDX-License-Identifier: MIT

package vault

import (
	"context"
	"log/slog"
	"strconv"
	"time"

	"github.com/cuongtransc/obsidian-vaultsync/server/internal/store"
)

// Sweeper is the only thing on this server that deletes without being asked.
//
// It erases deletions that have outlived their retention: "deleted" has to mean
// gone eventually, or the word is a lie and a vault becomes a place where
// nothing can ever be taken back out.
//
// It also drops history of files that still exist once a revision is both
// older than thirty days and deeper than twenty, the same policy as the gc
// command. Every edit stores the whole file, so a vault whose history is never
// collected only grows. The current revision of a file is never touched.
//
// Last, it removes content nothing points at any more, which is also what an
// upload that ended in a conflict leaves behind.
type Sweeper struct {
	Registry *Registry
	Interval time.Duration
	Log      *slog.Logger
}

const defaultRetentionDays = 30

// SweepGrace is how long unreferenced content is left alone by sweeps that do not
// have to erase at once. An upload stores its content before committing the row
// that points at it; an hour is far longer than that gap ever is.
const SweepGrace = time.Hour

func (s *Sweeper) Run(ctx context.Context) {
	interval := s.Interval
	if interval <= 0 {
		interval = 6 * time.Hour
	}
	// A pass at start, so a server that is restarted often still keeps its promise.
	s.once()
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			s.once()
		}
	}
}

func (s *Sweeper) once() {
	names, err := s.Registry.List()
	if err != nil {
		s.Log.Error("sweeper: listing vaults", "err", err)
		return
	}
	for _, name := range names {
		files, blobs, err := s.Registry.Get(name)
		if err != nil {
			s.Log.Error("sweeper: opening vault", "vault", name, "err", err)
			continue
		}
		// Zero days: this vault keeps its deletions. ForgetDeleted does nothing then.
		days := retention(files)
		forgotten, err := files.ForgetDeleted(days)
		if err != nil {
			s.Log.Error("sweeper: forgetting deletions", "vault", name, "err", err)
			continue
		}
		policy := store.DefaultGCPolicy()
		pruned, err := files.PruneHistory(policy.KeepDays, policy.KeepRevisions)
		if err != nil {
			s.Log.Error("sweeper: pruning history", "vault", name, "err", err)
			continue
		}
		swept, err := blobs.Sweep(files.LiveHashes, SweepGrace, false)
		if err != nil {
			s.Log.Error("sweeper: removing content", "vault", name, "err", err)
			continue
		}
		if forgotten == 0 && pruned == 0 && swept.Removed == 0 {
			continue
		}
		s.Log.Info("swept",
			"vault", name, "retention_days", days, "deletions", forgotten,
			"revisions", pruned, "content_files", swept.Removed, "bytes", swept.Bytes)
	}
}

func retention(files *store.Store) int {
	value, err := files.GetMeta("retention_days")
	if err != nil {
		return defaultRetentionDays
	}
	n, err := strconv.Atoi(value)
	if err != nil || n < 0 {
		return defaultRetentionDays
	}
	return n
}
