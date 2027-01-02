// 页面用到的宿主方法。名字和权限要与 plugin.json 的 frontendApi.methods 一致。
export function createApi(host) {
  const request = (method, params) => host.request(method, params);
  return {
    projects: () => request("host.project.list", {}),
    list: (directory) => request("host.fs.list", { path: directory }),
    read: (path) => request("host.fs.read", { path }),
    readImage: (path) => request("host.fs.readImage", { path }),
    search: (query) => request("host.fs.search", { query }),
    create: (path, isDirectory) => request("host.fs.create", { path, isDirectory }),
    rename: (path, newName) => request("host.fs.rename", { path, newName }),
    trash: (path) => request("host.fs.trash", { path }),
    openers: () => request("host.fs.openers", {}),
    open: (path, opener) => request("host.fs.open", { path, with: opener }),
    copy: (text) => request("host.clipboard.writeText", { text }),
    addPath: (entry) => request("host.workspace.composer.insert", { kind: "path", reference: entry }),
    addLineComment: (comment) => request("host.workspace.composer.insert", { kind: "line-comment", reference: comment }),
  };
}
