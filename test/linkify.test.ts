import { describe, expect, it } from "vitest";
import { linkify } from "../src/linkify";

describe("linkify", () => {
  it("leaves text without links as one plain run", () => {
    expect(linkify("Owner said call back Monday")).toEqual([{ text: "Owner said call back Monday" }]);
  });

  it("links URLs and keeps trailing punctuation and brackets as text", () => {
    expect(linkify("Listing (https://example.com/a?b=1). See www.spitogatos.gr, too")).toEqual([
      { text: "Listing (" },
      { text: "https://example.com/a?b=1", href: "https://example.com/a?b=1" },
      { text: "). See " },
      { text: "www.spitogatos.gr", href: "https://www.spitogatos.gr" },
      { text: ", too" },
    ]);
  });

  it("keeps balanced brackets inside a URL", () => {
    expect(linkify("https://en.wikipedia.org/wiki/Plaka_(Athens)")).toEqual([
      { text: "https://en.wikipedia.org/wiki/Plaka_(Athens)", href: "https://en.wikipedia.org/wiki/Plaka_(Athens)" },
    ]);
  });
});
