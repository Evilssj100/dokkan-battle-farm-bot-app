package main

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"sync"
)

// App is what the page may call: read and write one progress file, nothing else.
type App struct {
	ctx  context.Context
	file string
	mu   sync.Mutex
}

// Load returns the saved progress, or "" when there is none yet. If the file is damaged, the last good copy is used.
func (a *App) Load() (string, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	var last error
	for _, f := range []string{a.file, a.file + ".bak"} {
		b, err := os.ReadFile(f)
		if err == nil && json.Valid(b) {
			return string(b), nil
		}
		if err != nil && !errors.Is(err, os.ErrNotExist) {
			last = err
		}
	}
	return "", last
}

// Save writes a new file first and then swaps it in, so a crash or power cut cannot leave half a file.
func (a *App) Save(progress string) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	if len(progress) > 8<<20 || !json.Valid([]byte(progress)) {
		return errors.New("not a progress file")
	}
	if err := os.MkdirAll(filepath.Dir(a.file), 0o700); err != nil {
		return err
	}
	tmp := a.file + ".tmp"
	f, err := os.OpenFile(tmp, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o600)
	if err != nil {
		return err
	}
	_, err = f.WriteString(progress)
	if err == nil {
		err = f.Sync()
	}
	if e := f.Close(); err == nil {
		err = e
	}
	if err != nil {
		return err
	}
	if old, e := os.ReadFile(a.file); e == nil && json.Valid(old) {
		_ = os.WriteFile(a.file+".bak", old, 0o600)
	}
	return os.Rename(tmp, a.file)
}
