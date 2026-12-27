import { createRoot } from "react-dom/client";
import { AppProvider } from "./context";

import App from "./App";
import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/manrope/index.css";
import "../../cozzon-theme/theme.css";
import "../../cozzon-theme/browser";
import "./styles.css";
createRoot(document.getElementById("root")!).render(<AppProvider><App/></AppProvider>);

