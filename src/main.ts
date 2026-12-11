import "leaflet/dist/leaflet.css";
import "./styles.css";
import { mount } from "svelte";
import App from "./App.svelte";
import { initFromLocation } from "./notes.svelte";

initFromLocation();
mount(App, { target: document.getElementById("app")! });

addEventListener("hashchange", initFromLocation);
