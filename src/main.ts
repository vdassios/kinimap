import "@fontsource-variable/manrope";
import "@fontsource-variable/source-code-pro";
import "maplibre-gl/dist/maplibre-gl.css";
import "./styles.css";
import { mount } from "svelte";
import App from "./App.svelte";
import { initFromLocation } from "./notes.svelte";

document.title = "Kinimap - Collaborative Open Maps";
initFromLocation();
mount(App, { target: document.getElementById("app")! });

addEventListener("hashchange", initFromLocation);
