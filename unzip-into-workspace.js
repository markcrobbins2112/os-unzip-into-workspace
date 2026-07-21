const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Get target directory from arguments or fallback to current working directory
const targetDir = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();

// Find the latest zip file in the current working directory
function getLatestZip() {
    const files = fs.readdirSync(process.cwd());
    let latestZip = null;
    let latestMtime = 0;

    for (const file of files) {
        if (file.toLowerCase().endsWith('.zip')) {
            const stat = fs.statSync(file);
            if (stat.mtimeMs > latestMtime) {
                latestMtime = stat.mtimeMs;
                latestZip = file;
            }
        }
    }
    return latestZip;
}

// Custom dependency-free unzip mechanism using zlib
function unzipFile(zipPath, outDir) {
    const buffer = fs.readFileSync(zipPath);
    let offset = 0;

    while (offset < buffer.length) {
        // Read Local File Header signature (0x04034b50)
        if (buffer.readUInt32LE(offset) !== 0x04034b50) break;

        const compressionMethod = buffer.readUInt16LE(offset + 8);
        const compressedSize = buffer.readUInt32LE(offset + 18);
        const uncompressedSize = buffer.readUInt32LE(offset + 22);
        const fileNameLength = buffer.readUInt16LE(offset + 26);
        const extraFieldLength = buffer.readUInt16LE(offset + 28);

        const fileName = buffer.toString('utf8', offset + 30, offset + 30 + fileNameLength);
        const totalHeaderLength = 30 + fileNameLength + extraFieldLength;
        const compressedData = buffer.subarray(offset + totalHeaderLength, offset + totalHeaderLength + compressedSize);

        const destPath = path.join(outDir, fileName);

        if (fileName.endsWith('/') || fileName.endsWith('\\')) {
            fs.mkdirSync(destPath, { recursive: true });
        } else {
            fs.mkdirSync(path.dirname(destPath), { recursive: true });

            if (compressionMethod === 0) {
                // Uncompressed (Stored)
                fs.writeFileSync(destPath, compressedData);
            } else if (compressionMethod === 8) {
                // Deflated
                const decompressed = zlib.inflateRawSync(compressedData);
                fs.writeFileSync(destPath, decompressed);
            }
        }
        offset += totalHeaderLength + compressedSize;
    }
}

function main() {
    const zipFile = getLatestZip();
    if (!zipFile) {
        console.error('Error: No zip file found in the working directory.');
        process.exit(1);
    }

    const zipPath = path.resolve(zipFile);
    console.log(`Extracting ${zipFile} into ${targetDir}...`);

    try {
        fs.mkdirSync(targetDir, { recursive: true });
        unzipFile(zipPath, targetDir);
        console.log('Extraction complete. Removing zip file...');
        fs.unlinkSync(zipPath);
        console.log('Zip file deleted successfully.');
    } catch (err) {
        console.error('An error occurred:', err.message);
        process.exit(1);
    }
}

main();
