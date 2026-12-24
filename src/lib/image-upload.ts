const MAX_DIMENSION = 1280;
const MAX_BYTES = 600_000;

export async function compressPhoto(file: File): Promise<string> {
    if (!file.type.startsWith("image/")) throw new Error("Bitte eine Bilddatei auswählen.");
    if (file.size > 15_000_000) throw new Error("Das ausgewählte Bild ist zu groß. Bitte ein kleineres Bild wählen.");

    const bitmap = await createImageBitmap(file);
    try {
        const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Das Bild konnte nicht verarbeitet werden.");
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

        for (const quality of [0.78, 0.64, 0.5, 0.38]) {
            const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
            if (blob && blob.size <= MAX_BYTES) {
                return await new Promise<string>((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Das Bild konnte nicht gelesen werden."));
                    reader.onerror = () => reject(new Error("Das Bild konnte nicht gelesen werden."));
                    reader.readAsDataURL(blob);
                });
            }
        }
        throw new Error("Das Bild bleibt nach dem Verkleinern zu groß. Bitte ein kleineres Bild wählen.");
    } finally {
        bitmap.close();
    }
}
