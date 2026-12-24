import { describe, expect, it } from "vitest";
import { validatePhotoDataUrl } from "./photo-validation";

describe("care and handover photo validation", () => {
    it("accepts optional photos as empty", () => {
        expect(validatePhotoDataUrl(undefined)).toEqual({});
        expect(validatePhotoDataUrl("")).toEqual({});
    });

    it("accepts an image whose signature matches its MIME type", () => {
        const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x01]).toString("base64");
        expect(validatePhotoDataUrl(`data:image/jpeg;base64,${jpeg}`)).toMatchObject({ photoMimeType: "image/jpeg" });
    });

    it("rejects a MIME type that does not match the image bytes", () => {
        const fakePng = Buffer.from("not a png").toString("base64");
        expect(() => validatePhotoDataUrl(`data:image/png;base64,${fakePng}`)).toThrow(/passt nicht/);
    });

    it("rejects non-image data and oversize payloads", () => {
        expect(() => validatePhotoDataUrl("data:text/plain;base64,SGVsbG8=")).toThrow(/JPEG/);
        expect(() => validatePhotoDataUrl(`data:image/jpeg;base64,${"A".repeat(850_001)}`)).toThrow(/ungültig oder zu groß/);
    });
});
