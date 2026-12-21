export function createElectronBackgroundThumbnail(nativeImage) {
  return (dataUrl) => {
    const image = nativeImage.createFromDataURL(dataUrl);
    // Electron がデコードできない形式は Chromium の画像表示に任せる。
    if (image.isEmpty()) return dataUrl;
    const { width, height } = image.getSize();
    if (!width || !height) return dataUrl;
    const scale = Math.min(1, 180 / width, 112 / height);
    return image.resize({ width: Math.max(1, Math.round(width * scale)),
      height: Math.max(1, Math.round(height * scale)), quality: 'good' }).toDataURL();
  };
}
