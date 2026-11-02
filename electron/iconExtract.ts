import { app, nativeImage } from "electron";

const ICON_SIZE = 96;

/** Loads a project icon file (png/jpg/ico), downscaled, as a PNG data URL. */
export function iconFromImageFile(file: string): string | null {
  try {
    let img = nativeImage.createFromPath(file);
    if (img.isEmpty()) return null;
    if (img.getSize().width > ICON_SIZE) img = img.resize({ width: ICON_SIZE, quality: "best" });
    return img.toDataURL();
  } catch {
    return null;
  }
}

/** Extracts the Windows shell icon embedded in an .exe as a PNG data URL. */
export async function iconFromExe(exePath: string): Promise<string | null> {
  try {
    const img = await app.getFileIcon(exePath, { size: "large" });
    return img.isEmpty() ? null : img.toDataURL();
  } catch {
    return null;
  }
}
