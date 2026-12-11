import { describe, expect, it } from "vitest";
import { stripJpegMetadata } from "../worker/jpeg";

const segment = (marker: number, payload: number[]) => [0xff, marker, 0, payload.length + 2, ...payload];
const ascii = (text: string) => Array.from(text, (char) => char.charCodeAt(0));
const jpeg = (...parts: number[][]) => new Uint8Array(parts.flat());

const SOI = [0xff, 0xd8];
const JFIF = segment(0xe0, [...ascii("JFIF\0"), 1, 1, 0, 0, 1, 0, 1, 0, 0]);
const EXIF = segment(0xe1, ascii("Exif\0\0GPS 37.97N 23.72E"));
const XMP = segment(0xe1, ascii("http://ns.adobe.com/xap/1.0/\0<x:xmpmeta/>"));
const ICC = segment(0xe2, ascii("ICC_PROFILE\0\x01\x01"));
const COMMENT = segment(0xfe, ascii("taken at home"));
const QUANT = segment(0xdb, [0, 1, 2, 3]);
const HUFFMAN = segment(0xc4, [0, 1, 0, 0]);
const FRAME = segment(0xc0, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]);
const PROGRESSIVE_FRAME = segment(0xc2, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]);
const SCAN = [...segment(0xda, [1, 1, 0, 0, 0x3f, 0]), 0x12, 0x34];
const EOI = [0xff, 0xd9];

describe("stripJpegMetadata", () => {
  it("keeps a bare JFIF header and drops EXIF, XMP, ICC, comments, and anything after the end of the image", () => {
    const photo = jpeg(SOI, JFIF, EXIF, XMP, ICC, COMMENT, QUANT, FRAME, HUFFMAN, SCAN, EOI, ascii("<html>"));
    expect(stripJpegMetadata(photo)).toEqual(jpeg(SOI, JFIF, QUANT, FRAME, HUFFMAN, SCAN, EOI));
  });

  it("drops metadata placed between the scans of a progressive JPEG", () => {
    const photo = jpeg(SOI, PROGRESSIVE_FRAME, SCAN, EXIF, HUFFMAN, SCAN, COMMENT, SCAN, EOI);
    expect(stripJpegMetadata(photo)).toEqual(jpeg(SOI, PROGRESSIVE_FRAME, SCAN, HUFFMAN, SCAN, SCAN, EOI));
  });

  it("keeps byte stuffing and restart markers in scan data and drops fill bytes before markers", () => {
    const scan = [...segment(0xda, [1, 1, 0, 0, 0x3f, 0]), 0x12, 0xff, 0x00, 0x34, 0xff, 0xff, 0xd0, 0x56];
    const photo = jpeg(SOI, [0xff], FRAME, scan, [0xff, 0xff], EOI);
    expect(stripJpegMetadata(photo)).toEqual(jpeg(SOI, FRAME, scan, EOI));
  });

  it("drops an APP0 that is not a bare JFIF header", () => {
    const thumbnail = segment(0xe0, [...ascii("JFIF\0"), 1, 1, 0, 0, 1, 0, 1, 1, 1, 0xff, 0xff, 0xff]);
    const oversized = segment(0xe0, [...ascii("JFIF\0"), 1, 1, 0, 0, 1, 0, 1, 0, 0, ...ascii("<script>")]);
    const foreign = segment(0xe0, ascii("<svg onload=alert(1)>"));
    const photo = jpeg(SOI, thumbnail, oversized, foreign, FRAME, SCAN, EOI);
    expect(stripJpegMetadata(photo)).toEqual(jpeg(SOI, FRAME, SCAN, EOI));
  });

  it("rejects bytes that are not a complete JPEG", () => {
    expect(stripJpegMetadata(new Uint8Array(ascii("<svg onload=alert(1)>")))).toBeNull();
    expect(stripJpegMetadata(jpeg(SOI, FRAME, SCAN))).toBeNull();
    expect(stripJpegMetadata(jpeg(SOI, FRAME, SCAN, [0xff]))).toBeNull();
    expect(stripJpegMetadata(jpeg(SOI, FRAME, EOI))).toBeNull();
  });

  it("rejects a fake JPEG without a frame header", () => {
    expect(stripJpegMetadata(jpeg(SOI, QUANT, SCAN, EOI))).toBeNull();
  });

  it("rejects segment lengths of 0, 1, or past the end", () => {
    for (const length of [
      [0, 0],
      [0, 1],
      [0xff, 0xff],
    ]) {
      expect(stripJpegMetadata(jpeg(SOI, [0xff, 0xdb, ...length], QUANT, FRAME, SCAN, EOI))).toBeNull();
    }
  });

  it("rejects markers outside the allowlist", () => {
    for (const marker of [0xd0, 0xd8, 0xc8, 0x01]) {
      expect(stripJpegMetadata(jpeg(SOI, segment(marker, [0, 0]), FRAME, SCAN, EOI))).toBeNull();
    }
  });
});
