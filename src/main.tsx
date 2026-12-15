import "@fontsource/chakra-petch/latin-400.css";
import "@fontsource/chakra-petch/latin-600.css";
import "@fontsource/chakra-petch/latin-700.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-600.css";
import "@fontsource/jetbrains-mono/latin-700.css";

import "./styles/tokens.css";
import "./styles/app.css";

import { render } from "preact";
import { App } from "./ui/App";

const root = document.getElementById("app");
if (root) {
  render(<App />, root);
}
