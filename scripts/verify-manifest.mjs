import { access, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const pluginRoot = new URL("../", import.meta.url);
const manifest = JSON.parse(await readFile(new URL("plugin.json", pluginRoot), "utf8"));
const codexManifest = JSON.parse(await readFile(new URL(".codex-plugin/plugin.json", pluginRoot), "utf8"));
const extension = manifest.extensions?.["com.xsec.desktop"];
const expectedMethods = [
  "host.clipboard.writeText",
  "host.fs.create",
  "host.fs.list",
  "host.fs.open",
  "host.fs.openers",
  "host.fs.read",
  "host.fs.readImage",
  "host.fs.rename",
  "host.fs.search",
  "host.fs.trash",
  "host.project.list",
  "host.workspace.composer.insert",
].sort();

if (manifest.version !== "3.0.0") throw new Error("项目文件插件版本必须为 3.0.0");
if (extension.schemaVersion !== 3) throw new Error("项目文件插件必须使用 schemaVersion 3");
if (extension.contributes?.agentTools !== undefined) throw new Error("项目文件插件不得声明 agentTools");
if (codexManifest.name !== manifest.name || codexManifest.version !== manifest.version) {
  throw new Error("Codex 插件元数据必须与发布清单保持一致");
}
if (extension?.engines?.pluginApi !== "^2.7.0") throw new Error("项目文件插件需要 Plugin API ^2.7.0");
if (Object.keys(extension?.frontendApi?.methods ?? {}).sort().join("|") !== expectedMethods.join("|")) {
  throw new Error("项目文件插件 RPC 声明不完整");
}
await access(fileURLToPath(new URL(extension.entrypoints.frontend.replace(/^\.\//, ""), pluginRoot)));
