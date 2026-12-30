package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestProgressFile(t *testing.T) {
	a := &App{file: filepath.Join(t.TempDir(), "new folder", "progress.json")}
	if s, err := a.Load(); s != "" || err != nil {
		t.Fatal("first start should be empty", s, err)
	}
	for _, s := range []string{`{"v":1,"n":1}`, `{"v":1,"n":2}`} {
		if err := a.Save(s); err != nil {
			t.Fatal(err)
		}
		if got, _ := a.Load(); got != s {
			t.Fatal("wrong content", got)
		}
	}
	if a.Save(`{"v":1,`) == nil {
		t.Fatal("half a file was accepted")
	}
	if got, _ := a.Load(); got != `{"v":1,"n":2}` {
		t.Fatal("a bad save changed the file", got)
	}
	os.WriteFile(a.file, []byte(`{"v":`), 0o600) // damaged on disk
	if got, _ := a.Load(); got != `{"v":1,"n":1}` {
		t.Fatal("the last good copy was not used", got)
	}
	if err := a.Save(`{"v":1,"n":3}`); err != nil {
		t.Fatal(err)
	}
	if got, _ := os.ReadFile(a.file + ".bak"); string(got) != `{"v":1,"n":1}` {
		t.Fatal("a damaged file replaced the good copy", string(got))
	}
}
