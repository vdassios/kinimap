import { describe, expect, it } from "vitest";
import { stripJpegMetadata } from "../worker/jpeg";

const segment = (marker: number, payload: number[]) => [0xff, marker, 0, payload.length + 2, ...payload];
const ascii = (text: string) => Array.from(text, (char) => char.charCodeAt(0));

const SOI = [0xff, 0xd8];
const JFIF = segment(0xe0, ascii("JFIF\0"));
const EXIF = segment(0xe1, ascii("Exif\0\0GPS 37.97N 23.72E"));
const COMMENT = segment(0xfe, ascii("taken at home"));
const QUANT = segment(0xdb, [0, 1, 2, 3]);
const SCAN = [...segment(0xda, [1, 2, 3]), 0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56];
const EOI = [0xff, 0xd9];

describe("stripJpegMetadata", () => {
  it("drops EXIF, comments, and anything after the end of the image", () => {
    const photo = new Uint8Array([...SOI, ...JFIF, ...EXIF, ...COMMENT, ...QUANT, ...SCAN, ...EOI, ...ascii("<html>")]);
    expect(stripJpegMetadata(photo)).toEqual(new Uint8Array([...SOI, ...JFIF, ...QUANT, ...SCAN, ...EOI]));
  });

  it("rejects bytes that are not a complete JPEG", () => {
    expect(stripJpegMetadata(new Uint8Array(ascii("<svg onload=alert(1)>")))).toBeNull();
    expect(stripJpegMetadata(new Uint8Array([...SOI, ...QUANT, ...SCAN]))).toBeNull();
  });
});
