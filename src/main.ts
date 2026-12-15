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

const viewport = visualViewport;
viewport?.addEventListener("resize", () => {
  document.documentElement.style.setProperty("--visible-height", `${viewport.height * viewport.scale}px`);
  const field = document.activeElement;
  if (field?.matches("input, textarea")) field.scrollIntoView({ block: "nearest" });
});
