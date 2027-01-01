import { updateProfileImagesDataUrls } from "../../../api/profile";

/** Shown at 96px at most; the rest is for sharp screens. Small files also upload faster. */
const SIZE = 512;

/** Crops a picked picture to a centred square and scales it down, in the browser. */
const toSquare = async (file: File) => {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.min(SIZE, side);
  canvas.height = canvas.width;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no_canvas");
  // JPEG has no transparency, so see-through pictures get a white background.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(
    image,
    (image.width - side) / 2,
    (image.height - side) / 2,
    side,
    side,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  image.close();
  return canvas.toDataURL("image/jpeg", 0.88);
};

/** Saves a new profile photo and returns its address. Throws a message that can be shown. */
export const savePhoto = async (file: File): Promise<string> => {
  let data: string;
  try {
    data = await toSquare(file);
  } catch {
    throw new Error("That file can't be opened as a picture. Try a JPG or PNG.");
  }
  try {
    const saved: any = await updateProfileImagesDataUrls({ avatar: data });
    if (saved?.profile_image) return saved.profile_image;
  } catch {
    // Same message as an answer without an address.
  }
  throw new Error("Couldn't save the picture. Try again.");
};
