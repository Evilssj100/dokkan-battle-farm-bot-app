// Think like Capablanca as a Windows program: the web app from the parent folder, embedded, in its own window.
// Build it with ./build.sh (see README.md).
package main

import (
	"context"
	"embed"
	"log"
	"os"
	"path/filepath"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/windows"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

//go:embed all:site
var site embed.FS

const name = "Think like Capablanca"

func main() {
	roaming, err := os.UserConfigDir() // %APPDATA%
	if err != nil {
		roaming = "."
	}
	local, err := os.UserCacheDir() // %LOCALAPPDATA%
	if err != nil {
		local = roaming
	}
	app := &App{file: filepath.Join(roaming, name, "progress.json")}
	err = wails.Run(&options.App{
		Title: name, Width: 1180, Height: 720, MinWidth: 380, MinHeight: 560, WindowStartState: options.Maximised,
		BackgroundColour: options.NewRGB(20, 9, 13),
		AssetServer:      &assetserver.Options{Assets: site},
		OnStartup:        func(ctx context.Context) { app.ctx = ctx },
		Bind:             []interface{}{app},
		SingleInstanceLock: &options.SingleInstanceLock{UniqueId: "think-like-capablanca-5d1c", OnSecondInstanceLaunch: func(options.SecondInstanceData) {
			runtime.WindowUnminimise(app.ctx)
			runtime.Show(app.ctx)
		}},
		// a fixed place for the window's own data, so moving or renaming the .exe loses nothing
		Windows: &windows.Options{Theme: windows.Dark, WebviewUserDataPath: filepath.Join(local, name)},
	})
	if err != nil {
		log.Fatal(err)
	}
}
