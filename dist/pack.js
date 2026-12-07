// AnimationTool packs use ZIP's stored method. PNG data is already compressed.
export function writePack(files) {
    const encoder = new TextEncoder();
    const entries = Object.entries(files).map(([name, data]) => ({ name: encoder.encode(name), data }));
    const localSize = entries.reduce((size, entry) => size + 30 + entry.name.length + entry.data.length, 0);
    const directorySize = entries.reduce((size, entry) => size + 46 + entry.name.length, 0);
    const bytes = new Uint8Array(localSize + directorySize + 22);
    const view = new DataView(bytes.buffer);
    let local = 0, directory = localSize;
    for (const { name, data } of entries) {
        const checksum = crc32(data);
        view.setUint32(local, 0x04034b50, true);
        view.setUint16(local + 4, 20, true);
        view.setUint32(local + 14, checksum, true);
        view.setUint32(local + 18, data.length, true);
        view.setUint32(local + 22, data.length, true);
        view.setUint16(local + 26, name.length, true);
        bytes.set(name, local + 30);
        bytes.set(data, local + 30 + name.length);
        view.setUint32(directory, 0x02014b50, true);
        view.setUint16(directory + 4, 20, true);
        view.setUint16(directory + 6, 20, true);
        view.setUint32(directory + 16, checksum, true);
        view.setUint32(directory + 20, data.length, true);
        view.setUint32(directory + 24, data.length, true);
        view.setUint16(directory + 28, name.length, true);
        view.setUint32(directory + 42, local, true);
        bytes.set(name, directory + 46);
        local += 30 + name.length + data.length;
        directory += 46 + name.length;
    }
    view.setUint32(directory, 0x06054b50, true);
    view.setUint16(directory + 8, entries.length, true);
    view.setUint16(directory + 10, entries.length, true);
    view.setUint32(directory + 12, directorySize, true);
    view.setUint32(directory + 16, localSize, true);
    return bytes;
}
export function readPack(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const files = new Map();
    const decoder = new TextDecoder();
    let offset = 0;
    while (offset + 4 <= bytes.length) {
        const signature = view.getUint32(offset, true);
        if (signature === 0x02014b50 && files.size)
            return files;
        if (signature !== 0x04034b50 || offset + 30 > bytes.length ||
            view.getUint16(offset + 6, true) !== 0 || view.getUint16(offset + 8, true) !== 0)
            break;
        const size = view.getUint32(offset + 18, true);
        const nameSize = view.getUint16(offset + 26, true);
        const start = offset + 30 + nameSize + view.getUint16(offset + 28, true);
        if (start + size > bytes.length || size !== view.getUint32(offset + 22, true))
            break;
        const name = decoder.decode(bytes.subarray(offset + 30, offset + 30 + nameSize));
        const data = bytes.subarray(start, start + size);
        if (files.has(name) || crc32(data) !== view.getUint32(offset + 14, true))
            break;
        files.set(name, data);
        offset = start + size;
    }
    throw new Error('Invalid AnimationTool pack');
}
function crc32(data) {
    let crc = -1;
    for (const byte of data) {
        crc ^= byte;
        for (let bit = 0; bit < 8; bit++)
            crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    return (crc ^ -1) >>> 0;
}
