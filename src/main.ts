import "leaflet/dist/leaflet.css";
import "./styles.css";
import { mount } from "svelte";
import App from "./App.svelte";

mount(App, { target: document.getElementById("app")! });

addEventListener("hashchange", () => location.reload());
