import { render } from "@solidjs/web";
import { App } from "./App";
import { pwa } from "./lib/pwa";
import "./styles.css";

pwa.attachListeners();
if (import.meta.env.PROD) {
  void pwa.registerServiceWorker();
}

render(() => <App />, document.getElementById("root")!);
