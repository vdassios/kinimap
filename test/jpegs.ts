export const segment = (marker: number, payload: number[]) => [0xff, marker, 0, payload.length + 2, ...payload];
export const ascii = (text: string) => Array.from(text, (char) => char.charCodeAt(0));
export const jpeg = (...parts: number[][]) => new Uint8Array(parts.flat());

export const SOI = [0xff, 0xd8];
export const JFIF = segment(0xe0, [...ascii("JFIF\0"), 1, 1, 0, 0, 1, 0, 1, 0, 0]);
export const EXIF = segment(0xe1, ascii("Exif\0\0GPS 37.97N 23.72E"));
export const XMP = segment(0xe1, ascii("http://ns.adobe.com/xap/1.0/\0<x:xmpmeta/>"));
export const ICC = segment(0xe2, ascii("ICC_PROFILE\0\x01\x01"));
export const COMMENT = segment(0xfe, ascii("taken at home"));
export const QUANT = segment(0xdb, [0, 1, 2, 3]);
export const HUFFMAN = segment(0xc4, [0, 1, 0, 0]);
export const FRAME = segment(0xc0, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]);
export const PROGRESSIVE_FRAME = segment(0xc2, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]);
export const SCAN = [...segment(0xda, [1, 1, 0, 0, 0x3f, 0]), 0x12, 0x34];
export const EOI = [0xff, 0xd9];
