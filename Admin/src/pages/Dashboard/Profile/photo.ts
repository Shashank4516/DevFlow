import { updateProfileImagesDataUrls } from "../../../api/profile";

export type PhotoKind = "avatar" | "cover";

/** The sizes they are shown at, doubled for sharp screens. Smaller files also upload faster. */
const AVATAR_SIZE = 512;
const COVER_WIDTH = 1600;

/** Scales a picked picture down in the browser; the profile photo is cropped to a centred square. */
const shrink = async (file: File, kind: PhotoKind) => {
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  let { width, height } = image;
  let x = 0;
  let y = 0;
  if (kind === "avatar") {
    const side = Math.min(width, height);
    x = (width - side) / 2;
    y = (height - side) / 2;
    width = side;
    height = side;
  }
  const scale = Math.min(1, (kind === "avatar" ? AVATAR_SIZE : COVER_WIDTH) / width);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no_canvas");
  // JPEG has no transparency, so see-through pictures get a white background.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, x, y, width, height, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas.toDataURL("image/jpeg", 0.88);
};

/** Saves a new photo or cover and returns its address. Throws a message that can be shown. */
export const savePhoto = async (file: File, kind: PhotoKind): Promise<string> => {
  let data: string;
  try {
    data = await shrink(file, kind);
  } catch {
    throw new Error("That file can't be opened as a picture. Try a JPG or PNG.");
  }
  try {
    const saved: any = await updateProfileImagesDataUrls({ [kind]: data });
    const url = kind === "avatar" ? saved?.profile_image : saved?.cover_image;
    if (url) return url;
  } catch {
    // Same message as an answer without an address.
  }
  throw new Error("Couldn't save the picture. Try again.");
};
