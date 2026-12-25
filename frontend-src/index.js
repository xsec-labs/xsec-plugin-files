import { ProjectFilesController } from "./controller.js";

function createProjectFilesController(host) {
  const api = {
    list(directory) {
      return host.request("host.fs.list", { path: directory || "" });
    },
    read(path) {
      return host.request("host.fs.read", { path });
    },
    addPath(entry) {
      return host.request("host.workspace.composer.insert", { kind: "path", reference: entry });
    },
    addLineComment(comment) {
      return host.request("host.workspace.composer.insert", { kind: "line-comment", reference: comment });
    },
  };
  return new ProjectFilesController(api);
}

export function activate(host) {
  console.debug("project-files.activate", { apiVersion: host.apiVersion });
  const controller = createProjectFilesController(host);
  return {
    mount(root, context) {
      return controller.mount(root, context);
    },
    update(context) {
      return controller.update(context);
    },
    dispose() {
      return controller.dispose();
    },
  };
}
