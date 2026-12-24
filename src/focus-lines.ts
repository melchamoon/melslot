import { asset } from "./files.ts";
import "./styles/focus-lines.css";

// The first question appears too suddenly to wait for the download.
new Image().src = asset("assets/focus-lines.webp");
