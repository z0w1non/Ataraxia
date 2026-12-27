// 検証済み PNG を表示用の小さな画像に変換する。
export function createGeneratedImageThumbnail(nativeImage) {
  if (typeof nativeImage?.createFromBuffer !== 'function') throw new TypeError('Image decoder required.');
  return bytes => {
    const image = nativeImage.createFromBuffer(bytes);
    if (image.isEmpty()) throw new Error('Image thumbnail could not be decoded.');
    const { width, height } = image.getSize();
    if (!width || !height) throw new Error('Invalid thumbnail dimensions.');
    const scale = Math.min(1, 180 / width, 112 / height);
    return image.resize({ width: Math.max(1, Math.round(width * scale)),
      height: Math.max(1, Math.round(height * scale)), quality: 'good' }).toDataURL();
  };
}
