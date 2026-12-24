export interface ValidatedPhoto {
    photoData: Uint8Array<ArrayBuffer>;
    photoMimeType: "image/jpeg" | "image/png" | "image/webp";
}

export function validatePhotoDataUrl(input: unknown): ValidatedPhoto | Record<string, never> {
    if (input === undefined || input === null || input === "") return {};
    if (typeof input !== "string" || input.length > 850_000) throw new Error("Das Foto ist ungültig oder zu groß.");
    const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(input);
    if (!match) throw new Error("Das Foto muss ein JPEG-, PNG- oder WebP-Bild sein.");

    const mimeType = `image/${match[1]}` as ValidatedPhoto["photoMimeType"];
    const bytes = Buffer.from(match[2], "base64");
    if (!bytes.length || bytes.length > 600_000) throw new Error("Das Foto darf nach dem Verkleinern höchstens 600 KB groß sein.");
    const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const png = bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const webp = bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
    if (!(mimeType === "image/jpeg" && jpeg || mimeType === "image/png" && png || mimeType === "image/webp" && webp)) {
        throw new Error("Der Bildinhalt passt nicht zum angegebenen Bildformat.");
    }
    const photoData = new Uint8Array(bytes.byteLength);
    photoData.set(bytes);
    return { photoData, photoMimeType: mimeType };
}
