using Workerd = import "/workerd/workerd.capnp";

const config :Workerd.Config = (
  sockets = [(name = "http", address = "127.0.0.1:0", http = (), service = "sdk")],
  services = [
    (name = "sdk", worker = (
      compatibilityDate = "2026-03-10",
      compatibilityFlags = ["enable_request_signal"],
      modules = [(name = "worker.mjs", esModule = embed "dist/worker.mjs")],
      bindings = [(name = "keys", service = "jwks")]
    )),
    (name = "jwks", external = (http = ()))
  ]
);
