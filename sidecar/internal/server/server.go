package server

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/xsec-labs/xsec-plugin-files/sidecar/internal/fsops"
	"github.com/xsec-labs/xsec-plugin-files/sidecar/internal/mcpsdk"
	"github.com/xsec-labs/xsec-plugins/sdk/go/hostsdk"
)

const (
	ServerName = "xsec-files-mcp"
	Version    = "2.3.2"

	// HostTimeout bounds one Host call.
	HostTimeout = 10 * time.Second

	methodRootResolve = "host.fs.root.resolve"
)

// Options configures the files MCP server.
type Options struct {
	Host           *hostsdk.Client
	StandaloneRoot string
}

// Server serves read-only project file browsing and search over stdio MCP.
type Server struct {
	host           *hostsdk.Client
	standaloneRoot string
	mcp            *mcpsdk.StdioServer
}

// New constructs the MCP server and registers all files tools.
func New(opts Options) (*Server, error) {
	if opts.Host == nil && strings.TrimSpace(opts.StandaloneRoot) == "" {
		return nil, errors.New("server: either Host RPC client or StandaloneRoot is required")
	}
	s := &Server{
		host:           opts.Host,
		standaloneRoot: strings.TrimSpace(opts.StandaloneRoot),
	}
	s.mcp = mcpsdk.NewStdioServer(&mcpsdk.Implementation{Name: ServerName, Version: Version}, &mcpsdk.ServerOptions{
		Capabilities: &mcpsdk.ServerCapabilities{
			Tools: &mcpsdk.ToolCapabilities{},
		},
	})
	for _, tool := range toolDescriptors() {
		s.mcp.AddTool(tool, s.handleCall)
	}
	return s, nil
}

// ModeName reports embedded or standalone mode.
func (s *Server) ModeName() string {
	if s.host != nil {
		return "embedded"
	}
	return "standalone"
}

// Run serves MCP requests until ctx is cancelled or EOF.
func (s *Server) Run(ctx context.Context, transport mcpsdk.Transport) error {
	return s.mcp.Run(ctx, transport)
}

func (s *Server) handleCall(ctx context.Context, req *mcpsdk.CallToolRequest) (*mcpsdk.CallToolResult, error) {
	root, err := s.resolveRoot(ctx, req)
	if err != nil {
		return toolError(err.Error()), nil
	}
	payload, err := dispatch(root, req.Params.Name, req.Params.Arguments)
	if err != nil {
		return toolError(err.Error()), nil
	}
	return toolResult(payload)
}

func (s *Server) resolveRoot(ctx context.Context, req *mcpsdk.CallToolRequest) (string, error) {
	if s.host == nil {
		return s.standaloneRoot, nil
	}
	token := hostsdk.Handle(req.Params.Meta)
	if token == "" {
		return "", errors.New("embedded files-mcp requires a Host context token")
	}
	// The Host checks here that the caller may use this tool.
	if _, err := s.host.ResolveContext(ctx, token, req.Params.Name); err != nil {
		return "", err
	}
	var binding struct {
		RootPath string `json:"rootPath"`
	}
	if err := s.host.Call(ctx, token, methodRootResolve, struct{}{}, &binding); err != nil {
		return "", err
	}
	if strings.TrimSpace(binding.RootPath) == "" {
		return "", errors.New("the Host returned no workspace folder")
	}
	return binding.RootPath, nil
}

func dispatch(root, name string, rawArgs json.RawMessage) (any, error) {
	switch name {
	case "files_list":
		var in struct {
			Path string `json:"path"`
		}
		if err := decodeStrict(rawArgs, &in); err != nil {
			return nil, err
		}
		files, err := fsops.List(root, in.Path)
		if err != nil {
			return nil, err
		}
		return map[string]any{"files": files}, nil
	case "files_read":
		var in struct {
			Path string `json:"path"`
		}
		if err := decodeStrict(rawArgs, &in); err != nil {
			return nil, err
		}
		return fsops.Read(root, in.Path)
	case "files_search":
		var in struct {
			Query      string `json:"query"`
			MaxResults int    `json:"maxResults"`
		}
		if err := decodeStrict(rawArgs, &in); err != nil {
			return nil, err
		}
		matches, err := fsops.Search(root, in.Query, in.MaxResults)
		if err != nil {
			return nil, err
		}
		return map[string]any{"matches": matches}, nil
	default:
		return nil, fmt.Errorf("unknown files tool: %s", name)
	}
}

func toolDescriptors() []*mcpsdk.Tool {
	objSchema := map[string]any{"type": "object", "additionalProperties": true}
	return []*mcpsdk.Tool{
		{Name: "files_list", Description: "List files and directories inside the bound project workspace.", InputSchema: objSchema},
		{Name: "files_read", Description: "Read a UTF-8 text file inside the bound project workspace.", InputSchema: objSchema},
		{Name: "files_search", Description: "Search UTF-8 text files inside the bound project workspace.", InputSchema: objSchema},
	}
}

func decodeStrict(raw json.RawMessage, dst any) error {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 || string(trimmed) == "null" {
		trimmed = []byte("{}")
	}
	dec := json.NewDecoder(bytes.NewReader(trimmed))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		return fmt.Errorf("参数无效: %w", err)
	}
	return nil
}

func toolResult(payload any) (*mcpsdk.CallToolResult, error) {
	raw, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}
	return &mcpsdk.CallToolResult{
		Content: []mcpsdk.Content{&mcpsdk.TextContent{Text: string(raw)}},
	}, nil
}

func toolError(msg string) *mcpsdk.CallToolResult {
	return &mcpsdk.CallToolResult{
		IsError: true,
		Content: []mcpsdk.Content{&mcpsdk.TextContent{Text: msg}},
	}
}
