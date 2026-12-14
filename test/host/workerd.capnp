using Workerd = import "/workerd/workerd.capnp";

const config :Workerd.Config = (
  services = [(name = "sdk", worker = (
    compatibilityDate = "2026-03-10",
    modules = [(name = "worker.mjs", esModule = embed "dist/worker.mjs")]
  ))]
);
