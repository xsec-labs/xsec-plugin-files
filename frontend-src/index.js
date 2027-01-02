import { createApi } from "./api.js";
import { ProjectFilesController } from "./controller.js";

export function activate(host) {
  console.debug("project-files.activate", { apiVersion: host.apiVersion });
  const controller = new ProjectFilesController(createApi(host), {
    load: () => host.getState?.(),
    save: (value) => host.setState?.(value),
  });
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
