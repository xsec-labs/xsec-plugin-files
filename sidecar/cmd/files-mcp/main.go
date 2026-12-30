// Command files-mcp is the decoupled read-only workspace file browser MCP sidecar for com.xsec.workspace.files.
package main

import (
	"context"
	"fmt"
	"os"

	"github.com/xsec-labs/xsec-plugin-files/sidecar/internal/mcpsdk"
	"github.com/xsec-labs/xsec-plugin-files/sidecar/internal/server"
	"github.com/xsec-labs/xsec-plugins/sdk/go/hostsdk"
)

const standaloneRootEnv = "FILES_ROOT"

func main() {
	if err := run(); err != nil {
		fmt.Fprintf(os.Stderr, "Error: %v\n", err)
		os.Exit(1)
	}
}

func run() error {
	var hostClient *hostsdk.Client
	if endpoint, ok := hostsdk.EndpointFromEnv(); ok && endpoint != "" {
		var err error
		hostClient, err = hostsdk.New(endpoint, server.HostTimeout)
		if err != nil {
			return err
		}
	}
	srv, err := server.New(server.Options{
		Host:           hostClient,
		StandaloneRoot: os.Getenv(standaloneRootEnv),
	})
	if err != nil {
		return err
	}
	fmt.Fprintf(os.Stderr, "files_mcp.started mode=%s\n", srv.ModeName())
	return srv.Run(context.Background(), &mcpsdk.StdioTransport{})
}
